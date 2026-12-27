// SPDX-License-Identifier: GPL-3.0-only
// Deterministic pure helpers for foam payloads, exposed riders, and
// grenade interactions with buildings and destructible scene objects.
// Performs no world writes; the scene workflows are in module/services.
import {choice, die, finite} from "./validation.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn} from "./ruleset.mjs";
import {GRENADE_BLASTS, grenadeBlastDamage} from "./grenade-payloads.mjs";
import {addPersonalEffects, concussionEffects, effectDurations, flashEffects, irritantEffects} from "./personal-effects.mjs";

export const FOAM_GRENADE = Object.freeze({
  fireRadius: 0.5,
  offensiveRadius: 0.5,
  areaSize: 1,
  extinguishThreshold: 1,
  visibilityPenalty: -2,
  visibilityTurns: 3
});

export const RIDER_KINDS = Object.freeze(["cycle", "openTop", "enclosedBreached", "enclosedIntact"]);
export const STRUCTURAL_BLAST_PAYLOADS = Object.freeze(["fragmentation", "thermal", "smokeFire", "closeDefense"]);
// The one test of whether a measured distance is within a blast radius. Scene
// distances carry floating-point error, so a target measured at exactly the
// radius may come out a hair over it; this tolerance keeps it in reach, and
// every reach and damage check uses the same predicate so they never disagree.
export const BLAST_REACH_TOLERANCE = 1e-8;
export const withinBlastReach = (distance, radius) => distance <= radius + BLAST_REACH_TOLERANCE;
export const GRENADE_INTERACTION_PAYLOADS = Object.freeze([
  ...Object.keys(GRENADE_BLASTS),
  "concussion",
  "flash",
  "irritant",
  "foam",
  "smoke",
  "paint",
  "inert"
]);

const COVER_KINDS = Object.freeze(["open", "solid", "opening"]);
const VISIBILITY_KINDS = Object.freeze(["clear", "blocked"]);
const FOAM_MODES = Object.freeze(["area", "interior", "offensive"]);

function validateBoolean(value, name) {
  return choice(value, [false, true], name);
}

function validateCollapseRolls(value, count) {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length !== count) {
    throw new RangeError(`Collapse rolls must be an array of ${count} d6 results.`);
  }
  const rolls = [];
  for (let i = 0; i < count; i += 1) {
    if (!Object.hasOwn(value, i)) {
      throw new RangeError(`Collapse roll at index ${i} is missing.`);
    }
    rolls.push(die(value[i]));
  }
  return rolls;
}

export function foamGrenadeEffect({
  mode = "area",
  distance = 0,
  firePresent = true,
  roll = null
} = {}) {
  choice(mode, FOAM_MODES, "foam grenade mode");
  finite(distance, "Foam distance", {min: 0});
  validateBoolean(firePresent, "foam fire presence");
  const actualRoll = roll == null ? null : die(roll);

  if (mode === "offensive") {
    const painted = distance <= FOAM_GRENADE.offensiveRadius;
    return {
      status: "resolved",
      mode,
      areaSize: 0,
      extinguished: false,
      scope: "none",
      suppressesBurningOil: false,
      painted,
      visibilityPenalty: painted ? FOAM_GRENADE.visibilityPenalty : 0,
      visibilityTurns: painted ? FOAM_GRENADE.visibilityTurns : 0,
      roll: null
    };
  }

  const inReach = mode === "interior" ? distance === 0 : distance <= FOAM_GRENADE.fireRadius;
  const areaSize = mode === "area" ? FOAM_GRENADE.areaSize : 0;

  if (!firePresent || !inReach) {
    return {
      status: "resolved",
      mode,
      areaSize,
      extinguished: false,
      scope: "none",
      suppressesBurningOil: false,
      painted: false,
      visibilityPenalty: 0,
      visibilityTurns: 0,
      roll: null
    };
  }

  if (actualRoll === null) {
    return {
      status: "needs-roll",
      mode,
      areaSize,
      formula: "1d6"
    };
  }

  const extinguished = actualRoll <= FOAM_GRENADE.extinguishThreshold;
  return {
    status: "resolved",
    mode,
    areaSize,
    extinguished,
    scope: extinguished ? (mode === "interior" ? "vehicle-interior" : "area") : "none",
    suppressesBurningOil: extinguished && mode === "area",
    painted: false,
    visibilityPenalty: 0,
    visibilityTurns: 0,
    roll: actualRoll
  };
}

export function riderExposureProfile(riderKind, {
  cover = "open",
  gasProtected = false,
  goggles = false,
  lineOfSight = "clear",
  smokeOrPaint = "clear"
} = {}) {
  choice(riderKind, RIDER_KINDS, "rider kind");
  choice(cover, COVER_KINDS, "rider cover");
  validateBoolean(gasProtected, "rider gas protection");
  validateBoolean(goggles, "rider goggles");
  choice(lineOfSight, VISIBILITY_KINDS, "rider line of sight");
  choice(smokeOrPaint, VISIBILITY_KINDS, "rider smoke or paint");

  if (riderKind === "enclosedIntact") {
    return {
      riderKind,
      exposedToBlast: false,
      concussionCover: "intactVehicle",
      concussionInjuryExposed: false,
      gasExposed: false,
      // Sacha (2026-12-24, Q3): a flash blinds people inside cars through the windows.
      flashExposed: lineOfSight === "clear" && smokeOrPaint === "clear",
      goggles
    };
  }

  if (riderKind === "enclosedBreached") {
    const concussionCover = cover === "solid" ? "solid" : "opening";
    return {
      riderKind,
      exposedToBlast: false,
      concussionCover,
      concussionInjuryExposed: false,
      // Sacha (2026-12-24, Q4): people inside cars are safe from tear gas, breached armor or not.
      gasExposed: false,
      flashExposed: lineOfSight === "clear" && smokeOrPaint === "clear",
      goggles
    };
  }

  return {
    riderKind,
    exposedToBlast: cover !== "solid",
    concussionCover: cover,
    concussionInjuryExposed: cover !== "solid",
    gasExposed: !gasProtected,
    flashExposed: lineOfSight === "clear" && smokeOrPaint === "clear",
    goggles
  };
}

export function exposedRiderGrenadeEffect({
  payload,
  riderKind,
  distance,
  roll = null,
  cover = "open",
  night = false,
  goggles = false,
  lineOfSight = "clear",
  smokeOrPaint = "clear",
  gasProtected = false,
  phase = 1,
  phaseOffset = 0,
  currentEffects = {},
  ruleset = CLASSIC_RULESET
} = {}) {
  choice(payload, GRENADE_INTERACTION_PAYLOADS, "grenade payload");
  const profile = riderExposureProfile(riderKind, {cover, gasProtected, goggles, lineOfSight, smokeOrPaint});
  finite(distance, "Rider distance", {min: 0});
  validateBoolean(night, "night condition");
  const perTurn = phasesPerTurn(ruleset);
  finite(phase, "Exposure phase", {min: 1, max: perTurn, integer: true});
  finite(phaseOffset, "Effect phase offset", {min: 0, max: 1, integer: true});
  const actualRoll = roll == null ? null : die(roll);
  const baselineEffects = effectDurations(currentEffects);

  if (payload in GRENADE_BLASTS) {
    const blast = GRENADE_BLASTS[payload];
    if ((riderKind === "cycle" && !CYCLE_RIDER_BLAST_PAYLOADS.includes(payload)) || !profile.exposedToBlast || !withinBlastReach(distance, blast.personRadius)) {
      return {
        status: "resolved",
        payload,
        riderKind,
        damage: 0,
        effects: baselineEffects,
        fireModifier: 0,
        burnDuration: 0,
        roll: null
      };
    }
    if (actualRoll === null) {
      return {status: "needs-roll", payload, riderKind, formula: "1d6"};
    }
    return {
      status: "resolved",
      payload,
      riderKind,
      damage: grenadeBlastDamage(payload, actualRoll, "person"),
      effects: baselineEffects,
      fireModifier: blast.fireModifier ?? 0,
      burnDuration: blast.burnDuration ?? 0,
      roll: actualRoll
    };
  }

  if (payload === "concussion") {
    if (distance > 2 || (!isDeluxeRuleset(ruleset) && profile.concussionCover === "intactVehicle")) {
      return {
        status: "resolved",
        payload,
        riderKind,
        damage: 0,
        effects: baselineEffects,
        roll: null
      };
    }
    const incomingDamage = distance <= 1 && profile.concussionInjuryExposed ? 1 : 0;
    if (actualRoll === null) {
      return {status: "needs-roll", payload, riderKind, incomingDamage, formula: "1d6"};
    }
    const added = concussionEffects(actualRoll, profile.concussionCover, {ruleset});
    return {
      status: "resolved",
      payload,
      riderKind,
      damage: incomingDamage,
      effects: addPersonalEffects(baselineEffects, added, {phaseOffset}),
      roll: actualRoll
    };
  }

  if (payload === "flash") {
    const blinded = distance <= 2 && night && profile.flashExposed;
    const added = flashEffects({night: blinded, goggles: profile.goggles, ruleset});
    return {
      status: "resolved",
      payload,
      riderKind,
      damage: 0,
      effects: addPersonalEffects(baselineEffects, added, {phaseOffset}),
      roll: null
    };
  }

  if (payload === "irritant") {
    if (distance > 0.5 || !profile.gasExposed) {
      return {
        status: "resolved",
        payload,
        riderKind,
        damage: 0,
        effects: baselineEffects,
        roll: null
      };
    }
    if (actualRoll === null) {
      return {status: "needs-roll", payload, riderKind, formula: "1d6"};
    }
    const added = irritantEffects(actualRoll, {phase, protectedFromGas: false, ruleset});
    return {
      status: "resolved",
      payload,
      riderKind,
      damage: 0,
      effects: addPersonalEffects(baselineEffects, added, {phaseOffset}),
      roll: actualRoll
    };
  }

  return {
    status: "resolved",
    payload,
    riderKind,
    damage: 0,
    effects: baselineEffects,
    roll: null
  };
}

export function buildingGrenadeInteraction({
  payload,
  distance,
  wallDp,
  breaches = 0,
  collapseAt = null,
  sharedWall = false,
  roll = null,
  collapseRolls = null
} = {}) {
  choice(payload, GRENADE_INTERACTION_PAYLOADS, "grenade payload");
  finite(distance, "Building distance", {min: 0});
  finite(wallDp, "Wall DP", {min: 1, integer: true});
  finite(breaches, "Existing wall breaches", {min: 0, integer: true});
  if (collapseAt !== null) finite(collapseAt, "Building collapse breach threshold", {min: 1, integer: true});
  validateBoolean(sharedWall, "shared wall flag");
  const actualRoll = roll == null ? null : die(roll);
  const actualCollapseRolls = validateCollapseRolls(collapseRolls, wallDp);

  const coverBefore = breaches > 0 ? "opening" : "solid";
  const wasCollapsed = collapseAt !== null && breaches >= collapseAt;
  const structural = STRUCTURAL_BLAST_PAYLOADS.includes(payload);
  const profile = structural ? GRENADE_BLASTS[payload] : null;

  if (!structural || !withinBlastReach(distance, profile.vehicleRadius)) {
    return {
      status: "resolved",
      payload,
      damage: 0,
      breached: false,
      breachesAfter: breaches,
      coverBefore,
      coverAfter: coverBefore,
      coverLost: false,
      vehiclePassable: breaches >= 2,
      collapsed: wasCollapsed,
      collapseFormula: null,
      collapseDamage: 0,
      collapseRolls: null,
      sharedWallBreached: false,
      adjacentCollapsed: false,
      fireModifier: 0,
      burnDuration: 0,
      roll: null
    };
  }

  if (actualRoll === null) {
    return {status: "needs-roll", payload, formula: "1d6"};
  }

  const damage = grenadeBlastDamage(payload, actualRoll, "vehicle");
  const breached = damage >= wallDp;
  const breachesAfter = breaches + (breached ? 1 : 0);
  const coverAfter = breachesAfter > 0 ? "opening" : "solid";
  const collapsed = collapseAt !== null && breachesAfter >= collapseAt;
  const newlyCollapsed = !wasCollapsed && collapsed;
  const collapseFormula = newlyCollapsed ? `${wallDp}d6` : null;

  if (newlyCollapsed && actualCollapseRolls === null) {
    return {
      status: "needs-collapse-roll",
      payload,
      damage,
      breached,
      breachesAfter,
      coverBefore,
      coverAfter,
      coverLost: coverBefore === "solid" && coverAfter !== "solid",
      vehiclePassable: breachesAfter >= 2,
      collapsed: true,
      collapseFormula,
      collapseDamage: null,
      collapseRolls: null,
      sharedWallBreached: Boolean(sharedWall && breached),
      adjacentCollapsed: false,
      fireModifier: profile.fireModifier ?? 0,
      burnDuration: profile.burnDuration ?? 0,
      roll: actualRoll
    };
  }

  const collapseDamage = newlyCollapsed
    ? actualCollapseRolls.reduce((sum, value) => sum + value, 0)
    : 0;

  return {
    status: "resolved",
    payload,
    damage,
    breached,
    breachesAfter,
    coverBefore,
    coverAfter,
    coverLost: coverBefore === "solid" && coverAfter !== "solid",
    vehiclePassable: breachesAfter >= 2,
    collapsed,
    collapseFormula,
    collapseDamage,
    collapseRolls: newlyCollapsed ? [...actualCollapseRolls] : null,
    sharedWallBreached: Boolean(sharedWall && breached),
    adjacentCollapsed: false,
    fireModifier: profile.fireModifier ?? 0,
    burnDuration: profile.burnDuration ?? 0,
    roll: actualRoll
  };
}

export function destructibleObjectGrenadeDamage({
  payload,
  distance,
  dp,
  maxDp = dp,
  cover = "solid",
  roll = null
} = {}) {
  choice(payload, GRENADE_INTERACTION_PAYLOADS, "grenade payload");
  finite(distance, "Object distance", {min: 0});
  finite(dp, "Object DP", {min: 0, integer: true});
  finite(maxDp, "Object max DP", {min: dp, integer: true});
  choice(cover, COVER_KINDS, "object cover");
  const actualRoll = roll == null ? null : die(roll);

  const structural = STRUCTURAL_BLAST_PAYLOADS.includes(payload);
  const profile = structural ? GRENADE_BLASTS[payload] : null;

  if (dp === 0) {
    return {
      status: "resolved",
      payload,
      damage: 0,
      remainingDp: 0,
      maxDp,
      destroyed: true,
      coverBefore: "open",
      coverAfter: "open",
      coverLost: false,
      fireModifier: 0,
      burnDuration: 0,
      roll: null
    };
  }

  if (!structural || !withinBlastReach(distance, profile.vehicleRadius)) {
    return {
      status: "resolved",
      payload,
      damage: 0,
      remainingDp: dp,
      maxDp,
      destroyed: false,
      coverBefore: cover,
      coverAfter: cover,
      coverLost: false,
      fireModifier: 0,
      burnDuration: 0,
      roll: null
    };
  }

  if (actualRoll === null) {
    return {status: "needs-roll", payload, formula: "1d6"};
  }

  const damage = grenadeBlastDamage(payload, actualRoll, "vehicle");
  const remainingDp = Math.max(0, dp - damage);
  const destroyed = remainingDp === 0;
  const coverAfter = destroyed ? "open" : cover;

  return {
    status: "resolved",
    payload,
    damage,
    remainingDp,
    maxDp,
    destroyed,
    coverBefore: cover,
    coverAfter,
    coverLost: destroyed && cover !== "open",
    fireModifier: profile.fireModifier ?? 0,
    burnDuration: profile.burnDuration ?? 0,
    roll: actualRoll
  };
}

// Classic 2014 p. 36 names "exposed cyclists" as victims of the flechette
// (needles) blast. The other blasts give no separate rider hit in addition
// to their vehicle hit (standing interpretation, 2026-12-25).
// Concussion also names exposed cyclists; module/services/grenades.mjs
// applies it to riders on its own path (#19), not through this list.
export const CYCLE_RIDER_BLAST_PAYLOADS = Object.freeze(["needles"]);
const VEHICLE_FAMILIES = Object.freeze(["car", "cycle", "trike"]);

function validateRiderIds(value) {
  if (!Array.isArray(value)) throw new RangeError("Cycle riders must be an array of actor UUIDs.");
  const seen = new Set();
  for (const id of value) {
    if (typeof id !== "string" || !id) throw new RangeError("Each cycle rider must be a non-empty actor UUID.");
    if (seen.has(id)) throw new RangeError(`Cycle rider ${id} is listed more than once.`);
    seen.add(id);
  }
  return [...value];
}

// Plans the personal damage one blast deals to the riders of one cycle.
// `distance` is measured from the blast point to the cycle counter and
// `covered` reports an intact wall or vehicle between them (Classic p. 28).
// All inputs are validated before any result is returned, so callers can
// collect every plan before queueing a single hit.
export function cycleRiderBlastPlan({
  payload,
  family,
  distance,
  covered = false,
  riders = [],
  roll = null
} = {}) {
  choice(payload, GRENADE_INTERACTION_PAYLOADS, "grenade payload");
  choice(family, VEHICLE_FAMILIES, "vehicle family");
  finite(distance, "Cycle distance", {min: 0});
  validateBoolean(covered, "cycle cover flag");
  const riderIds = validateRiderIds(riders);
  const actualRoll = roll == null ? null : die(roll);

  if (family !== "cycle" || !CYCLE_RIDER_BLAST_PAYLOADS.includes(payload) || riderIds.length === 0) {
    return {status: "resolved", payload, damage: 0, hits: [], roll: null};
  }
  // Match the 1e-8 reach tolerance used for the other blast targets.
  const reach = GRENADE_BLASTS[payload].personRadius;
  const effect = exposedRiderGrenadeEffect({
    payload,
    riderKind: "cycle",
    distance: Math.abs(distance - reach) <= 1e-8 ? reach : distance,
    cover: covered ? "solid" : "open",
    roll: actualRoll
  });
  if (effect.status === "needs-roll") {
    return {status: "needs-roll", payload, formula: effect.formula};
  }
  return {
    status: "resolved",
    payload,
    damage: effect.damage,
    hits: effect.damage > 0 ? riderIds.map(rider => ({rider, damage: effect.damage})) : [],
    roll: effect.roll
  };
}
