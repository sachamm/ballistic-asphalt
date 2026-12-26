// SPDX-License-Identifier: GPL-3.0-only
// Dueltrack (1986), p. 16: low-tech personal weapons (#27 Track B Pack 4).
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalTerms} from "../module/data/also-called.mjs";
import {PUBLICATIONS, publicationSettingKey, sourceOf} from "../module/rules/publications.mjs";
import {singleShotReloadSpec, lowTechSpareSpec, avCrossbowCarryBulk, avCrossbowRangeModifier, pikeAttackProfile, pikeCollisionSpeed, fireBombInArea, fireBombDamage} from "../module/rules/dueltrack-weapons.mjs";
import {personalClip, personalLoad, personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {tripodCarryBulk} from "../module/rules/personal-tripods.mjs";
import {tripodReloadable, personalReloadBlocker} from "../module/rules/personal-readiness.mjs";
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
const allow = (all = false) => { const g = game.settings.get; game.settings.get = (s, k) => (all ? Object.keys(PUBLICATIONS).some(id => k === publicationSettingKey(id)) : k === publicationSettingKey(BOOK)) || g(s, k); };
const funded = (n, skills = [], funds = 500) => { const a = driver(n); a.system.campaign = {general: 0, fundsBase: funds, ledger: {}, ledgerVersion: 1, prestige: 0, months: 0, skillPoints: [], skills, log: []}; return a; };
const ped = (a, x, y, r = 0) => Object.assign(token(a, x, y, r), {width: 0.25, height: 0.25});
const give = async (a, preset, act = "setupPersonal", extra = {}) => { await command(act, a, {preset, ...extra}); return a.items.at(-1); };
const clip = async (a, itemId) => { await command("buyPersonalClip", a, {itemId}); return a.items.at(-1); };
const seat = (a, v) => { a.system.onFoot = false; a.system.seatedVehicle = v.uuid; };
const fight = async (ps = [], vs = []) => { canvas.scene = scene; await command("start"); for (const p of ps) await command("pedestrianPace", p, {pace: "stationary"}); for (const v of vs) await command("skipMovement", v); };
const rolls = map => { globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { const m = /^(\d+)d6([+-]\d+)?$/.exec(this.formula); if (m) { const c = +m[1], mod = +(m[2] ?? 0), raw = map[this.formula] ?? map[`${c}d6`] ?? map.default ?? 4, e = Math.max(1, Math.min(6, Math.floor(raw / c))), d = Array.from({length: c}, (_, i) => i === c - 1 ? Math.max(1, Math.min(6, raw - e * (c - 1))) : e); this.dice = [{results: d.map(r => ({result: r, active: true}))}]; this.total = d.reduce((a, b) => a + b, 0) + mod; } else { const v = map[this.formula] ?? map.default ?? 4; this.total = v; this.dice = [{results: [{result: Math.max(1, Math.min(6, v)), active: true}]}]; } return this; } }; };

beforeEach(resetGameplay);
resetGameplay();
foundry.applications ??= {api: {HandlebarsApplicationMixin: B => B}, sheets: {ActorSheetV2: class {}, ItemSheetV2: class {}}};
const {personalEquipmentRows} = await import("../module/sheets/record-sheet.mjs");

test("presets, search terms, and publication gating", async () => {
  for (const [k, vals] of Object.entries({bow: [50, 2, 7, "1d6-2", 1, 2, 52], crossbow: [75, 3, 6, "1d6-3", 1, 2, 77], avCrossbow: [100, 6, 7, "2d6", 1, 5, 105], pike: [80, 3, 8, "1d6-3", 0, 0, 80], bricks: [5, 1, 8, "1d6-4", 1, 0, 5]})) {
    const p = PERSONAL_PRESETS[k];
    assert.deepEqual([sourceOf(p), p.system.cost, p.system.ge, p.system.toHit, p.system.damage, p.system.ammunition.max, p.system.ammoCost, personalLoadedPrice(p)], [{publication: BOOK, page: 16}, ...vals], k);
  }
  const fb = PERSONAL_PRESETS.fireBomb;
  assert.deepEqual([sourceOf(fb), fb.system.cost, fb.system.ge, fb.system.grenadeType, fb.system.grenadeFuse, Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES, "fireBomb")], [{publication: BOOK, page: 16}, 25, 1, "fireBomb", "impact", false]);
  assert.ok(personalTerms("avCrossbow", PERSONAL_PRESETS.avCrossbow).includes("AV crossbow"));
  const b = driver("Buyer"); game.actors.push(b);
  for (const k of ["bow", "crossbow", "avCrossbow", "pike", "bricks", "fireBomb"]) await assert.rejects(command("setupPersonal", b, {preset: k}), /Dueltrack \(1986\), which this world does not allow/, k);
});

test("pure rules: reloads, spares, AV crossbow, pike, fire bomb", () => {
  assert.deepEqual([singleShotReloadSpec("bow"), singleShotReloadSpec("crossbow"), singleShotReloadSpec("avCrossbow"), singleShotReloadSpec("avCrossbow", {helper: true})], [
    {singleShot: true, helperAllowed: false, phases: 5, noun: "bow"}, {singleShot: true, helperAllowed: false, phases: 10, noun: "crossbow"},
    {singleShot: true, helperAllowed: true, phases: 20, noun: "anti-vehicle crossbow", requiresDeployed: true}, {singleShot: true, helperAllowed: true, phases: 10, noun: "anti-vehicle crossbow", requiresDeployed: true}
  ]);
  assert.deepEqual(["bow", "crossbow", "avCrossbow"].map(lowTechSpareSpec), [{name: "Spare arrow", cost: 2, ge: 0.1, perGe: 10}, {name: "Spare crossbow bolt", cost: 2, ge: 0.1, perGe: 10}, {name: "Spare anti-vehicle crossbow bolt", cost: 5, ge: 0.2, perGe: 5}]);
  const [a, b, av] = ["bow", "crossbow", "avCrossbow"].map(k => personalClip(k));
  assert.deepEqual([a, b, av].map(c => [c.system.cost, c.system.ge, c.system.kind]), [[2, 0.1, "personalShell"], [2, 0.1, "personalShell"], [5, 0.2, "personalShell"]]);
  assert.throws(() => personalClip("bow", "extended"), /no extended clip/);
  assert.throws(() => personalClip("bricks"), /disposable/);
  assert.throws(() => boxMagazineSpec("bow"), /hand-weapon magazines/);
  assert.equal(canFitLaserScope(PERSONAL_PRESETS.bricks), false);
  assert.equal(personalLoad([{id: "xb", ...structuredClone(PERSONAL_PRESETS.crossbow)}, ...Array.from({length: 30}, (_, i) => ({id: `b${i}`, ...structuredClone(b)}))]), 6);
  assert.deepEqual([avCrossbowCarryBulk({wearMode: "carried", carriers: 1}), avCrossbowCarryBulk({wearMode: "carried", carriers: 2}), avCrossbowCarryBulk({wearMode: "laidDown"}), tripodCarryBulk(PERSONAL_PRESETS.avCrossbow), tripodReloadable(PERSONAL_PRESETS.avCrossbow)], [6, 3, 0, 6, false]);
  assert.deepEqual([0.5, 3.99, 4, 7.99, 8, 11.99, 12, 16].map(avCrossbowRangeModifier), [4, 4, 0, 0, -1, -1, -2, -3]);
  assert.deepEqual([bladeReachSquares(PERSONAL_PRESETS.pike), meleeAdjacent({x: 0, y: 0}, {x: 0.5, y: 0}, {squares: 2}), meleeAdjacent({x: 0, y: 0}, {x: 0.75, y: 0}, {squares: 2}), meleeAdjacent({x: 0, y: 0}, {x: 0.5, y: 0}, {squares: 1})], [2, true, false, false]);
  assert.deepEqual([pikeAttackProfile({mode: "standard"}), pikeAttackProfile({mode: "setCharge"})], [{mode: "standard", toHit: 8, damage: "1d6-3", reachSquares: 2, breaksOnHit: false, mounted: false}, {mode: "setCharge", toHit: 7, damage: "2d6", reachSquares: 2, breaksOnHit: false, mounted: false}]);
  assert.equal(pikeAttackProfile({mode: "charge", collisionSpeed: 20}).damage, "1d6-3");
  assert.deepEqual([25, 50, 55, 75, 120].map(s => { const p = pikeAttackProfile({mode: "charge", collisionSpeed: s}); return [p.damage, p.breaksOnHit]; }), [["1d6", false], ["2d6", false], ["2d6", true], ["3d6", true], ["3d6", true]]);
  assert.deepEqual([pikeCollisionSpeed({attackerSpeed: 40, targetSpeed: 30, approaching: true}), pikeCollisionSpeed({attackerSpeed: 50, targetSpeed: 20, overtaking: true})], [70, 30]);
  assert.deepEqual([fireBombInArea({x: 3, y: 3}, {x: 3, y: 3}), fireBombInArea({x: 3, y: 3}, {x: 3.25, y: 3.25}), fireBombInArea({x: 3, y: 3}, {x: 3.5, y: 3}), fireBombDamage(5, "person"), fireBombDamage(5, "vehicle"), fireBombDamage(5, "tire")], [true, true, false, 5, 2, 2]);
});

test("bow (1-turn) and crossbow (2-turn) fire and reload", async () => {
  allow();
  const ar = funded("Archer", [{key: "handgunner", level: 2}]), v = driver("Victim"), h = driver("Helper");
  v.system.bodyArmor = {value: 20, max: 20}; game.actors.push(ar, v, h);
  const bow = await give(ar, "bow"), arrow = await clip(ar, bow.id), xb = await give(ar, "crossbow"), bolt = await clip(ar, xb.id);
  assert.deepEqual([arrow.system.cost, arrow.system.ge, bolt.system.cost, bolt.system.ge, personalLoad(ar.items.contents)], [2, 0.1, 2, 0.1, 5.2]);
  await bolt.update({"system.quantity": 3}); assert.equal(personalLoad(ar.items.contents), 5.4);
  token(ar, 200, 300, 90); const tt = token(v, 400, 300, 270); token(h, 200, 325, 0);
  await fight([ar, v, h]);
  rolls({"2d6": 10, "1d6-2": 6});
  assert.match(await command("personalAttack", ar, {itemId: bow.id, targetUuid: tt.uuid}), /vs 7: hit.*4 damage queued/);
  await phases(5); assert.equal(v.system.bodyArmor.value, 16);
  await assert.rejects(command("reloadPersonal", ar, {itemId: bow.id, clipId: arrow.id, person: h.id}), /only the bazooka reload/);
  assert.match(await command("reloadPersonal", ar, {itemId: bow.id, clipId: arrow.id}), /completes in 5 phases/);
  await phases(4); assert.equal(bow.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([bow.system.ammunition.value, ar.items.get(arrow.id)], [1, undefined]);
  rolls({"2d6": 9, "1d6-3": 6});
  assert.match(await command("personalAttack", ar, {itemId: xb.id, targetUuid: tt.uuid}), /vs 6: hit.*3 damage queued/);
  await phases(5); assert.equal(v.system.bodyArmor.value, 13);
  assert.match(await command("reloadPersonal", ar, {itemId: xb.id, clipId: bolt.id}), /completes in 10 phases/);
  await phases(9); assert.equal(xb.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([xb.system.ammunition.value, ar.items.get(bolt.id)?.system.quantity], [1, 2]);
});

test("AV crossbow tripod deploy, shifted ranges, reloads, rows, and seated refusal", async () => {
  allow();
  const g = funded("Gunner"), h = driver("Loader"), p = driver("Pilot"), car = vehicle("Car", p);
  g.system.gunnery = 1; car.system.armor.front = {value: 30, max: 30, metal: 0, metalMax: 0};
  game.actors.push(g, h, p, car); await command("build", car);
  const avx = await give(g, "avCrossbow", "buyPersonal");
  assert.equal(personalLoad(g.items.contents), 6);
  token(g, 100, 300, 90); token(h, 100, 325, 0); const ct = token(car, 700, 300, 270);
  canvas.scene = scene; await command("changeTripod", g, {itemId: avx.id, mode: "laidDown"});
  assert.equal(personalLoad(g.items.contents), 0);
  const [b1, b2, b3] = [await clip(g, avx.id), await clip(g, avx.id), await clip(g, avx.id)];
  assert.deepEqual([b1.system.cost, b1.system.ge, personalLoad(g.items.contents)], [5, 0.2, 0.6]);
  await fight([g, h]);
  rolls({"2d6": 8, default: 5});
  const s1 = await command("fireTripod", g, {itemId: avx.id, targetUuid: ct.uuid, targetType: "body"});
  assert.match(s1, /"range":0/); assert.match(s1, /vs 7: hit.*8 damage queued/);
  await phases(5); assert.equal(car.system.armor.front.value, 22);
  await avx.update({"system.wearMode": "carried"});
  await assert.rejects(command("reloadPersonal", g, {itemId: avx.id, clipId: b1.id}), /Deploy the tripod weapon/);
  await avx.update({"system.wearMode": "laidDown"});
  assert.match(await command("reloadPersonal", g, {itemId: avx.id, clipId: b1.id, person: h.id}), /completes in 10 phases with Loader/);
  await phases(9); await avx.update({"system.wearMode": "carried"});
  assert.match(await command("next"), /reload cancelled; the tripod weapon is no longer deployed/);
  assert.equal(avx.system.ammunition.value, 0);
  await avx.update({"system.wearMode": "laidDown"});
  assert.match(await command("reloadPersonal", g, {itemId: avx.id, clipId: b1.id, person: h.id}), /completes in 10 phases with Loader/);
  await phases(9); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.equal(avx.system.ammunition.value, 1);
  ct.x = 400; rolls({"2d6": 6, default: 4});
  assert.match(await command("fireTripod", g, {itemId: avx.id, targetUuid: ct.uuid, targetType: "body"}), /"range":4/);
  await phases(5);
  assert.match(await command("reloadPersonal", g, {itemId: avx.id, clipId: b2.id}), /completes in 20 phases/);
  await phases(19); assert.equal(avx.system.ammunition.value, 0);
  await command("next"); assert.deepEqual([avx.system.ammunition.value, Boolean(g.items.get(b3.id))], [1, true]);

  const rows = personalEquipmentRows(g, {id: "s1", state: encounter(), actors: game.actors});
  const avRow = rows.find(r => r.id === avx.id), bRow = rows.find(r => r.id === b3.id);
  assert.deepEqual([avRow.weapon, avRow.reloadable, avRow.clipsOffered, avRow.refillable, bRow.weapon, bRow.reloadable, bRow.clipsOffered], [false, true, true, true, false, false, false]);

  resetGameplay(); allow();
  const sg = funded("SG"), sh = driver("SH"), sp = driver("SP"), sc = vehicle("Van", sp);
  sc.system.crew = [{actorId: sp.id, role: "driver"}, {actorId: sg.id, role: "passenger"}, {actorId: sh.id, role: "passenger"}];
  game.actors.push(sg, sh, sp, sc); await command("build", sc);
  const sAvx = await give(sg, "avCrossbow");
  await sAvx.update({"system.wearMode": "laidDown", "system.ammunition.value": 0});
  const sBolt = await clip(sg, sAvx.id);
  await sAvx.update({"system.wearMode": "carried"});
  seat(sg, sc); seat(sh, sc); token(sc, 200, 300, 0); await fight([], [sc]);
  assert.match(personalReloadBlocker({person: sg, weapon: sAvx, spares: [sBolt], state: encounter(), actors: game.actors})?.reason ?? "", /Deploy the tripod weapon/);
  await assert.rejects(command("reloadPersonal", sg, {itemId: sAvx.id, clipId: sBolt.id, person: sh.id}), /Deploy the tripod weapon/);
});

test("pike: 2-square reach, set vs charge, mounted charge (exposure, GM override, reversing, breakage)", async () => {
  allow();
  const pm = driver("Pikeman"), v = driver("Victim"); v.system.bodyArmor = {value: 20, max: 20};
  game.actors.push(pm, v); const pike = await give(pm, "pike");
  ped(pm, 200, 300, 90); const vt = ped(v, 250, 300, 270); await fight([pm, v]);
  await assert.rejects(command("meleeAttack", pm, {itemId: pike.id, targetUuid: vt.uuid, mode: "blade", pikeMode: "setCharge"}), /moving or charging/);
  rolls({"2d6": 11, "1d6": 5});
  assert.match(await command("meleeAttack", pm, {itemId: pike.id, targetUuid: vt.uuid, mode: "blade"}), /vs 8; hit.*2 damage queued/);
  await phases(5); assert.equal(v.system.bodyArmor.value, 18);
  vt.x = 275; await assert.rejects(command("meleeAttack", pm, {itemId: pike.id, targetUuid: vt.uuid, mode: "blade"}), /within 2 squares/);

  resetGameplay(); allow();
  const d = funded("Def", [{key: "handgunner", level: 2}]), bk = funded("Biker", [{key: "handgunner", level: 2}]);
  bk.system.bodyArmor = {value: 20, max: 20};
  const cy = vehicle("Cycle", bk); Object.assign(cy.system.design, {body: "cycleHeavy", wheels: 2, plant: "cycle3"});
  cy.system.armor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(s => { const n = s === "front" || s === "rear" ? 10 : 0; return [s, {value: n, max: n, metal: 0, metalMax: 0}]; }));
  game.actors.push(d, bk, cy); await command("build", cy);
  const sp = await give(d, "pike"); seat(bk, cy); cy.system.speed = 0;
  const dt = token(d, 200, 300, 90), ct = token(cy, 250, 300, 0); await fight([d], [cy]);
  await assert.rejects(command("meleeAttack", d, {itemId: sp.id, targetUuid: ct.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /moving or charging/);
  cy.system.speed = 40; await command("skipMovement", cy);
  await assert.rejects(command("meleeAttack", d, {itemId: sp.id, targetUuid: ct.uuid, mode: "blade", pikeMode: "setCharge"}), /people and tires only/);
  dt.x = 250; dt.y = 250; await assert.rejects(command("meleeAttack", d, {itemId: sp.id, targetUuid: ct.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /only from the side/);
  dt.x = 200; dt.y = 300; rolls({"2d6": 12});
  assert.match(await command("meleeAttack", d, {itemId: sp.id, targetUuid: ct.uuid, mode: "blade", targetType: "rider", pikeMode: "setCharge"}), /pike set vs\. charge.*vs 7; hit.*2d6 \[6, 6\] = 12/);
  await command("next"); assert.equal(bk.system.bodyArmor.value, 8);

  await command("end"); const ln = await give(bk, "pike"); d.system.bodyArmor = {value: 30, max: 30}; cy.system.speed = 50;
  const pax = funded("CyclePax", [{key: "handgunner", level: 2}]);
  game.actors.push(pax); const paxPike = await give(pax, "pike");
  cy.system.crew = [{actorId: bk.id, role: "driver"}, {actorId: pax.id, role: "passenger"}]; seat(pax, cy);
  await fight([d], [cy]); const s = encounter();
  await assert.rejects(execute({action: "meleeAttack", actorUuid: bk.uuid, payload: {phase: `${s.id}:${s.turn}:${s.phase}`, itemId: ln.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge", collisionSpeed: 75}}, {id: "owner", isGM: false}), /Only the GM/);
  cy.system.design.windShell = true; cy.system.doors = {shell: false};
  await assert.rejects(command("meleeAttack", bk, {itemId: ln.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /wind shell/);
  await assert.rejects(command("meleeAttack", pax, {itemId: paxPike.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /wind shell/);
  cy.system.design.windShell = false; ct.rotation = 90;
  await assert.rejects(command("meleeAttack", bk, {itemId: ln.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /behind the vehicle/);
  ct.rotation = 0; rolls({"2d6": 11});
  assert.match(await command("meleeAttack", pax, {itemId: paxPike.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 50 mph.*vs 8; hit/);
  assert.match(await command("meleeAttack", bk, {itemId: ln.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 50 mph.*vs 8; hit/);
  assert.equal(ln.system.durability.value, 1);
  for (let i = 0; i < 5; i++) { await command("next"); if (i < 4) await command("skipMovement", cy); }
  assert.equal(d.system.bodyArmor.value, 8);
  cy.system.speed = 75; await command("skipMovement", cy); rolls({"2d6": 12, "3d6": 15});
  assert.match(await command("meleeAttack", bk, {itemId: ln.id, targetUuid: dt.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 75 mph.*15 damage queued.*Pike broke at 75 mph collision speed/);
  assert.equal(ln.system.durability.value, 0);

  resetGameplay(); allow();
  const cp = funded("CP", [{key: "handgunner", level: 2}]), tp = driver("TP"), sed = vehicle("Sedan", cp);
  tp.system.bodyArmor = {value: 20, max: 20}; sed.system.speed = 50;
  game.actors.push(cp, tp, sed); await command("build", sed);
  const cPike = await give(cp, "pike"); seat(cp, sed); token(sed, 250, 300, 0); const pt = token(tp, 200, 300, 90);
  await fight([tp], [sed]);
  await assert.rejects(command("meleeAttack", cp, {itemId: cPike.id, targetUuid: pt.uuid, mode: "blade", pikeMode: "charge"}), /open side door/);
  sed.system.doors = {left: true}; rolls({"2d6": 11});
  assert.match(await command("meleeAttack", cp, {itemId: cPike.id, targetUuid: pt.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 50 mph.*vs 8; hit/);

  resetGameplay(); allow();
  const rp = funded("RP", [{key: "handgunner", level: 2}]), bd = driver("BD"), fc = vehicle("FC", rp), bc = vehicle("BC", bd);
  fc.system.speed = 40; fc.system.doors = {left: true}; bc.system.speed = -30;
  game.actors.push(rp, bd, fc, bc); await command("build", fc); await command("build", bc);
  const rPike = await give(rp, "pike"); seat(rp, fc); token(fc, 250, 300, 0); const bt = token(bc, 190, 300, 0);
  await fight([], [fc, bc]); rolls({"2d6": 12});
  assert.match(await command("meleeAttack", rp, {itemId: rPike.id, targetUuid: bt.uuid, mode: "blade", pikeMode: "charge"}), /mounted pike charge at 70 mph.*2d6.*Pike broke at 70 mph collision speed/);
  assert.equal(rPike.system.durability.value, 0);
});

test("bricks: $5, 1 GE, 5\" range on foot and from vehicle, 8+ for 1d6-4, disposable", async () => {
  allow();
  const th = funded("Thrower", [{key: "handgunner", level: 2}], 100), v = driver("Victim");
  v.system.bodyArmor = {value: 10, max: 10}; game.actors.push(th, v);
  const br = await give(th, "bricks", "buyPersonal");
  assert.deepEqual([br.system.cost, br.system.ge, br.system.maxRange, br.system.disposable], [5, 1, 5, true]);
  token(th, 100, 300, 90); const vt = token(v, 700, 300, 270); await fight([th, v]);
  await assert.rejects(command("personalAttack", th, {itemId: br.id, targetUuid: vt.uuid}), /maximum range of 5 inches/);
  vt.x = 400; rolls({"2d6": 11, "1d6-4": 6});
  assert.match(await command("personalAttack", th, {itemId: br.id, targetUuid: vt.uuid}), /vs 8: hit.*2 damage queued/);
  assert.equal(br.system.ammunition.value, 0); await command("next"); assert.equal(v.system.bodyArmor.value, 8);

  resetGameplay(); allow();
  const r = funded("Rider", [{key: "handgunner", level: 2}], 100), car = vehicle("BC", r), p = driver("Far");
  game.actors.push(r, car, p); await command("build", car);
  const vb = await give(r, "bricks"); seat(r, car); token(car, 100, 300, 0); const ft = token(p, 700, 300, 270);
  await fight([p], [car]);
  await assert.rejects(command("personalAttack", r, {itemId: vb.id, targetUuid: ft.uuid, firingSide: "right"}), /maximum range of 5 inches/);
});

test("fire bomb: to-hit 9, 3/4\" burning square, 1d6 ped / half veh, +4 fire vs engine/tank", async () => {
  allow(true);
  const th = funded("Thrower", [], 100), near = driver("Near"), far = driver("Far"), pilot = driver("Pilot"), car = vehicle("GasCar", pilot);
  car.system.design.plant = "gas100"; car.system.armor.front = {value: 1, max: 1, metal: 0, metalMax: 0};
  near.system.bodyArmor = {value: 10, max: 10}; far.system.bodyArmor = {value: 10, max: 10};
  game.actors.push(th, near, far, pilot, car);
  await car.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]); await command("build", car);
  const bomb = await give(th, "fireBomb", "buyPersonal", {impactFuse: true});
  assert.deepEqual([bomb.system.cost, bomb.system.grenadeFuse], [25, "impact"]);
  ped(th, 287.5, 100, 180); ped(near, 312.5, 275, 0); ped(far, 350, 275, 0); token(car, 275, 300, 0);
  await fight([th, near, far], [car]);
  await assert.rejects(command("setGrenadeTimer", th, {itemId: bomb.id, delay: 2}), /impact fuse replaces the timer/i);
  await command("throwGrenade", th, {itemId: bomb.id, x: 3, y: 3}); rolls({"2d6": 12, "1d6": 6, "1d2": 1, "1d3": 1});
  let det = ""; for (let i = 0; i < 5; i++) det = await command("next");
  assert.match(det, /fire bomb:.*burning 0\.75-inch square placed/i);
  const f = scene.drawings.contents.find(d => d.flags?.["ballistic-asphalt"]?.hazard?.kind === "burningOil");
  assert.deepEqual([Boolean(f), f?.shape.width, f?.shape.height], [true, 75, 75]);
  await command("next");
  assert.deepEqual([near.system.bodyArmor.value, far.system.bodyArmor.value, car.system.armor.front.value, (car.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4)], [4, 10, 0, true]);

  resetGameplay(); allow(true);
  const t2 = driver("T2"), p2 = driver("P2"), hv = vehicle("Heavy", p2); hv.system.armor.front = {value: 20, max: 20, metal: 0, metalMax: 0};
  const farR = driver("FarR"), farC = vehicle("FarCycle", farR), nearR = driver("NearR"), nearC = vehicle("NearCycle", nearR);
  nearR.system.bodyArmor = {value: 20, max: 20};
  for (const c of [farC, nearC]) { Object.assign(c.system.design, {body: "cycleHeavy", wheels: 2, plant: "cycle3"}); c.system.armor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(s => { const n = s === "front" || s === "rear" ? 10 : 0; return [s, {value: n, max: n, metal: 0, metalMax: 0}]; })); }
  game.actors.push(t2, p2, hv, farR, farC, nearR, nearC); await command("build", hv); await command("build", farC); await command("build", nearC);
  const fb2 = await give(t2, "fireBomb"); seat(farR, farC); seat(nearR, nearC);
  ped(t2, 287.5, 100, 180); token(hv, 275, 300, 0); token(farC, 800, 300, 0); Object.assign(token(nearC, 325, 250, 270), {width: 0.25, height: 0.5});
  await fight([t2], [hv, farC, nearC]);
  await command("throwGrenade", t2, {itemId: fb2.id, x: 3, y: 3}); rolls({"2d6": 12, "1d6": 6, "1d2": 1, "1d3": 1});
  for (let i = 0; i < 6; i++) await command("next");
  assert.deepEqual([hv.system.armor.front.value, (hv.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4), farC.system.armor.front.value, nearC.system.armor.front.value, nearR.system.bodyArmor.value], [17, false, 10, 7, 20]);

  resetGameplay(); allow(true);
  const g3 = driver("G3"), gas3 = vehicle("DropCar", g3); g3.system.bodyArmor = {value: 10, max: 10}; gas3.system.design.plant = "gas100";
  game.actors.push(g3, gas3); await gas3.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]); await command("build", gas3);
  const fb3 = await give(g3, "fireBomb"), fbMiss = await give(g3, "fireBomb"); seat(g3, gas3); token(gas3, 275, 300, 0); await fight([], [gas3]);
  await command("throwGrenade", g3, {itemId: fbMiss.id, x: 4, y: 3.5, firingSide: "right"}); rolls({"2d6": 8, "1d6": 1, "1d2": 1, "1d3": 1});
  let miss = ""; for (let i = 0; i < 5; i++) miss = await command("next");
  assert.match(miss, /vs 9; direction/);
  await command("throwGrenade", g3, {itemId: fb3.id, x: 5, y: 3, firingSide: "right"}); rolls({"2d6": 2, "1d6": 6, "1d2": 1, "1d3": 1});
  let ins = ""; for (let i = 0; i < 5; i++) ins = await command("next");
  assert.match(ins, /3 to every interior component queued/);
  await command("next");
  assert.deepEqual([g3.system.bodyArmor.value, (gas3.system.turnState.fireEffects ?? []).some(e => e.modifier >= 4)], [4, true]);
});

test("schema round-trip and template wiring", async () => {
  for (const k of ["bow", "crossbow", "avCrossbow", "pike", "bricks"]) assert.equal((await reopened("weapon", PERSONAL_PRESETS[k].system)).personalProfile, k);
  const fb = await reopened("component", PERSONAL_PRESETS.fireBomb.system);
  assert.deepEqual([fb.grenadeType, fb.grenadeFuse], ["fireBomb", "impact"]);
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const m of ['data-input="meleePikeMode"', '{{#if gm}}<label>Charge collision speed (mph, optional)<input type="number" min="0" max="600" step="2.5" data-input="meleeCollisionSpeed"']) assert.ok(hbs.includes(m), m);
});
