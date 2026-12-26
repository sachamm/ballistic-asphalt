// SPDX-License-Identifier: GPL-3.0-only
// Helicopters and grasshoppers in play (issue #28 Track C; Compendium 1990 pp. 11-12, 26-27, 38, 41, 72-74).
// Persists altitude, takeoff, rotor, skid, pontoon, landing-gear, bomb-bay and dive state under
// `system.turnState.heli` using read-back confirmed writes.
import {
  HELICOPTER_ACCESSORIES, HELICOPTER_BODIES, HELICOPTER_MAX_REVERSE_SPEED, HELICOPTER_SKID_DP, GRASSHOPPER_SPEC,
  isHelicopterBody, helicopterPilotRefusal, rotorHitDamage, helicopterClimb, helicopterClimbDeductions, helicopterDiveStep,
  helicopterDivePullout, helicopterFreeFallSpeed, helicopterCrashResult, rotorFailureCheck
} from "../rules/helicopters.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {isWaterBody} from "../rules/boats.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {controlRequirement, controlCheck, hazardRecord} from "../rules/handling.mjs";
import {conscious, controlsAvailable} from "../rules/personal-effects.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {choice, finite, nonnegative} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);

export const HELICOPTER_ACTIONS = Object.freeze([
  "heliTakeoff",
  "heliAltitude",
  "heliSystemToggle",
  "heliDamagePart",
  "heliCrash"
]);

export const isAirCapable = design => isHelicopterBody(design?.body) || Boolean(design?.grasshopper);

function requireAirVehicle(actor) {
  if (actor?.type !== "vehicle") throw new Error("This helicopter action requires a vehicle.");
  if (!isAirCapable(actor.system?.design)) throw new Error("This action applies only to helicopters and grasshoppers.");
}

function defaultRotorDPs(design) {
  const body = design?.body;
  if (isHelicopterBody(body)) {
    const [, , , , , baseMain, baseTail] = HELICOPTER_BODIES[body];
    const extraMain = Number(design.extraMainBlades ?? 0);
    const extraTail = Number(design.extraTailBlades ?? 0);
    const mainArmor = Number(design.mainRotorArmor ?? 0);
    const tailArmor = Number(design.tailRotorArmor ?? 0);
    const mainMax = baseMain + extraMain + mainArmor;
    const tailMax = design.cacr ? mainMax : baseTail + extraTail + tailArmor;
    return {mainMax, tailMax};
  }
  return {mainMax: GRASSHOPPER_SPEC.mainRotorDP, tailMax: GRASSHOPPER_SPEC.tailRotorDP};
}

function heliStateOf(actor) {
  const design = actor.system.design ?? {};
  const saved = actor.system.turnState?.heli;
  const base = saved && typeof saved === "object" ? structuredClone(saved) : {};
  const {mainMax, tailMax} = defaultRotorDPs(design);
  const skidMax = isHelicopterBody(design.body) && !design.retractableLandingGear ? HELICOPTER_SKID_DP[design.body] : 0;
  const pontoonMax = design.pontoons ? HELICOPTER_ACCESSORIES.pontoons.dp : 0;
  if (base.airborne === undefined) base.airborne = false;
  if (base.altitude === undefined) base.altitude = 0;
  if (base.diveSpeed === undefined) base.diveSpeed = 0;
  if (base.flightPhase === undefined) base.flightPhase = base.airborne ? "airborne" : "parked";
  if (base.unfoldTurnsLeft === undefined) base.unfoldTurnsLeft = 0;
  if (base.warmupTurnsLeft === undefined) base.warmupTurnsLeft = 0;
  if (base.warmedUp === undefined) base.warmedUp = Boolean(base.airborne);
  if (base.mainRotorMaxDP === undefined) base.mainRotorMaxDP = mainMax;
  if (base.mainRotorDP === undefined) base.mainRotorDP = mainMax;
  if (base.tailRotorMaxDP === undefined) base.tailRotorMaxDP = tailMax;
  if (base.tailRotorDP === undefined) base.tailRotorDP = tailMax;
  if (base.rotorsDamaged === undefined) base.rotorsDamaged = false;
  if (base.rotorsFailed === undefined) base.rotorsFailed = false;
  if (base.tailRotorLost === undefined) base.tailRotorLost = false;
  if (!Array.isArray(base.skidDPs)) base.skidDPs = [skidMax, skidMax];
  if (!Array.isArray(base.pontoonDPs)) base.pontoonDPs = [pontoonMax, pontoonMax];
  if (base.onWater === undefined) base.onWater = false;
  if (base.pontoonSinkTurnsLeft === undefined) base.pontoonSinkTurnsLeft = null;
  if (base.gearState === undefined) base.gearState = design.retractableLandingGear ? "extended" : "none";
  if (base.gearTurnsLeft === undefined) base.gearTurnsLeft = 0;
  if (base.bombBayState === undefined) base.bombBayState = "closed";
  if (base.bombBayTurnsLeft === undefined) base.bombBayTurnsLeft = 0;
  if (base.winchCableDP === undefined) base.winchCableDP = HELICOPTER_ACCESSORIES.winch.cableDP;
  if (base.dustingActive === undefined) base.dustingActive = Boolean(base.airborne && base.altitude > 0 && base.altitude < 1);
  return base;
}

// Preserves persistent helicopter flight/damage state across encounter restarts while resetting per-turn altitude gate
// and cooling down grounded rotors so parked aircraft run warm-up again on the next encounter.
export function preserveHelicopterState(heli) {
  if (!heli || typeof heli !== "object") return {};
  const copy = structuredClone(heli);
  delete copy.altitudeChangedTurn;
  delete copy.climbTurn;
  delete copy.climbInches;
  delete copy.climbDeductions;
  if (!copy.airborne) {
    copy.warmedUp = false;
    copy.flightPhase = "parked";
    copy.unfoldTurnsLeft = 0;
    copy.warmupTurnsLeft = 0;
  }
  return copy;
}

// Untrained characters cannot even start or fly a helicopter (pp. 27, 41).
export function heliPilotRefusal(actor, controller) {
  if (!isHelicopterBody(actor?.system?.design?.body)) return "";
  if (!controller) return "Assign a pilot with Helicopter Pilot skill first.";
  return helicopterPilotRefusal(characterSkill(controller.system, "helicopterPilot"));
}

// Refusal reason when helicopter/airborne-grasshopper rules block an ordinary speed change (pp. 26-27, 41).
export function heliSpeedRefusal(actor, controller, targetSpeed) {
  const design = actor?.system?.design;
  const isHeli = isHelicopterBody(design?.body);
  const heli = actor?.system?.turnState?.heli;
  const takeoffHopper = Boolean(design?.grasshopper) && ["unfolding", "warmingUp", "liftoff"].includes(heli?.flightPhase);
  const airborneHopper = Boolean(design?.grasshopper) && Boolean(heli?.airborne);
  if (!isHeli && !airborneHopper && !takeoffHopper) return "";
  if (takeoffHopper && targetSpeed !== 0) return "A grasshopper in takeoff sequence cannot change ground speed; remain at 0 mph until liftoff.";
  if (!controller) return "Assign a pilot with Helicopter Pilot skill first.";
  const skillErr = helicopterPilotRefusal(characterSkill(controller.system, "helicopterPilot"));
  if (skillErr) return skillErr;
  if (heli?.rotorsFailed) return "Rotors have failed; the aircraft is in free fall and cannot change speed.";
  if (isHeli && !heli?.airborne && targetSpeed !== 0) return "A parked helicopter must complete takeoff before changing flight speed.";
  if (targetSpeed < -HELICOPTER_MAX_REVERSE_SPEED) return `A helicopter cannot fly backward faster than ${HELICOPTER_MAX_REVERSE_SPEED} mph.`;
  const current = Math.abs(actor.system.speed ?? 0);
  const target = Math.abs(targetSpeed);
  if (current - target > 15) return "A helicopter cannot decelerate by more than 15 mph in a turn.";
  return "";
}

// Recomputes only the unpaid portion of committed climb horizontal deductions when speed changes in the same turn (p. 26).
// Throws if the new speed leaves insufficient remaining movement for the unpaid remainder; returns null once fully paid.
export function heliRecomputeClimbForSpeed(actor, targetSpeed, state, {turnKey, spent = 0}) {
  const heli = actor?.system?.turnState?.heli;
  if (!heli || heli.climbTurn !== turnKey(state) || !(heli.climbInches > 0)) return null;
  const existing = Array.isArray(heli.climbDeductions) ? heli.climbDeductions : [0, 0, 0, 0, 0];
  let alreadyPaid = 0;
  for (let p = 1; p < state.phase; p++) alreadyPaid += Number(existing[p - 1] ?? 0) || 0;
  const unpaidForward = Math.max(0, Math.round((heli.climbInches * 2 - alreadyPaid) * 4) / 4);
  if (unpaidForward <= 0) return null;
  const {deductions} = helicopterClimbDeductions({
    schedule: movementSchedule(targetSpeed),
    phase: state.phase,
    spent,
    climbInches: unpaidForward / 2
  });
  for (let p = 1; p < state.phase; p++) deductions[p - 1] = Number(existing[p - 1] ?? 0) || 0;
  return deductions;
}

// Maneuver foils (p. 73): 1 set -> +1 HC at > 60 mph; 2 sets -> also -D1 on maneuvers at > 60 mph.
export function heliHandlingBonus(system) {
  const design = system?.design;
  if (!isAirCapable(design)) return 0;
  const foils = Number(design?.maneuverFoils ?? 0);
  if (foils < 1) return 0;
  if (!isHelicopterBody(design?.body) && !system?.turnState?.heli?.airborne) return 0;
  return Math.abs(system?.speed ?? 0) > HELICOPTER_ACCESSORIES.maneuverFoil.minSpeed ? 1 : 0;
}

export function heliManeuverModifier(actor) {
  const system = actor?.system;
  const design = system?.design;
  if (!isAirCapable(design)) return 0;
  const foils = Number(design?.maneuverFoils ?? 0);
  if (foils < 2) return 0;
  if (!isHelicopterBody(design?.body) && !system?.turnState?.heli?.airborne) return 0;
  return Math.abs(system?.speed ?? 0) > HELICOPTER_ACCESSORIES.maneuverFoil.minSpeed ? -1 : 0;
}

// Improved tail assembly (p. 73): -1 hazard HC penalty at >= 60 mph while rear armor is intact.
export function heliHazardReduction(actor) {
  const system = actor?.system;
  const design = system?.design;
  if (!isHelicopterBody(design?.body) || !design.improvedTail) return 0;
  if (Math.abs(system?.speed ?? 0) < HELICOPTER_ACCESSORIES.improvedTail.minSpeed) return 0;
  const rear = system?.armor?.rear;
  if (rear && ((rear.max ?? 0) + (rear.metalMax ?? 0) > 0) && (rear.value ?? 0) === 0 && (rear.metal ?? 0) === 0) return 0;
  return HELICOPTER_ACCESSORIES.improvedTail.hazardReduction;
}

// Retractable landing gear top-speed adjustment (+10 mph when retracted, capped at 250 with CACR; p. 73).
export function heliEffectiveTopSpeed(system, baseTopSpeed) {
  const design = system?.design;
  if (!isHelicopterBody(design?.body) || !design.retractableLandingGear) return baseTopSpeed;
  if (system?.turnState?.heli?.gearState !== "retracted" || baseTopSpeed <= 0) return baseTopSpeed;
  const raised = baseTopSpeed + HELICOPTER_ACCESSORIES.retractableLandingGear.speedBonus;
  return design.cacr ? Math.min(HELICOPTER_ACCESSORIES.cacr.maxSpeed, raised) : raised;
}

// Effective performance for helicopters and airborne grasshoppers (p. 74: airborne grasshoppers use their air
// acceleration, air top speed and air HC 2, restoring ground/water/hover figures when landed).
export function heliEffectivePerformance(system, stats, basePerf) {
  const design = system?.design;
  const airborne = Boolean(system?.turnState?.heli?.airborne);
  if (design?.grasshopper && airborne && stats?.grasshopper) {
    return {
      acceleration: stats.grasshopper.airAcceleration,
      topSpeed: stats.grasshopper.airTopSpeed,
      handlingClass: stats.grasshopper.airHC + heliHandlingBonus(system)
    };
  }
  if (isHelicopterBody(design?.body)) {
    return {
      acceleration: basePerf.acceleration,
      topSpeed: heliEffectiveTopSpeed(system, basePerf.topSpeed),
      handlingClass: null
    };
  }
  return {acceleration: basePerf.acceleration, topSpeed: basePerf.topSpeed, handlingClass: null};
}

// Open bomb bay removes underbody armor until closed (p. 73).
export function heliBombBayOpen(system) {
  return isAirCapable(system?.design) && system?.turnState?.heli?.bombBayState === "open";
}

// Summary object for record-sheet display.
export function helicopterSheetStatus(system) {
  const design = system?.design;
  if (!isAirCapable(design)) return null;
  const heli = system?.turnState?.heli ?? {};
  const {mainMax, tailMax} = defaultRotorDPs(design);
  const skidMax = isHelicopterBody(design.body) && !design.retractableLandingGear ? HELICOPTER_SKID_DP[design.body] : 0;
  const pontoonMax = design.pontoons ? HELICOPTER_ACCESSORIES.pontoons.dp : 0;
  return {
    isGrasshopper: Boolean(design.grasshopper),
    airborne: Boolean(heli.airborne),
    altitude: heli.altitude ?? 0,
    diveSpeed: heli.diveSpeed ?? 0,
    flightPhase: heli.flightPhase ?? (heli.airborne ? "airborne" : "parked"),
    unfoldTurnsLeft: heli.unfoldTurnsLeft ?? 0,
    warmupTurnsLeft: heli.warmupTurnsLeft ?? 0,
    warmedUp: Boolean(heli.warmedUp),
    mainRotorDP: heli.mainRotorDP ?? mainMax,
    mainRotorMaxDP: heli.mainRotorMaxDP ?? mainMax,
    tailRotorDP: heli.tailRotorDP ?? tailMax,
    tailRotorMaxDP: heli.tailRotorMaxDP ?? tailMax,
    rotorsDamaged: Boolean(heli.rotorsDamaged),
    rotorsFailed: Boolean(heli.rotorsFailed),
    tailRotorLost: Boolean(heli.tailRotorLost),
    skidDPs: Array.isArray(heli.skidDPs) ? heli.skidDPs : [skidMax, skidMax],
    pontoonDPs: Array.isArray(heli.pontoonDPs) ? heli.pontoonDPs : [pontoonMax, pontoonMax],
    onWater: Boolean(heli.onWater),
    pontoonSinkTurnsLeft: heli.pontoonSinkTurnsLeft ?? null,
    gearState: heli.gearState ?? (design.retractableLandingGear ? "extended" : "none"),
    gearTurnsLeft: heli.gearTurnsLeft ?? 0,
    bombBayState: heli.bombBayState ?? "closed",
    bombBayTurnsLeft: heli.bombBayTurnsLeft ?? 0,
    dustingActive: Boolean(heli.dustingActive)
  };
}

async function applyCrashTable4({actor, heli, speed, difficulty, skill = 0, modifier = 0, roll}) {
  const dice = (await roll("2d6")).total;
  const result = helicopterCrashResult({dice, speed, difficulty, skill, modifier});
  const notes = [`Crash Table 4 (2d6=${dice}, total ${result.total}: ${result.kind})`];
  let grounded = false;

  if (result.altitudeLoss > 0 && heli.airborne) {
    heli.altitude = Math.max(0, Math.round((heli.altitude - result.altitudeLoss) * 4) / 4);
    if (heli.altitude === 0) {
      heli.airborne = false;
      heli.flightPhase = "parked";
      heli.dustingActive = false;
      heli.diveSpeed = 0;
      if (actor.system.design?.grasshopper) heli.warmedUp = false;
      grounded = true;
      notes.push("strikes the ground!");
    }
  }
  if (result.diveSpeed && heli.airborne) {
    heli.diveSpeed = Math.max(heli.diveSpeed ?? 0, result.diveSpeed);
  }
  let rotorResult = null;
  if (result.rotorsFail) {
    heli.rotorsFailed = true;
    const impact = helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed);
    notes.push(`rotors fail — free-fall impact ${impact} mph!`);
  } else if (result.rotorCheck) {
    const rfDice = (await roll("2d6")).total;
    const plant = actor.items?.find?.(i => i.system?.kind === "plant");
    const engineDamaged = Boolean(plant && plant.system.durability.value < plant.system.durability.max);
    const rotorDamaged = heli.mainRotorDP < heli.mainRotorMaxDP || heli.tailRotorDP < heli.tailRotorMaxDP;
    rotorResult = rotorFailureCheck({
      dice: rfDice,
      speed,
      engineDamaged,
      rotorDamaged,
      previouslyDamaged: Boolean(heli.rotorsDamaged)
    });
    if (rotorResult.status === "damaged") {
      heli.rotorsDamaged = true;
      notes.push(`Rotor Failure 2d6=${rfDice} (total ${rotorResult.total}) -> rotors damaged (roll before Phase 1 each turn)`);
    } else if (rotorResult.failed) {
      heli.rotorsFailed = true;
      const impact = helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed);
      notes.push(`Rotor Failure 2d6=${rfDice} (total ${rotorResult.total}) -> rotors fail! Free-fall impact ${impact} mph`);
    } else {
      notes.push(`Rotor Failure 2d6=${rfDice} (total ${rotorResult.total}) -> ok`);
    }
  }
  return {result, rotorResult, grounded, note: notes.join("; ")};
}

function groundedOutcome(actor, handling, {designFor, faultedPerformance} = {}) {
  const patch = {"system.speed": 0};
  let nextHandling = handling;
  if (actor.system.design?.grasshopper && designFor) {
    const stats = designFor(actor);
    const basePerf = faultedPerformance ? faultedPerformance(actor, stats) : stats;
    const driverPenalty = actor.system.turnState?.driverPenalty ?? 0;
    const hc = stats.handlingClass - driverPenalty;
    patch["system.acceleration"] = basePerf.acceleration;
    patch["system.topSpeed"] = basePerf.topSpeed;
    patch["system.handlingClass"] = hc;
    nextHandling = Math.max(-6, Math.min(handling, hc));
  }
  return {patch, handling: nextHandling};
}

async function resolveHeliControl({actor, speed, handling, difficulty, skill = 0, roll, heli, isHazard = true}) {
  const effectiveDiff = isHazard ? Math.max(0, difficulty - heliHazardReduction(actor)) : difficulty;
  if (effectiveDiff <= 0) return {handling, crash: null, grounded: false, note: ""};
  const req = controlRequirement({speed, handling, difficulty: effectiveDiff});
  let success = true;
  let controlRoll = null;
  if (req.target >= 7) {
    success = false;
  } else if (req.target > 0) {
    controlRoll = (await roll("1d6")).total;
    success = controlCheck({speed, handling, difficulty: effectiveDiff, roll: controlRoll}).success;
  }
  if (success) {
    return {
      handling: req.handling,
      crash: null,
      grounded: false,
      note: req.target > 0 ? `; control 1d6=${controlRoll} vs ${req.target} passed` : ""
    };
  }
  const crashOutcome = await applyCrashTable4({actor, heli, speed, difficulty: effectiveDiff, skill, roll});
  const nextHandling = crashOutcome.result.kind === "spinout" || crashOutcome.result.rotorsFail || heli.rotorsFailed ? -6 : req.handling;
  return {
    handling: nextHandling,
    crash: crashOutcome.result,
    grounded: crashOutcome.grounded,
    note: `; control ${req.target >= 7 ? "auto-fail" : `1d6=${controlRoll} vs ${req.target} failed`} -> ${crashOutcome.note}`
  };
}

// Resolve an airborne helicopter/grasshopper hazard via control check + Crash Table 4 (never ground Crash Table 2),
// and preserve the phase's firing penalty (`system.turnState.hazard`) for subsequent shots in this phase.
export async function heliResolveHazard(actor, difficulty, state, {driver = null, roll, phase = "", designFor, faultedPerformance}) {
  const heli = heliStateOf(actor);
  const heliTail = heliHazardReduction(actor);
  const effectiveHazard = Math.max(0, difficulty - heliTail);
  if (heliTail > 0 && effectiveHazard === 0) {
    return `${actor.name}: improved tail assembly absorbs the D${difficulty} hazard at ${Math.abs(actor.system.speed ?? 0)} mph.`;
  }
  const skill = driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
  const ctrl = await resolveHeliControl({
    actor,
    speed: Math.abs(actor.system.speed ?? 0),
    handling: actor.system.handling ?? 0,
    difficulty,
    skill,
    roll,
    heli,
    isHazard: true
  });
  const grounded = ctrl.grounded ? groundedOutcome(actor, ctrl.handling, {designFor, faultedPerformance}) : {patch: {}, handling: ctrl.handling};
  const finalHandling = grounded.handling;
  const nextHazard = effectiveHazard > 0 && state?.active && phase
    ? hazardRecord(actor.system.turnState, phase, effectiveHazard)
    : null;
  const patch = {
    "system.turnState.heli": replace(heli),
    ...grounded.patch,
    "system.handling": finalHandling,
    ...(nextHazard ? {"system.turnState.hazard": replace(nextHazard)} : {}),
    ...(ctrl.crash ? {
      "system.turnState.firePenalty": ctrl.crash.firePenalty,
      "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
    } : {})
  };
  const saved = await confirmedWrite(
    () => actor.update(patch),
    () => sameFacts(actor.system.turnState?.heli ?? null, heli)
      && (actor.system.handling ?? 0) === finalHandling
      && (!nextHazard || sameFacts(actor.system.turnState?.hazard ?? null, nextHazard))
      && (!ctrl.grounded || (actor.system.speed ?? 0) === 0)
      && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
  );
  if (!saved.saved) throw new Error(`${actor.name}: airborne hazard outcome was not saved.`);
  return `${actor.name}: D${effectiveHazard} hazard -> handling ${finalHandling}${ctrl.note}.`;
}

// Resolve an airborne helicopter/grasshopper maneuver check via Crash Table 4 (never ground Crash Table 1 skid).
export async function heliResolveManeuver(actor, difficulty, state, {driver = null, roll, designFor, faultedPerformance}) {
  const heli = heliStateOf(actor);
  const skill = driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
  const ctrl = await resolveHeliControl({
    actor,
    speed: Math.abs(actor.system.speed ?? 0),
    handling: actor.system.handling ?? 0,
    difficulty,
    skill,
    roll,
    heli,
    isHazard: false
  });
  const grounded = ctrl.grounded ? groundedOutcome(actor, ctrl.handling, {designFor, faultedPerformance}) : {patch: {}, handling: ctrl.handling};
  const finalHandling = grounded.handling;
  const patch = {
    "system.turnState.heli": replace(heli),
    ...grounded.patch,
    "system.handling": finalHandling,
    ...(ctrl.crash ? {
      "system.turnState.firePenalty": ctrl.crash.firePenalty,
      "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
    } : {})
  };
  const saved = await confirmedWrite(
    () => actor.update(patch),
    () => sameFacts(actor.system.turnState?.heli ?? null, heli)
      && (actor.system.handling ?? 0) === finalHandling
      && (!ctrl.grounded || (actor.system.speed ?? 0) === 0)
      && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
  );
  if (!saved.saved) throw new Error(`${actor.name}: airborne maneuver outcome was not saved.`);
  return `D${difficulty} airborne maneuver -> handling ${finalHandling}${ctrl.note}`;
}

// Forced Crash Table 4 roll (e.g. helicopter decelerating > 10 mph up to 15 mph; p. 26).
export async function heliForcedCrash(actor, {speed, difficulty = 3, skill = 0, modifier = 0, extraPatch = {}, roll, designFor, faultedPerformance}) {
  const heli = heliStateOf(actor);
  const cleanExtra = {...extraPatch};
  if (cleanExtra["system.turnState.heli.climbDeductions"] !== undefined) {
    heli.climbDeductions = cleanExtra["system.turnState.heli.climbDeductions"];
    delete cleanExtra["system.turnState.heli.climbDeductions"];
  }
  const outcome = await applyCrashTable4({actor, heli, speed, difficulty, skill, modifier, roll});
  if (outcome.grounded) {
    delete heli.climbTurn;
    delete heli.climbInches;
    delete heli.climbDeductions;
    if ("system.turnState.stopStamp" in cleanExtra) cleanExtra["system.turnState.stopStamp"] = null;
  }
  const rawHandling = outcome.result.kind === "spinout" || outcome.result.rotorsFail || heli.rotorsFailed
    ? -6
    : (actor.system.handling ?? 0);
  const grounded = outcome.grounded ? groundedOutcome(actor, rawHandling, {designFor, faultedPerformance}) : {patch: {}, handling: rawHandling};
  const nextHandling = grounded.handling;
  const patch = {
    ...cleanExtra,
    ...grounded.patch,
    "system.turnState.heli": replace(heli),
    "system.turnState.firePenalty": outcome.result.firePenalty,
    "system.turnState.specialAimBlocked": outcome.result.firePenalty === null,
    ...(nextHandling !== (actor.system.handling ?? 0) ? {"system.handling": nextHandling} : {})
  };
  const expectedSpeed = patch["system.speed"];
  const saved = await confirmedWrite(
    () => actor.update(patch),
    () => sameFacts(actor.system.turnState?.heli ?? null, heli)
      && (actor.system.handling ?? 0) === nextHandling
      && actor.system.turnState?.firePenalty === outcome.result.firePenalty
      && (expectedSpeed === undefined || (actor.system.speed ?? 0) === expectedSpeed)
  );
  if (!saved.saved) throw new Error(`${actor.name}: Crash Table 4 outcome was not saved.`);
  return `${outcome.note}${outcome.result.firePenalty === null ? "; no aimed fire" : outcome.result.firePenalty < 0 ? `; fire ${outcome.result.firePenalty}` : ""}`;
}

function resolveFlightController(actor, payload, state, deps) {
  const activeId = deps.controllerId ? deps.controllerId(actor.system) : null;
  if (payload.person && activeId && payload.person !== activeId) {
    throw new Error("Only the active pilot at the controls can operate flight controls.");
  }
  const controller = deps.crewActor(actor, activeId || null, "driver", {driving: true});
  if (payload.person && controller.id !== payload.person) {
    throw new Error("Only the active pilot at the controls can operate flight controls.");
  }
  if (!conscious(controller.system) || !controlsAvailable(controller.system)) {
    throw new Error("This pilot cannot control the helicopter.");
  }
  const subErr = deps.substituteSpeedRefusal?.(actor.system, controller.system, state);
  if (subErr) throw new Error(subErr);
  return controller;
}

export async function helicopterAction(actor, action, payload, state, user, deps) {
  requireAirVehicle(actor);
  const design = actor.system.design;
  const body = design.body;
  const grasshopper = Boolean(design.grasshopper);

  if (action === "heliDamagePart" || action === "heliCrash") {
    deps.requireGM(user);
    deps.requireEncounter(actor, state);
  } else {
    deps.owned(actor, user);
    deps.requireEncounter(actor, state);
  }

  const heli = heliStateOf(actor);
  const key = deps.turnKey(state);

  if (action === "heliTakeoff") {
    const controller = resolveFlightController(actor, payload, state, deps);
    const skill = characterSkill(controller.system, "helicopterPilot");
    const skillErr = helicopterPilotRefusal(skill);
    if (skillErr) throw new Error(skillErr);
    if (heli.rotorsFailed || heli.mainRotorDP <= 0) throw new Error("Rotors are destroyed; this aircraft cannot take off.");
    if (heli.onWater && heli.pontoonSinkTurnsLeft === 0) throw new Error("The helicopter has sunk too far into the water to take off.");
    if (heli.airborne || heli.flightPhase === "airborne") throw new Error("This aircraft is already airborne.");
    if (["unfolding", "warmingUp", "liftoff"].includes(heli.flightPhase)) {
      throw new Error(`Takeoff is already in progress (${heli.flightPhase}).`);
    }
    if ((actor.system.speed ?? 0) !== 0) throw new Error("Come to a stop (0 mph) before initiating takeoff.");
    const motiveErr = deps.motiveCheck ? deps.motiveCheck(actor) : (
      actor.system.ignition?.running === false || !installedWorking(actor.items?.contents ?? [], "plant")
        ? "Takeoff requires a running operational power unit with fuel remaining."
        : ""
    );
    if (motiveErr) throw new Error(motiveErr);

    const next = {...heli};
    let label = "";
    if (grasshopper && !next.warmedUp) {
      next.flightPhase = "unfolding";
      next.unfoldTurnsLeft = GRASSHOPPER_SPEC.deployTurns;
      next.warmupTurnsLeft = GRASSHOPPER_SPEC.warmupTurns;
      label = "begins grasshopper rotor deployment (1 turn unfold, then 3 turns warm-up, then liftoff)";
    } else if (!next.warmedUp) {
      next.flightPhase = "warmingUp";
      next.warmupTurnsLeft = GRASSHOPPER_SPEC.warmupTurns;
      label = "begins rotor warm-up (3 turns warm-up, then 1 turn liftoff)";
    } else {
      next.flightPhase = "liftoff";
      next.warmupTurnsLeft = 0;
      label = "begins immediate liftoff from warmed-up rotors (airborne next turn)";
    }
    const saved = await confirmedWrite(
      () => actor.update({"system.turnState.heli": replace(next)}),
      () => sameFacts(actor.system.turnState?.heli ?? null, next)
    );
    if (!saved.saved) throw new Error(`${actor.name}: takeoff state was not saved.`);
    return `${actor.name}: ${label}.`;
  }

  if (action === "heliAltitude") {
    const controller = resolveFlightController(actor, payload, state, deps);
    const skill = characterSkill(controller.system, "helicopterPilot");
    const skillErr = helicopterPilotRefusal(skill);
    if (skillErr) throw new Error(skillErr);
    if (!heli.airborne) throw new Error("This aircraft must be airborne to change altitude.");
    if (heli.rotorsFailed) throw new Error("Rotors have failed; the aircraft is in free fall and cannot maneuver.");
    if (heli.altitudeChangedTurn === key) throw new Error("An altitude maneuver has already been performed this turn.");

    const mode = choice(payload.mode, ["climb", "descend", "dive", "pullout", "land"], "helicopter altitude mode");
    if (mode !== "descend" && state.movementStarted) {
      throw new Error("Declare climb, dive, pull-out or landing before movement starts in this phase.");
    }
    const gm = Boolean(user?.isGM);
    if (!gm && payload.forwardInches !== undefined) {
      throw new Error("Only the GM may override available forward movement.");
    }

    const next = {...heli, altitudeChangedTurn: key};
    let nextSpeed = actor.system.speed ?? 0;
    let nextHandling = actor.system.handling ?? 0;
    let crash = null;
    let message = "";

    if (mode === "climb") {
      if (next.diveSpeed > 0) throw new Error("Pull out of the dive before climbing.");
      const motiveErr = deps.motiveCheck ? deps.motiveCheck(actor) : "";
      if (motiveErr) throw new Error(motiveErr);
      const climbInches = nonnegative(payload.amount ?? 0.25, "Climb distance");
      const schedule = movementSchedule(nextSpeed);
      const currentSpent = deps.spent ? deps.spent(actor, state) : 0;
      let res;
      if (gm && payload.forwardInches !== undefined) {
        const forwardInches = nonnegative(payload.forwardInches, "Forward movement");
        res = helicopterClimb({altitude: next.altitude, forwardInches, climbInches});
        // Still deduct as much as the schedule allows so horizontal movement stays reduced.
        let needed = climbInches * 2;
        const deductions = [0, 0, 0, 0, 0];
        for (let p = state.phase; p <= 5 && needed > 1e-9; p++) {
          const avail = Math.max(0, (schedule[p - 1] ?? 0) - (p === state.phase ? currentSpent : 0));
          const take = Math.min(avail, needed);
          deductions[p - 1] = Math.round(take * 4) / 4;
          needed -= take;
        }
        next.climbTurn = key;
        next.climbInches = climbInches;
        next.climbDeductions = deductions;
      } else {
        const {deductions, available} = helicopterClimbDeductions({schedule, phase: state.phase, spent: currentSpent, climbInches});
        res = helicopterClimb({altitude: next.altitude, forwardInches: available, climbInches});
        next.climbTurn = key;
        next.climbInches = climbInches;
        next.climbDeductions = deductions;
      }
      next.altitude = res.newAltitude;
      next.dustingActive = next.altitude > 0 && next.altitude < 1;
      message = `climbs ${climbInches}" to altitude ${next.altitude}" (${res.remainingForward}" forward remaining)`;
    } else if (mode === "descend") {
      if (next.diveSpeed > 0) throw new Error("Use dive or pullout while diving.");
      const amount = finite(payload.amount ?? 0.5, "Descent distance", {min: 0.25, max: 0.5});
      const candidate = Math.round((next.altitude - amount) * 4) / 4;
      if (candidate <= 0) {
        throw new Error("Use altitude mode 'land' to touch down at altitude 0\".");
      }
      next.altitude = candidate;
      next.dustingActive = next.altitude > 0 && next.altitude < 1;
      message = `descends ${amount}" to altitude ${next.altitude}"`;
    } else if (mode === "dive") {
      if (nextSpeed < 0) throw new Error("A helicopter cannot dive while flying backward.");
      const drop = nonnegative(payload.amount ?? 0.5, "Dive drop");
      if (drop <= 0) throw new Error("Dive drop must be greater than 0\".");
      const res = helicopterDiveStep({
        altitude: next.altitude,
        currentSpeed: Math.abs(nextSpeed),
        diveSpeed: next.diveSpeed,
        altitudeDrop: drop
      });
      next.altitude = res.newAltitude;
      next.diveSpeed = res.newDiveSpeed;
      nextSpeed = res.newSpeed;
      let ctrlNote = "";
      if (res.newSpeed >= 20) {
        // Compendium p. 27: diving 2"+ forward is a D1 maneuver (reduced by 2 sets of maneuver foils at > 60 mph, NOT improved tail).
        const diveDiff = Math.max(0, 1 + heliManeuverModifier({system: {...actor.system, speed: res.newSpeed}}));
        const ctrl = await resolveHeliControl({actor, speed: res.newSpeed, handling: nextHandling, difficulty: diveDiff, skill, roll: deps.roll, heli: next, isHazard: false});
        nextHandling = ctrl.handling;
        crash = ctrl.crash;
        ctrlNote = ctrl.note;
      }
      if (res.hitGround || !next.airborne) {
        next.airborne = false;
        next.flightPhase = "parked";
        next.altitude = 0;
        next.diveSpeed = 0;
        next.dustingActive = false;
        if (grasshopper) next.warmedUp = false;
        nextSpeed = 0;
        message = `dives ${drop}" and impacts the ground at ${res.newSpeed} mph${ctrlNote}`;
      } else {
        next.dustingActive = next.altitude > 0 && next.altitude < 1;
        message = `dives ${drop}" to altitude ${next.altitude}" (speed ${nextSpeed} mph, dive rate ${next.diveSpeed} mph${ctrlNote})`;
      }
    } else if (mode === "pullout") {
      if (next.diveSpeed <= 0) throw new Error("This aircraft is not currently diving.");
      const pull = nonnegative(payload.amount ?? 0.5, "Pullout climb");
      const res = helicopterDivePullout({
        altitude: next.altitude,
        currentSpeed: Math.abs(nextSpeed),
        diveSpeed: next.diveSpeed,
        pulloutClimb: pull
      });
      next.altitude = res.newAltitude;
      next.diveSpeed = res.newDiveSpeed;
      nextSpeed = res.newSpeed;
      if (res.hitGround) {
        next.airborne = false;
        next.flightPhase = "parked";
        next.altitude = 0;
        next.diveSpeed = 0;
        next.dustingActive = false;
        nextSpeed = 0;
        message = `attempts dive pull-out but strikes the ground`;
      } else {
        next.dustingActive = next.altitude > 0 && next.altitude < 1;
        message = `pulls out of dive (altitude ${next.altitude}", speed ${nextSpeed} mph, ${res.levelFlight ? "level flight restored" : `dive rate ${next.diveSpeed} mph`})`;
      }
    } else {
      // Safe landing (p. 26).
      if (next.diveSpeed > 0) throw new Error("Pull out of the dive before landing.");
      if (next.altitude > 0.5 + 1e-9) throw new Error("Descend to 1/2\" altitude or lower before landing.");
      if (Math.abs(nextSpeed) > 10) throw new Error("Slow to 10 mph or less before landing.");
      const onWater = Boolean(payload.onWater);
      if (onWater && !design.pontoons && !isWaterBody(body) && !isHoverBody(body)) {
        throw new Error("Landing on water requires pontoons or an amphibious hull.");
      }
      let bellyNote = "";
      if (design.retractableLandingGear && next.gearState !== "extended") {
        const ctrl = await resolveHeliControl({actor, speed: Math.abs(nextSpeed), handling: nextHandling, difficulty: 3, skill, roll: deps.roll, heli: next});
        nextHandling = ctrl.handling;
        crash = ctrl.crash;
        bellyNote = ` (belly landing with gear ${next.gearState}, D3 hazard${ctrl.note})`;
      }
      next.altitude = 0;
      next.airborne = false;
      next.flightPhase = "parked";
      next.diveSpeed = 0;
      next.onWater = onWater;
      next.dustingActive = false;
      if (next.gearState === "retracting") {
        next.gearState = "extended";
        next.gearTurnsLeft = 0;
      }
      if (grasshopper) next.warmedUp = false;
      if (onWater && design.pontoons && next.pontoonDPs.some(dp => dp <= 0) && next.pontoonSinkTurnsLeft === null) {
        next.pontoonSinkTurnsLeft = HELICOPTER_ACCESSORIES.pontoons.sinkTakeoffTurns;
      }
      nextSpeed = 0;
      message = `lands${onWater ? " on water" : ""}${bellyNote}`;
    }

    const landedGrasshopperPatch = {};
    if (grasshopper && !next.airborne && deps.designFor) {
      const stats = deps.designFor(actor);
      const basePerf = deps.faultedPerformance ? deps.faultedPerformance(actor, stats) : stats;
      const driverPenalty = actor.system.turnState?.driverPenalty ?? 0;
      landedGrasshopperPatch["system.acceleration"] = basePerf.acceleration;
      landedGrasshopperPatch["system.topSpeed"] = basePerf.topSpeed;
      landedGrasshopperPatch["system.handlingClass"] = stats.handlingClass - driverPenalty;
    }
    const patch = {
      "system.turnState.heli": replace(next),
      ...landedGrasshopperPatch,
      ...(nextSpeed !== (actor.system.speed ?? 0) ? {"system.speed": nextSpeed} : {}),
      ...(nextHandling !== (actor.system.handling ?? 0) ? {"system.handling": nextHandling} : {}),
      ...(crash ? {
        "system.turnState.firePenalty": crash.firePenalty,
        "system.turnState.specialAimBlocked": crash.firePenalty === null
      } : {})
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.heli ?? null, next)
        && (actor.system.speed ?? 0) === nextSpeed
        && (actor.system.handling ?? 0) === nextHandling
        && (landedGrasshopperPatch["system.acceleration"] === undefined || actor.system.acceleration === landedGrasshopperPatch["system.acceleration"])
        && (!crash || actor.system.turnState?.firePenalty === crash.firePenalty)
    );
    if (!saved.saved) throw new Error(`${actor.name}: helicopter altitude change was not saved.`);
    return `${actor.name}: ${message}.`;
  }

  if (action === "heliSystemToggle") {
    const systemKind = choice(payload.system, ["landingGear", "bombBay"], "helicopter system");
    const person = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(person.system) || !controlsAvailable(person.system)) throw new Error("This crew member cannot operate helicopter systems.");
    if (deps.barredPassenger?.(actor.system, person.id)) throw new Error("Passengers cannot use vehicle controls.");
    if (person.system.lastFired === key) throw new Error("This crew member has already used this turn's firing action.");

    const next = {...heli};
    let desc = "";
    if (systemKind === "landingGear") {
      if (!design.retractableLandingGear) throw new Error("This helicopter does not have retractable landing gear.");
      const target = choice(payload.action, ["retract", "extend"], "landing gear action");
      if (target === "retract") {
        if (!next.airborne) throw new Error("Landing gear can only be retracted while airborne.");
        if (next.gearState !== "extended") throw new Error(`Landing gear is currently ${next.gearState}.`);
        next.gearState = "retracting";
        next.gearTurnsLeft = 1;
        desc = "begins retracting landing gear (ready at start of next turn; +10 mph top speed once retracted)";
      } else {
        if (next.gearState !== "retracted") throw new Error(`Landing gear is currently ${next.gearState}.`);
        next.gearState = "extending";
        next.gearTurnsLeft = 1;
        desc = "begins extending landing gear (ready at start of next turn)";
      }
    } else {
      if (!installedWorking(actor.items?.contents ?? [], "bombBay")) throw new Error("This helicopter has no working bomb bay.");
      const target = choice(payload.action, ["open", "close"], "bomb bay action");
      if (target === "open") {
        if (next.bombBayState !== "closed") throw new Error(`Bomb bay is currently ${next.bombBayState}.`);
        next.bombBayState = "opening";
        next.bombBayTurnsLeft = 1;
        desc = "activates bomb bay doors to open (open at start of next turn; no underbody armor while open)";
      } else {
        if (next.bombBayState !== "open") throw new Error(`Bomb bay is currently ${next.bombBayState}.`);
        next.bombBayState = "closing";
        next.bombBayTurnsLeft = 1;
        desc = "activates bomb bay doors to close (closed at start of next turn)";
      }
    }

    const priorFired = person.system.lastFired ?? null;
    const fired = await confirmedWrite(() => person.update({"system.lastFired": key}), () => person.system.lastFired === key);
    if (!fired.saved) throw new Error(`${actor.name}: firing action could not be recorded; helicopter system unchanged.`);
    const saved = await confirmedWrite(
      () => actor.update({"system.turnState.heli": replace(next)}),
      () => sameFacts(actor.system.turnState?.heli ?? null, next)
    );
    if (!saved.saved) {
      await confirmedWrite(() => person.update({"system.lastFired": priorFired}), () => (person.system.lastFired ?? null) === priorFired);
      throw new Error(`${actor.name}: helicopter system state was not saved; firing action restored.`);
    }
    return `${actor.name}: ${person.name} ${desc} (firing action).`;
  }

  if (action === "heliDamagePart") {
    const part = choice(payload.part, ["mainRotor", "tailRotor", "skid", "pontoon", "landingGearWheel", "winchCable"], "helicopter part");
    const next = {...heli};
    let hazard = 0;
    let detail = "";
    let tirePatch = null;

    if (part === "mainRotor") {
      const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Rotor hit roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
      const dmg = rotorHitDamage(dieRoll);
      const before = next.mainRotorDP;
      const after = Math.max(0, before - dmg);
      next.mainRotorDP = after;
      if (before > 0 && after === 0) {
        if (design.cacr && !next.tailRotorLost) {
          // CACR p. 73: first destroyed main blade behaves like a lost stabilizing rotor; losing both drops the chopper.
          next.tailRotorLost = true;
          next.mainRotorDP = next.tailRotorDP;
          next.tailRotorDP = 0;
          hazard = 4;
          detail = `coaxial rotor blade destroyed (1d6=${dieRoll} -> ${dmg} dmg)! Behaves as lost stabilizing rotor (D4 hazard; involuntary CCW rotation each turn)`;
        } else {
          next.rotorsFailed = true;
          const impact = helicopterFreeFallSpeed(next.altitude, next.diveSpeed);
          detail = `main rotor destroyed (1d6=${dieRoll} -> ${dmg} dmg)! Helicopter enters free fall (impact speed ${impact} mph from ${next.altitude}")`;
        }
      } else {
        detail = `main rotor hit (1d6=${dieRoll} -> ${dmg} dmg; ${after}/${next.mainRotorMaxDP} DP left)`;
      }
    } else if (part === "tailRotor") {
      if (design.cacr) throw new Error("A coaxial counter-rotating blade helicopter has no separate tail rotor; damage mainRotor.");
      const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Rotor hit roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
      const dmg = rotorHitDamage(dieRoll);
      const before = next.tailRotorDP;
      const after = Math.max(0, before - dmg);
      next.tailRotorDP = after;
      if (before > 0 && after === 0) {
        next.tailRotorLost = true;
        hazard = 4;
        detail = `stabilizing rotor destroyed (1d6=${dieRoll} -> ${dmg} dmg)! D4 hazard; involuntary counter-clockwise rotation every turn until landed`;
      } else {
        detail = `stabilizing rotor hit (1d6=${dieRoll} -> ${dmg} dmg; ${after}/${next.tailRotorMaxDP} DP left)`;
      }
    } else if (part === "skid") {
      if (design.retractableLandingGear || !isHelicopterBody(body)) throw new Error("This aircraft has no landing skids.");
      const idx = finite(payload.index ?? 0, "Skid index", {min: 0, max: 1, integer: true});
      const dmg = finite(payload.damage, "Skid damage", {min: 1, integer: true});
      next.skidDPs[idx] = Math.max(0, next.skidDPs[idx] - dmg);
      detail = `skid #${idx + 1} takes ${dmg} dmg (${next.skidDPs[idx]} DP left)`;
    } else if (part === "pontoon") {
      if (!design.pontoons) throw new Error("This helicopter does not have pontoons.");
      const idx = finite(payload.index ?? 0, "Pontoon index", {min: 0, max: 1, integer: true});
      const dmg = finite(payload.damage, "Pontoon damage", {min: 1, integer: true});
      const before = next.pontoonDPs[idx];
      next.pontoonDPs[idx] = Math.max(0, before - dmg);
      let sinkNote = "";
      if (before > 0 && next.pontoonDPs[idx] === 0 && next.onWater && !next.airborne && next.pontoonSinkTurnsLeft === null) {
        next.pontoonSinkTurnsLeft = HELICOPTER_ACCESSORIES.pontoons.sinkTakeoffTurns;
        sinkNote = " — 3 turns to take off before sinking!";
      }
      detail = `pontoon #${idx + 1} takes ${dmg} dmg (${next.pontoonDPs[idx]} DP left${sinkNote})`;
    } else if (part === "landingGearWheel") {
      if (!design.retractableLandingGear) throw new Error("This helicopter does not have retractable landing gear.");
      if (next.gearState === "retracted") throw new Error("Retracted landing gear wheels are protected under underbody armor and cannot be targeted.");
      const tires = Array.isArray(actor.system.tires) ? actor.system.tires.map(t => ({...(t.toObject?.() ?? t)})) : [];
      const idx = finite(payload.index ?? 0, "Landing gear wheel index", {min: 0, max: Math.max(0, tires.length - 1), integer: true});
      if (!tires[idx]) throw new Error("Landing gear wheel record not found.");
      const dmg = finite(payload.damage, "Wheel damage", {min: 1, integer: true});
      tires[idx].value = Math.max(0, (tires[idx].value ?? 0) - dmg);
      tirePatch = tires;
      detail = `landing gear wheel #${idx + 1} takes ${dmg} dmg (${tires[idx].value} DP left)`;
    } else {
      if (!installedWorking(actor.items?.contents ?? [], "winch")) throw new Error("This helicopter has no working winch.");
      const dmg = finite(payload.damage, "Cable damage", {min: 1, integer: true});
      next.winchCableDP = Math.max(0, next.winchCableDP - dmg);
      detail = `winch cable takes ${dmg} dmg (${next.winchCableDP} DP left${next.winchCableDP === 0 ? "; cable severed!" : ""})`;
    }

    let skill = 0;
    if (hazard > 0) {
      try {
        const pilot = deps.crewActor(actor, payload.person, "driver");
        skill = Math.max(0, characterSkill(pilot.system, "helicopterPilot"));
      } catch { /* pilotless craft defaults to 0 */ }
    }
    const ctrl = hazard > 0
      ? await resolveHeliControl({actor, speed: Math.abs(actor.system.speed ?? 0), handling: actor.system.handling ?? 0, difficulty: hazard, skill, roll: deps.roll, heli: next})
      : {handling: actor.system.handling ?? 0, crash: null, grounded: false, note: ""};
    const rawHandling = next.rotorsFailed ? -6 : ctrl.handling;
    const grounded = ctrl.grounded ? groundedOutcome(actor, rawHandling, deps) : {patch: {}, handling: rawHandling};
    const nextHandling = grounded.handling;
    const patch = {
      "system.turnState.heli": replace(next),
      ...grounded.patch,
      ...(tirePatch ? {"system.tires": tirePatch} : {}),
      ...(nextHandling !== (actor.system.handling ?? 0) ? {"system.handling": nextHandling} : {}),
      ...(ctrl.crash ? {
        "system.turnState.firePenalty": ctrl.crash.firePenalty,
        "system.turnState.specialAimBlocked": ctrl.crash.firePenalty === null
      } : {})
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.heli ?? null, next)
        && (actor.system.handling ?? 0) === nextHandling
        && (!ctrl.grounded || (actor.system.speed ?? 0) === 0)
        && (!ctrl.crash || actor.system.turnState?.firePenalty === ctrl.crash.firePenalty)
        && (!tirePatch || (actor.system.tires?.[payload.index ?? 0]?.value ?? -1) === tirePatch[payload.index ?? 0].value)
    );
    if (!saved.saved) throw new Error(`${actor.name}: helicopter part damage was not saved.`);
    return `${actor.name}: ${detail}${ctrl.note}.`;
  }

  if (action === "heliCrash") {
    const difficulty = finite(payload.difficulty ?? 3, "Difficulty", {min: 0, integer: true});
    const skill = finite(payload.skill ?? 0, "Skill", {integer: true});
    const modifier = finite(payload.modifier ?? 0, "Modifier", {integer: true});
    const next = {...heli};
    const outcome = await applyCrashTable4({
      actor,
      heli: next,
      speed: Math.abs(actor.system.speed ?? 0),
      difficulty,
      skill,
      modifier,
      roll: deps.roll
    });
    const rawHandling = outcome.result.kind === "spinout" || outcome.result.rotorsFail || next.rotorsFailed
      ? -6
      : (actor.system.handling ?? 0);
    const grounded = outcome.grounded ? groundedOutcome(actor, rawHandling, deps) : {patch: {}, handling: rawHandling};
    const nextHandling = grounded.handling;
    const patch = {
      "system.turnState.heli": replace(next),
      ...grounded.patch,
      "system.turnState.firePenalty": outcome.result.firePenalty,
      "system.turnState.specialAimBlocked": outcome.result.firePenalty === null,
      ...(nextHandling !== (actor.system.handling ?? 0) ? {"system.handling": nextHandling} : {})
    };
    const saved = await confirmedWrite(
      () => actor.update(patch),
      () => sameFacts(actor.system.turnState?.heli ?? null, next)
        && (actor.system.handling ?? 0) === nextHandling
        && (!outcome.grounded || (actor.system.speed ?? 0) === 0)
        && actor.system.turnState?.firePenalty === outcome.result.firePenalty
        && Boolean(actor.system.turnState?.specialAimBlocked) === (outcome.result.firePenalty === null)
    );
    if (!saved.saved) throw new Error(`${actor.name}: Crash Table 4 outcome was not saved.`);
    return `${actor.name}: ${outcome.note}${outcome.result.firePenalty === null ? "; no aimed fire" : outcome.result.firePenalty < 0 ? `; fire ${outcome.result.firePenalty}` : ""}.`;
  }

  throw new Error(`Unsupported helicopter action: ${action}`);
}

/**
 * Advances helicopter and grasshopper turn-end state inside phase 5:
 * - takeoff progression (grasshopper unfold -> 3-turn warm-up -> 1-turn liftoff -> airborne at 0.25")
 * - landing gear retract/extend (+10 mph top speed synced) and bomb bay open/close transitions
 * - damaged pontoon sinking countdown on water (3 turns to take off)
 * - engine-out autorotation (-5 mph forward, -0.5" altitude, Crash Table 4 check; replaces generic coasting)
 * - pre-Phase-1 Rotor Failure check when rotors were previously damaged
 * - involuntary CCW rotation reminder when stabilizing rotor is lost
 */
export async function heliEndTurn(actor, state, update, {roll, engineOut = false, driverOut = false, driver = null, designFor, faultedPerformance}) {
  const design = actor.system.design;
  if (!isAirCapable(design) || actor.system.destroyed) return [];
  const saved = actor.system.turnState?.heli;
  // Grounded grasshoppers that have never initiated flight do not run helicopter turn-end logic.
  if (!isHelicopterBody(design?.body) && (!saved || (!saved.airborne && saved.flightPhase === "parked"))) return [];

  const heli = heliStateOf(actor);
  const reports = [];
  let changed = false;
  const rawSpeed = update["system.speed"] ?? actor.system.speed ?? 0;
  const sign = Math.sign(rawSpeed) || 1;
  let speed = Math.abs(rawSpeed);

  // Clear warmedUp if the aircraft is parked with its engine off/out (p. 26: warm-up skipped only while rotors stay spun up).
  if (!heli.airborne && heli.flightPhase === "parked" && engineOut && heli.warmedUp) {
    heli.warmedUp = false;
    changed = true;
  }

  // A warmed-up helicopter in `liftoff` completes liftoff within the current turn if it has not already sunk before this pass.
  const pilotQualified = !driverOut && Boolean(driver) && !helicopterPilotRefusal(characterSkill(driver.system, "helicopterPilot"));
  const sunkBeforePass = Boolean(heli.onWater && heli.pontoonSinkTurnsLeft === 0);
  if (heli.flightPhase === "liftoff") {
    if (engineOut || !pilotQualified || heli.rotorsFailed || sunkBeforePass) {
      heli.flightPhase = "parked";
      if (engineOut || heli.rotorsFailed || sunkBeforePass) heli.warmedUp = false;
      changed = true;
      reports.push(`${actor.name}: liftoff aborted${sunkBeforePass ? " (sunk too far to take off)" : ""}.`);
    } else {
      heli.flightPhase = "airborne";
      heli.airborne = true;
      heli.altitude = 0.25;
      heli.diveSpeed = 0;
      heli.onWater = false;
      heli.pontoonSinkTurnsLeft = null;
      heli.dustingActive = true;
      const stats = designFor ? designFor(actor) : null;
      const liftAccel = isHelicopterBody(design.body)
        ? (actor.system.acceleration ?? 5)
        : (stats?.grasshopper?.airAcceleration ?? 5);
      speed = liftAccel;
      update["system.speed"] = liftAccel;
      if (design.grasshopper && stats?.grasshopper) {
        const driverPenalty = actor.system.turnState?.driverPenalty ?? 0;
        const airHC = stats.grasshopper.airHC - driverPenalty;
        update["system.acceleration"] = stats.grasshopper.airAcceleration;
        update["system.topSpeed"] = stats.grasshopper.airTopSpeed;
        update["system.handlingClass"] = airHC;
        update["system.handling"] = Math.max(-6, Math.min(actor.system.handling ?? airHC, airHC));
      }
      changed = true;
      reports.push(`${actor.name}: lifts off to altitude 0.25" at ${liftAccel} mph.`);
    }
  }

  // Damaged pontoons on water countdown (p. 73: 3 turns to take off before sinking).
  // Runs after liftoff so the 3rd/final turn ("1 turn left") can lift off, but before unfolding/warmingUp so
  // unfinished warm-ups abort as soon as the 3-turn window expires.
  if (!heli.airborne && heli.onWater && heli.pontoonSinkTurnsLeft !== null && heli.pontoonSinkTurnsLeft > 0) {
    heli.pontoonSinkTurnsLeft = Math.max(0, heli.pontoonSinkTurnsLeft - 1);
    changed = true;
    if (heli.pontoonSinkTurnsLeft === 0) {
      if (["unfolding", "warmingUp"].includes(heli.flightPhase)) {
        heli.flightPhase = "parked";
        heli.unfoldTurnsLeft = 0;
        heli.warmupTurnsLeft = 0;
        heli.warmedUp = false;
      }
      reports.push(`${actor.name}: damaged pontoon helicopter has sunk too far to take off (completely submerged in 10 turns).`);
    } else {
      reports.push(`${actor.name}: damaged pontoon sinking — ${heli.pontoonSinkTurnsLeft} turn${heli.pontoonSinkTurnsLeft === 1 ? "" : "s"} left to take off.`);
    }
  }
  const sunkOnWater = Boolean(heli.onWater && heli.pontoonSinkTurnsLeft === 0);

  // Takeoff progression for multi-turn phases (pp. 26, 74).
  if (heli.flightPhase === "unfolding") {
    if (engineOut || !pilotQualified || sunkOnWater) {
      heli.flightPhase = "parked";
      heli.unfoldTurnsLeft = 0;
      heli.warmupTurnsLeft = 0;
      heli.warmedUp = false;
      changed = true;
      reports.push(`${actor.name}: rotor deployment aborted (${sunkOnWater ? "sunk too far to take off" : "engine or qualified pilot unavailable"}).`);
    } else {
      heli.unfoldTurnsLeft = Math.max(0, heli.unfoldTurnsLeft - 1);
      changed = true;
      if (heli.unfoldTurnsLeft === 0) {
        heli.flightPhase = "warmingUp";
        reports.push(`${actor.name}: grasshopper rotors unfolded; beginning 3-turn rotor warm-up.`);
      }
    }
  } else if (heli.flightPhase === "warmingUp") {
    if (engineOut || !pilotQualified || sunkOnWater) {
      heli.flightPhase = "parked";
      heli.warmupTurnsLeft = 0;
      heli.warmedUp = false;
      changed = true;
      reports.push(`${actor.name}: rotor warm-up aborted (${sunkOnWater ? "sunk too far to take off" : "engine or qualified pilot unavailable"}).`);
    } else {
      heli.warmupTurnsLeft = Math.max(0, heli.warmupTurnsLeft - 1);
      changed = true;
      if (heli.warmupTurnsLeft === 0) {
        heli.warmedUp = true;
        heli.flightPhase = "liftoff";
        reports.push(`${actor.name}: rotors warmed up; lifting off next turn.`);
      } else {
        reports.push(`${actor.name}: rotor warm-up (${heli.warmupTurnsLeft} turn${heli.warmupTurnsLeft === 1 ? "" : "s"} remaining).`);
      }
    }
  }

  // Retractable landing gear transition (p. 73).
  if (heli.gearState === "retracting" || heli.gearState === "extending") {
    heli.gearTurnsLeft = Math.max(0, heli.gearTurnsLeft - 1);
    changed = true;
    if (heli.gearTurnsLeft === 0) {
      const retracted = heli.gearState === "retracting";
      heli.gearState = retracted ? "retracted" : "extended";
      if (designFor) {
        const stats = designFor(actor);
        const baseTop = faultedPerformance ? faultedPerformance(actor, stats).topSpeed : stats.topSpeed;
        update["system.topSpeed"] = heliEffectiveTopSpeed({...actor.system, turnState: {...actor.system.turnState, heli}}, baseTop);
      }
      reports.push(`${actor.name}: landing gear ${retracted ? "retracted (+10 mph top speed, wheels protected)" : "extended"}.`);
    }
  }

  // Bomb bay transition (p. 73).
  if (heli.bombBayState === "opening" || heli.bombBayState === "closing") {
    heli.bombBayTurnsLeft = Math.max(0, heli.bombBayTurnsLeft - 1);
    changed = true;
    if (heli.bombBayTurnsLeft === 0) {
      const opened = heli.bombBayState === "opening";
      heli.bombBayState = opened ? "open" : "closed";
      reports.push(`${actor.name}: bomb bay doors ${opened ? "open (no underbody armor while open)" : "closed"}.`);
    }
  }

  // Free-fall reminder when rotors have failed while airborne (p. 27).
  if (heli.airborne && heli.rotorsFailed) {
    const impact = helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed);
    reports.push(`${actor.name}: rotors failed — in free fall from altitude ${heli.altitude}" (impact speed ${impact} mph; GM adjudicates ground collision).`);
  }

  // Airborne turn-end mechanics (pp. 12, 27).
  if (heli.airborne && !heli.rotorsFailed) {
    // Engine-out autorotation or pilot incapacitated/absent uncontrolled descent (p. 27):
    // -5 mph/turn (preserving travel direction), -0.5"/turn altitude, Crash Table 4 at turn boundary.
    if (engineOut || driverOut) {
      const pilotSkill = !driverOut && driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
      speed = Math.max(0, speed - 5);
      heli.altitude = Math.max(0, Math.round((heli.altitude - 0.5) * 4) / 4);
      update["system.speed"] = speed === 0 ? 0 : sign * speed;
      changed = true;
      const crashOutcome = await applyCrashTable4({actor, heli, speed, difficulty: 3, skill: pilotSkill, roll});
      update["system.turnState.firePenalty"] = crashOutcome.result.firePenalty;
      update["system.turnState.specialAimBlocked"] = crashOutcome.result.firePenalty === null;
      if (crashOutcome.result.kind === "spinout" || crashOutcome.result.rotorsFail || heli.rotorsFailed) {
        update["system.handling"] = -6;
      }
      const cause = engineOut ? "engine-out autorotation" : "uncontrolled flight (no conscious pilot)";
      if (heli.altitude === 0) {
        heli.airborne = false;
        heli.flightPhase = "parked";
        heli.diveSpeed = 0;
        heli.dustingActive = false;
        if (engineOut || design.grasshopper) heli.warmedUp = false;
        const postHandling = update["system.handling"] ?? actor.system.handling ?? 0;
        const grounded = groundedOutcome(actor, postHandling, {designFor, faultedPerformance});
        Object.assign(update, grounded.patch);
        if (grounded.handling !== postHandling) update["system.handling"] = grounded.handling;
        reports.push(`${actor.name}: ${cause} touches down (speed ${sign < 0 ? -speed : speed} mph -> 0 mph; ${crashOutcome.note}).`);
      } else {
        reports.push(`${actor.name}: ${cause} slows to ${sign < 0 ? -speed : speed} mph, drops 0.5" to altitude ${heli.altitude}" (${crashOutcome.note}).`);
      }
    }

    // Previously damaged rotors must roll on Rotor Failure Table before Phase 1 every turn (p. 12).
    if (heli.airborne && heli.rotorsDamaged && !heli.rotorsFailed) {
      const rfDice = (await roll("2d6")).total;
      const plant = actor.items?.find?.(i => i.system?.kind === "plant");
      const plantDamaged = Boolean(plant && plant.system.durability.value < plant.system.durability.max);
      const rotorDamaged = heli.mainRotorDP < heli.mainRotorMaxDP || heli.tailRotorDP < heli.tailRotorMaxDP;
      const check = rotorFailureCheck({dice: rfDice, speed, engineDamaged: plantDamaged, rotorDamaged, previouslyDamaged: true});
      changed = true;
      if (check.failed) {
        heli.rotorsFailed = true;
        const impact = helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed);
        update["system.handling"] = -6;
        reports.push(`${actor.name}: damaged rotor check 2d6=${rfDice} (total ${check.total}) -> rotors fail! Free-fall impact ${impact} mph from ${heli.altitude}".`);
      } else {
        reports.push(`${actor.name}: damaged rotor check 2d6=${rfDice} (total ${check.total}) -> rotors hold.`);
      }
    }

    // Tail rotor loss reminder (p. 27).
    if (heli.airborne && heli.tailRotorLost && !heli.rotorsFailed) {
      reports.push(`${actor.name}: stabilizing rotor destroyed — involuntary counter-clockwise rotation required next turn.`);
    }

    const dusting = heli.airborne && heli.altitude > 0 && heli.altitude < 1;
    if (dusting !== heli.dustingActive) {
      heli.dustingActive = dusting;
      changed = true;
    }
  }

  if (changed) {
    update["system.turnState.heli"] = replace(heli);
  }
  return reports;
}
