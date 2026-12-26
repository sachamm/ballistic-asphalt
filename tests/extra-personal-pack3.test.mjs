// SPDX-License-Identifier: GPL-3.0-only
// #27 Track B Pack 3: homing beacon (2036 p. 33), tripod WGM (2038 p. 37), pedestrian discharger mount (CfH p. 141).
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PUBLICATIONS, publicationSettingKey, sourceOf} from "../module/rules/publications.mjs";
import {LIMPET_BEACON_SOURCE, LIMPET_BEACON_KIND, LIMPET_BEACON_COST, LIMPET_BEACON_GE, LIMPET_BEACON_BONUS, LIMPET_BEACON_REACH, LIMPET_BEACON_DIVERT_ROLL, limpetBeaconItem, limpetBeaconDiverts, pointToSegmentApproach, limpetBeaconsOnPath, vehicleHasActiveLimpetBeacon, limpetBeaconToHitBonus} from "../module/rules/limpet-beacon.mjs";
import {guidedAttack} from "../module/rules/laser-guidance.mjs";
import {packable, vestSlot} from "../module/rules/personal-storage.mjs";
import {personalLoad, personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {TWGM_SOURCE, TWGM_PROFILE, TWGM_RELOAD_PROFILE, TWGM_COST, TWGM_GE, TWGM_TO_HIT, TWGM_DAMAGE, TWGM_CPS, TWGM_RELOAD_GE, tripodWireMissileItem, tripodWireMissileReloadItem, tripodMagazineMatches, tripodMagazine, tripodCarryBulk} from "../module/rules/personal-tripods.mjs";
import {PEDESTRIAN_DISCHARGER_SOURCE, PEDESTRIAN_DISCHARGER_KIND, PEDESTRIAN_DISCHARGER_MOUNT_COST, PEDESTRIAN_DISCHARGER_GE, PEDESTRIAN_DISCHARGER_SETUP_PHASES, pedestrianDischargerItem, eligiblePedestrianDischargers, pedestrianDischargerSpec, pedestrianDischargerItemData, pedestrianDischargerBulk, remoteDetonatorRequired, remoteDetonatorRoll, remoteDetonatorRetryBlocked} from "../module/rules/pedestrian-dischargers.mjs";
import {tripodRowContext} from "../module/sheets/tripod-controls.mjs";
import {reopened} from "./support/data-model.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, scene, command, phases} from "./support/gameplay-fixture.mjs";

const allow = (ids = Object.keys(PUBLICATIONS)) => { const s = new Set(ids), g = game.settings.get; game.settings.get = (sc, k) => [...s].some(id => k === publicationSettingKey(id)) || g(sc, k); };
const setBeacons = async list => { const st = encounter(); st.limpetBeacons = list; await game.settings.set("ballistic-asphalt", "encounter", st); };
const stop = async (...a) => { for (const x of a) await command("pedestrianPace", x, {pace: "stationary"}); };
const mkCar = async (name, x, y, rot = 0, presets = []) => {
  const p = driver(`P_${name}`), c = vehicle(name, p); game.actors.push(p, c);
  for (const pr of presets) { await command("preset", c, {preset: pr}); c.items.at(-1).system.mount = "front"; }
  await command("build", c); return {p, c, tok: token(c, x, y, rot)};
};
function scriptDice({ones = [], twos = [], threes = [], fallback = 4} = {}) {
  const Base = Roll;
  globalThis.Roll = class extends Base {
    async evaluate() {
      const f = this.formula, pick = f === "1d6" && ones.length ? ones.shift() : f === "2d6" && twos.length ? twos.shift() : f === "3d6" && threes.length ? threes.shift() : null;
      const n = Number(/^(\d+)d6/.exec(f)?.[1] ?? 1);
      if (pick !== null) { const per = Math.max(1, Math.min(6, Math.floor(pick / n))), rem = pick - per * n; this.total = pick; this.dice = [{results: Array.from({length: n}, (_, i) => ({result: Math.min(6, per + (i ? 0 : rem)), active: true}))}]; return this; }
      await super.evaluate();
      if (fallback !== null) { this.total = n * fallback; this.dice = [{results: Array.from({length: n}, () => ({result: fallback, active: true}))}]; }
      return this;
    }
  };
}
beforeEach(resetGameplay);

test("homing beacon pure rules match 2036 Catalog p. 33", () => {
  const p = PERSONAL_PRESETS.limpetBeacon;
  assert.deepEqual([sourceOf(p), p.system.kind, p.system.cost, p.system.ge, p.system.durability.max, LIMPET_BEACON_BONUS, LIMPET_BEACON_REACH, LIMPET_BEACON_DIVERT_ROLL], [LIMPET_BEACON_SOURCE, LIMPET_BEACON_KIND, LIMPET_BEACON_COST, LIMPET_BEACON_GE, 1, 2, 4, 2]);
  assert.deepEqual([limpetBeaconItem(p), packable(p), vestSlot(p), ...[1, 2, 3, 6].map(limpetBeaconDiverts)], [true, true, "grenade", true, true, false, false]);
  assert.equal(guidedAttack({beam: true, dice: 2, bonus: 2}).hit, false);
  const b = guidedAttack({beam: true, dice: 3, bonus: 2});
  assert.deepEqual([b.hit, b.total, b.modifiers], [true, 5, {limpetBeacon: 2}]);
  const a = pointToSegmentApproach({x: 0, y: 0}, {x: 0, y: 10}, {x: 3.5, y: 4});
  assert.deepEqual([Number(a.distance.toFixed(3)), Number(a.along.toFixed(3))], [3.5, 0.4]);
  const list = [{id: "far", vehicleUuid: "A.f", active: true, point: {x: 4.1, y: 5}}, {id: "second", vehicleUuid: "A.b", active: true, point: {x: 2, y: 8}}, {id: "first", vehicleUuid: "A.a", active: true, point: {x: -3.9, y: 2}}, {id: "off", vehicleUuid: "A.o", active: false, point: {x: 0.5, y: 3}}, {id: "own", vehicleUuid: "A.own", active: true, point: {x: 0.5, y: 1}}];
  assert.deepEqual(limpetBeaconsOnPath({x: 0, y: 0}, {x: 0, y: 10}, list, {excludeVehicles: ["A.own"]}).map(x => x.id), ["first", "second"]);
  assert.deepEqual([vehicleHasActiveLimpetBeacon({limpetBeacons: [{vehicleUuid: "A.a", active: true, scene: "s"}]}, "A.a", {scene: "s"}), limpetBeaconToHitBonus({limpetBeacons: [{vehicleUuid: "A.a", active: false, scene: "s"}]}, "A.a", {scene: "s"})], [true, 0]);
});

test("homing beacon is gated, attaches by hand, toggles on/off, and gives +2 to RGM", async () => {
  const sap = driver("Sapper"); game.actors.push(sap);
  await assert.rejects(command("setupPersonal", sap, {preset: "limpetBeacon"}), /2036 Catalog Update.*does not allow/);
  allow();
  const s = await mkCar("Shooter", 400, 3000, 0, ["radarMissile"]), t = await mkCar("Target", 400, 500, 0);
  await command("setupPersonal", sap, {preset: "limpetBeacon"}); const item = sap.items.find(i => i.system.personalProfile === "limpetBeacon");
  const tok = token(sap, 400, 390, 180); canvas.scene = scene; await command("start"); await stop(sap);
  await assert.rejects(command("emplaceLimpetBeacon", sap, {itemId: item.id, targetVehicleUuid: t.c.uuid, side: "front"}), /within 1\/2 inch/i);
  tok.y = 480;
  assert.match(await command("emplaceLimpetBeacon", sap, {itemId: item.id, targetVehicleUuid: t.c.uuid, side: "front", active: false}), /switched off/);
  assert.deepEqual([item.system.charges.value, item.system.ge, limpetBeaconToHitBonus(encounter(), t.c.uuid, {scene: scene.id})], [0, 0, 0]);
  await phases(5);
  assert.match(await command("toggleLimpetBeacon", sap, {beaconId: encounter().limpetBeacons[0].id}), /switched.*on/);
  assert.equal(limpetBeaconToHitBonus(encounter(), t.c.uuid, {scene: scene.id}), 2);
  await command("attack", s.c, {itemId: s.c.items.find(i => i.type === "weapon").id, tokenUuid: s.tok.uuid, targetUuid: t.tok.uuid, person: s.p.id, side: "rear"});
  for (let i = 0; i < 6; i++) await phases(1);
  scriptDice({twos: [5], threes: [10]});
  assert.match(String(await phases(1)), /"limpetBeacon":2.*total 7 vs 7: hit|total 7 vs 7: hit.*"limpetBeacon":2/);
});

test("homing beacon diverts RGM within 4 inches (self-fire immune, chains, never returns) and ignores WGMs", async () => {
  allow();
  const a = await mkCar("Shooter", 400, 3000, 0, ["radarMissile"]), b = await mkCar("OrigTarget", 400, 500, 0), c = await mkCar("BeaconCar1", 700, 2200, 0), d = await mkCar("BeaconCar2", 600, 1950, 0);
  canvas.scene = scene; await command("start");
  await setBeacons([{id: "b0", scene: scene.id, vehicleUuid: a.c.uuid, vehicleName: a.c.name, side: "front", active: true}, {id: "b1", scene: scene.id, vehicleUuid: c.c.uuid, vehicleName: c.c.name, side: "left", active: true}, {id: "b2", scene: scene.id, vehicleUuid: d.c.uuid, vehicleName: d.c.name, side: "rear", active: true}]);
  await command("attack", a.c, {itemId: a.c.items.find(i => i.type === "weapon").id, tokenUuid: a.tok.uuid, targetUuid: b.tok.uuid, person: a.p.id, side: "rear"});
  scriptDice({ones: [1]}); assert.doesNotMatch(String(await phases(1)), /drawn off/); assert.equal(encounter().missiles[0].target, b.tok.uuid);
  scriptDice({ones: [2]}); assert.match(String(await phases(1)), /BeaconCar1 \(1d6 = 2\)/);
  scriptDice({ones: [1]}); assert.match(String(await phases(1)), /BeaconCar2 \(1d6 = 1\)/);
  let arr = ""; for (let i = 0; i < 4 && encounter().missiles.length; i++) { scriptDice({twos: [5], threes: [9]}); arr = String(await phases(1)); }
  assert.match(arr, /reaches BeaconCar2.*"limpetBeacon":2/);

  resetGameplay(); allow();
  const wa = await mkCar("WShooter", 400, 1600, 0, ["wireMissile"]), wb = await mkCar("WTarget", 400, 800, 0), wc = await mkCar("WBeacon", 600, 1200, 0);
  canvas.scene = scene; await command("start");
  await setBeacons([{id: "w1", scene: scene.id, vehicleUuid: wb.c.uuid, vehicleName: wb.c.name, side: "rear", active: true}, {id: "w2", scene: scene.id, vehicleUuid: wc.c.uuid, vehicleName: wc.c.name, side: "left", active: true}]);
  await command("attack", wa.c, {itemId: wa.c.items.find(i => i.type === "weapon").id, tokenUuid: wa.tok.uuid, targetUuid: wb.tok.uuid, person: wa.p.id, side: "rear"});
  scriptDice({ones: [1, 1], twos: [6], threes: [8]});
  let wr = ""; for (let i = 0; i < 4 && encounter().missiles.length; i++) wr = String(await phases(1));
  assert.match(wr, /reaches WTarget/); assert.doesNotMatch(wr, /limpetBeacon|drawn off/);
});

test("homing beacon boosts (+2) and chains laser-guided vehicle and personal rockets", async () => {
  allow();
  const a = await mkCar("Shooter", 400, 1200, 0), b = await mkCar("Target", 400, 600, 180), c = await mkCar("Decoy1", 650, 900, 0), d = await mkCar("Decoy2", 650, 750, 0);
  await a.c.createEmbeddedDocuments("Item", [{name: "Plant", type: "component", system: {kind: "plant", location: "frontPlant", durability: {value: 10, max: 10}}}]);
  await command("preset", a.c, {preset: "targetingLaser"}); const beam = a.c.items.at(-1);
  await command("preset", a.c, {preset: "mediumRocket"}); const rkt = a.c.items.at(-1);
  await command("preset", a.c, {preset: "weaponLink"}); const link = a.c.items.at(-1);
  for (const x of [beam, rkt]) await command("configureLaserGuidance", a.c, {itemId: x.id, guided: true});
  await command("configureLink", a.c, {itemId: link.id, members: [rkt.id, beam.id]});
  canvas.scene = scene; await command("start");
  await setBeacons([{id: "s", scene: scene.id, vehicleUuid: a.c.uuid, vehicleName: a.c.name, side: "front", active: true}, {id: "1", scene: scene.id, vehicleUuid: c.c.uuid, vehicleName: c.c.name, side: "left", active: true}, {id: "2", scene: scene.id, vehicleUuid: d.c.uuid, vehicleName: d.c.name, side: "rear", active: true}]);
  scriptDice({twos: [8, 3, 8], ones: [1, 2]});
  assert.match(String(await command("attack", a.c, {itemId: link.id, tokenUuid: a.tok.uuid, targetUuid: b.tok.uuid, person: a.p.id, side: "front", aimedWeaponId: beam.id})), /Decoy2 \(1d6 = 1, 2\).*\+2 beacon vs 4: hit/);
  await phases(5);
  assert.deepEqual([b.c.system.armor.front.value, c.c.system.armor.left.value, Object.values(d.c.system.armor).some(x => x.value < x.max)], [20, 20, true]);

  resetGameplay(); allow();
  const sp = driver("Spotter"), g = driver("PMLGunner"), mc = await mkCar("MarkedCar", 600, 300, 270);
  game.actors.push(sp, g);
  await command("setupPersonal", g, {preset: "portableRocketLauncher"}); const rl = g.items.find(i => i.system.personalProfile === "portableRocketLauncher");
  await command("configurePersonalGuidance", g, {itemId: rl.id, role: "rocket", paid: false});
  await command("setupPersonal", sp, {preset: "laserRifle"}); const lr = sp.items.find(i => i.system.personalProfile === "laserRifle");
  await command("configurePersonalGuidance", sp, {itemId: lr.id, role: "laser", paid: false});
  token(sp, 200, 300, 90); token(g, 200, 330, 90); canvas.scene = scene; await command("start"); await stop(sp, g);
  await setBeacons([{id: "m", scene: scene.id, vehicleUuid: mc.c.uuid, vehicleName: mc.c.name, side: "front", active: true}]);
  scriptDice({twos: [9, 3, 7]});
  await command("aimLaserScope", sp, {itemId: lr.id, targetUuid: mc.tok.uuid, guide: true});
  assert.match(String(await command("personalAttack", g, {itemId: rl.id, targetUuid: mc.tok.uuid, targetType: "body"})), /guided 2d6 3 \+2 beacon vs 4: hit/);
});

test("tripod wire-guided missile matches 2038 Catalog p. 37 rules, flight, reload, and loss on movement", async () => {
  const tp = PERSONAL_PRESETS.tripodWireMissile, rp = PERSONAL_PRESETS.tripodWireMissileReload;
  assert.deepEqual([sourceOf(tp), sourceOf(rp), tp.system.cost, tp.system.ge, tp.system.toHit, tp.system.damage, tp.system.ammunition.max, tp.system.ammoCost, personalLoadedPrice(tp)], [TWGM_SOURCE, TWGM_SOURCE, TWGM_COST, TWGM_GE, TWGM_TO_HIT, TWGM_DAMAGE, 1, TWGM_CPS, 2500]);
  assert.deepEqual([rp.system.cost, rp.system.ge, tripodWireMissileItem(tp), tripodWireMissileReloadItem(rp), tripodMagazineMatches(TWGM_PROFILE, TWGM_RELOAD_PROFILE), tripodCarryBulk(rp), tripodCarryBulk({...rp, system: {...rp.system, ammunition: {value: 0, max: 1}}}), tripodMagazine(TWGM_PROFILE).system.cost, tripodMagazine(TWGM_PROFILE).system.ge], [TWGM_CPS, TWGM_RELOAD_GE, true, true, true, 3, 0, 2000, 3]);

  const g = driver("TwgmOp"); game.actors.push(g);
  await assert.rejects(command("setupPersonal", g, {preset: "tripodWireMissile"}), /2038 Catalog Update.*does not allow/);
  allow(); g.system.gunnery = 2;
  const tc = await mkCar("TargetCar", 400, 900, 0), by = driver("Bystander"); game.actors.push(by);
  await command("setupPersonal", g, {preset: "tripodWireMissile"});
  const twgm = g.items.find(i => i.system.personalProfile === TWGM_PROFILE);
  assert.match(tripodRowContext({sheetId: "s", person: g, item: twgm, items: g.items.contents, state: {active: false}}).tripodMagazineNote, /costs \$2000.*3 GE/);
  assert.equal(personalLoad(g.items.contents), 5);
  const gTok = token(g, 400, 2000, 0); token(by, 460, 900, 0); canvas.scene = scene;
  await command("changeTripod", g, {itemId: twgm.id, mode: "laidDown"});
  await command("setupPersonal", g, {preset: "tripodWireMissileReload"});
  const spare = g.items.find(i => i.system.personalProfile === TWGM_RELOAD_PROFILE);
  assert.equal(personalLoad(g.items.contents), 3);
  await command("start"); await stop(g, by);

  assert.match(String(await command("fireTripod", g, {itemId: twgm.id, targetUuid: tc.tok.uuid})), /wire-guided missile is away.*-3 for a target this near/);
  assert.deepEqual([twgm.system.ammunition.value, encounter().missiles[0].toHit, encounter().missiles[0].penalty, encounter().missiles[0].bonus], [0, 7, -3, 2]);
  assert.match(String(await phases(1)), /flies on/); assert.match(String(await phases(1)), /flies on/);
  scriptDice({twos: [8], threes: [12], ones: [4]});
  assert.match(String(await phases(1)), /reaches TargetCar.*total 7 vs 7.*hit/);
  assert.equal(tc.c.system.armor.rear.value, 8);

  await phases(2);
  assert.match(String(await command("reloadTripod", g, {itemId: twgm.id, magazineId: spare.id})), /loaded 1 round/);
  assert.deepEqual([twgm.system.ammunition.value, spare.system.ammunition.value, spare.system.ge, personalLoad(g.items.contents)], [1, 0, 0, 0]);
  await phases(5); await command("fireTripod", g, {itemId: twgm.id, targetUuid: tc.tok.uuid});
  gTok.x += 50; assert.match(String(await phases(1)), /is lost, because its firer moved/);
  assert.equal(encounter().missiles.length, 0);
});

test("pedestrian discharger mount matches CfH p. 141 pricing, 2s setup, takedown, wired & remote triggers, and schema", async () => {
  const el = eligiblePedestrianDischargers(); assert.equal(el.length, 10);
  for (const k of el) {
    const s = pedestrianDischargerSpec(k), d = pedestrianDischargerItemData(k);
    assert.deepEqual([s.totalCost, s.ge, pedestrianDischargerItem(d), pedestrianDischargerBulk(d), sourceOf(d)], [PRESETS[k].system.cost + PEDESTRIAN_DISCHARGER_MOUNT_COST, PEDESTRIAN_DISCHARGER_GE, true, 2, PEDESTRIAN_DISCHARGER_SOURCE]);
  }
  assert.deepEqual([PEDESTRIAN_DISCHARGER_SETUP_PHASES, ...[0, 19.9, 20, 40, 75].map(remoteDetonatorRequired), remoteDetonatorRoll({dice: 2, distance: 0}).detonated, remoteDetonatorRoll({dice: 7, distance: 75}).detonated, remoteDetonatorRoll({dice: 6, distance: 75}).detonated, remoteDetonatorRetryBlocked(1, 2), remoteDetonatorRetryBlocked(1, 3)], [10, 4, 4, 5, 6, 7, false, true, false, true, false]);

  const op = driver("DischargerOp"), by = driver("NearbyFoot");
  op.system.campaign = {fundsBase: 1000, ledger: {}, ledgerVersion: 1, log: []}; game.actors.push(op, by);
  await assert.rejects(command("setupPedestrianDischarger", op, {preset: "smokeDischarger"}), /Catalog from Hell.*does not allow/);
  allow(["catalog-from-hell-1992"]);
  await assert.rejects(command("setupPedestrianDischarger", op, {preset: "smokeDischarger"}), /Compendium.*does not allow/);
  allow();

  assert.match(String(await command("buyPedestrianDischarger", op, {preset: "smokeDischarger"})), /for \$75/);
  await command("setupPedestrianDischarger", op, {preset: "dartDischarger"});
  for (const pr of ["detonator", "detonator", "plunger", "contactWire"]) await command("setupPersonal", op, {preset: pr});
  assert.equal(personalLoad(op.items.contents), 6);
  const sm = op.items.find(i => i.system.kind === PEDESTRIAN_DISCHARGER_KIND && i.system.personalProfile === "smokeDischarger");
  const dt = op.items.find(i => i.system.kind === PEDESTRIAN_DISCHARGER_KIND && i.system.personalProfile === "dartDischarger");
  const tok = token(op, 200, 200, 0); token(by, 300, 200, 0); canvas.scene = scene; await command("start"); await stop(op, by);

  assert.match(String(await command("changePedestrianDischarger", op, {itemId: sm.id, mode: "laidDown", trigger: "wired", wireLength: 10})), /completes in 10 phases \(2 seconds\)/);
  await phases(9); assert.equal(sm.system.wearMode, "carried");
  assert.match(String(await phases(1)), /setup completed \(wired, 10" wire; 0 GE while deployed\)/);
  assert.deepEqual([sm.system.wearMode, sm.system.ge, sm.system.dischargerTrigger.wireLength], ["laidDown", 0, 10]);

  tok.x = 1400; await assert.rejects(command("triggerPedestrianDischarger", op, {itemId: sm.id}), /contact wire does not reach/i);
  tok.x = 700; assert.match(String(await command("triggerPedestrianDischarger", op, {itemId: sm.id})), /wired plunger; smoke field placed/);
  assert.equal(scene.drawings.contents.some(d => d.getFlag("ballistic-asphalt", "hazard")?.kind === "smoke"), true);

  await phases(5); tok.x = 200;
  assert.match(String(await command("changePedestrianDischarger", op, {itemId: sm.id, mode: "carried"})), /took down.*firing action used/);
  assert.deepEqual([sm.system.wearMode, sm.system.ge], ["carried", 2]);

  await phases(5); await command("changePedestrianDischarger", op, {itemId: dt.id, mode: "laidDown", trigger: "remote"});
  await phases(10); assert.equal(dt.system.dischargerTrigger.trigger, "remote");
  tok.x = 2700; scriptDice({twos: [4]});
  assert.match(String(await command("triggerPedestrianDischarger", op, {itemId: dt.id})), /missed \(2d6 4 vs 5/);
  await phases(5); await assert.rejects(command("triggerPedestrianDischarger", op, {itemId: dt.id}), /every other turn/i);
  await phases(5); scriptDice({twos: [6], ones: [4]});
  assert.match(String(await command("triggerPedestrianDischarger", op, {itemId: dt.id})), /remote trigger \(2d6 6 vs 5\); its burst resolves/);
  const hp0 = by.system.health.value; await phases(1); assert.ok(by.system.health.value < hp0);

  assert.equal((await reopened("weapon", dt.system)).dischargerTrigger.trigger, "remote");
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const m of ["data-limpet-beacons", 'data-action="emplaceLimpetBeacon"', 'data-action="toggleLimpetBeacon"', "data-pedestrian-discharger-purchase", 'data-action="setupPedestrianDischarger"', 'data-action="buyPedestrianDischarger"', "data-pedestrian-discharger-controls", 'data-action="changePedestrianDischarger"', 'data-action="triggerPedestrianDischarger"']) assert.ok(hbs.includes(m), m);
});
