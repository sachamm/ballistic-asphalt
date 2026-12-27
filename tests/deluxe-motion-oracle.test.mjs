// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_PHASES,
  DELUXE_MOVEMENT_LOW,
  DELUXE_MOVEMENT_HIGH,
  DELUXE_PEDESTRIAN_SPRINT_PHASES,
  phaseKey,
  deluxeNextPhase,
  deluxeMovementSchedule,
  phaseAllowancePlan,
  deluxeBootlegger,
  deluxePedestrianSchedule
} from "../module/rules/deluxe/movement.mjs";
import {
  DELUXE_MOTION_ORACLE,
  DELUXE_MOTION_LOW_ROWS,
  DELUXE_MOTION_HIGH_ROWS,
  DELUXE_MOTION_ABOVE_200_ROWS,
  DELUXE_MOTION_QUARTER_ROWS,
  DELUXE_PEDESTRIAN_STANDARD_ROWS,
  DELUXE_PEDESTRIAN_SPECIAL_CASES
} from "./fixtures/deluxe-1985-motion.mjs";

test("Deluxe low-speed chart (0..100 mph) matches every cell and key phase distinctions", () => {
  assert.equal(DELUXE_PHASES, 10);
  assert.equal(DELUXE_MOTION_LOW_ROWS.length, 21);

  // Explicit chart anchors called out in spec: 5 mph fixed 0.5" on Phase 5, 25 mph [3,7,9], 30 mph [3,6,9].
  assert.deepEqual(DELUXE_MOVEMENT_LOW[5], { phases: [5], oddPhase: 5, fixedHalf: true });
  assert.deepEqual(DELUXE_MOVEMENT_LOW[25], { phases: [3, 7, 9], oddPhase: 9 });
  assert.deepEqual(DELUXE_MOVEMENT_LOW[30], { phases: [3, 6, 9], oddPhase: null });

  for (const row of DELUXE_MOTION_LOW_ROWS) {
    const [speed, ...rest] = row;
    const expected = rest.slice(0, 10);
    const oddPhase = rest[10];
    assert.equal(DELUXE_MOVEMENT_LOW[speed].oddPhase, oddPhase, `oddPhase at ${speed} mph`);
    assert.deepEqual(deluxeMovementSchedule(speed), expected, `schedule at ${speed} mph`);
    assert.deepEqual(deluxeMovementSchedule(-speed), expected, `reverse schedule at -${speed} mph`);
    assert.equal(expected.reduce((a, b) => a + b, 0), speed / 10, `turn total at ${speed} mph`);
  }
});

test("Deluxe high-speed chart (105..200 mph) matches every cell, including 125 mph and 185 mph erratum", () => {
  assert.equal(DELUXE_MOTION_HIGH_ROWS.length, 20);
  assert.deepEqual(DELUXE_MOVEMENT_HIGH[125], { doublePhases: [3, 6, 9], oddPhase: 9 });
  assert.equal(DELUXE_MOVEMENT_HIGH[185].oddPhase, 10);
  assert.equal(DELUXE_MOVEMENT_HIGH[185].printedDiamondPhase, 9);
  assert.equal(DELUXE_MOTION_ORACLE.errata[0].speed, 185);

  for (const row of DELUXE_MOTION_HIGH_ROWS) {
    const [speed, ...rest] = row;
    const expected = rest.slice(0, 10);
    const oddPhase = rest[10];
    assert.equal(DELUXE_MOVEMENT_HIGH[speed].oddPhase, oddPhase, `oddPhase at ${speed} mph`);
    assert.deepEqual(deluxeMovementSchedule(speed), expected, `schedule at ${speed} mph`);
    assert.equal(expected.reduce((a, b) => a + b, 0), speed / 10, `turn total at ${speed} mph`);
  }
});

test("speeds above 200 mph add 1 inch per phase for each full 100 mph above 100", () => {
  for (const [speed, ...expected] of DELUXE_MOTION_ABOVE_200_ROWS) {
    assert.deepEqual(deluxeMovementSchedule(speed), expected, `schedule at ${speed} mph`);
    assert.equal(expected.reduce((a, b) => a + b, 0), speed / 10, `turn total at ${speed} mph`);
  }
});

test("2.5 mph intermediate speeds use ceil(s/5)*5 phases with 0.25 or 0.75 replacement", () => {
  for (const [speed, ...expected] of DELUXE_MOTION_QUARTER_ROWS) {
    assert.deepEqual(deluxeMovementSchedule(speed), expected, `quarter schedule at ${speed} mph`);
    assert.equal(expected.reduce((a, b) => a + b, 0), speed / 10, `turn total at ${speed} mph`);
  }
  // Sweep every 2.5 mph step from 0 to 300 mph for exact total distance.
  for (let speed = 0; speed <= 300; speed += 2.5) {
    const total = deluxeMovementSchedule(speed).reduce((a, b) => a + b, 0);
    assert.equal(total, speed / 10, `total distance at ${speed} mph`);
  }
  assert.throws(() => deluxeMovementSchedule(11), /2\.5 mph/);
  assert.throws(() => deluxeMovementSchedule(NaN), /Speed/);

  // Explicit halfMovePhase selection moves the fractional move to an earlier eligible phase.
  assert.deepEqual(deluxeMovementSchedule(25, { halfMovePhase: 3 }), [0, 0, 0.5, 0, 0, 0, 1, 0, 1, 0]);
  assert.deepEqual(deluxeMovementSchedule(25, { halfMovePhase: 7 }), [0, 0, 1, 0, 0, 0, 0.5, 0, 1, 0]);
  assert.deepEqual(deluxeMovementSchedule(125, { halfMovePhase: 3 }), [1, 1, 1.5, 1, 1, 2, 1, 1, 2, 1]);
  assert.throws(() => deluxeMovementSchedule(25, { halfMovePhase: 2 }), /not an eligible/);
  assert.throws(() => deluxeMovementSchedule(25, { halfMovePhase: 10 }), /not an eligible/);
  assert.throws(() => deluxeMovementSchedule(25, { halfMovePhase: 11 }), /Half-move phase/);
  assert.throws(() => deluxeMovementSchedule(25, { halfMovePhase: 0 }), /Half-move phase/);
});

test("deluxeNextPhase advances 1..10 and wraps Phase 10 to next turn Phase 1", () => {
  assert.deepEqual(deluxeNextPhase({ turn: 1, phase: 5 }), { turn: 1, phase: 6 });
  assert.deepEqual(deluxeNextPhase({ turn: 2, phase: 10 }), { turn: 3, phase: 1 });
  assert.throws(() => deluxeNextPhase({ turn: 1, phase: 11 }), /Phase/);
  assert.throws(() => deluxeNextPhase({ turn: 1, phase: 0 }), /Phase/);
});

test("phaseAllowancePlan supports flexible half-move election, forced oddPhase, skidCap, and 1.5\" maneuver", () => {
  const enc = (turn, phase) => ({ id: "enc1", turn, phase });

  // 25 mph: active phases [3, 7, 9], oddPhase 9.
  // Elect half-move early on Phase 3.
  const p3Elected = phaseAllowancePlan(25, enc(1, 3), {}, { halfMove: true });
  assert.equal(p3Elected.allowance, 0.5);
  assert.equal(p3Elected.halfMoveThisPhase, true);
  assert.equal(p3Elected.forcedFractional, false);
  assert.equal(p3Elected.canElectHalfMove, true);
  assert.equal(p3Elected.canManeuverOneInch, false);
  assert.equal(p3Elected.skidCap, 0.5);
  assert.equal(p3Elected.halfMovePhase, "enc1:1:3");
  assert.equal(p3Elected.phaseAllowance, 0.5);

  // Re-reading Phase 3 with saved turnState preserves fractional allowance and skidCap.
  const p3Reread = phaseAllowancePlan(25, enc(1, 3), { halfMovePhase: p3Elected.halfMovePhase, phaseAllowance: 0.5 });
  assert.equal(p3Reread.allowance, 0.5);
  assert.equal(p3Reread.halfMoveThisPhase, true);
  assert.equal(p3Reread.skidCap, 0.5);

  // Later phases (7 and 9) now receive full 1" allowance with no skidCap.
  const p7After = phaseAllowancePlan(25, enc(1, 7), { halfMovePhase: "enc1:1:3" });
  assert.equal(p7After.allowance, 1);
  assert.equal(p7After.halfMoveThisPhase, false);
  assert.equal(p7After.forcedFractional, false);
  assert.equal(p7After.canElectHalfMove, false);
  assert.equal(p7After.skidCap, null);

  const p9After = phaseAllowancePlan(25, enc(1, 9), { halfMovePhase: "enc1:1:3" });
  assert.equal(p9After.allowance, 1);
  assert.equal(p9After.halfMoveThisPhase, false);
  assert.equal(p9After.forcedFractional, false);
  assert.equal(p9After.skidCap, null);

  // If NOT elected on Phase 3 or 7, Phase 9 forces the fractional move.
  const p3Full = phaseAllowancePlan(25, enc(1, 3), {}, { halfMove: false });
  assert.equal(p3Full.allowance, 1);
  assert.equal(p3Full.halfMoveThisPhase, false);
  assert.equal(p3Full.forcedFractional, false);
  assert.equal(p3Full.skidCap, null);
  assert.equal(p3Full.halfMovePhase, null);

  const p9Forced = phaseAllowancePlan(25, enc(1, 9), {});
  assert.equal(p9Forced.allowance, 0.5);
  assert.equal(p9Forced.halfMoveThisPhase, true);
  assert.equal(p9Forced.forcedFractional, true);
  assert.equal(p9Forced.canElectHalfMove, false);
  assert.equal(p9Forced.skidCap, 0.5);
  assert.equal(p9Forced.halfMovePhase, "enc1:1:9");

  // Fixed 0.5" at 5 mph on Phase 5.
  const fiveP5 = phaseAllowancePlan(5, enc(1, 5), {});
  assert.equal(fiveP5.allowance, 0.5);
  assert.equal(fiveP5.halfMoveThisPhase, true);
  assert.equal(fiveP5.forcedFractional, true);
  assert.equal(fiveP5.canElectHalfMove, false);
  assert.equal(fiveP5.skidCap, 0.5);

  // Fixed-fractional speeds (2.5, 5, 105 mph) always enforce their fractional allowance and skidCap
  // even when an earlier-turn half-move was recorded before a mid-turn deceleration.
  for (const [fixedSpeed, expectedAllowance] of [[5, 0.5], [2.5, 0.25], [105, 1.5]]) {
    const fixedAfterEarly = phaseAllowancePlan(fixedSpeed, enc(1, 5), { halfMovePhase: "enc1:1:3" });
    assert.equal(fixedAfterEarly.allowance, expectedAllowance, `allowance at ${fixedSpeed} mph`);
    assert.equal(fixedAfterEarly.halfMoveThisPhase, true, `halfMoveThisPhase at ${fixedSpeed} mph`);
    assert.equal(fixedAfterEarly.forcedFractional, true, `forcedFractional at ${fixedSpeed} mph`);
    assert.equal(fixedAfterEarly.skidCap, 0.5, `skidCap at ${fixedSpeed} mph`);
    assert.equal(fixedAfterEarly.halfMovePhase, "enc1:1:5", `halfMovePhase at ${fixedSpeed} mph`);
  }

  // Even-speed transition is a clean no-op even if halfMove: true or prior halfMovePhase is present.
  const even = phaseAllowancePlan(30, enc(1, 6), { halfMovePhase: "enc1:1:3" }, { halfMove: true });
  assert.equal(even.allowance, 1);
  assert.equal(even.oddPhase, null);
  assert.equal(even.halfMoveThisPhase, false);
  assert.equal(even.forcedFractional, false);
  assert.equal(even.skidCap, null);
  assert.equal(even.halfMovePhase, null);

  // 105..195 mph: 1.5" fractional move still allows an optional 1" maneuver (canManeuverOneInch: true).
  const high115P4 = phaseAllowancePlan(115, enc(1, 4), {}, { halfMove: true });
  assert.equal(high115P4.allowance, 1.5);
  assert.equal(high115P4.halfMoveThisPhase, true);
  assert.equal(high115P4.canManeuverOneInch, true);
  assert.equal(high115P4.skidCap, 0.5);
  assert.equal(high115P4.halfMovePhase, "enc1:1:4");

  // Non-double phase at 115 mph gets 1" with no skidCap.
  const high115P1 = phaseAllowancePlan(115, enc(1, 1), {}, { halfMove: true });
  assert.equal(high115P1.allowance, 1);
  assert.equal(high115P1.halfMoveThisPhase, false);
  assert.equal(high115P1.skidCap, null);

  // Climb deduction reduces allowance floored at 0.
  const climbed = phaseAllowancePlan(25, enc(1, 3), {}, { climbDeduct: 0.5 });
  assert.equal(climbed.allowance, 0.5);
  assert.equal(climbed.skidCap, null);

  // Prior-turn halfMovePhase does not bleed into a new turn.
  const nextTurnP9 = phaseAllowancePlan(25, enc(2, 9), { halfMovePhase: "enc1:1:3" });
  assert.equal(nextTurnP9.allowance, 0.5);
  assert.equal(nextTurnP9.forcedFractional, true);
  assert.equal(nextTurnP9.halfMovePhase, "enc1:2:9");

  // Cannot elect half-move mid-phase after already spending more than fractional allowance;
  // canElectHalfMove reports false whenever electing half-move would throw.
  const overspentState = { phase: phaseKey(enc(1, 3)), spent: 0.75 };
  assert.equal(phaseAllowancePlan(25, enc(1, 3), overspentState).canElectHalfMove, false);
  assert.equal(phaseAllowancePlan(25, enc(1, 3), { phase: phaseKey(enc(1, 3)), spent: 0.5 }).canElectHalfMove, true);
  assert.throws(
    () => phaseAllowancePlan(25, enc(1, 3), overspentState, { halfMove: true }),
    /fractional allowance/
  );
});

test("deluxePedestrianSchedule matches 10-phase standard, crawl, water crawl, rooftop, and sprint rules", () => {
  assert.equal(DELUXE_PEDESTRIAN_SPRINT_PHASES, DELUXE_PEDESTRIAN_SPECIAL_CASES.sprintPhases);

  for (const [speed, ...expected] of DELUXE_PEDESTRIAN_STANDARD_ROWS) {
    assert.deepEqual(deluxePedestrianSchedule(speed), expected, `pedestrian ${speed} mph`);
  }

  assert.deepEqual(deluxePedestrianSchedule(5, { crawl: true }), DELUXE_PEDESTRIAN_SPECIAL_CASES.crawl);
  assert.deepEqual(deluxePedestrianSchedule(5, { crawl: true, inWater: true }), DELUXE_PEDESTRIAN_SPECIAL_CASES.waterCrawl);
  assert.deepEqual(deluxePedestrianSchedule(2.5, { rooftop: true }), DELUXE_PEDESTRIAN_SPECIAL_CASES.rooftop1);
  assert.deepEqual(deluxePedestrianSchedule(5, { rooftop: true }), DELUXE_PEDESTRIAN_SPECIAL_CASES.rooftop2);
  assert.deepEqual(deluxePedestrianSchedule(7.5, { rooftop: true }), DELUXE_PEDESTRIAN_SPECIAL_CASES.rooftop3);
  assert.throws(() => deluxePedestrianSchedule(10, { rooftop: true }), /Rooftop/);
});

test("deluxeBootlegger rejects ten-wheel truck cab bodies as oversized", () => {
  assert.throws(() => deluxeBootlegger({ speed: 25, body: "cabOverEngine", angle: 1 }), /Oversized/);
  assert.throws(() => deluxeBootlegger({ speed: 25, body: "cabLongHood", angle: -1 }), /Oversized/);
});
