// SPDX-License-Identifier: GPL-3.0-only
import {penetrateArmor,fireproofLessFor} from "./combat.mjs";
import {directionLimit} from "./engine-boost.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

// Compendium 1990 pp. 56–57. The shell and its lining share one pool on four faces.
export const WIND_SHELL_SOURCE = Object.freeze({publication:"compendium-2e-1990",page:56});
export const windShellFitted = design => Boolean(design?.windShell && design.body?.startsWith("cycle") && !design.windShellState?.lost);
export const windShellClosed = design => windShellFitted(design) && !design.windShellState?.open;
export const windShellDP = design => windShellFitted(design) ? 2 + (design.windShellArmor ?? 0) - (design.windShellState?.damage ?? 0) : 0;
export const windShellHandling = (design,speed) => windShellClosed(design) && Math.abs(speed) >= 60 ? 1 : 0;

export function windShellBuild(design,[costFactor,weightFactor]) {
  const points = design.windShellArmor ?? 0, weight = points * 5 * weightFactor;
  const errors = [];
  if (!Number.isInteger(points) || points < 0 || weight > 50) errors.push("Wind shell armor must be whole points totaling at most 50 lb.");
  if (!design.windShell && points) errors.push("Fit a wind shell before adding shell armor.");
  if (design.windShell && design.sidecar) errors.push("A cycle wind shell leaves no room for a sidecar.");
  return {errors, cost:design.windShell ? 500 + points * 10 * costFactor : 0, weight:windShellFitted(design) ? 50 + weight : 0};
}

export function windShellHit(design,hit) {
  // A critical hit goes past the shell and its lining (Deluxe 1985 p. 18).
  if (hit.ignoresArmor === true) return null;
  if (!windShellClosed(design) || !(hit.weapon || (hit.mine && hit.side==="underbody")) || hit.collision || hit.interior || hit.tire !== undefined ||
      hit.sidecar || hit.directItemId || hit.turret || hit.searchlight || hit.rack || hit.station || hit.carrier ||
      !["left","right","top","underbody"].includes(hit.side)) return null;
  const dp = windShellDP(design);
  if (!Number.isInteger(hit.amount) || hit.amount < 0 || !Number.isInteger(dp) || dp < 1) throw new Error("Check wind shell DP and damage.");
  if (hit.softOnly) return {absorbed:0,lost:false,remaining:0};
  // The first two points belong to the shell itself. Only the outer lining
  // gets the material benefit, and only while some of that lining remains.
  const lining = Math.max(0,dp-2);
  const fireproofLess = lining ? fireproofLessFor(hit,design.armorType) : 0;
  const armor = penetrateArmor({amount:hit.amount,plastic:lining,laser:hit.laser,
    reflective:design.armorType?.startsWith("reflective"),fireproofLess});
  // Armor absorption includes damage prevented by the material. Only plasticLoss spends lining DP.
  const reduced = armor.absorbed-armor.plasticLoss;
  const absorbed = armor.plasticLoss+Math.min(dp-lining,armor.remaining);
  return {absorbed,lost:absorbed===dp,remaining:hit.amount-reduced-absorbed,
    ...(reduced?{reduced}:{}),...(fireproofLess?{spentFireproof:true}:{})};
}

export const windShellBreaks = (motion,speed) => motion === "jettisoning" || (motion === "opening" && Math.abs(speed) > 20);

export function windShellSpeed(speed,topSpeed) {
  const limit = Math.floor(directionLimit(speed,topSpeed)/2.5)*2.5;
  return Math.sign(speed)*Math.min(Math.abs(speed),limit);
}

export function windShellOperation(design,action,open,{ruleset=CLASSIC_RULESET}={}) {
  if (!windShellFitted(design)) throw new Error("No wind shell is fitted.");
  if (design.windShellState?.motion) throw new Error("Finish the wind shell operation first.");
  const perTurn = phasesPerTurn(ruleset);
  if (action === "jettisonWindShell") return {motion:"jettisoning",phases:perTurn};
  if (typeof open !== "boolean" || open === Boolean(design.windShellState?.open)) throw new Error("Choose a different wind shell position.");
  return open ? {motion:"opening",phases:2*perTurn} : {motion:"closing",phases:3*perTurn};
}
