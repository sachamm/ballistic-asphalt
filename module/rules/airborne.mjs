// SPDX-License-Identifier: GPL-3.0-only
// Persisted flight record for a jump in progress (Classic pp. 15-16).
// A vehicle in flight keeps its takeoff speed and heading: it cannot change
// speed, maneuver or start another jump, and its weapon fire takes -2.
import {AIRBORNE_RESTRICTIONS,LANDING_SLOPES,jumpLaunch} from "./jumping.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {movementSchedule} from "./movement.mjs";
import {choice,finite} from "./validation.mjs";
import {catalogFlightOver,catalogMove,isCatalogFlight,readCatalogFlight} from "./catalog-airborne.mjs";

const DELUXE_ACTIVE_PHASES={
  0:[],5:[5],10:[5],15:[4,7],20:[4,7],25:[3,7,9],30:[3,6,9],35:[2,4,6,8],40:[2,4,6,8],
  45:[1,3,5,7,9],50:[1,3,5,7,9],55:[1,2,4,6,8,10],60:[1,2,4,6,8,10],65:[1,2,4,5,7,8,9],
  70:[1,2,4,5,7,8,9],75:[1,2,3,5,6,7,9,10],80:[1,2,3,5,6,7,9,10],85:[1,2,3,4,5,7,8,9,10],
  90:[1,2,3,4,5,7,8,9,10],95:[1,2,3,4,5,6,7,8,9,10],100:[1,2,3,4,5,6,7,8,9,10]
};
export function deluxeSchedule(speed) {
  const mag=Math.abs(finite(speed,"Speed",{min:-400,max:400}));
  if(!Number.isInteger(mag/2.5))throw new RangeError("Speed must use 2.5 mph steps.");
  const out=Array(10).fill(0);
  if(mag===0)return out;
  const upper=Math.ceil(mag/5)*5,rem=mag%10,delta=rem===5?0.5:rem===2.5?0.75:rem===7.5?0.25:0;
  const base=upper<=100?0:1+Math.floor((upper-101)/100);
  const key=upper<=100?upper:((upper-101)%100)+1;
  const active=upper>100&&key===25?[3,6,9]:DELUXE_ACTIVE_PHASES[key];
  out.fill(base);
  for(const p of active)out[p-1]+=1;
  if(delta>0&&active.length)out[active[active.length-1]-1]-=delta;
  return out;
}

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

const EPSILON=1e-6;
// consumeMovement admits no move shorter than a quarter inch.
const MIN_MOVE=0.25;
const round=value=>Math.round(value*1e6)/1e6;

// Rejects with the reason a ramp at this speed and angle does not launch.
export function requireLaunch({speed,angle}) {
  const launch=jumpLaunch({speed:Math.abs(speed),angle});
  if(!launch.launches)throw new Error(launch.angleBand==="none"
    ?`A ${angle} degree incline cannot launch a jump; ramps must be 15 to 45 degrees.`
    :`At ${Math.abs(speed)} mph the vehicle does not leave the ramp; a jump needs more than 20 mph.`);
  return launch;
}

// The jump distance is covered by ordinary movement at the takeoff speed,
// starting with whatever movement is left in the takeoff phase. Returns the
// turn and phase in which that distance is completed.
export function flightLanding({speed,at,spent=0,remainingInches,ruleset=CLASSIC_RULESET}) {
  const perTurn=phasesPerTurn(ruleset);
  const schedule=isDeluxeRuleset(ruleset)?deluxeSchedule(speed):movementSchedule(speed);
  finite(spent,"Movement spent",{min:0});
  finite(remainingInches,"Remaining flight",{min:0});
  if(schedule.every(step=>step<=0))throw new RangeError("A stationary vehicle cannot complete a flight.");
  let stamp=stampFor(at,ruleset),left=remainingInches,available=Math.max(0,schedule[stamp%perTurn]-spent);
  while(left>available+EPSILON) {
    left-=available;stamp++;available=schedule[stamp%perTurn];
  }
  return {turn:Math.floor(stamp/perTurn)+1,phase:stamp%perTurn+1};
}

export function jumpTakeoff({speed,angle,at,spent=0,ruleset=CLASSIC_RULESET}) {
  finite(angle,"Takeoff ramp angle",{min:0,max:90});
  const launch=requireLaunch({speed,angle});
  return {
    kind:"jump",
    angle,
    speed:Math.abs(speed),
    feet:launch.feet,
    inches:launch.inches,
    flownInches:0,
    takeoff:{turn:at.turn,phase:at.phase},
    expectedLanding:flightLanding({speed,at,spent,remainingInches:launch.inches,ruleset})
  };
}

// Admits a saved flight record. Absence means grounded; anything else that is
// not a complete jump record is rejected rather than guessed at.
export function readAirborne(value,{ruleset=CLASSIC_RULESET}={}) {
  if(value===undefined||value===null)return null;
  const invalid=()=>new Error("The saved flight record is unsupported; review this vehicle's turn state before continuing.");
  // A jump or a fall begun under the Catalog From Hell rule set (#37) is timed by phases and keeps other numbers.
  // Only that rule set saves a fall here; Classic's is the separate fall record (falls.mjs).
  if(typeof value!=="object"||Array.isArray(value)||(value.kind!=="jump"&&!(value.kind==="fall"&&value.rules!==undefined)))throw invalid();
  if(value.rules!==undefined)return readCatalogFlight(value,{ruleset});
  try {
    finite(value.angle,"Takeoff ramp angle",{min:15,max:45});
    // A launch needs more than 20 mph (Classic p. 15).
    if(!(finite(value.speed,"Takeoff speed",{min:20,max:300})>20))throw new RangeError("Takeoff speed");
    if(!(finite(value.feet,"Jump distance",{min:0})>0))throw new RangeError("Jump distance");
    if(!(finite(value.inches,"Jump distance",{min:0})>0))throw new RangeError("Jump distance");
    // After a hit in the air: the distance the jump now ends at, and the speed that was worked out for.
    if((value.reach===undefined)!==(value.reachSpeed===undefined))throw new TypeError("Flight reach");
    if(value.reach!==undefined){finite(value.reach,"Flight reach",{min:0});finite(value.reachSpeed,"Flight speed",{min:0,max:300});}
    // Where that hit came, in inches flown, and how far along the first arc the jump then was (optional: records
    // saved before the arc was kept have neither, and their height is not known).
    if((value.reachFrom===undefined)!==(value.reachArc===undefined)||(value.reachFrom!==undefined&&value.reach===undefined))throw new TypeError("Flight arc");
    if(value.reachFrom!==undefined){finite(value.reachFrom,"Flight arc",{min:0,max:value.reach+EPSILON});finite(value.reachArc,"Flight arc",{min:0,max:value.inches+EPSILON});}
    finite(value.flownInches,"Distance flown",{min:0,max:flightEnd(value)+EPSILON});
    stampFor(value.takeoff??{},ruleset);
    // A flight's unique id (optional for records saved before ids existed).
    if(value.id!==undefined&&(typeof value.id!=="string"||!value.id))throw new TypeError("Flight id");
    // The counter the flight belongs to (optional for records saved before counters were bound).
    if(value.counter!==undefined&&(typeof value.counter!=="string"||!value.counter))throw new TypeError("Flight counter");
    if(value.expectedLanding!==undefined)stampFor(value.expectedLanding??{},ruleset);
    // The distance must be the one this speed and ramp launch.
    const launch=jumpLaunch({speed:value.speed,angle:value.angle});
    if(!launch.launches||launch.feet!==value.feet||launch.inches!==value.inches)throw new RangeError("Jump distance");
    // Landing progress exists only once the whole jump distance is flown.
    if(value.landing!==undefined&&flightEnd(value)-value.flownInches>EPSILON)throw new RangeError("Landing before the flight ends");
    if(value.landing!==undefined)readLanding(value.landing);
  } catch {
    throw invalid();
  }
  return value;
}

// Where the jump ends, in inches from takeoff: its launch distance, or less (or more) after a hit in the air.
// A Catalog jump has no set distance: it ends with its landing phase (catalog-airborne.mjs).
export const flightEnd=record=>isCatalogFlight(record)?Infinity:record.reach??record.inches;
// Sacha's ruling of 2026-12-25 (#37): after a hit in the air the vehicle goes on at the speed the collision left it,
// and the ground it still has to cover changes in proportion; one that was stopped comes down where it is. Nothing
// else in ordinary movement changes flight speed. Rocket thrust applies this scaling explicitly. Returns the same
// record when nothing changed.
export function flightAtSpeed(record,speed) {
  // A Catalog jump comes down in the same phase whatever speed a hit leaves it; it only covers other ground.
  if(isCatalogFlight(record))return record;
  const now=Math.abs(speed),was=record.reachSpeed??record.speed;
  if(now===was)return record;
  const left=Math.max(0,flightEnd(record)-record.flownInches);
  // The arc goes on from the point of the hit (arcPosition). A record whose arc was never kept still has none.
  const arc=arcPosition(record,record.flownInches);
  return {...record,reach:round(record.flownInches+(was>0?left*now/was:left)),reachSpeed:now,...(arc===null?{}:{reachFrom:round(record.flownInches),reachArc:round(arc)})};
}
/**
 * How far along its first arc a jump is after `flown` inches (Sacha's ruling of 2026-12-25: a jump a hit in the air
 * has shortened follows the same arc shape over its new length, from the point of the hit). An untouched jump is
 * simply where it has flown to. After a hit, what was left of the first arc is fitted to the distance now left, so
 * the height is unbroken at the hit and the jump still comes down at its end. Null for a record saved after a hit
 * but before the arc was kept.
 */
export function arcPosition(record,flown) {
  if(record.reach===undefined)return Math.min(record.inches,Math.max(0,flown));
  if(record.reachFrom===undefined)return null;
  const span=record.reach-record.reachFrom;
  if(flown>=record.reach-EPSILON||span<=EPSILON)return record.inches;
  return record.reachArc+Math.max(0,flown-record.reachFrom)*(record.inches-record.reachArc)/span;
}
export const airborneRemaining=record=>isCatalogFlight(record)?Infinity:round(Math.max(0,flightEnd(record)-record.flownInches));
// `stamp`: the phase now, which is what ends a Catalog jump. A Classic jump ends with its distance.
export const flightComplete=(record,stamp)=>isCatalogFlight(record)?Number.isFinite(stamp)&&catalogFlightOver(record,stamp):airborneRemaining(record)<=EPSILON;

// One movement step in flight. Only straight movement is allowed, and the
// step may not carry the counter past the end of the jump; when less than the
// minimum move remains, a minimum move completes the flight.
export function airborneMove(record,{kind,distance},stamp) {
  if(isCatalogFlight(record))return catalogMove(record,{kind},stamp);
  if(kind!=="straight")throw new Error("An airborne vehicle cannot maneuver; it continues straight until it lands.");
  finite(distance,"Distance",{min:MIN_MOVE});
  const remaining=airborneRemaining(record);
  if(remaining<=EPSILON)throw new Error("The jump distance is complete; the GM must resolve the landing before this vehicle moves again.");
  const finishing=remaining<MIN_MOVE-EPSILON&&distance<=MIN_MOVE+EPSILON;
  if(distance>remaining+EPSILON&&!finishing)throw new Error(remaining<MIN_MOVE-EPSILON
    ?`Only ${remaining}" of flight remain; one ${MIN_MOVE}" move completes it, then the GM resolves the landing.`
    :`Only ${remaining}" of flight remain; move that far, then the GM resolves the landing.`);
  return airborneTravel(record,distance);
}
// A flight record after the given travel, capped at the jump distance.
export const airborneTravel=(record,distance)=>isCatalogFlight(record)?record:({...record,flownInches:round(Math.min(flightEnd(record),record.flownInches+Math.max(0,distance)))});

// Off the ground: in a jump flight or falling (Classic p. 16 says "in flight"
// of both). A present record counts even when it is unreadable.
export const offGround=local=>local?.airborne!=null||local?.falling!=null;
// Weapon fire from a vehicle in flight or falling. A present but unreadable record is
// still treated as airborne, so a malformed record never removes the penalty.
// `local` is the vehicle's turn state: the vehicle's own weapons use it, and
// so do personal weapons and hand-thrown grenades used by someone aboard
// (Sacha's decision, 2026-12-23). Tripod weapons are not included.
export const airborneFireModifier=local=>offGround(local)?AIRBORNE_RESTRICTIONS.fireModifier:0;
// A dropped weapon fired from a vehicle in flight spends its shot and firing
// action and places nothing (Sacha's decision, 2026-12-23). This covers mines
// of every trigger, spikes, oil, burning oil, smoke and paint. An unreadable
// record counts as airborne here too.
export const airborneDropWasted=local=>offGround(local);

// A landing in progress keeps its slope, every die it rolled (in order) and
// the facts its outcome was worked out from. The service applies the whole
// landing in one write that also removes the flight record; a retry replays
// the dice and stops for the GM if the facts changed.
const plainObject=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const keptRoll=value=>{
  const match=plainObject(value)&&typeof value.formula==="string"?/^([12])d6$/.exec(value.formula):null;
  return Boolean(match)&&Array.isArray(value.dice)&&value.dice.length===Number(match[1])&&value.dice.every(entry=>Number.isInteger(entry)&&entry>=1&&entry<=6)&&value.total===value.dice.reduce((sum,entry)=>sum+entry,0);
};
function readLanding(value) {
  if(!plainObject(value))throw new TypeError("Landing record");
  choice(value.slope,LANDING_SLOPES,"landing slope");
  if(!Array.isArray(value.dice)||!value.dice.every(keptRoll)||!plainObject(value.facts)||!Array.isArray(value.facts.tires))throw new TypeError("Landing record");
  return value;
}
