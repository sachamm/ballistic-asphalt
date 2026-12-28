// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), pp. 134, 136-137 (issue #27):
// Service orchestration for rifle-launched grenades and needle-weapon drug effects.
import {
  RIFLE_GRENADE_SOURCE,
  RIFLE_GRENADE_ADAPTER_COST,
  RIFLE_GRENADE_SURCHARGE,
  attachedRifleGrenade,
  planRifleGrenadeAdapterFit,
  planRifleGrenadeAttach,
  planRifleGrenadeRemove,
  planRifleGrenadeShot,
  needleActCheck,
  advanceNeedleDrug
} from "../rules/cfh-personal-weapons.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {controlsAvailable, conscious, effectDurations, sightPenalty} from "../rules/personal-effects.mjs";
import {personalLoad, personalGunnery} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {representedOnFoot, resting} from "../rules/pedestrians.mjs";
import {occupiedVehicleRefusal, vehicleLauncherRefusal} from "../rules/grenade-readiness.mjs";
import {grenadeSchedule} from "../rules/grenades.mjs";
import {vehicleLauncherModifiers} from "../rules/personal-grenade-launcher.mjs";
import {laserScopeModifier} from "../rules/laser-scope.mjs";
import {riotShieldFirePenalty} from "../rules/riot-shield.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {handOpening} from "../rules/convertible-top.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {firingHeight} from "../rules/cloud-lines.mjs";
import {cloudSteps} from "../rules/combat.mjs";
import {inArc} from "../rules/geometry.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {choice, finite} from "../rules/validation.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson, tryPerson, itemPatch} from "./person-update.mjs";
import {afflictionUpdate} from "./personal-effects.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {firingSurface} from "./shot-conditions.mjs";
import {groundTargetCloudDistance, groundTargetHotSmokeDistance} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbedFeet} from "./climb-height.mjs";
import {grenadeSearchlight, grenadeLightNote} from "./searchlights.mjs";
import {levelRecord, resolveGrenades} from "./grenades.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {beforeOperation, holdOperation} from "./personal-operations.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);
const SOURCE_GATE = {flags: {"ballistic-asphalt": {source: RIFLE_GRENADE_SOURCE}}};

export async function addRifleGrenadeAdapter(actor, payload, state, user, {paid = false} = {}) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to fit a rifle-grenade adapter.");
  }
  if (state.active) throw new Error("Fit rifle-grenade adapters between encounters.");
  requireAllowedPreset(SOURCE_GATE, worldPublications());
  const weapon = actor.items.get(payload.itemId);
  if (!weapon) throw new Error("Choose an eligible rifle.");
  const plan = planRifleGrenadeAdapterFit(weapon);
  if (paid) {
    await chargeCampaign(actor, {
      cost: RIFLE_GRENADE_ADAPTER_COST,
      kind: "rifleGrenadeAdapter",
      name: weapon.name,
      insufficient: `A rifle-grenade adapter costs $${RIFLE_GRENADE_ADAPTER_COST}.`
    });
    const unsaved = await tryPerson(
      actor,
      {items: [itemPatch(weapon, {"system.rifleGrenadeAdapter": true, "system.cost": plan.cost})]},
      () => weapon.system.rifleGrenadeAdapter === true && weapon.system.cost === plan.cost
    );
    if (unsaved) {
      throw Object.assign(
        new Error(`${actor.name}: $${RIFLE_GRENADE_ADAPTER_COST} was charged, but the rifle-grenade adapter on ${weapon.name} ${unsaved}. Do not buy it again.`),
        {committed: true}
      );
    }
  } else {
    await savePerson(
      actor,
      {items: [itemPatch(weapon, {"system.rifleGrenadeAdapter": true, "system.cost": plan.cost})]},
      () => weapon.system.rifleGrenadeAdapter === true && weapon.system.cost === plan.cost,
      `the rifle-grenade adapter on ${weapon.name}`
    );
  }
  return `${actor.name}: rifle-grenade adapter fitted to ${weapon.name}${paid ? ` for $${RIFLE_GRENADE_ADAPTER_COST}` : " during setup"} (max range 15").`;
}

// Attach a carried grenade to an adapted rifle (+$5 surcharge when paid between encounters;
// instant between encounters, or a 3-second / 15-phase action during an encounter).
export async function attachRifleGrenade(actor, payload, state, user, deps) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to attach a rifle grenade.");
  }
  requireAllowedPreset(SOURCE_GATE, worldPublications());
  const ruleset = activeRuleset(state);
  const weapon = actor.items.get(payload.itemId);
  const grenade = actor.items.get(payload.grenadeId);
  const plan = planRifleGrenadeAttach(weapon, grenade, {ruleset});
  const addedGe = plan.grenadeData.ge ?? 1;
  if (!state.active) {
    const nextWeaponGe = (weapon.system.ge ?? 0) + addedGe;
    const items = [
      itemPatch(weapon, {"system.rifleGrenade": replace(plan.grenadeData), "system.ge": nextWeaponGe}),
      itemPatch(grenade, {"system.charges.value": 0, "system.ge": 0})
    ];
    const check = () => Boolean(attachedRifleGrenade(weapon)) && grenade.system.charges.value === 0 && weapon.system.ge === nextWeaponGe;
    if (payload.paid) {
      await chargeCampaign(actor, {
        cost: RIFLE_GRENADE_SURCHARGE,
        kind: "rifleGrenade",
        name: grenade.name,
        insufficient: `Attaching a rifle-launched grenade costs a $${RIFLE_GRENADE_SURCHARGE} surcharge.`
      });
      const unsaved = await tryPerson(actor, {items}, check);
      if (unsaved) {
        throw Object.assign(
          new Error(`${actor.name}: $${RIFLE_GRENADE_SURCHARGE} was charged, but attaching ${grenade.name} to ${weapon.name} ${unsaved}. Do not pay again; the GM records the attachment or refunds the charge.`),
          {committed: true}
        );
      }
    } else {
      await savePerson(actor, {items}, check, `attaching ${grenade.name} to ${weapon.name}`);
    }
    return `${actor.name}: attached ${grenade.name} to ${weapon.name}${payload.paid ? ` (+$${RIFLE_GRENADE_SURCHARGE})` : ""}; normal rifle fire is blocked until launched or removed.`;
  }
  const pose = await personalEquipmentContext(actor, payload, state, user, deps, true, true);
  if (!controlsAvailable(actor.system, {ruleset})) throw new Error("This character cannot act.");
  const now = phaseStamp(state);
  const op = {
    kind: "rifleGrenadeAttach",
    owner: actor.uuid,
    encounter: state.id,
    item: weapon.id,
    grenadeId: grenade.id,
    grenadeData: plan.grenadeData,
    at: now + plan.phases
  };
  const key = `${state.id}:${state.turn}`;
  const before = beforeOperation([actor]);
  await savePerson(
    actor,
    {
      "system.personalOperation": replace(op),
      "system.lastFired": key,
      ...(pose.scene ? {"system.pedestrian.pace": "stationary"} : {})
    },
    () => actor.system.personalOperation?.kind === "rifleGrenadeAttach" && actor.system.lastFired === key,
    `starting rifle-grenade attachment on ${weapon.name}`
  );
  await holdOperation(before, op, state);
  return `${actor.name}: attaching ${grenade.name} to ${weapon.name} (completes in 3 seconds / ${plan.phases} phases).`;
}

// Remove an attached rifle grenade (instant between encounters, or 1 second / 5 phases during encounter).
export async function removeRifleGrenade(actor, payload, state, user, deps) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to remove a rifle grenade.");
  }
  const ruleset = activeRuleset(state);
  const weapon = actor.items.get(payload.itemId);
  const plan = planRifleGrenadeRemove(weapon, {ruleset});
  if (!state.active) {
    const removed = plan.grenadeData;
    const restoredGe = removed.ge ?? 1;
    const nextWeaponGe = Math.max(0, (weapon.system.ge ?? 0) - restoredGe);
    const original = removed.grenadeId ? actor.items.get(removed.grenadeId) : null;
    if (original && original.system.kind === "personalGrenade") {
      await savePerson(
        actor,
        {
          items: [
            itemPatch(weapon, {"system.rifleGrenade": replace({}), "system.ge": nextWeaponGe}),
            itemPatch(original, {"system.charges.value": 1, "system.ge": restoredGe})
          ]
        },
        () => !attachedRifleGrenade(weapon) && original.system.charges.value === 1 && original.system.ge === restoredGe,
        `removing rifle grenade from ${weapon.name}`
      );
    } else {
      await savePerson(
        actor,
        {items: [itemPatch(weapon, {"system.rifleGrenade": replace({}), "system.ge": nextWeaponGe})]},
        () => !attachedRifleGrenade(weapon),
        `removing rifle grenade from ${weapon.name}`
      );
      await restoreRemovedGrenade(actor, removed);
    }
    return `${actor.name}: removed ${removed.name} from ${weapon.name}; normal rifle fire restored.`;
  }
  const pose = await personalEquipmentContext(actor, payload, state, user, deps, true, true);
  if (!controlsAvailable(actor.system, {ruleset})) throw new Error("This character cannot act.");
  const now = phaseStamp(state);
  const op = {
    kind: "rifleGrenadeRemove",
    owner: actor.uuid,
    encounter: state.id,
    item: weapon.id,
    grenadeData: plan.grenadeData,
    at: now + plan.phases
  };
  const key = `${state.id}:${state.turn}`;
  const before = beforeOperation([actor]);
  await savePerson(
    actor,
    {
      "system.personalOperation": replace(op),
      "system.lastFired": key,
      ...(pose.scene ? {"system.pedestrian.pace": "stationary"} : {})
    },
    () => actor.system.personalOperation?.kind === "rifleGrenadeRemove" && actor.system.lastFired === key,
    `starting rifle-grenade removal from ${weapon.name}`
  );
  await holdOperation(before, op, state);
  return `${actor.name}: removing ${plan.grenadeData.name} from ${weapon.name} (completes in 1 second / ${plan.phases} phases).`;
}

async function restoreRemovedGrenade(actor, grenadeData) {
  const preset = grenadeData.profile && PERSONAL_PRESETS[grenadeData.profile]
    ? structuredClone(PERSONAL_PRESETS[grenadeData.profile])
    : {
      name: grenadeData.name || "Grenade",
      type: "component",
      img: "systems/ballistic-asphalt/assets/pedestrian.svg",
      flags: {"ballistic-asphalt": {source: {publication: "classic-2014", page: 36}}},
      system: {
        personal: true,
        kind: "personalGrenade",
        grenadeType: grenadeData.type,
        grenadeFuse: grenadeData.fuse ?? "timer",
        grenadeDelay: grenadeData.delay ?? 1,
        cost: grenadeData.cost ?? 25,
        ge: grenadeData.ge ?? 1,
        charges: {value: 1, max: 1},
        durability: {value: 1, max: 1}
      }
    };
  preset.name = grenadeData.name || preset.name;
  preset.system.grenadeFuse = grenadeData.fuse ?? "timer";
  preset.system.grenadeDelay = grenadeData.delay ?? 1;
  preset.system.charges = {value: 1, max: 1};
  const before = new Set(actor.items.map(i => i.id));
  const created = await confirmedWrite(
    () => actor.createEmbeddedDocuments("Item", [preset]),
    () => actor.items.some(i => !before.has(i.id))
  );
  if (!created.saved) {
    throw Object.assign(
      new Error(`${actor.name}: detached ${preset.name} from the rifle, but could not recreate its inventory record; the GM adds it by hand.`),
      {committed: true}
    );
  }
}

// Completes a pending rifleGrenadeAttach or rifleGrenadeRemove operation at phase end.
export async function finishRifleGrenadeOperation(actor, operation, state) {
  const op = operation ?? actor?.system?.personalOperation;
  if (!op || !["rifleGrenadeAttach", "rifleGrenadeRemove"].includes(op.kind)) return "";
  if (op.encounter !== state.id || phaseStamp(state) < op.at) return "";
  const weapon = actor.items.get(op.item);
  if (!weapon) {
    await actor.update({"system.personalOperation": replace({})});
    return `${actor.name}: rifle-grenade action cancelled (rifle no longer present).`;
  }
  if (op.kind === "rifleGrenadeAttach") {
    const grenade = actor.items.get(op.grenadeId);
    let attachPlan = null;
    try {
      if (grenade) attachPlan = planRifleGrenadeAttach(weapon, grenade);
    } catch {
      attachPlan = null;
    }
    if (!attachPlan) {
      await actor.update({"system.personalOperation": replace({})});
      return `${actor.name}: rifle-grenade attachment cancelled (rifle or grenade unavailable).`;
    }
    const nextWeaponGe = (weapon.system.ge ?? 0) + (attachPlan.grenadeData.ge ?? 1);
    await savePerson(
      actor,
      {
        "system.personalOperation": replace({}),
        items: [
          itemPatch(weapon, {"system.rifleGrenade": replace(attachPlan.grenadeData), "system.ge": nextWeaponGe}),
          itemPatch(grenade, {"system.charges.value": 0, "system.ge": 0})
        ]
      },
      () => Boolean(attachedRifleGrenade(weapon)) && !actor.system.personalOperation?.kind,
      `completing rifle-grenade attachment on ${weapon.name}`
    );
    return `${actor.name}: attached ${attachPlan.grenadeData.name} to ${weapon.name}; normal rifle fire is blocked until launched or removed.`;
  }
  const removed = attachedRifleGrenade(weapon) ?? op.grenadeData;
  const restoredGe = removed.ge ?? 1;
  const nextWeaponGe = Math.max(0, (weapon.system.ge ?? 0) - restoredGe);
  const original = removed.grenadeId ? actor.items.get(removed.grenadeId) : null;
  if (original && original.system.kind === "personalGrenade") {
    await savePerson(
      actor,
      {
        "system.personalOperation": replace({}),
        items: [
          itemPatch(weapon, {"system.rifleGrenade": replace({}), "system.ge": nextWeaponGe}),
          itemPatch(original, {"system.charges.value": 1, "system.ge": restoredGe})
        ]
      },
      () => !attachedRifleGrenade(weapon) && !actor.system.personalOperation?.kind && original.system.charges.value === 1,
      `completing rifle-grenade removal from ${weapon.name}`
    );
  } else {
    await savePerson(
      actor,
      {
        "system.personalOperation": replace({}),
        items: [itemPatch(weapon, {"system.rifleGrenade": replace({}), "system.ge": nextWeaponGe})]
      },
      () => !attachedRifleGrenade(weapon) && !actor.system.personalOperation?.kind,
      `completing rifle-grenade removal from ${weapon.name}`
    );
    await restoreRemovedGrenade(actor, removed);
  }
  return `${actor.name}: removed ${removed.name} from ${weapon.name}; normal rifle fire restored.`;
}

// Launch an attached rifle grenade (up to 15", host rifle's to-hit; clears rifleGrenade so normal fire resumes).
export async function fireRifleGrenade(actor, payload, state, user, deps) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to launch a rifle grenade.");
  }
  if (!state.active || payload.phase !== `${state.id}:${state.turn}:${state.phase}`) {
    throw new Error("Use the current encounter phase.");
  }
  const ruleset = activeRuleset(state);
  if (!controlsAvailable(actor.system, {ruleset})) throw new Error("This character cannot operate weapon controls.");
  if (actor.system.personalOperation?.encounter || actor.system.boarding?.encounter) {
    throw new Error("Finish the pending action before launching a rifle grenade.");
  }
  const ped = actor.system.pedestrian ?? {};
  if (resting(ped) || ped.standingUntil > phaseStamp(state)) {
    throw new Error("Finish standing or resting before launching a rifle grenade.");
  }
  assertCarriedLoadLegal(actor, actor.items.contents, {geError: limit => `Reduce this loadout to ${limit} GE before firing.`});
  const weapon = actor.items.get(payload.itemId);
  if (!weapon || !attachedRifleGrenade(weapon)) throw new Error("Choose a rifle with an attached rifle grenade.");
  if ((weapon.system.durability?.value ?? 0) <= 0 || weapon.system.storedIn) {
    throw new Error("Choose an intact retrieved rifle.");
  }
  const key = `${state.id}:${state.turn}`;
  if (actor.system.lastFired === key) throw new Error("This character has already used this turn's firing action.");
  if (weapon.system.lastFired === key) throw new Error("This weapon has already fired this turn.");

  const foot = representedOnFoot(actor.system, state.participants.includes(actor.uuid));
  let token, scene, origin, climbed = 0, carrier = null, aboard = {}, lit;
  if (foot) {
    if (!state.participants.includes(actor.uuid)) throw new Error("Include this pedestrian in the encounter first.");
    if (["sprint", "crawl"].includes(ped.pace)) throw new Error("Sprinting or crawling characters cannot fire.");
    await deps.assertMovementComplete(state);
    token = await deps.tokenFor(actor, payload.tokenUuid, user);
    scene = token.parent;
    origin = deps.tokenPose(token).pose;
    climbed = climbedFeet(token);
  } else {
    const refusal = vehicleLauncherRefusal(actor, state, game.actors, c => deps.localState?.(c, state) ?? {});
    if (refusal) throw new Error(refusal);
    const occ = occupiedVehicleRefusal(actor, state, game.actors, "launching a rifle grenade from it");
    if (occ.refusal) throw new Error(occ.refusal);
    carrier = occ.carrier;
    const local = deps.localState?.(carrier, state) ?? {};
    await deps.assertMovementComplete(state);
    token = await deps.tokenFor(carrier, payload.carrierTokenUuid, user);
    scene = token.parent;
    const shape = deps.tokenPose(token);
    const roof = handOpening(carrier, actor, state);
    const firingSide = !roof && !(vehicleFamily(carrier.system.design.body) === "cycle" && occ.role === "driver")
      ? choice(payload.firingSide || "left", ["left", "right"], "firing side") : null;
    origin = firingPoint(shape, firingSide ?? "");
    aboard = vehicleLauncherModifiers({
      speed: carrier.system.speed ?? 0,
      role: occ.role,
      maneuver: local.maneuver ?? 0,
      hazard: hazardInPhase(local),
      firePenalty: local.firePenalty ?? 0,
      airborne: airborneFireModifier(local)
    });
    const surface = firingSurface(carrier, token, {state, tokenPose: deps.tokenPose, roadZones: deps.roadZones});
    if (surface) aboard.surface = surface;
  }

  const target = {
    x: finite(payload.x, "Grenade target X", {min: 0}),
    y: finite(payload.y, "Grenade target Y", {min: 0})
  };
  const scale = deps.tokenPose(token).scale;
  if ((scene.width && target.x * scale > scene.width) || (scene.height && target.y * scale > scene.height)) {
    throw new Error("Choose a target square within the scene.");
  }
  if (carrier && !handOpening(carrier, actor, state)) {
    const firingSide = choice(payload.firingSide || "left", ["left", "right"], "firing side");
    if (!inArc(deps.tokenPose(token).pose, target, firingSide, counterDimensions(carrier.system.design.body))) throw new Error("Fire through the selected vehicle side arc.");
  }

  const lineArgs = {
    scene, scale, roadZones: deps.roadZones, state, token, origin, target, climbed,
    height: firingHeight({pedestrian: !carrier, vehicle: carrier})
  };
  const crossed = groundTargetCloudDistance(lineArgs);
  const hotCrossed = groundTargetHotSmokeDistance(lineArgs);
  const vision = personalVision(actor, {night: state.nightCombat, irBlocked: hotSmokeBlocksIr(hotCrossed)});
  lit = grenadeSearchlight(state, {scene, point: target, night: vision.night, firerVehicleUuid: carrier?.uuid ?? "", tokenPose: deps.tokenPose, firer: actor});
  const otherMod = finite(payload.modifier ?? 0, "Grenade modifier", {min: -30, max: 30})
    + laserScopeModifier(weapon)
    + (foot ? riotShieldFirePenalty(actor, {onFoot: true}) : 0);
  const shot = planRifleGrenadeShot(weapon, {
    origin, target, climbed,
    skill: personalGunnery(actor.system, {ruleset}),
    visibility: sightPenalty(actor.system, lit.blinded, {ruleset}) + lit.night + vision.paint - cloudSteps(crossed),
    other: otherMod,
    delay: payload.delay,
    fuse: payload.fuse,
    aboard,
    ruleset
  });

  const schedule = grenadeSchedule(state, {delay: shot.delay, fuse: shot.fuse, placed: false, ruleset});
  const grenade = {
    id: `${state.id}:${weapon.uuid}:rg:${state.turn}:${state.phase}`,
    actor: actor.uuid,
    ...(carrier ? {vehicle: carrier.uuid} : {}),
    scene: scene.id,
    ...levelRecord(token),
    launched: true,
    required: shot.required,
    type: shot.round,
    fuse: shot.fuse,
    origin: {x: origin.x, y: origin.y},
    target,
    placed: false,
    modifiers: shot.modifiers,
    ...schedule,
    status: "flying"
  };

  const launchedGe = attachedRifleGrenade(weapon)?.ge ?? 1;
  const nextWeaponGe = Math.max(0, (weapon.system.ge ?? 0) - launchedGe);
  await savePerson(
    actor,
    {
      "system.lastFired": key,
      ...(foot ? {"system.pedestrian.pace": "stationary"} : {}),
      items: [itemPatch(weapon, {"system.rifleGrenade": replace({}), "system.ge": nextWeaponGe, "system.lastFired": key})]
    },
    () => !attachedRifleGrenade(weapon) && actor.system.lastFired === key,
    `launching rifle grenade from ${weapon.name}`
  );
  state.grenades = [...(state.grenades ?? []), grenade];
  try {
    await deps.saveEncounter(state);
    const reports = await resolveGrenades(state, deps);
    if (reports.length) await deps.saveEncounter(state);
    return `${actor.name}: launched ${shot.round} rifle grenade from ${weapon.name} (to-hit ${shot.required}, range ${shot.range.toFixed(1)}"${grenadeLightNote(lit)}); normal rifle fire restored.${reports.length ? ` ${reports.join("; ")}` : ""}`;
  } catch (error) {
    throw Object.assign(
      reasonedError(error, reason => `${actor.name}: rifle grenade launched from ${weapon.name}, but its flight did not save (${reason}). Do not repeat; the GM resolves it by hand.`),
      {committed: true}
    );
  }
}

// ---- Needle Drug Application & End-of-Turn Progression (CfH pp. 136-137) ----

export async function applyNeedleHit(person, hit, state) {
  if (!person || person.type !== "driver") return "";
  const drug = hit.needleDrug;
  const current = person.system.needleDrug;
  // Keep neurotoxin if already afflicted by neurotoxin (higher lethality), otherwise record new drug.
  const nextDrug = current?.active && current.encounter === state.id && current.drug === "neurotoxin" ? "neurotoxin" : drug;
  const remaining = current?.active && current.encounter === state.id && Number.isSafeInteger(current.remaining)
    ? current.remaining
    : Math.max(1, person.system.health?.value ?? 3);
  const record = {
    active: true,
    encounter: state.id,
    drug: nextDrug,
    // Another hit cannot cancel this turn's check or trigger a reroll.
    ...(current?.active && current.encounter === state.id && current.lastTurn === state.turn
      ? {actionBlocked: Boolean(current.actionBlocked), lastTurn: current.lastTurn} : {}),
    remaining,
    source: hit.cause ?? "needle weapon"
  };
  await savePerson(
    person,
    {"system.needleDrug": replace(record)},
    () => person.system.needleDrug?.active === true && person.system.needleDrug?.drug === nextDrug,
    `${person.name}'s needle drug affliction`
  );
  return `${person.name}: penetrated by ${nextDrug} needle (1d6 ${hit.effectRoll} > ${hit.armorDP ?? 0} armor DP); takes 1 drug DP at the end of each turn.`;
}

export async function advanceNeedleDrugs(state, {roll}) {
  const reports = [];
  if (!state?.active) return reports;
  const ruleset = activeRuleset(state), perTurn = phasesPerTurn(ruleset);
  const visited = new Set();
  for (const uuid of [...(state.participants ?? [])]) {
    const actor = await fromUuid(uuid);
    if (!actor) continue;
    const people = actor.type === "driver"
      ? [actor]
      : (actor.system?.crew ?? []).map(m => game.actors.get(m.actorId)).filter(Boolean);
    for (const person of people) {
      if (person.type !== "driver" || visited.has(person.uuid)) continue;
      visited.add(person.uuid);
      const aff = person.system.needleDrug;
      if (!aff?.active || aff.encounter !== state.id) continue;
      if (aff.lastTurn === state.turn) continue;
      if (person.system.medical?.dead) {
        await savePerson(person, {"system.needleDrug": replace({...aff, active: false, lastTurn: state.turn})}, () => person.system.needleDrug?.active === false, `${person.name}'s needle cleanup`);
        continue;
      }
      const needsSleepRoll = aff.drug === "soporific" && Math.max(0, (aff.remaining ?? 0) - 1) <= 0;
      const sleepDie = needsSleepRoll ? (await roll("1d6")).total : 3;
      const step = advanceNeedleDrug(aff, {health: person.system.health?.value ?? 3, sleepDie, ruleset});
      const nextAffliction = {...step.affliction, lastTurn: state.turn, actionBlocked: false};
      const patch = {"system.needleDrug": replace(nextAffliction)};
      if (step.outcome === "dead") {
        patch["system.health.value"] = 0;
        patch["system.medical.dead"] = true;
        patch["system.medical.stable"] = false;
        if (person.system.onFoot !== false) {
          patch["system.pedestrian.prone"] = true;
          patch["system.pedestrian.pace"] = "stationary";
        }
        await savePerson(person, patch, () => person.system.medical?.dead === true, `${person.name}'s neurotoxin death`);
        reports.push(`${person.name}: neurotoxin reached 0 DP; killed.`);
        continue;
      }
      if (aff.drug === "neurotoxin") {
        patch["system.health.value"] = step.nextHealth;
      }
      if (step.outcome === "asleep") {
        const eff = afflictionUpdate(person, step.effects, {cause: `soporific needle (${step.sleepMinutes} min sleep)`});
        Object.assign(patch, eff.update);
        await savePerson(person, patch, () => person.system.needleDrug?.active === false, `${person.name}'s soporific sleep`);
        reports.push(`${person.name}: soporific needle reached 0 DP; asleep for ${step.sleepMinutes} minutes.`);
        continue;
      }
      if (step.outcome === "unconscious") {
        const eff = afflictionUpdate(person, step.effects, {cause: `${aff.drug} needle (1 DP remaining)`});
        Object.assign(patch, eff.update);
        await savePerson(person, patch, () => person.system.needleDrug?.lastTurn === state.turn, `${person.name}'s needle unconsciousness`);
        reports.push(`${person.name}: ${aff.drug} needle reduced remaining DP to 1; passed out.`);
        continue;
      }
      // Still > 1 DP: roll 2d6 (7+ to act; -2 if soporific) only if currently conscious.
      if (!conscious(person.system)) {
        await savePerson(person, patch, () => person.system.needleDrug?.lastTurn === state.turn, `${person.name}'s needle progression`);
        reports.push(`${person.name}: ${aff.drug} needle (-1 DP, ${nextAffliction.remaining} left); already unconscious.`);
        continue;
      }
      const checkRoll = await roll("2d6");
      const check = needleActCheck({dice: checkRoll.total, drug: aff.drug});
      const actionBlocked = !check.canAct && isDeluxeRuleset(ruleset);
      if (actionBlocked) {
        patch["system.needleDrug"] = replace({...nextAffliction, actionBlocked: true});
      } else if (!check.canAct) {
        const eff = afflictionUpdate(person, effectDurations({stunned: perTurn}), {cause: `${aff.drug} needle act check failed (${check.total} vs 7)`});
        Object.assign(patch, eff.update);
      }
      await savePerson(person, patch, () => person.system.needleDrug?.lastTurn === state.turn &&
        Boolean(person.system.needleDrug.actionBlocked) === actionBlocked, `${person.name}'s needle progression`);
      reports.push(`${person.name}: ${aff.drug} needle (-1 DP, ${nextAffliction.remaining} left); act check 2d6 ${check.dice}${check.penalty ? ` ${check.penalty}` : ""} = ${check.total} vs 7: ${check.canAct ? "may act this turn" : "cannot act this turn"}.`);
    }
  }
  return reports;
}

export async function clearEncounterNeedleDrugs(actors, state = null) {
  for (const actor of actors ?? []) {
    if (actor?.type === "driver" && actor.system?.needleDrug?.active) {
      if (!state?.id || actor.system.needleDrug.encounter === state.id || !state.active) {
        await actor.update({"system.needleDrug": replace({...actor.system.needleDrug, active: false})});
      }
    }
  }
}
