// SPDX-License-Identifier: GPL-3.0-only
import {sailingBody} from "../rules/amphibious.mjs";
import {keelActive,effectiveSea} from "../rules/air-marine-fittings.mjs";
// Boats and personal watercraft in play (issue #28 Track C; Compendium 1990 pp. 12, 23-26, 65-68).
// Persists naval state under `system.turnState.boat` using read-back confirmed writes.
import {
  BOAT_EQUIPMENT, HYDROFOIL_LIFT_SPEED, SEA_STATES, SEA_STATE_ORDER, WEIGHTED_KEEL_SPEC,
  isBoatHull, isWaterBody, isWatercraftFrame,
  anchorStep, bilgePumpRoll, boatCrashResult, boatFloodingIntake, boatFloodingState,
  boatGroundingCheck, boatUngroundRoll, validSeaStateStep
} from "../rules/boats.mjs";
import {conscious, controlsAvailable} from "../rules/personal-effects.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {choice, finite, nonnegative} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {activeRuleset} from "./ruleset.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);

export const BOAT_ACTIONS = Object.freeze([
  "boatBilgePump",
  "boatAnchor",
  "boatSeaAnchor",
  "boatSeaState",
  "boatGrounding",
  "boatCrash"
]);

function requireWaterVehicle(actor) {
  if (actor?.type !== "vehicle") throw new Error("This naval action requires a vehicle.");
  if (!isWaterBody(sailingBody(actor?.system))) throw new Error("This action applies only to boats and personal watercraft.");
}

function boatStateOf(actor) {
  const saved = actor.system.turnState?.boat;
  return saved && typeof saved === "object" ? structuredClone(saved) : {};
}

// Preserves persistent naval state across encounter restarts while resetting per-turn movement counters.
export function preserveBoatState(boat) {
  if (!boat || typeof boat !== "object") return {};
  const copy = structuredClone(boat);
  copy.turnForwardInches = 0;
  copy.turnReverseInches = 0;
  copy.turnLeftManeuvers = 0;
  copy.turnRightManeuvers = 0;
  return copy;
}

// Sea-state modifiers applied to water-body weapon fire and maneuvers/hazards (Compendium p. 26).
export function seaStateFireModifier(actor, state) {
  if (!isWaterBody(sailingBody(actor?.system))) return 0;
  const sea = SEA_STATES[effectiveSea(actor.system,state?.seaState)];
  return (sea?.fireModifier ?? 0)+Number(keelActive(actor.system));
}

export function seaStateManeuverModifier(actor, state) {
  if (!isWaterBody(sailingBody(actor?.system))) return 0;
  const sea = SEA_STATES[effectiveSea(actor.system,state?.seaState)];
  return sea?.maneuverModifier ?? 0;
}

// Refusal reason when naval state blocks powered acceleration (swamping, grounding, capsizing; pp. 12, 25).
export function boatAccelerationRefusal(system) {
  if (!isWaterBody(sailingBody(system))) return "";
  const boat = system?.turnState?.boat;
  if (!boat || typeof boat !== "object") return "";
  if (boat.aground) return "This craft is aground; neither propellers nor jets affect its speed.";
  if (boat.capsized) return "A capsized boat cannot accelerate.";
  if ((boat.engineRestartTurns ?? 0) > 0) return `The swamped engine is restarting (${boat.engineRestartTurns} turn${boat.engineRestartTurns === 1 ? "" : "s"} left) and cannot accelerate.`;
  if (boat.engineStoppedSwamped) return "The engine is stopped from major swamping and cannot accelerate until it restarts.";
  return "";
}

// Records a water body's forward/reverse distance and left/right maneuvers during a turn for breach flooding (p. 66).
export function recordBoatMove(boatState, {kind = "straight", distance = 0, reverse = false, angle = 0, drift = 0} = {}) {
  const next = boatState && typeof boatState === "object" ? structuredClone(boatState) : {};
  const dist = Number.isFinite(distance) && distance > 0 ? distance : 0;
  if (dist > 0) {
    if (reverse) next.turnReverseInches = (next.turnReverseInches ?? 0) + dist;
    else next.turnForwardInches = (next.turnForwardInches ?? 0) + dist;
  }
  if (kind === "bend" || kind === "pivot") {
    if (angle < 0) next.turnLeftManeuvers = (next.turnLeftManeuvers ?? 0) + 1;
    else if (angle > 0) next.turnRightManeuvers = (next.turnRightManeuvers ?? 0) + 1;
  } else if (kind === "drift") {
    if (drift < 0) next.turnLeftManeuvers = (next.turnLeftManeuvers ?? 0) + 1;
    else if (drift > 0) next.turnRightManeuvers = (next.turnRightManeuvers ?? 0) + 1;
  }
  return next;
}

function breachedFacings(actor) {
  const armor = actor.system.armor ?? {};
  const breached = {};
  for (const face of ["front", "rear", "left", "leftBack", "right", "rightBack", "underbody", "underbodyBack"]) {
    const rec = armor[face];
    if (rec && ((rec.max ?? 0) + (rec.metalMax ?? 0) > 0) && (rec.value ?? 0) === 0 && (rec.metal ?? 0) === 0) {
      breached[face] = true;
    }
  }
  return breached;
}

function activeBilgePumpCount(actor) {
  return actor.items.contents
    .filter(item => item.system.kind === "bilgePump" && item.system.location !== "cargo" && (item.system.durability?.value ?? 0) > 0)
    .reduce((sum, item) => sum + (item.system.quantity ?? 1), 0);
}

function workingSeaAnchorCount(actor) {
  return actor.items.contents
    .filter(item => item.system.kind === "seaAnchor" && item.system.location !== "cargo" && (item.system.durability?.value ?? 0) > 0)
    .reduce((sum, item) => sum + (item.system.quantity ?? 1), 0);
}

function hasWorkingSpoiler(actor) {
  return actor.items.contents.some(item => item.system.kind === "spoiler" && item.system.location !== "cargo" && (item.system.durability?.value ?? 0) > 0);
}

async function spendFiringActionAndSaveBoat(actor, person, turnKey, nextBoat, extraVehicleUpdate, deps) {
  const prior = person.system.lastFired ?? null;
  const fired = await confirmedWrite(() => person.update({"system.lastFired": turnKey}), () => person.system.lastFired === turnKey);
  if (!fired.saved) {
    throw Object.assign(
      new Error(`The firing action was not recorded${fired.error ? ` (${deps.rejectionText(fired.error)})` : ""}; nothing changed.`),
      {publicMessage: "The firing action was not recorded; nothing changed. The GM has the reason."}
    );
  }
  const patch = {"system.turnState.boat": replace(nextBoat), ...extraVehicleUpdate};
  const saved = await confirmedWrite(() => actor.update(patch), () => sameFacts(actor.system.turnState?.boat ?? null, nextBoat));
  if (!saved.saved) {
    const back = await confirmedWrite(() => person.update({"system.lastFired": prior}), () => (person.system.lastFired ?? null) === prior);
    throw Object.assign(
      new Error(`${actor.name}: the naval state change was not saved${saved.error ? ` (${deps.rejectionText(saved.error)})` : ""}; nothing changed${back.saved ? " and the firing action is still available" : ", but the firing action may still show as used"}.`),
      {publicMessage: `${actor.name}: the naval state change was not saved; nothing changed. The GM has the reason.`}
    );
  }
}

// Keep the naval inputs with the control check so queued hits can replay their dice.
export function boatCrashFacts(actor, state, designFor) {
  const body = sailingBody(actor.system);
  if (!isWaterBody(body)) return {};
  const stats = isBoatHull(body) ? designFor?.(actor) : null;
  return {naval: {
    body, boat: boatStateOf(actor), currentSpeed: actor.system.speed ?? 0,
    destroyed: Boolean(actor.system.destroyed),
    firePenalty: actor.system.turnState?.firePenalty === undefined ? 0 : actor.system.turnState.firePenalty,
    // Match the turn-end stationary check and the speed command (turn is one-based).
    stopStamp: state.turn * phasesPerTurn(activeRuleset(state)) + state.phase - 1,
    seaState: effectiveSea(actor.system, state.seaState),
    spoiler: hasWorkingSpoiler(actor), weightedKeel: Boolean(actor.system.design.weightedKeel),
    totalSpaces: Math.max(1, (stats?.spaces ?? 1) + (stats?.cargoSpaces ?? 0))
  }};
}

// Compendium p. 12 uses 2d6 even when the encounter uses Deluxe control checks.
// Return a patch so a control loss and its consequences share the caller's write.
export async function boatCrashOutcome(facts, roll, {difficulty, skill, modifier = 0, speed: rollSpeed = facts.currentSpeed, brakingSpeed = null}) {
  const {boat, body, seaState, currentSpeed, totalSpaces, spoiler, weightedKeel} = facts;
  const crashRoll = await roll("2d6");
  const result = boatCrashResult({
    dice: crashRoll.total, speed: Math.abs(rollSpeed), difficulty, skill, seaState, body, spoiler, weightedKeel, modifier
  });
  const next = {...boat};
  const movingSpeed = brakingSpeed ?? currentSpeed;
  let speed = Math.abs(movingSpeed);
  let addedWater = 0;
  let destroyed = facts.destroyed;
  if (result.kind === "minorSwamping" || result.kind === "minorSwampingFishtail") {
    addedWater = isWatercraftFrame(body) || boat.foilsRaised ? 0 : 1;
    speed = Math.max(0, speed - result.speedLoss);
    if ((await roll("1d6")).total === 1) next.engineRestartTurns = result.restartTurns;
  } else if (result.kind === "majorSwamping" || result.kind === "majorSwampingFishtail") {
    const rolledWater = (await roll("1d6")).total;
    addedWater = isWatercraftFrame(body) || boat.foilsRaised ? 0 : rolledWater;
    speed = Math.max(0, speed - rolledWater * result.speedLossPerSpace);
    next.engineStoppedSwamped = true;
  } else if (result.kind === "capsized") {
    next.capsized = true;
    if (result.selfRightsTurn) next.keelRightingTurns = WEIGHTED_KEEL_SPEC.rightingTurn - 1;
  } else if (result.kind === "disaster") {
    next.sunk = true;
    next.disaster = true;
    destroyed = true;
  }
  next.waterSpaces = (next.waterSpaces ?? 0) + addedWater;
  if (isBoatHull(body) && addedWater > 0) {
    const flood = boatFloodingState({waterSpaces: next.waterSpaces, totalSpaces});
    next.floodStage = flood.stage;
    if (flood.sunk) {
      next.sunk = true;
      destroyed = true;
    }
  }
  const signedSpeed = speed === 0 ? 0 : Math.sign(movingSpeed) * speed;
  // A later, milder crash cannot restore aimed fire during the same turn.
  const firePenalty = facts.firePenalty === null || result.firePenalty === null
    ? null : Math.min(facts.firePenalty, result.firePenalty);
  const update = {
    "system.turnState.boat": replace(next), "system.turnState.crash": null,
    "system.turnState.firePenalty": firePenalty,
    ...(currentSpeed !== 0 && signedSpeed === 0
      ? {"system.turnState.stopStamp": facts.stopStamp, "system.turnState.stoppedTurn": false} : {}),
    "system.speed": signedSpeed, ...(destroyed ? {"system.destroyed": true} : {})
  };
  const summary = `Crash Table 5 roll 2d6=${crashRoll.total} (total ${result.total}, ${SEA_STATES[seaState].label}, D${difficulty}, skill ${skill}) -> ${result.kind}${addedWater ? ` (+${addedWater} water space${addedWater === 1 ? "" : "s"}, stage: ${next.floodStage ?? "dry"})` : ""}${next.sunk ? "; boat sinks!" : ""}, speed ${speed} mph.`;
  return {update, boat: next, destroyed, crashRoll, crash: result, saved: null, summary};
}

export async function boatAction(actor, action, payload, state, user, deps) {
  requireWaterVehicle(actor);
  const body = sailingBody(actor.system);

  if (action === "boatSeaState") {
    deps.requireGM(user);
    if (!state?.active) throw new Error("Start an encounter before setting sea state.");
    const current = state.seaState ?? "calm";
    const target = choice(payload.seaState, SEA_STATE_ORDER, "sea state");
    if (!payload.force && !validSeaStateStep(current, target)) {
      throw new Error(`Sea state must advance or subside one step at a time (${current} to ${target} skips steps; pass force to override).`);
    }
    const saved = await deps.saveEncounter({...state, seaState: target});
    if (!saved) throw new Error("The sea state change was not saved.");
    return `Sea state set to ${SEA_STATES[target].label} (fire ${SEA_STATES[target].fireModifier}, maneuvers/hazards +D${SEA_STATES[target].maneuverModifier}).`;
  }

  deps.owned(actor, user);
  deps.requireEncounter(actor, state);
  const ruleset = activeRuleset(state);
  const boat = boatStateOf(actor);

  if (action === "boatBilgePump") {
    if (!isBoatHull(body)) throw new Error("Personal watercraft do not carry bilge pumps.");
    const enable = payload.enabled !== false;
    if (!enable) {
      const next = {...boat, bilgePumpOn: false};
      const saved = await confirmedWrite(() => actor.update({"system.turnState.boat": replace(next)}), () => sameFacts(actor.system.turnState?.boat ?? null, next));
      if (!saved.saved) throw new Error(`${actor.name}: could not save bilge pump state.`);
      return `${actor.name}: bilge pump switched off.`;
    }
    if (boat.bilgePumpOn) throw new Error("The bilge pump is already switched on.");
    const pumps = activeBilgePumpCount(actor);
    if (pumps < 1) throw new Error("This boat has no working bilge pump installed.");
    const person = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(person.system) || !controlsAvailable(person.system, {ruleset})) throw new Error("This crew member cannot act.");
    if (deps.barredPassenger(actor.system, person.id)) throw new Error("Passengers cannot operate bilge pumps.");
    const key = deps.turnKey(state);
    if (person.system.lastFired === key) throw new Error("This character has already used this turn's firing action.");
    const next = {...boat, bilgePumpOn: true};
    await spendFiringActionAndSaveBoat(actor, person, key, next, {}, deps);
    return `${actor.name}: ${person.name} switches on ${pumps} bilge pump(s) (firing action; pumps 1 space per pump on 1–4 at turn end).`;
  }

  if (action === "boatAnchor") {
    if (!isBoatHull(body)) throw new Error("Personal watercraft do not carry an anchor.");
    const mode = choice(payload.mode ?? "drop", ["drop", "retrieve", "cut"], "anchor command");
    if (mode === "drop") {
      if (boat.anchorLost) throw new Error("This boat's anchor chain broke; replace the anchor before dropping it again.");
      if (boat.anchor?.deployed) throw new Error("The anchor is already deployed.");
      const depth = nonnegative(payload.waterDepth ?? 1, "Water depth");
      const next = {...boat, anchor: {deployed: true, depth, descended: 0, bottomed: false, deployedTurn: state.turn, deployedPhase: state.phase ?? 1}};
      const saved = await confirmedWrite(() => actor.update({"system.turnState.boat": replace(next)}), () => sameFacts(actor.system.turnState?.boat ?? null, next));
      if (!saved.saved) throw new Error(`${actor.name}: anchor deployment was not saved.`);
      return `${actor.name}: anchor dropped (water depth ${depth}\"; descends 1/4\" per phase up to 10\").`;
    }
    if (!boat.anchor?.deployed) throw new Error("The anchor is not currently deployed.");
    const next = {...boat, anchor: null, ...(mode === "cut" ? {anchorLost: true} : {})};
    const saved = await confirmedWrite(() => actor.update({"system.turnState.boat": replace(next)}), () => sameFacts(actor.system.turnState?.boat ?? null, next));
    if (!saved.saved) throw new Error(`${actor.name}: anchor state was not saved.`);
    return mode === "cut" ? `${actor.name}: anchor chain cut loose.` : `${actor.name}: anchor retrieved.`;
  }

  if (action === "boatSeaAnchor") {
    if (!isBoatHull(body)) throw new Error("Personal watercraft do not carry a sea anchor.");
    const mode = choice(payload.mode ?? "deploy", ["deploy", "cut", "retrieve"], "sea anchor command");
    const person = deps.crewActor(actor, payload.person, "driver");
    if (!conscious(person.system) || !controlsAvailable(person.system, {ruleset})) throw new Error("This crew member cannot act.");
    if (deps.barredPassenger(actor.system, person.id)) throw new Error("Passengers cannot operate the sea anchor.");
    const key = deps.turnKey(state);
    if (mode === "deploy") {
      if (workingSeaAnchorCount(actor) <= (boat.seaAnchorsLost ?? 0)) throw new Error("No remaining working sea anchor is available to deploy.");
      if (boat.seaAnchor?.deployed) throw new Error("The sea anchor is already deployed.");
      if (person.system.lastFired === key) throw new Error("This character has already used this turn's firing action.");
      const next = {...boat, seaAnchor: {deployed: true, deployedEncounter: state.id, deployedTurn: state.turn, retrievingTurns: 0}};
      await spendFiringActionAndSaveBoat(actor, person, key, next, {}, deps);
      return `${actor.name}: ${person.name} deploys the sea anchor (firing action; -10 mph/turn starting next turn).`;
    }
    if (!boat.seaAnchor?.deployed) throw new Error("No sea anchor is deployed.");
    if (mode === "cut") {
      if (person.system.lastFired === key) throw new Error("This character has already used this turn's firing action.");
      const next = {...boat, seaAnchor: null, seaAnchorsLost: (boat.seaAnchorsLost ?? 0) + 1};
      await spendFiringActionAndSaveBoat(actor, person, key, next, {}, deps);
      return `${actor.name}: ${person.name} cuts the sea anchor loose (firing action).`;
    }
    if ((boat.seaAnchor.retrievingTurns ?? 0) > 0) throw new Error("Sea anchor retrieval is already in progress.");
    const next = {...boat, seaAnchor: {...boat.seaAnchor, retrievingTurns: BOAT_EQUIPMENT.seaAnchor.retrieveSeconds}};
    const saved = await confirmedWrite(() => actor.update({"system.turnState.boat": replace(next)}), () => sameFacts(actor.system.turnState?.boat ?? null, next));
    if (!saved.saved) throw new Error(`${actor.name}: sea anchor retrieval was not saved.`);
    return `${actor.name}: crew begins retrieving the sea anchor (${BOAT_EQUIPMENT.seaAnchor.retrieveSeconds} seconds).`;
  }

  if (action === "boatGrounding") {
    const operation = choice(payload.operation ?? "check", ["check", "unground"], "grounding operation");
    if (operation === "unground") {
      if (!boat.aground) throw new Error("This craft is not currently aground.");
      if (boat.permanentlyStuck) throw new Error("This craft is permanently stuck and requires outside salvage help.");
      const nowTime = typeof game.time?.worldTime === "number" ? game.time.worldTime : null;
      const last = boat.ungroundAttemptAt;
      if (last) {
        const sameEncounter = last.encounter === state.id;
        const elapsedTurns = sameEncounter && typeof last.turn === "number" ? state.turn - last.turn : 0;
        const elapsedTime = nowTime !== null && typeof last.worldTime === "number" ? nowTime - last.worldTime : 0;
        if (elapsedTime < 3600 && (!sameEncounter || elapsedTurns < 3600)) {
          throw new Error("An ungrounding attempt can only be made once per hour.");
        }
      }
      const roll2d = await deps.roll("2d6");
      const twoPropellers = (actor.system.design.propellers ?? 0) === 2 && !actor.system.design.jetDrive;
      const res = boatUngroundRoll({body, roll: roll2d.total, twoPropellers, propsDamaged: Boolean(boat.propsDamaged)});
      const attempt = {encounter: state.id, turn: state.turn, worldTime: nowTime};
      const next = {...boat, aground: !res.freed, permanentlyStuck: res.permanentlyStuck};
      if (res.freed) delete next.ungroundAttemptAt;
      else next.ungroundAttemptAt = attempt;
      const saved = await confirmedWrite(() => actor.update({"system.turnState.boat": replace(next)}), () => sameFacts(actor.system.turnState?.boat ?? null, next));
      if (!saved.saved) throw new Error(`${actor.name}: ungrounding result was not saved.`);
      if (res.permanentlyStuck) return `${actor.name}: ungrounding roll natural 2 — permanently stuck; requires outside salvage help.`;
      return `${actor.name}: ungrounding roll 2d6=${roll2d.total} (mod ${res.modifier >= 0 ? `+${res.modifier}` : res.modifier}, total ${res.total}) — ${res.freed ? "freed from the bottom!" : "remains aground (try again in 1 hour)."}`;
    }
    deps.requireGM(user);
    if (payload.waterDepth === undefined || payload.waterDepth === null) throw new Error("Provide a water depth for the grounding check.");
    const depth = nonnegative(payload.waterDepth, "Water depth");
    const bottom = choice(payload.bottom ?? "soft", ["soft", "hard"], "bottom type");
    const hardDie = bottom === "hard" ? (await deps.roll("1d6")).total : null;
    const propDie = !actor.system.design.jetDrive ? (await deps.roll("1d6")).total : null;
    const res = boatGroundingCheck({
      body,
      waterDepth: depth,
      speed: Math.abs(actor.system.speed ?? 0),
      bottom,
      hydrofoils: Boolean(actor.system.design.hydrofoils),
      foilsRaised: Boolean(boat.foilsRaised),
      externalKeel: Boolean(actor.system.design.externalKeel),
      weightedKeel: Boolean(actor.system.design.weightedKeel),
      hardScrapeDie: hardDie,
      propDamageDie: propDie,
      jetDrive: Boolean(actor.system.design.jetDrive)
    });
    const next = {...boat, aground: res.status === "aground", ...(res.propDamaged ? {propsDamaged: true} : {})};
    if (!boat.aground && res.status === "aground") {
      delete next.ungroundAttemptAt;
      next.permanentlyStuck = false;
    }
    const nextSpeed = res.status === "aground" ? (res.speedAfter === 0 ? 0 : Math.sign(actor.system.speed || 1) * res.speedAfter) : (actor.system.speed ?? 0);
    const saved = await confirmedWrite(
      () => actor.update({"system.turnState.boat": replace(next), "system.speed": nextSpeed}),
      () => sameFacts(actor.system.turnState?.boat ?? null, next) && (actor.system.speed ?? 0) === nextSpeed
    );
    if (!saved.saved) throw new Error(`${actor.name}: grounding state was not saved.`);
    if (res.status === "clear") return `${actor.name}: clears ${depth}\" water (draft ${res.draft}\").`;
    if (res.status === "scraping") return `${actor.name}: scrapes ${bottom} bottom at ${depth}\" (D${res.hazard} hazard${res.takesSideswipe ? "; underbody takes sideswipe collision damage" : ""}${res.propDamaged ? "; propellers hit" : ""}).`;
    return `${actor.name}: runs aground on ${bottom} bottom (${depth}\" < draft ${res.draft}\")! Speed drops to ${res.speedAfter} mph, D${res.hazard} hazard, underbody sideswipe (${res.damagePerDieModifier > 0 ? "+1" : "-1"}/die)${res.propDamaged ? ", propellers hit" : ""}.`;
  }

  if (action === "boatCrash") {
    deps.requireGM(user);
    const {naval} = boatCrashFacts(actor, state, deps.designFor);
    const {update, boat: next, destroyed, summary} = await boatCrashOutcome(naval, deps.roll, {
      difficulty: finite(payload.difficulty ?? 3, "Difficulty", {min: 0, integer: true}),
      skill: finite(payload.skill ?? 0, "Skill", {integer: true}),
      modifier: finite(payload.modifier ?? 0, "Modifier", {integer: true})
    });
    const saved = await confirmedWrite(
      () => actor.update(update),
      () => sameFacts(actor.system.turnState?.boat ?? null, next) && actor.system.turnState?.crash == null
        && actor.system.turnState.firePenalty === update["system.turnState.firePenalty"]
        && (!Object.hasOwn(update, "system.turnState.stopStamp") || (actor.system.turnState.stopStamp === naval.stopStamp && actor.system.turnState.stoppedTurn === false))
        && (actor.system.speed ?? 0) === update["system.speed"] && Boolean(actor.system.destroyed) === destroyed
    );
    if (!saved.saved) throw new Error(`${actor.name}: Crash Table 5 outcome was not saved.`);
    return `${actor.name}: ${summary}`;
  }

  throw new Error(`Unsupported naval action: ${action}`);
}

/**
 * Advances naval turn-end state inside phase 5: hydrofoil lift/drop, anchor & sea anchor
 * deceleration, hull breach flooding, bilge pumping, flooding stage checks, and weighted-keel self-righting.
 */
export async function boatEndTurn(actor, state, update, {roll, designFor}) {
  const design = actor.system.design;
  if (!isWaterBody(sailingBody(actor.system)) || actor.system.destroyed) return [];
  const airborne = Boolean(actor.system.turnState?.heli?.airborne);
  const body = sailingBody(actor.system);
  const boat = boatStateOf(actor);
  const reports = [];
  let changed = false;
  let speed = Math.abs(update["system.speed"] ?? actor.system.speed ?? 0);
  const sign = Math.sign((update["system.speed"] ?? actor.system.speed) || 1);

  // Standard anchor descent / bottomed deceleration / chain break (p. 24); skipped while an amphibious grasshopper is airborne.
  const ruleset = activeRuleset(state);
  const perTurn = phasesPerTurn(ruleset);
  if (!airborne && boat.anchor?.deployed) {
    let bottomed = Boolean(boat.anchor.bottomed);
    let descended = boat.anchor.descended ?? 0;
    let chainBroken = false;
    // Simulate remaining phases of the drop turn (or 5 phases on subsequent turns) if not already bottomed.
    const phases = boat.anchor.deployedTurn === state.turn ? Math.max(1, perTurn + 1 - (boat.anchor.deployedPhase ?? 1)) : perTurn;
    for (let p = 0; p < phases && !bottomed && !chainBroken; p++) {
      const step = anchorStep({depth: boat.anchor.depth, descended, speed, ruleset});
      descended = step.descended;
      bottomed = step.bottomed;
    }
    if (bottomed && speed > 0) {
      const br = (await roll("2d6")).total;
      const check = anchorStep({depth: boat.anchor.depth, descended, speed, breakRoll: br, ruleset});
      chainBroken = check.chainBroken;
      if (chainBroken) {
        boat.anchor = null;
        boat.anchorLost = true;
        changed = true;
        reports.push(`${actor.name}: anchor chain snapped (2d6=${br})!`);
      } else {
        speed = Math.max(0, speed - 15);
        boat.anchor = {...boat.anchor, descended, bottomed: true};
        changed = true;
        reports.push(`${actor.name}: bottomed anchor slows craft by 15 mph to ${speed} mph.`);
      }
    } else if (descended !== boat.anchor.descended || bottomed !== boat.anchor.bottomed) {
      boat.anchor = {...boat.anchor, descended, bottomed};
      changed = true;
    }
  }

  // Sea anchor deceleration and retrieval countdown (p. 68).
  if (!airborne && boat.seaAnchor?.deployed) {
    const seaAnchorActive = (boat.seaAnchor.deployedEncounter && boat.seaAnchor.deployedEncounter !== state.id) || (boat.seaAnchor.deployedTurn ?? 0) < state.turn;
    if (seaAnchorActive && speed > 0) {
      speed = Math.max(0, speed - BOAT_EQUIPMENT.seaAnchor.deceleration);
      changed = true;
      reports.push(`${actor.name}: sea anchor decelerates craft by ${BOAT_EQUIPMENT.seaAnchor.deceleration} mph to ${speed} mph.`);
    }
    if ((boat.seaAnchor.retrievingTurns ?? 0) > 0) {
      boat.seaAnchor.retrievingTurns -= 1;
      changed = true;
      if (boat.seaAnchor.retrievingTurns <= 0) {
        boat.seaAnchor = null;
        reports.push(`${actor.name}: sea anchor retrieved.`);
      }
    }
  }

  // Continuing grounding deceleration (p. 25): -30 mph/turn while continuing moving aground.
  if (!airborne && boat.aground && speed > 0) {
    speed = Math.max(0, speed - 30);
    changed = true;
    reports.push(`${actor.name}: continuing aground decelerates craft by 30 mph to ${speed} mph.`);
  }

  // Swamping engine restart countdown (minor swamping: 3 turns) and major-swamping restart roll (1 on 1d6; p. 12).
  if ((boat.engineRestartTurns ?? 0) > 0) {
    boat.engineRestartTurns -= 1;
    changed = true;
    if (boat.engineRestartTurns <= 0) {
      delete boat.engineRestartTurns;
      reports.push(`${actor.name}: swamped engine finishes restarting.`);
    }
  } else if (boat.engineStoppedSwamped) {
    const restartRoll = (await roll("1d6")).total;
    if (restartRoll === 1) {
      boat.engineStoppedSwamped = false;
      changed = true;
      reports.push(`${actor.name}: swamped engine restarts (1d6=1).`);
    }
  }

  // Capsized deceleration and weighted-keel self-righting (pp. 12, 68).
  if (!airborne && boat.capsized) {
    if (speed > 0) {
      speed = Math.max(0, speed - 20);
      changed = true;
    }
    if (design.weightedKeel && typeof boat.keelRightingTurns === "number") {
      boat.keelRightingTurns -= 1;
      changed = true;
      if (boat.keelRightingTurns <= 0) {
        boat.capsized = false;
        delete boat.keelRightingTurns;
        reports.push(`${actor.name}: weighted keel rights the capsized hull (operational next turn).`);
      }
    }
  }

  // Hydrofoils automatically rise at 35+ mph and settle below 35 mph (p. 68), evaluated AFTER turn-end speed reductions
  // and BEFORE flooding checks so draft, performance bonuses, and breach intake reflect the final turn-end state.
  const stats = designFor(actor);
  if (!airborne && design.hydrofoils) {
    const shouldRaise = speed >= HYDROFOIL_LIFT_SPEED && !boat.capsized;
    if (Boolean(boat.foilsRaised) !== shouldRaise) {
      boat.foilsRaised = shouldRaise;
      changed = true;
      const targetTop = shouldRaise ? (stats.topSpeedFoils ?? stats.topSpeed) : stats.topSpeed;
      const targetHC = shouldRaise ? (stats.foilHandlingClass ?? stats.handlingClass) : stats.handlingClass;
      update["system.topSpeed"] = targetTop;
      update["system.handlingClass"] = targetHC;
      reports.push(`${actor.name}: hydrofoils ${shouldRaise ? `lift the hull out of the water (draft 0", top speed ${targetTop} mph, HC ${targetHC})` : `settle back into the water (top speed ${targetTop} mph, HC ${targetHC})`}.`);
    }
  }

  // Flooding from breached hull facings & bilge pumping (pp. 66-67).
  // While an amphibious boat grasshopper is airborne, no water enters through hull breaches, though bilge pumps can still drain water aboard.
  if (isBoatHull(body)) {
    let intake = {spacesAdded: 0};
    if (!airborne) {
      const breached = breachedFacings(actor);
      const hasUnderbody = Boolean(breached.underbody || breached.underbodyBack);
      const underbodyDie = hasUnderbody && !boat.foilsRaised ? (await roll("1d6")).total : null;
      intake = boatFloodingIntake({
        body,
        hydrofoilsRaised: Boolean(boat.foilsRaised),
        breached,
        underbodyDie,
        maneuversTowardLeft: boat.turnLeftManeuvers ?? 0,
        maneuversTowardRight: boat.turnRightManeuvers ?? 0,
        forwardInches: boat.turnForwardInches ?? 0,
        reverseInches: boat.turnReverseInches ?? 0
      });
    }
    let waterSpaces = (boat.waterSpaces ?? 0) + intake.spacesAdded;
    let pumped = 0;
    if (boat.bilgePumpOn && waterSpaces > 0) {
      const pumps = activeBilgePumpCount(actor);
      for (let i = 0; i < pumps && waterSpaces > 0; i++) {
        const res = bilgePumpRoll((await roll("1d6")).total);
        pumped += res.pumpedSpaces;
        waterSpaces = Math.max(0, waterSpaces - res.pumpedSpaces);
      }
    }
    const totalSpaces = Math.max(1, (stats.spaces ?? 1) + (stats.cargoSpaces ?? 0));
    const flood = boatFloodingState({waterSpaces, totalSpaces});
    const staleFlood = waterSpaces > 0 && (boat.floodStage !== flood.stage || (flood.sunk && !boat.sunk));
    if (intake.spacesAdded > 0 || pumped > 0 || staleFlood || boat.turnLeftManeuvers || boat.turnRightManeuvers || boat.turnForwardInches || boat.turnReverseInches) {
      boat.waterSpaces = waterSpaces;
      boat.turnLeftManeuvers = 0;
      boat.turnRightManeuvers = 0;
      boat.turnForwardInches = 0;
      boat.turnReverseInches = 0;
      changed = true;
      boat.floodStage = flood.stage;
      if (flood.sunk) {
        boat.sunk = true;
        update["system.destroyed"] = true;
        reports.push(`${actor.name}: took on ${intake.spacesAdded} water space(s)${pumped ? ` (pumped ${pumped})` : ""} -> ${waterSpaces}/${totalSpaces} spaces; boat sinks!`);
      } else {
        reports.push(`${actor.name}: flooding ${waterSpaces}/${totalSpaces} space(s) (stage: ${flood.stage}${intake.spacesAdded ? `, +${intake.spacesAdded} in` : ""}${pumped ? `, -${pumped} pumped` : ""}).`);
      }
    }
  }

  if (changed) {
    update["system.turnState.boat"] = replace(boat);
    update["system.speed"] = speed === 0 ? 0 : sign * speed;
  }
  return reports;
}
