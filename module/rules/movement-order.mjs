// SPDX-License-Identifier: GPL-3.0-only
// Who moves before whom within a phase (Classic p. 8). Faster movers finish first. Between vehicles at the same speed,
// the one whose driver has the faster reflexes chooses when to move (Sacha's ruling of 2026-12-25: the game enforces
// it). It moves when it likes, or lets the others go first; until it does either, they wait.
// The reflexes compared are the whole reflex roll saved at the start of the fight (p. 9): die, skill and modifiers.
import {controllerId} from "./substitute-driver.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {representedOnFoot} from "./pedestrians.mjs";
import {movementPhaseKey} from "./movement-readiness.mjs";

// No roll to compare: nobody able at the controls, or someone who did not make this fight's roll. Such a vehicle never
// chooses, and waits for one whose driver can.
export const NO_REFLEXES="none";
// This fight's record has no readable roll (it began before rolls were kept, say): no order is enforced for it.
export const REFLEXES_UNRECORDED="unrecorded";

// `driver` is the record of whoever has the controls ({uuid,system}), or nothing.
export function driverReflexes({system,uuid},driver,state) {
  const check=system.turnState?.reflexCheck;
  if(check?.version!==1||check.encounterId!==state.id)return REFLEXES_UNRECORDED;
  if(check.status==="not-rolled")return NO_REFLEXES;
  if(check.status!=="rolled"||!Number.isSafeInteger(check.total))return REFLEXES_UNRECORDED;
  const able=driver&&controllerId(system)&&driver.uuid===check.driverUuid&&controlsAvailable(driver.system)
    &&!representedOnFoot(driver.system,(state.participants??[]).includes(driver.uuid))
    &&(!driver.system.seatedVehicle||driver.system.seatedVehicle===uuid);
  return able?check.total:NO_REFLEXES;
}
// The driver has let the others at this speed go first, for this phase.
export const movementHeld=(turnState,state)=>turnState?.heldMove===movementPhaseKey(state);

// Both are {onFoot,speed,reflexes,held}. A tie leaves either free to go first: the page doesn't settle it.
export function choosesBefore(other,mover) {
  if(other.onFoot||mover.onFoot||other.speed!==mover.speed||other.held||typeof other.reflexes!=="number")return false;
  return mover.reflexes===NO_REFLEXES||typeof mover.reflexes==="number"&&other.reflexes>mover.reflexes;
}
// Whether `other` must finish moving before `mover`. A vehicle also waits for a pedestrian at its own speed; a
// pedestrian waits only for something faster.
export const movesBefore=(other,mover)=>other.speed>mover.speed||(!mover.onFoot&&other.onFoot&&other.speed===mover.speed)||choosesBefore(other,mover);

// Who comes first among those at one speed: the driver still to choose with the best reflexes. The rest have no order.
export const choiceRank=mover=>mover.held||typeof mover.reflexes!=="number"?-1000:mover.reflexes;

// The refusal for a move out of order, or null. `others` also carry {name,remaining}. It names whoever goes first of
// all: the fastest, then a pedestrian, then the best reflexes.
export function movementOrderRefusal(others,mover) {
  const [first]=others.filter(other=>other.remaining>0&&movesBefore(other,mover))
    .sort((a,b)=>b.speed-a.speed||Number(Boolean(b.onFoot))-Number(Boolean(a.onFoot))||choiceRank(b)-choiceRank(a));
  if(!first)return null;
  return choosesBefore(first,mover)
    ?{code:"movement-choice",message:`${first.name} is at the same speed and its driver has the better reflexes, so it chooses first: it moves, or lets the others go first.`}
    :{code:"movement-order",message:`${first.name} has movement to resolve first.`};
}
