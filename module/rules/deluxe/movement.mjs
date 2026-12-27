// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) 10-phase movement, speed-change, braking,
// discrete maneuver, and pedestrian schedule rules. Zero Foundry globals.
import { finite, choice, nonnegative } from "../validation.mjs";

export const DELUXE_PHASES = 10;
export const DELUXE_MAX_SPEED = 400;
export const DELUXE_REVERSE_LIMIT = 20;
export const DELUXE_HARDEST_BRAKING = 45;
export const DELUXE_PEDESTRIAN_SPRINT_PHASES = 100;

export const DELUXE_MOVEMENT_LOW = Object.freeze({
  0:   Object.freeze({ phases: Object.freeze([]), oddPhase: null }),
  5:   Object.freeze({ phases: Object.freeze([5]), oddPhase: 5, fixedHalf: true }),
  10:  Object.freeze({ phases: Object.freeze([5]), oddPhase: null }),
  15:  Object.freeze({ phases: Object.freeze([4, 7]), oddPhase: 7 }),
  20:  Object.freeze({ phases: Object.freeze([4, 7]), oddPhase: null }),
  25:  Object.freeze({ phases: Object.freeze([3, 7, 9]), oddPhase: 9 }),
  30:  Object.freeze({ phases: Object.freeze([3, 6, 9]), oddPhase: null }),
  35:  Object.freeze({ phases: Object.freeze([2, 4, 6, 8]), oddPhase: 8 }),
  40:  Object.freeze({ phases: Object.freeze([2, 4, 6, 8]), oddPhase: null }),
  45:  Object.freeze({ phases: Object.freeze([1, 3, 5, 7, 9]), oddPhase: 9 }),
  50:  Object.freeze({ phases: Object.freeze([1, 3, 5, 7, 9]), oddPhase: null }),
  55:  Object.freeze({ phases: Object.freeze([1, 2, 4, 6, 8, 10]), oddPhase: 10 }),
  60:  Object.freeze({ phases: Object.freeze([1, 2, 4, 6, 8, 10]), oddPhase: null }),
  65:  Object.freeze({ phases: Object.freeze([1, 2, 4, 5, 7, 8, 9]), oddPhase: 9 }),
  70:  Object.freeze({ phases: Object.freeze([1, 2, 4, 5, 7, 8, 9]), oddPhase: null }),
  75:  Object.freeze({ phases: Object.freeze([1, 2, 3, 5, 6, 7, 9, 10]), oddPhase: 10 }),
  80:  Object.freeze({ phases: Object.freeze([1, 2, 3, 5, 6, 7, 9, 10]), oddPhase: null }),
  85:  Object.freeze({ phases: Object.freeze([1, 2, 3, 4, 5, 7, 8, 9, 10]), oddPhase: 10 }),
  90:  Object.freeze({ phases: Object.freeze([1, 2, 3, 4, 5, 7, 8, 9, 10]), oddPhase: null }),
  95:  Object.freeze({ phases: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), oddPhase: 10 }),
  100: Object.freeze({ phases: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), oddPhase: null })
});

export const DELUXE_MOVEMENT_HIGH = Object.freeze({
  105: Object.freeze({ doublePhases: Object.freeze([5]), oddPhase: 5, fixedOneHalf: true }),
  110: Object.freeze({ doublePhases: Object.freeze([5]), oddPhase: null }),
  115: Object.freeze({ doublePhases: Object.freeze([4, 7]), oddPhase: 7 }),
  120: Object.freeze({ doublePhases: Object.freeze([4, 7]), oddPhase: null }),
  125: Object.freeze({ doublePhases: Object.freeze([3, 6, 9]), oddPhase: 9 }),
  130: Object.freeze({ doublePhases: Object.freeze([3, 6, 9]), oddPhase: null }),
  135: Object.freeze({ doublePhases: Object.freeze([2, 4, 6, 8]), oddPhase: 8 }),
  140: Object.freeze({ doublePhases: Object.freeze([2, 4, 6, 8]), oddPhase: null }),
  145: Object.freeze({ doublePhases: Object.freeze([1, 3, 5, 7, 9]), oddPhase: 9 }),
  150: Object.freeze({ doublePhases: Object.freeze([1, 3, 5, 7, 9]), oddPhase: null }),
  155: Object.freeze({ doublePhases: Object.freeze([1, 2, 4, 6, 8, 10]), oddPhase: 10 }),
  160: Object.freeze({ doublePhases: Object.freeze([1, 2, 4, 6, 8, 10]), oddPhase: null }),
  165: Object.freeze({ doublePhases: Object.freeze([1, 2, 4, 5, 7, 8, 9]), oddPhase: 9 }),
  170: Object.freeze({ doublePhases: Object.freeze([1, 2, 4, 5, 7, 8, 9]), oddPhase: null }),
  175: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 5, 6, 7, 9, 10]), oddPhase: 10 }),
  180: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 5, 6, 7, 9, 10]), oddPhase: null }),
  // Erratum: printed chart marks Phase 9, while p. 8 text places the fractional move on the last active phase (Phase 10).
  185: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 4, 5, 7, 8, 9, 10]), oddPhase: 10, printedDiamondPhase: 9 }),
  190: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 4, 5, 7, 8, 9, 10]), oddPhase: null }),
  195: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), oddPhase: 10 }),
  200: Object.freeze({ doublePhases: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), oddPhase: null })
});

export const DELUXE_MANEUVERS = Object.freeze({
  straight:   Object.freeze({ difficulty: 0, angle: 0, drift: 0 }),
  swerve:     Object.freeze({ difficulty: 1, angle: 15 }),
  hardSwerve: Object.freeze({ difficulty: 3, angle: 30 }),
  bend:       Object.freeze({ difficulty: 3, angle: 45 }),
  tightBend:  Object.freeze({ difficulty: 6, angle: 90 }),
  drift:      Object.freeze({ difficulty: 1, drift: 0.25 }),
  steepDrift: Object.freeze({ difficulty: 3, drift: 0.5 }),
  pivot:      Object.freeze({ difficulty: 0, speedOnly: 5 }),
  eveningOut: Object.freeze({ difficulty: 0 }),
  bootlegger: Object.freeze({ difficulty: 7, minSpeed: 20, maxSpeed: 35, phases: 2 })
});

export const DELUXE_REJECTED_MANEUVERS = Object.freeze(["controlledSkid", "controlledSwerve", "tStop"]);

export const DELUXE_PEDESTRIAN_CRAWL_PHASES = Object.freeze([4, 7]);
export const DELUXE_PEDESTRIAN_WATER_CRAWL_PHASES = Object.freeze([4]);
export const DELUXE_ROOFTOP_PHASES = Object.freeze({
  0: Object.freeze([]),
  1: Object.freeze([10]),
  2: Object.freeze([5, 10]),
  3: Object.freeze([3, 6, 9])
});

const BUS_BODIES = new Set(["minibus", "bus30", "bus40"]);
const TRUCK_CAB_BODIES = new Set(["cabOverEngine", "cabLongHood"]);
const TRAILER_OR_RIG_CLASSES = new Set(["trailer", "rig", "tractor", "semi"]);

function validateSpeed(speed) {
  finite(speed, "Speed", { min: -DELUXE_MAX_SPEED, max: DELUXE_MAX_SPEED });
  if (!Number.isInteger(speed / 2.5)) throw new RangeError("Speed must use 2.5 mph steps.");
  return Math.abs(speed);
}

function isCycleBody(body) {
  return typeof body === "string" && body.startsWith("cycle");
}

function isOversizedVehicleBody(body) {
  if (typeof body !== "string") return false;
  return BUS_BODIES.has(body) || TRUCK_CAB_BODIES.has(body) || /^(?:tractor|semi|bus)/i.test(body);
}

function speedProfile(speed) {
  const magnitude = validateSpeed(speed);
  if (magnitude === 0) {
    return {
      magnitude: 0,
      basePerPhase: 0,
      eligiblePhases: DELUXE_MOVEMENT_LOW[0].phases,
      oddPhase: null,
      fractionalDelta: 0,
      fixedFractional: false
    };
  }

  const upper = Math.ceil(magnitude / 5) * 5;
  const remainder10 = magnitude % 10;
  let fractionalDelta = 0;
  if (remainder10 === 5) fractionalDelta = 0.5;
  else if (remainder10 === 2.5) fractionalDelta = 0.75;
  else if (remainder10 === 7.5) fractionalDelta = 0.25;

  let basePerPhase = 0;
  let eligiblePhases;
  let entryOddPhase = null;
  let fixedEntry = false;

  if (upper <= 100) {
    const entry = DELUXE_MOVEMENT_LOW[upper];
    eligiblePhases = entry.phases;
    entryOddPhase = entry.oddPhase;
    fixedEntry = Boolean(entry.fixedHalf);
  } else {
    const extraHundreds = Math.floor((upper - 101) / 100);
    const highKey = ((upper - 101) % 100) + 101;
    const entry = DELUXE_MOVEMENT_HIGH[highKey];
    basePerPhase = 1 + extraHundreds;
    eligiblePhases = entry.doublePhases;
    entryOddPhase = entry.oddPhase;
    fixedEntry = Boolean(entry.fixedOneHalf);
  }

  const oddPhase = fractionalDelta === 0
    ? null
    : (entryOddPhase ?? eligiblePhases[eligiblePhases.length - 1] ?? null);
  const fixedFractional = oddPhase !== null && (fixedEntry || eligiblePhases.length === 1);

  return {
    magnitude,
    basePerPhase,
    eligiblePhases,
    oddPhase,
    fractionalDelta,
    fixedFractional
  };
}

export function phaseKey(state) {
  if (!state || typeof state !== "object") throw new RangeError("Encounter state is required.");
  finite(state.turn, "Turn", { min: 1, integer: true });
  finite(state.phase, "Phase", { min: 1, max: DELUXE_PHASES, integer: true });
  return `${state.id ?? ""}:${state.turn}:${state.phase}`;
}

export function deluxeNextPhase({ turn, phase }) {
  finite(turn, "Turn", { min: 1, integer: true });
  finite(phase, "Phase", { min: 1, max: DELUXE_PHASES, integer: true });
  return phase === DELUXE_PHASES ? { turn: turn + 1, phase: 1 } : { turn, phase: phase + 1 };
}

export function deluxeMovementSchedule(speed, { halfMovePhase = null } = {}) {
  const profile = speedProfile(speed);
  const result = Array(DELUXE_PHASES).fill(profile.basePerPhase);
  for (const phase of profile.eligiblePhases) result[phase - 1] += 1;

  if (profile.oddPhase !== null) {
    let targetPhase = profile.oddPhase;
    if (halfMovePhase !== null) {
      finite(halfMovePhase, "Half-move phase", { min: 1, max: DELUXE_PHASES, integer: true });
      if (!profile.eligiblePhases.includes(halfMovePhase) || halfMovePhase > profile.oddPhase) {
        throw new RangeError(`Phase ${halfMovePhase} is not an eligible fractional-move phase for ${profile.magnitude} mph.`);
      }
      targetPhase = halfMovePhase;
    }
    result[targetPhase - 1] -= profile.fractionalDelta;
  }
  return result;
}

function parseSavedTurnPhase(savedKey, turnPrefix) {
  if (typeof savedKey !== "string" || !savedKey.startsWith(turnPrefix)) return null;
  const parsed = Number(savedKey.slice(turnPrefix.length));
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= DELUXE_PHASES ? parsed : null;
}

export function phaseAllowancePlan(speed, state, turnState = {}, { halfMove = false, climbDeduct = 0 } = {}) {
  const profile = speedProfile(speed);
  const key = phaseKey(state);
  nonnegative(climbDeduct, "Climb deduction");

  const turnPrefix = `${state.id ?? ""}:${state.turn}:`;
  const savedHalfKey = typeof turnState?.halfMovePhase === "string" ? turnState.halfMovePhase : null;
  const savedPhase = parseSavedTurnPhase(savedHalfKey, turnPrefix);
  const halfTakenEarlierThisTurn = savedPhase !== null && savedPhase < state.phase;
  const halfTakenThisPhase = savedPhase !== null && savedPhase === state.phase;

  const isEligible = profile.eligiblePhases.includes(state.phase);
  const fullAllowance = profile.basePerPhase + (isEligible ? 1 : 0);

  let baseAllowance = fullAllowance;
  let halfMoveThisPhase = false;
  let forcedFractional = false;
  let canElectHalfMove = false;
  let nextHalfMovePhase = null;

  if (profile.oddPhase === null) {
    // Even speeds (0, 10, 20, ...) have no fractional phase; halfMove is a no-op.
    baseAllowance = fullAllowance;
    nextHalfMovePhase = null;
  } else if (!isEligible) {
    baseAllowance = fullAllowance;
    nextHalfMovePhase = halfTakenEarlierThisTurn ? savedHalfKey : null;
  } else if (profile.fixedFractional) {
    baseAllowance = fullAllowance - profile.fractionalDelta;
    halfMoveThisPhase = true;
    forcedFractional = true;
    nextHalfMovePhase = key;
  } else if (halfTakenEarlierThisTurn) {
    baseAllowance = fullAllowance;
    nextHalfMovePhase = savedHalfKey;
  } else if (halfTakenThisPhase) {
    baseAllowance = fullAllowance - profile.fractionalDelta;
    halfMoveThisPhase = true;
    forcedFractional = state.phase === profile.oddPhase;
    nextHalfMovePhase = key;
  } else if (state.phase >= profile.oddPhase) {
    baseAllowance = fullAllowance - profile.fractionalDelta;
    halfMoveThisPhase = true;
    forcedFractional = true;
    nextHalfMovePhase = key;
  } else {
    const fractionalAllowance = Math.max(0, fullAllowance - profile.fractionalDelta - climbDeduct);
    const spentExceedsFractional = turnState?.phase === key
      && Number.isFinite(turnState.spent)
      && turnState.spent > fractionalAllowance + 1e-8;
    if (halfMove) {
      if (spentExceedsFractional) {
        throw new Error("Cannot elect a fractional move after spending more than the fractional allowance this phase.");
      }
      canElectHalfMove = true;
      baseAllowance = fullAllowance - profile.fractionalDelta;
      halfMoveThisPhase = true;
      nextHalfMovePhase = key;
    } else {
      canElectHalfMove = !spentExceedsFractional;
      baseAllowance = fullAllowance;
      nextHalfMovePhase = null;
    }
  }

  const allowance = Math.max(0, baseAllowance - climbDeduct);
  const activeFractional = halfMoveThisPhase || forcedFractional;

  return {
    phase: state.phase,
    phaseKey: key,
    allowance,
    baseAllowance,
    climbDeduct,
    oddPhase: profile.oddPhase,
    eligiblePhases: profile.eligiblePhases,
    halfMoveThisPhase,
    forcedFractional,
    canElectHalfMove,
    canManeuverOneInch: allowance >= 1,
    fractionalRemainder: activeFractional ? 1 - profile.fractionalDelta : 0,
    skidCap: activeFractional ? 0.5 : null,
    halfMovePhase: nextHalfMovePhase,
    phaseAllowance: allowance
  };
}

export function deluxeSpeedChangeBlocker({ phase, movementStarted = false, changed = false } = {}) {
  finite(phase, "Phase", { min: 1, max: DELUXE_PHASES, integer: true });
  if (changed) return "Speed has already changed this turn.";
  if (phase !== 1) return "Speed changes are only permitted in Phase 1.";
  if (movementStarted) return "Speed changes must occur in Phase 1 before movement begins.";
  return null;
}

export function deluxeReverseLimit(body = "midsize") {
  return isCycleBody(body) ? 0 : DELUXE_REVERSE_LIMIT;
}

export function deluxeBrakingCrashTable({ body = "", vehicleClass = null, towing = false } = {}) {
  if (towing || TRAILER_OR_RIG_CLASSES.has(vehicleClass) || /^(?:tractor|semi|trailer|carTrailer)/i.test(body)) return 3;
  if (vehicleClass === "bus" || BUS_BODIES.has(body) || /^bus/i.test(body)) return 2;
  return 1;
}

export function deluxeBraking(difference, shift = 0, { body = "", vehicleClass = null, towing = false } = {}) {
  finite(shift, "Brake shift", { min: 0, max: 5, integer: true });
  if (shift % 5) throw new RangeError("Brake shift must use 5 mph steps.");
  finite(difference, "Deceleration", { min: 0, max: DELUXE_HARDEST_BRAKING + shift });
  const amount = Math.max(0, Math.ceil(difference / 5) * 5 - shift);
  if (amount <= 15) return { difficulty: 0, tireDamage: "0", directCrash: false, lost: false, crashTable: null };
  if (amount === 20) return { difficulty: 3, tireDamage: "0", directCrash: false, lost: false, crashTable: null };
  if (amount === 25) return { difficulty: 5, tireDamage: "0", directCrash: false, lost: false, crashTable: null };
  if (amount === 30) return { difficulty: 7, tireDamage: "1d6", directCrash: false, lost: false, crashTable: null };
  return {
    difficulty: null,
    tireDamage: "2d6",
    directCrash: true,
    lost: true,
    crashTable: deluxeBrakingCrashTable({ body, vehicleClass, towing })
  };
}

export function deluxeChangeSpeed({
  speed,
  target,
  acceleration,
  topSpeed,
  body = "midsize",
  phase = 1,
  movementStarted = false,
  changed = false,
  stoppedTurn = false,
  previousDirection = 1,
  brakeShift = 0,
  vehicleClass = null,
  towing = false
}) {
  const blocker = deluxeSpeedChangeBlocker({ phase, movementStarted, changed });
  if (blocker) throw new Error(blocker);
  validateSpeed(speed);
  validateSpeed(target);
  nonnegative(acceleration, "Acceleration");
  nonnegative(topSpeed, "Top speed");

  if (speed * target < 0 || (speed === 0 && target !== 0 && Math.sign(target) !== previousDirection && !stoppedTurn)) {
    throw new Error("Stop for a complete turn before reversing direction.");
  }
  if (target < 0 && deluxeReverseLimit(body) === 0) {
    throw new Error("Cycles cannot reverse.");
  }
  const limit = target < 0 ? deluxeReverseLimit(body) : topSpeed;
  if (Math.abs(target) > limit && Math.abs(target) > Math.abs(speed)) {
    throw new Error("Speed exceeds the powered limit.");
  }
  const difference = Math.abs(target) - Math.abs(speed);
  if (difference > acceleration) throw new Error("Acceleration limit exceeded.");

  return {
    speed: target,
    changed: true,
    setsManeuvered: false,
    ...deluxeBraking(Math.max(0, -difference), brakeShift, { body, vehicleClass, towing })
  };
}

export function deluxeManeuverDifficulty({ kind, angle, drift, speed, reverse = false, road = 0 }) {
  if (DELUXE_REJECTED_MANEUVERS.includes(kind)) {
    throw new RangeError(`Maneuver "${kind}" is not available in Deluxe 1985.`);
  }
  choice(kind, Object.keys(DELUXE_MANEUVERS), "Deluxe maneuver");
  finite(road, "Road modifier", { integer: true });

  const spec = DELUXE_MANEUVERS[kind];

  if (spec.angle !== undefined) {
    const resolvedAngle = angle === undefined ? spec.angle : angle;
    finite(resolvedAngle, "Angle", { min: -360, max: 360 });
    if (Math.abs(resolvedAngle) !== spec.angle) {
      throw new RangeError(`Deluxe "${kind}" requires an exact ±${spec.angle}° angle.`);
    }
  } else if (kind === "pivot") {
    if (angle !== undefined) finite(angle, "Angle", { min: -360, max: 360 });
  } else if (kind === "bootlegger") {
    if (angle !== undefined) {
      finite(angle, "Angle", { min: -360, max: 360 });
      if (angle === 0) throw new RangeError('Deluxe "bootlegger" requires a nonzero left or right turn direction.');
    }
  } else if (angle !== undefined) {
    finite(angle, "Angle", { min: -360, max: 360 });
    if (angle !== 0) {
      throw new RangeError(`Deluxe "${kind}" does not accept a nonzero angle.`);
    }
  }
  if (spec.drift !== undefined) {
    if (drift !== undefined) {
      finite(drift, "Drift", { min: -1, max: 1 });
      if (Math.abs(drift) !== spec.drift) {
        throw new RangeError(`Deluxe "${kind}" requires an exact ±${spec.drift}" lateral shift.`);
      }
    }
  } else if (drift !== undefined) {
    finite(drift, "Drift", { min: -1, max: 1 });
    if (drift !== 0) {
      throw new RangeError(`Deluxe "${kind}" does not accept a nonzero lateral shift.`);
    }
  }
  if (kind === "straight") return 0;
  if (kind === "pivot" && speed !== undefined) {
    finite(speed, "Speed");
    if (Math.abs(speed) !== spec.speedOnly) {
      throw new RangeError("Deluxe pivot is only permitted at 5 mph.");
    }
  }
  if (kind === "bootlegger" && speed !== undefined) {
    finite(speed, "Speed");
    if (speed < spec.minSpeed || speed > spec.maxSpeed) {
      throw new RangeError("Deluxe bootlegger requires a starting speed from 20 to 35 mph.");
    }
  }

  return Math.max(0, spec.difficulty + (reverse ? 1 : 0) + road);
}

export function deluxeBootlegger({ speed, turnStartSpeed = speed, body = "midsize", angle }) {
  validateSpeed(speed);
  validateSpeed(turnStartSpeed);
  finite(angle, "Turn direction");
  if (speed < 20 || speed > 35 || turnStartSpeed < 20 || turnStartSpeed > 35) {
    throw new Error("Begin a bootlegger at 20–35 mph after starting the turn at 20–35 mph.");
  }
  if (isCycleBody(body)) throw new Error("Cycles cannot perform a bootlegger.");
  if (isOversizedVehicleBody(body)) throw new Error("Oversized vehicles cannot perform a bootlegger.");
  if (angle === 0) throw new Error("Choose a left or right turn direction.");
  return {
    kind: "bootlegger",
    direction: Math.sign(angle),
    initialSpeed: speed,
    difficulty: DELUXE_MANEUVERS.bootlegger.difficulty,
    phases: DELUXE_MANEUVERS.bootlegger.phases,
    lost: 0
  };
}

export function deluxePedestrianSchedule(speed, { crawl = false, inWater = false, rooftop = false } = {}) {
  if (crawl) {
    const phases = inWater ? DELUXE_PEDESTRIAN_WATER_CRAWL_PHASES : DELUXE_PEDESTRIAN_CRAWL_PHASES;
    const schedule = Array(DELUXE_PHASES).fill(0);
    for (const phase of phases) schedule[phase - 1] = 0.25;
    return schedule;
  }

  finite(speed, "Pedestrian speed", { min: 0, max: 25 });
  if (!Number.isInteger(speed / 2.5)) throw new RangeError("Pedestrian speed must use 2.5 mph steps.");

  if (rooftop) {
    const squares = Math.round(speed / 2.5);
    if (!Object.hasOwn(DELUXE_ROOFTOP_PHASES, squares)) {
      throw new RangeError("Rooftop movement supports 0 to 3 squares per turn (0 to 7.5 mph).");
    }
    const schedule = Array(DELUXE_PHASES).fill(0);
    for (const phase of DELUXE_ROOFTOP_PHASES[squares]) schedule[phase - 1] = 0.25;
    return schedule;
  }

  return deluxeMovementSchedule(speed * 4).map(inches => inches / 4);
}
