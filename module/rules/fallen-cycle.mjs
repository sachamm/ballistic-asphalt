// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 45: picking up and restarting a fallen cycle takes about 30 seconds. The page doesn't say when a cycle
// has fallen; Sacha's ruling and our readings are in docs/rules-sources.md, "Fallen cycles".
import {installedWorking} from "./equipment.mjs";
import {phaseStamp} from "./hazards.mjs";
import {rolledReason} from "./crash-endings.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

export const PICK_UP_PHASES=150;
export const pickUpPhases=(ruleset=CLASSIC_RULESET)=>30*phasesPerTurn(ruleset);
export const FALLEN_REASON="This cycle has fallen over. Someone on foot beside it can pick it up and restart it in about 30 seconds.";

// turnState.fallenCycle: {id, at} for a cycle that is down, {upright:true} for one the GM stood up again (kept until it
// is ridden, so that a helpless rider still on it doesn't bring it down at once).
export const cycleDown=turnState=>Boolean(turnState?.fallenCycle)&&turnState.fallenCycle.upright!==true;
/**
 * What the end of a phase does to a cycle: "falls", "settled" (a record is out of date and goes), or null. It falls when
 * it stands still with nobody able aboard, if its last rider jumped off or those still on it are all out. One left
 * parked by a rider who got off stays up. `riders` holds whether each person aboard is conscious.
 */
export function cycleBalance({family,sidecar,destroyed,offGround,speed,turnState,riders}) {
  if(family!=="cycle"||sidecar||destroyed||offGround||cycleDown(turnState))return null;
  const able=riders.some(Boolean),stood=turnState?.fallenCycle?.upright===true;
  if(speed!==0)return stood?"settled":null;
  if(able)return stood||turnState?.riderJumped?"settled":null;
  if(stood||turnState?.rolledTo||turnState?.upsideDown===true)return null;
  return turnState?.riderJumped||riders.length?"falls":null;
}
/** Why a cycle can't be picked up, or null: it isn't down, it rolled, or it is damaged so that it can't be ridden. */
export function pickUpRefusal({family,vehicle,items,wheelsOut}) {
  if(family!=="cycle")return "Only a cycle can be picked up.";
  const turnState=vehicle.turnState;
  if(vehicle.destroyed)return "This cycle is destroyed.";
  if(turnState?.rolledTo&&!turnState.rolledTo.drivable)return rolledReason(turnState.rolledTo);
  if(turnState?.upsideDown===true)return "This cycle landed upside down and can't be ridden until the GM records it righted.";
  if(!cycleDown(turnState))return "This cycle hasn't fallen over.";
  if(wheelsOut)return "This cycle has lost a wheel and can't be ridden.";
  if(!installedWorking(items,"plant"))return "This cycle's power plant is destroyed, so it can't be ridden.";
  return null;
}
// `at` is the phase it fell in, or 0 for one the GM marks outside an encounter.
export const fallenRecord=(state,id)=>({id,at:state?.active===false?0:phaseStamp(state)});
/**
 * Why the GM can't mark this vehicle as a fallen cycle, or null. Sacha's ruling (2026-12-25) lets the GM mark any cycle,
 * so a sidecar or a conscious rider doesn't prevent it.
 */
export function markFallenRefusal({family,vehicle,offGround=false}) {
  if(family!=="cycle")return "Only a cycle can be marked as fallen.";
  const turnState=vehicle.turnState;
  if(vehicle.destroyed)return "This cycle is destroyed.";
  if(turnState?.rolledTo&&!turnState.rolledTo.drivable)return rolledReason(turnState.rolledTo);
  if(turnState?.upsideDown===true)return "This cycle landed upside down; it is already marked as unrideable until the GM records it righted.";
  if(cycleDown(turnState))return "This cycle is already marked as fallen.";
  if(vehicle.speed!==0)return "Stop this cycle before marking it as fallen.";
  if(offGround)return "This cycle is off the ground; mark it once it has landed.";
  // A spin, roll or vault still to settle decides how it ends up (a roll leaves it unrideable).
  if(turnState?.crash)return "This cycle's crash is still being resolved; mark it once that is over.";
  return null;
}
