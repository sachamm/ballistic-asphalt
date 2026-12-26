// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), pp. 134, 136-137 (issue #27 Pack 2):
// rifle-launched grenade, needle gun & needle pistol, and stun gun.
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PUBLICATIONS, publicationSettingKey} from "../module/rules/publications.mjs";
import {vestSlot} from "../module/rules/personal-storage.mjs";
import {
  RIFLE_GRENADE_ADAPTER_COST,
  RIFLE_GRENADE_MAX_RANGE,
  RIFLE_GRENADE_ATTACH_PHASES,
  RIFLE_GRENADE_REMOVE_PHASES,
  STUN_GUN_MAX_RANGE,
  STUN_GUN_RIOT_SHIELD_PENALTY,
  canFitRifleGrenadeAdapter,
  hasRifleGrenadeAdapter,
  attachedRifleGrenade,
  rifleNormalFireBlocked,
  isNeedleWeapon,
  needleDrugType,
  needlePenetrates,
  needleActCheck,
  advanceNeedleDrug,
  isStunGun,
  stunGunEffects
} from "../module/rules/cfh-personal-weapons.mjs";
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

test("Catalog from Hell Pack 2 presets, pure rules, penetration, act checks, and stun table match pp. 134, 136-137", () => {
  assert.deepEqual([RIFLE_GRENADE_ADAPTER_COST, RIFLE_GRENADE_MAX_RANGE, RIFLE_GRENADE_ATTACH_PHASES, RIFLE_GRENADE_REMOVE_PHASES], [150, 15, 15, 5]);
  assert.deepEqual([STUN_GUN_MAX_RANGE, STUN_GUN_RIOT_SHIELD_PENALTY], [5, -2]);

  const ng = PERSONAL_PRESETS.needleGun.system;
  const ngN = PERSONAL_PRESETS.needleGunNeurotoxin.system;
  const np = PERSONAL_PRESETS.needlePistol.system;
  const npN = PERSONAL_PRESETS.needlePistolNeurotoxin.system;
  const st = PERSONAL_PRESETS.stunGun.system;
  assert.deepEqual([ng.cost, ng.ge, ng.toHit, ng.ammunition.max, ng.ammoCost, ng.needleDrug], [100, 2, 6, 20, 1, "soporific"]);
  assert.deepEqual([ngN.cost, ngN.ge, ngN.toHit, ngN.ammunition.max, ngN.ammoCost, ngN.needleDrug], [100, 2, 6, 20, 2, "neurotoxin"]);
  assert.deepEqual([np.cost, np.ge, np.toHit, np.ammunition.max, np.ammoCost, np.maxRange, np.needleDrug], [50, 1, 7, 20, 1, 15, "soporific"]);
  assert.deepEqual([npN.cost, npN.ge, npN.toHit, npN.ammunition.max, npN.ammoCost, npN.maxRange, npN.needleDrug], [50, 1, 7, 20, 2, 15, "neurotoxin"]);
  assert.deepEqual([st.cost, st.ge, st.toHit, st.ammunition.max, st.ammoCost, st.maxRange, st.stunGun], [750, 2, 7, 0, 0, 5, true]);
  assert.equal(vestSlot(PERSONAL_PRESETS.needlePistol), "pistol");
  assert.equal(isNeedleWeapon(PERSONAL_PRESETS.needleGun), true);
  assert.equal(needleDrugType(PERSONAL_PRESETS.needlePistolNeurotoxin), "neurotoxin");
  assert.equal(isStunGun(PERSONAL_PRESETS.stunGun), true);

  // Needle armor penetration: strictly greater than remaining body armor DP.
  assert.equal(needlePenetrates({die: 3, armorDP: 3}).penetrates, false);
  assert.equal(needlePenetrates({die: 4, armorDP: 3}).penetrates, true);
  assert.equal(needlePenetrates({die: 1, armorDP: 0}).penetrates, true);

  // Needle act check: 2d6 >= 7 (-2 if soporific).
  assert.equal(needleActCheck({dice: 7, drug: "neurotoxin"}).canAct, true);
  assert.equal(needleActCheck({dice: 7, drug: "soporific"}).canAct, false);
  assert.equal(needleActCheck({dice: 9, drug: "soporific"}).canAct, true);

  // Needle progression: soporific sleeps without killing; neurotoxin kills at 0 DP.
  let sop = {active: true, drug: "soporific", remaining: 3};
  let step = advanceNeedleDrug(sop, {health: 3, sleepDie: 4});
  assert.deepEqual([step.outcome, step.affliction.remaining, step.nextHealth], ["ongoing", 2, 3]);
  step = advanceNeedleDrug(step.affliction, {health: 3, sleepDie: 4});
  assert.deepEqual([step.outcome, step.affliction.remaining, step.effects.unconscious], ["unconscious", 1, 5]);
  step = advanceNeedleDrug(step.affliction, {health: 3, sleepDie: 4});
  assert.deepEqual([step.outcome, step.affliction.active, step.sleepMinutes, step.dead, step.effects.unconscious], ["asleep", false, 40, false, 12000]);

  let tox = {active: true, drug: "neurotoxin", remaining: 2};
  step = advanceNeedleDrug(tox, {health: 2});
  assert.deepEqual([step.outcome, step.nextHealth, step.dead], ["unconscious", 1, false]);
  step = advanceNeedleDrug(step.affliction, {health: 1});
  assert.deepEqual([step.outcome, step.nextHealth, step.dead], ["dead", 0, true]);

  // Stun gun table (1d6 - armorDP).
  assert.deepEqual(stunGunEffects({die: 3, armorDP: 3}).effects, {unconscious: 0, stunned: 0, blind: 0, gasSevere: 0, gasMild: 0});
  assert.equal(stunGunEffects({die: 2, armorDP: 0}).effects.stunned, 300);
  assert.deepEqual([stunGunEffects({die: 4, armorDP: 0}).effects.unconscious, stunGunEffects({die: 4, armorDP: 0}).effects.stunned], [300, 600]);
  assert.equal(stunGunEffects({die: 5, armorDP: 0}).effects.unconscious, 1500);
  assert.equal(stunGunEffects({die: 6, armorDP: 0}).effects.unconscious, 3000);
});

test("rifle-launched grenade (CfH p. 134): adapter fit, 3s attach / 1s remove, blocks normal fire until launched, 15\" max range", async () => {
  const trooper = driver("Trooper");
  trooper.system.onFoot = true;
  trooper.system.campaign = {fundsBase: 500, ledger: {}, ledgerVersion: 1, log: []};
  const foe = driver("Foe");
  foe.system.onFoot = true;
  game.actors.push(trooper, foe);
  await command("setupPersonal", trooper, {preset: "rifle"});
  await command("setupPersonal", trooper, {preset: "heavyPistol"});
  await command("setupPersonal", trooper, {preset: "blastGrenade"});
  await command("setupPersonal", trooper, {preset: "blastGrenade"});
  const rifle = trooper.items.find(i => i.system.personalProfile === "rifle");
  const pistol = trooper.items.find(i => i.system.personalProfile === "heavyPistol");
  const [g1, g2] = trooper.items.filter(i => i.system.kind === "personalGrenade");

  assert.equal(canFitRifleGrenadeAdapter(rifle), true);
  assert.equal(canFitRifleGrenadeAdapter(pistol), false);
  await assert.rejects(command("setupRifleGrenadeAdapter", trooper, {itemId: pistol.id}), /fits rifles/i);

  const buyMsg = await command("buyRifleGrenadeAdapter", trooper, {itemId: rifle.id});
  assert.match(buyMsg, /\$150/);
  assert.equal(hasRifleGrenadeAdapter(rifle), true);
  assert.equal(rifle.system.cost, 270);

  // Attach first grenade between encounters with $5 surcharge -> blocks normal rifle fire & preserves total GE!
  const countBeforeAttach = trooper.items.filter(i => i.system.kind === "personalGrenade").length;
  await command("attachRifleGrenade", trooper, {itemId: rifle.id, grenadeId: g1.id, paid: true});
  assert.equal(rifleNormalFireBlocked(rifle), true);
  assert.equal(attachedRifleGrenade(rifle).type, "fragmentation");
  assert.equal(rifle.system.ge, 3, "attached grenade GE transfers to rifle (2 + 1 = 3 GE)");
  assert.equal(g1.system.ge, 0);

  // Removing between encounters restores the original grenade item in-place (no orphan/duplicate) and restores rifle GE!
  await command("removeRifleGrenade", trooper, {itemId: rifle.id});
  assert.equal(trooper.items.filter(i => i.system.kind === "personalGrenade").length, countBeforeAttach, "no duplicate grenade item created on remove");
  assert.equal(g1.system.charges.value, 1, "original grenade restored in-place");
  assert.equal(g1.system.ge, 1);
  assert.equal(rifle.system.ge, 2, "rifle GE restored after removal");
  await command("attachRifleGrenade", trooper, {itemId: rifle.id, grenadeId: g1.id});

  token(trooper, 200, 300, 90);
  const foeTok = token(foe, 1000, 300, 270); // 8" east
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", trooper, {pace: "stationary"});
  await command("pedestrianPace", foe, {pace: "stationary"});

  // Normal rifle fire refused while grenade is attached!
  await assert.rejects(command("personalAttack", trooper, {itemId: rifle.id, targetUuid: foeTok.uuid, targetType: "body"}), /Launch or remove the attached rifle grenade/i);
  // Target past 15" refused!
  await assert.rejects(command("fireRifleGrenade", trooper, {itemId: rifle.id, x: 18, y: 3}), /maximum range of 15 inches/i);

  // Launch rifle grenade at 8" -> uses rifle to-hit 7, clears rifleGrenade & restores rifle GE!
  const launchMsg = await command("fireRifleGrenade", trooper, {itemId: rifle.id, x: 10, y: 3, delay: 1});
  assert.match(launchMsg, /to-hit 7.*normal rifle fire restored/i);
  assert.equal(rifleNormalFireBlocked(rifle), false);
  assert.equal(rifle.system.ge, 2, "rifle GE restored after launching attached grenade");
  assert.equal(encounter().grenades.at(-1).required, 7);

  // Next turn: attach second grenade in play (takes 3s / 15 phases) then remove it (takes 1s / 5 phases)!
  for (let i = 0; i < 5; i++) await command("next");
  await command("pedestrianPace", trooper, {pace: "stationary"});
  await command("pedestrianPace", foe, {pace: "stationary"});
  await command("attachRifleGrenade", trooper, {itemId: rifle.id, grenadeId: g2.id});
  assert.equal(trooper.system.personalOperation.kind, "rifleGrenadeAttach");
  for (let i = 0; i < 15; i++) await command("next");
  assert.equal(rifleNormalFireBlocked(rifle), true, "3s (15 phases) completes in-play rifle grenade attachment");
  assert.equal(rifle.system.ge, 3);

  await command("pedestrianPace", trooper, {pace: "stationary"});
  await command("pedestrianPace", foe, {pace: "stationary"});
  await command("removeRifleGrenade", trooper, {itemId: rifle.id});
  for (let i = 0; i < 5; i++) await command("next");
  assert.equal(rifleNormalFireBlocked(rifle), false, "1s (5 phases) completes removal and restores normal fire");
  assert.equal(trooper.items.filter(i => i.system.kind === "personalGrenade").length, countBeforeAttach, "in-play remove restores original grenade without duplicates");
  assert.equal(g2.system.charges.value, 1);
  assert.equal(rifle.system.ge, 2);

  // Schema round-trip.
  const reopenedRifle = await reopened("weapon", rifle.system);
  assert.equal(reopenedRifle.rifleGrenadeAdapter, true);
});

test("needle gun & needle pistol (CfH pp. 136-137): armor penetration roll, soporific sleep, and neurotoxin death", async () => {
  const shooter = driver("NeedleShooter");
  shooter.system.onFoot = true;
  const armored = driver("ArmoredTarget");
  armored.system.onFoot = true;
  armored.system.bodyArmor = {value: 3, max: 3};
  const unarmored = driver("UnarmoredTarget");
  unarmored.system.onFoot = true;
  unarmored.system.bodyArmor = {value: 0, max: 0};
  game.actors.push(shooter, armored, unarmored);
  await command("setupPersonal", shooter, {preset: "needleGun"});
  await command("setupPersonal", shooter, {preset: "needlePistolNeurotoxin"});
  const ng = shooter.items.find(i => i.system.personalProfile === "needleGun");
  const npTox = shooter.items.find(i => i.system.personalProfile === "needlePistolNeurotoxin");

  token(shooter, 200, 300, 90);
  const armTok = token(armored, 400, 300, 270);
  const unarmTok = token(unarmored, 400, 400, 270);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", shooter, {pace: "stationary"});
  await command("pedestrianPace", armored, {pace: "stationary"});
  await command("pedestrianPace", unarmored, {pace: "stationary"});

  // Penetration die 3 <= 3 armor DP -> sticks harmlessly in armor!
  fixedRolls({"2d6": 12, "1d6": 3, default: 3});
  const blocked = await command("personalAttack", shooter, {itemId: ng.id, targetUuid: armTok.uuid, targetType: "body"});
  assert.match(blocked, /sticks harmlessly in armor/i);
  await command("next");
  assert.equal(armored.system.needleDrug?.active ?? false, false);

  // Next turn: fire neurotoxin needle pistol at unarmored target -> penetrates (1d6 4 > 0)!
  for (let i = 0; i < 4; i++) await command("next");
  await command("pedestrianPace", shooter, {pace: "stationary"});
  await command("pedestrianPace", armored, {pace: "stationary"});
  await command("pedestrianPace", unarmored, {pace: "stationary"});
  fixedRolls({"2d6": 12, "1d6": 4, default: 4});
  const injected = await command("personalAttack", shooter, {itemId: npTox.id, targetUuid: unarmTok.uuid, targetType: "body"});
  assert.match(injected, /neurotoxin needle injected/i);
  await command("next");
  assert.equal(unarmored.system.needleDrug.active, true);
  assert.equal(unarmored.system.needleDrug.drug, "neurotoxin");

  // Advance 3 full turns -> loses 1 DP/turn (3 -> 2 -> 1 unconscious -> 0 dead)!
  fixedRolls({"2d6": 6, "1d6": 3, default: 3});
  for (let i = 0; i < 4; i++) await command("next"); // end of turn 2 -> 2 DP left, act check 6 < 7 -> stunned
  assert.equal(unarmored.system.health.value, 2);
  assert.ok(unarmored.system.personalEffects.stunned > 0);
  for (let i = 0; i < 5; i++) await command("next"); // end of turn 3 -> 1 DP left -> unconscious
  assert.equal(unarmored.system.health.value, 1);
  assert.ok(unarmored.system.personalEffects.unconscious > 0);
  for (let i = 0; i < 5; i++) await command("next"); // end of turn 4 -> 0 DP -> dead!
  assert.equal(unarmored.system.health.value, 0);
  assert.equal(unarmored.system.medical.dead, true);
  assert.equal(unarmored.system.needleDrug.active, false);

  // Verify soporific in-play sleep (1d6 x 10 min, non-lethal), idempotent per-turn progression, and encounter-end cleanup!
  resetGameplay();
  allowAllPublications();
  const medic = driver("Medic");
  medic.system.onFoot = true;
  const sleeper = driver("Sleeper");
  sleeper.system.onFoot = true;
  sleeper.system.bodyArmor = {value: 0, max: 0};
  game.actors.push(medic, sleeper);
  await command("setupPersonal", medic, {preset: "needleGun"});
  const sopGun = medic.items.find(i => i.system.personalProfile === "needleGun");
  token(medic, 200, 300, 90);
  const sleepTok = token(sleeper, 350, 300, 270);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", medic, {pace: "stationary"});
  await command("pedestrianPace", sleeper, {pace: "stationary"});
  fixedRolls({"2d6": 12, "1d6": 4, default: 4});
  await command("personalAttack", medic, {itemId: sopGun.id, targetUuid: sleepTok.uuid, targetType: "body"});
  await command("next");
  assert.equal(sleeper.system.needleDrug.drug, "soporific");
  // End of turn 1 -> 2 remaining; re-invoking advanceNeedleDrugs on same turn is idempotent!
  for (let i = 0; i < 4; i++) await command("next");
  assert.equal(sleeper.system.needleDrug.remaining, 2);
  const {advanceNeedleDrugs} = await import("../module/services/cfh-personal-weapons.mjs");
  assert.deepEqual(await advanceNeedleDrugs(encounter(), {roll: async () => ({total: 4})}), [], "same-turn retry is idempotent");
  // End of turn 2 -> 1 remaining (unconscious); end of turn 3 -> asleep 40 min (12000 phases), health still 3, alive!
  for (let i = 0; i < 10; i++) await command("next");
  assert.equal(sleeper.system.needleDrug.active, false);
  assert.equal(sleeper.system.needleDrug.sleepMinutes, 40);
  assert.equal(sleeper.system.health.value, 3);
  assert.equal(sleeper.system.medical?.dead ?? false, false);
  assert.equal(sleeper.system.personalEffects.unconscious, 12000);
  await command("end");

  const reopenedDriver = await reopened("driver", unarmored.system);
  assert.equal(reopenedDriver.needleDrug.resolved, "dead");
});

test("stun gun (CfH p. 137): unlimited ammo, 5\" max range, -2 vs riot shield, blocked by vehicular armor, and armor-modified stun effects", async () => {
  const officer = driver("Officer");
  officer.system.onFoot = true;
  const shielded = driver("ShieldedPed");
  shielded.system.onFoot = true;
  shielded.system.bodyArmor = {value: 1, max: 1};
  const carDriver = driver("CarDriver");
  const car = vehicle("ArmoredCar", carDriver);
  game.actors.push(officer, shielded, carDriver, car);
  await command("build", car);
  await command("setupPersonal", officer, {preset: "stunGun"});
  await command("setupPersonal", shielded, {preset: "riotShield"});
  const sg = officer.items.find(i => i.system.personalProfile === "stunGun");

  token(officer, 300, 100, 180);
  const pedTok = token(shielded, 300, 400, 0); // 3" south, facing north toward officer
  const carTok = token(car, 500, 100, 0); // 2" east of officer
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", officer, {pace: "stationary"});
  await command("pedestrianPace", shielded, {pace: "stationary"});

  // Against pedestrian with riot shield from the front: -2 riotShieldTarget modifier, 1d6 5 - 1 armor = 4 -> unconscious 1m + stunned 1m!
  fixedRolls({"2d6": 12, "1d6": 5, default: 5});
  const stunMsg = await command("personalAttack", officer, {itemId: sg.id, targetUuid: pedTok.uuid, targetType: "body"});
  assert.match(stunMsg, /"riotShieldTarget":-2/);
  assert.match(stunMsg, /unconscious for 1 minute and stunned for 1 additional minute/i);
  assert.equal(sg.system.ammunition.value, 0, "unlimited ammo does not go negative");
  await command("next");
  assert.equal(shielded.system.personalEffects.unconscious, 300);
  assert.equal(shielded.system.personalEffects.stunned, 600);

  // Next turn: turning shielded around (facing south, away from officer) removes the front-arc riot shield penalty!
  pedTok.rotation = 180;
  for (let i = 0; i < 4; i++) await command("next");
  await command("pedestrianPace", officer, {pace: "stationary"});
  const rearStunMsg = await command("personalAttack", officer, {itemId: sg.id, targetUuid: pedTok.uuid, targetType: "body"});
  assert.doesNotMatch(rearStunMsg, /"riotShieldTarget":/);

  // Turn 3: firing stun gun at vehicle armor has no effect!
  for (let i = 0; i < 5; i++) await command("next");
  await command("pedestrianPace", officer, {pace: "stationary"});
  const vehMsg = await command("personalAttack", officer, {itemId: sg.id, targetUuid: carTok.uuid, targetType: "body"});
  assert.match(vehMsg, /Vehicular armor prevents any effect from stun guns/i);

  // Verify template exposes rifle-grenade and needle-drug controls.
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const marker of ["data-rifle-grenade", 'data-action="fireRifleGrenade"', 'data-action="setupRifleGrenadeAdapter"', "data-needle-drug"]) {
    assert.ok(hbs.includes(marker), marker);
  }
});
