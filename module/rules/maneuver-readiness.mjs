// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for the vehicle's pending-movement commands: Continue
// special maneuver, Resolve next crash movement and the GM's Waive remaining
// movement. These run the same checks as those services, in the same order,
// for checks that depend only on this vehicle, the viewer's GM status and the
// current phase. The scene counter, its contacts and other participants'
// movement order are checked when the command is sent. The service stays
// authoritative; this never permits or blocks a command.
// Each reason is the service's exact refusal. Remedies state the rule that
// produced it; they never predict a later phase, distance or speed outcome.
import {phaseAllowancePlan} from "./movement.mjs";
import {phaseStamp} from "./hazards.mjs";
import {phaseTurnState,movementPhaseKey} from "./movement-readiness.mjs";
import {CLASSIC_RULESET} from "./ruleset.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const CHART_REMEDY="Each phase's movement comes from the vehicle's current speed on the movement chart.";

// The encounter checks every one of these commands makes first. Callers show
// explanations only for participating vehicles, so only destruction remains.
const destroyed=vehicle=>vehicle.destroyed?blocker("This vehicle is destroyed."):null;
const remaining=(vehicle,state,local,ruleset)=>phaseAllowancePlan(vehicle.speed,state,local,{ruleset}).allowance-local.spent;

// Returns null when no vehicle- or phase-level rule refuses Continue special
// maneuver, or {reason, remedy}.
export function specialContinuationBlocker({vehicle,state,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state),operation=local.special;
  if(!operation)return blocker("No special maneuver is pending.");
  if(local.crash)return blocker("Resolve the pending crash instead.","Use Resolve forced state in the Tactical Bar; resolving a crash ends the special maneuver.");
  if(operation.notBefore>phaseStamp(state,ruleset))return blocker("Continue in the next phase with movement.","A special maneuver continues at most once per phase, and not in the phase where it began.");
  if(remaining(vehicle,state,local,ruleset)<=0)return blocker("Continue in the next phase with movement.",CHART_REMEDY);
  return null;
}

// Returns null when no vehicle- or phase-level rule refuses Resolve next crash
// movement, or {reason, remedy}.
export function crashResolutionBlocker({vehicle,state,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  const local=phaseTurnState(vehicle.turnState,state),crash=local.crash;
  if(!crash)return blocker("No crash is pending.");
  if(crash.notBefore>phaseStamp(state,ruleset))return blocker("This crash takes effect in the next phase with movement; finish any remaining straight movement first.","Crash movement happens at most once per phase, and only a crash caused by changing speed starts in the phase where it was recorded.");
  if((crash.kind==="skid"||crash.kind==="skidFishtail")&&local.skidPhase===movementPhaseKey(state))return blocker("A vehicle may skid only once per phase.","This vehicle has already skidded this phase.");
  if(Math.min(1,remaining(vehicle,state,local,ruleset))<=0)return blocker("The crash resolves in the next phase with movement.",CHART_REMEDY);
  return null;
}

// Returns null when the GM's Waive remaining movement would be accepted, or
// {reason, remedy}. The service records the phase's movement as spent.
export function waiveMovementBlocker({vehicle,gm=false}) {
  const wrecked=destroyed(vehicle);if(wrecked)return wrecked;
  if(!gm)return blocker("Only the GM can perform this action.");
  return null;
}
