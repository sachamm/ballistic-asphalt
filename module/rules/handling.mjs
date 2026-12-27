// SPDX-License-Identifier: GPL-3.0-only
import { finite, die, clamp, nonnegative } from "./validation.mjs";
import { CLASSIC_RULESET, isDeluxeRuleset } from "./ruleset.mjs";
import {
  DELUXE_CONTROL_HANDLING_COLUMNS,
  deluxeControlTarget,
  deluxeCrashModifier,
  deluxeControlRequirement,
  deluxeControlCheck,
  clampedStartingHC,
  deluxeRecoverHandling,
  deluxeCrashResult
} from "./deluxe/handling.mjs";

// Numeric control relationships, Classic p. 10. 7 represents unavoidable failure.
// Dueltrack (1986), back cover extends the table with handling columns +8 and +9,
// both safe across every printed speed band up to 300 mph.
export const MAX_CLASSIC_CONTROL_HANDLING = 7;
export const MAX_CONTROL_HANDLING = 9;
export const DUELTRACK_CONTROL_SOURCE = Object.freeze({ publication: "dueltrack-1986", page: 42 });

export function controlHandlingColumns({ dueltrack = false, ruleset = CLASSIC_RULESET } = {}) {
  if (isDeluxeRuleset(ruleset)) return [...DELUXE_CONTROL_HANDLING_COLUMNS];
  const top = dueltrack ? MAX_CONTROL_HANDLING : MAX_CLASSIC_CONTROL_HANDLING;
  return Array.from({ length: top + 7 }, (_, index) => top - index);
}

const CONTROL = [
  [-6,2], [-5,2,3], [-5,2,4], [-4,2,3,4], [-3,2,3,4,5],
  [-2,2,3,4,4,5], [-2,2,3,4,5,6], [-2,3,4,5,5,6],
  [-1,2,3,5,5,6,7], [-1,2,4,5,6,6,7], [-1,3,4,6,6,7,7],
  [0,2,3,5,6], [0,2,4,5,6], [0,3,4,6], [1,2,3,5,6],
  [1,2,4,5,6], [1,3,4,6], [2,2,3,5,6], [2,2,4,5,6],
  [2,3,4,6], [3,2,3,5,6], [3,2,4,5,6], [3,3,4,6],
  [4,2,3,5,6], [4,2,4,5,6], [5,2,3,4,6], [5,2,3,5,6],
  [6,2,3,4,5,6], [6,2,3,4,6], [6,3,4,5,6]
];

export function controlTarget(speed, handling, { ruleset = CLASSIC_RULESET } = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeControlTarget(speed, handling);
  finite(speed, "Speed", { min: -300, max: 300 });
  finite(handling, "Handling", { min: -6, integer: true });
  if (speed === 0) return 0;
  const [first, ...thresholds] = CONTROL[Math.max(0, Math.ceil(Math.abs(speed) / 10) - 1)];
  return handling > first ? 0 : thresholds[first - handling] ?? 7;
}

export function crashModifier(speed, { ruleset = CLASSIC_RULESET } = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeCrashModifier(speed);
  finite(speed, "Speed", { min: -300, max: 300 });
  const value = Math.abs(speed);
  return value <= 40 ? Math.max(-3, Math.ceil(value / 10) - 4) : Math.ceil((value - 30) / 30);
}

export function controlRequirement({ speed, handling, difficulty, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) return deluxeControlRequirement({ speed, handling, difficulty });
  finite(handling, "Handling", { min: -6, integer: true });
  finite(difficulty, "Difficulty", { min: 0, integer: true });
  const status = Math.max(-6, handling - difficulty);
  const target = difficulty === 0 ? 0 : controlTarget(speed, status);
  return {handling:status,target,crashModifier:crashModifier(speed)};
}
export function controlCheck({ speed, handling, difficulty, roll, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) return deluxeControlCheck({ speed, handling, difficulty, roll });
  const requirement=controlRequirement({speed,handling,difficulty}),{target}=requirement;
  if (target > 0 && target < 7) die(roll);
  return {...requirement,success:target===0||target<7&&roll>=target};
}

export function reflexBonus(roll, skill = 0, { ruleset = CLASSIC_RULESET, stunned = false } = {}) {
  die(roll); finite(skill, "Driving skill", { integer: true });
  if (isDeluxeRuleset(ruleset) && stunned) return 0;
  return roll + skill >= 6 ? 2 : roll + skill === 5 ? 1 : 0;
}

export function reflexResult(roll, modifier = 0, { ruleset = CLASSIC_RULESET, stunned = false } = {}) {
  const handlingBonus=reflexBonus(roll,modifier,{ruleset,stunned});
  return {die:roll,modifier,total:roll+modifier,handlingBonus};
}

export function startingHandlingClass(handlingClass, reflex = 0, { ruleset = CLASSIC_RULESET, stunned = false } = {}) {
  finite(handlingClass, "Handling class", { integer: true });
  finite(reflex, "Reflex bonus", { integer: true });
  if (isDeluxeRuleset(ruleset)) return clampedStartingHC(handlingClass, stunned ? 0 : reflex);
  return handlingClass + reflex;
}

export function recoverHandling({ handling, handlingClass, skill = 0, reflex = 0, stunned = false, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) {
    return deluxeRecoverHandling({ handling, handlingClass, skill, reflex: stunned ? 0 : reflex });
  }
  [handling, handlingClass, skill, reflex].forEach(value => finite(value, "Handling value", { integer: true }));
  return Math.max(-6,Math.min(handlingClass + reflex, handling + Math.max(1, handlingClass + skill)));
}

// `oversized`: a bus or a larger vehicle shrugs off lighter fire (Compendium 1990 p. 9): 13 to 21 points are a D2
// hazard and 22 or more a D3. The page lists nothing below 13, so less is no hazard.
export function damageHazard(damage, {oversized = false} = {}) {
  nonnegative(damage, "Damage");
  if (oversized) return damage < 13 ? 0 : damage < 22 ? 2 : 3;
  return damage === 0 ? 0 : damage < 6 ? 1 : damage < 10 ? 2 : 3;
}

// Classic pp. 15 and 30: a hazard each time the driver is wounded or killed. What body armor stops is none.
export const DRIVER_INJURY_DIFFICULTY = 2;

// Classic pp. 27-28: the difficulty of a hazard met in a phase comes off the shots fired from the vehicle in that phase,
// as a maneuver's does (Sacha, 2026-12-25). The record names its phase, so it lapses by itself; hazards of one phase add up.
export function hazardRecord(turnState, phase, difficulty) {
  finite(difficulty, "Hazard difficulty", { min: 0, integer: true });
  const earlier = turnState?.hazard;
  return { phase, difficulty: (earlier?.phase === phase ? earlier.difficulty : 0) + difficulty };
}
// `local`: the vehicle's turn state brought to the current phase (localState).
export const hazardInPhase = local => local?.hazard && local.hazard.phase === local.phase ? local.hazard.difficulty : 0;

// A plain skid follows its prior travel path. Other kinds keep their existing
// direction handling; this predicate does not establish their full entitlement.
export function isPlainSkid(crash) {return crash.kind==="skid"&&!crash.fishtail;}

// Classic p. 30: a cycle that loses its driver rolls on Crash Table 1 at +4. No maneuver or hazard caused it, so the
// difficulty is D3, which leaves the roll unchanged.
export const LOST_DRIVER_CRASH_MODIFIER=4;
export const LOST_DRIVER_DIFFICULTY=3;

export function crashResult({ table = 1, dice, speed, difficulty, skill = 0, modifier = 0, maneuver = null, cycle = false, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) {
    return deluxeCrashResult({ table, dice, speed, modifier, maneuver, cycle });
  }
  finite(table, "Crash table", { min: 1, max: 3, integer: true });
  finite(dice, "Crash roll", { min: 2, max: 12, integer: true });
  finite(difficulty, "Difficulty", { min: 0, integer: true }); finite(skill, "Skill", { integer: true });
  finite(modifier,"Crash modifier",{integer:true});
  const total = dice + crashModifier(speed) + difficulty - 3 - skill + modifier;
  // Crash Table 3: Car Trailers and Tractor-Trailer Rigs (Compendium 1990 p. 11).
  if (table === 3) {
    if (total <= -1) return { total, table: 3, kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -3, trailerLoose: false };
    if (total <= 1) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.25, firePenalty: -3, trailerLoose: false };
    if (total <= 3) return { total, table: 3, kind: "skid", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -6, trailerLoose: false };
    if (total === 4) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, trailerLoose: false };
    if (total <= 6) return { total, table: 3, kind: "skidFishtail", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, trailerLoose: false };
    if (total <= 8) return { total, table: 3, kind: "skidFishtail", distance: 0.75, deceleration: 0, tireDamage: "0", trailerFishtail: 0.75, firePenalty: null, trailerLoose: false };
    if (total <= 10) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, trailerLoose: false };
    if (total <= 12) return { total, table: 3, kind: "skidFishtail", distance: 1, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, trailerLoose: false };
    if (total === 13) return { total, table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2 };
    if (total <= 15) return { total, table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, trailerRoll: true };
    if (total === 16) return { total, table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true, fireOn: 4 };
    if (total === 17) return { total, table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true, trailerRoll: true, fireOn: 4 };
    if (total === 18) return { total, table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true, fireOn: 4 };
    return { total, table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, trailerFishtail: 0, firePenalty: null, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true, trailerRoll: true, fireOn: 4 };
  }
  if (table === 2) return {
    total, kind: "fishtail", angle: total <= 4 || total>=9&&total<=10 ? 15 : total <= 14 ? 30 : 45,
    followup: total >= 9, firePenalty: total <= 4 ? -3 : total <= 8 ? -6 : null
  };
  const index = total <= 2 ? 0 : Math.min(7, Math.ceil(total / 2) - 1);
  return { total, ...[
    { kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", firePenalty: -3, followup: 0 },
    { kind: "skid", distance: 0.5, deceleration: 5, tireDamage: "0", firePenalty: -6, followup: 0 },
    { kind: "skid", distance: 0.75, deceleration: 10, tireDamage: "1", firePenalty: -6, followup: 0.25, followupDeceleration: 0 },
    { kind: "skid", distance: 1, deceleration: 20, tireDamage: "2", firePenalty: null, followup: 0.5, followupDeceleration: 5 },
    { kind: "spin", angle: 90, deceleration: 20, tireDamage: "1d6", firePenalty: null },
    { kind: "roll", angle: 90, deceleration: 20, damage: "1d6", firePenalty: null, ignition: false },
    { kind: "roll", angle: 90, deceleration: 20, damage: "1d6", firePenalty: null, ignition: true },
    { kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, firePenalty: null }
  ][clamp(index, 0, 7)] };
}
