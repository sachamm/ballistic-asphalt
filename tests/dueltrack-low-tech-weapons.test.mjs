// SPDX-License-Identifier: GPL-3.0-only
// Dueltrack (1986), p. 16: bow, crossbow, anti-vehicle crossbow, pike, bricks, fire bomb (#27 Track B Pack 4).
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalTerms} from "../module/data/also-called.mjs";
import {PUBLICATIONS, publicationSettingKey, sourceOf} from "../module/rules/publications.mjs";
import {
  singleShotReloadSpec, lowTechSpareSpec, avCrossbowCarryBulk, avCrossbowRangeModifier,
  pikeAttackProfile, pikeCollisionSpeed, fireBombInArea, fireBombDamage
} from "../module/rules/dueltrack-weapons.mjs";
import {personalClip, personalLoad, personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {tripodCarryBulk} from "../module/rules/personal-tripods.mjs";
import {tripodReloadable} from "../module/rules/personal-readiness.mjs";
import {meleeAdjacent} from "../module/rules/melee.mjs";
import {bladeReachSquares} from "../module/rules/personal-blades.mjs";
import {canFitLaserScope} from "../module/rules/laser-scope.mjs";
import {boxMagazineSpec} from "../module/rules/ammo-box.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "../module/rules/grenade-launcher.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay, scene, driver, vehicle, token, command, phases} from "./support/gameplay-fixture.mjs";

const BOOK = "dueltrack-1986";
const allowBook = (all = false) => { const g = game.settings.get; game.settings.get = (s, k) => (all ? Object.keys(PUBLICATIONS).some(id => k === publicationSettingKey(id)) : k === publicationSettingKey(BOOK)) || g(s, k); };
function makeActor(name, skills = [], funds = 500) {
  const a = driver(name);
  a.system.campaign = {general: 0, fundsBase: funds, ledger: {}, ledgerVersion: 1, prestige: 0, months: 0, skillPoints: [], skills, log: []};
  return a;
}
const pedTok = (a, x, y, r = 0) => Object.assign(token(a, x, y, r), {width: 0.25, height: 0.25});
async function startFight(peds = [], vehicles = []) {
  canvas.scene = scene;
  await command("start");
  for (const p of peds) await command("pedestrianPace", p, {pace: "stationary"});
  for (const v of vehicles) await command("skipMovement", v);
}
function fixedRolls(map) {
  globalThis.Roll = class {
    constructor(f) { this.formula = f; }
    async evaluate() {
      const m = /^(\d+)d6([+-]\d+)?$/.exec(this.formula);
      if (m) {
        const c = +m[1], mod = +(m[2] ?? 0), raw = map[this.formula] ?? map[`${c}d6`] ?? map.default ?? 4;
        const each = Math.max(1, Math.min(6, Math.floor(raw / c)));
        const dice = Array.from({length: c}, (_, i) => i === c - 1 ? Math.max(1, Math.min(6, raw - each * (c - 1))) : each);
        this.dice = [{results: dice.map(result => ({result, active: true}))}];
        this.total = dice.reduce((a, b) => a + b, 0) + mod;
      } else {
        const v = map[this.formula] ?? map.default ?? 4;
        this.total = v;
        this.dice = [{results: [{result: Math.max(1, Math.min(6, v)), active: true}]}];
      }
      return this;
    }
  };
}

beforeEach(resetGameplay);

test("Dueltrack p. 16 presets carry verified values, search terms and publication gating", async () => {
  const expected = {bow: [50, 2, 7, "1d6-2", 1, 2, 52], crossbow: [75, 3, 6, "1d6-3", 1, 2, 77], avCrossbow: [100, 6, 7, "2d6", 1, 5, 105], pike: [80, 3, 8, "1d6-3", 0, 0, 80], bricks: [5, 1, 8, "1d6-4", 1, 0, 5]};
  for (const [key, vals] of Object.entries(expected)) {
    const p = PERSONAL_PRESETS[key];
    assert.deepEqual(sourceOf(p), {publication: BOOK, page: 16}, key);
    assert.deepEqual([p.system.cost, p.system.ge, p.system.toHit, p.system.damage, p.system.ammunition.max, p.system.ammoCost, personalLoadedPrice(p)], vals, key);
  }
  const fb = PERSONAL_PRESETS.fireBomb;
  assert.deepEqual([sourceOf(fb), fb.system.cost, fb.system.ge, fb.system.grenadeType, fb.system.grenadeFuse], [{publication: BOOK, page: 16}, 25, 1, "fireBomb", "impact"]);
  assert.equal(Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, "fireBomb"), false);
  assert.ok(personalTerms("avCrossbow", PERSONAL_PRESETS.avCrossbow).includes("AV crossbow"));

  const buyer = driver("Buyer");
  game.actors.push(buyer);
  for (const key of ["bow", "crossbow", "avCrossbow", "pike", "bricks", "fireBomb"]) {
    await assert.rejects(command("setupPersonal", buyer, {preset: key}), /Dueltrack \(1986\), which this world does not allow/, key);
  }
});

test("pure rules: reloads, spares, AV crossbow range/bulk, pike profiles, fire bomb geometry", () => {
  assert.deepEqual(singleShotReloadSpec("bow"), {singleShot: true, helperAllowed: false, phases: 5, noun: "bow"});
  assert.deepEqual(singleShotReloadSpec("crossbow"), {singleShot: true, helperAllowed: false, phases: 10, noun: "crossbow"});
  assert.deepEqual(singleShotReloadSpec("avCrossbow", {helper: false}), {singleShot: true, helperAllowed: true, phases: 20, noun: "anti-vehicle crossbow", requiresDeployed: true});
  assert.deepEqual(singleShotReloadSpec("avCrossbow", {helper: true}), {singleShot: true, helperAllowed: true, phases: 10, noun: "anti-vehicle crossbow", requiresDeployed: true});

  assert.deepEqual(lowTechSpareSpec("bow"), {name: "Spare arrow", cost: 2, ge: 0.1, perGe: 10});
  assert.deepEqual(lowTechSpareSpec("crossbow"), {name: "Spare crossbow bolt", cost: 2, ge: 0.1, perGe: 10});
  assert.deepEqual(lowTechSpareSpec("avCrossbow"), {name: "Spare anti-vehicle crossbow bolt", cost: 5, ge: 0.2, perGe: 5});
  const arrow = personalClip("bow"), bolt = personalClip("crossbow"), avBolt = personalClip("avCrossbow");
  assert.deepEqual([[arrow.system.cost, arrow.system.ge, arrow.system.kind], [bolt.system.cost, bolt.system.ge, bolt.system.kind], [avBolt.system.cost, avBolt.system.ge, avBolt.system.kind]], [[2, 0.1, "personalShell"], [2, 0.1, "personalShell"], [5, 0.2, "personalShell"]]);
  assert.throws(() => personalClip("bow", "extended"), /no extended clip/);
  assert.throws(() => personalClip("bricks"), /disposable/);
  assert.throws(() => boxMagazineSpec("bow"), /hand-weapon magazines/);
  assert.equal(canFitLaserScope(PERSONAL_PRESETS.bricks), false);

  const thirtyBolts = Array.from({length: 30}, (_, i) => ({id: `b${i}`, ...structuredClone(bolt)}));
  assert.equal(personalLoad([{id: "xb", ...structuredClone(PERSONAL_PRESETS.crossbow)}, ...thirtyBolts]), 6);
  assert.deepEqual([avCrossbowCarryBulk({wearMode: "carried", carriers: 1}), avCrossbowCarryBulk({wearMode: "carried", carriers: 2}), avCrossbowCarryBulk({wearMode: "laidDown"})], [6, 3, 0]);
  assert.deepEqual([tripodCarryBulk(PERSONAL_PRESETS.avCrossbow), tripodReloadable(PERSONAL_PRESETS.avCrossbow)], [6, false]);
  assert.deepEqual([0.5, 3.99, 4, 7.99, 8, 11.99, 12, 16].map(avCrossbowRangeModifier), [4, 4, 0, 0, -1, -1, -2, -3]);

  assert.deepEqual([bladeReachSquares(PERSONAL_PRESETS.pike), meleeAdjacent({x: 0, y: 0}, {x: 0.5, y: 0}, {squares: 2}), meleeAdjacent({x: 0, y: 0}, {x: 0.75, y: 0}, {squares: 2}), meleeAdjacent({x: 0, y: 0}, {x: 0.5, y: 0}, {squares: 1})], [2, true, false, false]);
  assert.deepEqual(pikeAttackProfile({mode: "standard"}), {mode: "standard", toHit: 8, damage: "1d6-3", reachSquares: 2, breaksOnHit: false, mounted: false});
  assert.deepEqual(pikeAttackProfile({mode: "setCharge"}), {mode: "setCharge", toHit: 7, damage: "2d6", reachSquares: 2, breaksOnHit: false, mounted: false});
  assert.equal(pikeAttackProfile({mode: "charge", collisionSpeed: 20}).damage, "1d6-3");
  assert.deepEqual([25, 50, 55, 75, 120].map(s => { const p = pikeAttackProfile({mode: "charge", collisionSpeed: s}); return [p.damage, p.breaksOnHit]; }), [["1d6", false], ["2d6", false], ["2d6", true], ["3d6", true], ["3d6", true]]);
  assert.deepEqual([pikeCollisionSpeed({attackerSpeed: 40, targetSpeed: 30, approaching: true}), pikeCollisionSpeed({attackerSpeed: 50, targetSpeed: 20, overtaking: true})], [70, 30]);
  assert.deepEqual([fireBombInArea({x: 3, y: 3}, {x: 3, y: 3}), fireBombInArea({x: 3, y: 3}, {x: 3.25, y: 3.25}), fireBombInArea({x: 3, y: 3}, {x: 3.5, y: 3})], [true, true, false]);
  assert.deepEqual([fireBombDamage(5, "person"), fireBombDamage(5, "vehicle"), fireBombDamage(5, "tire")], [5, 2, 2]);
});

test("bow (1-turn) and crossbow (2-turn) fire and reload with $2 spares (10/GE)", async () => {
  allowBook();
  const archer = makeActor("Archer", [{key: "handgunner", level: 2}]), victim = driver("Victim"), helper = driver("Helper");
  victim.system.bodyArmor = {value: 20, max: 20};
  game.actors.push(archer, victim, helper);

  await command("setupPersonal", archer, {preset: "bow"});
  const bow = archer.items.at(-1);
  await command("buyPersonalClip", archer, {itemId: bow.id});
  const arrow = archer.items.at(-1);
  await command("setupPersonal", archer, {preset: "crossbow"});
  const xbow = archer.items.at(-1);
  await command("buyPersonalClip", archer, {itemId: xbow.id});
  const bolt = archer.items.at(-1);
  assert.deepEqual([arrow.system.cost, arrow.system.ge, bolt.system.cost, bolt.system.ge, personalLoad(archer.items.contents)], [2, 0.1, 2, 0.1, 5.2]);
  await bolt.update({"system.quantity": 3});
  assert.equal(personalLoad(archer.items.contents), 5.4);

  token(archer, 200, 300, 90);
  const targetTok = token(victim, 400, 300, 270);
  token(helper, 200, 325, 0);
  await startFight([archer, victim, helper]);

  fixedRolls({"2d6": 10, "1d6-2": 6});
  assert.match(await command("personalAttack", archer, {itemId: bow.id, targetUuid: targetTok.uuid}), /vs 7: hit.*4 damage queued/);
  await phases(5);
  assert.equal(victim.system.bodyArmor.value, 16);

  await assert.rejects(command("reloadPersonal", archer, {itemId: bow.id, clipId: arrow.id, person: helper.id}), /only the bazooka reload/);
  assert.match(await command("reloadPersonal", archer, {itemId: bow.id, clipId: arrow.id}), /completes in 5 phases/);
  await phases(4); assert.equal(bow.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([bow.system.ammunition.value, archer.items.get(arrow.id)], [1, undefined]);

  fixedRolls({"2d6": 9, "1d6-3": 6});
  assert.match(await command("personalAttack", archer, {itemId: xbow.id, targetUuid: targetTok.uuid}), /vs 6: hit.*3 damage queued/);
  await phases(5);
  assert.equal(victim.system.bodyArmor.value, 13);

  assert.match(await command("reloadPersonal", archer, {itemId: xbow.id, clipId: bolt.id}), /completes in 10 phases/);
  await phases(9); assert.equal(xbow.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([xbow.system.ammunition.value, archer.items.get(bolt.id)?.system.quantity], [1, 2]);
});

test("AV crossbow tripod deploy, shifted range bands, 2d6 vehicle damage, 4-turn solo / 2-turn helper reload", async () => {
  allowBook();
  const gunner = makeActor("Gunner"), helper = driver("Loader"), pilot = driver("Pilot"), car = vehicle("ArmoredCar", pilot);
  gunner.system.gunnery = 1;
  car.system.armor.front = {value: 30, max: 30, metal: 0, metalMax: 0};
  game.actors.push(gunner, helper, pilot, car);
  await command("build", car);
  await command("buyPersonal", gunner, {preset: "avCrossbow"});
  const avx = gunner.items.find(i => i.system.personalProfile === "avCrossbow");
  assert.equal(personalLoad(gunner.items.contents), 6);

  token(gunner, 100, 300, 90);
  token(helper, 100, 325, 0);
  const carTok = token(car, 700, 300, 270);
  canvas.scene = scene;
  await command("changeTripod", gunner, {itemId: avx.id, mode: "laidDown"});
  assert.equal(personalLoad(gunner.items.contents), 0);

  await command("buyPersonalClip", gunner, {itemId: avx.id});
  const bolt1 = gunner.items.at(-1);
  await command("buyPersonalClip", gunner, {itemId: avx.id});
  const bolt2 = gunner.items.at(-1);
  assert.deepEqual([bolt1.system.cost, bolt1.system.ge, personalLoad(gunner.items.contents)], [5, 0.2, 0.4]);
  await startFight([gunner, helper]);

  fixedRolls({"2d6": 8, default: 5});
  const shot1 = await command("fireTripod", gunner, {itemId: avx.id, targetUuid: carTok.uuid, targetType: "body"});
  assert.match(shot1, /"range":0/);
  assert.match(shot1, /vs 7: hit.*8 damage queued/);
  await phases(5);
  assert.equal(car.system.armor.front.value, 22);

  assert.match(await command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt1.id, person: helper.id}), /completes in 10 phases with Loader/);
  await phases(9); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.equal(avx.system.ammunition.value, 1);

  carTok.x = 400;
  fixedRolls({"2d6": 6, default: 4});
  assert.match(await command("fireTripod", gunner, {itemId: avx.id, targetUuid: carTok.uuid, targetType: "body"}), /"range":4/);
  await phases(5);

  assert.match(await command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt2.id}), /completes in 20 phases/);
  await phases(19); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.equal(avx.system.ammunition.value, 1);
});

test("pike: 2-square reach, set vs charge (7+, 2d6 vs rider), mounted charge (1d6/25 mph max 3d6, breaks >50 mph)", async () => {
  allowBook();
  const pikeman = driver("Pikeman"), victim = driver("Victim");
  victim.system.bodyArmor = {value: 20, max: 20};
  game.actors.push(pikeman, victim);
  await command("setupPersonal", pikeman, {preset: "pike"});
  const pike = pikeman.items.at(-1);
  pedTok(pikeman, 200, 300, 90);
  const vTok = pedTok(victim, 250, 300, 270);
  await startFight([pikeman, victim]);

  fixedRolls({"2d6": 11, "1d6": 5});
  assert.match(await command("meleeAttack", pikeman, {itemId: pike.id, targetUuid: vTok.uuid, mode: "blade"}), /vs 8; hit.*2 damage queued/);
  await phases(5);
  assert.equal(victim.system.bodyArmor.value, 18);
  vTok.x = 275;
  await assert.rejects(command("meleeAttack", pikeman, {itemId: pike.id, targetUuid: vTok.uuid, mode: "blade"}), /within 2 squares/);

  resetGameplay(); allowBook();
  const defender = makeActor("Defender", [{key: "handgunner", level: 2}]), biker = makeActor("Biker", [{key: "handgunner", level: 2}]);
  biker.system.bodyArmor = {value: 20, max: 20};
  const cycle = vehicle("Cycle", biker);
  Object.assign(cycle.system.design, {body: "cycleHeavy", wheels: 2, plant: "cycle3"});
  cycle.system.armor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(s => { const v = s === "front" || s === "rear" ? 10 : 0; return [s, {value: v, max: v, metal: 0, metalMax: 0}]; }));
  game.actors.push(defender, biker, cycle);
  await command("build", cycle);
  await command("setupPersonal", defender, {preset: "pike"});
  const setPike = defender.items.at(-1);
  biker.system.onFoot = false; biker.system.seatedVehicle = cycle.uuid; cycle.system.speed = 40;
  const defTok = token(defender, 200, 300, 90), cycleTok = token(cycle, 250, 300, 0);
  await startFight([defender], [cycle]);

  fixedRolls({"2d6": 12});
  assert.match(await command("meleeAttack", defender, {itemId: setPike.id, targetUuid: cycleTok.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /pike set vs\. charge.*vs 7; hit.*2d6 \[6, 6\] = 12/);
  await command("next");
  assert.equal(biker.system.bodyArmor.value, 8);

  await command("end");
  await command("setupPersonal", biker, {preset: "pike"});
  const lance = biker.items.at(-1);
  defender.system.bodyArmor = {value: 30, max: 30};
  cycle.system.speed = 50;
  await startFight([defender], [cycle]);

  fixedRolls({"2d6": 11});
  assert.match(await command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge", collisionSpeed: 50}), /mounted pike charge at 50 mph.*vs 8; hit/);
  assert.equal(lance.system.durability.value, 1);
  for (let i = 0; i < 5; i++) { await command("next"); if (i < 4) await command("skipMovement", cycle); }
  assert.equal(defender.system.bodyArmor.value, 19);

  cycle.system.speed = 75;
  await command("skipMovement", cycle);
  fixedRolls({"2d6": 12, "3d6": 15});
  assert.match(await command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge", collisionSpeed: 75}), /mounted pike charge at 75 mph.*15 damage queued.*Pike broke at 75 mph collision speed/);
  assert.equal(lance.system.durability.value, 0);
});

test("bricks: $5, 1 GE, 5\" range, 8+ for 1d6-4, disposable", async () => {
  allowBook();
  const thrower = makeActor("Thrower", [{key: "handgunner", level: 2}], 100), victim = driver("Victim");
  victim.system.bodyArmor = {value: 10, max: 10};
  game.actors.push(thrower, victim);
  await command("buyPersonal", thrower, {preset: "bricks"});
  const brick = thrower.items.at(-1);
  assert.deepEqual([brick.system.cost, brick.system.ge, brick.system.maxRange, brick.system.disposable], [5, 1, 5, true]);

  token(thrower, 100, 300, 90);
  const vTok = token(victim, 700, 300, 270);
  await startFight([thrower, victim]);
  await assert.rejects(command("personalAttack", thrower, {itemId: brick.id, targetUuid: vTok.uuid}), /maximum range of 5 inches/);

  vTok.x = 400;
  fixedRolls({"2d6": 11, "1d6-4": 6});
  assert.match(await command("personalAttack", thrower, {itemId: brick.id, targetUuid: vTok.uuid}), /vs 8: hit.*2 damage queued/);
  assert.equal(brick.system.ammunition.value, 0);
  await command("next");
  assert.equal(victim.system.bodyArmor.value, 8);
});

test("fire bomb: impact 3/4\" burning square, 1d6 ped / half veh, +4 fire vs engine or fuel tank", async () => {
  allowBook(true);
  const thrower = makeActor("Thrower", [], 100), near = driver("NearPed"), far = driver("FarPed"), pilot = driver("Pilot"), car = vehicle("GasCar", pilot);
  car.system.design.plant = "gas100";
  car.system.armor.front = {value: 1, max: 1, metal: 0, metalMax: 0};
  near.system.bodyArmor = {value: 10, max: 10}; far.system.bodyArmor = {value: 10, max: 10};
  game.actors.push(thrower, near, far, pilot, car);
  await car.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]);
  await command("build", car);
  await command("buyPersonal", thrower, {preset: "fireBomb", impactFuse: true});
  const bomb = thrower.items.at(-1);
  assert.deepEqual([bomb.system.cost, bomb.system.grenadeFuse], [25, "impact"]);

  pedTok(thrower, 287.5, 100, 180); pedTok(near, 312.5, 275, 0); pedTok(far, 350, 275, 0); token(car, 275, 300, 0);
  await startFight([thrower, near, far], [car]);
  await assert.rejects(command("setGrenadeTimer", thrower, {itemId: bomb.id, delay: 2}), /impact fuse replaces the timer/i);
  await command("throwGrenade", thrower, {itemId: bomb.id, x: 3, y: 3});
  fixedRolls({"2d6": 12, "1d6": 6, "1d2": 1, "1d3": 1});
  let det = ""; for (let i = 0; i < 5; i++) det = await command("next");
  assert.match(det, /fire bomb:.*burning 0\.75-inch square placed/i);
  const fire = scene.drawings.contents.find(d => d.flags?.["ballistic-asphalt"]?.hazard?.kind === "burningOil");
  assert.deepEqual([Boolean(fire), fire?.shape.width, fire?.shape.height], [true, 75, 75]);
  await command("next");
  assert.deepEqual([near.system.bodyArmor.value, far.system.bodyArmor.value, car.system.armor.front.value], [4, 10, 0]);
  assert.ok((car.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4));

  resetGameplay(); allowBook(true);
  const t2 = driver("Thrower2"), p2 = driver("Pilot2"), heavy = vehicle("HeavyCar", p2);
  heavy.system.armor.front = {value: 20, max: 20, metal: 0, metalMax: 0};
  game.actors.push(t2, p2, heavy);
  await command("build", heavy);
  await command("setupPersonal", t2, {preset: "fireBomb"});
  token(t2, 100, 300, 90); token(heavy, 275, 300, 0);
  await startFight([t2], [heavy]);
  await command("throwGrenade", t2, {itemId: t2.items.at(-1).id, x: 3, y: 3});
  fixedRolls({"2d6": 12, "1d6": 6, "1d2": 1, "1d3": 1});
  for (let i = 0; i < 6; i++) await command("next");
  assert.deepEqual([heavy.system.armor.front.value, (heavy.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4)], [17, false]);

  resetGameplay(); allowBook(true);
  const g3 = driver("Gunner3"), gas3 = vehicle("DropGasCar", g3);
  gas3.system.design.plant = "gas100";
  game.actors.push(g3, gas3);
  await gas3.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]);
  await command("build", gas3);
  await command("setupPersonal", g3, {preset: "fireBomb"});
  g3.system.onFoot = false; g3.system.seatedVehicle = gas3.uuid;
  token(gas3, 275, 300, 0);
  await startFight([], [gas3]);
  await command("throwGrenade", g3, {itemId: g3.items.at(-1).id, x: 5, y: 3, firingSide: "right"});
  fixedRolls({"2d6": 2, "1d6": 6, "1d2": 1, "1d3": 1});
  for (let i = 0; i < 6; i++) await command("next");
  assert.ok((gas3.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4));
});

test("schema round-trip and template wiring survive for Dueltrack low-tech weapons", async () => {
  for (const key of ["bow", "crossbow", "avCrossbow", "pike", "bricks"]) {
    assert.equal((await reopened("weapon", PERSONAL_PRESETS[key].system)).personalProfile, key);
  }
  const fb = await reopened("component", PERSONAL_PRESETS.fireBomb.system);
  assert.deepEqual([fb.grenadeType, fb.grenadeFuse], ["fireBomb", "impact"]);
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const marker of ['data-input="meleePikeMode"', 'data-input="meleeCollisionSpeed"', "Reload helper (bazooka / AV crossbow)"]) {
    assert.ok(hbs.includes(marker), marker);
  }
});
