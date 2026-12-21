// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for vehicle movement and hazard commands. These run
// the same checks and leaf rules as the speed, move and hazard services, in the
// same order, for checks that depend only on this vehicle, its driver and the
// current phase. Typed values, other participants' movement order, the scene
// counter and its contacts are checked when the command is sent. The service
// stays authoritative; this never permits or blocks a command.
import {changeSpeed,consumeMovement,movementSchedule} from "./movement.mjs";
import {installedWorking} from "./equipment.mjs";
import {tireCondition} from "./tires.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {phaseStamp} from "./hazards.mjs";
import {representedOnFoot,resting} from "./pedestrians.mjs";
import {controlsAvailable} from "./personal-effects.mjs";

// One speed change per vehicle per turn is keyed to the encounter and turn;
// movement and maneuvers are keyed to the phase.
export const speedTurnKey=state=>`${state.id}:${state.turn}`;
export const movementPhaseKey=state=>`${state.id}:${state.turn}:${state.phase}`;

const blocker=(reason,remedy="")=>({reason,remedy});
const SPECIAL_REMEDY="Use Continue special maneuver on each phase with movement until it ends.";
const CRASH_REMEDY="Use Resolve next crash movement first.";

// This phase's movement record. A record from an earlier phase starts fresh.
export function phaseTurnState(turnState,state) {
  const local=turnState??{};
  return local.phase===movementPhaseKey(state)?local:{...local,phase:movementPhaseKey(state),spent:0,maneuvered:false,maneuver:0};
}

const wheelsDisabled=(vehicle,items)=>tireCondition(vehicle.tires??[],{family:vehicleFamily(vehicle.design?.body),activeSuspension:installedWorking(items,"activeSuspension")}).immobilized;
const driverMember=vehicle=>(vehicle.crew??[]).find(member=>member.role==="driver");
const outsideCrew=(person,state)=>representedOnFoot(person.system,state.participants?.includes(person.uuid));

// Mirrors the driver lookup used by the speed command. `driver` is the assigned
// driver's record ({uuid,type,system}) or null; `vehicleUuid` this vehicle's.
function driverCommandBlocker({vehicle,driver,vehicleUuid,state}) {
  const person=driverMember(vehicle)?driver:null;
  if(!person||person.type!=="driver")return blocker("Assign an appropriate crew member first.","Assign a driver to this vehicle between encounters.");
  if(!controlsAvailable(person.system))return blocker("This crew member cannot act.","The driver must be conscious and not stunned.");
  if(outsideCrew(person,state))return blocker("This crew member is on foot.","The driver must board this vehicle first.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicleUuid)return blocker("This crew member occupies another vehicle.","The driver must leave the other vehicle and board this one.");
  if(person.system.boarding?.encounter)return blocker("This crew member is busy with a door or seat action.","Wait until the driver's door or seat action is finished.");
  if(person.system.personalOperation?.encounter)return blocker("This crew member is busy with personal equipment.","Wait until the driver's personal equipment action is finished.");
  if(resting(person.system.pedestrian??{}))return blocker("This crew member must finish resting.","The driver can act once the required rest is complete.");
  return null;
}

// Mirrors the move planner's driver inputs: an able driver at the controls.
function driverAtControls({vehicle,driver,vehicleUuid,state}) {
  const person=driverMember(vehicle)?driver:null;
  if(!person||!controlsAvailable(person.system)||outsideCrew(person,state)||person.system.personalOperation?.encounter||resting(person.system.pedestrian??{})||(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicleUuid))return {available:false,busy:false};
  return {available:person.system.health?.value>=2,busy:Boolean(person.system.boarding?.encounter)};
}

// The next phase with scheduled movement at the current speed, after this one.
// Phase schedules repeat each turn, so a later phase may fall in the next turn.
export function nextMovementPhase(speed,phase) {
  const schedule=movementSchedule(speed);
  for(let next=phase+1;next<=schedule.length;next++)if(schedule[next-1]>0)return {phase:next,nextTurn:false};
  const first=schedule.findIndex(allowance=>allowance>0);
  return first<0?null:{phase:first+1,nextTurn:true};
}
const nextMovementText=(speed,phase)=>{const next=nextMovementPhase(speed,phase);return next?`At its current speed it next moves in phase ${next.phase}${next.nextTurn?" of the next turn":""}.`:"";};

const destroyed=vehicle=>vehicle.destroyed?blocker("This vehicle is destroyed."):null;

// Returns null when no vehicle-, driver- or phase-level rule blocks a speed
// change, or {reason, remedy}. Typed targets that reverse, exceed the powered
// limit or exceed acceleration are checked when the command is sent.
export function vehicleSpeedBlocker({vehicle,items=[],driver=null,vehicleUuid,state}) {
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state);
  if(local.special)return blocker("Complete the special maneuver before changing speed.",SPECIAL_REMEDY);
  if(wheelsDisabled(vehicle,items))return blocker("Missing wheels prevent acceleration and braking; this vehicle coasts at 30 mph less each turn.","The GM can record replacement wheels between encounters.");
  if(state.movementStarted)return blocker("Change speed before movement starts in this phase.","Change speed at the start of a phase, before any counter moves.");
  const crew=driverCommandBlocker({vehicle,driver,vehicleUuid,state});if(crew)return crew;
  try{
    // Holding the current speed needs no acceleration and cannot reverse, so
    // only the once-per-turn limit can refuse it.
    changeSpeed({speed:vehicle.speed,target:vehicle.speed,acceleration:vehicle.acceleration,topSpeed:vehicle.topSpeed,changed:local.speedChangedTurn===speedTurnKey(state),stoppedTurn:local.stoppedTurn,previousDirection:local.lastDirection??1});
  }catch(error){return blocker(error.message,/already changed/.test(error.message)?"Speed can change again next turn.":"");}
  return null;
}

// Returns null when acceleration is possible, or {reason, remedy} when only
// braking or holding speed would be legal. Reported only when the speed change
// itself is otherwise available.
export function vehicleAccelerationBlocker({vehicle,items=[]}) {
  if(!installedWorking(items,"plant")||vehicle.power?.value<=0||vehicle.ignition?.running===false)return blocker("Acceleration requires a running operational power unit with fuel remaining.","Braking or holding the current speed is still allowed.");
  return null;
}

// Returns null when this vehicle could commit at least a quarter-inch straight
// move this phase, or {reason, remedy}. Movement order, the scene counter and
// contacts with other counters are checked when the command is sent.
export function vehicleMoveBlocker(input) {
  const {vehicle,state}=input;
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state);
  if(local.special)return blocker("Continue the pending special maneuver instead of choosing another move.",SPECIAL_REMEDY);
  if(local.crash&&!(local.crash.notBefore>phaseStamp(state)))return blocker("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.",CRASH_REMEDY);
  const allowance=movementSchedule(vehicle.speed)[state.phase-1];
  try{consumeMovement({allowance,spent:local.spent,maneuvered:local.maneuvered},{distance:0.25,kind:"straight",speed:vehicle.speed});}
  catch(error){
    if(vehicle.speed===0)return blocker(error.message,stoppedRemedy(input,local));
    return blocker(error.message,[allowance===0?"This vehicle has no movement scheduled this phase.":"This vehicle has used its movement for this phase.",nextMovementText(vehicle.speed,state.phase)].join(" "));
  }
  return null;
}

// A stopped vehicle moves only after a speed change. Advice comes from the
// same speed and acceleration blockers the Change speed control explains, and
// promises movement this phase only if some speed the vehicle can reach now
// (checked by the speed command's own rules) has movement in this phase.
function stoppedRemedy(input,local) {
  const {vehicle,state}=input,stopped="A stopped vehicle has no movement.";
  const speed=vehicleSpeedBlocker(input);
  if(speed)return `${stopped} Its speed cannot change now: ${speed.reason}`;
  const acceleration=vehicleAccelerationBlocker(input);
  if(acceleration)return `${stopped} It cannot accelerate now: ${acceleration.reason}`;
  const reachable=[];
  for(const direction of [1,-1]) {
    if(direction<0&&vehicleFamily(vehicle.design?.body)==="cycle")continue;
    for(let target=2.5*direction;Math.abs(target)<=Math.abs(vehicle.acceleration??0);target+=2.5*direction) {
      try{changeSpeed({speed:0,target,acceleration:vehicle.acceleration,topSpeed:vehicle.topSpeed,changed:false,stoppedTurn:local.stoppedTurn,previousDirection:local.lastDirection??1});reachable.push(target);}catch{/* Not a legal target now. */}
    }
  }
  if(reachable.some(target=>movementSchedule(target)[state.phase-1]>0))return `${stopped} Change speed before movement starts to move this phase.`;
  if(reachable.length)return `${stopped} No speed it can reach now moves in this phase; a speed change now gives movement in a later phase.`;
  return `${stopped} No speed change is possible now.`;
}

// Returns null when a maneuver other than straight movement could be legal
// this phase, or {reason, remedy} when only straight movement would be. Use
// only when straight movement itself is available.
export function vehicleManeuverBlocker({vehicle,items=[],driver=null,vehicleUuid,state}) {
  const local=phaseTurnState(vehicle.turnState,state);
  if(wheelsDisabled(vehicle,items))return blocker("Missing wheels prevent steering.","Only straight movement is legal until the GM records replacement wheels between encounters.");
  if(local.crash)return blocker("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.","Move straight now. Maneuvers are possible once the crash is resolved.");
  const controls=driverAtControls({vehicle,driver,vehicleUuid,state});
  if(!controls.available)return blocker("A driverless vehicle continues straight.","An assigned, able driver in this vehicle is needed to maneuver.");
  if(controls.busy)return blocker("The driver is busy with a door or seat action.","Move straight now, or maneuver once the driver's door or seat action is finished.");
  const allowance=movementSchedule(vehicle.speed)[state.phase-1],phase={allowance,spent:local.spent,maneuvered:local.maneuvered};
  // Ordinary maneuvers take a one-inch move; a pivot takes the complete half-move at 5 mph.
  const attempt=(distance,kind)=>{try{consumeMovement(phase,{distance,kind,speed:vehicle.speed});return null;}catch(error){return error.message;}};
  const ordinary=attempt(1,"bend");
  if(!ordinary||!attempt(0.25,"pivot"))return null;
  if(/one maneuver/.test(ordinary))return blocker(ordinary,"Move straight now. Another maneuver is possible in a later phase with enough movement.");
  return blocker(ordinary,"A maneuver needs a full one-inch move from this phase's whole inches. Move straight now, or maneuver in a later phase.");
}

// Hazard and control rolls are refused only by the encounter itself once the
// vehicle takes part; the typed difficulty is checked when the command is sent.
export function vehicleHazardBlocker({vehicle}) {
  return destroyed(vehicle);
}
