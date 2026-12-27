// SPDX-License-Identifier: GPL-3.0-only
import {characterSkill} from "./characters.mjs";
import {phaseStamp} from "./hazards.mjs";
import {conscious,personalImpairment} from "./personal-effects.mjs";
import {choice,finite} from "./validation.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

export const MAX_STAIR_SQUARES_PER_TURN = 5;
export const ROOF_HATCH_EXIT_PHASES = 5;
export const roofHatchExitPhases = (ruleset = CLASSIC_RULESET) => phasesPerTurn(ruleset);
export const STAIR_DIRECTIONS = ["up", "down"];
export const STAIR_DESTINATION_KINDS = ["floor", "roofHatch"];

const stairPhaseKey = state => `${state.id}:${state.turn}:${state.phase}`;
const isResting = data => data.pace === "rest" && (data.restPhases ?? 0) < Math.ceil((data.sprintPhases ?? 0) / 2);

// Classic p. 23 limits an obstacle carrier to one square per turn.
export function stairSquaresPerTurn(system) {
  if (carryingObstacle(system)) return 1;
  return Math.min(MAX_STAIR_SQUARES_PER_TURN, 1 + Math.max(0, characterSkill(system, "running")));
}

export function stairPhases(system) {
  const count = stairSquaresPerTurn(system);
  return Array.from({length: count}, (_, index) => index + 1);
}

export function stairsBlockingFloor(data, state = null, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  const stairs = data?.stairs;
  if (!stairs?.active) return false;
  if (stairs.status === "arrived") {
    return state ? state.turn < stairs.resumeFloorTurn : true;
  }
  if (stairs.status === "exitingHatch") {
    return state ? phaseStamp(state, ruleset) < stairs.hatchExitUntil : true;
  }
  return true;
}

export function enterStairs(system, {fromFloor, toFloor, squares, direction = "up", destinationKind = "floor"} = {}, state, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  choice(direction, STAIR_DIRECTIONS, "stair direction");
  choice(destinationKind, STAIR_DESTINATION_KINDS, "stair destination");
  finite(squares, "Stair squares", {min: 1, integer: true});
  if (fromFloor !== undefined) finite(fromFloor, "Starting floor", {integer: true});
  if (toFloor !== undefined) finite(toFloor, "Destination floor", {integer: true});
  if (fromFloor !== undefined && toFloor !== undefined) {
    if (direction === "up" && toFloor <= fromFloor) throw new Error("Ascending stairs require a higher destination floor.");
    if (direction === "down" && toFloor >= fromFloor) throw new Error("Descending stairs require a lower destination floor.");
  }
  if (!conscious(system)) throw new Error("This character cannot act.");
  if (system.onFoot === false) throw new Error("Only on-foot pedestrians can use stairs.");
  if (system.boarding?.encounter) throw new Error("Finish the pending door or boarding action first.");
  if (system.personalOperation?.encounter) throw new Error("Finish the pending personal equipment action first.");
  if (personalImpairment(system).crawlOnly) throw new Error("Irritant exposure permits only crawling or remaining still.");
  const data = system.pedestrian ?? {};
  if (stairsBlockingFloor(data, state, {ruleset})) throw new Error("Finish the current stair traversal before entering another stairway.");
  if (isResting(data)) throw new Error("Finish the required rest before using stairs.");
  if (data.standingUntil > phaseStamp(state, ruleset)) throw new Error("Finish standing up before using stairs.");
  if (data.prone) throw new Error("Stand up before using stairs.");
  if (data.pace === "sprint") throw new Error("Sprinting cannot be used on stairs.");
  return {
    ...data,
    pace: "stationary",
    stairs: {
      active: true,
      status: "traversing",
      direction,
      destinationKind,
      ...(fromFloor !== undefined ? {fromFloor} : {}),
      ...(toFloor !== undefined ? {toFloor} : {}),
      totalSquares: squares,
      completedSquares: 0,
      enteredTurn: state.turn,
      enteredPhase: state.phase,
      startTurn: state.turn + 1,
      lastStepPhase: null,
      arrivedTurn: null,
      resumeFloorTurn: null,
      hatchExitUntil: null
    }
  };
}

export function stairStepAllowance(system, state, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  const data = system.pedestrian ?? {};
  const stairs = data.stairs;
  if (!stairs?.active || stairs.status !== "traversing") return 0;
  if (!conscious(system) || system.onFoot === false || system.personalOperation?.encounter || system.boarding?.encounter) return 0;
  if (personalImpairment(system).crawlOnly || isResting(data) || data.prone || data.standingUntil > phaseStamp(state, ruleset)) return 0;
  if (data.pace === "sprint") return 0;
  if (system.lastFired === `${state.id}:${state.turn}`) return 0;
  if (state.turn < stairs.startTurn) return 0;
  if (stairs.completedSquares >= stairs.totalSquares) return 0;
  if (stairs.lastStepPhase === stairPhaseKey(state)) return 0;
  return stairPhases(system).includes(state.phase) ? 1 : 0;
}

export function advanceStairStep(system, state, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  if (!conscious(system)) throw new Error("This character cannot act.");
  if (system.onFoot === false) throw new Error("Only on-foot pedestrians can use stairs.");
  if (system.boarding?.encounter) throw new Error("Finish the pending door or boarding action first.");
  if (system.personalOperation?.encounter) throw new Error("Finish the pending personal equipment action first.");
  if (personalImpairment(system).crawlOnly) throw new Error("Irritant exposure permits only crawling or remaining still.");
  const data = system.pedestrian ?? {};
  const stairs = data.stairs;
  if (!stairs?.active || stairs.status !== "traversing") throw new Error("Enter a stairway before advancing stair squares.");
  if (isResting(data)) throw new Error("Finish the required rest before moving on stairs.");
  if (data.standingUntil > phaseStamp(state, ruleset)) throw new Error("Finish standing up before moving on stairs.");
  if (data.prone) throw new Error("Stand up before moving on stairs.");
  if (data.pace === "sprint") throw new Error("Sprinting cannot be used on stairs.");
  if (system.lastFired === `${state.id}:${state.turn}`) throw new Error("Movement resumes next turn after firing.");
  if (state.turn < stairs.startTurn) throw new Error("Stair movement begins on phase 1 of the next turn.");
  if (stairs.lastStepPhase === stairPhaseKey(state)) throw new Error("This character has already moved a stair square this phase.");
  if (!stairPhases(system).includes(state.phase)) throw new Error("No stair movement occurs in this phase.");
  const completedSquares = stairs.completedSquares + 1;
  const reachedDestination = completedSquares >= stairs.totalSquares;
  const nextStairs = {
    ...stairs,
    completedSquares,
    lastStepPhase: stairPhaseKey(state),
    ...(reachedDestination
      ? stairs.destinationKind === "roofHatch"
        ? {status: "roofHatch", arrivedTurn: state.turn}
        : {status: "arrived", arrivedTurn: state.turn, resumeFloorTurn: state.turn + 1}
      : {})
  };
  return {...data, pace: "stationary", stairs: nextStairs};
}

export function exitRoofHatch(system, state, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  if (!conscious(system)) throw new Error("This character cannot act.");
  if (system.onFoot === false) throw new Error("Only on-foot pedestrians can exit a roof hatch.");
  if (system.boarding?.encounter) throw new Error("Finish the pending door or boarding action first.");
  if (system.personalOperation?.encounter) throw new Error("Finish the pending personal equipment action first.");
  if (personalImpairment(system).crawlOnly) throw new Error("Irritant exposure permits only crawling or remaining still.");
  const data = system.pedestrian ?? {};
  const stairs = data.stairs;
  if (!stairs?.active || stairs.status !== "roofHatch") throw new Error("Reach a roof hatch square before exiting it.");
  if (isResting(data)) throw new Error("Finish the required rest before exiting a roof hatch.");
  if (data.standingUntil > phaseStamp(state, ruleset)) throw new Error("Finish standing up before exiting a roof hatch.");
  if (data.prone) throw new Error("Stand up before exiting a roof hatch.");
  if (system.lastFired === `${state.id}:${state.turn}`) throw new Error("Movement resumes next turn after firing.");
  return {
    ...data,
    pace: "stationary",
    stairs: {
      ...stairs,
      status: "exitingHatch",
      hatchExitUntil: phaseStamp(state, ruleset) + roofHatchExitPhases(ruleset)
    }
  };
}

export function settleStairs(data, state, {ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET} = {}) {
  const stairs = data?.stairs;
  if (!stairs?.active) return data;
  if (stairs.status === "arrived" && state.turn >= stairs.resumeFloorTurn) {
    return {...data, stairs: {...stairs, active: false, status: "complete"}};
  }
  if (stairs.status === "exitingHatch" && phaseStamp(state, ruleset) >= stairs.hatchExitUntil) {
    return {...data, stairs: {...stairs, active: false, status: "complete"}};
  }
  return data;
}

export function stairSchedule(system, {squares, enteredTurn = 1, destinationKind = "floor", ruleset = CLASSIC_RULESET} = {}) {
  finite(squares, "Stair squares", {min: 1, integer: true});
  finite(enteredTurn, "Entered turn", {min: 1, integer: true});
  choice(destinationKind, STAIR_DESTINATION_KINDS, "stair destination");
  const phasesPerTurn = stairPhases(system);
  const steps = [];
  let turn = enteredTurn + 1;
  let phaseIndex = 0;
  for (let step = 1; step <= squares; step++) {
    steps.push({step, turn, phase: phasesPerTurn[phaseIndex]});
    phaseIndex += 1;
    if (phaseIndex >= phasesPerTurn.length) {
      phaseIndex = 0;
      turn += 1;
    }
  }
  const arrivedTurn = steps.at(-1).turn;
  return {
    squaresPerTurn: phasesPerTurn.length,
    phasesPerTurn,
    steps,
    arrivedTurn,
    resumeFloorTurn: destinationKind === "floor" ? arrivedTurn + 1 : null,
    hatchExitPhases: destinationKind === "roofHatch" ? roofHatchExitPhases(ruleset) : 0
  };
}
