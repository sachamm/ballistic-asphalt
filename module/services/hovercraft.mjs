// SPDX-License-Identifier: GPL-3.0-only
// Hovercraft in play (issue #28 Track C; Compendium 1990 pp. 12, 19-23, 69-71).
// Persists hovercraft vector, fan, skirt, stabilizer and plenum state under `system.turnState.hover`
// using read-back confirmed writes.
import {
  HOVER_BODIES, HOVER_NATURAL_DECELERATION, HOVER_SKIRTS, VERTICAL_STABILIZER,
  isHoverBody, isOversizedHover, hoverSkirtPositions, hoverFanDamage, hoverPlenumStatus,
  hoverManeuverLimit, hoverVectorAccelerate, hoverEmergencyBrake, hoverCrashResult, hoverTurretRearBlocked
} from "../rules/hovercraft.mjs";
import {normalizeAngle} from "../rules/geometry.mjs";
import {controlRequirement, controlCheck} from "../rules/handling.mjs";
import {conscious, controlsAvailable} from "../rules/personal-effects.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {choice, finite, nonnegative} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);

export const HOVER_ACTIONS = Object.freeze([
  "hoverVectorAccelerate",
  "hoverRotate",
  "hoverEmergencyBrake",
  "hoverDamagePart",
  "hoverCrash"
]);

function requireHoverVehicle(actor) {
  if (actor?.type !== "vehicle") throw new Error("This hovercraft action requires a vehicle.");
  if (!isHoverBody(actor.system.design?.body)) throw new Error("This action applies only to hovercraft.");
}

function initialSkirts(design) {
  const body = design.body;
  const table = HOVER_SKIRTS[body];
  const baseType = design.skirtType ?? "standard";
  const out = {};
  for (const pos of hoverSkirtPositions(body)) {
    const type = design.skirts?.[pos] ?? baseType;
    const dp = (table[type] ?? table.standard)[2];
    out[pos] = {value: dp, max: dp};
  }
  return out;
}

export function hoverStateOf(actor) {
  const design = actor.system.design ?? {};
  const saved = actor.system.turnState?.hover;
  const base = saved && typeof saved === "object" ? structuredClone(saved) : {};
  const totalFans = Number(design.thrustFans ?? 3);
  const fanDP = HOVER_BODIES[design.body]?.[8] ?? 4;
  if (!base.skirts || typeof base.skirts !== "object") base.skirts = initialSkirts(design);
  if (!Array.isArray(base.thrustFanDPs)) base.thrustFanDPs = Array.from({length: totalFans}, () => fanDP);
  if (base.liftFanDP === undefined) base.liftFanDP = fanDP;
  if (base.thrustFansAlive === undefined) base.thrustFansAlive = base.thrustFanDPs.filter(dp => dp > 0).length;
  if (base.liftFanAlive === undefined) base.liftFanAlive = base.liftFanDP > 0;
  if (base.plenumCollapsed === undefined) base.plenumCollapsed = false;
  if (base.spinout === undefined) base.spinout = false;
  if (base.stabilizerDestroyed === undefined) base.stabilizerDestroyed = false;
  if (base.fanHcPenalty === undefined) base.fanHcPenalty = 0;
  if (base.skirtHcPenalty === undefined) base.skirtHcPenalty = 0;
  return base;
}

export function intactSkirtPositions(hover, body) {
  return hoverSkirtPositions(body).filter(pos => (hover.skirts?.[pos]?.value ?? 0) > 0);
}

// Preserves persistent hovercraft state across encounter restarts while resetting per-turn thrust tracking.
export function preserveHoverState(hover) {
  if (!hover || typeof hover !== "object") return {};
  const copy = structuredClone(hover);
  delete copy.thrustUsedTurn;
  return copy;
}

// Whether this hovercraft's vertical stabilizer is installed, intact and active at current speed (pp. 20, 71).
export function hoverStabilizerActive(system) {
  const design = system?.design;
  if (!isHoverBody(design?.body) || !design.verticalStabilizer) return false;
  const hover = system?.turnState?.hover;
  if (hover?.stabilizerDestroyed) return false;
  const topFace = isOversizedHover(design.body) ? "topBack" : "top";
  const topArmor = system.armor?.[topFace];
  if (topArmor && ((topArmor.max ?? 0) + (topArmor.metalMax ?? 0) > 0) && (topArmor.value ?? 0) === 0 && (topArmor.metal ?? 0) === 0) {
    return false;
  }
  return Math.abs(system.speed ?? 0) >= VERTICAL_STABILIZER.minSpeed;
}

// Maneuver difficulty reduction (-1) granted by an intact vertical stabilizer at 60+ mph (pp. 20, 71).
export function hoverManeuverModifier(actor) {
  if (!isHoverBody(actor?.system?.design?.body)) return 0;
  return hoverStabilizerActive(actor.system) ? -VERTICAL_STABILIZER.maneuverReduction : 0;
}

// Refusal reason when hovercraft state blocks powered acceleration (pp. 12, 70).
export function hoverAccelerationRefusal(system) {
  if (!isHoverBody(system?.design?.body)) return "";
  const hover = system?.turnState?.hover;
  if (!hover || typeof hover !== "object") return "";
  if (hover.plenumCollapsed) return "The hovercraft's plenum chamber has collapsed; it skids on the ground and cannot accelerate.";
  if (hover.thrustFansAlive !== undefined && hover.thrustFansAlive <= 0) return "All thrust fans are destroyed; this hovercraft cannot accelerate or maneuver.";
  if (hover.spinout) return "This hovercraft is spinning out and cannot accelerate until it stops.";
  return "";
}

export function hoverHandlingPenalty(system) {
  if (!isHoverBody(system?.design?.body)) return 0;
  const hover = system?.turnState?.hover;
  if (!hover || typeof hover !== "object") return 0;
  return (hover.fanHcPenalty ?? 0) + (hover.skirtHcPenalty ?? 0);
}

// Summary object for record-sheet display.
export function hoverSheetStatus(system) {
  const design = system?.design;
  if (!isHoverBody(design?.body)) return null;
  const hover = system?.turnState?.hover ?? {};
  const totalFans = Number(design.thrustFans ?? 3);
  const skirts = hover.skirts && typeof hover.skirts === "object" ? hover.skirts : initialSkirts(design);
  return {
    vectorHeading: hover.vectorHeading ?? 0,
    thrustFansAlive: hover.thrustFansAlive ?? totalFans,
    thrustFansTotal: totalFans,
    liftFanAlive: hover.liftFanAlive !== false,
    plenumCollapsed: Boolean(hover.plenumCollapsed),
    spinout: Boolean(hover.spinout),
    verticalStabilizer: Boolean(design.verticalStabilizer),
    verticalStabilizerActive: hoverStabilizerActive(system),
    rearTurretBlocked: hoverTurretRearBlocked(totalFans),
    skirts
  };
}

export function applySkirtDamage(hover, body, positions, amount) {
  let newlyDestroyed = 0;
  for (const pos of positions) {
    if (!hover.skirts[pos]) continue;
    const before = hover.skirts[pos].value ?? 0;
    const after = Math.max(0, before - amount);
    hover.skirts[pos].value = after;
    if (before > 0 && after === 0) newlyDestroyed++;
  }
  const status = hoverPlenumStatus({body, liftFanAlive: hover.liftFanAlive, intactSkirts: intactSkirtPositions(hover, body)});
  const prevPenalty = hover.skirtHcPenalty ?? 0;
  const hcDelta = status.hcPenalty - prevPenalty;
  hover.skirtHcPenalty = status.hcPenalty;
  if (status.collapsed) hover.plenumCollapsed = true;
  return {newlyDestroyed, status, hcDelta};
}

function adjacentSkirts(body, trailing) {
  if (isOversizedHover(body)) {
    return {
      rear: ["rear", "leftBack", "rightBack"],
      front: ["front", "left", "right"],
      left: ["left", "front", "leftBack"],
      leftBack: ["leftBack", "left", "rear"],
      right: ["right", "front", "rightBack"],
      rightBack: ["rightBack", "right", "rear"]
    }[trailing];
  }
  return {
    rear: ["rear", "left", "right"],
    front: ["front", "left", "right"],
    left: ["left", "front", "rear"],
    right: ["right", "front", "rear"]
  }[trailing];
}

function applyUnderbodyDamage(actor, amount) {
  const ub = actor.system.armor?.underbody;
  if (!ub || amount <= 0) return {patch: {}, expected: null};
  let left = amount;
  let plastic = ub.value ?? 0;
  let metal = ub.metal ?? 0;
  const pHit = Math.min(plastic, left);
  plastic -= pHit;
  left -= pHit;
  const mHit = Math.min(metal, left);
  metal -= mHit;
  return {
    patch: {"system.armor.underbody.value": plastic, "system.armor.underbody.metal": metal},
    expected: {value: plastic, metal}
  };
}

async function resolveHoverControl({speed, handling, difficulty, skill = 0, roll, hover, ruleset}) {
  if (difficulty <= 0) return {handling, crash: null, note: ""};
  const req = controlRequirement({speed, handling, difficulty, ruleset});
  let success = true;
  let controlRoll = null;
  if (req.target >= 7) {
    success = false;
  } else if (req.target > 0) {
    controlRoll = (await roll("1d6")).total;
    success = controlCheck({speed, handling, difficulty, roll: controlRoll, ruleset}).success;
  }
  if (success) {
    return {
      handling: req.handling,
      crash: null,
      note: req.target > 0 ? `; control 1d6=${controlRoll} vs ${req.target} passed` : ""
    };
  }
  const dice = (await roll("2d6")).total;
  const crash = hoverCrashResult({dice, speed, difficulty, skill});
  if (crash.kind === "spinout") hover.spinout = true;
  if (crash.plenumCollapsed) hover.plenumCollapsed = true;
  const nextHandling = crash.kind === "spinout" || crash.plenumCollapsed ? -6 : req.handling;
  return {
    handling: nextHandling,
    crash,
    note: `; control ${req.target >= 7 ? "auto-fail" : `1d6=${controlRoll} vs ${req.target} failed`} -> Crash Table 6 (2d6=${dice}, total ${crash.total}: ${crash.kind})`
  };
}

export async function hoverAction(actor, action, payload, state, user, deps) {
  requireHoverVehicle(actor);
  const body = actor.system.design.body;

  if (action === "hoverDamagePart" || action === "hoverCrash") {
    deps.requireGM(user);
    deps.requireEncounter(actor, state);
  } else {
    deps.owned(actor, user);
    deps.requireEncounter(actor, state);
  }

  const hover = hoverStateOf(actor), ruleset = activeRuleset(state);
  const activeToken = deps.counter ? deps.counter(actor) : null;
  const tokenRotation = activeToken ? normalizeAngle(activeToken.toObject?.(true)?.rotation ?? activeToken.rotation ?? 0) : null;

  if (action === "hoverVectorAccelerate") {
    if (state.movementStarted) throw new Error("Change speed before movement starts in this phase.");
    const refusal = hoverAccelerationRefusal(actor.system);
    if (refusal) throw new Error(refusal);
    const key = deps.turnKey(state);
    if (isDeluxeRuleset(ruleset) && state.accStage?.revealedTurn === key) throw new Error("Turn speeds have already been revealed for this turn.");
    if (hover.thrustUsedTurn === key || actor.system.turnState?.speedChangedTurn === key) {
      throw new Error("Hovercraft speed or vector thrust can only be changed once per turn.");
    }
    const controller = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(controller.system) || !controlsAvailable(controller.system)) throw new Error("This pilot cannot control the hovercraft.");
    const accel = nonnegative(payload.acceleration ?? actor.system.acceleration ?? 0, "Acceleration");
    if (accel <= 0) {
      throw new Error("Choose a positive acceleration value for hovercraft thrust (skip thrust to coast at -5 mph at turn end).");
    }
    const motiveErr = deps.motiveCheck ? deps.motiveCheck(actor) : (
      actor.system.ignition?.running === false || !installedWorking(actor.items?.contents ?? [], "plant")
        ? "Acceleration requires a running operational power unit with fuel remaining."
        : ""
    );
    if (motiveErr) throw new Error(motiveErr);
    const maxAccel = actor.system.acceleration ?? 0;
    if (accel > maxAccel) throw new Error(`Acceleration (${accel} mph) exceeds this hovercraft's acceleration of ${maxAccel} mph.`);

    const gm = Boolean(user?.isGM);
    if (!gm && (payload.facing !== undefined || payload.vectorHeading !== undefined || payload.thrustHeading !== undefined)) {
      throw new Error("Only the GM may override stored hovercraft facing or vector heading.");
    }
    const rawSpeed = actor.system.speed ?? 0;
    const currentSpeed = Math.abs(rawSpeed);
    const facing = gm && payload.facing !== undefined
      ? normalizeAngle(finite(payload.facing, "Facing"))
      : (tokenRotation ?? normalizeAngle(hover.facing ?? hover.vectorHeading ?? 0));
    const baseVector = normalizeAngle(hover.vectorHeading ?? facing);
    const defaultVector = rawSpeed < 0 ? normalizeAngle(baseVector + 180) : baseVector;
    const vectorHeading = gm && payload.vectorHeading !== undefined
      ? normalizeAngle(finite(payload.vectorHeading, "Vector heading"))
      : defaultVector;
    const thrustHeading = gm && payload.thrustHeading !== undefined
      ? normalizeAngle(finite(payload.thrustHeading, "Thrust heading"))
      : normalizeAngle(payload.reverse ? facing + 180 : facing);

    const res = hoverVectorAccelerate({
      currentSpeed,
      vectorHeading,
      thrustHeading,
      acceleration: accel,
      gradualAccumulated: hover.gradualAccumulated ?? 0,
      gradualOriginalSpeed: hover.gradualOriginalSpeed ?? null
    });
    const topSpeed = actor.system.topSpeed ?? 0;
    const clampedSpeed = res.newSpeed > currentSpeed && topSpeed > 0 ? Math.min(topSpeed, res.newSpeed) : res.newSpeed;
    const finalSpeed = clampedSpeed === 0 ? 0 : clampedSpeed;
    const next = {
      ...hover,
      facing,
      vectorHeading: res.newVectorHeading,
      gradualAccumulated: res.gradualAccumulated,
      gradualOriginalSpeed: res.gradualOriginalSpeed,
      thrustUsedTurn: key
    };
    const skill = deps.pilotSkill ? deps.pilotSkill(actor, controller) : 0;
    const ctrl = await resolveHoverControl({
      speed: finalSpeed,
      handling: actor.system.handling ?? 0,
      difficulty: res.hazard,
      skill,
      roll: deps.roll,
      hover: next,
      ruleset
    });
    const patch = {
      "system.turnState.hover": replace(next),
      "system.turnState.speedChangedTurn": key,
      "system.speed": finalSpeed,
      ...(res.hazard > 0 || ctrl.crash ? {"system.handling": ctrl.handling} : {}),
      ...(ctrl.crash ? {
        "system.turnState.firePenalty": ctrl.crash.firePenalty,
        "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
      } : {})
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.hover ?? null, next)
        && actor.system.turnState?.speedChangedTurn === key
        && (actor.system.speed ?? 0) === finalSpeed
        && (actor.system.handling ?? 0) === ctrl.handling
        && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
    );
    if (!saved.saved) throw new Error(`${actor.name}: hovercraft vector acceleration was not saved.`);
    return `${actor.name}: ${res.category} thrust (${accel} mph at ${thrustHeading}°) -> speed ${finalSpeed} mph, vector ${res.newVectorHeading}°${res.hazard > 0 ? ` (D${res.hazard} side-thrust hazard; handling ${ctrl.handling}${ctrl.note})` : ""}.`;
  }

  if (action === "hoverRotate") {
    const refusal = hoverAccelerationRefusal(actor.system);
    if (refusal) throw new Error(refusal);
    const controller = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(controller.system) || !controlsAvailable(controller.system)) throw new Error("This pilot cannot control the hovercraft.");
    const angle = finite(payload.angle, "Rotation angle", {min: -90, max: 90});
    if (angle === 0) throw new Error("Choose a non-zero rotation angle between -90° and 90°.");
    const gm = Boolean(user?.isGM);
    if (!gm && payload.facing !== undefined) {
      throw new Error("Only the GM may override stored hovercraft facing.");
    }
    const speed = Math.abs(actor.system.speed ?? 0);
    const limit = hoverManeuverLimit(body, "rotate", 2, {
      verticalStabilizer: hoverStabilizerActive(actor.system),
      speed
    });
    const currentFacing = gm && payload.facing !== undefined
      ? normalizeAngle(finite(payload.facing, "Facing"))
      : (tokenRotation ?? normalizeAngle(hover.facing ?? hover.vectorHeading ?? 0));
    const preservedVector = hover.vectorHeading !== undefined
      ? normalizeAngle(hover.vectorHeading)
      : currentFacing;
    const nextFacing = normalizeAngle(currentFacing + angle);
    const next = {...hover, facing: nextFacing, vectorHeading: preservedVector};
    const skill = deps.pilotSkill ? deps.pilotSkill(actor, controller) : 0;
    const ctrl = await resolveHoverControl({
      speed,
      handling: actor.system.handling ?? 0,
      difficulty: limit.difficulty,
      skill,
      roll: deps.roll,
      hover: next,
      ruleset
    });
    const patch = {
      "system.turnState.hover": replace(next),
      "system.handling": ctrl.handling,
      ...(ctrl.crash ? {
        "system.turnState.firePenalty": ctrl.crash.firePenalty,
        "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
      } : {})
    };
    const priorHover = actor.system.turnState?.hover !== undefined ? structuredClone(actor.system.turnState.hover) : null;
    const priorHandling = actor.system.handling ?? 0;
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.hover ?? null, next)
        && (actor.system.handling ?? 0) === ctrl.handling
        && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
    );
    if (!saved.saved) throw new Error(`${actor.name}: hovercraft rotation was not saved.`);
    if (activeToken) {
      const tokSaved = await confirmedWrite(
        () => activeToken.update({rotation: nextFacing}, {animate: false}),
        () => normalizeAngle(activeToken.toObject?.(true)?.rotation ?? activeToken.rotation ?? 0) === nextFacing
      );
      if (!tokSaved.saved) {
        await confirmedWrite(
          () => actor.update({"system.turnState.hover": replace(priorHover), "system.handling": priorHandling}),
          () => sameFacts(actor.system.turnState?.hover ?? null, priorHover) && (actor.system.handling ?? 0) === priorHandling
        );
        throw new Error(`${actor.name}: hovercraft counter rotation was not saved; rotation rolled back.`);
      }
    }
    return `${actor.name}: rotates ${angle > 0 ? `+${angle}` : angle}° to facing ${nextFacing}° (D${limit.difficulty}; handling ${ctrl.handling}${ctrl.note}).`;
  }

  if (action === "hoverEmergencyBrake") {
    const controller = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(controller.system) || !controlsAvailable(controller.system)) throw new Error("This pilot cannot control the hovercraft.");
    const mode = choice(payload.mode ?? "trailing", ["trailing", "trailingAndAdjacent", "allSkirts", "powerOff"], "hover emergency brake mode");
    const spec = hoverEmergencyBrake(mode, {spinout: Boolean(hover.spinout)});
    const allPositions = hoverSkirtPositions(body);
    let affected = allPositions;
    if (mode === "trailing") {
      const pos = payload.trailingSkirt ? choice(payload.trailingSkirt, allPositions, "trailing skirt") : "rear";
      affected = [pos];
    } else if (mode === "trailingAndAdjacent") {
      const trailing = payload.trailingSkirt ? choice(payload.trailingSkirt, allPositions, "trailing skirt") : "rear";
      affected = adjacentSkirts(body, trailing);
    }
    const wasCollapsed = Boolean(hover.plenumCollapsed);
    const skirtRoll = (await deps.roll(spec.skirtDamage)).total;
    let underbodyRoll = spec.underbodyDamage !== "0" ? (await deps.roll(spec.underbodyDamage)).total : 0;
    let {hcDelta} = applySkirtDamage(hover, body, affected, skirtRoll);
    let collapseImpactNote = "";
    if (spec.dropsToGround) {
      hover.plenumCollapsed = true;
    } else if (!wasCollapsed && hover.plenumCollapsed) {
      // Skirt dragging stripped a second side: apply drop-to-ground impact (2d6 remaining skirts, 1d6 underbody, D5 hazard; p. 70).
      const dropSkirtRoll = (await deps.roll("2d6")).total;
      const dropUbRoll = (await deps.roll("1d6")).total;
      const extra = applySkirtDamage(hover, body, intactSkirtPositions(hover, body), dropSkirtRoll);
      hcDelta += extra.hcDelta;
      underbodyRoll += dropUbRoll;
      collapseImpactNote = ` (ground drop: ${dropSkirtRoll} dmg to remaining skirts, ${dropUbRoll} dmg to underbody)`;
    }
    const ubResult = applyUnderbodyDamage(actor, underbodyRoll);
    const rawSpeed = actor.system.speed ?? 0;
    const sign = Math.sign(rawSpeed) || 1;
    const mag = Math.max(0, Math.abs(rawSpeed) - spec.extraDeceleration);
    const signedSpeed = mag === 0 ? 0 : sign * mag;
    const nextHC = (actor.system.handlingClass ?? 0) - hcDelta;
    const effectiveHazard = !spec.dropsToGround && !wasCollapsed && hover.plenumCollapsed ? Math.max(spec.hazard, 5) : spec.hazard;
    const startHandling = hcDelta > 0 ? -6 : (actor.system.handling ?? 0);
    const skill = deps.pilotSkill ? deps.pilotSkill(actor, controller) : 0;
    const ctrl = await resolveHoverControl({
      speed: Math.abs(rawSpeed),
      handling: startHandling,
      difficulty: effectiveHazard,
      skill,
      roll: deps.roll,
      hover,
      ruleset
    });
    const nextHandling = hcDelta > 0 ? -6 : ctrl.handling;
    const patch = {
      "system.turnState.hover": replace(hover),
      "system.speed": signedSpeed,
      "system.handling": nextHandling,
      ...(hcDelta > 0 ? {"system.handlingClass": nextHC} : {}),
      ...(spec.dropsToGround ? {"system.ignition.running": false} : {}),
      ...(ctrl.crash ? {
        "system.turnState.firePenalty": ctrl.crash.firePenalty,
        "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
      } : {}),
      ...ubResult.patch
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.hover ?? null, hover)
        && (actor.system.speed ?? 0) === signedSpeed
        && (actor.system.handling ?? 0) === nextHandling
        && (hcDelta <= 0 || (actor.system.handlingClass ?? 0) === nextHC)
        && (!spec.dropsToGround || actor.system.ignition?.running === false)
        && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
        && (!ubResult.expected || ((actor.system.armor?.underbody?.value ?? 0) === ubResult.expected.value && (actor.system.armor?.underbody?.metal ?? 0) === ubResult.expected.metal))
    );
    if (!saved.saved) throw new Error(`${actor.name}: emergency braking outcome was not saved.`);
    return `${actor.name}: emergency ${mode} braking (-${spec.extraDeceleration} mph to ${Math.abs(signedSpeed)} mph, D${effectiveHazard} hazard, ${skirtRoll} dmg to ${affected.join("/")} skirt${affected.length === 1 ? "" : "s"}${underbodyRoll ? `, ${underbodyRoll} dmg to underbody` : ""}${hover.plenumCollapsed ? `; plenum collapsed!${collapseImpactNote}` : ""}${ctrl.note}).`;
  }

  if (action === "hoverDamagePart") {
    const {patch,hcDelta,nextHC,nextHandling,ctrl,ubResult,detail}=await hoverPartDamage(actor,payload,deps,hover,{ruleset});
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.hover ?? null, hover)
        && (hcDelta <= 0 || (actor.system.handlingClass ?? 0) === nextHC)
        && (actor.system.handling ?? 0) === nextHandling
        && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
        && (!ubResult.expected || ((actor.system.armor?.underbody?.value ?? 0) === ubResult.expected.value && (actor.system.armor?.underbody?.metal ?? 0) === ubResult.expected.metal))
    );
    if (!saved.saved) throw new Error(`${actor.name}: hovercraft part damage was not saved.`);
    return `${actor.name}: ${detail}${ctrl.note}.`;
  }

  if (action === "hoverCrash") {
    const dice = (await deps.roll("2d6")).total;
    const difficulty = finite(payload.difficulty ?? 3, "Difficulty", {min: 0, integer: true});
    const skill = finite(payload.skill ?? 0, "Skill", {integer: true});
    const modifier = finite(payload.modifier ?? 0, "Modifier", {integer: true});
    const result = hoverCrashResult({
      dice,
      speed: Math.abs(actor.system.speed ?? 0),
      difficulty,
      skill,
      modifier
    });
    const next = {...hover};
    let nextHandling = actor.system.handling ?? 0;
    if (result.kind === "spinout") {
      next.spinout = true;
      nextHandling = -6;
    } else if (result.plenumCollapsed) {
      next.plenumCollapsed = true;
      nextHandling = -6;
    }
    const patch = {
      "system.turnState.hover": replace(next),
      "system.turnState.firePenalty": result.firePenalty,
      "system.turnState.specialAimBlocked": result.firePenalty === null,
      ...(nextHandling !== (actor.system.handling ?? 0) ? {"system.handling": nextHandling} : {})
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.hover ?? null, next)
        && (actor.system.handling ?? 0) === nextHandling
        && actor.system.turnState?.firePenalty === result.firePenalty
        && Boolean(actor.system.turnState?.specialAimBlocked) === (result.firePenalty === null)
    );
    if (!saved.saved) throw new Error(`${actor.name}: Crash Table 6 outcome was not saved.`);
    return `${actor.name}: Crash Table 6 roll 2d6=${dice} (total ${result.total}) -> ${result.kind}${result.plenumCollapsed ? " (plenum blowout!)" : result.kind === "spinout" ? " (spinout, -5 mph/turn)" : ""}${result.firePenalty === null ? "; no aimed fire" : result.firePenalty < 0 ? `; fire ${result.firePenalty}` : ""}.`;
  }

  throw new Error(`Unsupported hovercraft action: ${action}`);
}

/**
 * Advances hovercraft turn-end state inside phase 5: plenum-collapsed ground skid (-30 mph/turn),
 * lost-thrust-fans deceleration (-5 mph/turn), spinout deceleration (-5 mph/turn), unpowered/driverless
 * deceleration (-5 mph/turn), or natural coasting deceleration (-5 mph/turn when no thrust/speed
 * change occurred this turn). Replaces generic engine-out coasting so losses never stack twice.
 */
export function hoverEndTurn(actor, state, update, {turnKey, engineOut = false, driverOut = false}) {
  const design = actor.system.design;
  if (!isHoverBody(design?.body) || actor.system.destroyed || actor.system.turnState?.heli?.airborne) return [];
  const hover = hoverStateOf(actor);
  const reports = [];
  let changed = false;
  let speed = Math.abs(update["system.speed"] ?? actor.system.speed ?? 0);
  const sign = Math.sign((update["system.speed"] ?? actor.system.speed) || 1);

  if (hover.plenumCollapsed && speed > 0) {
    speed = Math.max(0, speed - 30);
    changed = true;
    reports.push(`${actor.name}: collapsed plenum ground skid slows hovercraft by 30 mph to ${speed} mph.`);
  } else if (hover.thrustFansAlive <= 0 && speed > 0) {
    speed = Math.max(0, speed - 5);
    changed = true;
    reports.push(`${actor.name}: no thrust fans remaining — slows by 5 mph to ${speed} mph while hovering.`);
  } else if (hover.spinout && speed > 0) {
    speed = Math.max(0, speed - 5);
    changed = true;
    reports.push(`${actor.name}: spinout slows hovercraft by 5 mph to ${speed} mph.`);
  } else if (speed > 0 && (engineOut || driverOut || (hover.thrustUsedTurn !== turnKey(state) && actor.system.turnState?.speedChangedTurn !== turnKey(state)))) {
    speed = Math.max(0, speed - HOVER_NATURAL_DECELERATION);
    changed = true;
    reports.push(`${actor.name}: natural coasting slows hovercraft by ${HOVER_NATURAL_DECELERATION} mph to ${speed} mph.`);
  }

  if (hover.spinout && speed === 0) {
    hover.spinout = false;
    update["system.turnState.specialAimBlocked"] = false;
    update["system.turnState.firePenalty"] = 0;
    changed = true;
    reports.push(`${actor.name}: hovercraft comes to a halt and ends its spinout.`);
  }

  if (changed) {
    update["system.speed"] = speed === 0 ? 0 : sign * speed;
    update["system.turnState.hover"] = replace(hover);
  }
  return reports;
}

// The command and queued hits commit this same damage plan through their respective save paths.
export async function hoverPartDamage(actor,payload,deps,hover=hoverStateOf(actor),{ruleset=activeRuleset(null)}={}) {
  const body=actor.system.design.body;
  const part = choice(payload.part, ["thrustFan", "liftFan", "skirt", "verticalStabilizer"], "hovercraft part");
  let hcDelta = 0;
  let hazard = 0;
  let dropHandlingToFloor = false;
  let ubResult = {patch: {}, expected: null};
  let detail = "";

  if (part === "thrustFan") {
    const idx = finite(payload.fanIndex ?? 0, "Thrust fan index", {min: 0, max: hover.thrustFanDPs.length - 1, integer: true});
    const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Fan damage roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
    const dmg = hoverFanDamage(dieRoll);
    const before = hover.thrustFanDPs[idx];
    const after = Math.max(0, before - dmg);
    hover.thrustFanDPs[idx] = after;
    if (before > 0 && after === 0) {
      hover.thrustFansAlive = hover.thrustFanDPs.filter(dp => dp > 0).length;
      hover.fanHcPenalty = (hover.fanHcPenalty ?? 0) + 1;
      hcDelta = 1;
    }
    detail = `thrust fan #${idx + 1} hit (1d6=${dieRoll} -> ${dmg} dmg; ${after} DP left${before > 0 && after === 0 ? `; fan destroyed, -1 HC, ${hover.thrustFansAlive} alive` : ""})`;
  } else if (part === "liftFan") {
    const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Fan damage roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
    const dmg = hoverFanDamage(dieRoll);
    const before = hover.liftFanDP;
    const after = Math.max(0, before - dmg);
    hover.liftFanDP = after;
    if (before > 0 && after === 0) {
      hover.liftFanAlive = false;
      hover.plenumCollapsed = true;
      const skirtDmg = (await deps.roll("2d6")).total;
      const ubDmg = (await deps.roll("1d6")).total;
      const intact = intactSkirtPositions(hover, body);
      const res = applySkirtDamage(hover, body, intact, skirtDmg);
      hcDelta = res.hcDelta;
      ubResult = applyUnderbodyDamage(actor, ubDmg);
      hazard = 5;
      detail = `lift fan destroyed (1d6=${dieRoll} -> ${dmg} dmg)! Plenum collapses: drops to ground (D5 hazard, ${skirtDmg} dmg to remaining skirts, ${ubDmg} dmg to underbody, -30 mph/turn skid)`;
    } else {
      detail = `lift fan hit (1d6=${dieRoll} -> ${dmg} dmg; ${after} DP left)`;
    }
  } else if (part === "skirt") {
    const pos = choice(payload.position, hoverSkirtPositions(body), "skirt position");
    const dmg = finite(payload.damage, "Skirt damage", {min: 1, integer: true});
    const wasCollapsed = Boolean(hover.plenumCollapsed);
    const res = applySkirtDamage(hover, body, [pos], dmg);
    hcDelta = res.hcDelta;
    if (hcDelta > 0) dropHandlingToFloor = true;
    if (!wasCollapsed && hover.plenumCollapsed) {
      const skirtDmg = (await deps.roll("2d6")).total;
      const ubDmg = (await deps.roll("1d6")).total;
      const extra = applySkirtDamage(hover, body, intactSkirtPositions(hover, body), skirtDmg);
      hcDelta += extra.hcDelta;
      ubResult = applyUnderbodyDamage(actor, ubDmg);
      hazard = 5;
      detail = `${pos} skirt takes ${dmg} dmg (${hover.skirts[pos].value} DP left) -> second side stripped, plenum collapses (D5 hazard, ${skirtDmg} dmg to remaining skirts, ${ubDmg} dmg to underbody)`;
    } else {
      detail = `${pos} skirt takes ${dmg} dmg (${hover.skirts[pos].value} DP left${hcDelta > 0 ? "; side lost: handling drops to -6, -2 HC" : ""})`;
    }
  } else {
    if (!actor.system.design.verticalStabilizer) throw new Error("This hovercraft has no vertical stabilizer.");
    hover.stabilizerDestroyed = true;
    detail = "vertical tail stabilizer destroyed";
  }

  const nextHC = (actor.system.handlingClass ?? 0) - hcDelta;
  const startHandling = dropHandlingToFloor ? -6 : (actor.system.handling ?? 0);
  let damageSkill = 0;
  if (hazard > 0 && deps.pilotSkill) {
    try {
      const pilot = deps.crewActor(actor, payload.person, "driver");
      damageSkill = deps.pilotSkill(actor, pilot);
    } catch { /* driverless craft defaults to skill 0 */ }
  }
  const ctrl = hazard > 0
    ? await resolveHoverControl({speed: Math.abs(actor.system.speed ?? 0), handling: startHandling, difficulty: hazard, skill: damageSkill, roll: deps.roll, hover, ruleset})
    : {handling: startHandling, crash: null, note: ""};
  const nextHandling = dropHandlingToFloor ? -6 : ctrl.handling;
  const patch = {
    "system.turnState.hover": replace(hover),
    ...(hcDelta > 0 ? {"system.handlingClass": nextHC} : {}),
    ...(dropHandlingToFloor || hazard > 0 || ctrl.crash ? {"system.handling": nextHandling} : {}),
    ...(ctrl.crash ? {
      "system.turnState.firePenalty": ctrl.crash.firePenalty,
      "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
    } : {}),
    ...ubResult.patch
  };
  return {patch,hcDelta,nextHC,nextHandling,ctrl,ubResult,detail};
}
