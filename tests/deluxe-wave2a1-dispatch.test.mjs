// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { CLASSIC_RULESET as C, DELUXE_RULESET as D } from "../module/rules/ruleset.mjs";
import { movementSchedule, nextPhase, phaseAllowancePlan, speedChangeBlocker, braking, changeSpeed, maneuverDifficulty } from "../module/rules/movement.mjs";
import { specialManeuver } from "../module/rules/special-movement.mjs";
import { planVehicleMove } from "../module/rules/move-plan.mjs";
import { controlHandlingColumns, controlTarget, crashModifier, controlRequirement, controlCheck, reflexBonus, reflexResult, startingHandlingClass, recoverHandling, crashResult } from "../module/rules/handling.mjs";
import { flipsEndOverEnd, spinRecovery, reverseLimit } from "../module/rules/crash-endings.mjs";
import { phaseStamp, hazardTiming, hazardState, zoneEffect } from "../module/rules/hazards.mjs";
import { participantMovementLeft, nextPhaseBlocker } from "../module/rules/encounter-readiness.mjs";
import { vehicleSpeedBlocker, vehicleMoveBlocker, vehicleManeuverBlocker } from "../module/rules/movement-readiness.mjs";
import { specialContinuationBlocker, crashResolutionBlocker } from "../module/rules/maneuver-readiness.mjs";
import { phaseObligations } from "../module/rules/phase-obligations.mjs";
import { terrainCrashModifier, offroadWearChecks, offroadBailoutSpeed, conditionDifficulty } from "../module/rules/conditions.mjs";
import { isJackknifed, jackknifeCheck, looseTrailerControl, trailerTireLoss } from "../module/rules/trailer-movement.mjs";
import { normalRunningSpeed, pedestrianSpeed, pedestrianAllowance, choosePace, tickPedestrian } from "../module/rules/pedestrians.mjs";
import { fallProfile, fallPlan, advancePhaseByDistance } from "../module/rules/jumping.mjs";
import { fallStartRecord, readFalling, fallImpactDue, requireFallMovement } from "../module/rules/falls.mjs";
import { fallHeightFeet } from "../module/rules/fall-contact.mjs";
import { PICK_UP_PHASES, pickUpPhases } from "../module/rules/fallen-cycle.mjs";
import { boardingDuration, vehicleJumpImpact } from "../module/rules/boarding.mjs";
import { BANKED_MANEUVERS } from "../module/rules/banking.mjs";
import { planMechanicStage } from "../module/rules/mechanic-stage.mjs";
import { planOutOfContactFastForward } from "../module/rules/sunday-drivers-gm.mjs";
import { nextBystanderSpeed } from "../module/rules/atlas-scenarios.mjs";
import { movingPerson } from "../module/rules/foot-collision.mjs";
import { roofHatchExitPhases, exitRoofHatch, settleStairs, stairsBlockingFloor, stairSchedule } from "../module/rules/pedestrian-stairs.mjs";
import { ditchClimbPhases, ditchStepRefusal } from "../module/rules/pedestrian-water.mjs";
import { obstacleHandlingPhases } from "../module/rules/obstacle-carrying.mjs";

const dx = { ruleset: D };
const dState = (turn = 1, phase = 1, extra = {}) => ({ id: "enc-d", active: true, turn, phase, rules: dx, ...extra });
const cState = (turn = 1, phase = 1, extra = {}) => ({ id: "enc-c", active: true, turn, phase, ...extra });

test("movementSchedule, nextPhase, and phaseAllowancePlan dispatch Deluxe vs Classic", () => {
  assert.deepEqual(movementSchedule(50), [1, 1, 1, 1, 1]);
  assert.deepEqual(nextPhase({ turn: 1, phase: 5 }), { turn: 2, phase: 1 });
  assert.deepEqual(movementSchedule(25, dx), [0, 0, 1, 0, 0, 0, 1, 0, 0.5, 0]);
  assert.deepEqual(movementSchedule(125, dx), [1, 1, 2, 1, 1, 2, 1, 1, 1.5, 1]);
  assert.deepEqual(nextPhase(dState(1, 5)), { turn: 1, phase: 6 });
  assert.deepEqual(nextPhase(dState(1, 10)), { turn: 2, phase: 1 });

  const s3 = dState(1, 3), s9 = dState(1, 9);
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

  const after = phaseAllowancePlan(25, s9, { halfMovePhase: elected.halfMovePhase });
  assert.equal(after.allowance, 1);
  assert.equal(after.forcedFractional, false);

  const forced = phaseAllowancePlan(25, s9, {});
  assert.equal(forced.allowance, 0.5);
  assert.equal(forced.forcedFractional, true);
  assert.equal(forced.skidCap, 0.5);

  const classicPlan = phaseAllowancePlan(50, cState(1, 3), {});
  assert.equal(classicPlan.allowance, 1);
  assert.equal(classicPlan.halfMovePhase, null);
});

test("speedChangeBlocker, changeSpeed, braking, maneuverDifficulty, and specialManeuver dispatch", () => {
  assert.equal(speedChangeBlocker({ phase: 1, movementStarted: false, ruleset: D }), null);
  assert.match(speedChangeBlocker({ phase: 2, movementStarted: false, ruleset: D }), /Phase 1/);
  assert.match(speedChangeBlocker({ phase: 1, movementStarted: true, ruleset: D }), /before movement/);

  assert.equal(braking(15, 0, dx).difficulty, 0);
  assert.equal(braking(20, 0, dx).difficulty, 3);
  assert.equal(braking(25, 0, dx).difficulty, 5);
  assert.equal(braking(30, 0, dx).tireDamage, "1d6");
  const over = braking(35, 0, dx);
  assert.equal(over.directCrash, true);
  assert.equal(over.crashTable, 1);
  assert.equal(braking(35, 0, { ruleset: D, body: "bus30" }).crashTable, 2);
  assert.equal(braking(35, 0, { ruleset: D, towing: true }).crashTable, 3);

  const rev = changeSpeed({ speed: 0, target: -20, acceleration: 20, topSpeed: 100, stoppedTurn: true, ruleset: D });
  assert.equal(rev.speed, -20);
  assert.equal(rev.setsManeuvered, false);
  assert.throws(() => changeSpeed({ speed: 0, target: -5, acceleration: 10, topSpeed: 90, body: "cycleHeavy", stoppedTurn: true, ruleset: D }), /Cycles cannot reverse/);
  assert.throws(() => changeSpeed({ speed: 30, target: 40, acceleration: 10, topSpeed: 100, phase: 2, ruleset: D }), /Phase 1/);

  assert.equal(braking(15).difficulty, 1);
  assert.equal(braking(35).tireDamage, "2");

  assert.equal(maneuverDifficulty({ kind: "swerve", angle: 15, ruleset: D }), 1);
  assert.equal(maneuverDifficulty({ kind: "hardSwerve", angle: 30, ruleset: D }), 3);
  assert.equal(maneuverDifficulty({ kind: "bend", angle: 45, ruleset: D }), 3);
  assert.equal(maneuverDifficulty({ kind: "tightBend", angle: 90, ruleset: D }), 6);
  assert.throws(() => maneuverDifficulty({ kind: "controlledSkid", angle: 15, ruleset: D }), /not available/);
  assert.throws(() => maneuverDifficulty({ kind: "bend", angle: 30, ruleset: D }), /exact ±45°/);
  assert.equal(maneuverDifficulty({ kind: "bend", angle: 30 }), 2);

  const boot = specialManeuver({ kind: "bootlegger", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90, ruleset: D });
  assert.equal(boot.difficulty, 7);
  assert.equal(boot.phases, 2);
  assert.throws(() => specialManeuver({ kind: "tStop", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90, ruleset: D }), /not available/);
  assert.equal(specialManeuver({ kind: "tStop", speed: 30, turnStartSpeed: 30, body: "midsize", angle: 90 }).kind, "tStop");
});

test("planVehicleMove validates 10 phases, routes phaseAllowancePlan, aero, flaming oil, and falls", () => {
  const base = {
    speed: 60, body: "midsize", phase: 10, stamp: 9,
    local: { phase: "enc-d:1:10", spent: 0, maneuvered: false, turnStartSpeed: 60 },
    geometry: { pose: { x: 0, y: 0, rotation: 0 }, length: 1, width: 0.5, scale: 100 },
    conditions: { surface: "paved", weather: "dry", bank: "flat" },
    items: [
      { system: { kind: "spoiler", location: "rear", durability: { value: 1 } } },
      { system: { kind: "airdam", location: "front", durability: { value: 1 } } }
    ],
    ruleset: D
  };

  assert.throws(() => planVehicleMove({ ...base, ruleset: C }, { kind: "straight", distance: 1 }), /Phase/);
  const plan = planVehicleMove(base, { kind: "tightBend", angle: 90, distance: 1 });
  assert.equal(plan.difficulty, 4);
  assert.equal(plan.phaseAllowance, 1);

  const oilZone = { kind: "burningOil", pose: { x: 0, y: -0.5, rotation: 0 }, length: 1, width: 1 };
  assert.equal(planVehicleMove({ ...base, items: [], zones: [oilZone] }, { kind: "swerve", angle: 15, distance: 1 }).difficulty, 4);

  const oddPlan = planVehicleMove({ ...base, speed: 25, phase: 3, stamp: 2, local: { phase: "enc-d:1:3", spent: 0, maneuvered: false, turnStartSpeed: 25 }, items: [] }, { kind: "straight", distance: 0.5, halfMove: true });
  assert.equal(oddPlan.halfMovePhase, "enc-d:1:3");
  assert.equal(oddPlan.phaseAllowance, 0.5);

  assert.throws(() => planVehicleMove({ ...base, speed: 10, phase: 5, stamp: 4, local: { phase: "enc-d:1:5", spent: 0, maneuvered: false, turnStartSpeed: 10 }, items: [] }, { kind: "pivot", distance: 0.25 }), /only permitted at 5 mph/);
  assert.equal(planVehicleMove({ ...base, items: [], conditions: { surface: "paved", weather: "dry", bank: "right" } }, { kind: "tightBend", distance: 1 }).difficulty, 5);
  assert.equal(planVehicleMove({ ...base, items: [], conditions: { surface: "gravel", weather: "lightRain", bank: "right" } }, { kind: "eveningOut", distance: 1 }).difficulty, 2);

  assert.equal(planVehicleMove({ ...base, items: [] }, { kind: "bend", distance: 1 }).preview.rotation, 45);
  assert.equal(planVehicleMove({ ...base, items: [] }, { kind: "swerve", distance: 1 }).preview.rotation, 15);
  assert.equal(planVehicleMove({ ...base, items: [], slick: true, zones: [oilZone] }, { kind: "swerve", angle: 15, distance: 1 }).difficulty, 5);

  const deluxeFall = fallStartRecord({ heightInches: 1, speed: 70, at: dState(1, 6), id: "fall-d6", ruleset: D });
  const fallingMove = planVehicleMove({ ...base, speed: 70, phase: 7, stamp: 6, local: { phase: "enc-d:1:7", spent: 0, maneuvered: false, turnStartSpeed: 70, falling: deluxeFall }, items: [] }, { kind: "straight", distance: 1 });
  assert.ok(fallingMove.travel?.air);
  assert.ok(fallingMove.travel.fall.feetAt(0.5) > 0);

  const bootPlan = planVehicleMove({ ...base, speed: 30, phase: 3, stamp: 2, local: { phase: "enc-d:1:3", spent: 0, maneuvered: false, turnStartSpeed: 30 }, items: [] }, { kind: "bootlegger", angle: 90, distance: 1 });
  assert.equal(bootPlan.special.kind, "bootlegger");
  assert.equal(bootPlan.difficulty, 7);
});

test("readiness and obligation helpers route phaseAllowancePlan and Deluxe speed gates", () => {
  const s3 = dState(1, 3), s9 = dState(1, 9);
  const car = {
    uuid: "Actor.car1", name: "Sedan A", type: "vehicle",
    system: { speed: 25, acceleration: 10, topSpeed: 100, design: { body: "midsize" }, tires: [], turnState: { phase: "enc-d:1:3", spent: 0, halfMovePhase: "enc-d:1:3" } }
  };
  assert.equal(participantMovementLeft(car, s3), 0.5);
  assert.equal(participantMovementLeft(car, s9), 1);

  const driver = { uuid: "Actor.drv1", type: "driver", system: { onFoot: false, health: { value: 3 }, personalEffects: {}, pedestrian: {} } };
  const speedCar = { ...car.system, crew: [{ actorId: driver.uuid, role: "driver" }] };
  assert.equal(vehicleSpeedBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: dState(1, 1) }), null);
  assert.match(vehicleSpeedBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: dState(1, 2) }).reason, /Phase 1/);

  assert.equal(vehicleMoveBlocker({ vehicle: car.system, state: s3 }), null);
  assert.ok(vehicleManeuverBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: s3 }));
  assert.equal(vehicleManeuverBlocker({ vehicle: speedCar, driver, vehicleUuid: car.uuid, state: s9 }), null);

  const specialCar = { ...car.system, turnState: { phase: "enc-d:1:2", spent: 0, special: { kind: "bootlegger", notBefore: 1 } } };
  assert.ok(specialContinuationBlocker({ vehicle: specialCar, state: dState(1, 2) }));
  assert.equal(specialContinuationBlocker({ vehicle: specialCar, state: dState(1, 3) }), null);

  const crashCar = { ...car.system, turnState: { phase: "enc-d:1:2", spent: 0, crash: { kind: "skid", notBefore: 1 } } };
  assert.ok(crashResolutionBlocker({ vehicle: crashCar, state: dState(1, 2) }));
  assert.equal(crashResolutionBlocker({ vehicle: crashCar, state: dState(1, 3) }), null);

  assert.equal(phaseObligations({ state: s3, participants: [car] }).movers[0].remaining, 0.5);
  assert.ok(nextPhaseBlocker({ user: { isGM: true }, state: s3, participants: [car] }));
});

test("handling.mjs and crash-endings.mjs dispatch Deluxe control, 1d6 crash, stunned reflex, and flips", () => {
  assert.deepEqual(controlHandlingColumns(dx), [3, 2, 1, 0, -1, -2, -3, -4, -5, -6]);
  assert.equal(crashModifier(20, dx), -2);
  assert.equal(crashModifier(20), -2);
  assert.equal(crashModifier(50, dx), 1);
  assert.equal(controlTarget(60, -2, dx), 2);
  assert.equal(controlRequirement({ speed: 60, handling: 0, difficulty: 2, ruleset: D }).target, 2);
  assert.equal(controlCheck({ speed: 60, handling: 0, difficulty: 2, roll: 2, ruleset: D }).success, true);

  assert.equal(startingHandlingClass(4, 2, dx), 5);
  assert.equal(startingHandlingClass(-4, 0, dx), -3);
  assert.equal(startingHandlingClass(3, 2, { ruleset: D, stunned: true }), 3);
  assert.equal(reflexBonus(6, 0, { ruleset: D, stunned: true }), 0);
  assert.equal(reflexResult(6, 0, { ruleset: D, stunned: true }).handlingBonus, 0);
  assert.equal(reflexBonus(6, 0, { ruleset: D, stunned: false }), 2);
  assert.equal(recoverHandling({ handling: 2, handlingClass: 3, skill: 2, reflex: 2, stunned: true, ruleset: D }), 3);
  assert.equal(recoverHandling({ handling: 4, handlingClass: 4, skill: 2, reflex: 2, ruleset: D }), 5);

  const skid4 = crashResult({ table: 1, dice: 4, speed: 40, difficulty: 6, skill: 3, ruleset: D });
  assert.equal(skid4.total, 4);
  assert.equal(skid4.kind, "skid");
  assert.equal(skid4.deceleration, 0);
  assert.equal(skid4.firePenalty, null);
  assert.equal(skid4.blocksAutoFire, true);

  const vault = crashResult({ table: 1, dice: 6, speed: 120, maneuver: "tightBend", ruleset: D });
  assert.equal(vault.kind, "vault");
  assert.equal(vault.endOverEnd, true);

  const heli = crashResult({ table: 4, dice: 6, speed: 120, ruleset: D });
  assert.equal(heli.table, 4);
  assert.equal(heli.kind, "rotorsFail");
  assert.equal(crashResult({ table: 1, dice: 7, speed: 40, difficulty: 3, skill: 0 }).total, 7);

  assert.equal(flipsEndOverEnd({ kind: "tightBend" }, dx), true);
  assert.equal(flipsEndOverEnd({ kind: "hardSwerve" }, dx), true);
  assert.equal(flipsEndOverEnd({ kind: "bend", angle: 90 }, dx), false);
  assert.equal(flipsEndOverEnd({ kind: "bend", angle: 60 }), true);
  assert.equal(spinRecovery({ speed: 60, roll: 6, ruleset: D }).success, true);
  assert.equal(reverseLimit("car", 120, dx), 20);
  assert.equal(reverseLimit("cycle", 100, dx), 0);
  assert.equal(reverseLimit("car", 120), 24);
});

test("hazards.mjs dispatches phaseStamp, Deluxe flaming oil, smoke, paint, and solid tire spikes", () => {
  assert.equal(phaseStamp({ turn: 2, phase: 1 }), 5);
  assert.equal(phaseStamp(dState(2, 1)), 10);
  assert.equal(phaseStamp({ turn: 2, phase: 1 }, 10), 10);

  const oil = hazardTiming("burningOil", dState(2, 3));
  assert.equal(oil.ignites, 14);
  assert.equal(oil.expiresPhase, 70);
  assert.equal(hazardState(oil, dState(2, 4)).kind, "oil");
  assert.equal(hazardState(oil, dState(2, 5)).kind, "burningOil");
  assert.equal(hazardState(oil, dState(7, 10)).kind, "burningOil");
  assert.equal(hazardState(oil, dState(8, 1)), null);

  assert.equal(hazardTiming("smoke", dState(1, 1)).expiresPhase, 600);
  assert.equal(hazardTiming("paint", dState(2, 4)).expiresPhase, 30);

  const burnEffect = zoneEffect("burningOil", { roll: 1, ruleset: D });
  assert.equal(burnEffect.road, 3);
  assert.equal(burnEffect.hazard, 0);
  const solidSpikes = zoneEffect("spikes", { roll: 1, solid: true, ruleset: D });
  assert.equal(solidSpikes.tireDamage, "0");
  assert.equal(solidSpikes.tireHalf, false);

  assert.equal(zoneEffect("burningOil", { roll: 1 }).road, 2);
  assert.equal(zoneEffect("burningOil", { roll: 1 }).hazard, 1);
  assert.equal(zoneEffect("spikes", { roll: 1, solid: true }).tireHalf, true);
});

test("conditions.mjs, boarding.mjs, and trailer-movement.mjs dispatch Deluxe off-road and trailer rules", () => {
  assert.equal(terrainCrashModifier({ surface: "offroad" }, dx), 0);
  assert.equal(terrainCrashModifier({ surface: "offroad" }), -3);

  const carDesign = { body: "midsize", wheels: 4, tire: "standard" };
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 10, dx), 0);
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 50, dx), 1);
  assert.equal(offroadWearChecks(carDesign, { surface: "offroad" }, 55, dx), 2);
  assert.equal(offroadBailoutSpeed(50, dx), 20);
  assert.equal(offroadBailoutSpeed(20, dx), 0);

  assert.ok(BANKED_MANEUVERS.includes("tightBend"));
  assert.ok(BANKED_MANEUVERS.includes("hardSwerve"));
  assert.equal(conditionDifficulty({ surface: "paved", weather: "dry", bank: "left" }, { kind: "tightBend", angle: -90 }), -1);

  assert.equal(boardingDuration("enter", { seat: true, harness: true }), 25);
  assert.equal(boardingDuration("enter", { seat: true, harness: true, ruleset: D }), 50);
  assert.equal(boardingDuration("start", dx), 30);
  assert.equal(vehicleJumpImpact(50, { surface: "offroad", ruleset: D }).collisionSpeed, 20);
  assert.throws(() => vehicleJumpImpact(50, { surface: "offroad" }), /sideswipe/);

  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 1, lostFirstOfPair: true, ruleset: D }), { hazard: 1, crashTable: null, handlingClass: null });
  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 1, lostSecondOfPair: true, ruleset: D }), { hazard: 2, crashTable: null, handlingClass: null });
  assert.deepEqual(trailerTireLoss({ leftRemaining: 2, rightRemaining: 0, ruleset: D }), { hazard: 0, crashTable: 3, handlingClass: -3 });
  assert.equal(isJackknifed(0, 90, dx), false);
  assert.equal(isJackknifed(0, 95, dx), true);
  assert.equal(jackknifeCheck({ angle: 95, roll: 3, ruleset: D }).breaks, true);
  assert.equal(jackknifeCheck({ jackknifed: true, roll: 3, ruleset: D }).breaks, true);
  assert.equal(jackknifeCheck({ jackknifed: true, roll: 4, ruleset: D }).breaks, false);
  assert.equal(looseTrailerControl({ speed: 60, roll: 2, ruleset: D }).success, true);
});

test("pedestrians.mjs dispatches 10-phase schedule, crawl, rooftop, sprint 100 ph, and stunned -5 mph", () => {
  const ped = { health: { value: 3 }, onFoot: true, skills: { running: 0 }, personalEffects: {}, pedestrian: { pace: "run", speed: 12.5 } };
  assert.equal(normalRunningSpeed(ped, dx), 12.5);
  assert.equal(pedestrianAllowance(ped, dState(1, 1)), 0.25);
  assert.equal(pedestrianAllowance(ped, dState(1, 2)), 0);
  assert.equal(pedestrianAllowance(ped, dState(1, 9)), 0.25);

  const stunnedPed = { ...ped, personalEffects: { stunned: 10 }, pedestrian: { pace: "run", speed: 12.5 } };
  assert.equal(normalRunningSpeed(stunnedPed, dx), 7.5);
  assert.equal(pedestrianSpeed(stunnedPed, dState(1, 1)), 7.5);
  assert.equal(normalRunningSpeed(stunnedPed), 12.5);

  const crawler = { ...ped, pedestrian: { pace: "crawl", prone: true } };
  assert.equal(pedestrianAllowance(crawler, dState(1, 4)), 0.25);
  assert.equal(pedestrianAllowance(crawler, dState(1, 7)), 0.25);
  assert.equal(pedestrianAllowance(crawler, dState(1, 7), { halved: true }), 0);

  const roofPed = { ...ped, pedestrian: { pace: "run", speed: 5 } };
  assert.equal(pedestrianAllowance(roofPed, dState(1, 5), { rooftop: true }), 0.25);
  assert.equal(pedestrianAllowance(roofPed, dState(1, 10), { rooftop: true }), 0.25);
  assert.equal(pedestrianAllowance(roofPed, dState(1, 4), { rooftop: true }), 0);

  assert.equal(pedestrianAllowance(ped, { id: "enc-x", active: true, turn: 1, phase: 9 }, dx), 0.25);

  assert.equal(tickPedestrian({ pace: "sprint", sprintPhases: 0 }, 50, dx).pace, "sprint");
  assert.equal(tickPedestrian({ pace: "sprint", sprintPhases: 0 }, 100, dx).pace, "run");
  assert.throws(() => choosePace({ ...ped, pedestrian: { pace: "run", sprintPhases: 100 } }, { pace: "sprint" }, dState(1, 1)), /Rest before/);
  assert.equal(choosePace({ ...ped, pedestrian: { pace: "run", sprintPhases: 50 } }, { pace: "sprint" }, dState(1, 1)).pace, "sprint");
});

test("jumping.mjs, falls.mjs, and phase-scaled modules scale cleanly to 10 phases", () => {
  assert.equal(fallProfile(1).phases, 5);
  assert.equal(fallProfile(1, dx).phases, 10);
  assert.equal(fallProfile(1, dx).turns, 1);

  assert.deepEqual(fallPlan({ heightInches: 1, speed: 50, departure: dState(1, 1) }).landing, { turn: 2, phase: 1 });
  const rec = fallStartRecord({ heightInches: 1, speed: 50, at: dState(1, 1), id: "f1" });
  assert.deepEqual(readFalling(rec, dx).landing, { turn: 2, phase: 1 });
  assert.equal(fallImpactDue(rec, dState(2, 1)), true);
  assert.throws(() => requireFallMovement(rec, { kind: "straight", stamp: 10, ruleset: D }), /fall is over/);
  assert.deepEqual(advancePhaseByDistance({ speed: 50, departure: dState(1, 1), distanceInches: 5 }).end, { turn: 1, phase: 10 });
  assert.equal(fallHeightFeet(1, 5, dx), 9.375);
  assert.equal(fallHeightFeet(1, 5, dx), fallHeightFeet(1, 2.5));
  assert.equal(fallHeightFeet(1, 10, dx), 0);
  assert.equal(fallHeightFeet(0.5, 6, dx), 0);

  assert.equal(PICK_UP_PHASES, 150);
  assert.equal(pickUpPhases(C), 150);
  assert.equal(pickUpPhases(D), 300);

  const mechInput = {
    version: 1, actorUuid: "Actor.0123456789abcdef", level: 0, fundsDollars: "1000", general: 0, specific: 0, availableMonths: 24, prestige: 0,
    clock: { turn: 1, phase: 8 },
    period: { id: "p1", actorUuid: "Actor.0123456789abcdef", fromLevel: 0, years: 2, site: "garage", work: "full-time", status: "completed", income: "outstanding", levelAward: "outstanding", expenses: "net-unsettled" }
  };
  assert.throws(() => planMechanicStage(mechInput), /Unsupported phase/);
  assert.equal(planMechanicStage(mechInput, dx).after.clock.phase, 8);

  const ff = planOutOfContactFastForward({ turn: 1, phase: 1, maxTurns: 1, units: [{ id: "v1", type: "vehicle", speed: 50, pose: { x: 0, y: 0, rotation: 0 } }], ruleset: D });
  assert.equal(ff.phasesAdvanced, 10);
  assert.equal(ff.turnsAdvanced, 1);
  assert.equal(ff.endTurn, 2);
  assert.equal(ff.endPhase, 1);

  assert.equal(nextBystanderSpeed(-17.5, 2.5, { topSpeed: 60, ruleset: D }), -20);
  assert.equal(nextBystanderSpeed(-20, 2.5, dx), -20);
  assert.equal(nextBystanderSpeed(-12.5, 2.5, { topSpeed: 15, ruleset: D }), -15);
  assert.equal(nextBystanderSpeed(-10, 2.5, { topSpeed: 60 }), -12);

  const runner = { health: { value: 3 }, onFoot: true, skills: { running: 0 }, personalEffects: {}, pedestrian: { pace: "run", speed: 12.5, lastStep: { encounter: "enc-d", at: 0, turn: 1, dx: 1, dy: 0 } } };
  assert.ok(movingPerson(runner, dState(1, 7)));
  assert.ok(movingPerson(runner, { id: "enc-d", active: true, turn: 1, phase: 7 }, dx));
  assert.equal(movingPerson(runner, dState(2, 1)), null);

  assert.equal(roofHatchExitPhases(C), 5);
  assert.equal(roofHatchExitPhases(D), 10);
  const stairPed = { health: { value: 3 }, onFoot: true, skills: { running: 0 }, personalEffects: {}, pedestrian: { stairs: { active: true, status: "roofHatch", destinationKind: "roofHatch" } } };
  const exiting = exitRoofHatch(stairPed, { id: "enc-x", active: true, turn: 1, phase: 2 }, dx);
  assert.equal(exiting.stairs.hatchExitUntil, 11);
  assert.equal(stairsBlockingFloor(exiting, { id: "enc-x", active: true, turn: 1, phase: 7 }, dx), true);
  assert.equal(pedestrianAllowance({ ...stairPed, pedestrian: exiting }, { id: "enc-x", active: true, turn: 1, phase: 7 }, dx), 0);
  assert.equal(settleStairs(exiting, { id: "enc-x", active: true, turn: 2, phase: 2 }, dx).stairs.active, false);
  assert.equal(stairSchedule(stairPed, { squares: 2, destinationKind: "roofHatch", ruleset: D }).hatchExitPhases, 10);

  assert.equal(ditchClimbPhases(C), 5);
  assert.equal(ditchClimbPhases(D), 10);
  assert.match(ditchStepRefusal([{ id: "d1", name: "Ditch", widthFeet: 3 }], null, { encounter: "e", now: 0, pose: { x: 0, y: 0 } }, dx), /ten phases/);

  assert.equal(obstacleHandlingPhases(C), 5);
  assert.equal(obstacleHandlingPhases(D), 10);
});
