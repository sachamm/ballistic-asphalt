// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 85-86 (with helicopter climb/dive &
// maneuvers on pp. 26-27 and rotor wash cloud dispersal on p. 73): ejection
// seat, parachute option, and hang glider. Pure rules only; no Foundry globals.
import {choice, finite, nonnegative} from "./validation.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn, scalePhases} from "./ruleset.mjs";
import {deluxeSchedule} from "./airborne.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isHelicopterBody, HELICOPTER_CLOUD_DISPERSAL} from "./helicopters.mjs";
import {controlRequirement} from "./handling.mjs";
import {movementSchedule} from "./movement.mjs";

function stampFor(state, ruleset = CLASSIC_RULESET) {
  const perTurn = phasesPerTurn(ruleset);
  finite(state.turn, "Turn", {min: 1, integer: true});
  finite(state.phase, "Phase", {min: 1, max: perTurn, integer: true});
  return (state.turn - 1) * perTurn + state.phase - 1;
}

export const ESCAPE_GEAR_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 85});
export const HANG_GLIDER_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 86});

export const EJECTION_SEAT_KIND = "ejectionSeat";
export const VEHICLE_HANG_GLIDER_KIND = "hangGlider";
export const PERSONAL_HANG_GLIDER_KIND = "personalHangGlider";
export const PERSONAL_HANG_GLIDER_PROFILE = "hangGlider";

export const EJECTION_SEAT_MODES = Object.freeze(["glider", "none", "parachute"]);
export const EJECTION_SEAT_COST = Object.freeze({glider: 500, none: 400, parachute: 500});
export const EJECTION_SEAT_WEIGHT = 100;
export const EJECTION_SEAT_SPACES = 0;
export const EJECTION_DELAY_PHASES = 3;
export const EJECTION_CLIMB_PHASES = 10;
export const EJECTION_CLIMB_RATE_INCHES = 1;
export const EJECTION_CLIMB_TO_HIT_MOD = -6;
export const EJECTION_REPLACEMENT_COST = 300;
export const EJECTION_FALL_DAMAGE_FORMULA = "3d6+3";
export const MEMORY_SCAN_EXTRA_DAMAGE_LIMIT = 10;

export const PARACHUTE_DESCENT_PER_TURN = 1;
export const PARACHUTE_DESCENT_PER_PHASE = 0.2;
export const PARACHUTE_TO_HIT_MOD = -2;
export const PARACHUTE_LANDING_BASE_MOD = -4;

export const HANG_GLIDER_COST = 500;
export const HANG_GLIDER_WEIGHT = 60;
export const HANG_GLIDER_GE = 1;
export const HANG_GLIDER_SPACES = 1;
export const HANG_GLIDER_MIN_LAUNCH_FEET = 50;
export const HANG_GLIDER_BASE_SPEED = 20;
export const HANG_GLIDER_HC = 2;
export const HANG_GLIDER_STALL_SPEED = 15;
export const HANG_GLIDER_TURBULENCE_HAZARD = 6;
export const HANG_GLIDER_MANEUVERS = Object.freeze(["straight", "dive", "veer", "drift"]);

const itemId = item => item?.id ?? item?._id ?? "";
const itemData = item => item?.system ?? item;
const roundThousandth = value => Math.round(value * 1000) / 1000;

export const ejectionSeatItem = item => Boolean(item && itemData(item).kind === EJECTION_SEAT_KIND && itemData(item).location !== "cargo");
export const personalHangGliderItem = item => Boolean(item && itemData(item).personal && itemData(item).kind === PERSONAL_HANG_GLIDER_KIND);

export function activeEscapeFlight(actorOrSystem, state = null) {
  const flight = actorOrSystem?.system?.escapeFlight ?? actorOrSystem?.escapeFlight;
  if (!flight?.active) return null;
  if (state?.id && flight.encounter !== state.id) return null;
  return flight;
}

export function ejectionSeatMode(item) {
  const mode = itemData(item)?.escapeMode || "glider";
  return EJECTION_SEAT_MODES.includes(mode) ? mode : "glider";
}

export function ejectionSeatBodyRefusal(body, onSidecar = false) {
  if (onSidecar) return "Sidecars cannot mount an ejection seat.";
  if (vehicleFamily(body ?? "midsize") === "cycle") return "Cycles cannot mount an ejection seat.";
  if (isHelicopterBody(body ?? "")) return "Helicopters cannot mount an ejection seat beneath their main rotor.";
  return "";
}

export function ejectionSeatErrors(items, body) {
  const seats = (items ?? []).filter(ejectionSeatItem);
  if (!seats.length) return [];
  const errors = [];
  const seenCrew = new Set();
  for (const seat of seats) {
    const data = itemData(seat);
    const refusal = ejectionSeatBodyRefusal(body, Boolean(data.onSidecar));
    if (refusal && !errors.includes(refusal)) errors.push(refusal);
    if ((data.quantity ?? 1) !== 1 && !errors.includes("Track each ejection seat as an individual equipment item.")) {
      errors.push("Track each ejection seat as an individual equipment item.");
    }
    const person = data.assignedCrew || "";
    if (person) {
      if (seenCrew.has(person) && !errors.includes("Assign at most one ejection seat per occupant.")) {
        errors.push("Assign at most one ejection seat per occupant.");
      }
      seenCrew.add(person);
    }
  }
  return errors;
}

export function planEjectionSeatAssignment(items, crew, design, {itemId: seatId, person = ""} = {}) {
  const seat = (items ?? []).find(item => itemId(item) === seatId);
  if (!seat || seat.type !== "component" || !ejectionSeatItem(seat)) {
    throw new Error("Choose an installed ejection seat.");
  }
  const refusal = ejectionSeatBodyRefusal(design?.body ?? "midsize", Boolean(seat.system.onSidecar));
  if (refusal) throw new Error(refusal);
  if (person !== "") {
    if (!(crew ?? []).some(member => member.actorId === person)) {
      throw new Error("Choose a crew member assigned to this vehicle.");
    }
    if ((items ?? []).some(item => itemId(item) !== itemId(seat) && ejectionSeatItem(item) && item.system.assignedCrew === person)) {
      throw new Error("This occupant already has an assigned ejection seat.");
    }
  }
  return {seat, update: {"system.assignedCrew": person}};
}

// Compendium pp. 85-86: once an ejection seat fires and blows out its roof
// hatch, overhead attacks and vehicle rolls bypass top armor while turrets keep
// their armor protection.
export function topArmorLostToEjection(items) {
  return (items ?? []).some(item => ejectionSeatItem(item) && itemData(item).ejectionState?.spent === true);
}

export function ejectionSeatPending(seat, state) {
  const pending = itemData(seat)?.ejectionState?.pending;
  return Boolean(pending && state?.active && pending.encounter === state.id && Number.isSafeInteger(pending.due));
}

export function ejectionDue(seat, state, {ruleset = CLASSIC_RULESET} = {}) {
  if (!ejectionSeatPending(seat, state)) return false;
  return stampFor(state, ruleset) >= itemData(seat).ejectionState.pending.due;
}

export function ejectionSeatTriggerPlan(seat, {encounter, now, personId, heading = 0, speed = 0, altitude = 0, ruleset = CLASSIC_RULESET}) {
  if (!seat || !ejectionSeatItem(seat)) throw new Error("Choose an installed ejection seat.");
  const data = itemData(seat);
  if ((data.durability?.value ?? 0) <= 0) throw new Error("This ejection seat is destroyed.");
  if (data.ejectionState?.spent === true) throw new Error("This ejection seat has already fired; replace its rocket and roof panel between encounters.");
  if (data.ejectionState?.pending?.encounter === encounter) throw new Error("This ejection seat is already armed and cannot be aborted.");
  if (!data.assignedCrew) throw new Error("Assign this ejection seat to a crew position between encounters.");
  if (data.assignedCrew !== personId) throw new Error("Only the occupant assigned to this ejection seat can trigger it.");
  finite(now, "Current phase stamp", {min: 0, integer: true});
  finite(heading, "Travel heading");
  finite(speed, "Vehicle speed");
  nonnegative(altitude, "Starting altitude");
  return {
    pending: {
      encounter,
      due: now + scalePhases(EJECTION_DELAY_PHASES, ruleset),
      personId,
      heading: ((heading % 360) + 360) % 360,
      speed,
      altitude
    },
    spent: false
  };
}

export function ejectionReplacementCost(seat) {
  if (!seat || !ejectionSeatItem(seat)) throw new Error("Choose an installed ejection seat.");
  if (itemData(seat).ejectionState?.spent !== true) throw new Error("This ejection seat has not been fired.");
  return EJECTION_REPLACEMENT_COST;
}

export function startEscapeClimb({encounter, now, escapeMode = "glider", heading = 0, baseAltitude = 0, vehicleUuid = "", seatId = "", ruleset = CLASSIC_RULESET}) {
  choice(escapeMode, EJECTION_SEAT_MODES, "ejection seat escape mode");
  finite(now, "Phase stamp", {min: 0, integer: true});
  finite(heading, "Travel heading");
  nonnegative(baseAltitude, "Starting altitude");
  return {
    active: true,
    encounter,
    mode: "climb",
    escapeMode,
    altitude: roundThousandth(baseAltitude),
    heading: ((heading % 360) + 360) % 360,
    speed: 0,
    handling: HANG_GLIDER_HC,
    diveRate: 0,
    stalled: false,
    controlLost: false,
    climbPhasesLeft: scalePhases(EJECTION_CLIMB_PHASES, ruleset),
    startedAt: now,
    lastPhase: now,
    maneuverPhase: null,
    maneuverTurn: "",
    climbThisTurn: 0,
    descentThisTurn: 0,
    diveGainThisTurn: 0,
    vehicleUuid,
    seatId
  };
}

export function hangGliderLaunch({altitudeFeet, heading = 0, encounter, now}) {
  finite(altitudeFeet, "Launch height in feet", {min: 0});
  if (altitudeFeet < HANG_GLIDER_MIN_LAUNCH_FEET) {
    throw new Error(`A hang glider must launch from at least ${HANG_GLIDER_MIN_LAUNCH_FEET} feet (about 3.5 inches) high.`);
  }
  finite(heading, "Launch heading");
  finite(now, "Phase stamp", {min: 0, integer: true});
  return {
    active: true,
    encounter,
    mode: "glider",
    escapeMode: "glider",
    altitude: roundThousandth(altitudeFeet / 15),
    heading: ((heading % 360) + 360) % 360,
    speed: HANG_GLIDER_BASE_SPEED,
    handling: HANG_GLIDER_HC,
    diveRate: 0,
    stalled: false,
    controlLost: false,
    climbPhasesLeft: 0,
    startedAt: now,
    lastPhase: now,
    maneuverPhase: null,
    maneuverTurn: "",
    climbThisTurn: 0,
    descentThisTurn: 0,
    diveGainThisTurn: 0,
    vehicleUuid: "",
    seatId: ""
  };
}

// Target to-hit modifier for an occupant in active escape flight (Compendium p. 86).
export function escapeTargetModifier(actorOrSystem, state = null) {
  const flight = activeEscapeFlight(actorOrSystem, state);
  if (!flight) return 0;
  if (flight.mode === "climb") return EJECTION_CLIMB_TO_HIT_MOD;
  if (flight.mode === "parachute") return PARACHUTE_TO_HIT_MOD;
  return 0;
}

export function parachuteLandingDamage({die, priorLandings = 0}) {
  finite(die, "Parachute landing die", {min: 1, max: 6, integer: true});
  finite(priorLandings, "Prior successful parachute landings", {min: 0, integer: true});
  return Math.max(0, die + PARACHUTE_LANDING_BASE_MOD - priorLandings);
}

// A body suffering over 10 points of extra damage past 0 DP is unreadable by cloning services (p. 86).
export function memoryScanUnreadable(resultingHealth) {
  finite(resultingHealth, "Resulting health", {integer: true});
  return resultingHealth < -MEMORY_SCAN_EXTRA_DAMAGE_LIMIT;
}

export function advanceEscapeFlight(flight, {now, newTurn = false, ruleset = CLASSIC_RULESET}) {
  if (!flight?.active) return {flight: flight ?? {}, event: null};
  finite(now, "Phase stamp", {min: 0, integer: true});
  const perTurn = phasesPerTurn(ruleset);
  const climbRatePerPhase = EJECTION_CLIMB_RATE_INCHES * (5 / perTurn);
  const descentPerPhase = PARACHUTE_DESCENT_PER_TURN / perTurn;
  const elapsed = Math.max(0, now - (flight.lastPhase ?? now));
  const next = {...flight, lastPhase: now};
  if (next.mode === "climb") {
    const steps = Math.min(elapsed, next.climbPhasesLeft ?? 0);
    next.altitude = roundThousandth((next.altitude ?? 0) + steps * climbRatePerPhase);
    next.climbPhasesLeft = Math.max(0, (next.climbPhasesLeft ?? 0) - steps);
    if (next.climbPhasesLeft === 0) {
      if (next.escapeMode === "glider") {
        Object.assign(next, {mode: "glider", speed: HANG_GLIDER_BASE_SPEED, handling: HANG_GLIDER_HC, diveRate: 0, stalled: false, controlLost: false});
        return {flight: next, event: "transitionGlider"};
      }
      if (next.escapeMode === "parachute") {
        Object.assign(next, {mode: "parachute", speed: 0});
        return {flight: next, event: "transitionParachute"};
      }
      Object.assign(next, {active: false, mode: "landed", altitude: 0, speed: 0});
      return {flight: next, event: "freefallImpact"};
    }
    return {flight: next, event: null};
  }
  if (next.mode === "parachute") {
    next.altitude = roundThousandth(Math.max(0, (next.altitude ?? 0) - elapsed * descentPerPhase));
    if (next.altitude <= 0) {
      Object.assign(next, {active: false, mode: "landed", altitude: 0, speed: 0});
      return {flight: next, event: "parachuteLanding"};
    }
    return {flight: next, event: null};
  }
  if (next.mode === "glider" && newTurn) {
    next.handling = Math.min(HANG_GLIDER_HC, (next.handling ?? HANG_GLIDER_HC) + HANG_GLIDER_HC);
    next.climbThisTurn = 0;
    next.descentThisTurn = 0;
    next.diveGainThisTurn = 0;
  }
  return {flight: next, event: null};
}

// Hang glider movement & maneuvers (Compendium p. 86, referencing helicopter
// climb/dive & maneuvers on pp. 26-27):
// - Straight, Dive (D1 when moving >= 2" forward), Veer (D1-D3), Drift (D1 or D3).
// - Rotate and other helicopter/car maneuvers are refused.
// - Stalls at 15 mph or less; a stalled glider must immediately dive to regain safe speed.
// - Climbing requires a GM-declared updraft (max 0.5"/turn; sacrifices 0.5" forward per 0.25" climb).
export function planHangGliderMove(flight, {
  maneuver = "straight",
  difficulty = 0,
  altitudeChange = 0,
  updraft = 0,
  forwardDistance = 0,
  headingChange = 0,
  dive = false,
  now = null,
  turnKey = "",
  phase = null,
  ruleset = CLASSIC_RULESET
} = {}) {
  if (!flight?.active || flight.mode !== "glider") throw new Error("Character is not flying a hang glider.");
  if (now !== null && flight.maneuverPhase === now) {
    throw new Error("The hang glider has already maneuvered in this phase.");
  }
  if (maneuver === "rotate") throw new Error("Hang gliders cannot perform the Rotate maneuver.");
  if (!HANG_GLIDER_MANEUVERS.includes(maneuver)) {
    throw new Error("Hang gliders can perform straight flight, dives, Veer and Drift maneuvers only.");
  }
  const perTurn = phasesPerTurn(ruleset);
  finite(difficulty, "Maneuver difficulty", {min: 0, max: 3, integer: true});
  finite(altitudeChange, "Altitude change in inches", {min: -10, max: 0.5});
  nonnegative(updraft, "Updraft climb allowance");
  nonnegative(forwardDistance, "Forward distance");
  finite(headingChange, "Heading change");
  if (phase !== null) finite(phase, "Phase", {min: 1, max: perTurn, integer: true});

  const sameTurn = Boolean(turnKey) && flight.maneuverTurn === turnKey;
  let climbThisTurn = sameTurn ? (flight.climbThisTurn ?? 0) : 0;
  let descentThisTurn = sameTurn ? (flight.descentThisTurn ?? 0) : 0;
  let diveGainThisTurn = sameTurn ? (flight.diveGainThisTurn ?? 0) : 0;

  const currentSpeed = flight.speed ?? HANG_GLIDER_BASE_SPEED;
  if (dive === true && maneuver !== "dive") {
    throw new Error("Choose the Dive maneuver to dive.");
  }
  if (altitudeChange < -0.5 && maneuver !== "dive") {
    throw new Error("Descending more than 0.5 inches requires choosing the Dive maneuver.");
  }
  const isDive = maneuver === "dive";
  const currentlyStalled = Boolean(flight.stalled) || currentSpeed <= HANG_GLIDER_STALL_SPEED;
  if (currentlyStalled && !(isDive && altitudeChange < 0)) {
    throw new Error(`The hang glider has stalled at ${currentSpeed} mph and must immediately dive to regain safe speed.`);
  }

  let maneuverDifficulty = difficulty;
  if (maneuver === "straight") {
    if (headingChange !== 0) throw new Error("Straight flight cannot change heading; choose Veer to turn.");
    maneuverDifficulty = 0;
  } else if (maneuver === "dive") {
    if (altitudeChange >= 0) throw new Error("A dive must lose altitude.");
    if (headingChange !== 0) throw new Error("A dive cannot change heading; choose Veer to turn.");
    maneuverDifficulty = forwardDistance >= 2 ? 1 : 0;
  } else if (maneuver === "veer") {
    if (difficulty < 1 || difficulty > 3) throw new Error("A Veer maneuver has difficulty D1 to D3.");
    if (headingChange === 0) throw new Error("A Veer maneuver requires a non-zero heading change.");
    const maxAngle = difficulty * 15;
    if (Math.abs(headingChange) > maxAngle) {
      throw new Error(`A D${difficulty} Veer changes heading by at most ${maxAngle}° (requested ${Math.abs(headingChange)}°).`);
    }
  } else if (maneuver === "drift") {
    if (![1, 3].includes(difficulty)) throw new Error("A Drift maneuver has difficulty D1 (shift) or D3 (steep drift).");
    if (headingChange !== 0) throw new Error("A Drift maneuver shifts sideways without changing heading; choose Veer to turn.");
  }

  let nextSpeed = currentSpeed;
  let nextDiveRate = flight.diveRate ?? 0;
  let sacrificedForward = 0;
  let effectiveAltitudeChange = altitudeChange;

  if (altitudeChange > 0) {
    // Helicopter p. 26: pulling out of a dive offsets existing dive rate first
    // (1/2" forward per 1/4" pull-out = -5 mph dive speed, no updraft needed);
    // only leftover altitude gain climbs in a referee-declared updraft.
    if (nextDiveRate > 0) {
      const pullOutInches = Math.min(altitudeChange, (nextDiveRate / 5) * 0.25);
      const pullOutSteps = Math.min(2, Math.ceil((pullOutInches - 1e-9) / 0.25));
      const offset = Math.min(nextDiveRate, pullOutSteps * 5);
      nextDiveRate -= offset;
      nextSpeed = Math.max(0, nextSpeed - offset);
      sacrificedForward += pullOutSteps * 0.5;
      effectiveAltitudeChange = roundThousandth(Math.max(0, altitudeChange - pullOutSteps * 0.25));
    }
    if (effectiveAltitudeChange > 0) {
      if (updraft <= 0) throw new Error("A hang glider needs a referee-declared updraft to climb.");
      const maxClimbRemaining = Math.max(0, roundThousandth(Math.min(0.5, updraft) - climbThisTurn));
      if (effectiveAltitudeChange > maxClimbRemaining + 1e-9) {
        throw new Error(`A hang glider can climb at most ${maxClimbRemaining} more inches this turn in this updraft.`);
      }
      climbThisTurn = roundThousandth(climbThisTurn + effectiveAltitudeChange);
      sacrificedForward += effectiveAltitudeChange * 2;
    }
  } else if (altitudeChange === 0 && nextDiveRate > 0) {
    // Leveling off pulls out of an active dive (5 mph per move, sacrificing 0.5" forward).
    const offset = Math.min(nextDiveRate, 5);
    nextDiveRate -= offset;
    nextSpeed = Math.max(0, nextSpeed - offset);
    sacrificedForward = 0.5;
  } else if (altitudeChange < 0) {
    const drop = Math.abs(altitudeChange);
    if (isDive) {
      // Helicopter p. 26: every 1/2" altitude lost in a dive adds +5 mph immediately, up to +10 mph/turn acceleration.
      const diveRoom = Math.max(0, 10 - diveGainThisTurn);
      const diveGain = Math.min(diveRoom, Math.floor((drop + 1e-9) / 0.5) * 5);
      nextSpeed += diveGain;
      nextDiveRate += diveGain;
      diveGainThisTurn += diveGain;
    } else {
      // Regular gentle descent (Compendium p. 26): at most 0.5" per turn with no speed change or hazard.
      const descentRoom = Math.max(0, roundThousandth(0.5 - descentThisTurn));
      if (drop > descentRoom + 1e-9) {
        throw new Error(`Gentle descent is limited to 0.5 inches per turn (${descentRoom} inches left); declare a dive to descend faster.`);
      }
      descentThisTurn = roundThousandth(descentThisTurn + drop);
    }
  }

  const scheduleSpeed = Math.min(300, Math.max(0, Math.round(nextSpeed / 2.5) * 2.5));
  const schedule = isDeluxeRuleset(ruleset) ? deluxeSchedule(scheduleSpeed) : movementSchedule(scheduleSpeed);
  const phaseAllowance = phase !== null ? schedule[phase - 1] : Math.max(...schedule);
  if (forwardDistance > phaseAllowance + 1e-9) {
    throw new Error(
      phase !== null
        ? `Forward distance (${forwardDistance}") exceeds the glider's Phase ${phase} movement allowance (${phaseAllowance}" at ${nextSpeed} mph).`
        : `Forward distance (${forwardDistance}") exceeds the glider's per-phase movement allowance (${phaseAllowance}" at ${nextSpeed} mph).`
    );
  }

  const nextAltitude = roundThousandth(Math.max(0, (flight.altitude ?? 0) + effectiveAltitudeChange));
  const nextHeading = (((flight.heading ?? 0) + headingChange) % 360 + 360) % 360;
  const currentHandling = Math.max(-6, flight.handling ?? HANG_GLIDER_HC);
  const rawControl = controlRequirement({handling: currentHandling, speed: nextSpeed, difficulty: maneuverDifficulty});
  const nextHandling = rawControl.handling;
  const stalled = nextAltitude > 0 && nextSpeed <= HANG_GLIDER_STALL_SPEED;
  const control = {
    rollRequired: rawControl.target > 0,
    unavoidable: rawControl.target >= 7,
    target: rawControl.target,
    crashModifier: rawControl.crashModifier
  };
  const landed = nextAltitude <= 0;
  const crashLanding = landed && (currentlyStalled || Boolean(flight.controlLost) || nextDiveRate > 10);

  return {
    flight: {
      ...flight,
      active: !landed,
      mode: landed ? "landed" : "glider",
      altitude: nextAltitude,
      heading: nextHeading,
      speed: landed ? 0 : nextSpeed,
      handling: nextHandling,
      diveRate: landed ? 0 : nextDiveRate,
      stalled,
      controlLost: landed ? false : Boolean(flight.controlLost),
      ...(now !== null ? {maneuverPhase: now} : {}),
      ...(turnKey ? {maneuverTurn: turnKey} : {}),
      climbThisTurn: landed ? 0 : climbThisTurn,
      descentThisTurn: landed ? 0 : descentThisTurn,
      diveGainThisTurn: landed ? 0 : diveGainThisTurn
    },
    maneuverDifficulty,
    sacrificedForward,
    effectiveForward: roundThousandth(Math.max(0, forwardDistance - sacrificedForward)),
    control,
    landed,
    crashLanding
  };
}

// Compendium p. 86 & p. 73: a helicopter flying over a hang glider within the
// distance that would dispel a smoke cloud causes a D6 turbulence hazard.
// Directly below the helicopter, cloud dispersal distance is doubled (p. 73).
export function helicopterTurbulenceHazard({helicopterBody, heliPos, heliAltitude, gliderPos, gliderAltitude}) {
  finite(heliAltitude, "Helicopter altitude", {min: 0});
  finite(gliderAltitude, "Hang glider altitude", {min: 0});
  const base = HELICOPTER_CLOUD_DISPERSAL[helicopterBody] ?? 0;
  if (base <= 0 || heliAltitude <= gliderAltitude) {
    return {triggered: false, difficulty: 0, verticalSeparation: heliAltitude - gliderAltitude, horizontalDistance: 0};
  }
  const dx = (heliPos?.x ?? 0) - (gliderPos?.x ?? 0);
  const dy = (heliPos?.y ?? 0) - (gliderPos?.y ?? 0);
  const horizontalDistance = Math.hypot(dx, dy);
  const verticalSeparation = heliAltitude - gliderAltitude;
  const belowLimit = base * 2;
  const triggered = horizontalDistance <= base + 1e-9 && verticalSeparation <= belowLimit + 1e-9;
  return {
    triggered,
    difficulty: triggered ? HANG_GLIDER_TURBULENCE_HAZARD : 0,
    horizontalDistance,
    verticalSeparation,
    dispersalRange: belowLimit
  };
}

export function applyGliderHazard(flight, {difficulty}) {
  if (!flight?.active || flight.mode !== "glider") throw new Error("Character is not flying a hang glider.");
  finite(difficulty, "Hazard difficulty", {min: 1, max: 12, integer: true});
  const currentHandling = Math.max(-6, flight.handling ?? HANG_GLIDER_HC);
  const rawControl = controlRequirement({handling: currentHandling, speed: flight.speed ?? HANG_GLIDER_BASE_SPEED, difficulty});
  return {
    flight: {...flight, handling: rawControl.handling},
    control: {
      rollRequired: rawControl.target > 0,
      unavoidable: rawControl.target >= 7,
      target: rawControl.target,
      crashModifier: rawControl.crashModifier
    }
  };
}
