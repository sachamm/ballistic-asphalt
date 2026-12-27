// SPDX-License-Identifier: GPL-3.0-only
// Cell-by-cell Deluxe 1985 hard braking, speed-change, and discrete maneuver
// oracle outcomes, entered directly rather than generated from production code.
export const DELUXE_BRAKING_ORACLE = Object.freeze({
  id: "deluxe-1985.braking-and-maneuvers.1",
  profile: "deluxe-1985",
  printedPages: [8, 9, 10, 39, 41, 47]
});

// Rows: [decelerationMph, difficulty, tireDamage, directCrash, lost]
export const DELUXE_BRAKING_ROWS = Object.freeze([
  [0,  0,    "0",   false, false],
  [5,  0,    "0",   false, false],
  [10, 0,    "0",   false, false],
  [15, 0,    "0",   false, false],
  [20, 3,    "0",   false, false],
  [25, 5,    "0",   false, false],
  [30, 7,    "1d6", false, false],
  [35, null, "2d6", true,  true],
  [40, null, "2d6", true,  true],
  [45, null, "2d6", true,  true]
]);

// Optional hybrid +5 mph shift (ABS/HD brakes): [decelerationMph, difficulty, tireDamage, directCrash, lost]
export const DELUXE_BRAKING_SHIFT5_ROWS = Object.freeze([
  [0,  0,    "0",   false, false],
  [5,  0,    "0",   false, false],
  [10, 0,    "0",   false, false],
  [15, 0,    "0",   false, false],
  [20, 0,    "0",   false, false],
  [25, 3,    "0",   false, false],
  [30, 5,    "0",   false, false],
  [35, 7,    "1d6", false, false],
  [40, null, "2d6", true,  true],
  [45, null, "2d6", true,  true],
  [50, null, "2d6", true,  true]
]);

// Crash-table routing for >30 mph direct-crash braking.
export const DELUXE_BRAKING_CRASH_TABLE_CASES = Object.freeze([
  { input: { body: "subcompact" }, expected: 1 },
  { input: { body: "midsize" }, expected: 1 },
  { input: { body: "cycleMedium" }, expected: 1 },
  { input: { body: "trikeStandard" }, expected: 1 },
  { input: { body: "minibus" }, expected: 2 },
  { input: { body: "bus30" }, expected: 2 },
  { input: { body: "bus40" }, expected: 2 },
  { input: { vehicleClass: "bus" }, expected: 2 },
  { input: { body: "tractorStandard" }, expected: 3 },
  { input: { body: "semiVan" }, expected: 3 },
  { input: { body: "carTrailer10" }, expected: 3 },
  { input: { body: "midsize", towing: true }, expected: 3 },
  { input: { vehicleClass: "trailer" }, expected: 3 },
  { input: { vehicleClass: "rig" }, expected: 3 }
]);

// Discrete Deluxe 1985 maneuvers: [input, expectedDifficulty]
export const DELUXE_MANEUVER_ROWS = Object.freeze([
  [{ kind: "straight" }, 0],
  [{ kind: "swerve", angle: 15 }, 1],
  [{ kind: "swerve", angle: -15 }, 1],
  [{ kind: "hardSwerve", angle: 30 }, 3],
  [{ kind: "hardSwerve", angle: -30 }, 3],
  [{ kind: "bend", angle: 45 }, 3],
  [{ kind: "bend", angle: -45 }, 3],
  [{ kind: "tightBend", angle: 90 }, 6],
  [{ kind: "tightBend", angle: -90 }, 6],
  [{ kind: "drift" }, 1],
  [{ kind: "drift", drift: -0.25 }, 1],
  [{ kind: "steepDrift" }, 3],
  [{ kind: "steepDrift", drift: 0.5 }, 3],
  [{ kind: "pivot", speed: 5 }, 0],
  [{ kind: "eveningOut" }, 0],
  [{ kind: "bootlegger", speed: 20 }, 7],
  [{ kind: "bootlegger", speed: 35 }, 7]
]);
