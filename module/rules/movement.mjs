// SPDX-License-Identifier: GPL-3.0-only
import { finite, choice, clamp, nonnegative } from "./validation.mjs";
import { CLASSIC_RULESET, isDeluxeRuleset } from "./ruleset.mjs";
import {
  deluxeMovementSchedule,
  deluxeNextPhase,
  deluxeBraking,
  deluxeChangeSpeed,
  deluxeManeuverDifficulty,
  deluxeSpeedChangeBlocker,
  phaseAllowancePlan as deluxePhaseAllowancePlan
} from "./deluxe/movement.mjs";

export const PHASES = 5;
const ORDER = [0, 2, 4, 1, 3];

// Classic pp. 7-8. Distances are tabletop inches, not real-world miles.
export function movementSchedule(speed, { ruleset = CLASSIC_RULESET, halfMovePhase = null } = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeMovementSchedule(speed, { halfMovePhase });
  finite(speed, "Speed", { min: -300, max: 300 });
  if (!Number.isInteger(speed / 2.5)) throw new RangeError("Speed must use 2.5 mph steps.");
  const magnitude = Math.abs(speed);
  const full = Math.floor(magnitude / 10);
  const result = Array(5).fill(0);
  for (let move = 0; move < full; move++) result[ORDER[move % 5]]++;
  result[ORDER[full % 5]] += (magnitude % 10) / 10;
  return result;
}

export function nextPhase(state, { ruleset } = {}) {
  const effectiveRuleset = ruleset ?? state?.rules?.ruleset ?? CLASSIC_RULESET;
  if (isDeluxeRuleset(effectiveRuleset)) return deluxeNextPhase(state);
  const { turn, phase } = state;
  finite(turn, "Turn", { min: 1, integer: true });
  finite(phase, "Phase", { min: 1, max: 5, integer: true });
  return phase === 5 ? { turn: turn + 1, phase: 1 } : { turn, phase: phase + 1 };
}

export function phaseAllowancePlan(speed, state, turnState = {}, { ruleset = state?.rules?.ruleset ?? CLASSIC_RULESET, halfMove = false, climbDeduct = 0 } = {}) {
  if (isDeluxeRuleset(ruleset)) {
    return deluxePhaseAllowancePlan(speed, state, turnState, { halfMove, climbDeduct });
  }
  if (!state || typeof state !== "object") throw new RangeError("Encounter state is required.");
  finite(state.turn, "Turn", { min: 1, integer: true });
  finite(state.phase, "Phase", { min: 1, max: PHASES, integer: true });
  nonnegative(climbDeduct, "Climb deduction");
  const baseAllowance = movementSchedule(speed)[state.phase - 1];
  const allowance = Math.max(0, baseAllowance - climbDeduct);
  const key = `${state.id ?? ""}:${state.turn}:${state.phase}`;
  return {
    phase: state.phase,
    phaseKey: key,
    allowance,
    baseAllowance,
    climbDeduct,
    oddPhase: null,
    eligiblePhases: [],
    halfMoveThisPhase: false,
    forcedFractional: false,
    canElectHalfMove: false,
    canManeuverOneInch: allowance >= 1,
    fractionalRemainder: allowance - Math.floor(allowance),
    skidCap: null,
    halfMovePhase: null,
    phaseAllowance: allowance
  };
}

export function speedChangeBlocker({ phase = 1, movementStarted = false, changed = false, ruleset = CLASSIC_RULESET } = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeSpeedChangeBlocker({ phase, movementStarted, changed });
  if (changed) return "Speed has already changed this turn.";
  if (movementStarted) return "Change speed before movement starts in this phase.";
  return null;
}

// `shift`: heavy-duty brakes move every step of the table this many mph later (Compendium 1990 p. 89), so the
// hardest stop in one turn is that much greater too.
export const HARDEST_BRAKING = 45;
export function braking(difference, shift = 0, { ruleset = CLASSIC_RULESET, body = "", vehicleClass = null, towing = false } = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeBraking(difference, shift, { body, vehicleClass, towing });
  finite(shift, "Brake shift", { min: 0, integer: true });
  if (shift % 5) throw new RangeError("Brake shift must use 5 mph steps.");
  finite(difference, "Deceleration", { min: 0, max: HARDEST_BRAKING + shift });
  const amount = Math.max(0, Math.ceil(difference / 5) * 5 - shift);
  return {
    difficulty: amount <= 10 ? 0 : amount <= 25 ? (amount - 10) / 5 : (amount - 20) / 2.5 + 1,
    tireDamage: amount < 35 ? "0" : amount === 35 ? "2" : amount === 40 ? "1d6" : "1d6+3"
  };
}

export function changeSpeed({ speed, target, acceleration, topSpeed, body = "midsize", phase = 1, movementStarted = false, changed = false, stoppedTurn = false, previousDirection = 1, brakeShift = 0, vehicleClass = null, towing = false, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) {
    return deluxeChangeSpeed({ speed, target, acceleration, topSpeed, body, phase, movementStarted, changed, stoppedTurn, previousDirection, brakeShift, vehicleClass, towing });
  }
  movementSchedule(speed); movementSchedule(target);
  nonnegative(acceleration, "Acceleration"); nonnegative(topSpeed, "Top speed");
  if (changed) throw new Error("Speed has already changed this turn.");
  if (speed * target < 0 || (speed === 0 && target !== 0 && Math.sign(target) !== previousDirection && !stoppedTurn)) {
    throw new Error("Stop for a complete turn before reversing direction.");
  }
  const limit = target < 0 ? topSpeed / 5 : topSpeed;
  if (Math.abs(target) > limit && Math.abs(target) > Math.abs(speed)) throw new Error("Speed exceeds the powered limit.");
  const difference = Math.abs(target) - Math.abs(speed);
  if (difference > acceleration) throw new Error("Acceleration limit exceeded.");
  return { speed: target, changed: true, ...braking(Math.max(0, -difference), brakeShift) };
}

export function maneuverDifficulty({ kind, angle, drift, skid = 0.25, speed, reverse = false, road = 0, ruleset = CLASSIC_RULESET }) {
  if (isDeluxeRuleset(ruleset)) return deluxeManeuverDifficulty({ kind, angle, drift, speed, reverse, road });
  const resolvedAngle = angle ?? 0;
  const resolvedDrift = drift ?? 0.25;
  choice(kind, ["straight", "bend", "drift", "swerve", "pivot", "controlledSkid", "controlledSwerve"], "maneuver");
  finite(resolvedAngle, "Angle", { min: -360, max: 360 }); finite(road, "Road modifier", { integer: true });
  let difficulty = 0;
  if (["bend", "swerve", "controlledSkid", "controlledSwerve"].includes(kind)) {
    if (Math.abs(resolvedAngle) > 90 || resolvedAngle === 0) throw new RangeError("Bends require an angle greater than zero and at most 90 degrees.");
    difficulty = Math.ceil(Math.abs(resolvedAngle) / 15) + (["swerve","controlledSwerve"].includes(kind) ? 1 : 0);
  }
  if(["controlledSkid","controlledSwerve"].includes(kind)) {
    finite(skid,"Controlled skid",{min:0.25,max:1});if(!Number.isInteger(skid*4))throw new RangeError("Skids use quarter-inch steps.");difficulty+=skid*4;
  }
  if (kind === "drift") {
    finite(Math.abs(resolvedDrift), "Drift", { min: Number.EPSILON, max: 0.5 });
    difficulty = Math.abs(resolvedDrift) <= 0.25 ? 1 : 3;
  }
  return kind === "straight" ? 0 : Math.max(0, difficulty + (reverse ? 1 : 0) + road);
}

export function consumeMovement({ allowance, spent = 0, maneuvered = false }, { distance, kind = "straight", speed, ultraSlow = false, heliRotate = false }) {
  nonnegative(allowance, "Allowance"); nonnegative(spent, "Spent movement");
  const ultraPivot = ultraSlow && kind === "pivot" && Math.abs(speed) === 2.5;
  const airRotate = heliRotate && kind === "pivot" && Math.abs(speed) <= 20;
  finite(distance, "Distance", { min: ultraPivot || airRotate ? 0 : 0.25 });
  if (spent + distance > allowance + 1e-8) throw new Error("This phase has insufficient movement remaining.");
  if (kind !== "straight") {
    if (maneuvered) throw new Error("Only one maneuver is allowed per phase.");
    if (ultraPivot) {
      if (distance !== 0 && distance !== 0.25) throw new Error("At 2.5 mph, a pivot uses either a quarter-inch forward move or zero forward movement.");
      if (spent !== 0 || allowance !== 0.25) throw new Error("An ultra-slow pivot replaces the complete quarter-inch move in Phase 1.");
    } else if (airRotate) {
      if (allowance <= 0) throw new Error("This phase has no movement allowance for a rotation.");
      if (spent !== 0) throw new Error("A helicopter rotation replaces this phase's movement.");
    } else {
      if (kind === "pivot" ? Math.abs(speed) !== 5 || distance !== 0.25 : distance !== 1) {
        throw new Error("This maneuver requires an ordinary one-inch move; pivots require 5 mph and a quarter-inch move.");
      }
      if (kind !== "pivot" && Math.floor(allowance) - spent < 1) throw new Error("The fractional move must remain straight.");
      if(kind==="pivot"&&(spent!==0||allowance!==0.5))throw new Error("A pivot replaces the complete half-move.");
    }
  }
  return { allowance, spent: kind === "pivot" || airRotate ? allowance : clamp(spent + distance, 0, allowance), maneuvered: maneuvered || kind !== "straight" };
}
