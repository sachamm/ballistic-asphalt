// SPDX-License-Identifier: GPL-3.0-only
// Persisted flight record for a jump in progress (Classic pp. 15-16).
// A vehicle in flight keeps its takeoff speed and heading: it cannot change
// speed, maneuver or start another jump, and its weapon fire takes -2.
import {AIRBORNE_RESTRICTIONS,LANDING_SLOPES,jumpLandingDifficulty,jumpLaunch} from "./jumping.mjs";
import {phaseStamp} from "./hazards.mjs";
import {movementSchedule,PHASES} from "./movement.mjs";
import {choice,die,finite} from "./validation.mjs";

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
export function flightLanding({speed,at,spent=0,remainingInches}) {
  const schedule=movementSchedule(speed);
  finite(spent,"Movement spent",{min:0});
  finite(remainingInches,"Remaining flight",{min:0});
  if(schedule.every(step=>step<=0))throw new RangeError("A stationary vehicle cannot complete a flight.");
  let stamp=phaseStamp(at),left=remainingInches,available=Math.max(0,schedule[stamp%PHASES]-spent);
  while(left>available+EPSILON) {
    left-=available;stamp++;available=schedule[stamp%PHASES];
  }
  return {turn:Math.floor(stamp/PHASES)+1,phase:stamp%PHASES+1};
}

export function jumpTakeoff({speed,angle,at,spent=0}) {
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
    expectedLanding:flightLanding({speed,at,spent,remainingInches:launch.inches})
  };
}

// Admits a saved flight record. Absence means grounded; anything else that is
// not a complete jump record is rejected rather than guessed at.
export function readAirborne(value) {
  if(value===undefined||value===null)return null;
  const invalid=()=>new Error("The saved flight record is unsupported; review this vehicle's turn state before continuing.");
  if(typeof value!=="object"||Array.isArray(value)||value.kind!=="jump")throw invalid();
  try {
    finite(value.angle,"Takeoff ramp angle",{min:15,max:45});
    // A launch needs more than 20 mph (Classic p. 15).
    if(!(finite(value.speed,"Takeoff speed",{min:20,max:300})>20))throw new RangeError("Takeoff speed");
    if(!(finite(value.feet,"Jump distance",{min:0})>0))throw new RangeError("Jump distance");
    if(!(finite(value.inches,"Jump distance",{min:0})>0))throw new RangeError("Jump distance");
    finite(value.flownInches,"Distance flown",{min:0,max:value.inches+EPSILON});
    phaseStamp(value.takeoff??{});
    // A flight's unique id (optional for records saved before ids existed).
    if(value.id!==undefined&&(typeof value.id!=="string"||!value.id))throw new TypeError("Flight id");
    if(value.expectedLanding!==undefined)phaseStamp(value.expectedLanding??{});
    // The distance must be the one this speed and ramp launch.
    const launch=jumpLaunch({speed:value.speed,angle:value.angle});
    if(!launch.launches||launch.feet!==value.feet||launch.inches!==value.inches)throw new RangeError("Jump distance");
    // Landing progress exists only once the whole jump distance is flown.
    if(value.landing!==undefined&&value.inches-value.flownInches>EPSILON)throw new RangeError("Landing before the flight ends");
    if(value.landing!==undefined)readLanding(value.landing,value.feet);
  } catch {
    throw invalid();
  }
  return value;
}

export const airborneRemaining=record=>round(Math.max(0,record.inches-record.flownInches));
export const flightComplete=record=>airborneRemaining(record)<=EPSILON;

// One movement step in flight. Only straight movement is allowed, and the
// step may not carry the counter past the end of the jump; when less than the
// minimum move remains, a minimum move completes the flight.
export function airborneMove(record,{kind,distance}) {
  if(kind!=="straight")throw new Error("An airborne vehicle cannot maneuver; it continues straight until it lands.");
  finite(distance,"Distance",{min:MIN_MOVE});
  const remaining=airborneRemaining(record);
  if(remaining<=EPSILON)throw new Error("The jump distance is complete; the GM must resolve the landing before this vehicle moves again.");
  const finishing=remaining<MIN_MOVE-EPSILON&&distance<=MIN_MOVE+EPSILON;
  if(distance>remaining+EPSILON&&!finishing)throw new Error(remaining<MIN_MOVE-EPSILON
    ?`Only ${remaining}" of flight remain; one ${MIN_MOVE}" move completes it, then the GM resolves the landing.`
    :`Only ${remaining}" of flight remain; move that far, then the GM resolves the landing.`);
  return {...record,flownInches:round(Math.min(record.inches,record.flownInches+distance))};
}

// Weapon fire from a vehicle in flight. A present but unreadable record is
// still treated as airborne, so a malformed record never removes the penalty.
export const airborneFireModifier=local=>local?.airborne!=null?AIRBORNE_RESTRICTIONS.fireModifier:0;

// Landing effects already applied, in the order they are applied. The hazard
// is last; its completion removes the whole flight record.
export const LANDING_STEPS=Object.freeze(["tires","hazard"]);

// A landing in progress keeps its rolled tire checks and the steps already
// applied, so a retry resumes without rolling or applying anything twice.
function readLanding(value,distanceFeet) {
  if(!value||typeof value!=="object"||Array.isArray(value))throw new TypeError("Landing record");
  choice(value.slope,LANDING_SLOPES,"landing slope");
  // The saved hazard must be the one the recorded flight and slope give.
  if(value.difficulty!==jumpLandingDifficulty({distanceFeet,slope:value.slope}).difficulty)throw new RangeError("Landing hazard");
  finite(value.totalTireDamage,"Landing tire damage",{min:0,integer:true});
  if(!Array.isArray(value.tireChecks)||!Array.isArray(value.applied))throw new TypeError("Landing record");
  // Steps run in order: tire damage, then the hazard. The tire step is
  // skipped (never marked) when the landing deals no tire damage.
  const steps=JSON.stringify(value.applied);
  if(!["[]",'["tires"]','["tires","hazard"]',...(value.totalTireDamage===0?['["hazard"]']:[])].includes(steps))throw new TypeError("Landing record");
  let damage=0;
  for(const check of value.tireChecks) {
    if(!check||typeof check!=="object")throw new TypeError("Landing record");
    finite(check.id,"Tire index",{min:0,integer:true});
    if(typeof check.eligible!=="boolean")throw new TypeError("Landing record");
    if(check.eligible)die(check.roll);else if(check.roll!==null)throw new TypeError("Landing record");
    // Classic p. 16: 1-3 on the tire die deals 1 point.
    if(check.damage!==(check.eligible&&check.roll<=3?1:0))throw new TypeError("Landing record");
    damage+=check.damage;
  }
  if(damage!==value.totalTireDamage)throw new TypeError("Landing record");
  // One check per tire, numbered 0 to n-1 in order; the service matches n to
  // the vehicle before applying anything.
  if(value.tireChecks.some((check,index)=>check.id!==index))throw new TypeError("Landing record");
  // Each tire's DP when the landing was rolled (`from`) and the DP its damage
  // leaves (`targets`): one non-negative whole number per tire, with each
  // target exactly the rolled damage below its starting DP.
  for(const list of [value.from,value.targets])if(!Array.isArray(list)||list.length!==value.tireChecks.length||list.some(entry=>!Number.isInteger(entry)||entry<0))throw new TypeError("Landing record");
  if(value.tireChecks.some((check,index)=>value.targets[index]!==Math.max(0,value.from[index]-check.damage)||(check.eligible&&value.from[index]===0)))throw new TypeError("Landing record");
  return value;
}
