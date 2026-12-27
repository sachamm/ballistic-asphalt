// SPDX-License-Identifier: GPL-3.0-only
// The saved record of a jump or a fall under the optional rule set from Uncle Albert's Catalog From Hell (1992),
// pp. 150-154 (#37). The numbers come from module/rules/catalog-flight.mjs; this file says what a flight keeps, when
// it comes down and how high it is meanwhile. Pure: nothing here reads a document.
// A Catalog jump is timed by phases, not by distance. The phase it leaves the ramp in is its first: it finishes that
// phase's movement in the air and then climbs. It comes down at the end of the phase that brings its wheels to the
// landing ground, after that phase's movement.
import {flightPitch,jetHeight,replayJets} from "./jet-flight.mjs";
import {CATALOG_FLIGHT,RAMP_ANGLES,descentTo,landingAttitude,landingCollisionSpeed,landingHazard,rampTakeoff} from "./catalog-flight.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {ramDice} from "./collision.mjs";
import {choice,finite} from "./validation.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}
// The tallest drop or rise between takeoff and landing ground that a jump is timed for, in inches.
export const MAX_JUMP_DROP=100;
// The slopes a landing ground may have, in degrees along the direction of travel (up is positive): the three ramp
// angles the page builds everything from, either way, and level.
export const CATALOG_LANDING_SLOPES=Object.freeze([-45,-30,-15,0,15,30,45]);
const turnPhase=(stamp,perTurn=5)=>({turn:Math.floor(stamp/perTurn)+1,phase:stamp%perTurn+1});
const inchText=value=>`${Math.round(value*1000)/1000}"`;

/**
 * A new flight: the vehicle leaves a ramp of `angle` degrees at `speed` mph (either direction) in the phase `at`.
 * `drop` is how far the ground it will land on lies below the top of the ramp, in inches (negative when higher).
 * The record keeps the speed it flies at, its climb, and the phase it comes down in with its downward speed there.
 */
export function catalogTakeoff({speed,angle,at,drop=0,ruleset=CLASSIC_RULESET}) {
  if(isDeluxeRuleset(ruleset))throw new Error("Catalog From Hell jump and jet-flight rules are not used under Original (Deluxe 1985).");
  if(!RAMP_ANGLES.includes(angle))throw new Error(`Under the Catalog From Hell jump rules a ramp is 15, 30 or 45 degrees, or 60, 75 or 90 for one built up from those; ${angle} degrees is none of them. Enter the takeoff angle.`);
  const launchSpeed=Math.abs(finite(speed,"Takeoff speed",{min:-300,max:300}));
  if(!(launchSpeed>0))throw new Error("A stationary vehicle does not leave the ramp.");
  finite(drop,"Landing ground below the takeoff",{min:-MAX_JUMP_DROP,max:MAX_JUMP_DROP});
  const launch=rampTakeoff({angle,speed:launchSpeed}),descent=descentTo({climb:launch.climb,surface:-drop});
  if(!descent)throw new Error(`This jump climbs ${inchText(launch.climb)} in its first phase and never reaches ground ${inchText(-drop)} above its takeoff: it would meet the face of that ground instead. Record the jump for the ground it will come down on; the GM resolves a hit on the face with the collision tools.`);
  const perTurn=phasesPerTurn(ruleset),start=stampFor(at,ruleset);
  return {kind:"jump",rules:CATALOG_FLIGHT,angle,launchSpeed,speed:launch.speed,climb:launch.climb,drop,phases:descent.phase,downward:descent.downward,takeoff:{turn:at.turn,phase:at.phase},expectedLanding:turnPhase(start+descent.phase-1,perTurn)};
}

/**
 * A new fall (pp. 150-151): the vehicle leaves its support at `speed` mph in the phase `at`, `height` inches above
 * the ground it will come down on. It is a flight with no climb, level when it starts: it finishes that phase's
 * movement, then drops. A vehicle with no speed falls too, straight down. `edges` are the ids of the edge Walls it
 * went over, if any.
 */
export function catalogFall({speed,at,height,edges,ruleset=CLASSIC_RULESET}) {
  if(isDeluxeRuleset(ruleset))throw new Error("Catalog From Hell jump and jet-flight rules are not used under Original (Deluxe 1985).");
  const launchSpeed=Math.abs(finite(speed,"Speed",{min:-300,max:300}));
  if(!(finite(height,"Fall height",{min:0,max:MAX_JUMP_DROP})>0))throw new Error(`A fall needs a height of more than 0 inches, up to ${MAX_JUMP_DROP}.`);
  if(edges!=null&&(!Array.isArray(edges)||!edges.length||!edges.every(edge=>typeof edge==="string"&&edge)))throw new TypeError("Fall edges");
  const perTurn=phasesPerTurn(ruleset),descent=descentTo({climb:0,surface:-height}),start=stampFor(at,ruleset);
  return {kind:"fall",rules:CATALOG_FLIGHT,angle:0,launchSpeed,speed:launchSpeed,climb:0,drop:height,phases:descent.phase,downward:descent.downward,takeoff:{turn:at.turn,phase:at.phase},expectedLanding:turnPhase(start+descent.phase-1,perTurn),...(edges!=null?{edges:[...edges]}:{})};
}

/** Admits a saved Catalog flight or fall. One whose numbers do not follow from its ramp, speed and drop is refused. */
export function readCatalogFlight(value,{ruleset=CLASSIC_RULESET}={}) {
  const invalid=()=>new Error("The saved flight record is unsupported; review this vehicle's turn state before continuing.");
  let expected;
  try{expected=value.jets&&value.kind==="jump"&&value.angle===0?null:value.kind==="fall"?catalogFall({speed:value.launchSpeed,at:value.takeoff??{},height:value.drop,edges:value.edges,ruleset}):catalogTakeoff({speed:value.launchSpeed,angle:value.angle,at:value.takeoff??{},drop:value.drop,ruleset});if(value.jets)expected=replayJets(value,expected,{ruleset});}
  catch{throw invalid();}
  const {id,counter,...core}=value;
  if(id!==undefined&&(typeof id!=="string"||!id))throw invalid();
  if(counter!==undefined&&(typeof counter!=="string"||!counter))throw invalid();
  if(JSON.stringify(expected)!==JSON.stringify(Object.fromEntries(Object.keys(expected).map(key=>[key,core[key]])))||Object.keys(core).length!==Object.keys(expected).length)throw invalid();
  return value;
}
export const isCatalogFlight=record=>record?.rules===CATALOG_FLIGHT;
/**
 * The difficulty a flight has taken in the air so far (p. 152): hazards met in the air are not rolled when they
 * happen but kept, as {flight, total}, and added to the landing's single hazard. A total kept for another flight
 * does not count.
 */
export const airDifficulty=(kept,record)=>kept&&typeof kept==="object"&&typeof record?.id==="string"&&record.id.length>0&&kept.flight===record.id&&Number.isInteger(kept.total)&&kept.total>0?kept.total:0;
/** Whether a saved flight is a fall under these rules: one that left an edge or its support, not a ramp. */
export const isCatalogFall=record=>isCatalogFlight(record)&&record.kind==="fall";

/** The phase stamp of the phase the flight comes down in. */
export const catalogLandingStamp=(record,{ruleset=CLASSIC_RULESET}={})=>stampFor(record.takeoff,ruleset)+record.phases-1;
/** Whether the flight's landing phase is behind it at `stamp`. */
export const catalogFlightOver=(record,stamp,options)=>stamp>catalogLandingStamp(record,options);
/**
 * Whether the landing can be resolved: its phase has passed, or it is that phase and the vehicle has finished the
 * phase's movement (`moved`).
 */
export const catalogLandingDue=(record,{stamp,moved=false,ruleset=CLASSIC_RULESET})=>catalogFlightOver(record,stamp,{ruleset})||(stamp===catalogLandingStamp(record,{ruleset})&&moved===true);
/**
 * How far the ground a flight's height is measured from lies below its takeoff, in inches: the ground it will land
 * on, or the height it took off at when it will land higher (it starts on that level and has to climb from it).
 */
export const catalogBase=record=>Math.max(0,record.drop);
/**
 * Inches above that ground (catalogBase), in the phase at `stamp`. The altitude changes after a phase's movement, so
 * while the vehicle moves it is as high as the phases before left it; `moved` says this phase's movement is done.
 * Once it has come down it stands on its landing ground.
 */
export function catalogAltitude(record,stamp,moved=false,{ruleset=CLASSIC_RULESET}={}) {
  const done=Math.max(0,Math.min(record.phases,stamp-stampFor(record.takeoff,ruleset)+(moved?1:0)));
  return done>=record.phases?Math.max(0,-record.drop):Math.max(0,jetHeight(record,done)+catalogBase(record));
}
/** The highest the flight rises above its takeoff, in inches. */
export function catalogApex(record) {
  let top=0;
  for(let done=1;done<record.phases;done++)top=Math.max(top,jetHeight(record,done));
  return top;
}
/** One move in flight: straight only, and none once the landing phase is over. Returns the record unchanged. */
export function catalogMove(record,{kind},stamp,options) {
  if(kind!=="straight")throw new Error("An airborne vehicle cannot maneuver; it continues straight until it lands.");
  if(catalogFlightOver(record,stamp,options))throw new Error(`The ${record.kind==="fall"?"fall":"jump"} has come down; the GM must resolve the landing before this vehicle moves again.`);
  return record;
}

/**
 * The landing of a flight, without dice (p. 152): the pitch it comes down at, what it lands on, the hazard's
 * difficulty and the collision speed with its dice. `slope` is the landing ground's, in degrees along the travel;
 * `cycle` turns the other way in the air; `askew` says the counter does not point the way it travels; `water` says
 * it lands in water; `airborne` is the difficulty of every hazard it took in the air, added to this one. Heavy-duty shocks take their 10 mph off the collision here; their 1 off the hazard is taken
 * where the control roll is made, like any other hazard's.
 */
export function catalogLanding(record,{slope=0,cycle=false,heavyShocks=false,water=false,askew=false,airborne=0,ruleset=CLASSIC_RULESET}={}) {
  choice(slope,CATALOG_LANDING_SLOPES,"landing slope");
  const pitch=flightPitch(record,catalogLandingStamp(record,{ruleset}),cycle,{ruleset});
  const hazard=landingHazard({downward:record.downward,slope,pitch,askew,airborne}),on=landingAttitude({slope,pitch}).on;
  const collisionSpeed=landingCollisionSpeed({downward:record.downward,onWheels:on==="wheels",heavyShocks,water});
  return {pitch,slope,on,difference:hazard.difference,difficulty:hazard.difficulty,collisionSpeed,dice:ramDice(collisionSpeed)};
}
