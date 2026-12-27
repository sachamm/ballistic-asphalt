// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_AERO_MIN_SPEED,
  DELUXE_CONTROL,
  DELUXE_CONTROL_HANDLING_COLUMNS,
  DELUXE_MAX_BUILT_HC,
  DELUXE_TERRAIN_CRASH_MODIFIER,
  clampedStartingHC,
  deluxeAeroDifficultyReduction,
  deluxeControlCheck,
  deluxeControlRequirement,
  deluxeControlTarget,
  deluxeCrashModifier,
  deluxeEffectiveDifficulty,
  deluxeOffroadBailoutSpeed,
  deluxeOffroadWearChecks,
  deluxeRecoverHandling,
  deluxeTerrainCrashModifier,
  deluxeTrailerTireLoss
} from "../module/rules/deluxe/handling.mjs";
import {
  DELUXE_ABOVE_200_CASES,
  DELUXE_CONTROL_ORACLE,
  DELUXE_CONTROL_ROWS,
  DELUXE_OFFROAD_CASES,
  DELUXE_STARTING_HC_CASES,
  DELUXE_TRAILER_TIRE_CASES
} from "./fixtures/deluxe-1985-control.mjs";

test("DELUXE_CONTROL matches every cell of the 20-band x 10-column Deluxe 1985 control table", () => {
  assert.equal(DELUXE_CONTROL.length, 20);
  assert.deepEqual(DELUXE_CONTROL_HANDLING_COLUMNS, DELUXE_CONTROL_ORACLE.columns);
  assert.equal(DELUXE_MAX_BUILT_HC, 3);

  for (const [lower, upper, expectedCrashMod, rowTargets] of DELUXE_CONTROL_ROWS) {
    assert.equal(rowTargets.length, DELUXE_CONTROL_ORACLE.columns.length);
    for (const speed of [lower, upper, -lower, -upper]) {
      assert.equal(deluxeCrashModifier(speed), expectedCrashMod, `crashMod(${speed})`);
      DELUXE_CONTROL_ORACLE.columns.forEach((hc, colIndex) => {
        const expected = rowTargets[colIndex];
        assert.equal(
          deluxeControlTarget(speed, hc),
          expected,
          `controlTarget(speed=${speed}, hc=${hc})`
        );
        const posReq = deluxeControlRequirement(hc, speed);
        assert.deepEqual(posReq, {
          handling: hc,
          target: expected,
          crashModifier: expectedCrashMod
        });
      });
    }
  }
});

test("deluxeControlTarget handles zero speed, reflex-boosted HC > 3, and speeds above 200 mph", () => {
  for (const hc of DELUXE_CONTROL_ORACLE.columns) {
    assert.equal(deluxeControlTarget(0, hc), 0);
  }
  assert.equal(deluxeCrashModifier(0), -2);
  assert.equal(deluxeControlTarget(200, 4), 0);
  assert.equal(deluxeControlTarget(200, 5), 0);

  for (const { speed, crashModifier, targets } of DELUXE_ABOVE_200_CASES) {
    assert.equal(deluxeCrashModifier(speed), crashModifier, `crashMod(${speed})`);
    DELUXE_CONTROL_ORACLE.columns.forEach((hc, colIndex) => {
      assert.equal(deluxeControlTarget(speed, hc), targets[colIndex], `speed=${speed}, hc=${hc}`);
    });
  }
});

test("deluxeControlRequirement and deluxeControlCheck apply difficulty, floor at -6, and validate dice", () => {
  // D0 is always safe even at high speed and low handling.
  const zeroDiff = deluxeControlRequirement({ speed: 120, handling: -6, difficulty: 0 });
  assert.deepEqual(zeroDiff, { handling: -6, target: 0, crashModifier: 4 });
  assert.equal(deluxeControlCheck({ speed: 120, handling: -6, difficulty: 0 }).success, true);

  // Handling 1 - D3 = -2 at 60 mph -> target 2, crashModifier +1.
  const req = deluxeControlRequirement({ speed: 60, handling: 1, difficulty: 3 });
  assert.deepEqual(req, { handling: -2, target: 2, crashModifier: 1 });
  assert.equal(deluxeControlCheck({ speed: 60, handling: 1, difficulty: 3, roll: 2 }).success, true);
  assert.equal(deluxeControlCheck({ speed: 60, handling: 1, difficulty: 3, roll: 1 }).success, false);

  // Positional 3-argument form matches object form.
  assert.deepEqual(deluxeControlRequirement(1, 60, 3), req);

  // Unavoidable loss (target 7) fails without requiring a die roll.
  const autoFail = deluxeControlCheck({ speed: 100, handling: -2, difficulty: 3 });
  assert.equal(autoFail.handling, -5);
  assert.equal(autoFail.target, 7);
  assert.equal(autoFail.success, false);

  // Floors handling status at -6.
  const floored = deluxeControlRequirement({ speed: 20, handling: -5, difficulty: 4 });
  assert.equal(floored.handling, -6);
  assert.equal(floored.target, 2);

  // Rejects invalid die when roll is needed.
  assert.throws(() => deluxeControlCheck({ speed: 60, handling: 1, difficulty: 3, roll: 7 }), RangeError);
  assert.throws(() => deluxeControlCheck({ speed: 60, handling: 1, difficulty: 3, roll: 0 }), RangeError);
});

test("clampedStartingHC and deluxeRecoverHandling enforce [-3, +5] bounds", () => {
  for (const [hc, reflex, expected] of DELUXE_STARTING_HC_CASES) {
    assert.equal(clampedStartingHC(hc, reflex), expected, `clampedStartingHC(${hc}, ${reflex})`);
  }

  assert.equal(deluxeRecoverHandling({ handling: 2, handlingClass: 3, skill: 1, reflex: 2 }), 5);
  assert.equal(deluxeRecoverHandling({ handling: 4, handlingClass: 4, skill: 2, reflex: 2 }), 5);
  assert.equal(deluxeRecoverHandling({ handling: -5, handlingClass: -4, skill: 0, reflex: 0 }), -4);
  assert.equal(deluxeRecoverHandling({ handling: -3, handlingClass: -4, skill: 0, reflex: 0 }), -3);
});

test("aero difficulty reduction applies -D1 per device at 60 mph or faster and skips control at D0", () => {
  assert.equal(DELUXE_AERO_MIN_SPEED, 60);
  assert.equal(deluxeAeroDifficultyReduction({ speed: 55, spoiler: true, airdam: true }), 0);
  assert.equal(deluxeAeroDifficultyReduction({ speed: 60, spoiler: true, airdam: false }), 1);
  assert.equal(deluxeAeroDifficultyReduction({ speed: 60, spoiler: false, airdam: true }), 1);
  assert.equal(deluxeAeroDifficultyReduction({ speed: 60, spoiler: true, airdam: true }), 2);

  assert.equal(deluxeEffectiveDifficulty(1, { speed: 60, spoiler: true }), 0);
  assert.equal(deluxeEffectiveDifficulty(2, { speed: 60, spoiler: true, airdam: true }), 0);
  assert.equal(deluxeEffectiveDifficulty(3, { speed: 60, spoiler: true, airdam: true }), 1);
  assert.equal(deluxeEffectiveDifficulty(3, { speed: 55, spoiler: true, airdam: true }), 3);
});

test("off-road rules enforce zero terrain crash modifier, 0/1/2 wear checks, and speed - 30 bailout", () => {
  assert.equal(DELUXE_TERRAIN_CRASH_MODIFIER, 0);
  assert.equal(deluxeTerrainCrashModifier(), 0);

  for (const [speed, expectedChecks, expectedBailout] of DELUXE_OFFROAD_CASES) {
    assert.equal(deluxeOffroadWearChecks(speed), expectedChecks, `wearChecks(${speed})`);
    assert.equal(deluxeOffroadBailoutSpeed(speed), expectedBailout, `bailoutSpeed(${speed})`);
  }
});

test("deluxeTrailerTireLoss maps 1st paired loss to D1, 2nd to D2, and full side to Table 3 + HC -3", () => {
  for (const [input, expected] of DELUXE_TRAILER_TIRE_CASES) {
    assert.deepEqual(deluxeTrailerTireLoss(input), expected);
  }
});
