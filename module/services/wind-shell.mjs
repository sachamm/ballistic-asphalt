// SPDX-License-Identifier: GPL-3.0-only
import {fireTakes} from "../rules/combat.mjs";
import {windShellHit,windShellFitted,windShellBreaks,windShellSpeed} from "../rules/wind-shell.mjs";
import {droppedObstacle,placeDroppedObstacle} from "./debris-production.mjs";
import {itemChange,stepDone,stepResult,stepUpdate} from "./component-hits.mjs";
import {workingCoats} from "../rules/radar-hiding.mjs";
import {activeRuleset} from "./ruleset.mjs";

const path = "system.design.windShellState";

async function dropShell(actor,state,{encounterCounter,tokenPose}) {
  try {
    const token = encounterCounter(actor);
    if (token) {
      const plan = droppedObstacle(actor,token,state,tokenPose,{item:"windShell",placement:"rear",kind:"debris",label:"Wind shell debris"});
      await placeDroppedObstacle(token.parent,plan);
      return "Debris behind the cycle.";
    }
  } catch { /* An unconfirmed Region is checked by the GM before placing another. */ }
  return "GM: check for one wind shell debris counter behind the cycle and place it if missing.";
}

// The radar coats lie over the shell and go with it (Compendium 1990 p. 87).
function lossFields(actor,state) {
  const coats = workingCoats(actor.items.contents);
  return {...(coats.length ? {items:coats.map(item=>itemChange(item.id,{"system.durability.value":0}))} : {}),[`${path}.lost`]:true,[`${path}.motion`]:"",[`${path}.open`]:false,[`${path}.slowAfter`]:state?.id??""};
}

export async function finishWindShell(actor,operation,state,deps) {
  const design = actor.system.design;
  if (!windShellFitted(design) || design.windShellState?.motion !== operation.motion) return "Wind shell no longer available.";
  const lost = windShellBreaks(operation.motion,actor.system.speed);
  const fields = lost ? lossFields(actor,state) : {[`${path}.motion`]:"",[`${path}.open`]:operation.open};
  try {
    if (!await actor.update(fields)) return "The wind shell change was cancelled. Check its position.";
  } catch {
    return "GM: check the wind shell position and any remaining effects. Its update was not confirmed.";
  }
  let warning = "";
  try { await deps.refreshPerformance(actor); }
  catch { warning = " GM: refresh cycle speed and handling."; }
  if (!lost) return `Wind shell ${operation.open ? "open" : "latched"}.${warning}`;
  const debris = await dropShell(actor,state,deps);
  let control;
  try { control = await deps.applyControl(actor,3,2,state); }
  catch { control = "GM: check whether the hazard was applied before resolving it manually."; }
  return `Wind shell destroyed. ${debris} D3 hazard. ${control}${warning}`;
}

// Remember absorption independently of the route taken by any excess. A retry after
// losing the shell must still pass only that excess to the cycle or body hit.
export async function interceptWindShell(actor,hit,state,progress,deps) {
  const done = progress && stepDone(actor,progress,"windShell");
  const result = done ? stepResult(progress,"windShell") : windShellHit(actor.system.design,hit);
  if (!result && (done || stepResult(progress,"plan:windShell"))) throw new Error("Wind shell damage changed during this hit. Check its saved result before continuing.");
  if (!result) return null;
  if (!done) {
    const damage = (actor.system.design.windShellState?.damage ?? 0) + result.absorbed;
    const update = {[`${path}.damage`]:damage,...(result.lost ? lossFields(actor,state) : {})};
    // Penetrating hits get their fire check on the normal damage route. For
    // stopped hits save it with the shell loss so a retry cannot add it twice.
    const {armorType,tireFireproof} = actor.system.design;
    if (!result.remaining && !hit.softOnly && fireTakes(hit,{armorType,tireFireproof,ruleset:activeRuleset(state)})) {
      update["system.turnState.fireEffects"] = [...(actor.system.turnState?.fireEffects ?? []),
        {modifier:hit.fireModifier,expires:state.turn+(hit.burnDuration ?? 0)}];
    }
    await stepUpdate(actor,progress,"windShell",update,"Wind shell damage",result);
  }
  let report = hit.softOnly ? "Wind shell stopped the shot." : `Wind shell absorbed ${result.absorbed}.`;
  if (result.reduced) report += ` Lining reduced damage by ${result.reduced}.`;
  if (result.lost) {
    await deps.refreshPerformance(actor);
    report += ` Destroyed. ${await dropShell(actor,state,deps)}`;
  }
  return {...result,report};
}

export function slowAfterShellLoss(actor,state,update) {
  if (actor.system.design.windShellState?.slowAfter !== state.id || !state.id) return [];
  update[`${path}.slowAfter`] = "";
  const speed = update["system.speed"] ?? actor.system.speed, next = windShellSpeed(speed,actor.system.topSpeed);
  if (speed === next) return [];
  update["system.speed"] = next;
  return [`${actor.name} slowed to ${Math.abs(next)} mph after losing the wind shell.`];
}
