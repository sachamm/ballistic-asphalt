// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  MAX_STAIR_SQUARES_PER_TURN,
  ROOF_HATCH_EXIT_PHASES,
  stairSquaresPerTurn,
  stairPhases,
  stairsBlockingFloor,
  enterStairs,
  stairStepAllowance,
  advanceStairStep,
  exitRoofHatch,
  settleStairs,
  stairSchedule
} from "../module/rules/pedestrian-stairs.mjs";
import {pedestrianSpeed, pedestrianAllowance, choosePace} from "../module/rules/pedestrians.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";

const phaseState = (turn, phase) => ({id: "enc", active: true, turn, phase});
const basePerson = (runningLevel = null) => ({
  health: {value: 3},
  onFoot: true,
  pedestrian: {pace: "run", speed: 12.5},
  campaign: {skills: runningLevel === null ? [] : [{key: "running", level: runningLevel}]}
});

test("stair rate starts at 1 square in phase 1 and scales with Running skill up to 5", () => {
  assert.equal(stairSquaresPerTurn(basePerson()), 1);
  assert.deepEqual(stairPhases(basePerson()), [1]);
  assert.equal(stairSquaresPerTurn(basePerson(0)), 1);
  assert.deepEqual(stairPhases(basePerson(0)), [1]);
  assert.equal(stairSquaresPerTurn(basePerson(1)), 2);
  assert.deepEqual(stairPhases(basePerson(1)), [1, 2]);
  assert.equal(stairSquaresPerTurn(basePerson(2)), 3);
  assert.deepEqual(stairPhases(basePerson(2)), [1, 2, 3]);
  assert.equal(stairSquaresPerTurn(basePerson(3)), 4);
  assert.deepEqual(stairPhases(basePerson(3)), [1, 2, 3, 4]);
  assert.equal(stairSquaresPerTurn(basePerson(4)), MAX_STAIR_SQUARES_PER_TURN);
  assert.deepEqual(stairPhases(basePerson(4)), [1, 2, 3, 4, 5]);
  assert.equal(stairSquaresPerTurn(basePerson(6)), MAX_STAIR_SQUARES_PER_TURN);
  assert.deepEqual(stairPhases(basePerson(6)), [1, 2, 3, 4, 5]);
});

test("Running +2 stair schedule follows phases 1, 2, 3 then phase 1 of the next turn", () => {
  const schedule = stairSchedule(basePerson(2), {squares: 4, enteredTurn: 1, destinationKind: "floor"});
  assert.equal(schedule.squaresPerTurn, 3);
  assert.deepEqual(schedule.phasesPerTurn, [1, 2, 3]);
  assert.deepEqual(schedule.steps, [
    {step: 1, turn: 2, phase: 1},
    {step: 2, turn: 2, phase: 2},
    {step: 3, turn: 2, phase: 3},
    {step: 4, turn: 3, phase: 1}
  ]);
  assert.equal(schedule.arrivedTurn, 3);
  assert.equal(schedule.resumeFloorTurn, 4);
  assert.equal(schedule.hatchExitPhases, 0);
});

test("entering stairs stops floor movement until next turn phase 1 and resumes floor movement the turn after arrival", () => {
  let person = basePerson(2);
  person = {...person, pedestrian: enterStairs(person, {fromFloor: 1, toFloor: 2, squares: 4, direction: "up"}, phaseState(1, 2))};
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(1, 2)), true);
  assert.equal(pedestrianSpeed(person), 0);
  assert.equal(pedestrianAllowance(person, phaseState(1, 3)), 0);
  assert.equal(stairStepAllowance(person, phaseState(1, 3)), 0);
  assert.throws(() => advanceStairStep(person, phaseState(1, 3)), /phase 1 of the next turn/);

  // Turn 2: phases 1, 2, 3 advance; phase 4 and duplicate phase 1 are rejected.
  assert.equal(stairStepAllowance(person, phaseState(2, 1)), 1);
  person = {...person, pedestrian: advanceStairStep(person, phaseState(2, 1))};
  assert.equal(person.pedestrian.stairs.completedSquares, 1);
  assert.equal(stairStepAllowance(person, phaseState(2, 1)), 0);
  assert.throws(() => advanceStairStep(person, phaseState(2, 1)), /already moved a stair square this phase/);

  person = {...person, pedestrian: advanceStairStep(person, phaseState(2, 2))};
  person = {...person, pedestrian: advanceStairStep(person, phaseState(2, 3))};
  assert.equal(person.pedestrian.stairs.completedSquares, 3);
  assert.equal(stairStepAllowance(person, phaseState(2, 4)), 0);
  assert.throws(() => advanceStairStep(person, phaseState(2, 4)), /No stair movement occurs in this phase/);

  // Turn 3 phase 1: reach destination floor's numbered square.
  person = {...person, pedestrian: advanceStairStep(person, phaseState(3, 1))};
  assert.equal(person.pedestrian.stairs.status, "arrived");
  assert.equal(person.pedestrian.stairs.arrivedTurn, 3);
  assert.equal(person.pedestrian.stairs.resumeFloorTurn, 4);
  // Floor movement remains blocked for the rest of turn 3.
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(3, 2)), true);
  assert.equal(pedestrianAllowance(person, phaseState(3, 2)), 0);

  // Turn 4 phase 1: floor movement resumes after settling stairs.
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(4, 1)), false);
  person = {...person, pedestrian: settleStairs(person.pedestrian, phaseState(4, 1))};
  assert.equal(person.pedestrian.stairs.active, false);
  assert.equal(person.pedestrian.stairs.status, "complete");
  person = {...person, pedestrian: choosePace(person, {pace: "run", speed: 17.5}, phaseState(4, 1))};
  assert.equal(pedestrianSpeed(person), 17.5);
  assert.equal(pedestrianAllowance(person, phaseState(4, 1)), 0.5);
});

test("roof hatch square requires one full turn (5 phases) to leave for an adjacent square", () => {
  let person = basePerson(0);
  person = {
    ...person,
    pedestrian: enterStairs(person, {fromFloor: 2, toFloor: 3, squares: 1, direction: "up", destinationKind: "roofHatch"}, phaseState(1, 5))
  };
  person = {...person, pedestrian: advanceStairStep(person, phaseState(2, 1))};
  assert.equal(person.pedestrian.stairs.status, "roofHatch");
  assert.equal(person.pedestrian.stairs.resumeFloorTurn, null);
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(2, 2)), true);

  person = {...person, pedestrian: exitRoofHatch(person, phaseState(2, 2))};
  assert.equal(person.pedestrian.stairs.status, "exitingHatch");
  assert.equal(person.pedestrian.stairs.hatchExitUntil, phaseStamp(phaseState(2, 2)) + ROOF_HATCH_EXIT_PHASES);
  // Still exiting after 4 phases (turn 3 phase 1).
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(3, 1)), true);
  assert.equal(settleStairs(person.pedestrian, phaseState(3, 1)).stairs.active, true);
  // Completes after 5 phases (turn 3 phase 2).
  assert.equal(stairsBlockingFloor(person.pedestrian, phaseState(3, 2)), false);
  const settled = settleStairs(person.pedestrian, phaseState(3, 2));
  assert.equal(settled.stairs.active, false);
  assert.equal(settled.stairs.status, "complete");

  const schedule = stairSchedule(basePerson(0), {squares: 2, enteredTurn: 1, destinationKind: "roofHatch"});
  assert.equal(schedule.arrivedTurn, 3);
  assert.equal(schedule.resumeFloorTurn, null);
  assert.equal(schedule.hatchExitPhases, ROOF_HATCH_EXIT_PHASES);
});

test("stairs forbid sprinting, prone/resting/fired states and inconsistent floor directions", () => {
  const sprinting = {...basePerson(1), pedestrian: {pace: "sprint"}};
  assert.throws(() => enterStairs(sprinting, {squares: 2}, phaseState(1, 1)), /Sprinting cannot be used on stairs/);

  const onStairs = {...basePerson(1), pedestrian: enterStairs(basePerson(1), {fromFloor: 3, toFloor: 1, squares: 2, direction: "down"}, phaseState(1, 1))};
  assert.throws(() => choosePace(onStairs, {pace: "sprint"}, phaseState(2, 1)), /Sprinting cannot be used on stairs/);

  assert.throws(() => enterStairs(basePerson(), {fromFloor: 2, toFloor: 2, squares: 2, direction: "up"}, phaseState(1, 1)), /higher destination floor/);
  assert.throws(() => enterStairs(basePerson(), {fromFloor: 1, toFloor: 2, squares: 2, direction: "down"}, phaseState(1, 1)), /lower destination floor/);
  assert.throws(() => enterStairs({...basePerson(), pedestrian: {prone: true, pace: "stationary"}}, {squares: 2}, phaseState(1, 1)), /Stand up before using stairs/);
  assert.throws(() => enterStairs({...basePerson(), pedestrian: {pace: "rest", sprintPhases: 10, restPhases: 2}}, {squares: 2}, phaseState(1, 1)), /required rest/);
  assert.throws(() => enterStairs({...basePerson(), personalEffects: {gasSevere: 5}}, {squares: 2}, phaseState(1, 1)), /only crawling/);
  assert.throws(() => advanceStairStep({...onStairs, lastFired: "enc:2"}, phaseState(2, 1)), /next turn after firing/);
  assert.equal(stairStepAllowance({...onStairs, lastFired: "enc:2"}, phaseState(2, 1)), 0);
  assert.equal(stairStepAllowance({...onStairs, health: {value: 1}}, phaseState(2, 1)), 0);
});
