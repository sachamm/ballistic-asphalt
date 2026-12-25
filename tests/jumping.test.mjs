// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {
  AIRBORNE_RESTRICTIONS,
  EDGE_DROP_KINDS,
  FALL_TABLE,
  FLIP_FACINGS,
  LANDING_SLOPES,
  advancePhaseByDistance,
  countMovementPhases,
  edgeDropOutcome,
  MAX_FALL_INCHES,
  fallDamage,
  fallLandingSpeed,
  fallPhases,
  fallPlan,
  fallProfile,
  jumpLanding,
  jumpLandingDifficulty,
  jumpLaunch,
  planAirborneEvent,
  vehicleCorners
} from "../module/rules/jumping.mjs";

test("jumpLaunch computes optimal, reduced, and non-launching ramp distances", () => {
  assert.deepEqual(jumpLaunch({ speed: 30, angle: 20 }), {
    launches: true, angleBand: "optimal", factor: 1, speed: 30, angle: 20, feet: 15, inches: 1
  });
  assert.deepEqual(jumpLaunch({ speed: 40, angle: 40 }), {
    launches: true, angleBand: "optimal", factor: 1, speed: 40, angle: 40, feet: 30, inches: 2
  });
  assert.deepEqual(jumpLaunch({ speed: 25, angle: 30 }), {
    launches: true, angleBand: "optimal", factor: 1, speed: 25, angle: 30, feet: 7.5, inches: 0.5
  });

  // Reduced bands: 15-19 and 41-45 degrees halve nominal distance.
  for (const angle of [15, 19, 41, 45]) {
    const result = jumpLaunch({ speed: 40, angle });
    assert.equal(result.launches, true);
    assert.equal(result.angleBand, "reduced");
    assert.equal(result.factor, 0.5);
    assert.equal(result.feet, 15);
    assert.equal(result.inches, 1);
  }

  // Slopes outside 15-45 degrees or speeds <= 20 mph do not launch.
  for (const params of [
    { speed: 40, angle: 14 },
    { speed: 40, angle: 46 },
    { speed: 20, angle: 30 },
    { speed: 10, angle: 30 }
  ]) {
    const result = jumpLaunch(params);
    assert.equal(result.launches, false);
    assert.equal(result.feet, 0);
    assert.equal(result.inches, 0);
  }

  assert.throws(() => jumpLaunch({ speed: -5, angle: 30 }), RangeError);
  assert.throws(() => jumpLaunch({ speed: 30, angle: 95 }), RangeError);
});

test("jumpLandingDifficulty applies 30-foot steps and slope modifiers", () => {
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 15 }), {
    baseDifficulty: 1, slopeModifier: 0, difficulty: 1
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 29 }), {
    baseDifficulty: 1, slopeModifier: 0, difficulty: 1
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 30 }), {
    baseDifficulty: 2, slopeModifier: 0, difficulty: 2
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 59 }), {
    baseDifficulty: 2, slopeModifier: 0, difficulty: 2
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 60 }), {
    baseDifficulty: 3, slopeModifier: 0, difficulty: 3
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 15, slope: "downward" }), {
    baseDifficulty: 1, slopeModifier: -1, difficulty: 0
  });
  assert.deepEqual(jumpLandingDifficulty({ distanceFeet: 30, slope: "upward" }), {
    baseDifficulty: 2, slopeModifier: 1, difficulty: 3
  });
  assert.throws(() => jumpLandingDifficulty({ distanceFeet: -1 }), RangeError);
  assert.throws(() => jumpLandingDifficulty({ distanceFeet: 15, slope: "cliff" }), RangeError);
});

test("jumpLanding checks each non-solid intact tire and exempts solids and destroyed tires", () => {
  const result = jumpLanding({
    distanceFeet: 30,
    slope: "level",
    tires: [
      { id: "fl", corner: "front-left", value: 4, roll: 1 },
      { id: "fr", corner: "front-right", value: 4, roll: 3 },
      { id: "rl", corner: "rear-left", value: 4, roll: 4 },
      { id: "rr", corner: "rear-right", value: 6, solid: true },
      { id: "spare", corner: "rear-right", value: 0 },
      { id: "lost", corner: "front-left", value: 4, wheelLost: true },
      { id: "gone", corner: "rear-left", value: 4, missing: true }
    ]
  });
  assert.equal(result.difficulty, 2);
  assert.equal(result.totalTireDamage, 2);
  assert.deepEqual(result.tireChecks, [
    { id: "fl", corner: "front-left", eligible: true, exemptReason: null, roll: 1, damage: 1 },
    { id: "fr", corner: "front-right", eligible: true, exemptReason: null, roll: 3, damage: 1 },
    { id: "rl", corner: "rear-left", eligible: true, exemptReason: null, roll: 4, damage: 0 },
    { id: "rr", corner: "rear-right", eligible: false, exemptReason: "solid", roll: null, damage: 0 },
    { id: "spare", corner: "rear-right", eligible: false, exemptReason: "destroyed", roll: null, damage: 0 },
    { id: "lost", corner: "front-left", eligible: false, exemptReason: "destroyed", roll: null, damage: 0 },
    { id: "gone", corner: "rear-left", eligible: false, exemptReason: "destroyed", roll: null, damage: 0 }
  ]);

  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: "bad" }), TypeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [null] }), TypeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [{ corner: "front", value: -1, roll: 4 }] }), RangeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [{ corner: "front", solid: "false", roll: 4 }] }), TypeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [{ corner: "front", wheelLost: 1, roll: 4 }] }), TypeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [{ corner: "front", missing: "yes", roll: 4 }] }), TypeError);
  assert.throws(() => jumpLanding({ distanceFeet: 15, tires: [{ corner: "front", roll: 7 }] }), RangeError);
});

test("FALL_TABLE and fallProfile match all 16 Classic p. 16 height rows and reject invalid heights", () => {
  const expected = [
    [0.25, 2, "1d6-2"],
    [0.5, 3, "1d6-1"],
    [0.75, 4, "1d6-1"],
    [1, 5, "1d6"],
    [1.25, 6, "1d6"],
    [1.5, 6, "1d6"],
    [1.75, 7, "1d6"],
    [2, 7, "1d6"],
    [2.25, 7, "1d6"],
    [2.5, 8, "1d6"],
    [2.75, 8, "2d6"],
    [3, 8, "2d6"],
    [3.25, 9, "2d6"],
    [3.5, 9, "3d6"],
    [3.75, 9, "3d6"],
    [4, 10, "3d6"]
  ];
  assert.equal(FALL_TABLE.length, 16);
  for (const [heightInches, phases, damage] of expected) {
    const profile = fallProfile(heightInches);
    assert.equal(profile.heightInches, heightInches);
    assert.equal(profile.phases, phases);
    assert.equal(profile.damage, damage);
    assert.equal(profile.turns * 5 + profile.remainderPhases, phases);
  }

  for (const bad of [0, -0.25, 100.25, Number.NaN, Infinity]) {
    assert.throws(() => fallProfile(bad), RangeError);
  }
});

// Sacha, 2026-12-24: an in-between height uses the next row up, and falls over
// 4 inches scale in a similar way (the formulas are the coordinator's reading).
test("in-between heights use the next printed row up and keep the entered height", () => {
  for (const [height, row] of [[0.1, 0.25], [0.3, 0.5], [1.3, 1.5], [3.26, 3.5], [3.9, 4], [4, 4]]) {
    const profile = fallProfile(height);
    const printed = FALL_TABLE.find(entry => entry.heightInches === row);
    assert.deepEqual([profile.heightInches, profile.tableHeightInches, profile.phases, profile.damage, profile.scaled], [height, row, printed.phases, printed.damage, false]);
  }
});

test("the landing-speed ram damage reproduces every printed damage row, and the timing formula all but two", () => {
  for (const row of FALL_TABLE) {
    assert.equal(fallDamage(row.heightInches), row.damage, `${row.heightInches}" damage`);
    const off = [1.25, 1.75].includes(row.heightInches) ? 1 : 0;
    assert.equal(fallPhases(row.heightInches) + off, row.phases, `${row.heightInches}" phases`);
  }
});

test("falls over 4 inches round up to a quarter inch and continue the table's curve, up to 100 inches", () => {
  for (const [height, table, damage, phases] of [[5, 5, "4d6", 11], [6, 6, "5d6", 12], [10, 10, "8d6", 15], [4.1, 4.25, "4d6", 10], [100, 100, "39d6", 48]]) {
    const profile = fallProfile(height);
    assert.deepEqual([profile.heightInches, profile.tableHeightInches, profile.damage, profile.phases, profile.scaled], [height, table, damage, phases, true], `${height}"`);
    assert.equal(profile.turns * 5 + profile.remainderPhases, phases);
  }
  assert.equal(MAX_FALL_INCHES, 100);
  assert.equal(fallLandingSpeed(100), 220);
  assert.equal(fallProfile(4 + 1e-12).scaled, false, "a rounding error over 4 inches stays on the printed row");
  assert.equal(planAirborneEvent({ speed: 0, dropHeightInches: 5 }).fall.damage, "4d6");
  assert.throws(() => planAirborneEvent({ speed: 0, dropHeightInches: 101 }), RangeError);
});

test("fallPlan tracks elapsed phases, forward distance, impact assessment phase, and airborne limits", () => {
  // 1" fall (5 phases) at 20 mph departing turn 1 phase 4 -> lands turn 2 phase 4, moves 2" forward.
  const oneInch = fallPlan({ heightInches: 1, speed: 20, departure: { turn: 1, phase: 4 } });
  assert.deepEqual(oneInch.landing, { turn: 2, phase: 4 });
  assert.equal(oneInch.forwardInches, 2);
  assert.equal(oneInch.movementPhases, 2);
  // movementSchedule(20) moves on phases 1 and 3, so first movement phase at/after (2,4) is (3,1).
  assert.deepEqual(oneInch.impactAssessment, { turn: 3, phase: 1 });
  assert.deepEqual(oneInch.airborne, AIRBORNE_RESTRICTIONS);
  assert.equal(oneInch.airborne.fireModifier, -2);
  assert.equal(oneInch.airborne.canAccelerate, false);
  assert.equal(oneInch.airborne.canManeuver, false);

  // At 50 mph, vehicle moves every phase, so impact assessment occurs on the landing phase itself.
  const fast = fallPlan({ heightInches: 0.25, speed: 50, departure: { turn: 1, phase: 5 } });
  assert.deepEqual(fast.landing, { turn: 2, phase: 2 });
  assert.deepEqual(fast.impactAssessment, { turn: 2, phase: 2 });
  assert.equal(fast.forwardInches, 2);
  assert.equal(fast.movementPhases, 2);

  // Zero-speed drop has zero forward travel and assesses at landing.
  const staticDrop = fallPlan({ heightInches: 0.5, speed: 0, departure: { turn: 1, phase: 1 } });
  assert.deepEqual(staticDrop.landing, { turn: 1, phase: 4 });
  assert.deepEqual(staticDrop.impactAssessment, { turn: 1, phase: 4 });
  assert.equal(staticDrop.forwardInches, 0);
  assert.equal(staticDrop.movementPhases, 0);

  // At 20 mph (moves on phases 1 and 3), phases 1 and 2 contain only 1 movement phase.
  assert.equal(countMovementPhases({ speed: 20, departure: { turn: 1, phase: 1 }, elapsedPhases: 2 }), 1);
});

test("edgeDropOutcome resolves single-corner, side, and end drop-offs", () => {
  assert.deepEqual(edgeDropOutcome({ kind: "singleCorner" }), {
    kind: "singleCorner",
    fallsOverEdge: false,
    handlingClassPenalty: 2,
    handlingLost: true,
    handlingStatus: -6,
    hazardDifficulty: 6,
    temporary: true,
    clearsOnGroundReturn: true
  });
  assert.deepEqual(edgeDropOutcome({ kind: "singleCorner", previouslySupported: false }), {
    kind: "singleCorner",
    fallsOverEdge: false,
    handlingClassPenalty: 2,
    handlingLost: false,
    handlingStatus: null,
    hazardDifficulty: 0,
    temporary: true,
    clearsOnGroundReturn: true
  });
  assert.throws(() => edgeDropOutcome({ kind: "singleCorner", previouslySupported: "yes" }), TypeError);

  assert.deepEqual(edgeDropOutcome({ kind: "side", controlSuccess: true }), {
    kind: "side",
    fallsOverEdge: false,
    impactLocation: "underbody",
    decelerationPerTurn: 30,
    requiresRecovery: true
  });

  assert.deepEqual(
    edgeDropOutcome({ kind: "side", controlSuccess: false, landingControlSuccess: false, fireRoll: 4 }),
    {
      kind: "side",
      fallsOverEdge: true,
      rollSidePerMovementPhase: true,
      handlingStatusOnLanding: -6,
      continuesRolling: true,
      stopsOnLanding: false,
      catchesFire: true
    }
  );
  assert.equal(
    edgeDropOutcome({ kind: "side", controlSuccess: false, landingControlSuccess: true, fireRoll: 3 }).catchesFire,
    false
  );
  assert.equal(
    edgeDropOutcome({ kind: "side", controlSuccess: false, landingControlSuccess: true, fireRoll: 3 }).stopsOnLanding,
    true
  );

  // End drop-off flips underbody -> front -> top -> back -> underbody (1 per movement phase).
  // At 20 mph, a 2-phase fall across phases 1 and 2 has only 1 movement phase, landing front-first.
  const scheduledFront = edgeDropOutcome({
    kind: "front",
    speed: 20,
    departure: { turn: 1, phase: 1 },
    elapsedPhases: 2
  });
  assert.equal(scheduledFront.flipsPerMovementPhase, 1);
  assert.equal(scheduledFront.movementPhases, 1);
  assert.equal(scheduledFront.landingFacing, "front");
  assert.equal(scheduledFront.nextPhaseFacing, "top");
  assert.equal(scheduledFront.secondaryLocation, "top");
  assert.equal(scheduledFront.secondaryDamage, "1d6");
  assert.equal(scheduledFront.secondaryDamagePerTire, false);
  assert.equal(scheduledFront.decelerationPerTurn, 30);

  const onTop = edgeDropOutcome({ kind: "front", movementPhases: 2 });
  assert.equal(onTop.landingFacing, "top");
  assert.equal(onTop.secondaryDamage, "0");
  assert.equal(onTop.secondaryDamagePerTire, false);
  assert.equal(onTop.postSettleMode, "roofSlide");

  const frontBack = edgeDropOutcome({ kind: "front", movementPhases: 3 });
  assert.equal(frontBack.landingFacing, "back");
  assert.equal(frontBack.nextPhaseFacing, "underbody");
  assert.equal(frontBack.secondaryLocation, "tires");
  assert.equal(frontBack.secondaryDamage, "1d6");
  assert.equal(frontBack.secondaryDamagePerTire, true);
  assert.equal(frontBack.postSettleMode, "normalDriving");

  const frontWheels = edgeDropOutcome({ kind: "front", movementPhases: 4 });
  assert.equal(frontWheels.landingFacing, "underbody");
  assert.equal(frontWheels.secondaryDamage, "0");
  assert.equal(frontWheels.secondaryDamagePerTire, false);
  assert.equal(frontWheels.postSettleMode, "normalDriving");

  // Rear drop reverses rotation: underbody -> back -> top -> front -> underbody.
  const rearFirst = edgeDropOutcome({ kind: "rear", movementPhases: 1 });
  assert.equal(rearFirst.landingFacing, "back");
  assert.equal(rearFirst.nextPhaseFacing, "underbody");
  assert.equal(rearFirst.secondaryLocation, "tires");
  assert.equal(rearFirst.secondaryDamage, "1d6");
  assert.equal(rearFirst.secondaryDamagePerTire, true);
  assert.equal(rearFirst.postSettleMode, "normalDriving");

  const rearTop = edgeDropOutcome({ kind: "rear", movementPhases: 2 });
  assert.equal(rearTop.landingFacing, "top");
  assert.equal(rearTop.secondaryDamage, "0");
  assert.equal(rearTop.secondaryDamagePerTire, false);
  assert.equal(rearTop.postSettleMode, "roofSlide");

  const rearFront = edgeDropOutcome({ kind: "rear", movementPhases: 3 });
  assert.equal(rearFront.landingFacing, "front");
  assert.equal(rearFront.nextPhaseFacing, "top");
  assert.equal(rearFront.secondaryLocation, "top");
  assert.equal(rearFront.secondaryDamage, "1d6");
  assert.equal(rearFront.secondaryDamagePerTire, false);
  assert.equal(rearFront.postSettleMode, "roofSlide");

  const rearWheels = edgeDropOutcome({ kind: "rear", movementPhases: 4 });
  assert.equal(rearWheels.landingFacing, "underbody");
  assert.equal(rearWheels.secondaryDamage, "0");
  assert.equal(rearWheels.secondaryDamagePerTire, false);
  assert.equal(rearWheels.postSettleMode, "normalDriving");

  assert.throws(() => edgeDropOutcome({ kind: "front", elapsedPhases: 2 }), TypeError);
  assert.throws(() => edgeDropOutcome({ kind: "side" }), TypeError);
  assert.throws(() => edgeDropOutcome({ kind: "side", controlSuccess: false, landingControlSuccess: true, fireRoll: 7 }), RangeError);
  assert.throws(() => edgeDropOutcome({ kind: "roof" }), RangeError);
});

test("vehicleCorners and planAirborneEvent compose family corners and jump-to-fall transitions", () => {
  assert.equal(Object.isFrozen(LANDING_SLOPES), true);
  assert.equal(Object.isFrozen(FLIP_FACINGS), true);
  assert.equal(Object.isFrozen(EDGE_DROP_KINDS), true);

  assert.deepEqual(vehicleCorners({ family: "car" }), ["front-left", "front-right", "rear-left", "rear-right"]);
  assert.deepEqual(vehicleCorners({ family: "cycle" }), ["front", "rear"]);
  assert.deepEqual(vehicleCorners({ family: "trike" }), ["front", "rear-left", "rear-right"]);
  assert.deepEqual(vehicleCorners({ family: "trike", reversed: true }), ["front-left", "front-right", "rear"]);
  assert.throws(() => vehicleCorners({ family: "boat" }), RangeError);
  assert.throws(() => vehicleCorners({ family: "trike", reversed: "true" }), TypeError);

  const rampJump = planAirborneEvent({
    speed: 40,
    takeoffAngle: 25,
    landingSlope: "downward",
    hasGroundAtJumpEnd: true,
    departure: { turn: 1, phase: 1 }
  });
  assert.equal(rampJump.mode, "jump");
  assert.equal(rampJump.jump.feet, 30);
  assert.equal(rampJump.jump.elapsedPhases, 2);
  assert.deepEqual(rampJump.jump.end, { turn: 1, phase: 3 });
  assert.equal(rampJump.landing.difficulty, 1);
  assert.equal(rampJump.fall, null);

  const rampIntoDrop = planAirborneEvent({
    speed: 40,
    takeoffAngle: 25,
    dropHeightInches: 1,
    hasGroundAtJumpEnd: false,
    departure: { turn: 2, phase: 1 }
  });
  assert.equal(rampIntoDrop.mode, "jumpThenFall");
  assert.equal(rampIntoDrop.jump.feet, 30);
  assert.equal(rampIntoDrop.jump.elapsedPhases, 2);
  assert.equal(rampIntoDrop.jump.traveledInches, 2);
  assert.deepEqual(rampIntoDrop.jump.end, { turn: 2, phase: 3 });
  assert.deepEqual(rampIntoDrop.fall.departure, { turn: 2, phase: 3 });
  assert.equal(rampIntoDrop.fall.phases, 5);
  assert.deepEqual(rampIntoDrop.fall.landing, { turn: 3, phase: 3 });

  // Jump travel crossing a turn boundary advances fall departure and fall schedule accurately.
  // At 40 mph (moves phases 1,2,3,5), a 2" jump starting (2,5) spends (2,5) and (3,1) -> fall starts (3,2).
  const crossTurnDrop = planAirborneEvent({
    speed: 40,
    takeoffAngle: 25,
    dropHeightInches: 0.5,
    hasGroundAtJumpEnd: false,
    departure: { turn: 2, phase: 5 }
  });
  assert.equal(crossTurnDrop.mode, "jumpThenFall");
  assert.equal(crossTurnDrop.jump.elapsedPhases, 2);
  assert.deepEqual(crossTurnDrop.jump.end, { turn: 3, phase: 2 });
  assert.deepEqual(crossTurnDrop.fall.departure, { turn: 3, phase: 2 });
  assert.deepEqual(crossTurnDrop.fall.landing, { turn: 3, phase: 5 });
  assert.deepEqual(crossTurnDrop.fall.impactAssessment, { turn: 3, phase: 5 });
  assert.equal(crossTurnDrop.fall.forwardInches, 2);
  assert.equal(crossTurnDrop.fall.movementPhases, 2);

  // Starting on a non-movement phase (phase 4 at 40 mph) skips the zero-move phase before completing the 2" jump.
  assert.deepEqual(
    advancePhaseByDistance({ speed: 40, departure: { turn: 1, phase: 4 }, distanceInches: 2 }),
    { elapsedPhases: 3, traveledInches: 2, end: { turn: 2, phase: 2 } }
  );

  // Zero distance advances 0 phases even at speed 0; positive distance at zero/invalid speed fails closed.
  assert.deepEqual(
    advancePhaseByDistance({ speed: 0, departure: { turn: 1, phase: 2 }, distanceInches: 0 }),
    { elapsedPhases: 0, traveledInches: 0, end: { turn: 1, phase: 2 } }
  );
  assert.throws(
    () => advancePhaseByDistance({ speed: 0, departure: { turn: 1, phase: 1 }, distanceInches: 1 }),
    RangeError
  );
  assert.throws(
    () => advancePhaseByDistance({ speed: Number.EPSILON, departure: { turn: 1, phase: 1 }, distanceInches: 1 }),
    RangeError
  );
  // Tiny positive distance (< 1e-8) never produces negative turns/phases or NaN on Turn 1 or Turn 2.
  assert.deepEqual(
    advancePhaseByDistance({ speed: 20, departure: { turn: 1, phase: 1 }, distanceInches: 1e-9 }),
    { elapsedPhases: 1, traveledInches: 1, end: { turn: 1, phase: 2 } }
  );
  assert.deepEqual(
    advancePhaseByDistance({ speed: 20, departure: { turn: 1, phase: 2 }, distanceInches: 1e-9 }),
    { elapsedPhases: 2, traveledInches: 1, end: { turn: 1, phase: 4 } }
  );
  assert.deepEqual(
    advancePhaseByDistance({ speed: 20, departure: { turn: 2, phase: 1 }, distanceInches: 1e-9 }),
    { elapsedPhases: 1, traveledInches: 1, end: { turn: 2, phase: 2 } }
  );
  // Multi-turn distance resolves directly without long iteration.
  assert.deepEqual(
    advancePhaseByDistance({ speed: 20, departure: { turn: 1, phase: 1 }, distanceInches: 20 }),
    { elapsedPhases: 48, traveledInches: 20, end: { turn: 10, phase: 4 } }
  );

  const cliffFall = planAirborneEvent({ speed: 20, takeoffAngle: 0, dropHeightInches: 0.75, departure: { turn: 1, phase: 2 } });
  assert.equal(cliffFall.mode, "fall");
  assert.equal(cliffFall.fall.damage, "1d6-1");
  assert.deepEqual(cliffFall.fall.landing, { turn: 2, phase: 1 });

  const grounded = planAirborneEvent({ speed: 20, takeoffAngle: 10, dropHeightInches: 0 });
  assert.equal(grounded.mode, "grounded");
  assert.equal(grounded.airborne, null);

  // Fail closed on invalid dropHeightInches, non-boolean hasGroundAtJumpEnd, or invalid departure.
  assert.throws(() => planAirborneEvent({ speed: 20, takeoffAngle: 10, dropHeightInches: -1 }), RangeError);
  assert.throws(() => planAirborneEvent({ speed: 40, takeoffAngle: 25, dropHeightInches: Number.NaN }), RangeError);
  assert.throws(() => planAirborneEvent({ speed: 40, takeoffAngle: 25, dropHeightInches: "abc" }), RangeError);
  assert.throws(() => planAirborneEvent({ speed: 40, takeoffAngle: 25, hasGroundAtJumpEnd: "false" }), TypeError);
  assert.throws(() => planAirborneEvent({ speed: 20, takeoffAngle: 10, departure: { turn: 0, phase: 1 } }), RangeError);
});
