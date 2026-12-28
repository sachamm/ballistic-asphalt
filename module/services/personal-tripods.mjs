// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower,electronicsDrain,drainPatch,reserveSaved} from "../rules/laser-reserve.mjs";
import {takingOffBattery,batteryBackSwap} from "../rules/personal-gear.mjs";
import {personalTurnKey} from "../rules/personal-readiness.mjs";
import {LASER_SCOPE_GUIDE_TO_HIT,hasLaserScope,laserScopeModifier,hasPersonalGuidanceBeam} from "../rules/laser-scope.mjs";
import {guidedAttack} from "../rules/laser-guidance.mjs";
import {hitFromFront} from "../rules/riot-shield.mjs";
import {tireWaterTargeting,pedestrianPosture,pedestrianInRubble} from "./terrain-regions.mjs";
import {controlsAvailable,conscious,sightPenalty} from "../rules/personal-effects.mjs";
import {damageFormula,cloudBonusLoss} from "../rules/twin-laser.mjs";
import {attackModifiers,attackResult,spendShot,counterTargetSpeed,rocketPodSize,beamThroughCloud,onFootDamage,sustainedLimit,nextSustained,trainingRound} from "../rules/combat.mjs";
import {softOnly,softReach,SOFT_NOTHING} from "../rules/soft-targets.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {isCycleBody,onSidecarSideStrictly,wholeCycleSidecarSplit} from "../rules/cycles-trikes.mjs";
import {burstSpecification} from "../rules/weapon-effects.mjs";
import {explosiveRound,metalLossThreshold,EXPLOSIVE_ROUND_RADIUS} from "../rules/explosive-rounds.mjs";
import {beamPowerWorking} from "../rules/equipment.mjs";
import {personalLoad,personalLoadedPrice} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {vegetationShotEffect} from "./atlas-terrain.mjs";
import {pedestrianSpeed,representedOnFoot,resting,rubbleBraced} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {LAY_DOWN_REFUSAL, partWayUp} from "../rules/climbing.mjs";
import {counterElevation, sceneCloudVolumes, sceneHotSmokeVolumes} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbRange, climbedFeet, climbPose, lowestPoint, requireSameHeight} from "./climb-height.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {pintleContact} from "../rules/pintle.mjs";
import {roofPerson,targetRoofPerson} from "../rules/convertible-top.mjs";
import {targetRider} from "./cycles-trikes.mjs";
import {heliRetractedWheelRefusal} from "./helicopters.mjs";
import {inArc,arcFacing,targetBearing,movementPreview} from "../rules/geometry.mjs";
import {counterDimensions} from "../rules/vehicles.mjs";
import {counterLayout,isLongBody,longAim} from "../rules/armor-locations.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {SIDECAR_TURRET,sidecarAim} from "../rules/sidecar-turrets.mjs";
import {BACK_TURRET,TURRET_MOUNTS,decoyContact,aimedTurretPlace,turretFace} from "../rules/turrets.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {
  tripodItem,tripodMagazineItem,tripodBatteryItem,tripodGearItem,chargedTripodBatteries,tripodModes,
  tripodMembers,tripodPower,tripodAimed,tripodWeapon,tripodMagazine,tripodCarryBulk,tripodGunnery,tripodLauncherItem,tripodLauncherMagazineLoad,TRIPOD_LAUNCHER_FIRE,
  tripodMagazineMatches,tripodWireMissileReloadItem,tripodReloadPhases,TWGM_PROFILE,TWGM_SOURCE
} from "../rules/personal-tripods.mjs";
import {guidedMissile,WIRE_GUIDED,closePenalty,MISSILE_SPEED} from "../rules/guided-missiles.mjs";
import {guidedShotLimpet} from "./limpet-beacon.mjs";
import {levelOf} from "./evening-out.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {planTripodLauncherReload} from "../rules/personal-grenade-launcher.mjs";
import {searchlightConditions} from "./searchlights.mjs";
import {firingSurface,requireOpenLine} from "./shot-conditions.mjs";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,lineHeading,outOfArc,reachesCounter} from "../rules/line-of-fire.mjs";
import {chargeCampaign} from "./funds.mjs";
import {addPersonItem,itemPatch,savePerson,tryPerson} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {encounterCounters} from "./encounter-scene.mjs";
import {cloudLinePenalty} from "../rules/cloud-lines.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
import {wallBlocksSight,wallsAt,arenaWallFireRefusal} from "./scene-walls.mjs";
import {wallStance} from "../rules/arena-walls.mjs";
import {MISSED_SHOT_MODIFIER} from "../rules/missed-shots.mjs";
import {structureAim,openingCover,structureBeyond,resolveMiss,applyStructuralFire} from "./structural-fire.mjs";
import {openingHit,structureModifiers} from "../rules/structural-fire.mjs";
import {levelWith,planNextTarget,requireBuildingScenario} from "./missed-shots.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {makesFlameSmoke} from "../rules/flame-smoke.mjs";
import {requireAllowedPreset,requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {isAvCrossbow,avCrossbowRangeModifier} from "../rules/dueltrack-weapons.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,acrobaticsDefenseModifier,archerySkillModifier} from "../rules/compendium-skills.mjs";
import {criticalText,structuralCriticalDamage} from "../rules/critical-hits.mjs";
import {isCritical,withCritical} from "./critical-hits.mjs";

const replace = value => new foundry.data.operators.ForcedReplacement(value);
const facing = (source, target, dimensions) => arcFacing(source, target, dimensions);

export function checkReach(item, pose, label = "tripod") {
  const where = item.system.storagePose;
  if (!pose?.scene) return;
  if (!where?.scene || where.scene !== pose.scene || Math.max(Math.abs(where.x - pose.x), Math.abs(where.y - pose.y)) > 0.25 + 1e-8) {
    throw new Error(`Stand beside the deployed ${label} in its recorded scene.`);
  }
  requireSameHeight(where, pose, label);
  if (wallBlocksSight({scene: pose.scene, level: pose.level}, {x: pose.x * pose.scale, y: pose.y * pose.scale}, {x: where.x * pose.scale, y: where.y * pose.scale})) {
    throw new Error(`A wall blocks access to the ${label}.`);
  }
}

function checkCarryLimit(actor, items) {
  assertCarriedLoadLegal(actor, items, {mode: "addition", geError: capacity => `This loadout exceeds the ${capacity}-GE carrying limit.`});
}

function selectedMember(weapon, payload) {
  const members = tripodMembers(weapon.system);
  const index = finite(payload.member ?? 0, "Tripod weapon number", {integer: true, min: 0, max: members.length - 1});
  return {index, data: members[index]};
}

export async function tripodEquipment(actor, action, payload, state, user, {tokenPose} = {}) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to change tripod equipment.");
  }
  if (state.active) throw new Error("Change personal loadouts between encounters.");
  const initialPose = () => {
    if (!tokenPose || !canvas.scene) return {};
    const tok = actor.getActiveTokens(false, true).find(t => t.parent.id === canvas.scene?.id);
    if (!tok) return {};
    const shape = tokenPose(tok);
    return {scene: tok.parent.id, level: wallsAt(tok).level, x: shape.pose.x, y: shape.pose.y, scale: shape.scale};
  };
  if (["setupTripod", "buyTripod"].includes(action)) {
    // A new tripod mounts only weapons from publications the world allows (#27).
    for (const key of [payload.preset].flat()) if (typeof key === "string" && Object.hasOwn(PRESETS, key)) requireAllowedPreset(PRESETS[key], worldPublications());
    const item = tripodWeapon(payload.preset, {
      gunshieldArmor: payload.gunshieldArmor ?? 0,
      wearMode: payload.initialMode ?? "carried",
      ruleset: worldRuleset()
    });
    if (item.system.wearMode === "laidDown") {
      const pose = initialPose();
      if (!pose.scene) throw new Error("Place this character on a scene before deploying tripod equipment.");
      item.system.storagePose = pose;
    }
    checkCarryLimit(actor, [...actor.items.contents, item]);
    const price = personalLoadedPrice(item);
    if (action === "buyTripod") {
      await chargeCampaign(actor, {cost: price, kind: "personalPurchase", name: item.name, insufficient: `Insufficient campaign funds; loaded tripod costs $${price}.`});
    }
    await addPersonItem(actor, item, action === "buyTripod" ? price : 0);
    return `${actor.name}: ${item.name} added${action === "buyTripod" ? ` for $${price}` : " during loadout setup"}.`;
  }
  if (["setupTripodMagazine", "buyTripodMagazine"].includes(action)) {
    const weapon = actor.items.get(payload.itemId);
    if (!tripodItem(weapon)) throw new Error("Select an owned tripod weapon for the extra magazine.");
    const profile = selectedMember(weapon, payload).data.personalProfile;
    if (profile === TWGM_PROFILE) requireAllowedSource("Tripod wire-guided missile reload", TWGM_SOURCE, worldPublications());
    const mag = tripodMagazine(profile, {wearMode: payload.initialMode ?? "carried", ruleset: worldRuleset()});
    if (mag.system.wearMode === "laidDown") {
      const pose = initialPose();
      if (!pose.scene) throw new Error("Place this character on a scene before deploying tripod equipment.");
      mag.system.storagePose = pose;
    }
    checkCarryLimit(actor, [...actor.items.contents, mag]);
    if (action === "buyTripodMagazine") {
      await chargeCampaign(actor, {cost: mag.system.cost, kind: "personalPurchase", name: mag.name, insufficient: `Insufficient campaign funds; this tripod magazine costs $${mag.system.cost}.`});
    }
    await addPersonItem(actor, mag, action === "buyTripodMagazine" ? mag.system.cost : 0);
    return `${actor.name}: ${mag.name} added${action === "buyTripodMagazine" ? ` for $${mag.system.cost}` : " during loadout setup"}.`;
  }
  throw new Error("Unsupported tripod equipment action.");
}

// aboardOk: this change needs no place on the ground, so a person aboard a vehicle may make it (no pose is returned).
async function onFootPose(actor, payload, state, user, {tokenFor, tokenPose, assertMovementComplete}, aboardOk = false) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to change tripod equipment.");
  }
  if (!state.active) {
    const token = actor.getActiveTokens(false, true).find(t => t.parent.id === canvas.scene?.id);
    if (!token) return {};
    const shape = tokenPose(token);
    return {scene: token.parent.id, level: wallsAt(token).level, x: shape.pose.x, y: shape.pose.y, scale: shape.scale};
  }
  if (payload.phase !== `${state.id}:${state.turn}:${state.phase}`) throw new Error("Use the current encounter phase.");
  const ped = actor.system.pedestrian ?? {};
  const foot = representedOnFoot(actor.system, state.participants.includes(actor.uuid));
  if (!conscious(actor.system) || actor.system.boarding?.encounter || actor.system.personalOperation?.encounter || resting(ped) || ped.standingUntil > phaseStamp(state) || ["sprint", "crawl"].includes(ped.pace)) {
    throw new Error("Finish the pending action, sprint, crawl, standing or rest before changing tripod equipment.");
  }
  if (actor.system.lastFired === `${state.id}:${state.turn}`) throw new Error("This character has already used this turn's firing action.");
  if (!foot && aboardOk) return {aboard: true};
  if (!foot) throw new Error("Deploy or pick up tripod gear while on foot; arrange vehicle cargo between encounters.");
  if (!state.participants.includes(actor.uuid)) throw new Error("Include this pedestrian in the encounter.");
  await assertMovementComplete(state);
  const token = await tokenFor(actor, payload.tokenUuid, user);
  const shape = tokenPose(token);
  return {scene: token.parent.id, level: wallsAt(token).level, x: shape.pose.x, y: shape.pose.y, scale: shape.scale, ...climbPose(token)};
}

export async function changeTripod(actor, payload, state, user, deps) {
  const item = actor.items.get(payload.itemId);
  const pose = await onFootPose(actor, payload, state, user, deps, batteryBackSwap(item, payload.mode));
  if (!tripodGearItem(item) || (item.system.quantity ?? 1) !== 1 || (item.system.durability.value <= 0 && !takingOffBattery(item, payload.mode))) {
    throw new Error("Choose an available individual tripod weapon, magazine or battery.");
  }
  if (payload.mode === "worn" && !tripodBatteryItem(item)) throw new Error("Only a tripod battery can be worn on the back.");
  const mode = choice(payload.mode, tripodModes(item), "tripod position");
  if (item.system.wearMode === mode) throw new Error("This tripod equipment is already in that position.");
  if (mode === "laidDown" && !pose.scene) throw new Error("Place this character on a scene before deploying tripod equipment.");
  if (mode === "laidDown" && partWayUp(actor.system.pedestrian, state)) throw new Error(LAY_DOWN_REFUSAL);
  if (item.system.wearMode === "laidDown") checkReach(item, pose, tripodItem(item) ? "tripod weapon" : tripodMagazineItem(item) ? "tripod magazine" : "tripod battery");
  const proposed = actor.items.map(entry => entry.id === item.id ? {id: entry.id, type: entry.type, system: {...entry.system, wearMode: mode}} : entry);
  checkCarryLimit(actor, proposed);
  const nextGe = tripodCarryBulk({type: item.type, system: {...item.system, wearMode: mode}});
  // The position and the firing action it uses in one update of the character, read back (#35).
  const key = `${state.id}:${state.turn}`;
  await savePerson(actor, {
    ...(state.active ? {"system.lastFired": key, ...(pose.aboard ? {} : {"system.pedestrian.pace": "stationary"})} : {}),
    items: [itemPatch(item, {"system.wearMode": mode, "system.ge": nextGe, "system.storagePose": replace(mode === "laidDown" ? pose : {})})]
  }, () => item.system.wearMode === mode && (!state.active || actor.system.lastFired === key), `the new position of ${item.name}`);
  return `${actor.name}: ${item.name} now ${mode === "laidDown" ? "deployed" : mode === "worn" ? "worn on the back" : "carried"}${state.active ? "; firing action used" : ""}.`;
}

export async function reloadTripod(actor, payload, state, user, deps) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to reload a tripod weapon.");
  }
  const weapon = actor.items.get(payload.itemId);
  const magazine = actor.items.get(payload.magazineId);
  if (!tripodItem(weapon) || weapon.system.durability.value <= 0) throw new Error("Choose an operational tripod weapon.");
  if (!tripodMagazineItem(magazine) || magazine.system.durability.value <= 0) throw new Error("Choose an available external tripod magazine.");
  const {index, data} = selectedMember(weapon, payload);
  if (!tripodMagazineMatches(data.personalProfile, magazine.system.personalProfile)) throw new Error("The external magazine does not match this tripod weapon.");
  if (data.disposable || (data.energyCost ?? 0) > 0 || !(data.ammunition?.max > 0)) {
    throw new Error("This tripod weapon cannot be reloaded from an external magazine.");
  }
  const missing = data.ammunition.max - data.ammunition.value;
  if (missing <= 0) throw new Error("This tripod weapon is already full.");
  if ((magazine.system.ammunition?.value ?? 0) <= 0) throw new Error("The selected tripod magazine is empty.");
  if (state.active) {
    const pose = await onFootPose(actor, payload, state, user, deps);
    if (data.wearMode !== "laidDown") throw new Error("Deploy the tripod weapon before reloading from an external magazine.");
    checkReach(weapon, pose, "tripod weapon");
    if (magazine.system.wearMode === "laidDown") checkReach(magazine, pose, "tripod magazine");
    const ruleset = activeRuleset(state), reloadPhases = tripodReloadPhases({ruleset});
    if (isDeluxeRuleset(ruleset) && reloadPhases > 0) {
      const key = `${state.id}:${state.turn}`, at = phaseStamp(state) + reloadPhases;
      const operation = {kind: "tripodReload", owner: actor.uuid, encounter: state.id, weapon: weapon.id, magazine: magazine.id, member: index, at};
      const before = beforeOperation([actor]);
      await savePerson(actor, {"system.personalOperation": replace(operation), "system.lastFired": key, "system.pedestrian.pace": "stationary"},
        () => actor.system.personalOperation?.kind === "tripodReload" && actor.system.personalOperation.at === at && actor.system.lastFired === key, `reloading ${weapon.name}`);
      await holdOperation(before, operation, state);
      return `${actor.name}: reloading ${weapon.name} from ${magazine.name}; completes in ${reloadPhases} phases.`;
    }
  }
  // A launcher's grenades move in firing order, and the magazine is worth what is left in it.
  const launcher = tripodLauncherItem(weapon) ? planTripodLauncherReload(weapon.system, magazine.system) : null, worth = launcher ? tripodLauncherMagazineLoad(launcher.magazine) : null;
  const transfer = Math.min(missing, magazine.system.ammunition.value);
  const loaded = data.ammunition.value + transfer, left = magazine.system.ammunition.value - transfer, key = `${state.id}:${state.turn}`;
  const update = index ? {"system.tripodLinked": weapon.system.tripodLinked.map((entry, i) =>
    i === index - 1 ? {...entry, rounds: loaded} : {...entry})} : {"system.ammunition.value": loaded};
  const spentTwgmReload = tripodWireMissileReloadItem(magazine) && left === 0;
  // The rounds, both loads and the firing action in one update of the character, read back (#35).
  await savePerson(actor, {
    ...(state.active ? {"system.lastFired": key, "system.pedestrian.pace": "stationary"} : {}),
    items: [
      itemPatch(weapon, {...update, ...(launcher ? {"system.grenadeRounds": launcher.weapon} : {})}),
      itemPatch(magazine, {"system.ammunition.value": left, ...(spentTwgmReload ? {"system.ge": 0} : {}), ...(launcher ? {"system.grenadeRounds": launcher.magazine, "system.cost": worth.cost, "system.weight": worth.weight} : {})})
    ]
  }, () => selectedMember(weapon, payload).data.ammunition.value === loaded && magazine.system.ammunition.value === left && (!spentTwgmReload || magazine.system.ge === 0) && (!launcher || JSON.stringify([weapon.system.grenadeRounds, magazine.system.grenadeRounds, magazine.system.cost, magazine.system.weight]) === JSON.stringify([launcher.weapon, launcher.magazine, worth.cost, worth.weight])) && (!state.active || actor.system.lastFired === key), `the reload of ${weapon.name}`);
  return `${actor.name}: loaded ${transfer} round${transfer === 1 ? "" : "s"} into ${weapon.name} from ${magazine.name}${state.active ? "; firing action used" : ""}.`;
}

export async function finishTripodReload(actor, operation, state, {tokenPose} = {}) {
  const unsaved = await tryPerson(actor, {"system.personalOperation": replace({})}, () => !actor.system.personalOperation?.encounter);
  if (unsaved) return {pending: `${actor.name}: the end of reloading the tripod ${unsaved}; it stays pending and is tried again at the next phase end.`};
  try {
    if (!controlsAvailable(actor.system, {ruleset: activeRuleset(state)})) throw new Error("the character cannot act");
    const weapon = actor.items.get(operation.weapon), magazine = actor.items.get(operation.magazine);
    if (!tripodItem(weapon) || weapon.system.durability.value <= 0) throw new Error("the tripod weapon is no longer operational");
    if (!tripodMagazineItem(magazine) || magazine.system.durability.value <= 0) throw new Error("the tripod magazine is no longer available");
    const {index, data} = selectedMember(weapon, {member: operation.member ?? 0});
    if (!tripodMagazineMatches(data.personalProfile, magazine.system.personalProfile)) throw new Error("the external magazine no longer matches this tripod weapon");
    if (data.wearMode !== "laidDown") throw new Error("the tripod weapon is no longer deployed");
    if (state?.active && tokenPose) {
      const counter = encounterCounters(actor, state)[0];
      if (!counter) throw new Error("the character has no encounter counter on the scene");
      const shape = tokenPose(counter), pose = {scene: counter.parent.id, level: levelOf(counter), ...climbPose(counter), x: shape.pose.x, y: shape.pose.y, scale: shape.scale};
      checkReach(weapon, pose, "tripod weapon");
      if (magazine.system.wearMode === "laidDown") checkReach(magazine, pose, "tripod magazine");
    }
    const missing = data.ammunition.max - data.ammunition.value;
    if (missing <= 0 || (magazine.system.ammunition?.value ?? 0) <= 0) throw new Error("no rounds could be transferred");
    const launcher = tripodLauncherItem(weapon) ? planTripodLauncherReload(weapon.system, magazine.system) : null, worth = launcher ? tripodLauncherMagazineLoad(launcher.magazine) : null;
    const transfer = Math.min(missing, magazine.system.ammunition.value), loaded = data.ammunition.value + transfer, left = magazine.system.ammunition.value - transfer;
    const update = index ? {"system.tripodLinked": weapon.system.tripodLinked.map((entry, i) => i === index - 1 ? {...entry, rounds: loaded} : {...entry})} : {"system.ammunition.value": loaded};
    const spentTwgmReload = tripodWireMissileReloadItem(magazine) && left === 0;
    await savePerson(actor, {items: [itemPatch(weapon, {...update, ...(launcher ? {"system.grenadeRounds": launcher.weapon} : {})}), itemPatch(magazine, {"system.ammunition.value": left, ...(spentTwgmReload ? {"system.ge": 0} : {}), ...(launcher ? {"system.grenadeRounds": launcher.magazine, "system.cost": worth.cost, "system.weight": worth.weight} : {})})]},
      () => selectedMember(weapon, {member: index}).data.ammunition.value === loaded && magazine.system.ammunition.value === left && (!spentTwgmReload || magazine.system.ge === 0) && (!launcher || JSON.stringify([weapon.system.grenadeRounds, magazine.system.grenadeRounds, magazine.system.cost, magazine.system.weight]) === JSON.stringify([launcher.weapon, launcher.magazine, worth.cost, worth.weight])), `completing the reload of ${weapon.name}`);
    return `${actor.name}: loaded ${transfer} round${transfer === 1 ? "" : "s"} into ${weapon.name} from ${magazine.name}.`;
  } catch (error) {
    return `${actor.name}: tripod reload cancelled; ${error.message}.`;
  }
}

export async function fireTripod(actor, payload, state, user, {structuralDeps, tokenFor, tokenPose, assertMovementComplete, roadZones, localState, roll, saveEncounter, burstHits, encounter = () => state, layFlameSmoke, occupants}) {
  if (actor?.type !== "driver" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this character to fire a tripod weapon.");
  }
  if (!state.active || payload.phase !== `${state.id}:${state.turn}:${state.phase}`) throw new Error("Use the current encounter phase.");
  const ruleset = activeRuleset(state);
  if (!controlsAvailable(actor.system, {ruleset})) throw new Error("This character cannot act.");
  if (actor.system.personalOperation?.encounter) throw new Error("Finish the pending personal equipment action before firing.");
  const ped = actor.system.pedestrian ?? {};
  if (actor.system.boarding?.encounter || ped.standingUntil > phaseStamp(state) || resting(ped)) {
    throw new Error("Finish boarding, standing or resting before firing.");
  }
  const foot = representedOnFoot(actor.system, state.participants.includes(actor.uuid));
  let carrier = null;
  if (foot) {
    if (!state.participants.includes(actor.uuid)) throw new Error("Include this pedestrian in the encounter first.");
    if (["sprint", "crawl"].includes(ped.pace)) throw new Error("Sprinting or crawling characters cannot fire.");
    checkCarryLimit(actor, actor.items.contents);
  } else {
    const vehicles = game.actors.filter(other => other.type === "vehicle" && state.participants.includes(other.uuid) && other.system.crew.some(member => member.actorId === actor.id) && (!actor.system.seatedVehicle || actor.system.seatedVehicle === other.uuid));
    if (vehicles.length !== 1) throw new Error("Record this character's occupied vehicle before firing a tripod weapon from it.");
    carrier = vehicles[0];
    const role = carrier.system.crew.find(member => member.actorId === actor.id)?.role;
    if (role !== "tripodGunner") throw new Error("A normal passenger cannot operate a tripod weapon in a vehicle; assign a dedicated three-space tripod gunner.");
    if (carrier.system.destroyed) throw new Error("Resolve escape from the destroyed vehicle first.");
  }
  const weapon = actor.items.get(payload.itemId);
  const data = weapon?.system;
  if (!tripodItem(weapon)) throw new Error("Choose a tripod-mounted vehicular weapon.");
  if (tripodLauncherItem(weapon)) throw new Error(TRIPOD_LAUNCHER_FIRE);
  if ((data.quantity ?? 1) !== 1) throw new Error("Use individual tripod weapon records.");
  if (foot && data.wearMode !== "laidDown") throw new Error("Deploy the tripod weapon before firing.");
  if (!foot && (data.wearMode !== "carried" || data.storagePose?.scene)) {
    throw new Error("Pick up this ground-deployed tripod before operating it from a vehicle.");
  }
  const members = tripodMembers(data);
  const power = tripodPower(members);
  const key = `${state.id}:${state.turn}`;
  let battery = null;
  if (power && foot) {
    battery = payload.batteryId ? actor.items.get(payload.batteryId) : chargedTripodBatteries(actor.items.contents, power)[0];
    if (!battery || !chargedTripodBatteries([battery], power).length) {
      throw new Error("Powered tripod weapons require an operational battery with sufficient power.");
    }
  } else if (power && (!beamPowerWorking(carrier.items.contents) || electronicsPower(carrier.system,carrier.items.contents) < power)) {
    throw new Error("Insufficient vehicle power for this tripod laser.");
  }
  const counts = members.map(member => {
    if (!/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(member.damage)) throw new Error("Use a whole number or Nd6 damage formula.");
    const count = member.rocketPod ? rocketPodSize(member.durability.value, member.rockets) : 1;
    if (!count) throw new Error("This pod has no live rockets; replace it.");
    spendShot({
      ammunition: member.energyCost > 0 ? 1 : member.rocketPod ? count : member.ammunition.value,
      lastFired: member.lastFired, crewLastFired: actor.system.lastFired, turnKey: key, durability: member.durability.value
    });
    return count;
  });
  await assertMovementComplete(state);
  const source = await tokenFor(carrier ?? actor, carrier ? payload.carrierTokenUuid : payload.tokenUuid, user);
  const sourceShape = tokenPose(source);
  if (foot) {
    const pose = {scene: source.parent.id, level: wallsAt(source).level, x: sourceShape.pose.x, y: sourceShape.pose.y, scale: sourceShape.scale, ...climbPose(source)};
    checkReach(weapon, pose, "tripod weapon");
    if (battery?.system.wearMode === "laidDown") {
      // With none named, one left behind elsewhere does not stop the shot while another is in reach.
      const inReach = item => {try {checkReach(item, pose);return true;} catch {return false;}};
      if (!payload.batteryId) battery = chargedTripodBatteries(actor.items.contents, power).find(inReach) ?? battery;
      checkReach(battery, pose, "tripod battery");
    }
  }
  const target = payload.structure ? null : await fromUuid(payload.targetUuid);
  if (payload.structure) {
    if (members.some(m=>guidedMissile(m)||m.laserGuided||softOnly(m)||m.personalProfile==="spikeProjector"))throw new Error("Use direct-fire tripod weapons against structures.");
  } else if (!target || target.documentName !== "Token" || !["vehicle", "driver"].includes(target.actor?.type) || target.parent.id !== source.parent.id || target.id === source.id || target.actor.uuid === actor.uuid) {
    throw new Error("Target another vehicle or pedestrian in this scene.");
  }
  // Tripod Wire-Guided Missile (2038 Catalog p. 37): launches like vehicular WGM (Compendium p. 77).
  if (members.length === 1 && guidedMissile(data) === WIRE_GUIDED) {
    if (target.actor.type !== "vehicle" || (payload.targetType ?? "body") !== "body") throw new Error("A wire-guided missile targets a vehicle.");
    const local = carrier ? localState(carrier, state) : {}, speed = carrier ? Math.abs(carrier.system.speed) : pedestrianSpeed(actor.system);
    if ((local.specialAimBlocked && speed) || local.firePenalty === null) throw new Error("The vehicle's current movement prevents aimed fire.");
    const firingSide = carrier ? choice(payload.firingSide ?? "left", ["left", "right"], "firing side") : null, muzzle = firingPoint(sourceShape, firingSide ?? "");
    const targetShape = tokenPose(target), second = targetShape.pose, maxRange = data.maxRange ?? 1000, poses = new Map(), poseOf = tok => poses.get(tok) ?? poses.set(tok, tokenPose(tok)).get(tok);
    const {distance} = chooseLine(counterParts(targetShape), spot => {
      const impact = justInside(spot, second), dist = climbRange(source, target, lineLength(muzzle, spot));
      if (firingSide && !inArc(sourceShape.pose, spot, firingSide, counterDimensions(carrier.system.design.body))) throw outOfArc("Fire through the selected vehicle side arc.");
      if (dist > maxRange) throw new Error(`Target exceeds maximum range of ${maxRange} inches.`);
      const o = {x: muzzle.x * sourceShape.scale, y: muzzle.y * sourceShape.scale}, d = {x: impact.x * sourceShape.scale, y: impact.y * sourceShape.scale}, wRef = arenaWallFireRefusal(wallsAt(source), o, d, {part: "body", target: {}, firer: carrier ? {} : wallStance(actor.system)});
      if (wRef) throw new Error(wRef);
      if (wallBlocksSight(wallsAt(source), o, d)) throw new Error("A wall blocks the line of fire.");
      requireOpenLine({source, target, ray: {...sourceShape.pose, ...muzzle, rotation: lineHeading(muzzle, impact, lineHeading(sourceShape.pose, muzzle, sourceShape.pose.rotation))}, range: lineLength(muzzle, impact), state, poseOf});
      return {distance: dist};
    });
    const penalty = closePenalty(distance), bonus = tripodGunnery(actor.system), nextRounds = data.ammunition.value - 1;
    await savePerson(actor, {"system.lastFired": key, ...(foot ? {"system.pedestrian.pace": "stationary"} : {}), items: [itemPatch(weapon, {"system.lastFired": key, "system.lastTarget": "", "system.sustained": 0, "system.ammunition.value": nextRounds})]}, () => actor.system.lastFired === key && weapon.system.lastFired === key && weapon.system.ammunition.value === nextRounds, `the launch of ${weapon.name}`);
    state.missiles = [...(state.missiles ?? []), {id: foundry.utils.randomID(), personal: true, actor: actor.uuid, carrier: carrier?.uuid ?? null, weapon: weapon.id, name: weapon.name, kind: WIRE_GUIDED, toHit: data.toHit, damage: data.damage, target: target.uuid, source: source.uuid, pose: {x: muzzle.x, y: muzzle.y}, firer: {x: sourceShape.pose.x, y: sourceShape.pose.y, rotation: sourceShape.pose.rotation}, penalty, bonus, radius: burstSpecification(data).radius || 2, flown: 0, launched: {turn: state.turn, phase: state.phase}}];
    try { await saveEncounter(state); } catch (error) { throw Object.assign(reasonedError(error, r => `${actor.name}, ${weapon.name}: launched, but flight did not save (${r}); GM tracks by hand.`), {committed: true}); }
    return `${actor.name}, ${weapon.name} → ${target.name ?? target.actor.name}: the wire-guided missile is away. It flies ${MISSILE_SPEED} inches at phase end${penalty ? ` (${penalty} for a target this near)` : ""}.`;
  }
  // Preflight the whole set before the first die. A mixed set shares the
  // tripod's bearing, but only the lead type is aimed (Classic pp. 33, 46).
  const snapshot = () => JSON.stringify([weapon.system, actor.system.lastFired, battery?.system, carrier?.system.power, power && !foot ? electronicsDrain(carrier.system,carrier.items.contents,power) : null]);
  const before = snapshot();
  const prepare = spot => members.map((member, index) => prepareTripodShot({
    data: member, aimed: tripodAimed(data, member), shotCount: counts[index], actor, state, source, target, foot, carrier,
    spot, payload, tokenPose, localState, roadZones, occupants, roll, burstHits, layFlameSmoke
  }));
  // A beam and a projectile can see different parts through smoke. Require
  // a single line that works for all members before rolling any of them.
  const plans = !target || members.length === 1 ? prepare() : chooseLine(counterParts(tokenPose(target)), prepare);
  const results = [];
  for (const plan of plans) results.push(await plan.resolve());
  const latest = encounter();
  if (!latest.active || latest.id !== state.id || latest.turn !== state.turn || latest.phase !== state.phase ||
      before !== snapshot() || plans.some(plan => !plan.current(latest))) {
    throw new Error("The shot changed while the dice were rolled, so nothing was spent. Check the target and fire again.");
  }
  const primary = results[0];
  const weaponUpdate = {
    "system.lastFired": key, "system.lastTarget": primary.lastTarget, "system.sustained": primary.sustained
  };
  if (!data.energyCost) weaponUpdate["system.ammunition.value"] = primary.rounds;
  if (data.rocketPod) weaponUpdate["system.rockets"] = 0;
  if (members.length > 1) {
    weaponUpdate["system.tripodLinked"] = results.slice(1).map(({profile, rounds, lastTarget, sustained}) =>
      ({profile, rounds, lastFired: key, lastTarget, sustained}));
  }
  const charge = battery ? battery.system.power.value - power : null;
  await savePerson(actor, {
    "system.lastFired": key, ...(foot ? {"system.pedestrian.pace": "stationary"} : {}),
    items: [itemPatch(weapon, weaponUpdate), ...(battery ? [itemPatch(battery, {"system.power.value": charge})] : [])]
  }, () => actor.system.lastFired === key && tripodMembers(weapon.system).every((member, i) =>
    member.lastFired === key && member.ammunition.value === results[i].rounds && member.sustained === results[i].sustained &&
    member.lastTarget === results[i].lastTarget) && (!battery || battery.system.power.value === charge), `the shot from ${weapon.name}`);
  if (power && !foot) {
    const plan=electronicsDrain(carrier.system,carrier.items.contents,power);
    await savePerson(carrier,drainPatch(plan),()=>reserveSaved(carrier.system,carrier.items.contents,plan),"the tripod laser power");
  }
  const hits = results.flatMap(result => result.hits);
  const effects=results.flatMap(result=>result.structures);
  const notes=effects.length?await applyStructuralFire(source,effects,hits,structuralDeps(state,source.parent)):[];
  if (hits.length) {
    state.pending.push(...hits);
    await saveEncounter(state);
  }
  const reports = [];
  for (const [index, result] of results.entries()) {
    const label = results.length > 1 ? `${index + 1}. ${PRESETS[result.profile].name}${result.aimed ? "" : " (unaimed)"}: ` : "";
    reports.push(label + result.report + await result.smoke(latest));
  }
  return `${actor.name}, ${weapon.name} → ${primary.object?.name ?? target.name ?? target.actor.name}: ${[...reports,...notes].join(" ")}`;
}

function prepareTripodShot({data, aimed, shotCount, actor, state, source, target, foot, carrier, payload, spot: sharedSpot,
  tokenPose, localState, roadZones, occupants, roll, burstHits, layFlameSmoke}) {
  const ruleset = activeRuleset(state);
  const energy = data.energyCost > 0;
  if (!aimed) payload = {...payload, targetType: "body", side: undefined, modifier: 0, carryMiss: false};
  const projectedSpikes = data.personalProfile === "spikeProjector";
  const maxRange = data.maxRange ?? 1000;
  // Explosive rounds keep their half-die burst on a tripod (Compendium 1990 p. 80).
  const radius = explosiveRound(data) ? EXPLOSIVE_ROUND_RADIUS : data.burst ? burstSpecification(data).radius : 0;
  // The whole shot, read only, from the scene and the encounter as they are when it is called.
  const plan = state => {
    if (payload.carryMiss) requireBuildingScenario(state);
    const sourceShape = tokenPose(source);
    const first = sourceShape.pose;
    const local = carrier ? localState(carrier, state) : {};
    // Classic p. 25: from aboard, the line starts at the middle of the side fired through.
    const firingSide = carrier ? choice(payload.firingSide ?? "left", ["left", "right"], "firing side") : null;
    const muzzle = firingPoint(sourceShape, firingSide ?? "");
    // The shot at `target`, read only; `carried` is where a miss at another target enters this one's counter
    // (Classic p. 37), as for hand weapons.
    const aim = (target, carried = null) => {
      const object=!target?structureAim(source,muzzle,{x:payload.groundX,y:payload.groundY},payload.structure,sourceShape.scale):null;
      const person = !object && target.actor.type === "driver";
      const posture = person ? pedestrianPosture(target, {tokenPose}) : {blocked: false, modifier: 0};
      if (person && (target.actor.system.onFoot === false || !state.participants.includes(target.actor.uuid))) {
        throw new Error("Target an on-foot encounter participant.");
      }
      if (posture.blocked) throw new Error("The pedestrian is fully protected by cover.");
      if (projectedSpikes && !person && (payload.targetType ?? "body") !== "tire") {
        throw new Error("Projected spikes cannot target vehicle armor or turrets; target a tire or pedestrian.");
      }
      const part = carried || object ? "body" : choice(payload.targetType ?? (person ? "pedestrian" : projectedSpikes ? "tire" : "body"), person ? ["body", "pedestrian"] : projectedSpikes ? ["tire"] : ["body", "tire", "turret", "rider", "pintle", "sunroof", "convertible"], "target part");
      const second = object ? {...object.point,rotation:0} : tokenPose(target).pose;
      const clouds = sceneCloudVolumes(source.parent, sourceShape.scale, roadZones);
      const hotClouds = sceneHotSmokeVolumes(source.parent, sourceShape.scale, roadZones);
      const poses = new Map(), poseOf = token => {if (!poses.has(token)) poses.set(token, tokenPose(token)); return poses.get(token);};
      // Any part of the target's counter will do: its middle first.
      const points = object ? [second] : carried ? [carried.point] : sharedSpot ? [sharedSpot] : counterParts(tokenPose(target));
      const {opening, impact, range, distance, ray, crossedCloud, hotCrossed, vegetation} = chooseLine(points, spot => {
        // Arc and range go by the spot itself; the line ends a hair inside the counter.
        const impact = carried ? spot : justInside(spot, second), range = carried?.range ?? lineLength(muzzle, spot), distance = object ? range : climbRange(source, target, range);
        if (firingSide && !carried && !inArc(first, spot, firingSide, counterDimensions(carrier.system.design.body))) {
          throw outOfArc("Fire through the selected vehicle side arc.");
        }
        if (distance > maxRange) throw new Error(`Target exceeds this tripod weapon's maximum range of ${maxRange} inches.`);
        const origin = {x: muzzle.x * sourceShape.scale, y: muzzle.y * sourceShape.scale};
        const opening=person&&!data.laserGuided&&!softOnly(data)?openingCover(source,target,muzzle,impact,sourceShape.scale):null;
        const end=opening?.point??impact;
        const destination = {x: end.x * sourceShape.scale, y: end.y * sourceShape.scale};
        // Arena walls (#12), as for hand weapons.
        const wallRefusal = arenaWallFireRefusal(wallsAt(source), origin, destination, {part, target: person ? wallStance(target.actor.system) : {}, firer: carrier ? {} : wallStance(actor.system)});
        if (wallRefusal) throw new Error(wallRefusal);
        if (wallBlocksSight(wallsAt(source), origin, destination)) {
          throw new Error("A wall blocks the line of fire.");
        }
        const ray = carried?.ray ?? {...first, ...muzzle, rotation: lineHeading(muzzle, impact, lineHeading(first, muzzle, first.rotation))};
        requireOpenLine({source, target, ray, range: carried?.range ?? lineLength(muzzle, impact), state, poseOf, except: new Set(carried ? [carried.passed] : []), only: carried ? levelWith(source) : undefined});
        // Issue #225: traced in 3D, from a pedestrian's 5 ft (a tripod fired from a vehicle shoots from half its height, #37) to the target point.
        const crossedCloud = cloudLineDistance({...first, ...muzzle, z: lowestPoint(source) + firingHeight({pedestrian: !carrier, vehicle: carrier})}, {...second, ...impact, z: object ? lowestPoint(source) : lowestPoint(target) + targetHeight({pedestrian: person, part, vehicle: target.actor})}, clouds);
        const hotCrossed = cloudLineDistance({...first, ...muzzle, z: lowestPoint(source) + firingHeight({pedestrian: !carrier, vehicle: carrier})}, {...second, ...impact, z: object ? lowestPoint(source) : lowestPoint(target) + targetHeight({pedestrian: person, part, vehicle: target.actor})}, hotClouds);
        if (energy && beamThroughCloud({distance: crossedCloud, infrared: data.infrared, hotSmokeDistance: hotCrossed}).blocked) {
          throw new Error(hotSmokeBlocksIr(hotCrossed) && data.infrared ? "Hot smoke blocks this infrared laser." : "A smoke, paint or gas cloud blocks this laser.");
        }
        const irGoggles = !hotSmokeBlocksIr(hotCrossed) && wornVision(actor).some(item => visionFeatures(item.system.personalVision).infrared && !item.system.painted);
        const vegetation = vegetationShotEffect(source, muzzle, impact, {laser: energy, radarOrIr: irGoggles, tokenPose});
        if (vegetation.blocked) throw new Error(vegetation.blocked);
        return {opening, impact, range, distance, ray, crossedCloud, hotCrossed, vegetation};
      });
      // A long vehicle is aimed at by the half of its side (Compendium 1990 pp. 59, 64; issue #28).
      const targetShape = object || person ? null : tokenPose(target), targetDims = object || person ? undefined : counterDimensions(target.actor.system.design.body);
      const long = !object && !person && isLongBody(target.actor.system.design.body) ? longAim(second, first, counterLayout(target.actor.system.design.body, targetShape.length, targetShape.width, target.actor.system.design.bed), carried ? undefined : payload.side) : null;
      const side = object || person ? "front" : long ? long.side : carried ? facing(second, first, targetDims) : choice(payload.side ?? facing(second, first, targetDims), ["front", "rear", "left", "right"], "target facing");
      const sideBearing = {front: 0, right: 90, rear: 180, left: 270}[side];
      if (!object && !person && !roofPerson(part) && part !== "pintle" && part !== "turret" && (long ? !long.visible : Math.abs(((targetBearing(second, first) - sideBearing + 540) % 360) - 180) > 90)) {
        throw new Error("The requested armor facing is hidden.");
      }
      const roofTarget = roofPerson(part) ? targetRoofPerson(part, target.actor, occupants(target.actor, state), state, payload.crewPosition) : null;
      const rider = part === "rider" ? targetRider(target.actor, side, occupants(target.actor, state), inArc(second, first, side, targetDims)) : null;
      if (part === "tire") {
        const gearRefusal = heliRetractedWheelRefusal(target.actor);
        if (gearRefusal) throw new Error(gearRefusal);
      }
      const tire = part === "tire" ? finite(payload.tire ?? 0, "Tire", {min: 0, max: target.actor.system.tires.length - 1, integer: true}) : undefined;
      const waterTire = tire === undefined ? 0 : tireWaterTargeting(target, {tokenPose},tire).modifier;
      // Which of a bus's two turrets: the one named, or the first that can be seen.
      const turretAimed = part === "turret" ? sidecarAim(target.actor.system,second,first,payload.turretPlace)??aimedTurretPlace(target.actor.items.contents, payload.turretPlace === undefined ? undefined : choice(payload.turretPlace, TURRET_MOUNTS, "turret")) : null;
      if (part === "turret" && !turretAimed) throw new Error(payload.turretPlace === BACK_TURRET ? "The target has no exposed turret toward the back of its top." : "The target has no exposed installed turret.");
      const speed = carrier ? Math.abs(carrier.system.speed) : pedestrianSpeed(actor.system);
      const targetSpeed = object ? 0 : person ? pedestrianSpeed(target.actor.system) : Math.abs(target.actor.system.speed);
      const firerArc = facing(second, first, targetDims);
      const relative = object ? 0 : counterTargetSpeed(sourceShape, tokenPose(target), speed, targetSpeed, {ruleset});
      if ((local.specialAimBlocked && speed) || local.firePenalty === null) throw new Error("The vehicle's current movement prevents aimed fire.");
      const sustained = aimed && !carried && data.lastFired === `${state.id}:${state.turn - 1}` && data.lastTarget === (object??target).uuid ? data.sustained ?? 0 : 0;
      const vision = personalVision(actor, {night: state.nightCombat, irBlocked: hotSmokeBlocksIr(hotCrossed)});
      // Classic p. 59: a tracked target takes no darkness penalty; a tripod gunner
      // inside a blinded vehicle fires at -10. Blinding reaches vehicle occupants only.
      const lit = searchlightConditions(state, {night: vision.night, targetActorUuid: target?.actor.uuid??"", firerVehicleUuid: carrier?.uuid ?? "", targetToken: target, firer: actor});
      const compendiumOn = worldPublications().has(COMPENDIUM_PUBLICATION);
      const modifiers = attackModifiers({
        range: distance,
        firerSpeed: speed,
        targetSpeed,
        effectiveSpeed: relative,
        skill: aimed ? (compendiumOn && isAvCrossbow(data) ? archerySkillModifier(actor.system).total : tripodGunnery(actor.system)) : 0,
        maneuver: local.maneuver ?? 0,
        hazard: hazardInPhase(local),
        sustained,
        sustainedMax: sustainedLimit(data),
        target: person ? "pedestrian" : part,
        size: object || person || roofTarget ? 0 : targetSizeModifier({body: target.actor.system.design.body, firerArc, side, targetType: part, ruleset}),
        visibility: sightPenalty(actor.system, lit.blinded, {ruleset}) + lit.night + vision.paint + cloudLinePenalty({...first, ...muzzle, z: lowestPoint(source) + firingHeight({pedestrian: !carrier, vehicle: carrier})}, {...second, ...impact, z: object ? lowestPoint(source) : lowestPoint(target) + targetHeight({pedestrian: person, part, vehicle: target.actor})}, clouds, {ruleset}),
        other: finite(payload.modifier ?? 0, "Additional modifier", {min: -30, max: 30}) + posture.modifier + (local.firePenalty ?? 0) + (!object && !person && !roofPerson(part) && part !== "pintle" && part !== "turret" ? (long ? long.modifier : inArc(second, first, side, targetDims) ? 0 : -2) : 0) + (projectedSpikes ? -4 : 0),
        ruleset
      });
      // Compendium p. 40: subtract half of target's Acrobatics skill (round down) when fired on.
      const acroMod = compendiumOn && !object && person && target?.actor && conscious(target.actor.system) ? acrobaticsDefenseModifier(characterSkill(target.actor.system, "acrobatics")) : 0;
      if (acroMod) modifiers.acrobatics = acroMod;
      structureModifiers(modifiers,object?.aim);
      if(turretAimed===SIDECAR_TURRET)modifiers.location=-3;
      if (isAvCrossbow(data)) modifiers.range = avCrossbowRangeModifier(distance);
      if (vegetation?.rangeModifier !== null && vegetation?.rangeModifier !== undefined) modifiers.range = vegetation.rangeModifier;
      if (vegetation?.brushModifier) modifiers.brush = vegetation.brushModifier;
      if (waterTire) modifiers.water = waterTire;
      // Classic p. 37: only universal turrets and hand weapons escape the limit on
      // steep shots, so a tripod's vehicular weapon keeps it.
      const height = object ? 0 : shotHeightModifier(source, target, {range});
      if (height) modifiers.height = height;
      const surface = carrier ? firingSurface(carrier, source, {state, tokenPose, roadZones}) : 0;
      if (surface) modifiers.surface = surface;
      // Classic p. 37: a pedestrian firing from rubble is braced.
      const braced = foot ? rubbleBraced(actor.system, {inRubble: pedestrianInRubble(source, {tokenPose})}) : 0;
      if (braced) modifiers.braced = braced;
      // Compendium p. 46: laser targeting scope gives +1 to hit on a tripod weapon (not stacked when self-guiding).
      const scopeMod = aimed && !data.laserGuided ? laserScopeModifier(data) : 0;
      if (scopeMod) modifiers.laserScope = scopeMod;
      if (carried) modifiers.missedShot = MISSED_SHOT_MODIFIER;
      // Where a hit bursts: the counter's edge on the line, or the pedestrian.
      let burstPoint = impact;
      if (radius && !object && !person && !carried) {
        const distance = reachesCounter(ray, tokenPose(target));
        if (Number.isFinite(distance)) burstPoint = movementPreview(ray, {distance});
      }
      const sidecarSplit = !object && !person && isCycleBody(target.actor.system.design.body) && Boolean(target.actor.system.design.sidecar && target.actor.system.sidecar?.attached) && tire === undefined && !rider && part !== "turret" && onSidecarSideStrictly(target.actor.system.sidecar.side, targetBearing(second, first));
      return {object, opening, target, person, part, mountHit:object?null:turretAimed?decoyContact(target.actor.items.contents,turretAimed):pintleContact(target.actor,part,roofTarget&&occupants(target.actor,state).find(p=>p.uuid===roofTarget),state), roofTarget, ...(rider ? {rider: rider.id} : {}), side, tire, second, muzzle, impact, range, distance, ray, crossedCloud, hotCrossed, fromFront: person && hitFromFront(second, first), sustained, modifiers, burstPoint, sidecarSplit, turretAimed, travelHeading: object?null:travelHeadingOf(target, target.actor.system.speed)};
    };
    const shot = aim(target);
    // Projected spikes don't carry on, as for a vehicle's.
    let carry = target && payload.carryMiss && !projectedSpikes ? planNextTarget({source, target, ray: shot.ray, range: shot.range, maxRange, state, own: [actor.uuid, ...(carrier ? [carrier.uuid] : [])], poseOf: tokenPose}, ({token, ...carried}) => aim(token, {...carried, passed: target.id})) : null;
    if(carry&&!data.laserGuided&&!softOnly(data)&&!trainingRound(data)){
      shot.missPlan=structureBeyond(source,shot,carry,maxRange,sourceShape.scale, energy&&{data,
        z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier}),
        clouds:sceneCloudVolumes(source.parent,sourceShape.scale,roadZones),hotClouds:sceneHotSmokeVolumes(source.parent,sourceShape.scale,roadZones)});
      if(shot.missPlan)carry=null;
    }
    return {shot, carry};
  };
  const flame = makesFlameSmoke(PRESETS[data.personalProfile]?.system);
  const planned = plan(state);
  const planKey = ({shot, carry}) => JSON.stringify([shot, carry].map(entry => entry && {...entry, target: entry.target?.uuid}));
  // Every die for `count` attacks on one target, rolled before anything is written.
  const training = trainingRound(data);
  const strike = async ({object, opening, missPlan, target, person, part, mountHit, roofTarget, rider, side, tire, second, muzzle, impact, distance, crossedCloud, hotCrossed, fromFront, modifiers, burstPoint, sidecarSplit, turretAimed, travelHeading}, count) => {
    const structures=[],attacks = [];
    let guideNote = "";
    if (data.laserGuided) {
      const spotterBeam = hasPersonalGuidanceBeam(state, target.uuid, personalTurnKey(state));
      let beam = spotterBeam;
      if (!beam && hasLaserScope(data) && data.guidanceLink && !(crossedCloud > 1e-9)) {
        const beamCheck = attackResult({dice: (await roll("2d6")).total, toHit: LASER_SCOPE_GUIDE_TO_HIT, modifiers, range: distance, maxRange});
        beam = beamCheck.hit;
        guideNote = `laser scope guidance 2d6 ${beamCheck.dice}, total ${beamCheck.total} vs ${beamCheck.required}: ${beam ? "painted" : "missed"}; `;
      }
      for (let i = 0; i < count; i++) {
        const limpet = await guidedShotLimpet(state, {scene: source.parent, level: levelOf(source), tokenPose, beam, from: muzzle, to: impact, firingVehicleUuid: carrier?.uuid ?? null, targetVehicleUuid: !person && target.actor?.type === "vehicle" ? target.actor.uuid : null, roll});
        if (limpet.diverted) guideNote += `${limpet.note}; `;
        attacks.push({...guidedAttack({beam, dice: beam ? (await roll("2d6")).total : null, range: distance, maxRange, bonus: limpet.bonus}), ...(limpet.diverted ? {limpetDiverted: limpet.diverted} : {})});
      }
    } else {
      for (let i = 0; i < count; i++) {
        attacks.push(attackResult({dice: (await roll("2d6")).total, toHit: data.toHit, modifiers, range: distance, maxRange}));
      }
    }
    let totalDamage = 0;
    const hits = [];
    const burstReports = [];
    const damageRolls = [];
    for (const attack of attacks) {
      // A training round's hit rolls and queues nothing.
      if (!attack.hit || training) continue;
      // A twin laser on its last point of durability fires one tube (Compendium 1990 p. 78).
      const formula = damageFormula(data);
      const damage = await roll(formula);
      if (attack.limpetDiverted) {
        const divTok = attack.limpetDiverted.token, divVeh = divTok.actor, divPose = tokenPose(divTok).pose, divSide = facing(divPose, muzzle), amount = damage.total;
        totalDamage += amount; damageRolls.push(`${formula} [${damage.dice.join(", ")}] = ${amount} (on ${divVeh.name}, ${divSide})`);
        if (amount > 0) hits.push({actorUuid: divVeh.uuid, weapon: true, side: divSide, amount, dice: damage.dice, burst: Boolean(data.burst), ...(data.plantShort === true ? {plantShort: true} : {}), flamethrower: flame, fireModifier: data.fireModifier ?? 0, burnDuration: data.burnDuration ?? 0, fireproofLess: data.fireproofLess ?? 0, metalLossFrom: metalLossThreshold(data), vehicleEffect: "full", travelHeading: travelHeadingOf(divTok, divVeh.system.speed)});
        if (radius && burstHits) { const burst = await burstHits(source.parent, divPose, radius, state, {ground: counterElevation(divTok)}); hits.push(...burst.hits); burstReports.push(...burst.reports); }
        continue;
      }
      const rolledAmount = energy ? beamThroughCloud({distance: crossedCloud, infrared: data.infrared, hotSmokeDistance: hotCrossed, damage: damage.total, dice: damage.dice.length, bonusLoss: cloudBonusLoss(data)}).damage : damage.total;
      const split=opening?openingHit(rolledAmount,opening.dp,attack.total-attack.required):null;
      if(split)structures.push({wall:opening,amount:split.wall,note:"Opening hit, "+split.person+" through"});
      const amount = split?.person===0 ? 0 : person || roofTarget ? onFootDamage(Math.max(1, split?.person??rolledAmount), data) : rolledAmount;
      // A weapon that harms only people and tires does nothing to armor or any other part (Compendium 1990 p. 76).
      const hitSidecar = turretAimed===SIDECAR_TURRET||amount > 0 && sidecarSplit && wholeCycleSidecarSplit((await roll("1d6")).total) === "sidecar";
      const reach = softOnly(data) ? softReach({pedestrian: Boolean(person || roofTarget), tire: tire !== undefined, cycle: !person && isCycleBody(target.actor.system.design?.body ?? ""), sidecar: hitSidecar, part: part === "turret" || part === "pintle"}) : "all";
      if (reach === "none") {damageRolls.push(`${formula} [${damage.dice.join(", ")}] = ${damage.total}: ${SOFT_NOTHING}`); continue;}
      damageRolls.push(`${formula} [${damage.dice.join(", ")}] = ${damage.total}`);
      if (object) {
        const critical = isDeluxeRuleset(ruleset) && isCritical(attack, data);
        structures.push({wall: object, amount: rolledAmount, critical});
        if (critical) damageRolls.push(criticalText("double"));
        totalDamage += structuralCriticalDamage(rolledAmount, {kind: object.aim, critical, ruleset});
      }
      else if (amount > 0) {
        const plainHit = {
          actorUuid: roofTarget ?? target.actor.uuid, ...mountHit,
          weapon: true,
          ...(softOnly(data) ? {softOnly: true} : {}),
          side: part === "turret" ? turretFace(target.actor.system.design.body, turretAimed) : side,
          ...(fromFront ? {fromFront: true} : {}),
          sidecar: hitSidecar,
          ...(rider ? {rider: true} : {}),
          tire,
          wheelDamage: tire !== undefined,
          turret: part === "turret",
          ...(turretAimed === BACK_TURRET ? {turretPlace: BACK_TURRET} : {}),
          amount,
          dice: damage.dice,
          laser: energy,
          burst: Boolean(data.burst),
          // A plant-shorting rocket keeps its effect on a tripod (Compendium 1990 p. 77).
          ...(data.plantShort === true ? {plantShort: true} : {}),
          flamethrower: flame,
          fireModifier: data.fireModifier ?? 0,
          burnDuration: data.burnDuration ?? 0,
          fireproofLess: data.fireproofLess ?? 0,
          metalLossFrom: metalLossThreshold(data),
          vehicleEffect: "full",
          travelHeading
        };
        const critical = (person || roofTarget || rider || tire !== undefined || !softOnly(data)) && isCritical(attack, data);
        const hit = critical ? await withCritical(plainHit, state, rider ? game.actors.get(rider) ?? null : null) : plainHit;
        if (hit.critical) damageRolls.push(criticalText(hit.critical));
        totalDamage += hit.amount;
        hits.push(hit);
      }
      if (radius && burstHits) {
        const burst = await burstHits(source.parent, burstPoint, radius, state, {ground: counterElevation(target??source), ...(person ? {primary: target.actor.uuid, pose: second, feet: climbedFeet(target)} : {}), half: explosiveRound(data)});
        hits.push(...burst.hits);
        burstReports.push(...burst.reports);
      }
    }
    if (data.rocketPod) {
      const direct = hits.filter(hit => !hit.personalBurst);
      direct.forEach((hit, index) => {hit.controlAmount = index === direct.length - 1 ? totalDamage : 0;});
    }
    const summary = attacks.map(a => a.guided ? (a.beam ? `guided 2d6 ${a.dice}${a.modifiers?.limpetBeacon ? ` +${a.modifiers.limpetBeacon} beacon` : ""} vs ${a.required}: ${a.hit ? "hit" : "miss"}` : "no guidance beam: miss") : `2d6 ${a.dice}, total ${a.total} vs ${a.required}: ${a.hit ? "hit" : "miss"}`).join("; ");
    if(missPlan)for(const attack of attacks)if(!attack.hit)structures.push(await resolveMiss(missPlan,roll,damageFormula(data),{
      scene:source.parent,radius,state,burstHits,half:explosiveRound(data),hits,reports:burstReports}));
    return {structures,hits, missed: attacks.filter(attack => !attack.hit).length, report: `${guideNote}${summary}; modifiers ${JSON.stringify(modifiers)}; ${training && attacks.some(a => a.hit) ? "training round: the hit is marked and does nothing" : `${damageRolls.length ? `${damageRolls.join("; ")}; ` : ""}${totalDamage} damage${object?" to the structure":" queued for phase end"}${burstReports.length ? `; ${burstReports.join("; ")}` : ""}`}.`};
  };
  const resolve = async () => {
    const {shot, carry} = planned;
    const rolled = await strike(shot, shotCount);
    const carriedOn = rolled.missed && carry && !carry.none ? await strike(carry, rolled.missed) : null;
    const carriedReport = !rolled.missed || !carry ? "" : carry.none ? ` The miss goes no further: ${carry.none}.` : ` The miss carries on to ${carry.target.name ?? carry.target.actor.name}: ${carriedOn.report}`;
    return {
      profile: data.personalProfile, aimed, rounds: energy ? data.ammunition.value : data.rocketPod ? 0 : data.ammunition.value - 1,
      object:shot.object,structures:[...rolled.structures,...(carriedOn?.structures??[])],
      lastTarget: aimed ? (shot.object??target).uuid : "", sustained: aimed ? nextSustained(shot.sustained, data) : 0,
      hits: [...rolled.hits, ...(carriedOn?.hits ?? [])], report: rolled.report + carriedReport,
      smoke: latest => flame ? layFlameSmoke(source, shot.impact, latest, shot.muzzle, shot.ray.rotation) : ""
    };
  };
  return {resolve, current: latest => planKey(plan(latest)) === planKey(planned)};
}
