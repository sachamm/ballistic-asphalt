// SPDX-License-Identifier: GPL-3.0-only
import { phaseStamp } from "./hazards.mjs";
import { movementSchedule } from "./movement.mjs";
import { CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn, scalePhases, stampToTurnPhase as rulesetStampToTurnPhase } from "./ruleset.mjs";
import { choice, die, finite } from "./validation.mjs";
import { ramDice } from "./collision.mjs";

export const FEET_PER_INCH = 15;
export const LANDING_SLOPES = Object.freeze(["level", "downward", "upward"]);
export const FLIP_FACINGS = Object.freeze(["underbody", "front", "top", "back"]);
export const EDGE_DROP_KINDS = Object.freeze(["singleCorner", "side", "front", "rear"]);

// Classic pp. 15-16: airborne vehicles cannot change speed, maneuver, or start
// another jump, but weapons may still fire at -2.
export const AIRBORNE_RESTRICTIONS = Object.freeze({
  inFlight: true,
  canAccelerate: false,
  canDecelerate: false,
  canManeuver: false,
  canJump: false,
  canFire: true,
  fireModifier: -2
});

// Classic p. 16: quarter-inch through four-inch fall timing (in 1/5-turn phases)
// and collision damage expressions.
export const FALL_TABLE = Object.freeze([
  Object.freeze({ heightInches: 0.25, phases: 2, damage: "1d6-2" }),
  Object.freeze({ heightInches: 0.5, phases: 3, damage: "1d6-1" }),
  Object.freeze({ heightInches: 0.75, phases: 4, damage: "1d6-1" }),
  Object.freeze({ heightInches: 1, phases: 5, damage: "1d6" }),
  Object.freeze({ heightInches: 1.25, phases: 6, damage: "1d6" }),
  Object.freeze({ heightInches: 1.5, phases: 6, damage: "1d6" }),
  Object.freeze({ heightInches: 1.75, phases: 7, damage: "1d6" }),
  Object.freeze({ heightInches: 2, phases: 7, damage: "1d6" }),
  Object.freeze({ heightInches: 2.25, phases: 7, damage: "1d6" }),
  Object.freeze({ heightInches: 2.5, phases: 8, damage: "1d6" }),
  Object.freeze({ heightInches: 2.75, phases: 8, damage: "2d6" }),
  Object.freeze({ heightInches: 3, phases: 8, damage: "2d6" }),
  Object.freeze({ heightInches: 3.25, phases: 9, damage: "2d6" }),
  Object.freeze({ heightInches: 3.5, phases: 9, damage: "3d6" }),
  Object.freeze({ heightInches: 3.75, phases: 9, damage: "3d6" }),
  Object.freeze({ heightInches: 4, phases: 10, damage: "3d6" })
]);

function stampToTurnPhase(stamp, ruleset = CLASSIC_RULESET) {
  return rulesetStampToTurnPhase(stamp, ruleset);
}

export function countMovementPhases({ speed, departure, elapsedPhases, ruleset = departure?.rules?.ruleset ?? CLASSIC_RULESET }) {
  const maxSpeed = isDeluxeRuleset(ruleset) ? 400 : 300;
  const perTurn = phasesPerTurn(ruleset);
  finite(speed, "Speed", { min: 0, max: maxSpeed });
  finite(elapsedPhases, "Elapsed phases", { min: 0, integer: true });
  const schedule = movementSchedule(speed, { ruleset });
  const startStamp = phaseStamp(departure, perTurn);
  let count = 0;
  for (let offset = 0; offset < elapsedPhases; offset++) {
    if (schedule[(startStamp + offset) % perTurn] > 0) count++;
  }
  return count;
}

export function advancePhaseByDistance({ speed, departure, distanceInches, ruleset = departure?.rules?.ruleset ?? CLASSIC_RULESET }) {
  const maxSpeed = isDeluxeRuleset(ruleset) ? 400 : 300;
  const perTurn = phasesPerTurn(ruleset);
  finite(speed, "Speed", { min: 0, max: maxSpeed });
  finite(distanceInches, "Distance", { min: 0 });
  const schedule = movementSchedule(speed, { ruleset });
  const startStamp = phaseStamp(departure, perTurn);
  if (distanceInches === 0) {
    return {
      elapsedPhases: 0,
      traveledInches: 0,
      end: { turn: departure.turn, phase: departure.phase }
    };
  }
  const turnDistance = schedule.reduce((sum, step) => sum + step, 0);
  if (turnDistance <= 1e-8) {
    throw new RangeError("Speed has no forward movement to advance the requested distance.");
  }
  const fullTurns = Math.max(0, Math.floor((distanceInches - 1e-8) / turnDistance));
  let traveled = fullTurns * turnDistance;
  let elapsedPhases = fullTurns * perTurn;
  while (traveled === 0 || traveled + 1e-8 < distanceInches) {
    traveled += schedule[(startStamp + elapsedPhases) % perTurn];
    elapsedPhases++;
  }
  return {
    elapsedPhases,
    traveledInches: Math.round(traveled * 1e6) / 1e6,
    end: stampToTurnPhase(startStamp + elapsedPhases, ruleset)
  };
}

export function vehicleCorners({ family = "car", reversed = false } = {}) {
  choice(family, ["car", "cycle", "trike"], "vehicle family");
  if (typeof reversed !== "boolean") throw new TypeError("reversed must be a boolean.");
  if (family === "cycle") return ["front", "rear"];
  if (family === "trike") {
    return reversed
      ? ["front-left", "front-right", "rear"]
      : ["front", "rear-left", "rear-right"];
  }
  return ["front-left", "front-right", "rear-left", "rear-right"];
}

// The inclines that can launch a jump (Classic pp. 15-16, below). A ramp
// marker must be saved with one of them (Sacha, 2026-12-23, issue #207).
export const LAUNCH_ANGLES = Object.freeze({ min: 15, max: 45 });
export function launchAngleProblem(angle) {
  return Number.isFinite(angle) && angle >= LAUNCH_ANGLES.min && angle <= LAUNCH_ANGLES.max
    ? null
    : `A ramp marker's angle must be ${LAUNCH_ANGLES.min} to ${LAUNCH_ANGLES.max} degrees, the inclines that can launch a jump; ${angle} degrees cannot.`;
}

// Classic pp. 15-16: 20-40 deg ramps yield 15 ft per 10 mph above 20 mph;
// 15-19 deg and 41-45 deg halve that distance; other slopes do not launch.
export function jumpLaunch({ speed, angle }) {
  finite(speed, "Takeoff speed", { min: 0, max: 300 });
  finite(angle, "Takeoff angle", { min: 0, max: 90 });
  const angleBand = angle >= 20 && angle <= 40
    ? "optimal"
    : (angle >= 15 && angle < 20) || (angle > 40 && angle <= 45)
      ? "reduced"
      : "none";
  const factor = angleBand === "optimal" ? 1 : angleBand === "reduced" ? 0.5 : 0;
  if (factor === 0 || speed <= 20) {
    return { launches: false, angleBand, factor, speed, angle, feet: 0, inches: 0 };
  }
  const feet = ((speed - 20) / 10) * FEET_PER_INCH * factor;
  const inches = feet / FEET_PER_INCH;
  return { launches: true, angleBand, factor, speed, angle, feet, inches };
}

// Classic p. 16: D1 base landing hazard plus +1 per complete 30 ft of flight,
// modified by -1 on a downward landing slope or +1 on an upward slope.
export function jumpLandingDifficulty({ distanceFeet, slope = "level" }) {
  finite(distanceFeet, "Jump distance", { min: 0 });
  choice(slope, LANDING_SLOPES, "landing slope");
  const baseDifficulty = 1 + Math.floor(distanceFeet / 30);
  const slopeModifier = slope === "downward" ? -1 : slope === "upward" ? 1 : 0;
  const difficulty = Math.max(0, baseDifficulty + slopeModifier);
  return { baseDifficulty, slopeModifier, difficulty };
}

// Classic p. 16: check each non-solid intact tire with 1d6; 1-3 deals 1 DP.
export function jumpLanding({ distanceFeet, slope = "level", tires = [] }) {
  if (!Array.isArray(tires)) throw new TypeError("Tires must be an array.");
  const hazard = jumpLandingDifficulty({ distanceFeet, slope });
  const tireChecks = tires.map(tire => {
    if (!tire || typeof tire !== "object") {
      throw new TypeError("Each tire entry must be an object.");
    }
    if (tire.value !== undefined) {
      finite(tire.value, "Tire durability", { min: 0, integer: true });
    }
    for (const flag of ["solid", "wheelLost", "missing"]) {
      if (tire[flag] !== undefined && typeof tire[flag] !== "boolean") {
        throw new TypeError(`Tire ${flag} must be a boolean.`);
      }
    }
    const id = tire.id ?? null;
    const corner = tire.corner ?? null;
    if (tire.solid) {
      return { id, corner, eligible: false, exemptReason: "solid", roll: null, damage: 0 };
    }
    if (tire.wheelLost || tire.missing || tire.value === 0) {
      return { id, corner, eligible: false, exemptReason: "destroyed", roll: null, damage: 0 };
    }
    const roll = die(tire.roll);
    return { id, corner, eligible: true, exemptReason: null, roll, damage: roll <= 3 ? 1 : 0 };
  });
  const totalTireDamage = tireChecks.reduce((sum, entry) => sum + entry.damage, 0);
  return { ...hazard, tireChecks, totalTireDamage };
}

// The highest fall the system times and prices: 100 inches (1,500 feet at the
// usual scale), a landing speed of 220 mph. The GM resolves anything higher.
export const MAX_FALL_INCHES = 100;
export const FALL_HEIGHT_REFUSAL = `A fall height must be more than 0 and at most ${MAX_FALL_INCHES} inches; the GM resolves any other fall.`;
const EPSILON = 1e-9;

// Falls over 4 inches (Sacha, 2026-12-24: "falls over 4 inches scale in a
// similar way"; the formulas are the coordinator's reading). The printed damage
// is the ram damage at the landing speed, 22 x sqrt(height in inches) mph
// rounded down to 5 mph: this reproduces all 16 printed damage rows. The
// printed times fit round(4.841 x sqrt(height)) phases, apart from 1.25 and
// 1.75 inches, which print one phase longer.
export const fallLandingSpeed = heightInches => Math.floor(22 * Math.sqrt(heightInches) / 5 + EPSILON) * 5;
export const fallPhases = (heightInches, { ruleset = CLASSIC_RULESET } = {}) => scalePhases(Math.round(4.841 * Math.sqrt(heightInches)), ruleset);
export function fallDamage(heightInches) {
  const { count, modifier } = ramDice(fallLandingSpeed(heightInches));
  return `${count}d6${modifier ? modifier : ""}`;
}

// The timing and damage of a fall of `heightInches`, which is kept as entered.
// Up to 4 inches the printed row at or above the height applies (Sacha,
// 2026-12-24: "an in-between height uses the next row up"); anything under a
// quarter inch uses the quarter-inch row. Over 4 inches the height is rounded
// up to the next quarter inch and the formulas above apply. `tableHeightInches`
// is the height the numbers come from; `scaled` says they come from the formulas.
export function fallProfile(heightInches, { ruleset = CLASSIC_RULESET } = {}) {
  if (!Number.isFinite(heightInches) || heightInches <= 0 || heightInches > MAX_FALL_INCHES) throw new RangeError(FALL_HEIGHT_REFUSAL);
  const perTurn = phasesPerTurn(ruleset);
  const entry = heightInches <= 4
    ? (() => {
        const row = FALL_TABLE.find(r => r.heightInches >= heightInches - EPSILON);
        return { heightInches: row.heightInches, phases: scalePhases(row.phases, ruleset), damage: row.damage };
      })()
    : (height => ({ heightInches: height, phases: fallPhases(height, { ruleset }), damage: fallDamage(height) }))(Math.ceil(heightInches * 4 - EPSILON) / 4);
  return {
    heightInches,
    tableHeightInches: entry.heightInches,
    scaled: entry.heightInches > 4,
    phases: entry.phases,
    damage: entry.damage,
    turns: Math.floor(entry.phases / perTurn),
    remainderPhases: entry.phases % perTurn
  };
}

// Classic p. 16: count elapsed phases starting with the phase in which the
// vehicle completely leaves support; impact damage applies at the start of its
// first movement phase at or after landing.
export function fallPlan({ heightInches, speed, departure, ruleset = departure?.rules?.ruleset ?? CLASSIC_RULESET }) {
  const profile = fallProfile(heightInches, { ruleset });
  const maxSpeed = isDeluxeRuleset(ruleset) ? 400 : 300;
  const perTurn = phasesPerTurn(ruleset);
  finite(speed, "Speed", { min: 0, max: maxSpeed });
  const schedule = movementSchedule(speed, { ruleset });
  const startStamp = phaseStamp(departure, perTurn);
  const landingStamp = startStamp + profile.phases;
  const landing = stampToTurnPhase(landingStamp, ruleset);

  let forward = 0;
  let movementPhases = 0;
  for (let offset = 0; offset < profile.phases; offset++) {
    const step = schedule[(startStamp + offset) % perTurn];
    forward += step;
    if (step > 0) movementPhases++;
  }
  const forwardInches = Math.round(forward * 1e6) / 1e6;

  let impactStamp = landingStamp;
  if (speed > 0) {
    for (let offset = 0; offset < perTurn; offset++) {
      const candidate = landingStamp + offset;
      if (schedule[candidate % perTurn] > 0) {
        impactStamp = candidate;
        break;
      }
    }
  }

  return {
    ...profile,
    speed,
    departure: { turn: departure.turn, phase: departure.phase },
    landing,
    impactAssessment: stampToTurnPhase(impactStamp, ruleset),
    forwardInches,
    movementPhases,
    airborne: { ...AIRBORNE_RESTRICTIONS }
  };
}

// Classic p. 16: single-corner drop, side drop-off, and front/rear end drop-off.
export function edgeDropOutcome({
  kind,
  previouslySupported = true,
  controlSuccess,
  landingControlSuccess,
  fireRoll,
  movementPhases,
  elapsedPhases,
  speed,
  departure,
  initialFacing = "underbody"
}) {
  choice(kind, EDGE_DROP_KINDS, "edge drop kind");
  if (kind === "singleCorner") {
    if (typeof previouslySupported !== "boolean") {
      throw new TypeError("Single-corner edge drop requires a boolean previouslySupported flag.");
    }
    // Classic p. 16 & tires.mjs: losing all tires on a newly bare corner
    // reduces HC by 2, drops handling status to -6, and triggers a D6 hazard;
    // all temporary corner-drop penalties clear once the corner regains support.
    return {
      kind,
      fallsOverEdge: false,
      handlingClassPenalty: 2,
      handlingLost: previouslySupported,
      handlingStatus: previouslySupported ? -6 : null,
      hazardDifficulty: previouslySupported ? 6 : 0,
      temporary: true,
      clearsOnGroundReturn: true
    };
  }
  if (kind === "side") {
    if (typeof controlSuccess !== "boolean") {
      throw new TypeError("Side edge drop requires a boolean controlSuccess result.");
    }
    if (controlSuccess) {
      return {
        kind,
        fallsOverEdge: false,
        impactLocation: "underbody",
        decelerationPerTurn: 30,
        requiresRecovery: true
      };
    }
    if (typeof landingControlSuccess !== "boolean") {
      throw new TypeError("Failed side edge drop requires a boolean landingControlSuccess result.");
    }
    const roll = die(fireRoll);
    return {
      kind,
      fallsOverEdge: true,
      rollSidePerMovementPhase: true,
      handlingStatusOnLanding: -6,
      continuesRolling: !landingControlSuccess,
      stopsOnLanding: landingControlSuccess,
      catchesFire: roll >= 4
    };
  }

  let resolvedMovementPhases;
  if (movementPhases !== undefined) {
    resolvedMovementPhases = finite(movementPhases, "Movement phases", { min: 0, integer: true });
  } else if (speed !== undefined && departure !== undefined && elapsedPhases !== undefined) {
    resolvedMovementPhases = countMovementPhases({ speed, departure, elapsedPhases });
  } else {
    throw new TypeError("End edge drop requires movementPhases or speed, departure, and elapsedPhases.");
  }
  choice(initialFacing, FLIP_FACINGS, "initial facing");
  const startIndex = FLIP_FACINGS.indexOf(initialFacing);
  const direction = kind === "rear" ? -1 : 1;
  const landingFacing = FLIP_FACINGS[
    (((startIndex + direction * resolvedMovementPhases) % FLIP_FACINGS.length) + FLIP_FACINGS.length) % FLIP_FACINGS.length
  ];
  const settle = landingFacing === "front"
    ? { nextPhaseFacing: "top", secondaryLocation: "top", secondaryDamage: "1d6", secondaryDamagePerTire: false, postSettleMode: "roofSlide", decelerationPerTurn: 30 }
    : landingFacing === "back"
      ? { nextPhaseFacing: "underbody", secondaryLocation: "tires", secondaryDamage: "1d6", secondaryDamagePerTire: true, postSettleMode: "normalDriving", decelerationPerTurn: 0 }
      : landingFacing === "top"
        ? { nextPhaseFacing: null, secondaryLocation: null, secondaryDamage: "0", secondaryDamagePerTire: false, postSettleMode: "roofSlide", decelerationPerTurn: 30 }
        : { nextPhaseFacing: null, secondaryLocation: null, secondaryDamage: "0", secondaryDamagePerTire: false, postSettleMode: "normalDriving", decelerationPerTurn: 0 };
  return {
    kind,
    fallsOverEdge: true,
    flipsPerMovementPhase: 1,
    movementPhases: resolvedMovementPhases,
    landingFacing,
    ...settle
  };
}

// Classic p. 16: upward slopes use jump rules first; if no solid ground exists
// at the end of the jump arc, the vehicle falls from there.
export function planAirborneEvent({
  speed,
  takeoffAngle = 0,
  dropHeightInches = 0,
  landingSlope = "level",
  hasGroundAtJumpEnd = true,
  departure = null,
  ruleset = departure?.rules?.ruleset ?? CLASSIC_RULESET
}) {
  finite(dropHeightInches, "Fall height", { min: 0, max: MAX_FALL_INCHES });
  if (typeof hasGroundAtJumpEnd !== "boolean") {
    throw new TypeError("hasGroundAtJumpEnd must be a boolean.");
  }
  if (departure !== null) phaseStamp(departure, ruleset);
  const jump = jumpLaunch({ speed, angle: takeoffAngle });
  if (jump.launches) {
    if (hasGroundAtJumpEnd) {
      const jumpDetails = departure
        ? { ...jump, ...advancePhaseByDistance({ speed, departure, distanceInches: jump.inches, ruleset }) }
        : jump;
      return {
        mode: "jump",
        jump: jumpDetails,
        landing: jumpLandingDifficulty({ distanceFeet: jump.feet, slope: landingSlope }),
        fall: null,
        airborne: { ...AIRBORNE_RESTRICTIONS }
      };
    }
    if (departure) {
      const jumpTravel = advancePhaseByDistance({ speed, departure, distanceInches: jump.inches, ruleset });
      return {
        mode: "jumpThenFall",
        jump: { ...jump, ...jumpTravel },
        landing: null,
        fall: fallPlan({ heightInches: dropHeightInches, speed, departure: jumpTravel.end, ruleset }),
        airborne: { ...AIRBORNE_RESTRICTIONS }
      };
    }
    return {
      mode: "jumpThenFall",
      jump,
      landing: null,
      fall: fallProfile(dropHeightInches, { ruleset }),
      airborne: { ...AIRBORNE_RESTRICTIONS }
    };
  }
  if (dropHeightInches > 0) {
    const fall = departure
      ? fallPlan({ heightInches: dropHeightInches, speed, departure, ruleset })
      : fallProfile(dropHeightInches, { ruleset });
    return {
      mode: "fall",
      jump,
      landing: null,
      fall,
      airborne: { ...AIRBORNE_RESTRICTIONS }
    };
  }
  return {
    mode: "grounded",
    jump,
    landing: null,
    fall: null,
    airborne: null
  };
}
