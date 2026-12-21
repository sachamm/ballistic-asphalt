// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for the GM's encounter controls: Start scene
// encounter, Resolve damage & next phase and End encounter. Each blocker runs
// the checks startEncounter, advancePhase and the end-encounter branch make
// before they roll or write anything, in the same order, and returns the
// service's own refusal as `reason`. A `remedy` names a fix only where these
// same rules fix it exactly; otherwise it is generic. The services stay
// authoritative: this never permits or blocks a command.
// Record admission (rules profiles and supported records) is checked by the
// caller before these; a refusal there is left to the service.
import {movementSchedule} from "./movement.mjs";
import {pedestrianAllowance,pedestrianSpent} from "./pedestrians.mjs";
import {phaseTurnState} from "./movement-readiness.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const GM_ONLY="Only the GM can perform this action.";
// The generic remedy for refusals whose fix these rules do not compute.
export const GENERIC_ENCOUNTER_REMEDY="Resolve that first, then try again.";

// Movement this participant still owes in the current phase, as the phase
// advance counts it. `participant` is {type,system}.
export function participantMovementLeft({type,system},state) {
  if(type==="driver")return pedestrianAllowance(system,state)-pedestrianSpent(system,state);
  return movementSchedule(system.speed)[state.phase-1]-phaseTurnState(system.turnState,state).spent;
}

// `candidates` are the records startEncounter would consider: the viewed
// scene's vehicle tokens and pedestrian character tokens, or every vehicle
// when no scene is viewed (`scene` false).
export function startEncounterBlocker({user,state,candidates,scene}) {
  if(!user?.isGM)return blocker(GM_ONLY);
  if(state.active)return blocker("End the current encounter before starting another.","Use End encounter first.");
  if(!candidates.some(actor=>!actor.system.destroyed))return blocker("Place at least one vehicle or pedestrian in the scene.",scene
    ?"Only tokens on the viewed scene join: vehicles that are not destroyed, and characters whose token represents a pedestrian."
    :"No scene is viewed, so only vehicles that are not destroyed join.");
  return null;
}

// `participants` are the encounter's participant records in encounter order,
// as {name,type,system}; records that no longer resolve are omitted, as the
// phase advance skips them.
export function nextPhaseBlocker({user,state,participants}) {
  if(!user?.isGM)return blocker(GM_ONLY);
  if(!state.active)return blocker("The phase has changed; refresh before advancing.");
  if(state.pendingSweeps?.length)return blocker("Resolve pending area-sweep casualty selection before advancing the phase.",GENERIC_ENCOUNTER_REMEDY);
  for(const actor of participants) {
    if(actor.system.destroyed)continue;
    // The service's refusal already names its own remedy (decline or waive).
    if(participantMovementLeft(actor,state)>0)return blocker(`${actor.name} still has movement to resolve. ${actor.type==="driver"?"Finish or decline its remaining steps.":"The GM may explicitly waive it."}`);
  }
  return null;
}

// Every recovery queue the encounter keeps: work a phase change finishes or
// the GM resolves, which ending the encounter would silently drop. One entry
// per non-empty queue, in the order the service checks them.
export function outstandingRecovery(state) {
  return [
    state.pendingSweeps?.length&&{reason:"Resolve pending area-sweep casualty selection before ending the encounter.",remedy:GENERIC_ENCOUNTER_REMEDY},
    // The phase advance applies every queued hit before it changes phase.
    state.pending?.length&&{reason:"Resolve pending phase damage before ending the encounter.",remedy:"Resolve damage & next phase applies the queued damage."},
    state.mineDamage?.some(plan=>plan?.hits?.length)&&{reason:"Resolve the interrupted mine damage before ending the encounter.",remedy:"Resolve damage & next phase finishes it."},
    state.mineCleanup?.length&&{reason:"Remove the detonated mine counters still on the scene before ending the encounter.",remedy:"Resolve damage & next phase retries the removal; a counter the GM removes by hand is settled when the encounter ends."},
    state.grenades?.length&&{reason:"Resolve active grenade flights and timers before ending the encounter.",remedy:"Grenade flights and timers resolve as phases advance."}
  ].filter(Boolean);
}

export function endEncounterBlocker({user,state}) {
  if(!user?.isGM)return blocker(GM_ONLY);
  const [first]=outstandingRecovery(state);
  return first?blocker(first.reason,first.remedy):null;
}
