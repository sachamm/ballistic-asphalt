// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) control table, 1d6 crash tables (Tables 1-3 and
// Helicopter Crash Table), starting HC clamping, aero bonuses, off-road
// handling, and car-trailer tire loss. Zero Foundry globals.
import { clamp, die, finite } from "../validation.mjs";

export const DELUXE_MAX_BUILT_HC = 3;
export const DELUXE_MIN_STARTING_HC = -3;
export const DELUXE_MAX_STARTING_HC = 5;
export const DELUXE_MIN_HANDLING = -6;
export const DELUXE_CONTROL_HANDLING_COLUMNS = Object.freeze([3, 2, 1, 0, -1, -2, -3, -4, -5, -6]);
export const DELUXE_TERRAIN_CRASH_MODIFIER = 0;
export const DELUXE_AERO_MIN_SPEED = 60;
export const DELUXE_LOST_CYCLE_RIDER_CRASH_MODIFIER = 4;
export const DELUXE_CYCLE_ROLL_UNDRIVABLE = true;
export const DELUXE_JACKKNIFE_ANGLE = 90;
export const DELUXE_END_OVER_END_MANEUVERS = Object.freeze(["tightBend", "hardSwerve"]);

// 20 speed bands (5-10 through 195-200 mph). Each entry stores
// [firstNonSafeHC, ...targetsDownToMinus6] where 0 = safe and 7 = automatic loss.
// Speeds above 200 mph clamp to the 195-200 row.
export const DELUXE_CONTROL = Object.freeze([
  Object.freeze([-7]),
  Object.freeze([-5, 2, 2]),
  Object.freeze([-3, 2, 3, 4, 4]),
  Object.freeze([-2, 2, 2, 3, 4, 5]),
  Object.freeze([-2, 2, 2, 3, 4, 6]),
  Object.freeze([-2, 2, 3, 4, 5, 6]),
  Object.freeze([-1, 2, 2, 3, 4, 5, 7]),
  Object.freeze([-1, 2, 3, 4, 5, 6, 7]),
  Object.freeze([-1, 2, 3, 4, 5, 7, 7]),
  Object.freeze([-1, 3, 4, 5, 6, 7, 7]),
  Object.freeze([0, 2, 3, 4, 5, 6, 7, 7]),
  Object.freeze([0, 2, 3, 4, 5, 7, 7, 7]),
  Object.freeze([0, 3, 4, 5, 6, 7, 7, 7]),
  Object.freeze([1, 2, 3, 4, 5, 7, 7, 7, 7]),
  Object.freeze([1, 3, 4, 5, 6, 7, 7, 7, 7]),
  Object.freeze([1, 3, 4, 5, 7, 7, 7, 7, 7]),
  Object.freeze([2, 2, 3, 4, 5, 7, 7, 7, 7, 7]),
  Object.freeze([2, 2, 3, 4, 7, 7, 7, 7, 7, 7]),
  Object.freeze([2, 2, 3, 4, 7, 7, 7, 7, 7, 7]),
  Object.freeze([3, 2, 3, 4, 7, 7, 7, 7, 7, 7, 7])
]);

export function deluxeControlTarget(speed, handling) {
  finite(speed, "Speed");
  finite(handling, "Handling", { min: DELUXE_MIN_HANDLING, integer: true });
  if (speed === 0) return 0;
  const rowIndex = Math.min(DELUXE_CONTROL.length - 1, Math.max(0, Math.ceil(Math.abs(speed) / 10) - 1));
  const [first, ...thresholds] = DELUXE_CONTROL[rowIndex];
  return handling > first ? 0 : (thresholds[first - handling] ?? 7);
}

// Speed modifier added to 1d6 crash rolls:
// -2 for 5-30 mph (and 0 mph), 0 for 35-40 mph, +1 for 45-60 mph,
// +2 for 65-80 mph, ..., +8 for 185-200 mph, and +1 per 20 mph above 200.
export function deluxeCrashModifier(speed) {
  finite(speed, "Speed");
  const absSpeed = Math.abs(speed);
  if (absSpeed <= 30) return -2;
  if (absSpeed <= 40) return 0;
  return Math.ceil((absSpeed - 40) / 20);
}

export function clampedStartingHC(hc, reflex = 0) {
  finite(hc, "Handling class", { integer: true });
  finite(reflex, "Reflex bonus", { integer: true });
  return clamp(hc + reflex, DELUXE_MIN_STARTING_HC, DELUXE_MAX_STARTING_HC);
}

export function deluxeRecoverHandling({ handling, handlingClass, skill = 0, reflex = 0 }) {
  finite(handling, "Handling status", { integer: true });
  finite(handlingClass, "Handling class", { integer: true });
  finite(skill, "Driving skill", { integer: true });
  finite(reflex, "Reflex bonus", { integer: true });
  const cap = clampedStartingHC(handlingClass, reflex);
  return Math.max(DELUXE_MIN_HANDLING, Math.min(cap, handling + Math.max(1, handlingClass + skill)));
}

// Accepts either ({ speed, handling, difficulty }) matching Classic handling.mjs
// or positional (handlingClass, speed, difficulty).
export function deluxeControlRequirement(handlingOrOptions, speed, difficulty) {
  if (handlingOrOptions && typeof handlingOrOptions === "object") {
    const { speed: optSpeed, handling, difficulty: optDifficulty = 0 } = handlingOrOptions;
    finite(handling, "Handling", { min: DELUXE_MIN_HANDLING, integer: true });
    finite(optDifficulty, "Difficulty", { min: 0, integer: true });
    const status = Math.max(DELUXE_MIN_HANDLING, handling - optDifficulty);
    const target = optDifficulty === 0 ? 0 : deluxeControlTarget(optSpeed, status);
    return { handling: status, target, crashModifier: deluxeCrashModifier(optSpeed) };
  }
  finite(handlingOrOptions, "Handling", { min: DELUXE_MIN_HANDLING, integer: true });
  if (difficulty === undefined) {
    const status = Math.max(DELUXE_MIN_HANDLING, handlingOrOptions);
    return { handling: status, target: deluxeControlTarget(speed, status), crashModifier: deluxeCrashModifier(speed) };
  }
  finite(difficulty, "Difficulty", { min: 0, integer: true });
  const status = Math.max(DELUXE_MIN_HANDLING, handlingOrOptions - difficulty);
  const target = difficulty === 0 ? 0 : deluxeControlTarget(speed, status);
  return { handling: status, target, crashModifier: deluxeCrashModifier(speed) };
}

export function deluxeControlCheck({ speed, handling, difficulty = 0, roll }) {
  const requirement = deluxeControlRequirement({ speed, handling, difficulty });
  const { target } = requirement;
  if (target > 0 && target < 7) die(roll);
  return { ...requirement, success: target === 0 || (target < 7 && roll >= target) };
}

export function deluxeFlipsEndOverEnd(maneuver) {
  return DELUXE_END_OVER_END_MANEUVERS.includes(maneuver);
}

export function deluxeBrakingCrashTable({ bus = false, trailer = false } = {}) {
  if (trailer) return 3;
  if (bus) return 2;
  return 1;
}

// All four Deluxe 1985 crash tables use 1d6 + deluxeCrashModifier(speed) + modifier
// (no difficulty offset and no driver-skill subtraction).
// Table 1: Skids/Rolls; Table 2: Fishtails (and buses braking > 30 mph);
// Table 3: Trailers/Rigs; Table 4: Helicopters.
export function deluxeCrashResult({ table = 1, dice, speed, modifier = 0, maneuver = null, cycle = false } = {}) {
  finite(table, "Crash table", { min: 1, max: 4, integer: true });
  finite(dice, "Crash roll", { min: 1, max: 6, integer: true });
  finite(speed, "Speed");
  finite(modifier, "Crash modifier", { integer: true });
  const total = dice + deluxeCrashModifier(speed) + modifier;

  if (table === 4) {
    if (total <= 1) return { total, table: 4, kind: "involuntaryDrift", altitudeLoss: 0.25, firePenalty: 0, blocksAutoFire: false, rotorCheck: false, rotorsFail: false };
    if (total <= 3) return { total, table: 4, kind: "involuntaryVeer", altitudeLoss: 0.5, firePenalty: 0, blocksAutoFire: false, rotorCheck: false, rotorsFail: false };
    if (total <= 5) return { total, table: 4, kind: "severeVeer", altitudeLoss: 1, firePenalty: -3, blocksAutoFire: false, rotorCheck: false, rotorsFail: false };
    if (total <= 7) return { total, table: 4, kind: "divingVeer", altitudeLoss: 1.5, diveSpeed: 10, firePenalty: null, blocksAutoFire: true, rotorCheck: true, rotorsFail: false };
    if (total <= 9) return { total, table: 4, kind: "spinout", altitudeLoss: 0, rotateDegrees: 90, nextPhaseKind: "divingVeer", firePenalty: null, blocksAutoFire: true, rotorCheck: true, rotorsFail: false };
    return { total, table: 4, kind: "rotorsFail", altitudeLoss: 0, freeFall: true, firePenalty: null, blocksAutoFire: true, rotorCheck: false, rotorsFail: true };
  }

  if (table === 3) {
    if (total <= -1) return { total, table: 3, kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -3, blocksAutoFire: false, trailerLoose: false };
    if (total === 0) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.25, firePenalty: -3, blocksAutoFire: false, trailerLoose: false };
    if (total === 1) return { total, table: 3, kind: "skid", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -6, blocksAutoFire: false, trailerLoose: false };
    if (total === 2) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, blocksAutoFire: false, trailerLoose: false };
    if (total === 3) return { total, table: 3, kind: "skidFishtail", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, blocksAutoFire: false, trailerLoose: false };
    if (total === 4) return { total, table: 3, kind: "skidFishtail", distance: 0.75, deceleration: 0, tireDamage: "0", trailerFishtail: 0.75, firePenalty: null, blocksAutoFire: true, trailerLoose: false };
    if (total === 5) return { total, table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, blocksAutoFire: true, trailerLoose: false };
    if (total === 6) return { total, table: 3, kind: "skidFishtail", distance: 1, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, blocksAutoFire: true, trailerLoose: false };
    if (total === 7) return { total, table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2 };
    if (total === 8) return { total, table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, trailerRoll: true };
    if (total === 9) return { total, table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true };
    if (total === 10) return { total, table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true, trailerRoll: true };
    if (total === 11) return { total, table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true };
    return { total, table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true, trailerRoll: true };
  }

  if (table === 2) {
    if (total <= 2) return { total, table: 2, kind: "fishtail", distance: 0.25, angle: 15, followup: false, followupTable: null, firePenalty: -3, blocksAutoFire: false };
    if (total <= 4) return { total, table: 2, kind: "fishtail", distance: 0.5, angle: 30, followup: false, followupTable: null, firePenalty: -6, blocksAutoFire: false };
    if (total === 5) return { total, table: 2, kind: "fishtail", distance: 0.25, angle: 15, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true };
    if (total <= 9) return { total, table: 2, kind: "fishtail", distance: 0.5, angle: 30, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true };
    return { total, table: 2, kind: "fishtail", distance: 0.75, angle: 45, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true };
  }

  // Table 1: Skids and Rolls (no spinout; 0 mph speed loss on skids).
  if (total <= 1) return { total, table: 1, kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", firePenalty: -3, blocksAutoFire: false, followup: 0 };
  if (total === 2) return { total, table: 1, kind: "skid", distance: 0.5, deceleration: 0, tireDamage: "0", firePenalty: -6, blocksAutoFire: false, followup: 0 };
  if (total === 3) return { total, table: 1, kind: "skid", distance: 0.75, deceleration: 0, tireDamage: "0", firePenalty: -6, blocksAutoFire: false, followup: 0 };
  if (total === 4) return { total, table: 1, kind: "skid", distance: 1, deceleration: 0, tireDamage: "2", firePenalty: null, blocksAutoFire: true, followup: 0 };
  if (total === 5) return { total, table: 1, kind: "roll", angle: 90, deceleration: 20, damage: "1d6", ignition: false, firePenalty: null, blocksAutoFire: true, undrivable: Boolean(cycle) };
  if (total <= 9) return { total, table: 1, kind: "roll", angle: 90, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, firePenalty: null, blocksAutoFire: true, undrivable: Boolean(cycle) };
  return { total, table: 1, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, endOverEnd: deluxeFlipsEndOverEnd(maneuver), firePenalty: null, blocksAutoFire: true };
}

export function deluxeHelicopterCrashResult({ dice, speed, modifier = 0 } = {}) {
  return deluxeCrashResult({ table: 4, dice, speed, modifier });
}

export function deluxeCycleLostRiderCrash({ dice, speed, modifier = 0 } = {}) {
  finite(modifier, "Crash modifier", { integer: true });
  return deluxeCrashResult({ table: 1, dice, speed, modifier: modifier + DELUXE_LOST_CYCLE_RIDER_CRASH_MODIFIER, cycle: true });
}

// Trailer jackknife strictly beyond 90 degrees: 1-3 on 1d6 breaks the hitch.
export function deluxeJackknifeCheck({ angle, roll = null } = {}) {
  finite(angle, "Articulation angle", { min: 0, max: 180 });
  const jackknifed = angle > DELUXE_JACKKNIFE_ANGLE;
  if (!jackknifed) return { jackknifed: false, rollDue: false, breaks: false };
  if (roll === null) return { jackknifed: true, rollDue: true, needsRoll: true, breaks: false };
  const dieRoll = die(roll);
  return { jackknifed: true, rollDue: true, roll: dieRoll, breaks: dieRoll <= 3 };
}

// Spoiler and airdam each reduce maneuver difficulty by 1 at 60 mph or faster.
export function deluxeAeroDifficultyReduction({ speed, spoiler = false, airdam = false } = {}) {
  finite(speed, "Speed");
  if (Math.abs(speed) < DELUXE_AERO_MIN_SPEED) return 0;
  return (spoiler ? 1 : 0) + (airdam ? 1 : 0);
}

export function deluxeEffectiveDifficulty(difficulty, { speed = 0, spoiler = false, airdam = false } = {}) {
  finite(difficulty, "Difficulty", { min: 0, integer: true });
  return Math.max(0, difficulty - deluxeAeroDifficultyReduction({ speed, spoiler, airdam }));
}

// Off-road handling rules: no terrain crash penalty, 0/1/2 wear checks, and
// bailout speed reduced by 30 mph (floor 0).
export function deluxeTerrainCrashModifier() {
  return DELUXE_TERRAIN_CRASH_MODIFIER;
}

export function deluxeOffroadWearChecks(speed) {
  finite(speed, "Speed");
  const absSpeed = Math.abs(speed);
  if (absSpeed <= 10) return 0;
  if (absSpeed <= 50) return 1;
  return 2;
}

export function deluxeOffroadBailoutSpeed(speed) {
  finite(speed, "Speed");
  return Math.max(0, Math.abs(speed) - 30);
}

// Car-trailer paired tire loss: 1st tire of pair = D1, 2nd = D2,
// losing all tires on either side = Crash Table 3 and HC -3.
export function deluxeTrailerTireLoss({ leftRemaining, rightRemaining, lostFirstOfPair = false, lostSecondOfPair = false, pairLostCount = null } = {}) {
  finite(leftRemaining, "Left tires remaining", { min: 0, integer: true });
  finite(rightRemaining, "Right tires remaining", { min: 0, integer: true });
  if (leftRemaining === 0 || rightRemaining === 0) {
    return { hazard: 0, crashTable: 3, handlingClass: -3 };
  }
  if (pairLostCount !== null) {
    finite(pairLostCount, "Pair lost count", { min: 0, max: 2, integer: true });
    return { hazard: pairLostCount, crashTable: null, handlingClass: null };
  }
  if (lostSecondOfPair) return { hazard: 2, crashTable: null, handlingClass: null };
  if (lostFirstOfPair) return { hazard: 1, crashTable: null, handlingClass: null };
  return { hazard: 0, crashTable: null, handlingClass: null };
}
