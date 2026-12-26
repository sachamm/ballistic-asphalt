// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "../rules/laser-reserve.mjs";
import {guidanceModifier} from "../rules/radio-control.mjs";
import {seaStateFireModifier} from "./boats.mjs";
import {firingManeuver} from "../rules/combat-accessories.mjs";
import {requirePintleGunner} from "../rules/pintle.mjs";
import {barredPassenger,barredSidecarRider} from "../rules/substitute-driver.mjs";
import {paintPenalty} from "../rules/field-guns.mjs";
import {turretGunnerBonus,turretGunnerRefusal,isTurretMount,turretBlockedEnd,turretBlockedMessage} from "../rules/turrets.mjs";
import {vehicleSensors,sensedNight,radarSight} from "../rules/vehicle-sensors.mjs";
import {jammerOn} from "./radar-jammer.mjs";
import {controlsAvailable,sightPenalty} from "../rules/personal-effects.mjs";
import {attackModifiers,attackResult,spendShot,effectiveTargetSpeed,beamThroughCloud,cloudSteps,headingsApproaching,trainingRound} from "../rules/combat.mjs";
import {explosiveRound} from "../rules/explosive-rounds.mjs";
// A sweep with explosive rounds has one burst over the whole swept area (Compendium 1990 p. 80). That burst is not built.
const sweepBurstNote=data=>explosiveRound(data)?" Explosive rounds: the single burst over the swept area is not worked out here; the GM applies it.":"";
import {ammunitionSupply,firingRound} from "../rules/ammunition.mjs";
import {damageFormula,cloudBonusLoss,shotPower} from "../rules/twin-laser.mjs";
import {weaponPower,weaponDrain} from "../rules/shot-draw.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {pedestrianSpeed} from "../rules/pedestrians.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {counterElevation,sceneCloudVolumes,sceneHotSmokeVolumes} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbRange,lowestPoint} from "./climb-height.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {SHOOT_OVER_MODIFIER} from "../rules/vehicle-heights.mjs";
import {targetBearing} from "../rules/geometry.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {finite} from "../rules/validation.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {areaEffectWeapon,areaSweepDamage,validateSweepCluster,validateCasualtySelection} from "../rules/area-sweeps.mjs";
import {searchlightConditions} from "./searchlights.mjs";
import {firingSurface,requireOpenLine} from "./shot-conditions.mjs";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,lineHeading,outOfArc} from "../rules/line-of-fire.mjs";
import {mountLayout} from "../rules/armor-locations.mjs";
import {operationalItems} from "./equipment.mjs";
import {wallBlocksSight,wallsAt,arenaWallFireRefusal} from "./scene-walls.mjs";
import {wallStance} from "../rules/arena-walls.mjs";
import {recordCrewAction,saveVehicle} from "./linked-deployments.mjs";
import {amendError,failureText} from "./gm-notice.mjs";
import {makesFlameSmoke} from "../rules/flame-smoke.mjs";
import {isHeavyRotary,heavyRotaryFireHazard} from "../rules/heavy-rotary.mjs";

// The sweep's expenditure as ordinary fire saves it (#35): the weapon's ammunition and stamp and the vehicle's power in one vehicle update,
// read back. A refused update fires nothing; one saved in part is reported for the GM and marked `committed`.
async function spendSweep(actor, weapon, patch, cost) {
  const item = {_id: weapon.id};
  for (const [path, value] of Object.entries(patch)) {
    const keys = path.split(".");
    let target = item;
    for (const key of keys.slice(0, -1)) target = target[key] ??= {};
    target[keys.at(-1)] = value;
  }
  const drain = weaponDrain(actor.system, actor.items.contents, cost);
  await saveVehicle(actor, {...drain.fields, items: [item, ...drain.updates]}, [{
    id: weapon.id,
    rows: [...drain.rows, ...Object.entries(patch).map(([path, value]) => [weapon.id, path, value])],
    key: ([id, path]) => id === null || path === "system.power.value" || /^system\.(ammunition|magazines)(\.|$)/.test(path),
    done: "fired",
    undone: "did not fire; do not deduct its ammunition"
  }]);
}
// The shot is spent; a queue save that fails is reported with what to apply by hand, never as a sweep that did nothing.
async function queueSweep(actor, state, saveEncounter, byHand) {
  try {
    await saveEncounter(state);
  } catch (error) {
    const text = reason => `${actor.name}: the area sweep was fired, but its result was not saved (${reason}). Do not fire it again; the GM applies it by hand: ${byHand}.`;
    throw Object.assign(new Error(text(failureText(error)), {cause: error}), {publicMessage: text("the GM has the reason"), committed: true});
  }
}

const facing = (source, target) => {
  const angle = targetBearing(source, target);
  return angle < 45 || angle > 315 ? "front" : angle < 135 ? "right" : angle < 225 ? "rear" : "left";
};

function ownerKey(actor) {
  const users = Array.isArray(game.users?.contents) ? game.users.contents : typeof game.users?.[Symbol.iterator] === "function" ? [...game.users] : [];
  if (users.length) {
    const nonGmOwners = users.filter(u => !u.isGM && actor.testUserPermission(u, "OWNER")).map(u => u.id).sort();
    return nonGmOwners.length ? nonGmOwners.join(",") : "gm";
  }
  const owners = Object.entries(actor.ownership ?? {}).filter(([id, level]) => id !== "default" && level >= 3).map(([id]) => id).sort();
  return owners.length ? owners.join(",") : "gm";
}

export async function areaSweep(actor, payload, state, user, {
  tokenFor, tokenPose, assertMovementComplete, roadZones, localState,
  crewActor, vehicleArc, requireWeaponMount, requireWeaponPower,
  aimingBonus, ammoUpdate, validateRollFormula, roll, saveEncounter, layFlameSmoke, recoilHazard
}) {
  if (actor?.type !== "vehicle" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this vehicle to perform an area-effect sweep.");
  }
  if (!state.active || !state.participants.includes(actor.uuid) || payload.phase !== `${state.id}:${state.turn}:${state.phase}`) {
    throw new Error("Use the current encounter phase for an active vehicle.");
  }
  if (actor.system.destroyed) throw new Error("The vehicle is destroyed.");
  const weapon = actor.items.get(payload.itemId);
  // A sweep fires the magazine's top round (mixed loads, Compendium 1990 p. 84).
  const data = weapon?.type === "weapon" ? firingRound(weapon.system, "", () => weapon.system).data : weapon?.system;
  if (weapon?.type !== "weapon" || data.location === "cargo") throw new Error("Choose an installed vehicle weapon.");
  if (data.onSidecar && !actor.system.sidecar?.attached) throw new Error("A detached sidecar's weapons cannot fire.");
  if (!areaEffectWeapon(data)) throw new Error("Only area-effect weapons can sweep multiple pedestrians.");
  if ((data.quantity ?? 1) !== 1) throw new Error("Split grouped weapons into individual records before firing.");
  if (data.automatic) throw new Error("Automatic weapons cannot perform manual area-effect sweeps.");
  validateRollFormula(data.damage);
  finite(data.toHit, "To hit", {min: 2, integer: true});
  finite(data.maxRange ?? 1000, "Maximum range", {min: 0});
  const energy = data.kind === "laser";
  requireWeaponPower(actor, data);
  requireWeaponMount(actor.items.contents,data,actor.system,state);
  const gunner = crewActor(actor, payload.person, "driver");
  requirePintleGunner(actor,weapon,gunner,state);
  if (!gunner) throw new Error("Choose an eligible crew member.");
  if (barredPassenger(actor.system,gunner.id)) {
    throw new Error("Passengers cannot fire vehicle weapons.");
  }
  if (barredSidecarRider(actor.system,gunner.id) && !data.onSidecar) {
    throw new Error("A sidecar passenger can only fire sidecar-mounted weapons.");
  }
  // The gunner in a gunner's turret fires its weapons only, at +1 (Compendium 1990 p. 82).
  const turretRefusal = turretGunnerRefusal(actor.items.contents, actor.system.crew, gunner.id, weapon);
  if (turretRefusal) throw new Error(turretRefusal);
  const turretSeat = turretGunnerBonus(actor.items.contents, actor.system.crew, gunner.id, weapon);
  if (!controlsAvailable(gunner.system)) throw new Error("This crew member cannot operate weapon controls.");
  const local = localState(actor, state);
  if (local.specialAimBlocked && actor.system.speed !== 0) throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
  if (local.firePenalty === null) throw new Error("The crash prevents aimed fire this turn.");
  spendShot({
    ammunition: energy ? Math.floor(electronicsPower(actor.system, actor.items.contents) / Math.max(1, shotPower(data))) : ammunitionSupply(data).ammunition.value,
    lastFired: data.lastFired,
    crewLastFired: gunner.system.lastFired,
    turnKey: `${state.id}:${state.turn}`,
    durability: data.durability.value
  });
  await assertMovementComplete(state);

  const source = await tokenFor(actor, payload.tokenUuid, user);
  const sourceShape = tokenPose(source);
  const first = sourceShape.pose;
  // Classic p. 25: non-turret shots originate at the midpoint of their mounting facing; turret shots originate at counter center.
  const muzzle = firingPoint(sourceShape, data.pintle?"sunroof":data.mount, mountLayout(actor.system.design.body));
  const targetUuids = payload.targetUuids;
  if (!Array.isArray(targetUuids) || targetUuids.length < 2) {
    throw new Error("An area-effect sweep requires at least two pedestrian targets.");
  }
  // Issue #225: each line of fire is traced in 3D, from the weapon's mount height to the pedestrian's.
  const clouds = sceneCloudVolumes(source.parent, sourceShape.scale, roadZones);
  const hotClouds = sceneHotSmokeVolumes(source.parent, sourceShape.scale, roadZones);
  const firerHeight = counterElevation(source) + firingHeight({mount:data.pintle?"sunroof":data.mount, vehicle: source.actor});
  const targetRecords = [];
  const sweepIds = new Set();
  for (const uuid of targetUuids) sweepIds.add((await fromUuid(uuid))?.id);
  const seenActors = new Set();
  for (const uuid of targetUuids) {
    const target = await fromUuid(uuid);
    if (!target || target.documentName !== "Token" || target.actor?.type !== "driver" || target.parent.id !== source.parent.id || target.actor.system.onFoot === false || !state.participants.includes(target.actor.uuid)) {
      throw new Error("Target participating on-foot pedestrians in the same scene.");
    }
    if (seenActors.has(target.actor.uuid)) {
      throw new Error("List each pedestrian actor once in an area-effect sweep.");
    }
    seenActors.add(target.actor.uuid);
    const posture = pedestrianPosture(target, {tokenPose});
    if (posture.blocked) throw new Error(`${target.name ?? target.actor.name} is fully protected by cover.`);
    const second = tokenPose(target).pose;
    const height3d = lowestPoint(target) + targetHeight({pedestrian: true});
    // Any part of the target's counter will do: its middle first.
    const {range, distance, over, obscured, hotObscured} = chooseLine(counterParts(tokenPose(target)), spot => {
      // Arc and range go by the spot itself; the line ends a hair inside the counter.
      const impact = justInside(spot, second), range = lineLength(muzzle, spot), distance = climbRange(source, target, range);
      if(data.sponson&&Math.abs(height3d-firerHeight)>15*range+1e-8)throw outOfArc("A side or rear turret is limited to 45 degrees vertically.");
      if (!vehicleArc(first, spot, data.mount, actor.system.design.body, {sponson:data.sponson,pintle:data.pintle,onSidecar: Boolean(data.onSidecar), sidecarSide: actor.system.sidecar?.side ?? actor.system.design.sidecarSide ?? "right", blockedEnd: turretBlockedEnd(actor.items.contents, actor.system.design, data.mount)})) throw outOfArc(!data.onSidecar && isTurretMount(data.mount) ? `${target.name ?? target.actor.name}: ${turretBlockedMessage(actor.system.design)}` : `${target.name ?? target.actor.name} is outside the weapon's firing arc.`);
      if (distance > (data.maxRange ?? 1000)) throw new Error(`${target.name ?? target.actor.name} is beyond maximum range.`);
      const origin = {x: muzzle.x * sourceShape.scale, y: muzzle.y * sourceShape.scale};
      const destination = {x: impact.x * sourceShape.scale, y: impact.y * sourceShape.scale};
      // Arena walls (#12): a heavy wall blocks the line, and someone lying down behind a low wall can't be hit.
      const wallRefusal = arenaWallFireRefusal(wallsAt(source), origin, destination, {target: wallStance(target.actor.system)});
      if (wallRefusal) throw new Error(`${target.name ?? target.actor.name}: ${wallRefusal}`);
      if (wallBlocksSight(wallsAt(source), origin, destination)) {
        throw new Error(`A wall blocks the line of fire to ${target.name ?? target.actor.name}.`);
      }
      const ray = {...first, ...muzzle, rotation: lineHeading(muzzle, impact)};
      // The sweep's own targets stand together and don't shield one another.
      // A turret weapon may fire over a vehicle shorter than itself and its target, at -2 (Catalog From Hell p. 154).
      const {over} = requireOpenLine({source, target, ray, range: lineLength(muzzle, impact), state, poseOf: tokenPose, except: sweepIds, turret: isTurretMount(data.mount)});
      const obscured = cloudLineDistance({...first, ...muzzle, z: firerHeight}, {...second, ...impact, z: height3d}, clouds);
      const hotObscured = cloudLineDistance({...first, ...muzzle, z: firerHeight}, {...second, ...impact, z: height3d}, hotClouds);
      if (energy && beamThroughCloud({distance: obscured, infrared: data.infrared, hotSmokeDistance: hotObscured}).blocked) {
        throw new Error(hotSmokeBlocksIr(hotObscured) && data.infrared ? "Hot smoke blocks this infrared laser." : "A smoke, paint or gas cloud blocks this laser.");
      }
      return {range, distance, over, obscured, hotObscured, worse: over ? 1 : 0};
    });
    // Classic pp. 37, 58: as for a single target.
    const height = shotHeightModifier(source, target, {range, mount: data.mount, items: actor.items.contents});
    targetRecords.push({
      id: target.uuid,
      actorUuid: target.actor.uuid,
      name: target.name ?? target.actor.name,
      x: second.x,
      y: second.y,
      ownerId: ownerKey(target.actor),
      posture,
      second,
      range: distance,
      obscured,
      hotObscured,
      height,
      over,
      speed: pedestrianSpeed(target.actor.system)
    });
  }
  const cluster = validateSweepCluster(targetRecords);
  // The vehicle's infrared sight takes away the night entry unless hot smoke blocks IR; its radar takes one off bad sight (Compendium 1990 pp. 89-90; Catalog from Hell p. 38).
  const sensors = vehicleSensors(actor.items.contents, {jamming: jammerOn(actor, state)});
  const computer = aimingBonus({items: operationalItems(actor), crew: actor.system.crew, personId: gunner.id, weapon, legacy: gunner.system.computer ?? 0});
  const extraMod = finite(payload.modifier ?? 0, "Other modifier", {min: -30, max: 30});
  const spikePenalty = data.kind === "projectedSpikes" ? -4 : 0;

  const surface = firingSurface(actor, source, {state, tokenPose, roadZones});

  const attacks = [];
  for (const entry of targetRecords) {
    const irBlocked = hotSmokeBlocksIr(entry.hotObscured);
    const vision = personalVision(gunner, {night: state.nightCombat, irBlocked});
    vision.night = sensedNight(vision.night, sensors, {irBlocked});
    const firerArc = facing(entry.second, first);
    const targetArc = facing(first, entry.second);
    const relative = effectiveTargetSpeed({
      firerSpeed: Math.abs(actor.system.speed),
      targetSpeed: entry.speed,
      firerInTargetArc: ["left", "right"].includes(firerArc) ? "side" : firerArc,
      targetInFirerArc: ["left", "right"].includes(targetArc) ? "side" : targetArc,
      approaching: headingsApproaching(first.rotation,entry.second.rotation)
    });
    // Classic p. 59: a tracked target takes no darkness penalty, and a gunner
    // whose vehicle's occupants are blinded fires at -10 (sweeps are never automatic).
    const lit = searchlightConditions(state, {night: vision.night, targetActorUuid: entry.actorUuid, firerVehicleUuid: actor.uuid, targetToken: foundry.utils.fromUuidSync(entry.id), firer: gunner});
    lit.night = radarSight(lit.night, sensors);
    const modifiers = attackModifiers({
      range: entry.range,
      firerSpeed: Math.abs(actor.system.speed),
      targetSpeed: entry.speed,
      effectiveSpeed: relative,
      skill: vehicleGunnery(gunner.system),
      computer,
      maneuver:firingManeuver(data,local.maneuver),
      hazard: hazardInPhase(local),
      sustained: 0,
      target: "pedestrian",
      visibility: sightPenalty(gunner.system, lit.blinded) + lit.night + vision.paint - cloudSteps(entry.obscured),
      other: extraMod+seaStateFireModifier(actor,state)+guidanceModifier(actor.system) + entry.posture.modifier + (local.firePenalty ?? 0) + airborneFireModifier(local) + paintPenalty(local, state.turn) + spikePenalty
    });
    if (entry.height) modifiers.height = entry.height;
    if (entry.over) modifiers.shootOver = SHOOT_OVER_MODIFIER;
    if (surface) modifiers.surface = surface;
    if (turretSeat) modifiers.gunnerTurret = turretSeat;
    attacks.push(attackResult({dice: (await roll("2d6")).total, toHit: data.toHit, modifiers, range: entry.range, maxRange: data.maxRange}));
  }

  // Every die is rolled before anything is written (#35).
  const hits = attacks.filter(a => a.hit).length;
  // Training rounds roll no damage: their hits do nothing.
  const training = trainingRound(data);
  const formula = damageFormula(data);
  const damage = hits && !training ? await roll(formula) : null;
  // As for ordinary fire: the crew stamp first, then one vehicle update. No await between this check and the stamp.
  const key = `${state.id}:${state.turn}`;
  if (gunner.system.lastFired === key || actor.items.get(weapon.id)?.system.lastFired === key) throw new Error("This weapon or crew member has already fired this turn.");
  try {
    await recordCrewAction(gunner, state);
  } catch (error) {
    throw amendError(error, text => `${text.replace(/\.$/, "")}; nothing was fired.`);
  }
  try {
    await spendSweep(actor, weapon, {...(energy ? {} : ammoUpdate(data)), "system.lastFired": key, "system.lastTarget": "", "system.sustained": 0}, weaponPower(data));
  } catch (error) {
    if (error?.committed) throw error;
    throw amendError(error, text => `${text.replace(/\.$/, "")}. Nothing was fired; this firing action is used.`);
  }

  // One shot, one cloud (Classic p. 56), toward the middle of the group it sweeps.
  const middle = axis => targetRecords.reduce((sum, entry) => sum + entry[axis], 0) / targetRecords.length;
  const smoke = makesFlameSmoke(data) ? await layFlameSmoke(source, {x: middle("x"), y: middle("y")}, state, muzzle) : "";
  // Heavy rotary machine gun recoil (Catalog from Hell p. 20): cumulative D1 hazard for non-oversized vehicles.
  const recoilD = recoilHazard ? heavyRotaryFireHazard(actor.system.design?.body, isHeavyRotary(data) ? 1 : 0) : 0;
  const recoil = recoilD > 0 ? ` Heavy rotary machine gun recoil (D${recoilD} hazard): ${await recoilHazard(recoilD)}.` : "";

  if (!hits) {
    return `${actor.name}, ${weapon.name} area sweep (${cluster.length} targets): 0 hits.${smoke}${recoil}`;
  }
  if (training) {
    return `${actor.name}, ${weapon.name} area sweep: ${hits}/${cluster.length} hits; training rounds: the hits are marked and do nothing.${smoke}${recoil}`;
  }

  const damageFor = entry => {
    const rolledAmount = energy ? beamThroughCloud({distance: entry.obscured, infrared: data.infrared, hotSmokeDistance: entry.hotObscured, damage: damage.total, dice: damage.dice.length, bonusLoss: cloudBonusLoss(data)}).damage : damage.total;
    return areaSweepDamage(rolledAmount, {flamethrower: data.kind === "flame", antipersonnel: Boolean(data.antipersonnel)});
  };
  const victimDamage = Object.fromEntries(targetRecords.map(entry => [entry.id, damageFor(entry)]));
  const amounts = Object.values(victimDamage);
  const uniformDamage = amounts.every(value => value === amounts[0]) ? amounts[0] : null;

  if (hits === cluster.length) {
    let queued = false;
    for (const entry of targetRecords) {
      const amount = victimDamage[entry.id];
      if (amount > 0) {
        state.pending.push({
          actorUuid: entry.actorUuid,
          amount,
          dice: damage.dice,
          laser: energy,
          flamethrower: data.kind === "flame",
          vehicleEffect: "full",
          cause: "area sweep"
        });
        queued = true;
      }
    }
    if (queued) await queueSweep(actor, state, saveEncounter, targetRecords.filter(entry => victimDamage[entry.id] > 0).map(entry => `${victimDamage[entry.id]} to ${entry.name}`).join(", "));
    const damageSummary = uniformDamage !== null ? `${uniformDamage} damage queued to all ${cluster.length} targets` : `per-target damage [${amounts.join(", ")}] queued to ${cluster.length} targets`;
    return `${actor.name}, ${weapon.name} area sweep: ${hits}/${cluster.length} hits; ${formula} [${damage.dice.join(", ")}] = ${damage.total}; ${damageSummary} for phase end.${smoke}${sweepBurstNote(data)}${recoil}`;
  }

  const sweepId = foundry.utils.randomID();
  const pendingSweep = {
    id: sweepId,
    phase: payload.phase,
    attackerUuid: actor.uuid,
    weaponName: weapon.name,
    hits,
    perVictimDamage: uniformDamage ?? Math.max(...amounts),
    victimDamage,
    dice: damage.dice,
    laser: energy,
    flamethrower: data.kind === "flame",
    contestedAuthorized: false,
    targets: cluster,
    actors: Object.fromEntries(targetRecords.map(entry => [entry.id, entry.actorUuid])),
    // For the sheet's casualty choice (#36): the counters' names as the attacker's report gave them.
    names: Object.fromEntries(targetRecords.map(entry => [entry.id, entry.name]))
  };
  state.pendingSweeps = [...(state.pendingSweeps ?? []), pendingSweep];
  await queueSweep(actor, state, saveEncounter, `${hits} adjacent ${hits === 1 ? "victim" : "victims"} of the defender's choice among ${targetRecords.map(entry => `${entry.name} (${victimDamage[entry.id]})`).join(", ")}`);
  const pendingSummary = uniformDamage !== null ? `${uniformDamage} damage each` : `per-target damage [${amounts.join(", ")}]`;
  return `${actor.name}, ${weapon.name} area sweep: ${hits}/${cluster.length} hits; ${formula} [${damage.dice.join(", ")}] = ${damage.total} (${pendingSummary}); awaiting defender casualty selection (sweep ${sweepId}).${smoke}${sweepBurstNote(data)}${recoil}`;
}

export async function selectSweepCasualties(actor, payload, state, user, {saveEncounter}) {
  if (!state.active || payload.phase !== `${state.id}:${state.turn}:${state.phase}`) {
    throw new Error("Use the current encounter phase.");
  }
  const sweeps = state.pendingSweeps ?? [];
  const index = sweeps.findIndex(entry => entry.id === payload.sweepId);
  if (index < 0) throw new Error("The requested pending area sweep was not found.");
  const sweep = sweeps[index];
  if (sweep.phase && sweep.phase !== payload.phase) {
    throw new Error("The requested pending area sweep belongs to a different phase.");
  }
  if (payload.cancel === true) {
    if (!user.isGM) throw new Error("Only the GM can cancel a pending area sweep.");
    state.pendingSweeps = sweeps.filter((_, idx) => idx !== index);
    await saveEncounter(state);
    return `${sweep.weaponName} area sweep (${sweep.id}): canceled by GM.`;
  }
  const owners = new Set(sweep.targets.map(t => t.ownerId));
  if (payload.authorizeContested === true) {
    if (!user.isGM) throw new Error("Only the GM can confirm multi-owner disagreement for an area sweep.");
    if (owners.size <= 1) throw new Error("Attacker casualty selection applies only when multiple players' pedestrians cannot agree.");
    sweep.contestedAuthorized = true;
    await saveEncounter(state);
    return `${sweep.weaponName} area sweep (${sweep.id}): GM confirmed multi-owner disagreement; attacker may select casualties.`;
  }
  const contested = payload.contested === true;
  const chooser = contested ? "attacker" : "defender";
  if (contested) {
    const attacker = await fromUuid(sweep.attackerUuid);
    if (!user.isGM && (!attacker || !attacker.testUserPermission(user, "OWNER"))) {
      throw new Error("Only the attacker or GM can resolve contested multi-owner sweep casualties.");
    }
    if (!user.isGM && !sweep.contestedAuthorized) {
      throw new Error("Only the GM can confirm multi-owner disagreement before the attacker chooses casualties.");
    }
  } else if (!user.isGM) {
    for (const target of sweep.targets) {
      const victim = await fromUuid(sweep.actors[target.id]);
      if (!victim || !victim.testUserPermission(user, "OWNER")) {
        throw new Error("Own all swept pedestrians (or ask the GM/attacker on multi-owner disagreement) to select casualties.");
      }
    }
  }
  const selected = validateCasualtySelection(sweep.targets, sweep.hits, payload.selectedTargetUuids, {chooser, contested});
  const queuedAmounts = [];
  for (const id of selected) {
    const amount = sweep.victimDamage?.[id] ?? sweep.perVictimDamage ?? 0;
    queuedAmounts.push(amount);
    if (amount > 0) {
      state.pending.push({
        actorUuid: sweep.actors[id],
        amount,
        dice: sweep.dice,
        laser: sweep.laser,
        flamethrower: sweep.flamethrower,
        vehicleEffect: "full",
        cause: "area sweep"
      });
    }
  }
  state.pendingSweeps = sweeps.filter((_, idx) => idx !== index);
  await saveEncounter(state);
  const uniform = queuedAmounts.every(value => value === queuedAmounts[0]);
  const summary = uniform ? `${queuedAmounts[0] ?? 0} damage each` : `damage [${queuedAmounts.join(", ")}]`;
  return `${sweep.weaponName} area sweep (${sweep.id}): ${chooser} selected ${selected.length} adjacent victim${selected.length === 1 ? "" : "s"} (${summary} queued for phase end).`;
}
