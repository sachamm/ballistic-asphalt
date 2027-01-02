// SPDX-License-Identifier: GPL-3.0-only
import {workingWaterHull} from "./amphibious.mjs";
import {waterPerformance} from "../rules/amphibious.mjs";
// Helicopters and grasshoppers in play (issue #28 Track C; Compendium 1990 pp. 11-12, 26-27, 38, 41, 72-74).
import {
  HELICOPTER_ACCESSORIES, HELICOPTER_BODIES, HELICOPTER_MAX_REVERSE_SPEED, HELICOPTER_SKID_DP, GRASSHOPPER_SPEC,
  isHelicopterBody, helicopterPilotRefusal, rotorHitDamage, helicopterClimb, helicopterClimbDeductions, helicopterDiveStep,
  helicopterDivePullout, helicopterFreeFallSpeed, helicopterCrashResult, rotorFailureCheck
} from "../rules/helicopters.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {isDeluxeRuleset, phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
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
const quarter = value => Math.round(value * 4) / 4;
const crashFormula = ruleset => isDeluxeRuleset(ruleset) ? "1d6" : "2d6";

export const HELICOPTER_ACTIONS = Object.freeze(["heliTakeoff", "heliAltitude", "heliSystemToggle", "heliDamagePart", "heliCrash"]);
export const isAirCapable = design => isHelicopterBody(design?.body) || Boolean(design?.grasshopper);

function requireAirVehicle(actor) {
  if (actor?.type !== "vehicle") throw new Error("This helicopter action requires a vehicle.");
  if (!isAirCapable(actor.system?.design)) throw new Error("This action applies only to helicopters and convertible helicopters.");
}

function defaultRotorDPs(design) {
  const body = design?.body;
  if (!isHelicopterBody(body)) return {mainMax: GRASSHOPPER_SPEC.mainRotorDP, tailMax: GRASSHOPPER_SPEC.tailRotorDP};
  const [, , , , , baseMain, baseTail] = HELICOPTER_BODIES[body];
  const mainMax = baseMain + Number(design.extraMainBlades ?? 0) + Number(design.mainRotorArmor ?? 0);
  const tailMax = design.cacr ? mainMax : baseTail + Number(design.extraTailBlades ?? 0) + Number(design.tailRotorArmor ?? 0);
  return {mainMax, tailMax};
}

function heliStateOf(actor) {
  const design = actor.system?.design ?? {};
  const saved = actor.system?.turnState?.heli;
  const src = saved && typeof saved === "object" ? structuredClone(saved) : {};
  const {mainMax, tailMax} = defaultRotorDPs(design);
  const skidMax = isHelicopterBody(design.body) && !design.retractableLandingGear ? HELICOPTER_SKID_DP[design.body] : 0;
  const pontoonMax = design.pontoons ? HELICOPTER_ACCESSORIES.pontoons.dp : 0;
  const airborne = Boolean(src.airborne);
  const altitude = src.altitude ?? 0;
  return {
    airborne: false, altitude: 0, diveSpeed: 0,
    flightPhase: airborne ? "airborne" : "parked", unfoldTurnsLeft: 0, warmupTurnsLeft: 0, warmedUp: airborne,
    mainRotorMaxDP: mainMax, mainRotorDP: mainMax, tailRotorMaxDP: tailMax, tailRotorDP: tailMax,
    rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
    onWater: false, pontoonSinkTurnsLeft: null,
    gearState: design.retractableLandingGear ? "extended" : "none", gearTurnsLeft: 0,
    bombBayState: "closed", bombBayTurnsLeft: 0,
    winchCableDP: HELICOPTER_ACCESSORIES.winch.cableDP,
    dustingActive: Boolean(airborne && altitude > 0 && altitude < 1),
    ...src,
    skidDPs: Array.isArray(src.skidDPs) ? src.skidDPs : [skidMax, skidMax],
    pontoonDPs: Array.isArray(src.pontoonDPs) ? src.pontoonDPs : [pontoonMax, pontoonMax]
  };
}

function parkHeli(heli, clearWarmup = false) {
  heli.airborne = false;
  heli.flightPhase = "parked";
  heli.altitude = 0;
  heli.diveSpeed = 0;
  heli.dustingActive = false;
  if (clearWarmup) heli.warmedUp = false;
}

function rotorDamagedFlags(actor, heli) {
  const plant = actor.items?.find?.(i => i.system?.kind === "plant");
  return {
    engineDamaged: Boolean(plant && plant.system.durability.value < plant.system.durability.max),
    rotorDamaged: heli.mainRotorDP < heli.mainRotorMaxDP || heli.tailRotorDP < heli.tailRotorMaxDP
  };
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
  const design = actor?.system?.design, isHeli = isHelicopterBody(design?.body), heli = actor?.system?.turnState?.heli;
  const takeoffHopper = Boolean(design?.grasshopper) && ["unfolding", "warmingUp", "liftoff"].includes(heli?.flightPhase);
  const airborneHopper = Boolean(design?.grasshopper) && Boolean(heli?.airborne);
  if (!isHeli && !airborneHopper && !takeoffHopper) return "";
  if (takeoffHopper && targetSpeed !== 0) return "A convertible helicopter in takeoff sequence cannot change ground speed; remain at 0 mph until liftoff.";
  if (!controller) return "Assign a pilot with Helicopter Pilot skill first.";
  const skillErr = helicopterPilotRefusal(characterSkill(controller.system, "helicopterPilot"));
  if (skillErr) return skillErr;
  if (heli?.rotorsFailed) return "Rotors have failed; the aircraft is in free fall and cannot change speed.";
  if (isHeli && !heli?.airborne && targetSpeed !== 0) return "A parked helicopter must complete takeoff before changing flight speed.";
  if (targetSpeed < -HELICOPTER_MAX_REVERSE_SPEED) return `A helicopter cannot fly backward faster than ${HELICOPTER_MAX_REVERSE_SPEED} mph.`;
  if (Math.abs(actor.system.speed ?? 0) - Math.abs(targetSpeed) > 15) return "A helicopter cannot decelerate by more than 15 mph in a turn.";
  return "";
}

// Recomputes only the unpaid portion of committed climb horizontal deductions when speed changes in the same turn (p. 26).
export function heliRecomputeClimbForSpeed(actor, targetSpeed, state, {turnKey, spent = 0}) {
  const heli = actor?.system?.turnState?.heli;
  if (!heli || heli.climbTurn !== turnKey(state) || !(heli.climbInches > 0)) return null;
  const ruleset = activeRuleset(state), totalPhases = phasesPerTurn(ruleset);
  const existing = Array.isArray(heli.climbDeductions) ? heli.climbDeductions : Array(totalPhases).fill(0);
  let alreadyPaid = 0;
  for (let p = 1; p < state.phase; p++) alreadyPaid += Number(existing[p - 1] ?? 0) || 0;
  const unpaidForward = Math.max(0, quarter(heli.climbInches * 2 - alreadyPaid));
  if (unpaidForward <= 0) return null;
  const {deductions} = helicopterClimbDeductions({schedule: movementSchedule(targetSpeed, {ruleset}), phase: state.phase, spent, climbInches: unpaidForward / 2, ruleset});
  for (let p = 1; p < state.phase; p++) deductions[p - 1] = Number(existing[p - 1] ?? 0) || 0;
  return deductions;
}

const foilActive = (system, minSets) => {
  const design = system?.design;
  if (!isAirCapable(design) || Number(design?.maneuverFoils ?? 0) + Number(Boolean(design?.weaponWingSize)) < minSets) return false;
  if (!isHelicopterBody(design?.body) && !system?.turnState?.heli?.airborne) return false;
  return Math.abs(system?.speed ?? 0) > HELICOPTER_ACCESSORIES.maneuverFoil.minSpeed;
};
export const heliHandlingBonus = system => foilActive(system, 1) ? 1 : 0;
export const heliManeuverModifier = actor => foilActive(actor?.system, 2) ? -1 : 0;

// Improved tail assembly (p. 73): -1 hazard HC penalty at >= 60 mph while rear armor is intact.
export function heliHazardReduction(actor) {
  const system = actor?.system, design = system?.design;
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

// Effective performance for helicopters and airborne grasshoppers (p. 74).
export function heliEffectivePerformance(system, stats, basePerf) {
  const design = system?.design;
  if (design?.grasshopper && system?.turnState?.heli?.airborne && stats?.grasshopper) {
    return {acceleration: stats.grasshopper.airAcceleration, topSpeed: stats.grasshopper.airTopSpeed, handlingClass: stats.grasshopper.airHC + heliHandlingBonus(system)};
  }
  if (isHelicopterBody(design?.body)) return {acceleration: basePerf.acceleration, topSpeed: heliEffectiveTopSpeed(system, basePerf.topSpeed), handlingClass: null};
  return {acceleration: basePerf.acceleration, topSpeed: basePerf.topSpeed, handlingClass: null};
}

export const heliBombBayOpen = system => isAirCapable(system?.design) && system?.turnState?.heli?.bombBayState === "open";

// Retracted landing gear wheels are shielded behind underbody armor and cannot be targeted directly (p. 73).
export function heliRetractedWheelRefusal(actor) {
  if (actor?.type !== "vehicle" || !isAirCapable(actor.system?.design)) return null;
  if (actor.system?.turnState?.heli?.gearState === "retracted") {
    return "Landing gear is retracted; wheels are protected behind underbody armor and cannot be targeted directly.";
  }
  return null;
}

export function helicopterSheetStatus(system) {
  if (!isAirCapable(system?.design)) return null;
  const h = heliStateOf({system});
  return {
    isGrasshopper: Boolean(system.design.grasshopper), airborne: h.airborne, altitude: h.altitude, diveSpeed: h.diveSpeed,
    flightPhase: h.flightPhase, unfoldTurnsLeft: h.unfoldTurnsLeft, warmupTurnsLeft: h.warmupTurnsLeft, warmedUp: h.warmedUp,
    mainRotorDP: h.mainRotorDP, mainRotorMaxDP: h.mainRotorMaxDP, tailRotorDP: h.tailRotorDP, tailRotorMaxDP: h.tailRotorMaxDP,
    rotorsDamaged: h.rotorsDamaged, rotorsFailed: h.rotorsFailed, tailRotorLost: h.tailRotorLost,
    skidDPs: h.skidDPs, pontoonDPs: h.pontoonDPs, onWater: h.onWater, pontoonSinkTurnsLeft: h.pontoonSinkTurnsLeft,
    gearState: h.gearState, gearTurnsLeft: h.gearTurnsLeft, bombBayState: h.bombBayState, bombBayTurnsLeft: h.bombBayTurnsLeft,
    dustingActive: h.dustingActive
  };
}

async function applyCrashTable4({actor, heli, speed, difficulty, skill = 0, modifier = 0, roll, ruleset}) {
  const formula = crashFormula(ruleset);
  const dice = (await roll(formula)).total;
  const result = helicopterCrashResult({dice, speed, difficulty, skill, modifier, ruleset});
  const notes = [`Crash Table 4 (${formula}=${dice}, total ${result.total}: ${result.kind})`];
  let grounded = false;
  if (result.altitudeLoss > 0 && heli.airborne) {
    heli.altitude = Math.max(0, quarter(heli.altitude - result.altitudeLoss));
    if (heli.altitude === 0) {
      parkHeli(heli, Boolean(actor.system.design?.grasshopper));
      grounded = true;
      notes.push("strikes the ground!");
    }
  }
  if (result.diveSpeed && heli.airborne) heli.diveSpeed = Math.max(heli.diveSpeed ?? 0, result.diveSpeed);
  let rotorResult = null;
  if (result.rotorsFail) {
    heli.rotorsFailed = true;
    notes.push(`rotors fail — free-fall impact ${helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed)} mph!`);
  } else if (result.rotorCheck) {
    const rfDice = (await roll("2d6")).total;
    rotorResult = rotorFailureCheck({dice: rfDice, speed, ...rotorDamagedFlags(actor, heli), previouslyDamaged: Boolean(heli.rotorsDamaged)});
    if (rotorResult.status === "damaged") {
      heli.rotorsDamaged = true;
      notes.push(`Rotor Failure 2d6=${rfDice} (total ${rotorResult.total}) -> rotors damaged (roll before Phase 1 each turn)`);
    } else if (rotorResult.failed) {
      heli.rotorsFailed = true;
      notes.push(`Rotor Failure 2d6=${rfDice} (total ${rotorResult.total}) -> rotors fail! Free-fall impact ${helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed)} mph`);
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
    const water = workingWaterHull(actor);
    if (actor.system.amphibious?.water && !water)
      patch["system.amphibious"] = {water:false,pending:null,due:null};
    const stats = water ? waterPerformance(designFor(actor)) : designFor(actor);
    const basePerf = faultedPerformance ? faultedPerformance(actor, stats) : stats;
    const hc = stats.handlingClass - (actor.system.turnState?.driverPenalty ?? 0);
    patch["system.acceleration"] = basePerf.acceleration;
    patch["system.topSpeed"] = basePerf.topSpeed;
    patch["system.handlingClass"] = hc;
    nextHandling = Math.max(-6, Math.min(handling, hc));
  }
  return {patch, handling: nextHandling};
}

async function resolveHeliControl({actor, speed, handling, difficulty, skill = 0, roll, heli, isHazard = true, ruleset}) {
  const effectiveDiff = isHazard ? Math.max(0, difficulty - heliHazardReduction(actor)) : difficulty;
  if (effectiveDiff <= 0) return {handling, crash: null, grounded: false, note: ""};
  const req = controlRequirement({speed, handling, difficulty: effectiveDiff, ruleset});
  let success = true, controlRoll = null;
  if (req.target >= 7) success = false;
  else if (req.target > 0) {
    controlRoll = (await roll("1d6")).total;
    success = controlCheck({speed, handling, difficulty: effectiveDiff, roll: controlRoll, ruleset}).success;
  }
  if (success) return {handling: req.handling, crash: null, grounded: false, note: req.target > 0 ? `; control 1d6=${controlRoll} vs ${req.target} passed` : ""};
  const crashOutcome = await applyCrashTable4({actor, heli, speed, difficulty: effectiveDiff, skill, roll, ruleset});
  const nextHandling = crashOutcome.result.kind === "spinout" || crashOutcome.result.rotorsFail || heli.rotorsFailed ? -6 : req.handling;
  return {
    handling: nextHandling, crash: crashOutcome.result, grounded: crashOutcome.grounded,
    note: `; control ${req.target >= 7 ? "auto-fail" : `1d6=${controlRoll} vs ${req.target} failed`} -> ${crashOutcome.note}`
  };
}

async function saveHeliOutcome(actor, heli, {grounded = false, rawHandling, firePenalty, extraPatch = {}, extraCheck = () => true, label, deps = {}}) {
  const g = grounded ? groundedOutcome(actor, rawHandling, deps) : {patch: {}, handling: rawHandling};
  const finalHandling = g.handling;
  const patch = {
    ...extraPatch, ...g.patch, "system.turnState.heli": replace(heli),
    ...(finalHandling !== (actor.system.handling ?? 0) ? {"system.handling": finalHandling} : {}),
    ...(firePenalty !== undefined ? {"system.turnState.firePenalty": firePenalty} : {})
  };
  const expectedSpeed = patch["system.speed"];
  const saved = await confirmedWrite(
    () => actor.update(patch),
    () => sameFacts(actor.system.turnState?.heli ?? null, heli)
      && (actor.system.handling ?? 0) === finalHandling
      && (expectedSpeed === undefined || (actor.system.speed ?? 0) === expectedSpeed)
      && (firePenalty === undefined || actor.system.turnState?.firePenalty === firePenalty)
      && extraCheck()
  );
  if (!saved.saved) throw new Error(`${actor.name}: ${label} was not saved.`);
  return finalHandling;
}

const firePenaltyText = fp => fp === null ? "; no aimed fire" : fp < 0 ? `; fire ${fp}` : "";

// Resolve an airborne helicopter/grasshopper hazard via control check + Crash Table 4 and preserve `turnState.hazard`.
export async function heliResolveHazard(actor, difficulty, state, {driver = null, roll, phase = "", designFor, faultedPerformance}) {
  const ruleset = activeRuleset(state);
  const heli = heliStateOf(actor), heliTail = heliHazardReduction(actor), effectiveHazard = Math.max(0, difficulty - heliTail);
  if (heliTail > 0 && effectiveHazard === 0) return `${actor.name}: improved tail assembly absorbs the D${difficulty} hazard at ${Math.abs(actor.system.speed ?? 0)} mph.`;
  const skill = driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
  const ctrl = await resolveHeliControl({actor, speed: Math.abs(actor.system.speed ?? 0), handling: actor.system.handling ?? 0, difficulty, skill, roll, heli, isHazard: true, ruleset});
  const nextHazard = effectiveHazard > 0 && state?.active && phase ? hazardRecord(actor.system.turnState, phase, effectiveHazard) : null;
  const finalHandling = await saveHeliOutcome(actor, heli, {
    grounded: ctrl.grounded, rawHandling: ctrl.handling, firePenalty: ctrl.crash ? ctrl.crash.firePenalty : undefined,
    extraPatch: nextHazard ? {"system.turnState.hazard": replace(nextHazard)} : {},
    extraCheck: () => !nextHazard || sameFacts(actor.system.turnState?.hazard ?? null, nextHazard),
    label: "airborne hazard outcome", deps: {designFor, faultedPerformance}
  });
  return `${actor.name}: D${effectiveHazard} hazard -> handling ${finalHandling}${ctrl.note}.`;
}

// Resolve an airborne helicopter/grasshopper maneuver check via Crash Table 4 (never ground Crash Table 1 skid).
export async function heliResolveManeuver(actor, difficulty, state, {driver = null, roll, designFor, faultedPerformance}) {
  const ruleset = activeRuleset(state);
  const heli = heliStateOf(actor), skill = driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
  const ctrl = await resolveHeliControl({actor, speed: Math.abs(actor.system.speed ?? 0), handling: actor.system.handling ?? 0, difficulty, skill, roll, heli, isHazard: false, ruleset});
  const finalHandling = await saveHeliOutcome(actor, heli, {
    grounded: ctrl.grounded, rawHandling: ctrl.handling, firePenalty: ctrl.crash ? ctrl.crash.firePenalty : undefined,
    label: "airborne maneuver outcome", deps: {designFor, faultedPerformance}
  });
  return `D${difficulty} airborne maneuver -> handling ${finalHandling}${ctrl.note}`;
}

// Forced Crash Table 4 roll (e.g. helicopter decelerating > 10 mph up to 15 mph; p. 26).
export async function heliForcedCrash(actor, {speed, difficulty = 3, skill = 0, modifier = 0, extraPatch = {}, roll, designFor, faultedPerformance, state = null, ruleset = activeRuleset(state)}) {
  const heli = heliStateOf(actor), cleanExtra = {...extraPatch};
  if (cleanExtra["system.turnState.heli.climbDeductions"] !== undefined) {
    heli.climbDeductions = cleanExtra["system.turnState.heli.climbDeductions"];
    delete cleanExtra["system.turnState.heli.climbDeductions"];
  }
  const outcome = await applyCrashTable4({actor, heli, speed, difficulty, skill, modifier, roll, ruleset});
  if (outcome.grounded) {
    delete heli.climbTurn; delete heli.climbInches; delete heli.climbDeductions;
    if ("system.turnState.stopStamp" in cleanExtra) cleanExtra["system.turnState.stopStamp"] = null;
  }
  const rawHandling = outcome.result.kind === "spinout" || outcome.result.rotorsFail || heli.rotorsFailed ? -6 : (actor.system.handling ?? 0);
  await saveHeliOutcome(actor, heli, {
    grounded: outcome.grounded, rawHandling, firePenalty: outcome.result.firePenalty,
    extraPatch: cleanExtra, label: "Crash Table 4 outcome", deps: {designFor, faultedPerformance}
  });
  return `${outcome.note}${firePenaltyText(outcome.result.firePenalty)}`;
}

function resolveFlightController(actor, payload, state, deps) {
  const activeId = deps.controllerId ? deps.controllerId(actor.system) : null;
  if (payload.person && activeId && payload.person !== activeId) throw new Error("Only the active pilot at the controls can operate flight controls.");
  const controller = deps.crewActor(actor, activeId || null, "driver", {driving: true});
  if (payload.person && controller.id !== payload.person) throw new Error("Only the active pilot at the controls can operate flight controls.");
  if (!conscious(controller.system) || !controlsAvailable(controller.system)) throw new Error("This pilot cannot control the helicopter.");
  const subErr = deps.substituteSpeedRefusal?.(actor.system, controller.system, state);
  if (subErr) throw new Error(subErr);
  return controller;
}

export async function helicopterAction(actor, action, payload, state, user, deps) {
  requireAirVehicle(actor);
  const design = actor.system.design, body = design.body, grasshopper = Boolean(design.grasshopper);
  if (action === "heliDamagePart" || action === "heliCrash") deps.requireGM(user);
  else deps.owned(actor, user);
  deps.requireEncounter(actor, state);

  const heli = heliStateOf(actor), key = deps.turnKey(state), ruleset = activeRuleset(state), totalPhases = phasesPerTurn(ruleset);

  if (action === "heliTakeoff") {
    const controller = resolveFlightController(actor, payload, state, deps);
    const skillErr = helicopterPilotRefusal(characterSkill(controller.system, "helicopterPilot"));
    if (skillErr) throw new Error(skillErr);
    if (heli.rotorsFailed || heli.mainRotorDP <= 0) throw new Error("Rotors are destroyed; this aircraft cannot take off.");
    if (heli.onWater && heli.pontoonSinkTurnsLeft === 0) throw new Error("The helicopter has sunk too far into the water to take off.");
    if (heli.airborne || heli.flightPhase === "airborne") throw new Error("This aircraft is already airborne.");
    if (["unfolding", "warmingUp", "liftoff"].includes(heli.flightPhase)) throw new Error(`Takeoff is already in progress (${heli.flightPhase}).`);
    if ((actor.system.speed ?? 0) !== 0) throw new Error("Come to a stop (0 mph) before initiating takeoff.");
    const motiveErr = deps.motiveCheck ? deps.motiveCheck(actor) : (
      actor.system.ignition?.running === false || !installedWorking(actor.items?.contents ?? [], "plant")
        ? "Takeoff requires a running operational power unit with fuel remaining." : ""
    );
    if (motiveErr) throw new Error(motiveErr);

    const next = {...heli};
    let label = "";
    if (grasshopper && !next.warmedUp) {
      next.flightPhase = "unfolding"; next.unfoldTurnsLeft = GRASSHOPPER_SPEC.deployTurns; next.warmupTurnsLeft = GRASSHOPPER_SPEC.warmupTurns;
      label = "begins convertible helicopter rotor deployment (1 turn unfold, then 3 turns warm-up, then liftoff)";
    } else if (!next.warmedUp) {
      next.flightPhase = "warmingUp"; next.warmupTurnsLeft = GRASSHOPPER_SPEC.warmupTurns;
      label = "begins rotor warm-up (3 turns warm-up, then 1 turn liftoff)";
    } else {
      next.flightPhase = "liftoff"; next.warmupTurnsLeft = 0;
      label = "begins immediate liftoff from warmed-up rotors (airborne next turn)";
    }
    const saved = await confirmedWrite(() => actor.update({"system.turnState.heli": replace(next)}), () => sameFacts(actor.system.turnState?.heli ?? null, next));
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
    if (mode !== "descend" && state.movementStarted) throw new Error("Declare climb, dive, pull-out or landing before movement starts in this phase.");
    const gm = Boolean(user?.isGM);
    if (!gm && payload.forwardInches !== undefined) throw new Error("Only the GM may override available forward movement.");

    const next = {...heli, altitudeChangedTurn: key};
    let nextSpeed = actor.system.speed ?? 0, nextHandling = actor.system.handling ?? 0, crash = null, message = "";

    if (mode === "climb") {
      if (next.diveSpeed > 0) throw new Error("Pull out of the dive before climbing.");
      const motiveErr = deps.motiveCheck ? deps.motiveCheck(actor) : "";
      if (motiveErr) throw new Error(motiveErr);
      const climbInches = nonnegative(payload.amount ?? 0.25, "Climb distance");
      const schedule = movementSchedule(nextSpeed, {ruleset}), currentSpent = deps.spent ? deps.spent(actor, state) : 0;
      let res, deductions;
      if (gm && payload.forwardInches !== undefined) {
        res = helicopterClimb({altitude: next.altitude, forwardInches: nonnegative(payload.forwardInches, "Forward movement"), climbInches});
        let needed = climbInches * 2;
        deductions = Array(totalPhases).fill(0);
        for (let p = state.phase; p <= totalPhases && needed > 1e-9; p++) {
          const take = Math.min(Math.max(0, (schedule[p - 1] ?? 0) - (p === state.phase ? currentSpent : 0)), needed);
          deductions[p - 1] = quarter(take);
          needed -= take;
        }
      } else {
        const plan = helicopterClimbDeductions({schedule, phase: state.phase, spent: currentSpent, climbInches, ruleset});
        deductions = plan.deductions;
        res = helicopterClimb({altitude: next.altitude, forwardInches: plan.available, climbInches});
      }
      next.climbTurn = key; next.climbInches = climbInches; next.climbDeductions = deductions;
      next.altitude = res.newAltitude; next.dustingActive = next.altitude > 0 && next.altitude < 1;
      message = `climbs ${climbInches}" to altitude ${next.altitude}" (${res.remainingForward}" forward remaining)`;
    } else if (mode === "descend") {
      if (next.diveSpeed > 0) throw new Error("Use dive or pullout while diving.");
      const amount = finite(payload.amount ?? 0.5, "Descent distance", {min: 0.25, max: 0.5});
      const candidate = quarter(next.altitude - amount);
      if (candidate <= 0) throw new Error("Use altitude mode 'land' to touch down at altitude 0\".");
      next.altitude = candidate; next.dustingActive = next.altitude > 0 && next.altitude < 1;
      message = `descends ${amount}" to altitude ${next.altitude}"`;
    } else if (mode === "dive") {
      if (nextSpeed < 0) throw new Error("A helicopter cannot dive while flying backward.");
      const drop = nonnegative(payload.amount ?? 0.5, "Dive drop");
      if (drop <= 0) throw new Error("Dive drop must be greater than 0\".");
      const res = helicopterDiveStep({altitude: next.altitude, currentSpeed: Math.abs(nextSpeed), diveSpeed: next.diveSpeed, altitudeDrop: drop});
      next.altitude = res.newAltitude; next.diveSpeed = res.newDiveSpeed; nextSpeed = res.newSpeed;
      let ctrlNote = "";
      if (res.newSpeed >= 20) {
        const diveDiff = Math.max(0, 1 + heliManeuverModifier({system: {...actor.system, speed: res.newSpeed}}));
        const ctrl = await resolveHeliControl({actor, speed: res.newSpeed, handling: nextHandling, difficulty: diveDiff, skill, roll: deps.roll, heli: next, isHazard: false, ruleset});
        nextHandling = ctrl.handling; crash = ctrl.crash; ctrlNote = ctrl.note;
      }
      if (res.hitGround || !next.airborne) {
        parkHeli(next, grasshopper); nextSpeed = 0;
        message = `dives ${drop}" and impacts the ground at ${res.newSpeed} mph${ctrlNote}`;
      } else {
        next.dustingActive = next.altitude > 0 && next.altitude < 1;
        message = `dives ${drop}" to altitude ${next.altitude}" (speed ${nextSpeed} mph, dive rate ${next.diveSpeed} mph${ctrlNote})`;
      }
    } else if (mode === "pullout") {
      if (next.diveSpeed <= 0) throw new Error("This aircraft is not currently diving.");
      const res = helicopterDivePullout({altitude: next.altitude, currentSpeed: Math.abs(nextSpeed), diveSpeed: next.diveSpeed, pulloutClimb: nonnegative(payload.amount ?? 0.5, "Pullout climb")});
      next.altitude = res.newAltitude; next.diveSpeed = res.newDiveSpeed; nextSpeed = res.newSpeed;
      if (res.hitGround) {
        parkHeli(next, grasshopper); nextSpeed = 0;
        message = "attempts dive pull-out but strikes the ground";
      } else {
        next.dustingActive = next.altitude > 0 && next.altitude < 1;
        message = `pulls out of dive (altitude ${next.altitude}", speed ${nextSpeed} mph, ${res.levelFlight ? "level flight restored" : `dive rate ${next.diveSpeed} mph`})`;
      }
    } else {
      if (next.diveSpeed > 0) throw new Error("Pull out of the dive before landing.");
      if (next.altitude > 0.5 + 1e-9) throw new Error("Descend to 1/2\" altitude or lower before landing.");
      if (Math.abs(nextSpeed) > 10) throw new Error("Slow to 10 mph or less before landing.");
      const onWater = Boolean(payload.onWater);
      if (onWater && !workingWaterHull(actor) && !design.pontoons && !isWaterBody(body) && !isHoverBody(body)) throw new Error("Landing on water requires pontoons or an amphibious hull.");
      let bellyNote = "";
      if (design.retractableLandingGear && next.gearState !== "extended") {
        const ctrl = await resolveHeliControl({actor, speed: Math.abs(nextSpeed), handling: nextHandling, difficulty: 3, skill, roll: deps.roll, heli: next, ruleset});
        nextHandling = ctrl.handling; crash = ctrl.crash;
        bellyNote = ` (belly landing with gear ${next.gearState}, D3 hazard${ctrl.note})`;
      }
      parkHeli(next, grasshopper);
      next.onWater = onWater;
      if (next.gearState === "retracting") { next.gearState = "extended"; next.gearTurnsLeft = 0; }
      if (onWater && design.pontoons && next.pontoonDPs.some(dp => dp <= 0) && next.pontoonSinkTurnsLeft === null) {
        next.pontoonSinkTurnsLeft = HELICOPTER_ACCESSORIES.pontoons.sinkTakeoffTurns;
      }
      nextSpeed = 0;
      message = `lands${onWater ? " on water" : ""}${bellyNote}`;
    }

    const landedPatch = !next.airborne ? groundedOutcome(actor, nextHandling, deps) : {patch: {}, handling: nextHandling};
    if (!next.airborne) nextHandling = landedPatch.handling;
    const extraPatch = {...landedPatch.patch, ...(nextSpeed !== (actor.system.speed ?? 0) ? {"system.speed": nextSpeed} : {})};
    await saveHeliOutcome(actor, next, {
      grounded: false, rawHandling: nextHandling, firePenalty: crash ? crash.firePenalty : undefined,
      extraPatch,
      extraCheck: () => extraPatch["system.acceleration"] === undefined || actor.system.acceleration === extraPatch["system.acceleration"],
      label: "helicopter altitude change", deps
    });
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
        next.gearState = "retracting"; next.gearTurnsLeft = 1;
        desc = "begins retracting landing gear (ready at start of next turn; +10 mph top speed once retracted)";
      } else {
        if (next.gearState !== "retracted") throw new Error(`Landing gear is currently ${next.gearState}.`);
        next.gearState = "extending"; next.gearTurnsLeft = 1;
        desc = "begins extending landing gear (ready at start of next turn)";
      }
    } else {
      if (!installedWorking(actor.items?.contents ?? [], "bombBay")) throw new Error("This helicopter has no working bomb bay.");
      const target = choice(payload.action, ["open", "close"], "bomb bay action");
      if (target === "open") {
        if (next.bombBayState !== "closed") throw new Error(`Bomb bay is currently ${next.bombBayState}.`);
        next.bombBayState = "opening"; next.bombBayTurnsLeft = 1;
        desc = "activates bomb bay doors to open (open at start of next turn; no underbody armor while open)";
      } else {
        if (next.bombBayState !== "open") throw new Error(`Bomb bay is currently ${next.bombBayState}.`);
        next.bombBayState = "closing"; next.bombBayTurnsLeft = 1;
        desc = "activates bomb bay doors to close (closed at start of next turn)";
      }
    }

    const priorFired = person.system.lastFired ?? null;
    const fired = await confirmedWrite(() => person.update({"system.lastFired": key}), () => person.system.lastFired === key);
    if (!fired.saved) throw new Error(`${actor.name}: firing action could not be recorded; helicopter system unchanged.`);
    const saved = await confirmedWrite(() => actor.update({"system.turnState.heli": replace(next)}), () => sameFacts(actor.system.turnState?.heli ?? null, next));
    if (!saved.saved) {
      await confirmedWrite(() => person.update({"system.lastFired": priorFired}), () => (person.system.lastFired ?? null) === priorFired);
      throw new Error(`${actor.name}: helicopter system state was not saved; firing action restored.`);
    }
    return `${actor.name}: ${person.name} ${desc} (firing action).`;
  }

  if (action === "heliDamagePart") {
    const part = choice(payload.part, ["mainRotor", "tailRotor", "skid", "pontoon", "landingGearWheel", "winchCable"], "helicopter part");
    const next = {...heli};
    let hazard = 0, detail = "", tirePatch = null;

    if (part === "mainRotor") {
      const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Rotor hit roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
      const dmg = rotorHitDamage(dieRoll), before = next.mainRotorDP, after = Math.max(0, before - dmg);
      next.mainRotorDP = after;
      if (before > 0 && after === 0) {
        if (design.cacr && !next.tailRotorLost) {
          next.tailRotorLost = true; next.mainRotorDP = next.tailRotorDP; next.tailRotorDP = 0; hazard = 4;
          detail = `coaxial rotor blade destroyed (1d6=${dieRoll} -> ${dmg} dmg)! Behaves as lost stabilizing rotor (D4 hazard; involuntary CCW rotation each turn)`;
        } else {
          next.rotorsFailed = true;
          detail = `main rotor destroyed (1d6=${dieRoll} -> ${dmg} dmg)! Helicopter enters free fall (impact speed ${helicopterFreeFallSpeed(next.altitude, next.diveSpeed)} mph from ${next.altitude}")`;
        }
      } else detail = `main rotor hit (1d6=${dieRoll} -> ${dmg} dmg; ${after}/${next.mainRotorMaxDP} DP left)`;
    } else if (part === "tailRotor") {
      if (design.cacr) throw new Error("A coaxial counter-rotating blade helicopter has no separate tail rotor; damage mainRotor.");
      const dieRoll = payload.roll !== undefined ? finite(payload.roll, "Rotor hit roll", {min: 1, max: 6, integer: true}) : (await deps.roll("1d6")).total;
      const dmg = rotorHitDamage(dieRoll), before = next.tailRotorDP, after = Math.max(0, before - dmg);
      next.tailRotorDP = after;
      if (before > 0 && after === 0) {
        next.tailRotorLost = true; hazard = 4;
        detail = `stabilizing rotor destroyed (1d6=${dieRoll} -> ${dmg} dmg)! D4 hazard; involuntary counter-clockwise rotation every turn until landed`;
      } else detail = `stabilizing rotor hit (1d6=${dieRoll} -> ${dmg} dmg; ${after}/${next.tailRotorMaxDP} DP left)`;
    } else if (part === "skid") {
      if (design.retractableLandingGear || !isHelicopterBody(body)) throw new Error("This aircraft has no landing skids.");
      const idx = finite(payload.index ?? 0, "Skid index", {min: 0, max: 1, integer: true}), dmg = finite(payload.damage, "Skid damage", {min: 1, integer: true});
      next.skidDPs[idx] = Math.max(0, next.skidDPs[idx] - dmg);
      detail = `skid #${idx + 1} takes ${dmg} dmg (${next.skidDPs[idx]} DP left)`;
    } else if (part === "pontoon") {
      if (!design.pontoons) throw new Error("This helicopter does not have pontoons.");
      const idx = finite(payload.index ?? 0, "Pontoon index", {min: 0, max: 1, integer: true}), dmg = finite(payload.damage, "Pontoon damage", {min: 1, integer: true});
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
      try { skill = Math.max(0, characterSkill(deps.crewActor(actor, payload.person, "driver").system, "helicopterPilot")); } catch { /* pilotless */ }
    }
    const ctrl = hazard > 0
      ? await resolveHeliControl({actor, speed: Math.abs(actor.system.speed ?? 0), handling: actor.system.handling ?? 0, difficulty: hazard, skill, roll: deps.roll, heli: next, ruleset})
      : {handling: actor.system.handling ?? 0, crash: null, grounded: false, note: ""};
    await saveHeliOutcome(actor, next, {
      grounded: ctrl.grounded, rawHandling: next.rotorsFailed ? -6 : ctrl.handling, firePenalty: ctrl.crash ? ctrl.crash.firePenalty : undefined,
      extraPatch: tirePatch ? {"system.tires": tirePatch} : {},
      extraCheck: () => !tirePatch || (actor.system.tires?.[payload.index ?? 0]?.value ?? -1) === tirePatch[payload.index ?? 0].value,
      label: "helicopter part damage", deps
    });
    return `${actor.name}: ${detail}${ctrl.note}.`;
  }

  if (action === "heliCrash") {
    const next = {...heli};
    const outcome = await applyCrashTable4({
      actor, heli: next, speed: Math.abs(actor.system.speed ?? 0),
      difficulty: finite(payload.difficulty ?? 3, "Difficulty", {min: 0, integer: true}),
      skill: finite(payload.skill ?? 0, "Skill", {integer: true}),
      modifier: finite(payload.modifier ?? 0, "Modifier", {integer: true}),
      roll: deps.roll, ruleset
    });
    const rawHandling = outcome.result.kind === "spinout" || outcome.result.rotorsFail || next.rotorsFailed ? -6 : (actor.system.handling ?? 0);
    await saveHeliOutcome(actor, next, {
      grounded: outcome.grounded, rawHandling, firePenalty: outcome.result.firePenalty, label: "Crash Table 4 outcome", deps
    });
    return `${actor.name}: ${outcome.note}${firePenaltyText(outcome.result.firePenalty)}.`;
  }

  throw new Error(`Unsupported helicopter action: ${action}`);
}

// Advances helicopter and grasshopper turn-end state inside phase 5 (pp. 12, 26-27, 73-74).
export async function heliEndTurn(actor, state, update, {roll, engineOut = false, driverOut = false, driver = null, designFor, faultedPerformance}) {
  const design = actor.system.design;
  if (!isAirCapable(design) || actor.system.destroyed) return [];
  const saved = actor.system.turnState?.heli;
  if (!isHelicopterBody(design?.body) && (!saved || (!saved.airborne && saved.flightPhase === "parked"))) return [];

  const heli = heliStateOf(actor), reports = [], ruleset = activeRuleset(state);
  let changed = false;
  const rawSpeed = update["system.speed"] ?? actor.system.speed ?? 0, sign = Math.sign(rawSpeed) || 1;
  let speed = Math.abs(rawSpeed);

  if (!heli.airborne && heli.flightPhase === "parked" && engineOut && heli.warmedUp) { heli.warmedUp = false; changed = true; }

  const pilotQualified = !driverOut && Boolean(driver) && !helicopterPilotRefusal(characterSkill(driver.system, "helicopterPilot"));
  const sunkBeforePass = Boolean(heli.onWater && heli.pontoonSinkTurnsLeft === 0);
  if (heli.flightPhase === "liftoff") {
    if (engineOut || !pilotQualified || heli.rotorsFailed || sunkBeforePass) {
      heli.flightPhase = "parked";
      if (engineOut || heli.rotorsFailed || sunkBeforePass) heli.warmedUp = false;
      changed = true;
      reports.push(`${actor.name}: liftoff aborted${sunkBeforePass ? " (sunk too far to take off)" : ""}.`);
    } else {
      Object.assign(heli, {flightPhase: "airborne", airborne: true, altitude: 0.25, diveSpeed: 0, onWater: false, pontoonSinkTurnsLeft: null, dustingActive: true});
      const stats = designFor ? designFor(actor) : null;
      const liftAccel = isHelicopterBody(design.body) ? (actor.system.acceleration ?? 5) : (stats?.grasshopper?.airAcceleration ?? 5);
      speed = liftAccel; update["system.speed"] = liftAccel;
      if (design.grasshopper && stats?.grasshopper) {
        const airHC = stats.grasshopper.airHC - (actor.system.turnState?.driverPenalty ?? 0);
        update["system.acceleration"] = stats.grasshopper.airAcceleration;
        update["system.topSpeed"] = stats.grasshopper.airTopSpeed;
        update["system.handlingClass"] = airHC;
        update["system.handling"] = Math.max(-6, Math.min(actor.system.handling ?? airHC, airHC));
      }
      changed = true;
      reports.push(`${actor.name}: lifts off to altitude 0.25" at ${liftAccel} mph.`);
    }
  }

  // Pontoon water countdown runs after liftoff (allowing warmed-up liftoff on the final turn) and before unfolding/warmingUp.
  if (!heli.airborne && heli.onWater && heli.pontoonSinkTurnsLeft !== null && heli.pontoonSinkTurnsLeft > 0) {
    heli.pontoonSinkTurnsLeft = Math.max(0, heli.pontoonSinkTurnsLeft - 1);
    changed = true;
    if (heli.pontoonSinkTurnsLeft === 0) {
      if (["unfolding", "warmingUp"].includes(heli.flightPhase)) {
        Object.assign(heli, {flightPhase: "parked", unfoldTurnsLeft: 0, warmupTurnsLeft: 0, warmedUp: false});
      }
      reports.push(`${actor.name}: damaged pontoon helicopter has sunk too far to take off (completely submerged in 10 turns).`);
    } else {
      reports.push(`${actor.name}: damaged pontoon sinking — ${heli.pontoonSinkTurnsLeft} turn${heli.pontoonSinkTurnsLeft === 1 ? "" : "s"} left to take off.`);
    }
  }
  const sunkOnWater = Boolean(heli.onWater && heli.pontoonSinkTurnsLeft === 0);

  if (heli.flightPhase === "unfolding") {
    if (engineOut || !pilotQualified || sunkOnWater) {
      Object.assign(heli, {flightPhase: "parked", unfoldTurnsLeft: 0, warmupTurnsLeft: 0, warmedUp: false}); changed = true;
      reports.push(`${actor.name}: rotor deployment aborted (${sunkOnWater ? "sunk too far to take off" : "engine or qualified pilot unavailable"}).`);
    } else {
      heli.unfoldTurnsLeft = Math.max(0, heli.unfoldTurnsLeft - 1); changed = true;
      if (heli.unfoldTurnsLeft === 0) { heli.flightPhase = "warmingUp"; reports.push(`${actor.name}: convertible helicopter rotors unfolded; beginning 3-turn rotor warm-up.`); }
    }
  } else if (heli.flightPhase === "warmingUp") {
    if (engineOut || !pilotQualified || sunkOnWater) {
      Object.assign(heli, {flightPhase: "parked", warmupTurnsLeft: 0, warmedUp: false}); changed = true;
      reports.push(`${actor.name}: rotor warm-up aborted (${sunkOnWater ? "sunk too far to take off" : "engine or qualified pilot unavailable"}).`);
    } else {
      heli.warmupTurnsLeft = Math.max(0, heli.warmupTurnsLeft - 1); changed = true;
      if (heli.warmupTurnsLeft === 0) { heli.warmedUp = true; heli.flightPhase = "liftoff"; reports.push(`${actor.name}: rotors warmed up; lifting off next turn.`); }
      else reports.push(`${actor.name}: rotor warm-up (${heli.warmupTurnsLeft} turn${heli.warmupTurnsLeft === 1 ? "" : "s"} remaining).`);
    }
  }

  if (heli.gearState === "retracting" || heli.gearState === "extending") {
    heli.gearTurnsLeft = Math.max(0, heli.gearTurnsLeft - 1); changed = true;
    if (heli.gearTurnsLeft === 0) {
      const retracted = heli.gearState === "retracting";
      heli.gearState = retracted ? "retracted" : "extended";
      if (designFor) {
        const stats = designFor(actor), baseTop = faultedPerformance ? faultedPerformance(actor, stats).topSpeed : stats.topSpeed;
        update["system.topSpeed"] = heliEffectiveTopSpeed({...actor.system, turnState: {...actor.system.turnState, heli}}, baseTop);
      }
      reports.push(`${actor.name}: landing gear ${retracted ? "retracted (+10 mph top speed, wheels protected)" : "extended"}.`);
    }
  }

  if (heli.bombBayState === "opening" || heli.bombBayState === "closing") {
    heli.bombBayTurnsLeft = Math.max(0, heli.bombBayTurnsLeft - 1); changed = true;
    if (heli.bombBayTurnsLeft === 0) {
      const opened = heli.bombBayState === "opening";
      heli.bombBayState = opened ? "open" : "closed";
      reports.push(`${actor.name}: bomb bay doors ${opened ? "open (no underbody armor while open)" : "closed"}.`);
    }
  }

  if (heli.airborne && heli.rotorsFailed) {
    reports.push(`${actor.name}: rotors failed — in free fall from altitude ${heli.altitude}" (impact speed ${helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed)} mph; GM adjudicates ground collision).`);
  }

  if (heli.airborne && !heli.rotorsFailed) {
    if (engineOut || driverOut) {
      const pilotSkill = !driverOut && driver ? Math.max(0, characterSkill(driver.system, "helicopterPilot")) : 0;
      speed = Math.max(0, speed - 5);
      heli.altitude = Math.max(0, quarter(heli.altitude - 0.5));
      update["system.speed"] = speed === 0 ? 0 : sign * speed; changed = true;
      const crashOutcome = await applyCrashTable4({actor, heli, speed, difficulty: 3, skill: pilotSkill, roll, ruleset});
      update["system.turnState.firePenalty"] = crashOutcome.result.firePenalty;
      if (crashOutcome.result.kind === "spinout" || crashOutcome.result.rotorsFail || heli.rotorsFailed) update["system.handling"] = -6;
      const cause = engineOut ? "engine-out autorotation" : "uncontrolled flight (no conscious pilot)";
      if (heli.altitude === 0) {
        parkHeli(heli, engineOut || Boolean(design.grasshopper));
        const postHandling = update["system.handling"] ?? actor.system.handling ?? 0;
        const grounded = groundedOutcome(actor, postHandling, {designFor, faultedPerformance});
        Object.assign(update, grounded.patch);
        if (grounded.handling !== postHandling) update["system.handling"] = grounded.handling;
        reports.push(`${actor.name}: ${cause} touches down (speed ${sign < 0 ? -speed : speed} mph -> 0 mph; ${crashOutcome.note}).`);
      } else {
        reports.push(`${actor.name}: ${cause} slows to ${sign < 0 ? -speed : speed} mph, drops 0.5" to altitude ${heli.altitude}" (${crashOutcome.note}).`);
      }
    }

    if (heli.airborne && heli.rotorsDamaged && !heli.rotorsFailed) {
      const rfDice = (await roll("2d6")).total;
      const check = rotorFailureCheck({dice: rfDice, speed, ...rotorDamagedFlags(actor, heli), previouslyDamaged: true});
      changed = true;
      if (check.failed) {
        heli.rotorsFailed = true; update["system.handling"] = -6;
        reports.push(`${actor.name}: damaged rotor check 2d6=${rfDice} (total ${check.total}) -> rotors fail! Free-fall impact ${helicopterFreeFallSpeed(heli.altitude, heli.diveSpeed)} mph from ${heli.altitude}".`);
      } else reports.push(`${actor.name}: damaged rotor check 2d6=${rfDice} (total ${check.total}) -> rotors hold.`);
    }

    if (heli.airborne && heli.tailRotorLost && !heli.rotorsFailed) {
      reports.push(`${actor.name}: stabilizing rotor destroyed — involuntary counter-clockwise rotation required next turn.`);
    }

    const dusting = heli.airborne && heli.altitude > 0 && heli.altitude < 1;
    if (dusting !== heli.dustingActive) { heli.dustingActive = dusting; changed = true; }
  }

  if (changed) update["system.turnState.heli"] = replace(heli);
  return reports;
}
