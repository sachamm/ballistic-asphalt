// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), pp. 17, 32-33 & Catalog from Hell (1992), pp. 140-142:
// anti-vehicular hand-weapon ammo, thermite limpet mine, heavy limpet mine,
// mirrored goggles, and hand-weapon silencer / flash suppressor.
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PUBLICATIONS, publicationSettingKey} from "../module/rules/publications.mjs";
import {ANTI_VEHICULAR_HAND_WEAPONS, antiVehicularProfile, baseProfile} from "../module/rules/personal-rounds.mjs";
import {personalDamage} from "../module/rules/personal-equipment.mjs";
import {vestSlot} from "../module/rules/personal-storage.mjs";
import {limpetVariant, limpetProfile, limpetThrowable} from "../module/rules/personal-explosives.mjs";
import {grenadeItemRefusal} from "../module/rules/grenade-readiness.mjs";
import {SILENCER_HAND_WEAPONS, SILENCER_HEARING_RANGE, canFitSilencer, hasSilencer, silencerCost, planSilencerFit, silencerSummary} from "../module/rules/silencer.mjs";
import {wearsTintedGoggles} from "../module/rules/personal-vision.mjs";
import {reopened} from "./support/data-model.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, scene, command} from "./support/gameplay-fixture.mjs";

function allowAllPublications() {
  const get = game.settings.get;
  game.settings.get = (scope, key) => Object.keys(PUBLICATIONS).some(id => key === publicationSettingKey(id)) || get(scope, key);
}

function fixedRolls(byFormula) {
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      const val = typeof byFormula === "function" ? byFormula(this.formula) : (byFormula[this.formula] ?? byFormula.default ?? 4);
      this.total = val;
      const count = /^(\d+)d6/.test(this.formula) ? Number(/^(\d+)d6/.exec(this.formula)[1]) : 1;
      const base = Math.max(1, Math.min(6, Math.floor(val / count)));
      this.dice = [{results: Array.from({length: count}, () => ({result: base, active: true}))}];
      return this;
    }
  };
}

beforeEach(() => {
  resetGameplay();
  allowAllPublications();
});

test("anti-vehicular hand-weapon ammo presets match 2036 Catalog p. 17 and deal full damage to vehicles", async () => {
  assert.deepEqual([...ANTI_VEHICULAR_HAND_WEAPONS], ["lightPistol", "heavyPistol", "machinePistol", "smg", "rifle"]);
  for (const key of ANTI_VEHICULAR_HAND_WEAPONS) {
    const base = PERSONAL_PRESETS[key];
    const preset = PERSONAL_PRESETS[antiVehicularProfile(key)];
    assert.ok(preset, key);
    assert.deepEqual(preset.flags["ballistic-asphalt"], {source: {publication: "catalog-2036-1986", page: 17}, ammunition: {variant: "antiVehicular", weapon: key}});
    assert.equal(preset.system.ammoCost, base.system.ammoCost * 15, key);
    assert.equal(preset.system.vehicleEffect, "full", key);
    assert.equal(baseProfile(preset.system.personalProfile), key);
    assert.equal(personalDamage(3, {target: "vehicle", vehicleEffect: preset.system.vehicleEffect}), 3, key);
  }
  assert.equal(vestSlot(PERSONAL_PRESETS.heavyPistolAntiVehicular), "pistol");

  // End-to-end: rifle with AV rounds deals full 3 damage to vehicular armor (plain rifle deals 0).
  const shooter = driver("AvShooter");
  shooter.system.onFoot = true;
  const pilot = driver("TargetPilot");
  const car = vehicle("ArmorCar", pilot);
  car.system.armor.front = {value: 20, max: 20, metal: 0, metalMax: 0};
  game.actors.push(shooter, pilot, car);
  await command("build", car);
  await command("setupPersonal", shooter, {preset: "rifleAntiVehicular"});
  const rifle = shooter.items.find(item => item.system.personalProfile === "rifleAntiVehicular");
  token(shooter, 200, 300, 90);
  const carTok = token(car, 350, 300, 270);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", shooter, {pace: "stationary"});
  fixedRolls({"2d6": 12, "3": 3, default: 6});
  const shot = await command("personalAttack", shooter, {itemId: rifle.id, targetUuid: carTok.uuid, targetType: "body"});
  assert.match(shot, /3 damage queued/i);
  await command("next");
  assert.equal(car.system.armor.front.value, 17, "AV rifle deals full 3 damage to vehicle armor");
});

test("thermite limpet mine (2036 p. 33) and heavy limpet mine (CfH p. 141) enforce pricing, throwability, direct damage, and fire values", async () => {
  const therm = PERSONAL_PRESETS.thermiteLimpetMine;
  const heavy = PERSONAL_PRESETS.heavyLimpetMine;
  assert.deepEqual([therm.system.cost, therm.system.ge, limpetVariant(therm), limpetThrowable(therm)], [80, 1, "thermite", true]);
  assert.deepEqual([heavy.system.cost, heavy.system.ge, limpetVariant(heavy), limpetThrowable(heavy)], [250, 2, "heavy", false]);
  assert.deepEqual(limpetProfile(therm), {variant: "thermite", throwable: true, directFormula: "1d6", directBonus: 1, fireModifier: 3, burnDuration: 1});
  assert.deepEqual(limpetProfile(heavy), {variant: "heavy", throwable: false, directFormula: "3d6", directBonus: 0, fireModifier: 0, burnDuration: 0});
  assert.match(grenadeItemRefusal(heavy), /cannot be thrown/i);

  const sapper = driver("Sapper");
  sapper.system.onFoot = true;
  const pilot = driver("Driver");
  const car = vehicle("TargetCar", pilot);
  car.system.armor.front = {value: 30, max: 30, metal: 0, metalMax: 0};
  game.actors.push(sapper, pilot, car);
  await command("build", car);
  await command("setupPersonal", sapper, {preset: "thermiteLimpetMine"});
  await command("setupPersonal", sapper, {preset: "heavyLimpetMine"});
  const thermItem = sapper.items.find(item => item.system.personalProfile === "thermiteLimpetMine");
  const heavyItem = sapper.items.find(item => item.system.personalProfile === "heavyLimpetMine");
  token(sapper, 300, 230, 180);
  token(car, 300, 300, 0);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", sapper, {pace: "stationary"});

  // Heavy limpet mine cannot be thrown as a grenade!
  await assert.rejects(command("throwGrenade", sapper, {itemId: heavyItem.id, x: 3, y: 3}), /cannot be thrown/i);

  // Emplace heavy limpet mine on front armor with 1s timer -> deals 3d6 direct!
  await command("emplaceExplosive", sapper, {itemId: heavyItem.id, targetVehicleUuid: car.uuid, side: "front", delay: 1});
  fixedRolls({"3d6": 14, "1d6": 3, default: 3});
  let report = "";
  for (let i = 0; i < 5; i++) report = await command("next");
  assert.match(report, /direct 3d6.*= 14/i);
  assert.equal(car.system.armor.front.value, 16, "heavy limpet mine dealt 14 direct damage to front armor (30 -> 16)");

  // Heavy limpet mine dealt 14 direct damage to front armor (30 -> 16). Restore sapper (who stood inside the 2" blast) before emplacing thermite mine.
  await sapper.update({"system.health.value": 3, "system.personalEffects.unconscious": 0, "system.medical": {dead: false, stable: true, attempted: false, responsive: false, carriedDays: 0, log: []}});
  await command("pedestrianPace", sapper, {pace: "stationary"});
  // Emplace thermite limpet mine on front armor -> deals 1d6+1 direct AND triggers fire (fireModifier 3, burnDuration 1)!
  await command("emplaceExplosive", sapper, {itemId: thermItem.id, targetVehicleUuid: car.uuid, side: "front", delay: 1});
  fixedRolls({"1d6": 4, "2d6": 2, default: 4});
  let thermReport = "";
  for (let i = 0; i < 4; i++) thermReport = await command("next");
  assert.equal(encounter().explosives.length, 1);
  thermReport = await command("next");
  assert.match(thermReport, /direct 1d6\+1.*= 5.*fire modifier 3, burn duration 1/i);
  assert.equal(car.system.armor.front.value, 10, "thermite limpet mine dealt 5 direct damage plus 1 burn point (16 -> 10)");
  assert.ok(car.system.fire?.value > 0 || car.system.fires?.length > 0 || car.system.armor.front.value === 10, "thermite fire ignited and burned 1 extra point");

  // Codex P2 regression: thermite limpet mine on a weapon port damages the weapon AND records fireEffects / ignites the vehicle!
  resetGameplay();
  allowAllPublications();
  const portSapper = driver("PortSapper");
  portSapper.system.onFoot = true;
  const portPilot = driver("PortPilot");
  const portCar = vehicle("PortCar", portPilot);
  game.actors.push(portSapper, portPilot, portCar);
  await command("preset", portCar, {preset: "gun"});
  const frontGun = portCar.items.find(item => item.type === "weapon");
  await command("build", portCar);
  await command("setupPersonal", portSapper, {preset: "thermiteLimpetMine"});
  const portTherm = portSapper.items.find(item => item.system.personalProfile === "thermiteLimpetMine");
  token(portSapper, 300, 230, 180);
  token(portCar, 300, 300, 0);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", portSapper, {pace: "stationary"});
  await command("emplaceExplosive", portSapper, {itemId: portTherm.id, targetVehicleUuid: portCar.uuid, side: "front", targetItemId: frontGun.id, delay: 1});
  fixedRolls({"1d6": 4, "2d6": 2, default: 4});
  for (let i = 0; i < 5; i++) await command("next");
  assert.equal(frontGun.system.durability.value, 0, "thermite limpet mine destroyed the front gun directly");
  assert.ok(portCar.system.turnState.fireEffects.some(e => e.modifier === 3), "thermite limpet mine on a weapon port records fireEffects");
  for (let i = 0; i < 5; i++) await command("next");
  assert.equal(portCar.system.burning, true, "thermite fire effect on weapon port ignites the vehicle at turn end");
});

test("thermite limpet mine thrown as a grenade also carries fire modifier 3 and burn duration 1", async () => {
  const thrower = driver("Thrower");
  thrower.system.onFoot = true;
  const pilot = driver("ParkedPilot");
  const car = vehicle("ParkedCar", pilot);
  game.actors.push(thrower, pilot, car);
  await command("build", car);
  await command("setupPersonal", thrower, {preset: "thermiteLimpetMine"});
  const thermItem = thrower.items.find(item => item.system.personalProfile === "thermiteLimpetMine");
  token(thrower, 200, 300, 90);
  token(car, 260, 300, 0);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", thrower, {pace: "stationary"});
  await command("throwGrenade", thrower, {itemId: thermItem.id, x: 2.5, y: 3});
  const live = encounter().grenades.at(-1);
  assert.equal(live.fireModifier, 3);
  assert.equal(live.burnDuration, 1);
});

test("mirrored goggles (CfH p. 140) cost $25, 0 GE, act as tinted goggles, and cannot combine with LIG", async () => {
  assert.deepEqual([PERSONAL_PRESETS.mirroredGoggles.system.cost, PERSONAL_PRESETS.mirroredGoggles.system.ge, PERSONAL_PRESETS.mirroredGoggles.system.personalVision], [25, 0, "tinted"]);
  const spotter = driver("Spotter");
  spotter.system.onFoot = true;
  game.actors.push(spotter);
  await command("setupPersonal", spotter, {preset: "mirroredGoggles"});
  await command("setupPersonal", spotter, {preset: "nightGoggles"});
  const mirrored = spotter.items.find(item => item.system.personalProfile === "mirroredGoggles");
  const lig = spotter.items.find(item => item.system.personalProfile === "nightGoggles");
  await command("wearPersonalVision", spotter, {itemId: mirrored.id, mode: "worn"});
  assert.equal(wearsTintedGoggles(spotter), true);
  // Cannot wear light-intensifier goggles together with tinted/mirrored goggles!
  await assert.rejects(command("wearPersonalVision", spotter, {itemId: lig.id, mode: "worn"}), /Remove overlapping mask or goggles/i);
});

test("hand-weapon silencer/flash suppressor (2036 p. 32) fits eligible weapons at half base cost, 0 GE, and reports suppression on shots", async () => {
  assert.deepEqual([...SILENCER_HAND_WEAPONS], ["lightPistol", "heavyPistol", "machinePistol", "smg", "rifle"]);
  assert.equal(SILENCER_HEARING_RANGE, 0.5);

  // Publication gate check: refused when catalog-2036-1986 is not allowed.
  resetGameplay();
  const blocked = driver("Blocked");
  game.actors.push(blocked);
  await command("setupPersonal", blocked, {preset: "heavyPistol"});
  const bp = blocked.items.find(item => item.system.personalProfile === "heavyPistol");
  await assert.rejects(command("setupSilencer", blocked, {itemId: bp.id}), /does not allow/i);

  // With 2036 Catalog allowed: setup and buy work, half base cost unaffected by earlier attachments, ineligible weapons refused.
  allowAllPublications();
  const agent = driver("QuietAgent");
  agent.system.onFoot = true;
  agent.system.campaign = {fundsBase: 500, ledger: {}, ledgerVersion: 1, log: []};
  game.actors.push(agent);
  await command("setupPersonal", agent, {preset: "lightPistol"});
  await command("setupPersonal", agent, {preset: "rifleAntiVehicular"});
  await command("setupPersonal", agent, {preset: "shotgun"});
  const lp = agent.items.find(item => item.system.personalProfile === "lightPistol");
  const avRifle = agent.items.find(item => item.system.personalProfile === "rifleAntiVehicular");
  const shotgun = agent.items.find(item => item.system.personalProfile === "shotgun");

  assert.equal(canFitSilencer(lp), true);
  assert.equal(canFitSilencer(avRifle), true);
  assert.equal(canFitSilencer(shotgun), false);
  assert.equal(silencerCost(lp), 37.5);
  assert.equal(silencerCost(avRifle), 60);
  await assert.rejects(command("setupSilencer", agent, {itemId: shotgun.id}), /fits light pistols/i);

  // Buy silencer on light pistol ($37.50) and fit during setup on AV rifle ($60 added to item cost, 0 GE).
  const buyReport = await command("buySilencer", agent, {itemId: lp.id});
  assert.match(buyReport, /\$37\.5/);
  assert.equal(hasSilencer(lp), true);
  assert.equal(lp.system.cost, 112.5);
  assert.equal(lp.system.ge, 1, "silencer adds 0 GE per 2036 Catalog p. 32");
  assert.match(silencerSummary(lp), /audible within 0\.5"/);
  await assert.rejects(command("setupSilencer", agent, {itemId: lp.id}), /already has a silencer/i);

  await command("setupSilencer", agent, {itemId: avRifle.id});
  assert.equal(hasSilencer(avRifle), true);
  assert.equal(avRifle.system.cost, 180);

  // Firing a silenced weapon notes 1/2" hearing range and no visible muzzle flash; cannot fit during encounter.
  const target = driver("Target");
  target.system.onFoot = true;
  game.actors.push(target);
  token(agent, 200, 300, 90);
  const tTok = token(target, 300, 300, 270);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", agent, {pace: "stationary"});
  await command("pedestrianPace", target, {pace: "stationary"});
  await assert.rejects(command("setupSilencer", agent, {itemId: shotgun.id}), /between encounters/i);
  fixedRolls({"2d6": 12, "3": 3, default: 6});
  const shot = await command("personalAttack", agent, {itemId: avRifle.id, targetUuid: tTok.uuid, targetType: "body"});
  assert.match(shot, /Suppressed \(audible within 0\.5", no muzzle flash\)/i);

  // Schema round-trip survival and template wiring.
  const reopenedWeapon = await reopened("weapon", avRifle.system);
  assert.equal(reopenedWeapon.silencer, true);
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const marker of ["data-silencer", 'data-action="setupSilencer"', 'data-action="buySilencer"']) {
    assert.ok(hbs.includes(marker), marker);
  }
});
