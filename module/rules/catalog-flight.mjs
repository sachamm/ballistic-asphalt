// SPDX-License-Identifier: GPL-3.0-only
// Jumping and falling as Uncle Albert's Catalog From Hell (1992) plays them, pp. 150-154, in our own words: an
// optional rule set (#37; Sacha, 2026-12-25: "make it an optional rule set"). Classic's jump distances and fall table
// (module/rules/jumping.mjs) stay the default. Every number here was read from the page images.
// Pure: nothing here reads a record. The readings taken where the page leaves a
// choice are listed in docs/rules-sources.md, "Catalog From Hell jumping and falling".
// Distances are tabletop inches (1 in = 15 ft), speeds mph, angles degrees. A phase is one fifth of a turn.
import {finite,choice} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {ramDice} from "./collision.mjs";

export const CATALOG_FLIGHT_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:150});
export const CLASSIC_FLIGHT="classic";
export const CATALOG_FLIGHT="catalog-from-hell-1992";

// Which rules a new flight or fall starts under: the Catalog's only when the GM has turned the rule set on, the
// world allows that publication, and Deluxe 1985 is not active (Deluxe uses its own jump rules). `allowed` is the world's allowed publications (a Set).
export const flightRuleSet=({enabled=false,allowed,ruleset=CLASSIC_RULESET}={})=>!isDeluxeRuleset(ruleset)&&enabled===true&&allowed instanceof Set&&allowed.has(CATALOG_FLIGHT)?CATALOG_FLIGHT:CLASSIC_FLIGHT;
// Which rules a saved flight or fall finishes under: the ones it began with, whatever the setting says now. A record
// with no mark began under Classic.
export const recordedFlightRules=record=>record?.rules===CATALOG_FLIGHT?CATALOG_FLIGHT:CLASSIC_FLIGHT;

const STEP=0.25,EIGHTH=0.125,EPSILON=1e-9;
const row=(climbPer,slowPer,accel)=>Object.freeze({climbPer,slowPer,accel});
// p. 153. Each ramp angle: the speed that adds an eighth of an inch a phase to the climb, the speed that costs
// 2.5 mph at takeoff, and the speed gained or lost for every five phases spent on the ramp. A vehicle leaving a
// 90 degree ramp stops, and one that stays on it falls.
export const RAMP_CHART=Object.freeze({
  15:row(30,30,5),30:row(15,15,10),45:row(10,10,15),60:row(7.5,5,20),75:row(5,3,22.5),
  90:Object.freeze({climbPer:5,slowPer:null,accel:null})
});
export const RAMP_ANGLES=Object.freeze(Object.keys(RAMP_CHART).map(Number));
// p. 152: how far a ramp rises for each inch of map it covers. Steeper ramps are built from these three.
export const RAMP_RISE=Object.freeze({15:0.25,30:0.5,45:1});
const chartRow=angle=>RAMP_CHART[choice(angle,RAMP_ANGLES,"ramp angle")];
const speedOf=speed=>finite(speed,"Speed",{min:0,max:300});
const phaseCount=(value,name="Phases")=>finite(value,name,{min:0,integer:true});

/**
 * Leaving the top of a ramp (p. 153): the climb in inches a phase, the speed the vehicle flies at and its pitch.
 * The climb is a quarter inch plus an eighth for every full step of speed; the speed drops 2.5 mph for every full
 * step. `speed` is the speed before the ramp's cost, forward or reverse alike.
 */
export function rampTakeoff({angle,speed}) {
  const {climbPer,slowPer}=chartRow(angle);speedOf(speed);
  const stops=slowPer===null;
  return {climb:STEP+EIGHTH*Math.floor(speed/climbPer+EPSILON),speed:stops?0:Math.max(0,speed-2.5*Math.floor(speed/slowPer+EPSILON)),pitch:angle,stops};
}

/** How fast gravity pulls in a phase of a flight or fall, counted from 1: a quarter inch more every third phase. */
export function fallRate(phase) {
  finite(phase,"Flight phase",{min:1,integer:true});
  return STEP*Math.ceil(phase/3);
}
/** The climb in one phase: the takeoff climb less gravity. Negative when the vehicle is coming down. */
export const climbRate=(climb,phase)=>finite(climb,"Climb",{min:0})-fallRate(phase);
/** Inches above (or below) the takeoff point after a number of whole phases. The height is that of the lowest wheels. */
export function altitudeAfter(climb,phases) {
  phaseCount(phases);finite(climb,"Climb",{min:0});
  let altitude=0;
  for(let phase=1;phase<=phases;phase++)altitude+=climbRate(climb,phase);
  return altitude;
}

/**
 * The pitch of the leading end after a number of whole phases (p. 151): up is positive. It starts at the angle of
 * the surface the vehicle left and drops 15 degrees after every third phase. At 10 mph or less it drops 15 degrees at
 * once as well. A vehicle with no forward motion does not rotate. A cycle turns the other way: its leading end rises.
 */
export function pitchAfter({pitch=0,speed,phases,cycle=false}) {
  finite(pitch,"Pitch",{min:-90,max:90});speedOf(speed);phaseCount(phases);
  if(speed===0)return pitch;
  const turns=Math.floor(phases/3)+(speed<=10?1:0);
  return pitch+(cycle?15:-15)*turns;
}

/**
 * Each phase of a flight or fall, to `phases`: {phase, rate, altitude, pitch}. The altitude is the one reached at
 * the end of the phase, after its forward movement. The pitch is the one held through the phase, before the turn that
 * follows every third; a landing in that phase uses it (the page's example lands in phase 15 pitched 30 degrees down).
 * `climb` is 0 for a fall.
 */
export function flightPhases({climb=0,pitch=0,speed,cycle=false,phases}) {
  phaseCount(phases);finite(climb,"Climb",{min:0});pitchAfter({pitch,speed,phases:0,cycle});
  const rows=[];let altitude=0;
  for(let phase=1;phase<=phases;phase++) {
    const rate=climbRate(climb,phase);altitude+=rate;
    rows.push({phase,rate,altitude,pitch:pitchAfter({pitch,speed,phases:phase-1,cycle})});
  }
  return rows;
}

/**
 * When a flight or fall comes down onto a level surface `surface` inches above (negative: below) its takeoff point:
 * {phase, downward, altitude}, where `downward` is the speed downward in the landing phase, in inches a phase. The
 * vehicle lands in the first phase that brings its wheels to the surface from above. Null when it never rises to a
 * surface higher than its takeoff: it meets the face of that surface instead (p. 154).
 */
export function descentTo({climb=0,surface=0}) {
  finite(climb,"Climb",{min:0});finite(surface,"Surface height",{min:-1000,max:1000});
  let altitude=0;
  for(let phase=1;phase<=10000;phase++) {
    const rate=climbRate(climb,phase),before=altitude;altitude+=rate;
    if(rate>EPSILON)continue;
    if(before<surface-EPSILON)return null;
    if(altitude<=surface+EPSILON)return {phase,downward:Math.max(0,-rate),altitude};
  }
  return null;
}

/**
 * The collision speed of a landing (p. 152): 5 mph for each eighth of an inch of downward speed. Landing on the
 * wheels takes 10 mph off, and heavy-duty shocks another 10. Water halves the speed instead, with neither reduction.
 */
export function landingCollisionSpeed({downward,onWheels=true,heavyShocks=false,water=false}) {
  finite(downward,"Downward speed",{min:0,max:15});
  const speed=5*downward/EIGHTH;
  if(water)return speed/2;
  return Math.max(0,speed-(onWheels?10+(heavyShocks?10:0):0));
}
/** The collision dice for that speed, from the collision damage table. */
export const landingDamageDice=options=>ramDice(landingCollisionSpeed(options));

/**
 * A wheels-down landing's damage divided among the wheel positions (p. 152). `positions`: [{id, lost}] where `lost`
 * means every wheel there is gone. Each takes an equal share; each point left over goes to the position named in
 * `picks` (indexes into `positions`, chosen at random by the caller). A lost position's share goes to the underbody.
 */
export function splitWheelDamage({damage,positions,picks=[]}) {
  finite(damage,"Landing damage",{min:0,integer:true});
  if(!Array.isArray(positions)||!positions.length)throw new RangeError("A landing needs at least one wheel position.");
  if(new Set(positions.map(position=>position?.id)).size!==positions.length||positions.some(position=>typeof position?.id!=="string"||!position.id))throw new RangeError("Each wheel position needs its own id.");
  const share=Math.floor(damage/positions.length),left=damage-share*positions.length;
  if(!Array.isArray(picks)||picks.length!==left)throw new RangeError(`Landing damage of ${damage} over ${positions.length} wheel positions needs ${left} random pick${left===1?"":"s"}.`);
  const taken=positions.map(()=>share);
  for(const pick of picks)taken[finite(pick,"Wheel position pick",{min:0,max:positions.length-1,integer:true})]++;
  const wheels={};let underbody=0;
  positions.forEach(({id,lost},index)=>{if(lost)underbody+=taken[index];else wheels[id]=taken[index];});
  return {wheels,underbody,leftover:left};
}

export const LANDING_ON=Object.freeze(["wheels","leadingSide","top"]);
/**
 * How a landing meets its surface (p. 152), from the difference between the surface's slope and the vehicle's pitch
 * (both along the direction of travel, up positive): on its wheels; past 45 degrees on its leading side, then
 * down onto its wheels; past 60 degrees on its leading side and over onto its top.
 */
export function landingAttitude({slope=0,pitch=0}={}) {
  // A long fall turns the vehicle right over, so the difference is the shorter way round: 0 to 180 degrees.
  const turn=((finite(slope,"Landing slope",{min:-90,max:90})-finite(pitch,"Pitch",{min:-36000,max:36000}))%360+360)%360,difference=Math.min(turn,360-turn);
  return {difference,on:difference>60?"top":difference>45?"leadingSide":"wheels"};
}
/**
 * The single hazard of a landing (p. 152): D1 for each quarter inch of downward speed or part of one; D1 for each
 * full 15 degrees between slope and pitch; D3 when the counter does not point the way it is travelling; D6 when
 * towing a trailer; every difficulty taken while in the air; and 1 less with heavy-duty shocks. Never below 0.
 */
export function landingHazard({downward,slope=0,pitch=0,heavyShocks=false,airborne=0,askew=false,trailer=false}) {
  finite(downward,"Downward speed",{min:0,max:15});finite(airborne,"Difficulty taken in the air",{min:0,integer:true});
  const {difference,on}=landingAttitude({slope,pitch});
  const difficulty=Math.ceil(downward/STEP-EPSILON)+Math.floor(difference/15+EPSILON)+airborne+(askew?3:0)+(trailer?6:0)-(heavyShocks?1:0);
  return {difficulty:Math.max(0,difficulty),difference,on};
}

/** Wheel positions (p. 150): four for a car, however many wheels; two for a cycle; three for a trike. */
export const wheelPositions=family=>({car:4,cycle:2,trike:3})[choice(family,["car","cycle","trike"],"vehicle family")];
/**
 * Going over an edge (p. 150), for one move that leaves `off` wheel positions over it where `before` were. A
 * vehicle falls in the phase that more than half its wheel positions are off (Sacha's ruling of 2026-12-25; the page
 * also says "half"): a car's third, a trike's second, both of a cycle's. Until it falls, one with more than two
 * positions takes a D6 hazard for each position that newly goes off (`hazards`, for this move only). Moving at 2.5 mph or less it
 * has an even chance of stopping on the edge instead (`stuckCheck`). `edgeFallsAt` is how many positions off make it fall.
 */
export const edgeFallsAt=family=>Math.floor(wheelPositions(family)/2)+1;
export function edgeDeparture({family,off,before=0,speed}) {
  const positions=wheelPositions(family);finite(off,"Wheel positions off the edge",{min:0,max:positions,integer:true});finite(before,"Wheel positions already off the edge",{min:0,max:positions,integer:true});speedOf(speed);
  const falls=off>=edgeFallsAt(family);
  return {positions,falls,hazards:positions>2&&!falls?Math.max(0,off-before):0,hazardDifficulty:6,stuckCheck:falls&&speed>0&&speed<=2.5};
}

/**
 * The speed a long ramp has added or taken by the start of a vehicle's `phase`-th phase on it (p. 154): the chart's
 * amount at the start of the 6th phase, again at the 11th, and so on. Uphill slows, downhill speeds up. Null on a
 * 90 degree ramp, where the vehicle falls.
 */
export function rampSpeedChange({angle,phase,uphill=true,ruleset=CLASSIC_RULESET}) {
  const {accel}=chartRow(angle);finite(phase,"Phase on the ramp",{min:1,integer:true});
  const perTurn=phasesPerTurn(ruleset);
  const times=Math.floor((phase-1)/perTurn);
  return accel===null?null:times?(uphill?-1:1)*accel*times:0;
}

// Ordinary movement in the air (p. 151) resumes after landing. Rocket thrust is resolved separately.
export const CATALOG_AIRBORNE=Object.freeze({canManeuver:false,canChangeSpeed:false,resumesAfterLandingPhase:true});
// Parts of pp. 150-154 that wait for vehicles or gear not built yet.
export const CATALOG_FLIGHT_NOT_BUILT=Object.freeze(["drag chutes and parachutes in the air","boats and aquabikes","hovercraft","aircraft and helicopters","trailers","snowmobiles","ram plate heights"]);
