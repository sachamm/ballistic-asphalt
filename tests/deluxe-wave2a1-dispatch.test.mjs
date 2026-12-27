// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";

import { CLASSIC_RULESET, DELUXE_RULESET } from "../module/rules/ruleset.mjs";
import {
  movementSchedule,
  nextPhase,
  phaseAllowancePlan,
  speedChangeBlocker,
  braking,
  changeSpeed,
  maneuverDifficulty
} from "../module/rules/movement.mjs";
import { specialManeuver } from "../module/rules/special-movement.mjs";
import { planVehicleMove } from "../module/rules/move-plan.mjs";
import {
  controlHandlingColumns,
  controlTarget,
  crashModifier,
  controlRequirement,
  controlCheck,
  reflexBonus,
  reflexResult,
  startingHandlingClass,
  recoverHandling,
  crashResult
} from "../module/rules/handling.mjs";
import { flipsEndOverEnd, spinRecovery, reverseLimit } from "../module/rules/crash-endings.mjs";
import { phaseStamp, hazardTiming, hazardState, zoneEffect } from "../module/rules/hazards.mjs";
import { participantMovementLeft, nextPhaseBlocker } from "../module/rules/encounter-readiness.mjs";
import { vehicleSpeedBlocker, vehicleMoveBlocker, vehicleManeuverBlocker } from "../module/rules/movement-readiness.mjs";
import { specialContinuationBlocker, crashResolutionBlocker } from "../module/rules/maneuver-readiness.mjs";
import { phaseObligations } from "../module/rules/phase-obligations.mjs";
import { terrainCrashModifier, offroadWearChecks, offroadBailoutSpeed, conditionDifficulty } from "../module/rules/conditions.mjs";
import { isJackknifed, jackknifeCheck, looseTrailerControl, trailerTireLoss } from "../module/rules/trailer-movement.mjs";
import {
  normalRunningSpeed,
  pedestrianSpeed,
  pedestrianAllowance,
  choosePace,
  tickPedestrian
} from "../module/rules/pedestrians.mjs";
import { fallProfile, fallPlan, advancePhaseByDistance } from "../module/rules/jumping.mjs";
import { fallStartRecord, readFalling, fallImpactDue, requireFallMovement } from "../module/rules/falls.mjs";
import { PICK_UP_PHASES, pickUpPhases } from "../module/rules/fallen-cycle.mjs";
import { boardingDuration, vehicleJumpImpact } from "../module/rules/boarding.mjs";
import { BANKED_MANEUVERS } from "../module/rules/banking.mjs";
import { planMechanicStage } from "../module/rules/mechanic-stage.mjs";
import { planOutOfContactFastForward } from "../module/rules/sunday-drivers-gm.mjs";
import { nextBystanderSpeed } from "../module/rules/atlas-scenarios.mjs";
import { movingPerson } from "../module/rules/foot-collision.mjs";
import { roofHatchExitPhases, exitRoofHatch, stairSchedule } from "../module/rules/pedestrian-stairs.mjs";
import { ditchClimbPhases, ditchStepRefusal } from "../module/rules/pedestrian-water.mjs";
import { obstacleHandlingPhases } from "../module/rules/obstacle-carrying.mjs";

const deluxeState = (turn = 1, phase = 1, extra = {}) => ({
  id: "enc-d",
  active: true,
  turn,
  phase,
  rules: { ruleset: DELUXE_RULESET },
  ...extra
});

const classicState = (turn = 1, phase = 1, extra = {}) => ({
  id: "enc-c",
  active: true,
  turn,
  phase,
  ...extra
});

test("movementSchedule, nextPhase, and phaseAllowancePlan dispatch Deluxe vs Classic", () => {
  // Classic defaults preserved
  assert.deepEqual(movementSchedule(50), [1, 1, 1, 1, 1]);
  assert.deepEqual(nextPhase({ turn: 1, phase: 5 }), { turn: 2, phase: 1 });

  // Deluxe 10-phase schedules (including 25 vs 125 mph distinction)
  assert.deepEqual(movementSchedule(25, { ruleset: DELUXE_RULESET }), [0, 0, 1, 0, 0, 0, 1, 0, 0.5, 0]);
  assert.deepEqual(movementSchedule(125, { ruleset: DELUXE_RULESET }), [1, 1, 2, 1, 1, 2, 1, 1, 1.5, 1]);
  assert.deepEqual(nextPhase(deluxeState(1, 5)), { turn: 1, phase: 6 });
  assert.deepEqual(nextPhase(deluxeState(1, 10)), { turn: 2, phase: 1 });

  // phaseAllowancePlan half-move election and persistence
  const s3 = deluxeState(1, 3);
  const full = phaseAllowancePlan(25, s3, {});
  assert.equal(full.allowance, 1);
  assert.equal(full.canElectHalfMove, true);
  assert.equal(full.halfMovePhase, null);

  const elected = phaseAllowancePlan(25, s3, {}, { halfMove: true });
  assert.equal(elected.allowance, 0.5);
  assert.equal(elected.halfMoveThisPhase, true);
  assert.equal(elected.halfMovePhase, "enc-d:1:3");
  assert.equal(elected.phaseAllowance, 0.5);
  assert.equal(elected.skidCap, 0.5);

  // After electing half-move in Phase 3, Phase 9 gets full 1"
  const s9 = deluxeState(1, 9);
  const after = phaseAllowancePlan(25, s9, { halfMovePhase: elected.halfMovePhase });
  assert.equal(after.allowance, 1);
  assert.equal(after.forcedFractional, false);

  // Without earlier half-move, Phase 9 is forced fractional 0.5"
  const forced = phaseAllowancePlan(25, s9, {});
  assert.equal(forced.allowance, 0.5);
  assert.equal(forced.forcedFractional, true);
  assert.equal(forced.skidCap, 0.5);

  // Classic phaseAllowancePlan fallback
  const classicPlan = phaseAllowancePlan(50, classicState(1, 3), {});
  assert.equal(classicPlan.allowance, 1);
  assert.equal(classicPlan.halfMovePhase, null);
});

test("speedChangeBlocker, changeSpeed, braking, maneuverDifficulty, and specialManeuver dispatch", () => {
  // Deluxe Phase-1-only speed change gate
  assert.equal(speedChangeBlocker({ phase: 1, movementStarted: false, ruleset: DELUXE_RULESET }), null);
  assert.match(speedChangeBlocker({ phase: 2, movementStarted: false, ruleset: DELUXE_RULESET }), /Phase 1/);
  assert.match(speedChangeBlocker({ phase: 1, movementStarted: true, ruleset: DELUXE_RULESET }), /before movement/);

  // Deluxe braking thresholds & crash tables
  assert.equal(braking(15, 0, { ruleset: DELUXE_RULESET }).difficulty, 0);
  assert.equal(braking(20, 0, { ruleset: DELUXE_RULESET }).difficulty, 3);
  assert.equal(braking(25, 0, { ruleset: DELUXE_RULESET }).difficulty, 5);
  assert.equal(braking(30, 0, { ruleset: DELUXE_RULESET }).tireDamage, "1d6");
  const overbrakeCar = braking(35, 0, { ruleset: DELUXE_RULESET });
  assert.equal(overbrakeCar.directCrash, true);
  assert.equal(overbrakeCar.crashTable, 1);
  assert.equal(braking(35, 0, { ruleset: DELUXE_RULESET, body: "bus30" }).crashTable, 2);
  assert.equal(braking(35, 0, { ruleset: DELUXE_RULESET, towing: true }).crashTable, 3);

  // Deluxe changeSpeed: reverse flat 20 mph, cycle 0 reverse, setsManeuvered false
  const rev = changeSpeed({ speed: 0, target: -20, acceleration: 20, topSpeed: 100, stoppedTurn: true, ruleset: DELUXE_RULESET });
  assert.equal(rev.speed, -20);
  assert.equal(rev.setsManeuvered, false);
  assert.throws(() => changeSpeed({ speed: 0, target: -5, acceleration: 10, topSpeed: 90, body: "cycleHeavy", stoppedTurn: true, ruleset: DELUXE_RULESET }), /Cycles cannot reverse/);
  assert.throws(() => changeSpeed({ speed: 30, target: 40, acceleration: 10, topSpeed: 100, phase: 2, ruleset: DELUXE_RULESET }), /Phase 1/);

  // Classic braking default preserved
  assert.equal(braking(15).difficulty, 1);
  assert.equal(braking(35).tireDamage, "2");

  // Deluxe discrete maneuvers vs rejected Classic maneuvers
  assert.equal(maneuverDifficulty({ kind: "swerve", angle: 15, ruleset: DELUXE_RULESET }), 1);
  assert.equal(maneuverDifficulty({ kind: "hardSwerve", angle: 30, ruleset: DELUXE_RULESET }), 3);
  assert.equal(maneuverDifficulty({ kind: "bend", angle: 45, ruleset: DELUXE_RULESET }), 3);
  assert.equal(maneuverDifficulty({ kind: "tightBend", angle: 90, ruleset: DELUXE_RULESET }), 6);
  assert.throws(() => maneuverDifficulty({ kind: "controlledSkid", angle: 15, ruleset: DELUXE_RULESET }), /not available/);
  assert.throws(() => maneuverDifficulty({ kind: "bend", angle: 30, ruleset: DELUXE_RULESET }), /exact ±45°/);
  assert.equal(maneuverDifficulty({ kind: "bend", angle: 30 }), 2);

  // specialManeuver: Deluxe allows bootlegger, rejects tStop
  const boot = specialManeuver({ kind: "bootlegger", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90, ruleset: DELUXE_RULESET });
  assert.equal(boot.difficulty, 7);
  assert.equal(boot.phases, 2);
  assert.throws(() => specialManeuver({ kind: "tStop", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90, ruleset: DELUXE_RULESET }), /not available/);
  assert.equal(specialManeuver({ kind: "tStop", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90 }).kind, "tStop");
});

test("planVehicleMove validates 10 phases, routes phaseAllowancePlan, aero, and flaming oil", () => {
  const baseInput = {
    speed: 60,
    body: "midsize",
    phase: 10,
    stamp: 9,
    local: { phase: "enc-d:1:10", spent: 0, maneuvered: false, turnStartSpeed: 60 },
    geometry: { pose: { x: 0, y: 0, rotation: 0 }, length: 1, width: 0.5, scale: 100 },
    conditions: { surface: "paved", weather: "dry", bank: "flat" },
    items: [
      { system: { kind: "spoiler", location: "rear", durability: { value: 1 } } },
      { system: { kind: "airdam", location: "front", durability: { value: 1 } } }
    ],
    ruleset: DELUXE_RULESET
  };

  // Classic rejects phase 10
  assert.throws(() => planVehicleMove({ ...baseInput, ruleset: CLASSIC_RULESET }, { kind: "straight", distance: 1 }), /Phase/);

  // Deluxe accepts phase 10, applies -2 aero (spoiler + airdam at 60 mph) to tightBend (D6 -> D4)
  const plan = planVehicleMove(baseInput, { kind: "tightBend", angle: 90, distance: 1 });
  assert.equal(plan.difficulty, 4);
  assert.equal(plan.phaseAllowance, 1);

  // Deluxe flaming oil adds +D3 road difficulty
  const oilZone = { kind: "burningOil", pose: { x: 0, y: -0.5, rotation: 0 }, length: 1, width: 1 };
  const oilPlan = planVehicleMove({ ...baseInput, items: [], zones: [oilZone] }, { kind: "swerve", angle: 15, distance: 1 });
  assert.equal(oilPlan.difficulty, 4); // D1 swerve + D3 Deluxe flaming oil

  // Deluxe half-move election persisted on plan
  const oddPlan = planVehicleMove({
    ...baseInput,
    speed: 25,
    phase: 3,
    stamp: 2,
    local: { phase: "enc-d:1:3", spent: 0, maneuvered: false, turnStartSpeed: 25 },
    items: []
  }, { kind: "straight", distance: 0.5, halfMove: true });
  assert.equal(oddPlan.halfMovePhase, "enc-d:1:3");
  assert.equal(oddPlan.phaseAllowance, 0.5);

  // Deluxe pivot checks speed in maneuverDifficulty (only permitted at 5 mph)
  assert.throws(() => planVehicleMove({
    ...baseInput,
    speed: 10,
    phase: 5,
    stamp: 4,
    local: { phase: "enc-d:1:5", spent: 0, maneuvered: false, turnStartSpeed: 10 },
    items: []
  }, { kind: "pivot", distance: 0.25 }), /only permitted at 5 mph/);

  // Banked turn with omitted angle on Deluxe tightBend uses resolved +90 deg
  const bankedRight = planVehicleMove({
    ...baseInput,
    items: [],
    conditions: { surface: "paved", weather: "dry", bank: "right" }
  }, { kind: "tightBend", distance: 1 });
  assert.equal(bankedRight.difficulty, 5); // D6 - 1 inside right bank

  // Deluxe eveningOut retains its maneuver kind for surface/weather modifiers without bank modifiers
  const eveningOutGravelRain = planVehicleMove({
    ...baseInput,
    items: [],
    conditions: { surface: "gravel", weather: "lightRain", bank: "right" }
  }, { kind: "eveningOut", distance: 1 });
  assert.equal(eveningOutGravelRain.difficulty, 2); // D0 + 1 gravel + 1 lightRain, no bank

  // Omitted angle defaults on Deluxe bend (45 deg) and swerve (15 deg) rotate preview geometry
  const defaultBend = planVehicleMove({ ...baseInput, items: [] }, { kind: "bend", distance: 1 });
  assert.equal(defaultBend.preview.rotation, 45);
  const defaultSwerve = planVehicleMove({ ...baseInput, items: [] }, { kind: "swerve", distance: 1 });
  assert.equal(defaultSwerve.preview.rotation, 15);

  // Deluxe burning oil (D3) + racing slicks in dry conditions caps slippery-surface contribution at D4 (D1 swerve -> D5, not D6)
  const slickBurnPlan = planVehicleMove({
    ...baseInput,
    items: [],
    slick: true,
    zones: [oilZone]
  }, { kind: "swerve", angle: 15, distance: 1 });
  assert.equal(slickBurnPlan.difficulty, 5);

  // Deluxe 1-inch fall created at turn 1 phase 6 plans straight movement in phase 7 without phase-5 validation failure
  const deluxeFall = fallStartRecord({ heightInches: 1, speed: 70, at: deluxeState(1, 6), id: "fall-d6", ruleset: DELUXE_RULESET });
  const fallingMove = planVehicleMove({
    ...baseInput,
    speed: 70,
    phase: 7,
    stamp: 6,
    local: { phase: "enc-d:1:7", spent: 0, maneuvered: false, turnStartSpeed: 70, falling: deluxeFall },
    items: []
  }, { kind: "straight", distance: 1 });
  assert.ok(fallingMove.travel?.air);
  assert.ok(fallingMove.travel.fall.feetAt(0.5) > 0);

  // Deluxe bootlegger through planVehicleMove
  const bootleggerPlan = planVehicleMove({
    ...baseInput,
    speed: 30,
    phase: 3,
    stamp: 2,
    local: { phase: "enc-d:1:3", spent: 0, maneuvered: false, turnStartSpeed: 30 },
    items: []
  }, { kind: "bootlegger", angle: 90, distance: 1 });
  assert.equal(bootleggerPlan.special.kind, "bootlegger");
  assert.equal(bootleggerPlan.difficulty, 7);
});

test("readiness and obligation helpers route phaseAllowancePlan and Deluxe speed gates", () => {
  const s3 = deluxeState(1, 3);
  const s9 = deluxeState(1, 9);
  const car = {
    uuid: "Actor.car1",
    name: "Sedan A",
    type: "vehicle",
    system: {
      speed: 25,
      acceleration: 10,
      topSpeed: 100,
      design: { body: "midsize" },
      tires: [],
      turnState: { phase: "enc-d:1:3", spent: 0, halfMovePhase: "enc-d:1:3" }
    }
  };
  assert.equal(participantMovementLeft(car, s3), 0.5);
  assert.equal(participantMovementLeft(car, s9), 1);

  // Speed blocker enforces Phase 1 in Deluxe
  const driver = { uuid: "Actor.drv1", type: "driver", system: { onFoot: false, health: { value: 3 }, personalEffects: {}, pedestrian: {} } };
  const speedCar = { ...car.system, crew: [{ actorId: driver.uuid, role: "driver" }] };
  assert.equal(vehicleSpeedBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: deluxeState(1, 1) }), null);
  assert.match(vehicleSpeedBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: deluxeState(1, 2) }).reason, /Phase 1/);

  // Move and maneuver blockers reflect half-move allowance
  assert.equal(vehicleMoveBlocker({ vehicle: car.system, state: s3 }), null);
  assert.ok(vehicleManeuverBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: s3 }));
  assert.equal(vehicleManeuverBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: s9 }), null);

  // Special continuation and crash resolution blockers use phaseAllowancePlan
  const specialCar = { ...car.system, turnState: { phase: "enc-d:1:2", spent: 0, special: { kind: "bootlegger", notBefore: 1 } } };
  assert.ok(specialContinuationBlocker({ vehicle: specialCar, state: deluxeState(1, 2) })); // 25 mph has 0" in phase 2
  assert.equal(specialContinuationBlocker({ vehicle: specialCar, state: deluxeState(1, 3) }), null);

  const crashCar = { ...car.system, turnState: { phase: "enc-d:1:2", spent: 0, crash: { kind: "skid", notBefore: 1 } } };
  assert.ok(crashResolutionBlocker({ vehicle: crashCar, state: deluxeState(1, 2) }));
  assert.equal(crashResolutionBlocker({ vehicle: crashCar, state: deluxeState(1, 3) }), null);

  // phaseObligations & nextPhaseBlocker
  const ob = phaseObligations({ state: s3, participants: [car] });
  assert.equal(ob.movers[0].remaining, 0.5);
  assert.ok(nextPhaseBlocker({ user: { isGM: true }, state: s3, participants: [car] }));
});

test("handling.mjs and crash-endings.mjs dispatch Deluxe control, 1d6 crash, stunned reflex, and flips", () => {
  assert.deepEqual(controlHandlingColumns({ ruleset: DELUXE_RULESET }), [3, 2, 1, 0, -1, -2, -3, -4, -5, -6]);
  assert.equal(crashModifier(20, { ruleset: DELUXE_RULESET }), -2);
  assert.equal(crashModifier(20), -2);
  assert.equal(crashModifier(50, { ruleset: DELUXE_RULESET }), 1);
  assert.equal(controlTarget(60, -2, { ruleset: DELUXE_RULESET }), 2);
  assert.equal(controlRequirement({ speed: 60, handling: 0, difficulty: 2, ruleset: DELUXE_RULESET }).target, 2);
  assert.equal(controlCheck({ speed: 60, handling: 0, difficulty: 2, roll: 2, ruleset: DELUXE_RULESET }).success, true);

  // Starting HC clamp -3..+5 and stunned reflex = 0
  assert.equal(startingHandlingClass(4, 2, { ruleset: DELUXE_RULESET }), 5);
  assert.equal(startingHandlingClass(-4, 0, { ruleset: DELUXE_RULESET }), -3);
  assert.equal(startingHandlingClass(3, 2, { ruleset: DELUXE_RULESET, stunned: true }), 3);
  assert.equal(reflexBonus(6, 0, { ruleset: DELUXE_RULESET, stunned: true }), 0);
  assert.equal(reflexResult(6, 0, { ruleset: DELUXE_RULESET, stunned: true }).handlingBonus, 0);
  assert.equal(reflexBonus(6, 0, { ruleset: DELUXE_RULESET, stunned: false }), 2);
  assert.equal(recoverHandling({ handling: 2, handlingClass: 3, skill: 2, reflex: 2, stunned: true, ruleset: DELUXE_RULESET }), 3);
  assert.equal(recoverHandling({ handling: 4, handlingClass: 4, skill: 2, reflex: 2, ruleset: DELUXE_RULESET }), 5);

  // 1d6 Deluxe crash rolls (no difficulty - 3 - skill), *** blocks auto-fire
  const skid4 = crashResult({ table: 1, dice: 4, speed: 40, difficulty: 6, skill: 3, ruleset: DELUXE_RULESET });
  assert.equal(skid4.total, 4);
  assert.equal(skid4.kind, "skid");
  assert.equal(skid4.deceleration, 0);
  assert.equal(skid4.firePenalty, null);
  assert.equal(skid4.blocksAutoFire, true);

  const vault = crashResult({ table: 1, dice: 6, speed: 120, maneuver: "tightBend", ruleset: DELUXE_RULESET });
  assert.equal(vault.kind, "vault");
  assert.equal(vault.endOverEnd, true);

  // Table 4 helicopter crash table via crashResult
  const heli = crashResult({ table: 4, dice: 6, speed: 120, ruleset: DELUXE_RULESET });
  assert.equal(heli.table, 4);
  assert.equal(heli.kind, "rotorsFail");

  // Classic 2d6 crash preserved
  assert.equal(crashResult({ table: 1, dice: 7, speed: 40, difficulty: 3, skill: 0 }).total, 7);

  // crash-endings.mjs
  assert.equal(flipsEndOverEnd({ kind: "tightBend" }, { ruleset: DELUXE_RULESET }), true);
  assert.equal(flipsEndOverEnd({ kind: "hardSwerve" }, { ruleset: DELUXE_RULESET }), true);
  assert.equal(flipsEndOverEnd({ kind: "bend", angle: 90 }, { ruleset: DELUXE_RULESET }), false);
  assert.equal(flipsEndOverEnd({ kind: "bend", angle: 60 }), true);
  assert.equal(spinRecovery({ speed: 60, roll: 6, ruleset: DELUXE_RULESET }).success, true);
  assert.equal(reverseLimit("car", 120, { ruleset: DELUXE_RULESET }), 20);
  assert.equal(reverseLimit("cycle", 100, { ruleset: DELUXE_RULESET }), 0);
  assert.equal(reverseLimit("car", 120), 24);
});

test("hazards.mjs dispatches phaseStamp, Deluxe flaming oil, smoke, paint, and solid tire spikes", () => {
  // phaseStamp auto-reads state.rules.ruleset and falls back to 5
  assert.equal(phaseStamp({ turn: 2, phase: 1 }), 5);
  assert.equal(phaseStamp(deluxeState(2, 1)), 10);
  assert.equal(phaseStamp({ turn: 2, phase: 1 }, 10), 10);

  // Deluxe flaming oil: ignites stamp + 2, disappears (dropTurn + 5) * 10, no lingering smoke
  const oil = hazardTiming("burningOil", deluxeState(2, 3));
  assert.equal(oil.ignites, 14);
  assert.equal(oil.expiresPhase, 70);
  assert.equal(hazardState(oil, deluxeState(2, 4)).kind, "oil");
  assert.equal(hazardState(oil, deluxeState(2, 5)).kind, "burningOil");
  assert.equal(hazardState(oil, deluxeState(7, 10)).kind, "burningOil");
  assert.equal(hazardState(oil, deluxeState(8, 1)), null);

  // Deluxe smoke 600 ph, paint (turn + 1) * 10
  assert.equal(hazardTiming("smoke", deluxeState(1, 1)).expiresPhase, 600);
  assert.equal(hazardTiming("paint", deluxeState(2, 4)).expiresPhase, 30);

  // Deluxe flaming oil effect: road 3, hazard 0; ALL solid tires 0 spike damage
  const burnEffect = zoneEffect("burningOil", { roll: 1, ruleset: DELUXE_RULESET });
  assert.equal(burnEffect.road, 3);
  assert.equal(burnEffect.hazard, 0);
  const solidSpikes = zoneEffect("spikes", { roll: 1, solid: true, ruleset: DELUXE_RULESET });
  assert.equal(solidSpikes.tireDamage, "0");
  assert.equal(solidSpikes.tireHalf, false);

  // Classic defaults preserved
  assert.equal(zoneEffect("burningOil", { roll: 1 }).road, 2);
  assert.equal(zoneEffect("burningOil", { roll: 1 }).hazard, 1);
  assert.equal(zoneEffect("spikes", { roll: 1, solid: true }).tireHalf, true);
});

test("conditions.mjs, boarding.mjs, and trailer-movement.mjs dispatch Deluxe off-road and trailer rules", () => {
  assert.equal(terrainCrashModifier({ surface: "offroad" }, { ruleset: DELUXE_RULESET }), 0);
  assert.equal(terrainCrashModifier({ surface: "offroad" }), -3);

  const carDesign = { body: "midsize", wheels: 4, tire: "standard" };
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 10, { ruleset: DELUXE_RULESET }), 0);
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 50, { ruleset: DELUXE_RULESET }), 1);
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 55, { ruleset: DELUXE_RULESET }), 2);
  assert.equal(offroadBailoutSpeed(50, { ruleset: DELUXE_RULESET }), 20);
  assert.equal(offroadBailoutSpeed(20, { ruleset: DELUXE_RULESET }), 0);

  // Deluxe banked turns recognize discrete maneuvers
  assert.ok(BANKED_MANEUVERS.includes("tightBend"));
  assert.ok(BANKED_MANEUVERS.includes("hardSwerve"));
  assert.equal(conditionDifficulty({ surface: "paved", weather: "dry", bank: "left" }, { kind: "tightBend", angle: -90 }), -1);

  // boarding.mjs
  assert.equal(boardingDuration("enter", { seat: true, harness: true }), 25);
  assert.equal(boardingDuration("enter", { seat: true, harness: true, ruleset: DELUXE_RULESET }), 50);
  assert.equal(boardingDuration("start", { ruleset: DELUXE_RULESET }), 30);
  assert.equal(vehicleJumpImpact(50, { surface: "offroad", ruleset: DELUXE_RULESET }).collisionSpeed, 20);
  assert.throws(() => vehicleJumpImpact(50, { surface: "offroad" }), /sideswipe/);

  // trailer-movement.mjs
  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 1, lostFirstOfPair: true, ruleset: DELUXE_RULESET }), { hazard: 1, crashTable: null, handlingClass: null });
  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 1, lostSecondOfPair: true, ruleset: DELUXE_RULESET }), { hazard: 2, crashTable: null, handlingClass: null });
  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 0, ruleset: DELUXE_RULESET }), { hazard: 0, crashTable: 3, handlingClass: -3 });
  assert.equal(isJackknifed(0, 90, { ruleset: DELUXE_RULESET }), false);
  assert.equal(isJackknifed(0, 95, { ruleset: DELUXE_RULESET }), true);
  assert.equal(jackknifeCheck({ angle: 95, roll: 3, ruleset: DELUXE_RULESET }).breaks, true);
  assert.equal(jackknifeCheck({ jackknifed: true, roll: 3, ruleset: DELUXE_RULESET }).breaks, true);
  assert.equal(jackknifeCheck({ jackknifed: true, roll: 4, ruleset: DELUXE_RULESET }).breaks, false);
  assert.equal(looseTrailerControl({ speed: 60, roll: 2, ruleset: DELUXE_RULESET }).success, true);
});

test("pedestrians.mjs dispatches 10-phase schedule, crawl, rooftop, sprint 100 ph, and stunned -5 mph", () => {
  const ped = {
    health: { value: 3 },
    onFoot: true,
    skills: { running: 0 },
    personalEffects: {},
    pedestrian: { pace: "run", speed: 12.5 }
  };
  assert.equal(normalRunningSpeed(ped, { ruleset: DELUXE_RULESET }), 12.5);
  // 12.5 mph * 4 = 50 mph -> phases [1, 3, 5, 7, 9]
  assert.equal(pedestrianAllowance(ped, deluxeState(1, 1)), 0.25);
  assert.equal(pedestrianAllowance(ped, deluxeState(1, 2)), 0);
  assert.equal(pedestrianAllowance(ped, deluxeState(1, 9)), 0.25);

  // Stunned subtracts 5 mph in Deluxe
  const stunnedPed = { ...ped, personalEffects: { stunned: 10 }, pedestrian: { pace: "run", speed: 12.5 } };
  assert.equal(normalRunningSpeed(stunnedPed, { ruleset: DELUXE_RULESET }), 7.5);
  assert.equal(pedestrianSpeed(stunnedPed, deluxeState(1, 1)), 7.5);
  assert.equal(normalRunningSpeed(stunnedPed), 12.5);

  // Crawl [4, 7] on land, [4] in water
  const crawler = { ...ped, pedestrian: { pace: "crawl", prone: true } };
  assert.equal(pedestrianAllowance(crawler, deluxeState(1, 4)), 0.25);
  assert.equal(pedestrianAllowance(crawler, deluxeState(1, 7)), 0.25);
  assert.equal(pedestrianAllowance(crawler, deluxeState(1, 7), { halved: true }), 0);

  // Rooftop [10], [5, 10], [3, 6, 9]
  const roofPed = { ...ped, pedestrian: { pace: "run", speed: 5 } };
  assert.equal(pedestrianAllowance(roofPed, deluxeState(1, 5), { rooftop: true }), 0.25);
  assert.equal(pedestrianAllowance(roofPed, deluxeState(1, 10), { rooftop: true }), 0.25);
  assert.equal(pedestrianAllowance(roofPed, deluxeState(1, 4), { rooftop: true }), 0);

  // Explicit { ruleset: DELUXE_RULESET } override on a state without state.rules works on phases 6-10
  assert.equal(pedestrianAllowance(ped, { id: "enc-x", active: true, turn: 1, phase: 9 }, { ruleset: DELUXE_RULESET }), 0.25);

  // Sprint 100 phases in Deluxe vs 50 in Classic
  const after50Deluxe = tickPedestrian({ pace: "sprint", sprintPhases: 0 }, 50, { ruleset: DELUXE_RULESET });
  assert.equal(after50Deluxe.pace, "sprint");
  const after100Deluxe = tickPedestrian({ pace: "sprint", sprintPhases: 0 }, 100, { ruleset: DELUXE_RULESET });
  assert.equal(after100Deluxe.pace, "run");
  assert.throws(() => choosePace({ ...ped, pedestrian: { pace: "run", sprintPhases: 100 } }, { pace: "sprint" }, deluxeState(1, 1)), /Rest before/);
  assert.equal(choosePace({ ...ped, pedestrian: { pace: "run", sprintPhases: 50 } }, { pace: "sprint" }, deluxeState(1, 1)).pace, "sprint");
});

test("jumping.mjs, falls.mjs, and phase-scaled modules scale cleanly to 10 phases", () => {
  // 2x scaled FALL_TABLE & PHASES-aware stampToTurnPhase
  assert.equal(fallProfile(1).phases, 5);
  assert.equal(fallProfile(1, { ruleset: DELUXE_RULESET }).phases, 10);
  assert.equal(fallProfile(1, { ruleset: DELUXE_RULESET }).turns, 1);

  const dPlan = fallPlan({ heightInches: 1, speed: 50, departure: deluxeState(1, 1) });
  assert.deepEqual(dPlan.landing, { turn: 2, phase: 1 });
  const rec = fallStartRecord({ heightInches: 1, speed: 50, at: deluxeState(1, 1), id: "f1" });
  assert.deepEqual(readFalling(rec, { ruleset: DELUXE_RULESET }).landing, { turn: 2, phase: 1 });
  assert.equal(fallImpactDue(rec, deluxeState(2, 1)), true);
  assert.throws(() => requireFallMovement(rec, { kind: "straight", stamp: 10, ruleset: DELUXE_RULESET }), /fall is over/);

  const adv = advancePhaseByDistance({ speed: 50, departure: deluxeState(1, 1), distanceInches: 5 });
  assert.deepEqual(adv.end, { turn: 1, phase: 10 });

  // fallen-cycle.mjs
  assert.equal(PICK_UP_PHASES, 150);
  assert.equal(pickUpPhases(CLASSIC_RULESET), 150);
  assert.equal(pickUpPhases(DELUXE_RULESET), 300);

  // mechanic-stage.mjs
  const mechInput = {
    version: 1,
    actorUuid: "Actor.0123456789abcdef",
    level: 0,
    fundsDollars: "1000",
    general: 0,
    specific: 0,
    availableMonths: 24,
    prestige: 0,
    clock: { turn: 1, phase: 8 },
    period: {
      id: "p1",
      actorUuid: "Actor.0123456789abcdef",
      fromLevel: 0,
      years: 2,
      site: "garage",
      work: "full-time",
      status: "completed",
      income: "outstanding",
      levelAward: "outstanding",
      expenses: "net-unsettled"
    }
  };
  assert.throws(() => planMechanicStage(mechInput), /Unsupported phase/);
  assert.equal(planMechanicStage(mechInput, { ruleset: DELUXE_RULESET }).after.clock.phase, 8);

  // sunday-drivers-gm.mjs
  const ff = planOutOfContactFastForward({
    turn: 1,
    phase: 1,
    maxTurns: 1,
    units: [{ id: "v1", type: "vehicle", speed: 50, pose: { x: 0, y: 0, rotation: 0 } }],
    ruleset: DELUXE_RULESET
  });
  assert.equal(ff.phasesAdvanced, 10);
  assert.equal(ff.turnsAdvanced, 1);
  assert.equal(ff.endTurn, 2);
  assert.equal(ff.endPhase, 1);

  // atlas-scenarios.mjs
  assert.equal(nextBystanderSpeed(-17.5, 2.5, { topSpeed: 60, ruleset: DELUXE_RULESET }), -20);
  assert.equal(nextBystanderSpeed(-20, 2.5, { ruleset: DELUXE_RULESET }), -20);
  assert.equal(nextBystanderSpeed(-12.5, 2.5, { topSpeed: 15, ruleset: DELUXE_RULESET }), -15);
  assert.equal(nextBystanderSpeed(-10, 2.5, { topSpeed: 60 }), -12);

  // foot-collision.mjs (10-phase window in Deluxe vs 5 in Classic, including explicit override on phase 7)
  const runner = {
    health: { value: 3 },
    onFoot: true,
    skills: { running: 0 },
    personalEffects: {},
    pedestrian: { pace: "run", speed: 12.5, lastStep: { encounter: "enc-d", at: 0, turn: 1, dx: 1, dy: 0 } }
  };
  assert.ok(movingPerson(runner, deluxeState(1, 7)));
  assert.ok(movingPerson(runner, { id: "enc-d", active: true, turn: 1, phase: 7 }, { ruleset: DELUXE_RULESET }));
  assert.equal(movingPerson(runner, deluxeState(2, 1)), null);

  // pedestrian-stairs.mjs, pedestrian-water.mjs, obstacle-carrying.mjs
  assert.equal(roofHatchExitPhases(CLASSIC_RULESET), 5);
  assert.equal(roofHatchExitPhases(DELUXE_RULESET), 10);
  const stairPed = {
    health: { value: 3 },
    onFoot: true,
    skills: { running: 0 },
    personalEffects: {},
    pedestrian: { stairs: { active: true, status: "roofHatch", destinationKind: "roofHatch" } }
  };
  assert.equal(exitRoofHatch(stairPed, deluxeState(1, 2)).stairs.hatchExitUntil, 11);
  assert.equal(stairSchedule(stairPed, { squares: 2, destinationKind: "roofHatch", ruleset: DELUXE_RULESET }).hatchExitPhases, 10);

  assert.equal(ditchClimbPhases(CLASSIC_RULESET), 5);
  assert.equal(ditchClimbPhases(DELUXE_RULESET), 10);
  assert.match(ditchStepRefusal([{ id: "d1", name: "Ditch", widthFeet: 3 }], null, { encounter: "e", now: 0, pose: { x: 0, y: 0 } }, { ruleset: DELUXE_RULESET }), /ten phases/);

  assert.equal(obstacleHandlingPhases(CLASSIC_RULESET), 5);
  assert.equal(obstacleHandlingPhases(DELUXE_RULESET), 10);
});
