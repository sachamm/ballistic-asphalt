// SPDX-License-Identifier: GPL-3.0-only
import {reflexResult} from "../rules/handling.mjs";
// Present saved evidence; never reconstruct an unrecorded die from its bonus.
export function reflexEvidence(system) {
  const check=system.turnState?.reflexCheck;
  if(check===undefined)return `Reflex roll not recorded; existing handling bonus ${Number.isFinite(system.reflex)?system.reflex:"unavailable"}.`;
  const unavailable="Recorded reflex details cannot be read in this format.";
  if(check?.version!==1)return unavailable;
  if(check.status==="not-rolled"&&check.reason==="driver-unavailable")return "No reflex roll: no available driver at encounter start.";
  if(check.status!=="rolled"||check.formula!=="1d6"||![check.die,check.modifier,check.total,check.handlingBonus].every(Number.isSafeInteger)||check.die<1||check.die>6||!Array.isArray(check.dice)||check.dice.length!==1||check.dice[0]!==check.die)return unavailable;
  const expected=reflexResult(check.die,check.modifier);
  if(check.total!==expected.total||check.handlingBonus!==expected.handlingBonus)return unavailable;
  if(("skillModifier" in check||"personalPenalty" in check)&&(![check.skillModifier,check.personalPenalty].every(Number.isSafeInteger)||check.modifier!==check.skillModifier-check.personalPenalty))return unavailable;
  return `Last reflex roll: 1d6 [${check.die}], modifier ${check.modifier}, total ${check.total}; handling bonus ${check.handlingBonus}.${Array.isArray(check.tie?.rolls)&&check.tie.rolls.length&&check.tie.rolls.every(Number.isSafeInteger)?` Tied, so rolled again: ${check.tie.rolls.join(", ")}.`:""}`;
}
