// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_CYCLE_ROLL_UNDRIVABLE,
  DELUXE_LOST_CYCLE_RIDER_CRASH_MODIFIER,
  deluxeBrakingCrashTable,
  deluxeCrashResult,
  deluxeCycleLostRiderCrash,
  deluxeFlipsEndOverEnd,
  deluxeHelicopterCrashResult,
  deluxeJackknifeCheck
} from "../module/rules/deluxe/handling.mjs";
import {
  DELUXE_CRASH_TABLE_1,
  DELUXE_CRASH_TABLE_2,
  DELUXE_CRASH_TABLE_3,
  DELUXE_CRASH_TABLE_4,
  DELUXE_CRASH_TOTAL_CASES,
  DELUXE_END_OVER_END_CASES
} from "./fixtures/deluxe-1985-crash.mjs";

function rollForTotal(table, targetTotal) {
  // At 40 mph, deluxeCrashModifier(40) === 0, so total = dice(3) + modifier.
  return deluxeCrashResult({ table, dice: 3, speed: 40, modifier: targetTotal - 3 });
}

test("deluxeCrashResult strictly validates 1d6 and computes total = dice + crashMod(speed) + modifier", () => {
  for (const badDice of [0, 7, 8, 12, 2.5, -1, Number.NaN]) {
    assert.throws(() => deluxeCrashResult({ table: 1, dice: badDice, speed: 40 }), RangeError);
  }
  assert.throws(() => deluxeCrashResult({ table: 0, dice: 3, speed: 40 }), RangeError);
  assert.throws(() => deluxeCrashResult({ table: 5, dice: 3, speed: 40 }), RangeError);

  for (const [dice, speed, modifier, expectedTotal] of DELUXE_CRASH_TOTAL_CASES) {
    // Extra Classic-style difficulty/skill properties must NOT alter the Deluxe total.
    const result = deluxeCrashResult({ table: 1, dice, speed, modifier, difficulty: 7, skill: 3 });
    assert.equal(result.total, expectedTotal, `dice=${dice}, speed=${speed}, mod=${modifier}`);
  }
});

test("Crash Table 1 (Skids/Rolls) matches every outcome band, zero skid speed loss, no spinout, and *** auto-fire block", () => {
  for (const { totals, expected } of DELUXE_CRASH_TABLE_1) {
    for (const total of totals) {
      const actual = rollForTotal(1, total);
      assert.deepEqual(actual, { total, ...expected }, `Table 1 total=${total}`);
      assert.notEqual(actual.kind, "spin");
      if (actual.kind === "skid") assert.equal(actual.deceleration, 0);
      if (actual.firePenalty === null) assert.equal(actual.blocksAutoFire, true);
      else assert.equal(actual.blocksAutoFire, false);
    }
  }
});

test("Crash Table 1 vault end-over-end applies ONLY to tightBend and hardSwerve", () => {
  for (const [maneuver, expected] of DELUXE_END_OVER_END_CASES) {
    assert.equal(deluxeFlipsEndOverEnd(maneuver), expected, `deluxeFlipsEndOverEnd(${String(maneuver)})`);
    const vault = deluxeCrashResult({ table: 1, dice: 6, speed: 100, modifier: 1, maneuver });
    assert.equal(vault.kind, "vault");
    assert.equal(vault.endOverEnd, expected, `vault endOverEnd for ${String(maneuver)}`);
  }
});

test("cycles use Tables 1/2, become undrivable on a roll, and roll Table 1 at +4 when rider is incapacitated", () => {
  assert.equal(DELUXE_CYCLE_ROLL_UNDRIVABLE, true);
  assert.equal(DELUXE_LOST_CYCLE_RIDER_CRASH_MODIFIER, 4);

  const cycleRoll = deluxeCrashResult({ table: 1, dice: 5, speed: 40, cycle: true });
  assert.equal(cycleRoll.kind, "roll");
  assert.equal(cycleRoll.undrivable, true);

  const burningCycleRoll = deluxeCrashResult({ table: 1, dice: 6, speed: 40, cycle: true });
  assert.equal(burningCycleRoll.kind, "roll");
  assert.equal(burningCycleRoll.ignition, true);
  assert.equal(burningCycleRoll.undrivable, true);

  const lostRider = deluxeCycleLostRiderCrash({ dice: 1, speed: 40 });
  assert.equal(lostRider.total, 5);
  assert.equal(lostRider.table, 1);
  assert.equal(lostRider.kind, "roll");
  assert.equal(lostRider.undrivable, true);
});

test("Crash Table 2 (Fishtails and over-braking buses) matches every outcome band", () => {
  assert.equal(deluxeBrakingCrashTable({ bus: true }), 2);
  assert.equal(deluxeBrakingCrashTable({ trailer: true }), 3);
  assert.equal(deluxeBrakingCrashTable({}), 1);

  for (const { totals, expected } of DELUXE_CRASH_TABLE_2) {
    for (const total of totals) {
      const actual = rollForTotal(2, total);
      assert.deepEqual(actual, { total, ...expected }, `Table 2 total=${total}`);
    }
  }
});

test("Crash Table 3 (Trailers/Rigs) matches every outcome band from <= -1 through >= 12 and jackknife > 90 deg", () => {
  for (const { totals, expected } of DELUXE_CRASH_TABLE_3) {
    for (const total of totals) {
      const actual = rollForTotal(3, total);
      assert.deepEqual(actual, { total, ...expected }, `Table 3 total=${total}`);
    }
  }

  // Jackknife is strictly > 90 degrees; 1-3 on 1d6 breaks the hitch.
  assert.deepEqual(deluxeJackknifeCheck({ angle: 90, roll: 1 }), { jackknifed: false, rollDue: false, breaks: false });
  assert.deepEqual(deluxeJackknifeCheck({ angle: 91 }), { jackknifed: true, rollDue: true, needsRoll: true, breaks: false });
  for (const roll of [1, 2, 3]) {
    assert.deepEqual(deluxeJackknifeCheck({ angle: 95, roll }), { jackknifed: true, rollDue: true, roll, breaks: true });
  }
  for (const roll of [4, 5, 6]) {
    assert.deepEqual(deluxeJackknifeCheck({ angle: 95, roll }), { jackknifed: true, rollDue: true, roll, breaks: false });
  }
});

test("Helicopter Crash Table (Table 4) matches every outcome band from <= 1 through >= 10", () => {
  for (const { totals, expected } of DELUXE_CRASH_TABLE_4) {
    for (const total of totals) {
      const viaMain = rollForTotal(4, total);
      const viaHelper = deluxeHelicopterCrashResult({ dice: 3, speed: 40, modifier: total - 3 });
      assert.deepEqual(viaMain, { total, ...expected }, `Table 4 total=${total}`);
      assert.deepEqual(viaHelper, viaMain);
    }
  }
});
