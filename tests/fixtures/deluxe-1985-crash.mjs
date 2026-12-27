// SPDX-License-Identifier: GPL-3.0-only
// Necessary numeric outcomes for all four Original (Deluxe 1985) 1d6 Crash
// Tables: Table 1 (Skids/Rolls), Table 2 (Fishtails), Table 3 (Trailers/Rigs),
// and Table 4 (Helicopters).

export const DELUXE_CRASH_ORACLE = Object.freeze({
  id: "deluxe-1985.crash.1",
  profile: "deluxe-1985",
  profileVersion: 1,
  printedPages: Object.freeze([9, 11, 41, 51])
});

// Table 1 (Skids / Rolls): totals <= 1 through >= 10.
export const DELUXE_CRASH_TABLE_1 = Object.freeze([
  Object.freeze({ totals: [-3, -1, 0, 1], expected: { table: 1, kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", firePenalty: -3, blocksAutoFire: false, followup: 0 } }),
  Object.freeze({ totals: [2], expected: { table: 1, kind: "skid", distance: 0.5, deceleration: 0, tireDamage: "0", firePenalty: -6, blocksAutoFire: false, followup: 0 } }),
  Object.freeze({ totals: [3], expected: { table: 1, kind: "skid", distance: 0.75, deceleration: 0, tireDamage: "0", firePenalty: -6, blocksAutoFire: false, followup: 0 } }),
  Object.freeze({ totals: [4], expected: { table: 1, kind: "skid", distance: 1, deceleration: 0, tireDamage: "2", firePenalty: null, blocksAutoFire: true, followup: 0 } }),
  Object.freeze({ totals: [5], expected: { table: 1, kind: "roll", angle: 90, deceleration: 20, damage: "1d6", ignition: false, firePenalty: null, blocksAutoFire: true, undrivable: false } }),
  Object.freeze({ totals: [6, 7, 8, 9], expected: { table: 1, kind: "roll", angle: 90, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, firePenalty: null, blocksAutoFire: true, undrivable: false } }),
  Object.freeze({ totals: [10, 11, 14], expected: { table: 1, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, endOverEnd: false, firePenalty: null, blocksAutoFire: true } })
]);

// Table 2 (Fishtails; also buses braking > 30 mph): totals <= 2 through >= 10.
export const DELUXE_CRASH_TABLE_2 = Object.freeze([
  Object.freeze({ totals: [-2, 0, 1, 2], expected: { table: 2, kind: "fishtail", distance: 0.25, angle: 15, followup: false, followupTable: null, firePenalty: -3, blocksAutoFire: false } }),
  Object.freeze({ totals: [3, 4], expected: { table: 2, kind: "fishtail", distance: 0.5, angle: 30, followup: false, followupTable: null, firePenalty: -6, blocksAutoFire: false } }),
  Object.freeze({ totals: [5], expected: { table: 2, kind: "fishtail", distance: 0.25, angle: 15, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true } }),
  Object.freeze({ totals: [6, 7, 8, 9], expected: { table: 2, kind: "fishtail", distance: 0.5, angle: 30, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true } }),
  Object.freeze({ totals: [10, 11, 14], expected: { table: 2, kind: "fishtail", distance: 0.75, angle: 45, followup: true, followupTable: 1, firePenalty: null, blocksAutoFire: true } })
]);

// Table 3 (Trailers / Rigs): every single integer band from <= -1 through >= 12.
export const DELUXE_CRASH_TABLE_3 = Object.freeze([
  Object.freeze({ totals: [-3, -2, -1], expected: { table: 3, kind: "skid", distance: 0.25, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -3, blocksAutoFire: false, trailerLoose: false } }),
  Object.freeze({ totals: [0], expected: { table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.25, firePenalty: -3, blocksAutoFire: false, trailerLoose: false } }),
  Object.freeze({ totals: [1], expected: { table: 3, kind: "skid", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: -6, blocksAutoFire: false, trailerLoose: false } }),
  Object.freeze({ totals: [2], expected: { table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, blocksAutoFire: false, trailerLoose: false } }),
  Object.freeze({ totals: [3], expected: { table: 3, kind: "skidFishtail", distance: 0.5, deceleration: 0, tireDamage: "0", trailerFishtail: 0.5, firePenalty: -6, blocksAutoFire: false, trailerLoose: false } }),
  Object.freeze({ totals: [4], expected: { table: 3, kind: "skidFishtail", distance: 0.75, deceleration: 0, tireDamage: "0", trailerFishtail: 0.75, firePenalty: null, blocksAutoFire: true, trailerLoose: false } }),
  Object.freeze({ totals: [5], expected: { table: 3, kind: "fishtail", angle: 0, distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, blocksAutoFire: true, trailerLoose: false } }),
  Object.freeze({ totals: [6], expected: { table: 3, kind: "skidFishtail", distance: 1, deceleration: 0, tireDamage: "0", trailerFishtail: 1, firePenalty: null, blocksAutoFire: true, trailerLoose: false } }),
  Object.freeze({ totals: [7], expected: { table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2 } }),
  Object.freeze({ totals: [8], expected: { table: 3, kind: "hitchBreak", distance: 0, deceleration: 0, tireDamage: "0", trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, trailerRoll: true } }),
  Object.freeze({ totals: [9], expected: { table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true } }),
  Object.freeze({ totals: [10], expected: { table: 3, kind: "roll", angle: 90, distance: 0, deceleration: 20, damage: "1d6", ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorRoll: true, trailerRoll: true } }),
  Object.freeze({ totals: [11], expected: { table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true } }),
  Object.freeze({ totals: [12, 13, 15], expected: { table: 3, kind: "vault", distance: "1d6", tireDamage: "3d6", occupantDamage: 1, ignition: true, fireOn: 4, trailerFishtail: 0, firePenalty: null, blocksAutoFire: true, trailerLoose: true, hitchDamage: "1d6-2", extraHazard: 2, tractorVault: true, trailerRoll: true } })
]);

// Table 4 (Helicopters): totals <= 1 through >= 10.
export const DELUXE_CRASH_TABLE_4 = Object.freeze([
  Object.freeze({ totals: [-2, -1, 0, 1], expected: { table: 4, kind: "involuntaryDrift", altitudeLoss: 0.25, firePenalty: 0, blocksAutoFire: false, rotorCheck: false, rotorsFail: false } }),
  Object.freeze({ totals: [2, 3], expected: { table: 4, kind: "involuntaryVeer", altitudeLoss: 0.5, firePenalty: 0, blocksAutoFire: false, rotorCheck: false, rotorsFail: false } }),
  Object.freeze({ totals: [4, 5], expected: { table: 4, kind: "severeVeer", altitudeLoss: 1, firePenalty: -3, blocksAutoFire: false, rotorCheck: false, rotorsFail: false } }),
  Object.freeze({ totals: [6, 7], expected: { table: 4, kind: "divingVeer", altitudeLoss: 1.5, diveSpeed: 10, firePenalty: null, blocksAutoFire: true, rotorCheck: true, rotorsFail: false } }),
  Object.freeze({ totals: [8, 9], expected: { table: 4, kind: "spinout", altitudeLoss: 0, rotateDegrees: 90, nextPhaseKind: "divingVeer", firePenalty: null, blocksAutoFire: true, rotorCheck: true, rotorsFail: false } }),
  Object.freeze({ totals: [10, 11, 14], expected: { table: 4, kind: "rotorsFail", altitudeLoss: 0, freeFall: true, firePenalty: null, blocksAutoFire: true, rotorCheck: false, rotorsFail: true } })
]);

// [dice, speed, modifier, expectedTotal]
// Verifies strictly 1d6 + deluxeCrashModifier(speed) + modifier.
export const DELUXE_CRASH_TOTAL_CASES = Object.freeze([
  Object.freeze([1, 5, 0, -1]),
  Object.freeze([6, 20, 0, 4]),
  Object.freeze([3, 30, 0, 1]),
  Object.freeze([4, 35, 0, 4]),
  Object.freeze([4, 40, 0, 4]),
  Object.freeze([5, 45, 0, 6]),
  Object.freeze([2, 60, 0, 3]),
  Object.freeze([3, 80, 0, 5]),
  Object.freeze([4, 100, 0, 7]),
  Object.freeze([6, 200, 0, 14]),
  Object.freeze([2, 220, 0, 11]),
  Object.freeze([3, 40, 4, 7]),
  Object.freeze([3, 40, -2, 1])
]);

// [maneuver, expectedEndOverEnd]
export const DELUXE_END_OVER_END_CASES = Object.freeze([
  Object.freeze(["tightBend", true]),
  Object.freeze(["hardSwerve", true]),
  Object.freeze(["swerve", false]),
  Object.freeze(["bend", false]),
  Object.freeze(["drift", false]),
  Object.freeze(["steepDrift", false]),
  Object.freeze(["bootlegger", false]),
  Object.freeze(["straight", false]),
  Object.freeze([null, false])
]);
