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
import {projectParticipantMovement} from "./movement-obligations.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const GM_ONLY="Only the GM can perform this action.";
// The generic remedy for refusals whose fix these rules do not compute.
export const GENERIC_ENCOUNTER_REMEDY="Resolve that first, then try again.";

// Movement this participant still owes in the current phase, as the phase
// advance counts it. `participant` is {type,system} with optional pre-resolved
// fields (`towed`, `carried`, `footSpeed`, `footAllowance`,
// `pedestrianAllowanceOptions`).
export function participantMovementLeft(participant,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(!participant?.system)throw new TypeError("Participant record is missing system data.");
  const effectiveState=state&&state.active===undefined?{...state,active:true}:state;
  return projectParticipantMovement(participant,effectiveState,{ruleset}).remaining;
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
export function nextPhaseBlocker({user,state,participants,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  if(!user?.isGM)return blocker(GM_ONLY);
  if(!state.active)return blocker("The phase has changed; refresh before advancing.");
  if(isDeluxeRuleset(ruleset)&&state.phase===1&&!state.movementStarted&&state.accStage?.turn===`${state.id}:${state.turn}`&&Object.values(state.accStage?.locked??{}).some(Boolean)) {
    return blocker("Reveal locked turn speeds before advancing Phase 1.","Use Reveal speeds first.");
  }
  if(state.pendingSweeps?.length)return blocker("Resolve pending area-sweep casualty selection before advancing the phase.",GENERIC_ENCOUNTER_REMEDY);
  for(const actor of participants) {
    if(!actor?.system)throw new TypeError("Participant record is missing system data.");
    if(actor.system.destroyed)continue;
    // The service's refusal already names its own remedy (decline or waive).
    if(participantMovementLeft(actor,state,{ruleset})>0)return blocker(`${actor.name} still has movement to resolve. ${actor.type==="driver"?"Finish or decline its remaining steps.":"The GM may explicitly waive it."}`);
  }
  return null;
}

// One entry per non-empty recovery queue that ending would drop, in check order.
export function outstandingRecovery(state) {
  return [
    state.pendingSweeps?.length&&{reason:"Resolve pending area-sweep casualty selection before ending the encounter.",remedy:GENERIC_ENCOUNTER_REMEDY},
    state.pending?.length&&{reason:"Resolve pending phase damage before ending the encounter.",remedy:"Resolve damage & next phase applies the queued damage."},
    state.grenades?.length&&{reason:"Resolve active grenade flights and timers before ending the encounter.",remedy:"Grenade flights and timers resolve as phases advance."},
    // Reported, never blocking.
    Array.isArray(state.explosives)&&state.explosives.length&&{reason:`${state.explosives.length} emplaced explosive${state.explosives.length===1?"":"s"} remain${state.explosives.length===1?"s":""} active and carry over to the next encounter on the same scene.`,remedy:"Trigger or let timers expire, or resolve them between encounters.",blocks:false},
    Array.isArray(state.reconcile)&&state.reconcile.length&&{reason:`${state.reconcile.length} interrupted hit step${state.reconcile.length===1?"":"s"} still to reconcile.`,remedy:"Acknowledge each on a record sheet once reconciled.",blocks:false}
  ].filter(Boolean);
}

export function endEncounterBlocker({user,state}) {
  if(!user?.isGM)return blocker(GM_ONLY);
  const first=outstandingRecovery(state).find(entry=>entry.blocks!==false);
  return first?blocker(first.reason,first.remedy):null;
}
