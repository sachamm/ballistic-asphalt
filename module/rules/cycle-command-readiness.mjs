// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for two vehicle commands that had no sheet control:
// jettisoning a sidecar (Classic p. 53) and checking cycle or body blades
// against a pedestrian the vehicle passed (pp. 53, 57). Each follows its
// service's checks in order for what the vehicle's record, its items and the
// encounter decide. The target, adjacency, a passenger still aboard the
// sidecar and other counters' unfinished movement are checked when the command
// is sent. The services stay authoritative; this never permits or blocks one.
import {isCycleBody} from "./cycles-trikes.mjs";
import {installedWorking} from "./equipment.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {movedThisPhase} from "./movement-readiness.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const taking=(vehicle,state)=>Boolean(state?.active)&&state.participants.includes(vehicle.uuid);

// Whether the sheet offers Jettison sidecar: a cycle with a sidecar attached and a jettison joining fitted.
export const sidecarJettisonOffered=(vehicle,items)=>isCycleBody(vehicle.system.design?.body??"")&&Boolean(vehicle.system.sidecar?.attached)&&items.some(item=>item.system.kind==="jettisonJoining"&&item.system.location!=="cargo");

// Returns null or {reason, remedy} for Jettison sidecar. `firer` is the crew
// member who would trigger it (a character's plain record) or null when there
// is none; leave it undefined to skip the crew checks, which then happen when
// the command is sent with the sheet's chosen Firer.
export function sidecarJettisonBlocker({vehicle,items=[],state,firer}) {
  const system=vehicle.system;
  if(!isCycleBody(system.design?.body??""))return blocker("Only cycles can jettison a sidecar.");
  if(!taking(vehicle,state))return blocker("Use the current encounter phase for an active cycle.","The sidecar can be jettisoned only during an encounter this cycle is in.");
  if(system.destroyed)return blocker("The cycle is destroyed.");
  if(!system.sidecar?.attached)return blocker("No sidecar is currently attached to this cycle.");
  if(!installedWorking(items,"jettisonJoining"))return blocker("An operational sidecar jettison joining is required.","Repair or replace the joining between encounters.");
  if(firer===undefined)return null;
  if(!firer)return blocker("Assign an appropriate crew member first.","Ask the GM to record this cycle's crew.");
  if(!controlsAvailable(firer.system))return blocker("This crew member cannot act.","The crew member must be conscious and not stunned.");
  if(firer.system.lastFired===`${state.id}:${state.turn}`)return blocker("This crew member has already taken a firing action this turn.","Jettison next turn, or with a crew member who has not fired.");
  return null;
}

// The blades a vehicle strikes with: a cycle's cycle blades, any other body's body blades.
export function bladeKind(vehicle) {
  const cycle=isCycleBody(vehicle.system.design?.body??"");
  return {cycle,kind:cycle?"cycleBlades":"bodyBlades",noun:cycle?"cycle":"vehicle",blades:cycle?"cycle blades":"body blades",title:cycle?"Cycle blades":"Body blades"};
}

// The record of one vehicle's blade check against one person in one phase.
export const bladePassKey=(state,vehicle,person)=>`${state.id}:${state.turn}:${state.phase}:${vehicle.uuid}:${person.uuid}`;

// Whether the sheet offers the blade check: the matching blades are fitted.
export const bladePassOffered=(vehicle,items)=>{const {kind}=bladeKind(vehicle);return items.some(item=>item.system.kind===kind&&item.system.location!=="cargo");};

// Returns null or {reason, remedy} for the blade check.
export function bladePassBlocker({vehicle,items=[],state}) {
  const system=vehicle.system,{cycle,kind,noun,blades}=bladeKind(vehicle);
  if(!taking(vehicle,state))return blocker(`Use the current encounter phase for an active ${noun}.`,`Blades are checked only during an encounter this ${noun} is in.`);
  if(system.destroyed)return blocker(`The ${noun} is destroyed.`);
  if(!installedWorking(items,kind))return blocker(`Operational ${blades} are required.`,"Repair or replace them between encounters.");
  if(!movedThisPhase(system.turnState,state))return blocker(`The ${noun} must move past the pedestrian in the current phase to strike with ${blades}.`,"Move this phase, then check the blades before the phase ends.");
  if(Math.abs(system.speed)<20)return blocker(`${cycle?"Cycle":"Body"} blades require at least 20 mph to inflict damage on an adjacent pass.`);
  return null;
}
