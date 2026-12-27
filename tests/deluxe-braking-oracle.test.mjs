// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_REVERSE_LIMIT,
  DELUXE_MANEUVERS,
  DELUXE_REJECTED_MANEUVERS,
  deluxeSpeedChangeBlocker,
  deluxeReverseLimit,
  deluxeBrakingCrashTable,
  deluxeBraking,
  deluxeChangeSpeed,
  deluxeManeuverDifficulty,
  deluxeBootlegger
} from "../module/rules/deluxe/movement.mjs";
import {
  DELUXE_BRAKING_ORACLE,
  DELUXE_BRAKING_ROWS,
  DELUXE_BRAKING_SHIFT5_ROWS,
  DELUXE_BRAKING_CRASH_TABLE_CASES,
  DELUXE_MANEUVER_ROWS
} from "./fixtures/deluxe-1985-braking.mjs";

test("Deluxe hard braking table matches every printed deceleration row and direct-crash boundary", () => {
  assert.equal(DELUXE_BRAKING_ORACLE.profile, "deluxe-1985");

  for (const [difference, difficulty, tireDamage, directCrash, lost] of DELUXE_BRAKING_ROWS) {
    const result = deluxeBraking(difference);
    assert.equal(result.difficulty, difficulty, `difficulty at -${difference} mph`);
    assert.equal(result.tireDamage, tireDamage, `tireDamage at -${difference} mph`);
    assert.equal(result.directCrash, directCrash, `directCrash at -${difference} mph`);
    assert.equal(result.lost, lost, `lost at -${difference} mph`);
    assert.equal(result.crashTable, directCrash ? 1 : null, `crashTable at -${difference} mph`);
  }

  assert.throws(() => deluxeBraking(50), /Deceleration/);
});

test("Deluxe braking supports optional +5 mph hybrid shift (ABS/HD brakes)", () => {
  for (const [difference, difficulty, tireDamage, directCrash, lost] of DELUXE_BRAKING_SHIFT5_ROWS) {
    const result = deluxeBraking(difference, 5);
    assert.equal(result.difficulty, difficulty, `shifted difficulty at -${difference} mph`);
    assert.equal(result.tireDamage, tireDamage, `shifted tireDamage at -${difference} mph`);
    assert.equal(result.directCrash, directCrash, `shifted directCrash at -${difference} mph`);
    assert.equal(result.lost, lost, `shifted lost at -${difference} mph`);
  }

  assert.throws(() => deluxeBraking(55, 5), /Deceleration/);
  assert.throws(() => deluxeBraking(20, 3), /5 mph/);
  assert.throws(() => deluxeBraking(45, 10), /Brake shift/);
});

test("Deluxe >30 mph braking routes direct crashes to Table 2 (bus), Table 3 (trailer/rig), or Table 1 (others)", () => {
  for (const { input, expected } of DELUXE_BRAKING_CRASH_TABLE_CASES) {
    assert.equal(deluxeBrakingCrashTable(input), expected, JSON.stringify(input));
    const brake = deluxeBraking(35, 0, input);
    assert.equal(brake.directCrash, true);
    assert.equal(brake.lost, true);
    assert.equal(brake.tireDamage, "2d6");
    assert.equal(brake.crashTable, expected);
  }
  // Towing takes precedence over bus (Table 3); solo ten-wheel cabs stay on Table 1.
  assert.equal(deluxeBrakingCrashTable({ body: "bus40", towing: true }), 3);
  assert.equal(deluxeBrakingCrashTable({ body: "cabOverEngine" }), 1);
  assert.equal(deluxeBrakingCrashTable({ body: "cabLongHood" }), 1);
  assert.equal(deluxeBrakingCrashTable({ body: "cabOverEngine", towing: true }), 3);
});

test("Deluxe speed changes are Phase-1-only before movementStarted and enforce flat 20 mph / 0 cycle reverse", () => {
  assert.equal(deluxeSpeedChangeBlocker({ phase: 1, movementStarted: false, changed: false }), null);
  assert.match(deluxeSpeedChangeBlocker({ phase: 2 }), /Phase 1/);
  assert.match(deluxeSpeedChangeBlocker({ phase: 10 }), /Phase 1/);
  assert.match(deluxeSpeedChangeBlocker({ phase: 1, movementStarted: true }), /before movement/);
  assert.match(deluxeSpeedChangeBlocker({ phase: 1, changed: true }), /already changed/);

  assert.equal(DELUXE_REVERSE_LIMIT, 20);
  assert.equal(deluxeReverseLimit("subcompact"), 20);
  assert.equal(deluxeReverseLimit("van"), 20);
  assert.equal(deluxeReverseLimit("cycleLight"), 0);
  assert.equal(deluxeReverseLimit("cycleHeavy"), 0);

  // Braking in Phase 1 does not set maneuvered.
  const braked = deluxeChangeSpeed({
    speed: 60,
    target: 35,
    acceleration: 5,
    topSpeed: 100,
    phase: 1,
    movementStarted: false
  });
  assert.equal(braked.speed, 35);
  assert.equal(braked.difficulty, 5);
  assert.equal(braked.setsManeuvered, false);

  // Phase 2 speed change is rejected.
  assert.throws(
    () => deluxeChangeSpeed({ speed: 40, target: 45, acceleration: 5, topSpeed: 100, phase: 2 }),
    /Phase 1/
  );
  // Movement already started in Phase 1 is rejected.
  assert.throws(
    () => deluxeChangeSpeed({ speed: 40, target: 45, acceleration: 5, topSpeed: 100, phase: 1, movementStarted: true }),
    /before movement/
  );
  // Flat 20 mph reverse works even when topSpeed is 60 or 120 (not topSpeed/5).
  const rev = deluxeChangeSpeed({
    speed: -15,
    target: -20,
    acceleration: 5,
    topSpeed: 60,
    previousDirection: -1
  });
  assert.equal(rev.speed, -20);
  assert.throws(
    () => deluxeChangeSpeed({ speed: -20, target: -25, acceleration: 5, topSpeed: 120, previousDirection: -1 }),
    /powered limit/
  );
  // Cycles cannot reverse or push-reverse.
  assert.throws(
    () => deluxeChangeSpeed({ speed: 0, target: -5, acceleration: 5, topSpeed: 100, body: "cycleMedium", stoppedTurn: true }),
    /Cycles cannot reverse/
  );

  // Direction changes require stopping for a complete turn first.
  assert.throws(
    () => deluxeChangeSpeed({ speed: 10, target: -5, acceleration: 5, topSpeed: 100 }),
    /complete turn/
  );
  assert.throws(
    () => deluxeChangeSpeed({ speed: -10, target: 5, acceleration: 5, topSpeed: 100, previousDirection: -1 }),
    /complete turn/
  );
  assert.throws(
    () => deluxeChangeSpeed({ speed: 0, target: -5, acceleration: 5, topSpeed: 100, previousDirection: 1, stoppedTurn: false }),
    /complete turn/
  );
  assert.throws(
    () => deluxeChangeSpeed({ speed: 0, target: 5, acceleration: 5, topSpeed: 100, previousDirection: -1, stoppedTurn: false }),
    /complete turn/
  );
  const reversedAfterStop = deluxeChangeSpeed({
    speed: 0,
    target: -5,
    acceleration: 5,
    topSpeed: 100,
    previousDirection: 1,
    stoppedTurn: true
  });
  assert.equal(reversedAfterStop.speed, -5);
  const forwardAfterStop = deluxeChangeSpeed({
    speed: 0,
    target: 5,
    acceleration: 5,
    topSpeed: 100,
    previousDirection: -1,
    stoppedTurn: true
  });
  assert.equal(forwardAfterStop.speed, 5);
});

test("Deluxe maneuvers are strictly discrete and reject Classic-only maneuvers and non-discrete angles", () => {
  assert.deepEqual(DELUXE_REJECTED_MANEUVERS, ["controlledSkid", "controlledSwerve", "tStop"]);
  assert.equal(DELUXE_MANEUVERS.bootlegger.phases, 2);

  for (const [input, expected] of DELUXE_MANEUVER_ROWS) {
    assert.equal(deluxeManeuverDifficulty(input), expected, JSON.stringify(input));
  }

  // Reverse and road modifiers apply to non-straight maneuvers; straight rejects nonzero geometry.
  assert.equal(deluxeManeuverDifficulty({ kind: "swerve", angle: 15, reverse: true, road: 1 }), 3);
  assert.equal(deluxeManeuverDifficulty({ kind: "straight", reverse: true, road: 2 }), 0);
  assert.equal(deluxeManeuverDifficulty({ kind: "straight", angle: 0, drift: 0 }), 0);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "straight", angle: 45 }), /exact ±0°/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "straight", drift: 0.5 }), /exact ±0"/);

  // Explicitly rejected Classic-only maneuvers.
  assert.throws(() => deluxeManeuverDifficulty({ kind: "controlledSkid", angle: 30 }), /not available in Deluxe 1985/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "controlledSwerve", angle: 30 }), /not available in Deluxe 1985/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "tStop", angle: 90 }), /not available in Deluxe 1985/);

  // Non-discrete angles rejected.
  for (const badAngle of [0, 15, 30, 31, 60, 75, 90]) {
    assert.throws(() => deluxeManeuverDifficulty({ kind: "bend", angle: badAngle }), /exact ±45°/);
  }
  assert.throws(() => deluxeManeuverDifficulty({ kind: "tightBend", angle: 45 }), /exact ±90°/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "swerve", angle: 30 }), /exact ±15°/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "hardSwerve", angle: 15 }), /exact ±30°/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "drift", drift: 0.5 }), /exact ±0\.25"/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "steepDrift", drift: 0.25 }), /exact ±0\.5"/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "pivot", speed: 10 }), /5 mph/);

  // Contradictory cross-axis geometry is rejected across all maneuver kinds.
  assert.throws(() => deluxeManeuverDifficulty({ kind: "swerve", angle: 15, drift: 0.75 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "hardSwerve", angle: 30, drift: 0.25 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "bend", angle: 45, drift: 0.25 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "tightBend", angle: 90, drift: 0.25 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "pivot", speed: 5, drift: 0.25 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "bootlegger", speed: 25, drift: 0.25 }), /nonzero lateral shift/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "drift", drift: 0.25, angle: 31 }), /nonzero angle/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "steepDrift", drift: 0.5, angle: 15 }), /nonzero angle/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "eveningOut", angle: 15 }), /nonzero angle/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "eveningOut", drift: 0.25 }), /nonzero lateral shift/);
  assert.equal(deluxeManeuverDifficulty({ kind: "swerve", angle: 15, drift: 0 }), 1);
  assert.equal(deluxeManeuverDifficulty({ kind: "drift", drift: 0.25, angle: 0 }), 1);

  // Rotational maneuvers (pivot, bootlegger) accept valid angles while still rejecting nonzero drift.
  assert.equal(deluxeManeuverDifficulty({ kind: "pivot", speed: 5, angle: 90 }), 0);
  assert.equal(deluxeManeuverDifficulty({ kind: "pivot", speed: 5, angle: -180 }), 0);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "pivot", speed: 5, angle: 400 }), /Angle/);
  assert.equal(deluxeManeuverDifficulty({ kind: "bootlegger", speed: 25, angle: -1 }), 7);
  assert.equal(deluxeManeuverDifficulty({ kind: "bootlegger", speed: 25, angle: 180 }), 7);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "bootlegger", speed: 25, angle: 0 }), /nonzero/);
  assert.throws(() => deluxeManeuverDifficulty({ kind: "bootlegger", speed: 25, angle: -400 }), /Angle/);

  // Bootlegger helper checks speed range and eligible bodies.
  const boot = deluxeBootlegger({ speed: 25, turnStartSpeed: 30, body: "midsize", angle: -1 });
  assert.deepEqual(boot, {
    kind: "bootlegger",
    direction: -1,
    initialSpeed: 25,
    difficulty: 7,
    phases: 2,
    lost: 0
  });
  assert.throws(() => deluxeBootlegger({ speed: 15, body: "midsize", angle: 1 }), /20–35/);
  assert.throws(() => deluxeBootlegger({ speed: 40, body: "midsize", angle: 1 }), /20–35/);
  assert.throws(() => deluxeBootlegger({ speed: 25, body: "cycleHeavy", angle: 1 }), /Cycles/);
  assert.throws(() => deluxeBootlegger({ speed: 25, body: "bus40", angle: 1 }), /Oversized/);
});
