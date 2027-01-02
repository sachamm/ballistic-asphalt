// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for vehicle movement and hazard commands. These run
// the same checks and leaf rules as the speed, move and hazard services, in the
// same order, for checks that depend only on this vehicle, its driver and the
// current phase. Typed values, other participants' movement order, the scene
// counter and its contacts are checked when the command is sent. The service
// stays authoritative; this never permits or blocks a command.
// Each reason is the service's exact refusal. Remedies are generic rule
// statements; they never predict a later phase, distance or speed outcome.
import {autopilotRefusal,pilotDriving} from "./autopilot.mjs";
import {changeSpeed,consumeMovement,phaseAllowancePlan,speedChangeBlocker} from "./movement.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {operationBlocksDriving} from "./grenade-readiness.mjs";
import {installedWorking} from "./equipment.mjs";
import {motiveSupply,engineAccelerationRefusal} from "./gasoline.mjs";
import {tireCondition} from "./tires.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {phaseStamp} from "./hazards.mjs";
import {representedOnFoot,resting} from "./pedestrians.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {rolledReason} from "./crash-endings.mjs";
import {cycleDown,FALLEN_REASON} from "./fallen-cycle.mjs";
import {controllerId,substituteManeuverRefusal,substituteSpeedRefusal} from "./substitute-driver.mjs";
import {helicopterClimbDeduction} from "./helicopters.mjs";

// One speed change per vehicle per turn is keyed to the encounter and turn;
// movement and maneuvers are keyed to the phase.
export const speedTurnKey=state=>`${state.id}:${state.turn}`;
export const movementPhaseKey=state=>`${state.id}:${state.turn}:${state.phase}`;

const blocker=(reason,remedy="")=>({reason,remedy});
const SPECIAL_REMEDY="Use Continue special maneuver on each phase with movement until it ends.";
const CRASH_REMEDY="Use Resolve forced state in the Tactical Bar first.";
// Maneuver explanations are shown only while straight movement is admitted.
const STRAIGHT_REMEDY="Straight movement is still allowed this phase.";

// This phase's movement record. A record from an earlier phase starts fresh.
export function phaseTurnState(turnState,state) {
  const local=turnState??{};
  return local.phase===movementPhaseKey(state)?local:{...local,phase:movementPhaseKey(state),spent:0,maneuvered:false,maneuver:0};
}

// Whether the vehicle itself moved this phase. A path recorded earlier in the
// turn does not count, and neither does movement the GM waived, which uses up
// the phase's allowance with the counter left where it was.
export function movedThisPhase(turnState,state) {
  const local=phaseTurnState(turnState,state),waived=local.waivedMovement;
  return (local.spent??0)-(waived?.phase===movementPhaseKey(state)?waived.distance:0)>1e-8;
}
// The turn-state patch for a GM's waiver of what is left of this phase's movement.
export function waiveMovement(turnState,state,allowance) {
  const phase=movementPhaseKey(state),local=phaseTurnState(turnState,state),spent=local.spent??0,earlier=local.waivedMovement;
  return {spent:allowance,waivedMovement:{phase,distance:allowance-spent+(earlier?.phase===phase?earlier.distance:0)}};
}

export const wheelsDisabled=(vehicle,items)=>tireCondition(vehicle.tires??[],{family:vehicleFamily(vehicle.design?.body),activeSuspension:installedWorking(items,"activeSuspension")}).immobilized;
const outsideCrew=(person,state)=>representedOnFoot(person.system,state.participants?.includes(person.uuid));

// Mirrors the driver lookup used by the speed command. `driver` is the assigned
// driver's record ({uuid,type,system}) or null; `vehicleUuid` this vehicle's.
function driverCommandBlocker({vehicle,driver,vehicleUuid,state}) {
  const person=controllerId(vehicle)?driver:null;
  if(!person||person.type!=="driver")return blocker("Assign an appropriate crew member first.","Assign a driver to this vehicle between encounters.");
  if(!controlsAvailable(person.system))return blocker("This crew member cannot act.","The driver must be conscious and not stunned.");
  if(outsideCrew(person,state))return blocker("This crew member is on foot.","The driver must board this vehicle first.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicleUuid&&!vehicle.guidance?.operatorId)return blocker("This crew member occupies another vehicle.","The driver must leave the other vehicle and board this one.");
  if(person.system.boarding?.encounter)return blocker("This crew member is busy with a door or seat action.","The driver's door or seat action must finish first.");
  if(operationBlocksDriving(person.system))return blocker("This crew member is busy with personal equipment.","The driver's personal equipment action must finish first.");
  if(resting(person.system.pedestrian??{}))return blocker("This crew member must finish resting.","The driver must complete the required rest first.");
  return null;
}

// Mirrors the move planner's driver inputs: an able driver at the controls.
function driverAtControls({vehicle,driver,vehicleUuid,state}) {
  const person=controllerId(vehicle)?driver:null;
  if(!person||!controlsAvailable(person.system)||outsideCrew(person,state)||operationBlocksDriving(person.system)||resting(person.system.pedestrian??{})||(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicleUuid&&!vehicle.guidance?.operatorId))return {available:false,busy:false};
  return {available:person.system.health?.value>=2,busy:Boolean(person.system.boarding?.encounter)};
}

const destroyed=vehicle=>vehicle.destroyed?blocker("This vehicle is destroyed."):null;

// Returns null when no vehicle-, driver- or phase-level rule blocks a speed
// change, or {reason, remedy}. Typed targets that reverse, exceed the powered
// limit or exceed acceleration are checked when the command is sent.
export function vehicleSpeedBlocker({vehicle,items=[],driver=null,vehicleUuid,state,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  if(vehicle.rocketFrameBent)return blocker("A bent frame prevents driving.");
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state);
  if(local.special)return blocker("Complete the special maneuver before changing speed.",SPECIAL_REMEDY);
  if(local.crash?.kind==="roll")return blocker("A rolling vehicle is out of the driver's control until it stops.",CRASH_REMEDY);
  if(local.crash?.kind==="vault")return blocker("A vaulting vehicle is out of the driver's control.",CRASH_REMEDY);
  if(local.rolledTo&&!local.rolledTo.drivable)return blocker(rolledReason(local.rolledTo));
  if(cycleDown(local))return blocker(FALLEN_REASON);
  if(wheelsDisabled(vehicle,items))return blocker("Missing wheels prevent acceleration and braking; this vehicle coasts at 30 mph less each turn.","The GM can record replacement wheels between encounters.");
  if(isDeluxeRuleset(ruleset)) {
    if(state.accStage?.revealedTurn===speedTurnKey(state))return blocker("Turn speeds have already been revealed for this turn.","Wait until next turn's Phase 1 before changing speed.");
    const phaseGate=speedChangeBlocker({phase:state.phase,movementStarted:state.movementStarted,changed:local.speedChangedTurn===speedTurnKey(state),ruleset});
    if(phaseGate)return blocker(phaseGate,/already changed/.test(phaseGate)?"Each vehicle may change speed once per turn.":"Speed changes are only permitted in Phase 1 before movement begins.");
  } else if(state.movementStarted)return blocker("Change speed before movement starts in this phase.","Speed can change only before any counter moves in a phase.");
  if(vehicle.autopilot?.engaged) {
    const offline=autopilotRefusal(vehicle,items,{encounterId:state.id});
    if(offline)return blocker(offline,"Restore the equipment or disengage the autopilot.");
  } else {
    const crew=driverCommandBlocker({vehicle,driver,vehicleUuid,state});if(crew)return crew;
  }
  const substitute=!vehicle.autopilot?.engaged&&substituteSpeedRefusal(vehicle,driver?.system,state);if(substitute)return blocker(substitute);
  try{
    // Holding the current speed needs no acceleration and cannot reverse, so
    // only the once-per-turn limit can refuse it.
    changeSpeed({speed:vehicle.speed,target:vehicle.speed,acceleration:vehicle.acceleration,topSpeed:vehicle.topSpeed,body:vehicle.design?.body??"midsize",phase:state.phase,movementStarted:state.movementStarted,changed:local.speedChangedTurn===speedTurnKey(state),stoppedTurn:local.stoppedTurn,previousDirection:local.lastDirection??1,ruleset});
  }catch(error){return blocker(error.message,/already changed/.test(error.message)?"Each vehicle may change speed once per turn.":"");}
  return null;
}

// Returns null when acceleration is possible, or {reason, remedy} when only
// braking or holding speed would be legal. Reported only when the speed change
// itself is otherwise available.
export function vehicleAccelerationBlocker({vehicle,items=[]}) {
  if(!installedWorking(items,"plant")||motiveSupply(vehicle,items)<=0||vehicle.ignition?.running===false)return blocker("Acceleration requires a running operational power unit with fuel remaining.","This limit does not apply to holding or reducing speed.");
  if(engineAccelerationRefusal(items))return blocker(engineAccelerationRefusal(items),"This limit does not apply to holding or reducing speed.");
  return null;
}

const phaseAllowance=(vehicle,local,state,ruleset)=>phaseAllowancePlan(vehicle.speed,state,local,{ruleset,climbDeduct:helicopterClimbDeduction(local.heli,state.phase,speedTurnKey(state))}).allowance;

// Returns null when this vehicle could commit at least a quarter-inch straight
// move this phase, or {reason, remedy}. Movement order, the scene counter and
// contacts with other counters are checked when the command is sent.
export function vehicleMoveBlocker({vehicle,state,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state);
  if(local.special)return blocker("Continue the pending special maneuver instead of choosing another move.",SPECIAL_REMEDY);
  if(local.crash&&!(local.crash.notBefore>phaseStamp(state,ruleset)))return blocker("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.",CRASH_REMEDY);
  const allowance=phaseAllowance(vehicle,local,state,ruleset);
  try{consumeMovement({allowance,spent:local.spent,maneuvered:local.maneuvered},{distance:0.25,kind:"straight",speed:vehicle.speed});}
  catch(error){return blocker(error.message,vehicle.speed===0?"A stopped vehicle has no movement until its speed changes.":"Each phase's movement comes from the vehicle's current speed on the movement chart.");}
  return null;
}

// Returns null when a maneuver other than straight movement could be legal
// this phase, or {reason, remedy} when only straight movement would be. Use
// only when straight movement itself is available.
export function vehicleManeuverBlocker({vehicle,items=[],driver=null,vehicleUuid,state,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  if(vehicle.rocketFrameBent)return blocker("A bent frame prevents driving.");
  const local=phaseTurnState(vehicle.turnState,state);
  if(wheelsDisabled(vehicle,items))return blocker("Missing wheels prevent steering.","Only straight movement is legal while wheels are missing.");
  if(local.crash)return blocker("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.",STRAIGHT_REMEDY);
  const controls=pilotDriving(vehicle,items,{encounterId:state.id})?{available:true,busy:false}:driverAtControls({vehicle,driver,vehicleUuid,state});
  if(!controls.available)return blocker("A driverless vehicle continues straight.","Without an able driver at the controls, only straight movement is legal.");
  if(controls.busy)return blocker("The driver is busy with a door or seat action.",STRAIGHT_REMEDY);
  const substitute=!vehicle.autopilot?.engaged&&substituteManeuverRefusal(vehicle,driver?.system,state);if(substitute)return blocker(substitute,STRAIGHT_REMEDY);
  const allowance=phaseAllowance(vehicle,local,state,ruleset),phase={allowance,spent:local.spent,maneuvered:local.maneuvered};
  // Ordinary maneuvers take a one-inch move; a pivot takes the complete half-move at 5 mph.
  const attempt=(distance,kind)=>{try{consumeMovement(phase,{distance,kind,speed:vehicle.speed});return null;}catch(error){return error.message;}};
  const ordinary=attempt(1,"bend");
  if(!ordinary||!attempt(0.25,"pivot"))return null;
  if(/one maneuver/.test(ordinary))return blocker(ordinary,STRAIGHT_REMEDY);
  return blocker(ordinary,`Ordinary maneuvers need a one-inch move within this phase's whole inches, and a pivot needs the complete unspent half-move at 5 mph. ${STRAIGHT_REMEDY}`);
}

// Hazard and control rolls are refused only by the encounter itself once the
// vehicle takes part; the typed difficulty is checked when the command is sent.
export function vehicleHazardBlocker({vehicle}) {
  return destroyed(vehicle);
}
