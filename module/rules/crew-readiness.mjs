// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for crew-operated vehicle mechanisms: concealed
// turrets and retractable wheelguard pairs. These run the same checks and leaf
// rules as the turret and wheelguard services, in the same order, for checks
// that depend only on this vehicle and its equipment. The selected crew
// member (on foot, busy, a passenger or already acted this turn) is checked
// when the command is sent. The service stays authoritative; this never
// permits or blocks a command.
import {wheelguardPair} from "./wheelguards.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const MOVING_REMEDY="It finishes five phases after its firing action.";

// Mirrors the encounter check made before any crew mechanism command.
const destroyed=vehicle=>vehicle?.destroyed?blocker("This vehicle is destroyed."):null;

// Returns null when no vehicle- or turret-level rule blocks raising
// (raised=true) or concealing (raised=false) this concealed turret, or
// {reason, remedy}. `vehicle` is the vehicle's system data and `turret` an
// item (plain object with `system`).
export function concealedTurretBlocker({turret,raised,vehicle}) {
  const wrecked=destroyed(vehicle);
  if(wrecked)return wrecked;
  const data=turret?.system;
  if(!data||data.kind!=="turret"||!data.popUp||data.location==="cargo")return blocker("Choose an installed concealed turret.");
  if(data.durability.value<=0)return blocker("The turret mechanism is disabled.","Repair the turret between encounters.");
  if(data.turretOperation?.encounter)return blocker("This turret is already moving.",MOVING_REMEDY);
  if(data.turretRaised===raised)return blocker("The turret is already in that position.",raised?"Choose Conceal turret to lower it.":"Choose Raise turret to expose it.");
  return null;
}

// Returns null when no vehicle-, actuator- or wheelguard-level rule blocks
// raising (raised=true) or retracting (raised=false) this pair, or
// {reason, remedy}. `items` are the vehicle's embedded items.
export function guardPairBlocker({actuator,raised,items=[],vehicle}) {
  const wrecked=destroyed(vehicle);
  if(wrecked)return wrecked;
  const data=actuator?.system;
  if(!data||data.kind!=="guardActuator"||data.location==="cargo")return blocker("Choose an installed pair of retractable wheel guards.");
  const design=vehicle.design;
  let guards;
  try{guards=wheelguardPair(items,data.guardMembers,design);}
  catch(error){
    // Only the rule's own refusals are explained; unreadable records are not.
    if(error?.constructor!==Error)throw error;
    return blocker(error.message,"Choose this pair's wheel guards again between encounters.");
  }
  if(data.durability.value<=0)return blocker("The retractable wheel guards are disabled.","Repair the actuators between encounters.");
  if(guards.some(guard=>guard.system.durability.value<=0))return blocker("Replace the destroyed wheel guard before operating this pair.","Replacement happens between encounters.");
  if(data.guardOperation?.encounter)return blocker("This pair is already moving.",MOVING_REMEDY);
  if(guards.every(guard=>guard.system.guardRaised===raised))return blocker("This pair is already in that position.",raised?"Choose Retract wheel guards to lower it.":"Choose Raise wheel guards to raise it.");
  return null;
}
