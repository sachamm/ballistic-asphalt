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
import {execute, encounter} from "../module/services/gameplay.mjs";
import {resetGameplay, scene, driver, vehicle, token, command, phases} from "./support/gameplay-fixture.mjs";

const BOOK = "dueltrack-1986";
const allowBook = (all = false) => { const g = game.settings.get; game.settings.get = (s, k) => (all ? Object.keys(PUBLICATIONS).some(id => k === publicationSettingKey(id)) : k === publicationSettingKey(BOOK)) || g(s, k); };
const makeActor = (name, skills = [], funds = 500) => { const a = driver(name); a.system.campaign = {general: 0, fundsBase: funds, ledger: {}, ledgerVersion: 1, prestige: 0, months: 0, skillPoints: [], skills, log: []}; return a; };
const pedTok = (a, x, y, r = 0) => Object.assign(token(a, x, y, r), {width: 0.25, height: 0.25});
const give = async (a, preset, action = "setupPersonal", extra = {}) => { await command(action, a, {preset, ...extra}); return a.items.at(-1); };
const buyClip = async (a, itemId) => { await command("buyPersonalClip", a, {itemId}); return a.items.at(-1); };
async function startFight(peds = [], vehicles = []) {
  canvas.scene = scene; await command("start");
  for (const p of peds) await command("pedestrianPace", p, {pace: "stationary"});
  for (const v of vehicles) await command("skipMovement", v);
}
function fixedRolls(map) {
  globalThis.Roll = class {
    constructor(f) { this.formula = f; }
    async evaluate() {
      const m = /^(\d+)d6([+-]\d+)?$/.exec(this.formula);
      if (m) {
        const c = +m[1], mod = +(m[2] ?? 0), raw = map[this.formula] ?? map[`${c}d6`] ?? map.default ?? 4, e = Math.max(1, Math.min(6, Math.floor(raw / c)));
        const dice = Array.from({length: c}, (_, i) => i === c - 1 ? Math.max(1, Math.min(6, raw - e * (c - 1))) : e);
        this.dice = [{results: dice.map(result => ({result, active: true}))}]; this.total = dice.reduce((a, b) => a + b, 0) + mod;
      } else { const v = map[this.formula] ?? map.default ?? 4; this.total = v; this.dice = [{results: [{result: Math.max(1, Math.min(6, v)), active: true}]}]; }
      return this;
    }
  };
}

beforeEach(resetGameplay);

test("Dueltrack p. 16 presets carry verified values, search terms and publication gating", async () => {
  const expected = {bow: [50, 2, 7, "1d6-2", 1, 2, 52], crossbow: [75, 3, 6, "1d6-3", 1, 2, 77], avCrossbow: [100, 6, 7, "2d6", 1, 5, 105], pike: [80, 3, 8, "1d6-3", 0, 0, 80], bricks: [5, 1, 8, "1d6-4", 1, 0, 5]};
  for (const [k, vals] of Object.entries(expected)) {
    const p = PERSONAL_PRESETS[k];
    assert.deepEqual(sourceOf(p), {publication: BOOK, page: 16}, k);
    assert.deepEqual([p.system.cost, p.system.ge, p.system.toHit, p.system.damage, p.system.ammunition.max, p.system.ammoCost, personalLoadedPrice(p)], vals, k);
  }
  const fb = PERSONAL_PRESETS.fireBomb;
  assert.deepEqual([sourceOf(fb), fb.system.cost, fb.system.ge, fb.system.grenadeType, fb.system.grenadeFuse], [{publication: BOOK, page: 16}, 25, 1, "fireBomb", "impact"]);
  assert.equal(Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, "fireBomb"), false);
  assert.ok(personalTerms("avCrossbow", PERSONAL_PRESETS.avCrossbow).includes("AV crossbow"));

  const buyer = driver("Buyer"); game.actors.push(buyer);
  for (const key of ["bow", "crossbow", "avCrossbow", "pike", "bricks", "fireBomb"]) {
    await assert.rejects(command("setupPersonal", buyer, {preset: key}), /Dueltrack \(1986\), which this world does not allow/, key);
  }
});

test("pure rules: reloads, spares, AV crossbow range/bulk, pike profiles, fire bomb geometry", () => {
  assert.deepEqual(singleShotReloadSpec("bow"), {singleShot: true, helperAllowed: false, phases: 5, noun: "bow"});
  assert.deepEqual(singleShotReloadSpec("crossbow"), {singleShot: true, helperAllowed: false, phases: 10, noun: "crossbow"});
  assert.deepEqual(singleShotReloadSpec("avCrossbow", {helper: false}), {singleShot: true, helperAllowed: true, phases: 20, noun: "anti-vehicle crossbow", requiresDeployed: true});
  assert.deepEqual(singleShotReloadSpec("avCrossbow", {helper: true}), {singleShot: true, helperAllowed: true, phases: 10, noun: "anti-vehicle crossbow", requiresDeployed: true});

  assert.deepEqual([lowTechSpareSpec("bow"), lowTechSpareSpec("crossbow"), lowTechSpareSpec("avCrossbow")], [
    {name: "Spare arrow", cost: 2, ge: 0.1, perGe: 10}, {name: "Spare crossbow bolt", cost: 2, ge: 0.1, perGe: 10}, {name: "Spare anti-vehicle crossbow bolt", cost: 5, ge: 0.2, perGe: 5}
  ]);
  const [arrow, bolt, avBolt] = ["bow", "crossbow", "avCrossbow"].map(k => personalClip(k));
  assert.deepEqual([arrow, bolt, avBolt].map(c => [c.system.cost, c.system.ge, c.system.kind]), [[2, 0.1, "personalShell"], [2, 0.1, "personalShell"], [5, 0.2, "personalShell"]]);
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

  const bow = await give(archer, "bow"), arrow = await buyClip(archer, bow.id);
  const xbow = await give(archer, "crossbow"), bolt = await buyClip(archer, xbow.id);
  assert.deepEqual([arrow.system.cost, arrow.system.ge, bolt.system.cost, bolt.system.ge, personalLoad(archer.items.contents)], [2, 0.1, 2, 0.1, 5.2]);
  await bolt.update({"system.quantity": 3}); assert.equal(personalLoad(archer.items.contents), 5.4);

  token(archer, 200, 300, 90); const targetTok = token(victim, 400, 300, 270); token(helper, 200, 325, 0);
  await startFight([archer, victim, helper]);

  fixedRolls({"2d6": 10, "1d6-2": 6});
  assert.match(await command("personalAttack", archer, {itemId: bow.id, targetUuid: targetTok.uuid}), /vs 7: hit.*4 damage queued/);
  await phases(5); assert.equal(victim.system.bodyArmor.value, 16);

  await assert.rejects(command("reloadPersonal", archer, {itemId: bow.id, clipId: arrow.id, person: helper.id}), /only the bazooka reload/);
  assert.match(await command("reloadPersonal", archer, {itemId: bow.id, clipId: arrow.id}), /completes in 5 phases/);
  await phases(4); assert.equal(bow.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([bow.system.ammunition.value, archer.items.get(arrow.id)], [1, undefined]);

  fixedRolls({"2d6": 9, "1d6-3": 6});
  assert.match(await command("personalAttack", archer, {itemId: xbow.id, targetUuid: targetTok.uuid}), /vs 6: hit.*3 damage queued/);
  await phases(5); assert.equal(victim.system.bodyArmor.value, 13);

  assert.match(await command("reloadPersonal", archer, {itemId: xbow.id, clipId: bolt.id}), /completes in 10 phases/);
  await phases(9); assert.equal(xbow.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([xbow.system.ammunition.value, archer.items.get(bolt.id)?.system.quantity], [1, 2]);
});

test("AV crossbow tripod deploy, shifted range bands, 2d6 vehicle damage, 4-turn solo / 2-turn helper reload", async () => {
  allowBook();
  const gunner = makeActor("Gunner"), helper = driver("Loader"), pilot = driver("Pilot"), car = vehicle("ArmoredCar", pilot);
  gunner.system.gunnery = 1; car.system.armor.front = {value: 30, max: 30, metal: 0, metalMax: 0};
  game.actors.push(gunner, helper, pilot, car);
  await command("build", car);
  const avx = await give(gunner, "avCrossbow", "buyPersonal");
  assert.equal(personalLoad(gunner.items.contents), 6);

  token(gunner, 100, 300, 90); token(helper, 100, 325, 0); const carTok = token(car, 700, 300, 270);
  canvas.scene = scene;
  await command("changeTripod", gunner, {itemId: avx.id, mode: "laidDown"});
  assert.equal(personalLoad(gunner.items.contents), 0);

  const bolt1 = await buyClip(gunner, avx.id), bolt2 = await buyClip(gunner, avx.id), bolt3 = await buyClip(gunner, avx.id);
  assert.deepEqual([bolt1.system.cost, bolt1.system.ge, personalLoad(gunner.items.contents)], [5, 0.2, 0.6]);
  await startFight([gunner, helper]);

  fixedRolls({"2d6": 8, default: 5});
  const shot1 = await command("fireTripod", gunner, {itemId: avx.id, targetUuid: carTok.uuid, targetType: "body"});
  assert.match(shot1, /"range":0/); assert.match(shot1, /vs 7: hit.*8 damage queued/);
  await phases(5); assert.equal(car.system.armor.front.value, 22);

  await avx.update({"system.wearMode": "carried"});
  await assert.rejects(command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt1.id}), /Deploy the tripod weapon/);
  await avx.update({"system.wearMode": "laidDown"});
  assert.match(await command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt1.id, person: helper.id}), /completes in 10 phases with Loader/);
  await phases(9); await avx.update({"system.wearMode": "carried"});
  assert.match(await command("next"), /reload cancelled; the tripod weapon is no longer deployed/);
  assert.equal(avx.system.ammunition.value, 0);
  await avx.update({"system.wearMode": "laidDown"});

  assert.match(await command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt1.id, person: helper.id}), /completes in 10 phases with Loader/);
  await phases(9); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.equal(avx.system.ammunition.value, 1);

  carTok.x = 400; fixedRolls({"2d6": 6, default: 4});
  assert.match(await command("fireTripod", gunner, {itemId: avx.id, targetUuid: carTok.uuid, targetType: "body"}), /"range":4/);
  await phases(5);

  assert.match(await command("reloadPersonal", gunner, {itemId: avx.id, clipId: bolt2.id}), /completes in 20 phases/);
  await phases(19); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([avx.system.ammunition.value, Boolean(gunner.items.get(bolt3.id))], [1, true]);
});

test("pike: 2-square reach, set vs charge (7+, 2d6 vs rider), mounted charge (derived speed, GM-only override, breaks >50 mph)", async () => {
  allowBook();
  const pikeman = driver("Pikeman"), victim = driver("Victim"); victim.system.bodyArmor = {value: 20, max: 20};
  game.actors.push(pikeman, victim);
  const pike = await give(pikeman, "pike");
  pedTok(pikeman, 200, 300, 90); const vTok = pedTok(victim, 250, 300, 270);
  await startFight([pikeman, victim]);

  await assert.rejects(command("meleeAttack", pikeman, {itemId: pike.id, targetUuid: vTok.uuid, mode: "blade", pikeMode: "setCharge"}), /moving or charging/);
  fixedRolls({"2d6": 11, "1d6": 5});
  assert.match(await command("meleeAttack", pikeman, {itemId: pike.id, targetUuid: vTok.uuid, mode: "blade"}), /vs 8; hit.*2 damage queued/);
  await phases(5); assert.equal(victim.system.bodyArmor.value, 18);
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
  const setPike = await give(defender, "pike");
  biker.system.onFoot = false; biker.system.seatedVehicle = cycle.uuid; cycle.system.speed = 0;
  const defTok = token(defender, 200, 300, 90), cycleTok = token(cycle, 250, 300, 0);
  await startFight([defender], [cycle]);

  await assert.rejects(command("meleeAttack", defender, {itemId: setPike.id, targetUuid: cycleTok.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /moving or charging/);
  cycle.system.speed = 40; await command("skipMovement", cycle);
  await assert.rejects(command("meleeAttack", defender, {itemId: setPike.id, targetUuid: cycleTok.uuid, mode: "blade", pikeMode: "setCharge"}), /people and tires only/);
  defTok.x = 250; defTok.y = 250;
  await assert.rejects(command("meleeAttack", defender, {itemId: setPike.id, targetUuid: cycleTok.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /only from the side/);
  defTok.x = 200; defTok.y = 300;

  fixedRolls({"2d6": 12});
  assert.match(await command("meleeAttack", defender, {itemId: setPike.id, targetUuid: cycleTok.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /pike set vs\. charge.*vs 7; hit.*2d6 \[6, 6\] = 12/);
  await command("next"); assert.equal(biker.system.bodyArmor.value, 8);

  await command("end");
  const lance = await give(biker, "pike");
  defender.system.bodyArmor = {value: 30, max: 30}; cycle.system.speed = 50;
  await startFight([defender], [cycle]);

  const owner = {id: "owner", isGM: false}, s = encounter();
  await assert.rejects(execute({action: "meleeAttack", actorUuid: biker.uuid, payload: {phase: `${s.id}:${s.turn}:${s.phase}`, itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge", collisionSpeed: 75}}, owner), /Only the GM/);
  cycle.system.design.windShell = true; cycle.system.doors = {shell: false};
  await assert.rejects(command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge"}), /wind shell/);
  cycle.system.design.windShell = false;
  cycleTok.rotation = 90;
  await assert.rejects(command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge"}), /behind the vehicle/);
  cycleTok.rotation = 0;

  fixedRolls({"2d6": 11});
  assert.match(await command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 50 mph.*vs 8; hit/);
  assert.equal(lance.system.durability.value, 1);
  for (let i = 0; i < 5; i++) { await command("next"); if (i < 4) await command("skipMovement", cycle); }
  assert.equal(defender.system.bodyArmor.value, 19);

  cycle.system.speed = 75; await command("skipMovement", cycle);
  fixedRolls({"2d6": 12, "3d6": 15});
  assert.match(await command("meleeAttack", biker, {itemId: lance.id, targetUuid: defTok.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 75 mph.*15 damage queued.*Pike broke at 75 mph collision speed/);
  assert.equal(lance.system.durability.value, 0);

  // Closed car refuses mounted pike charge; opening the side door allows it.
  resetGameplay(); allowBook();
  const carPilot = makeActor("CarPilot", [{key: "handgunner", level: 2}]), targetPed = driver("TargetPed");
  targetPed.system.bodyArmor = {value: 20, max: 20};
  const sedan = vehicle("Sedan", carPilot); sedan.system.speed = 50;
  game.actors.push(carPilot, targetPed, sedan); await command("build", sedan);
  const carPike = await give(carPilot, "pike");
  carPilot.system.onFoot = false; carPilot.system.seatedVehicle = sedan.uuid;
  token(sedan, 250, 300, 0); const pedT = token(targetPed, 200, 300, 90);
  await startFight([targetPed], [sedan]);
  await assert.rejects(command("meleeAttack", carPilot, {itemId: carPike.id, targetUuid: pedT.uuid, mode: "blade", pikeMode: "charge"}), /open side door/);
  sedan.system.doors = {left: true};
  fixedRolls({"2d6": 11});
  assert.match(await command("meleeAttack", carPilot, {itemId: carPike.id, targetUuid: pedT.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 50 mph.*vs 8; hit/);
});

test("bricks: $5, 1 GE, 5\" range on foot and from vehicle, 8+ for 1d6-4, disposable", async () => {
  allowBook();
  const thrower = makeActor("Thrower", [{key: "handgunner", level: 2}], 100), victim = driver("Victim");
  victim.system.bodyArmor = {value: 10, max: 10}; game.actors.push(thrower, victim);
  const brick = await give(thrower, "bricks", "buyPersonal");
  assert.deepEqual([brick.system.cost, brick.system.ge, brick.system.maxRange, brick.system.disposable], [5, 1, 5, true]);

  token(thrower, 100, 300, 90); const vTok = token(victim, 700, 300, 270);
  await startFight([thrower, victim]);
  await assert.rejects(command("personalAttack", thrower, {itemId: brick.id, targetUuid: vTok.uuid}), /maximum range of 5 inches/);
  vTok.x = 400; fixedRolls({"2d6": 11, "1d6-4": 6});
  assert.match(await command("personalAttack", thrower, {itemId: brick.id, targetUuid: vTok.uuid}), /vs 8: hit.*2 damage queued/);
  assert.equal(brick.system.ammunition.value, 0);
  await command("next"); assert.equal(victim.system.bodyArmor.value, 8);

  resetGameplay(); allowBook();
  const rider = makeActor("Rider", [{key: "handgunner", level: 2}], 100), car = vehicle("BrickCar", rider), ped = driver("FarTarget");
  game.actors.push(rider, car, ped); await command("build", car);
  const vBrick = await give(rider, "bricks");
  rider.system.onFoot = false; rider.system.seatedVehicle = car.uuid;
  token(car, 100, 300, 0); const farTok = token(ped, 700, 300, 270);
  await startFight([ped], [car]);
  await assert.rejects(command("personalAttack", rider, {itemId: vBrick.id, targetUuid: farTok.uuid, firingSide: "right"}), /maximum range of 5 inches/);
});

test("fire bomb: impact 3/4\" burning square, 1d6 ped / half veh, +4 fire vs engine or fuel tank", async () => {
  allowBook(true);
  const thrower = makeActor("Thrower", [], 100), near = driver("NearPed"), far = driver("FarPed"), pilot = driver("Pilot"), car = vehicle("GasCar", pilot);
  car.system.design.plant = "gas100"; car.system.armor.front = {value: 1, max: 1, metal: 0, metalMax: 0};
  near.system.bodyArmor = {value: 10, max: 10}; far.system.bodyArmor = {value: 10, max: 10};
  game.actors.push(thrower, near, far, pilot, car);
  await car.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]); await command("build", car);
  const bomb = await give(thrower, "fireBomb", "buyPersonal", {impactFuse: true});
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
  game.actors.push(t2, p2, heavy); await command("build", heavy);
  const fb2 = await give(t2, "fireBomb");
  token(t2, 100, 300, 90); token(heavy, 275, 300, 0);
  await startFight([t2], [heavy]);
  await command("throwGrenade", t2, {itemId: fb2.id, x: 3, y: 3});
  fixedRolls({"2d6": 12, "1d6": 6, "1d2": 1, "1d3": 1});
  for (let i = 0; i < 6; i++) await command("next");
  assert.deepEqual([heavy.system.armor.front.value, (heavy.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4)], [17, false]);

  resetGameplay(); allowBook(true);
  const g3 = driver("Gunner3"), gas3 = vehicle("DropGasCar", g3);
  g3.system.bodyArmor = {value: 10, max: 10};
  gas3.system.design.plant = "gas100"; game.actors.push(g3, gas3);
  await gas3.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]); await command("build", gas3);
  const fb3 = await give(g3, "fireBomb"), fbMiss = await give(g3, "fireBomb");
  g3.system.onFoot = false; g3.system.seatedVehicle = gas3.uuid; token(gas3, 275, 300, 0);
  await startFight([], [gas3]);
  // Roll 8 vs to-hit 9 scatters (does not land exact); roll 2 drops inside for 1d6 ped / half veh + 4 fire.
  await command("throwGrenade", g3, {itemId: fbMiss.id, x: 4, y: 3.5, firingSide: "right"});
  fixedRolls({"2d6": 8, "1d6": 1, "1d2": 1, "1d3": 1});
  let missDet = ""; for (let i = 0; i < 5; i++) missDet = await command("next");
  assert.match(missDet, /vs 9; direction/);
  await command("throwGrenade", g3, {itemId: fb3.id, x: 5, y: 3, firingSide: "right"});
  fixedRolls({"2d6": 2, "1d6": 6, "1d2": 1, "1d3": 1});
  let insideDet = ""; for (let i = 0; i < 5; i++) insideDet = await command("next");
  assert.match(insideDet, /3 to every interior component queued/);
  await command("next");
  assert.equal(g3.system.bodyArmor.value, 4);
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
