// SPDX-License-Identifier: GPL-3.0-only
// #27 Track B Pack 3 — 2036 / 2038 / CfH Personal Tactical Hardware:
// 1. Homing / limpet beacon (2036 Catalog Update, p. 33)
// 2. Tripod wire-guided missile (2038 Catalog Update, p. 37)
// 3. Pedestrian discharger mount (Catalog from Hell, p. 141)
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PUBLICATIONS, publicationSettingKey, sourceOf} from "../module/rules/publications.mjs";
import {
  LIMPET_BEACON_SOURCE, LIMPET_BEACON_KIND, LIMPET_BEACON_COST, LIMPET_BEACON_GE,
  LIMPET_BEACON_BONUS, LIMPET_BEACON_REACH, LIMPET_BEACON_DIVERT_ROLL,
  limpetBeaconItem, limpetBeaconDiverts, pointToSegmentApproach, limpetBeaconsOnPath,
  vehicleHasActiveLimpetBeacon, limpetBeaconToHitBonus
} from "../module/rules/limpet-beacon.mjs";
import {guidedAttack} from "../module/rules/laser-guidance.mjs";
import {packable, vestSlot} from "../module/rules/personal-storage.mjs";
import {personalLoad, personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {
  TWGM_SOURCE, TWGM_PROFILE, TWGM_RELOAD_PROFILE, TWGM_COST, TWGM_GE,
  TWGM_TO_HIT, TWGM_DAMAGE, TWGM_CPS, TWGM_RELOAD_GE,
  tripodWireMissileItem, tripodWireMissileReloadItem, tripodMagazineMatches,
  tripodMagazine, tripodCarryBulk
} from "../module/rules/personal-tripods.mjs";
import {
  PEDESTRIAN_DISCHARGER_SOURCE, PEDESTRIAN_DISCHARGER_KIND, PEDESTRIAN_DISCHARGER_MOUNT_COST,
  PEDESTRIAN_DISCHARGER_GE, PEDESTRIAN_DISCHARGER_SETUP_PHASES,
  pedestrianDischargerItem, eligiblePedestrianDischargers, pedestrianDischargerSpec,
  pedestrianDischargerItemData, pedestrianDischargerBulk,
  remoteDetonatorRequired, remoteDetonatorRoll, remoteDetonatorRetryBlocked
} from "../module/rules/pedestrian-dischargers.mjs";
import {tripodRowContext} from "../module/sheets/tripod-controls.mjs";
import {reopened} from "./support/data-model.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, scene, command, phases} from "./support/gameplay-fixture.mjs";

function allowPublications(ids = Object.keys(PUBLICATIONS)) {
  const allowed = new Set(ids);
  const get = game.settings.get;
  game.settings.get = (scope, key) => {
    for (const id of allowed) if (key === publicationSettingKey(id)) return true;
    return get(scope, key);
  };
}

function scriptDice({ones = [], twos = [], threes = [], fallback = 4} = {}) {
  const Base = Roll;
  globalThis.Roll = class extends Base {
    async evaluate() {
      const formula = this.formula;
      const pick = formula === "1d6" && ones.length ? ones.shift()
        : formula === "2d6" && twos.length ? twos.shift()
        : formula === "3d6" && threes.length ? threes.shift()
        : null;
      if (pick !== null) {
        const count = /^(\d+)d6/.test(formula) ? Number(/^(\d+)d6/.exec(formula)[1]) : 1;
        this.total = pick;
        const per = Math.max(1, Math.min(6, Math.floor(pick / count)));
        const rem = pick - per * count;
        this.dice = [{results: Array.from({length: count}, (_, i) => ({result: Math.min(6, per + (i === 0 ? rem : 0)), active: true}))}];
        return this;
      }
      await super.evaluate();
      if (fallback !== null) {
        const count = /^(\d+)d6/.test(formula) ? Number(/^(\d+)d6/.exec(formula)[1]) : 1;
        this.total = count * fallback;
        this.dice = [{results: Array.from({length: count}, () => ({result: fallback, active: true}))}];
      }
      return this;
    }
  };
}

beforeEach(() => {
  resetGameplay();
});

// ---------------------------------------------------------------------------
// 1. Homing / limpet beacon (2036 Catalog Update, p. 33)
// ---------------------------------------------------------------------------
test("homing beacon pure rules match 2036 Catalog p. 33", () => {
  const preset = PERSONAL_PRESETS.limpetBeacon;
  assert.deepEqual(sourceOf(preset), LIMPET_BEACON_SOURCE);
  assert.deepEqual(
    [preset.system.kind, preset.system.cost, preset.system.ge, preset.system.durability.max, LIMPET_BEACON_BONUS, LIMPET_BEACON_REACH, LIMPET_BEACON_DIVERT_ROLL],
    [LIMPET_BEACON_KIND, LIMPET_BEACON_COST, LIMPET_BEACON_GE, 1, 2, 4, 2]
  );
  assert.equal(limpetBeaconItem(preset), true);
  assert.equal(packable(preset), true, "counts as one grenade for backpack storage");
  assert.equal(vestSlot(preset), "grenade", "counts as one grenade for battle vest storage");
  assert.deepEqual([1, 2, 3, 6].map(limpetBeaconDiverts), [true, true, false, false]);

  // guidedAttack +2 bonus: natural 2 still misses, 2+2=4 does not hit, 3+2=5 hits on 4+.
  assert.equal(guidedAttack({beam: true, dice: 2, bonus: 2}).hit, false, "natural 2 always misses");
  const boosted = guidedAttack({beam: true, dice: 3, bonus: 2});
  assert.equal(boosted.hit, true);
  assert.equal(boosted.total, 5);
  assert.deepEqual(boosted.modifiers, {limpetBeacon: 2});

  // Geometry: 4" reach, ordered along flight, excluding firing/target vehicles and tested ids.
  const approach = pointToSegmentApproach({x: 0, y: 0}, {x: 0, y: 10}, {x: 3.5, y: 4});
  assert.equal(Number(approach.distance.toFixed(3)), 3.5);
  assert.equal(Number(approach.along.toFixed(3)), 0.4);
  const beacons = [
    {id: "far", vehicleUuid: "Actor.far", active: true, point: {x: 4.1, y: 5}},
    {id: "second", vehicleUuid: "Actor.b", active: true, point: {x: 2, y: 8}},
    {id: "first", vehicleUuid: "Actor.a", active: true, point: {x: -3.9, y: 2}},
    {id: "off", vehicleUuid: "Actor.off", active: false, point: {x: 0.5, y: 3}},
    {id: "own", vehicleUuid: "Actor.own", active: true, point: {x: 0.5, y: 1}}
  ];
  const passed = limpetBeaconsOnPath({x: 0, y: 0}, {x: 0, y: 10}, beacons, {excludeVehicles: ["Actor.own"], testedIds: []});
  assert.deepEqual(passed.map(b => b.id), ["first", "second"]);
  assert.equal(vehicleHasActiveLimpetBeacon({limpetBeacons: [{vehicleUuid: "Actor.a", active: true, scene: "s"}]}, "Actor.a", {scene: "s"}), true);
  assert.equal(limpetBeaconToHitBonus({limpetBeacons: [{vehicleUuid: "Actor.a", active: false, scene: "s"}]}, "Actor.a", {scene: "s"}), 0);
});

test("homing beacon is publication-gated, attaches by hand, toggles on/off, and gives +2 to RGM", async () => {
  const sapper = driver("Sapper");
  game.actors.push(sapper);
  await assert.rejects(command("setupPersonal", sapper, {preset: "limpetBeacon"}), /2036 Catalog Update.*does not allow/);

  allowPublications();
  const shooterPilot = driver("ShooterPilot"), targetPilot = driver("TargetPilot");
  const shooter = vehicle("Shooter", shooterPilot), target = vehicle("Target", targetPilot);
  game.actors.push(shooterPilot, targetPilot, shooter, target);
  await command("preset", shooter, {preset: "radarMissile"});
  const rgm = shooter.items.at(-1);
  rgm.system.mount = "front";
  await command("build", shooter);
  await command("build", target);
  await command("setupPersonal", sapper, {preset: "limpetBeacon"});
  const beaconItem = sapper.items.find(i => i.system.personalProfile === "limpetBeacon");

  const srcTok = token(shooter, 400, 3000, 0);
  const tgtTok = token(target, 400, 500, 0);
  const sapTok = token(sapper, 400, 390, 180); // far from front first
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", sapper, {pace: "stationary"});

  // Too far (> 0.5") to emplace
  await assert.rejects(command("emplaceLimpetBeacon", sapper, {itemId: beaconItem.id, targetVehicleUuid: target.uuid, side: "front"}), /within 1\/2 inch/i);

  // Move adjacent (within 0.5" of front facing: target center y=5.5, front edge y=5.0)
  sapTok.y = 480;
  const placed = await command("emplaceLimpetBeacon", sapper, {itemId: beaconItem.id, targetVehicleUuid: target.uuid, side: "front", active: false});
  assert.match(placed, /attached Homing beacon to Target's front facing \(switched off\)/);
  assert.equal(beaconItem.system.charges.value, 0);
  assert.equal(beaconItem.system.ge, 0);
  const beaconId = encounter().limpetBeacons[0].id;
  assert.equal(limpetBeaconToHitBonus(encounter(), target.uuid, {scene: scene.id}), 0);

  // Next turn: switch beacon on
  await phases(5);
  const toggled = await command("toggleLimpetBeacon", sapper, {beaconId});
  assert.match(toggled, /switched the homing beacon on Target's front facing on/);
  assert.equal(limpetBeaconToHitBonus(encounter(), target.uuid, {scene: scene.id}), 2);

  // Fire RGM from 25" away; arrival roll gets limpetBeacon: 2!
  await command("attack", shooter, {itemId: rgm.id, tokenUuid: srcTok.uuid, targetUuid: tgtTok.uuid, person: shooterPilot.id, side: "rear"});
  for (let i = 0; i < 6; i++) await phases(1);
  scriptDice({twos: [5], threes: [10]}); // 5 + stationaryTarget(1) + size(-1) + limpetBeacon(2) = 7 vs 7: HIT!
  const report = String(await phases(1));
  assert.match(report, /"limpetBeacon":2/);
  assert.match(report, /total 7 vs 7: hit/);
});

test("homing beacon diverts RGM within 4 inches (2-in-6), obeys self-fire immunity, and never returns to original target", async () => {
  allowPublications();
  const pA = driver("PA"), pB = driver("PB"), pC = driver("PC"), pD = driver("PD");
  const carA = vehicle("Shooter", pA), carB = vehicle("OrigTarget", pB), carC = vehicle("BeaconCar1", pC), carD = vehicle("BeaconCar2", pD);
  game.actors.push(pA, pB, pC, pD, carA, carB, carC, carD);
  await command("preset", carA, {preset: "radarMissile"});
  const rgm = carA.items.at(-1); rgm.system.mount = "front";
  await command("build", carA); await command("build", carB); await command("build", carC); await command("build", carD);
  const tokA = token(carA, 400, 3000, 0);
  const tokB = token(carB, 400, 500, 0);
  // CarC sits 3" to the right of the flight path at y=2200; CarD sits 2.5" above the path to CarC with clear LOS.
  token(carC, 700, 2200, 0);
  token(carD, 600, 1950, 0);
  canvas.scene = scene;
  await command("start");

  // Put active beacons on carA (self-fire immunity!), carC, and carD via saved encounter state.
  const st = encounter();
  st.limpetBeacons = [
    {id: "b-own", scene: scene.id, vehicleUuid: carA.uuid, vehicleName: carA.name, side: "front", active: true},
    {id: "b-c", scene: scene.id, vehicleUuid: carC.uuid, vehicleName: carC.name, side: "left", active: true},
    {id: "b-d", scene: scene.id, vehicleUuid: carD.uuid, vehicleName: carD.name, side: "rear", active: true}
  ];
  await game.settings.set("ballistic-asphalt", "encounter", st);

  await command("attack", carA, {itemId: rgm.id, tokenUuid: tokA.uuid, targetUuid: tokB.uuid, person: pA.id, side: "rear"});
  // Phase 1: flies 4" from y=30 to y=26 -> near carA's own beacon (must NOT divert to carA!), too far from carC.
  scriptDice({ones: [1]});
  let r1 = String(await phases(1));
  assert.doesNotMatch(r1, /drawn off by the homing beacon on Shooter/);
  assert.equal(encounter().missiles[0].target, tokB.uuid);

  // Phase 2: flies from y=26 to y=22 -> within 4" of carC! Roll 2 -> diverts to BeaconCar1!
  scriptDice({ones: [2]});
  let r2 = String(await phases(1));
  assert.match(r2, /drawn off by the homing beacon on BeaconCar1 \(1d6 = 2\) and turns toward BeaconCar1/);
  assert.equal(encounter().missiles[0].target, scene.tokens.contents.find(t => t.actor === carC).uuid);

  // Phase 3: flies toward BeaconCar1, passes within 4" of BeaconCar2 -> roll 1 -> diverts AGAIN to BeaconCar2!
  scriptDice({ones: [1]});
  let r3 = String(await phases(1));
  assert.match(r3, /drawn off by the homing beacon on BeaconCar2 \(1d6 = 1\) and turns toward BeaconCar2/);
  assert.equal(encounter().missiles[0].target, scene.tokens.contents.find(t => t.actor === carD).uuid);

  // Arrival at BeaconCar2 gets +2 limpetBeacon bonus!
  let arrival = "";
  for (let i = 0; i < 4 && encounter().missiles.length; i++) {
    scriptDice({twos: [5], threes: [9]});
    arrival = String(await phases(1));
  }
  assert.match(arrival, /reaches BeaconCar2/);
  assert.match(arrival, /"limpetBeacon":2/);
  assert.equal(encounter().missiles.length, 0);

  // Wire-guided missile is NOT diverted by an active homing beacon and receives no +2 bonus.
  resetGameplay();
  allowPublications();
  const wpA = driver("WPA"), wpB = driver("WPB"), wpC = driver("WPC");
  const wCarA = vehicle("WShooter", wpA), wCarB = vehicle("WTarget", wpB), wCarC = vehicle("WBeacon", wpC);
  game.actors.push(wpA, wpB, wpC, wCarA, wCarB, wCarC);
  await command("preset", wCarA, {preset: "wireMissile"});
  const wgm = wCarA.items.at(-1); wgm.system.mount = "front";
  await command("build", wCarA); await command("build", wCarB); await command("build", wCarC);
  const wTokA = token(wCarA, 400, 1600, 0), wTokB = token(wCarB, 400, 800, 0);
  token(wCarC, 600, 1200, 0);
  canvas.scene = scene;
  await command("start");
  const wst = encounter();
  wst.limpetBeacons = [
    {id: "wb-b", scene: scene.id, vehicleUuid: wCarB.uuid, vehicleName: wCarB.name, side: "rear", active: true},
    {id: "wb-c", scene: scene.id, vehicleUuid: wCarC.uuid, vehicleName: wCarC.name, side: "left", active: true}
  ];
  await game.settings.set("ballistic-asphalt", "encounter", wst);
  await command("attack", wCarA, {itemId: wgm.id, tokenUuid: wTokA.uuid, targetUuid: wTokB.uuid, person: wpA.id, side: "rear"});
  scriptDice({ones: [1, 1], twos: [6], threes: [8]});
  let wRep = "";
  for (let i = 0; i < 4 && encounter().missiles.length; i++) wRep = String(await phases(1));
  assert.match(wRep, /reaches WTarget/);
  assert.doesNotMatch(wRep, /limpetBeacon/);
  assert.doesNotMatch(wRep, /drawn off/);
});

test("homing beacon boosts (+2) and diverts laser-guided vehicle rockets (with chaining) and personal laser-guided rockets, but not WGMs", async () => {
  allowPublications();
  const pA = driver("Gunner"), pB = driver("OrigPilot"), pC = driver("BeaconPilot"), pD = driver("SecondBeaconPilot");
  const carA = vehicle("Shooter", pA), carB = vehicle("Target", pB), carC = vehicle("Decoy1", pC), carD = vehicle("Decoy2", pD);
  game.actors.push(pA, pB, pC, pD, carA, carB, carC, carD);
  await carA.createEmbeddedDocuments("Item", [{name: "Plant", type: "component", system: {kind: "plant", location: "frontPlant", durability: {value: 10, max: 10}}}]);
  await command("preset", carA, {preset: "targetingLaser"}); const beam = carA.items.at(-1);
  await command("preset", carA, {preset: "mediumRocket"}); const rkt = carA.items.at(-1);
  await command("preset", carA, {preset: "weaponLink"}); const link = carA.items.at(-1);
  for (const item of [beam, rkt]) await command("configureLaserGuidance", carA, {itemId: item.id, guided: true});
  await command("configureLink", carA, {itemId: link.id, members: [rkt.id, beam.id]});
  await command("build", carA); await command("build", carB); await command("build", carC); await command("build", carD);

  const tokA = token(carA, 400, 1200, 0);
  const tokB = token(carB, 400, 600, 180);
  token(carC, 650, 900, 0); // 2.5" right of flight path (within 4")
  token(carD, 650, 750, 0); // within 4" of redirected path from closest -> Decoy1
  canvas.scene = scene;
  await command("start");

  // Active beacons on Shooter (self-fire immunity), Decoy1, and Decoy2.
  const st1 = encounter();
  st1.limpetBeacons = [
    {id: "b-self", scene: scene.id, vehicleUuid: carA.uuid, vehicleName: carA.name, side: "front", active: true},
    {id: "b-1", scene: scene.id, vehicleUuid: carC.uuid, vehicleName: carC.name, side: "left", active: true},
    {id: "b-2", scene: scene.id, vehicleUuid: carD.uuid, vehicleName: carD.name, side: "rear", active: true}
  ];
  await game.settings.set("ballistic-asphalt", "encounter", st1);

  // Beam hits (8), rocket rolls 3 (misses without +2, hits WITH +2 = 5 vs 4!), diverts to Decoy1 (1) and chains to Decoy2 (2), deals 8 dmg to Decoy2!
  scriptDice({twos: [8, 3, 8], ones: [1, 2]});
  const report = String(await command("attack", carA, {itemId: link.id, tokenUuid: tokA.uuid, targetUuid: tokB.uuid, person: pA.id, side: "front", aimedWeaponId: beam.id}));
  assert.match(report, /drawn off by homing beacon on Decoy2 \(1d6 = 1, 2\)/);
  assert.match(report, /\+2 beacon vs 4: hit/);
  await phases(5);
  assert.equal(carB.system.armor.front.value, 20, "original target untouched");
  assert.equal(carC.system.armor.left.value, 20, "first decoy untouched after second diversion");
  const dLost = Object.values(carD.system.armor).some(a => a.value < a.max);
  assert.equal(dLost, true, "second beacon vehicle took the diverted rocket hit");

  // Personal laser-guided rocket targeting a vehicle with an active homing beacon gets +2!
  resetGameplay();
  allowPublications();
  const spotter = driver("Spotter"), gunner = driver("PMLGunner"), vPilot = driver("VPilot");
  const targetCar = vehicle("MarkedCar", vPilot);
  game.actors.push(spotter, gunner, vPilot, targetCar);
  await command("build", targetCar);
  await command("setupPersonal", gunner, {preset: "portableRocketLauncher"});
  const mprl = gunner.items.find(i => i.system.personalProfile === "portableRocketLauncher");
  await command("configurePersonalGuidance", gunner, {itemId: mprl.id, role: "rocket", paid: false});
  await command("setupPersonal", spotter, {preset: "laserRifle"});
  const lrifle = spotter.items.find(i => i.system.personalProfile === "laserRifle");
  await command("configurePersonalGuidance", spotter, {itemId: lrifle.id, role: "laser", paid: false});
  token(spotter, 200, 300, 90);
  token(gunner, 200, 330, 90);
  const markedTok = token(targetCar, 600, 300, 270);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", spotter, {pace: "stationary"});
  await command("pedestrianPace", gunner, {pace: "stationary"});
  const st2 = encounter();
  st2.limpetBeacons = [{id: "b-m", scene: scene.id, vehicleUuid: targetCar.uuid, vehicleName: targetCar.name, side: "front", active: true}];
  await game.settings.set("ballistic-asphalt", "encounter", st2);
  scriptDice({twos: [9, 3, 7]}); // spotter paints (9), rocket rolls 3 + 2 beacon = 5 vs 4: HIT!
  await command("aimLaserScope", spotter, {itemId: lrifle.id, targetUuid: markedTok.uuid, guide: true});
  const pShot = String(await command("personalAttack", gunner, {itemId: mprl.id, targetUuid: markedTok.uuid, targetType: "body"}));
  assert.match(pShot, /guided 2d6 3 \+2 beacon vs 4: hit/);
});

// ---------------------------------------------------------------------------
// 2. Tripod wire-guided missile (2038 Catalog Update, p. 37)
// ---------------------------------------------------------------------------
test("tripod wire-guided missile presets, pricing, reload bulk, and publication gating match 2038 Catalog p. 37", async () => {
  const twgm = PERSONAL_PRESETS.tripodWireMissile;
  const reload = PERSONAL_PRESETS.tripodWireMissileReload;
  assert.deepEqual(sourceOf(twgm), TWGM_SOURCE);
  assert.deepEqual(sourceOf(reload), TWGM_SOURCE);
  assert.deepEqual(
    [twgm.system.cost, twgm.system.ge, twgm.system.toHit, twgm.system.damage, twgm.system.ammunition.max, twgm.system.ammoCost, personalLoadedPrice(twgm)],
    [TWGM_COST, TWGM_GE, TWGM_TO_HIT, TWGM_DAMAGE, 1, TWGM_CPS, 2500]
  );
  assert.deepEqual([reload.system.cost, reload.system.ge, reload.system.ammunition.max], [TWGM_CPS, TWGM_RELOAD_GE, 1]);
  assert.equal(tripodWireMissileItem(twgm), true);
  assert.equal(tripodWireMissileReloadItem(reload), true);
  assert.equal(tripodMagazineMatches(TWGM_PROFILE, TWGM_RELOAD_PROFILE), true);
  assert.equal(tripodCarryBulk(reload), 3);
  assert.equal(tripodCarryBulk({...reload, system: {...reload.system, wearMode: "laidDown"}}), 0);
  assert.equal(tripodCarryBulk({...reload, system: {...reload.system, ammunition: {value: 0, max: 1}}}), 0);

  const builtReload = tripodMagazine(TWGM_PROFILE);
  assert.deepEqual([builtReload.system.cost, builtReload.system.ge, builtReload.system.ammunition.max], [2000, 3, 1]);

  // Publication gating
  const gunner = driver("TwgmGunner");
  game.actors.push(gunner);
  await assert.rejects(command("setupPersonal", gunner, {preset: "tripodWireMissile"}), /2038 Catalog Update.*does not allow/);

  // Row context shows 3 GE reload note
  allowPublications();
  await command("setupPersonal", gunner, {preset: "tripodWireMissile"});
  const item = gunner.items.find(i => i.system.personalProfile === TWGM_PROFILE);
  const row = tripodRowContext({sheetId: "s", person: gunner, item, items: gunner.items.contents, state: {active: false}});
  assert.match(row.tripodMagazineNote, /costs \$2000.*3 GE/);
});

test("tripod wire-guided missile launches like a vehicular WGM, flies 4 inches/phase, hits on 7 for 3d6 + burst, and reloads from 3 GE spare", async () => {
  allowPublications();
  const gunner = driver("TwgmOp"), targetPilot = driver("TargetPilot"), bystander = driver("Bystander");
  gunner.system.gunnery = 2;
  const targetCar = vehicle("TargetCar", targetPilot);
  targetCar.system.armor.rear = {value: 30, max: 30, metal: 0, metalMax: 0};
  game.actors.push(gunner, targetPilot, bystander, targetCar);
  await command("build", targetCar);
  await command("setupPersonal", gunner, {preset: "tripodWireMissile"});
  const twgm = gunner.items.find(i => i.system.personalProfile === TWGM_PROFILE);
  assert.equal(personalLoad(gunner.items.contents), 5);

  const gTok = token(gunner, 400, 2000, 0);
  const tTok = token(targetCar, 400, 900, 0); // ~11" away -> closePenalty = -3
  token(bystander, 460, 900, 0); // within 2" burst of target
  canvas.scene = scene;

  // Deploy before combat (0 GE deployed) and add a 3 GE spare reload
  await command("changeTripod", gunner, {itemId: twgm.id, mode: "laidDown"});
  assert.equal(personalLoad(gunner.items.contents), 0);
  await command("setupPersonal", gunner, {preset: "tripodWireMissileReload"});
  const spare = gunner.items.find(i => i.system.personalProfile === TWGM_RELOAD_PROFILE);
  assert.equal(personalLoad(gunner.items.contents), 3);

  await command("start");
  await command("pedestrianPace", gunner, {pace: "stationary"});
  await command("pedestrianPace", bystander, {pace: "stationary"});

  // Launch: no immediate roll, close-range penalty -3, gunnery bonus +2, shot spent
  const away = String(await command("fireTripod", gunner, {itemId: twgm.id, targetUuid: tTok.uuid}));
  assert.match(away, /wire-guided missile is away/);
  assert.match(away, /-3 for a target this near/);
  assert.equal(twgm.system.ammunition.value, 0);
  assert.equal(encounter().missiles.length, 1);
  assert.deepEqual([encounter().missiles[0].personal, encounter().missiles[0].kind, encounter().missiles[0].toHit, encounter().missiles[0].penalty, encounter().missiles[0].bonus], [true, "wire", 7, -3, 2]);

  // 12" away -> 2 phases flying, 3rd phase arrives!
  let report = "";
  report = String(await phases(1)); assert.match(report, /flies on/);
  report = String(await phases(1)); assert.match(report, /flies on/);
  // Arrival: stationaryTarget(+1) + size(-1) + closeRange(-3) + guidance(+2) = -1; roll 8 -> total 7 vs 7: HIT! 3d6 = 12 dmg!
  scriptDice({twos: [8], threes: [12], ones: [4]});
  report = String(await phases(1));
  assert.match(report, /reaches TargetCar/);
  assert.match(report, /total 7 vs 7.*hit/);
  assert.equal(encounter().missiles.length, 0);
  assert.equal(targetCar.system.armor.rear.value, 18, "3d6 = 12 damage applied to rear armor (30 -> 18)");

  // Next turn: reload from the 3 GE spare missile -> weapon back to 1 shot, spare bulk becomes 0 GE!
  await phases(2); // finish turn 1
  const reloaded = String(await command("reloadTripod", gunner, {itemId: twgm.id, magazineId: spare.id}));
  assert.match(reloaded, /loaded 1 round into Tripod wire-guided missile/);
  assert.equal(twgm.system.ammunition.value, 1);
  assert.equal(spare.system.ammunition.value, 0);
  assert.equal(spare.system.ge, 0);
  assert.equal(personalLoad(gunner.items.contents), 0, "consumed reload no longer takes 3 GE");

  // Launch second missile, then move operator -> missile crashes and bursts!
  await phases(5);
  await command("fireTripod", gunner, {itemId: twgm.id, targetUuid: tTok.uuid});
  assert.equal(encounter().missiles.length, 1);
  gTok.x += 50;
  const lostReport = String(await phases(1));
  assert.match(lostReport, /is lost, because its firer moved/);
  assert.equal(encounter().missiles.length, 0);
});

// ---------------------------------------------------------------------------
// 3. Pedestrian discharger mount (Catalog from Hell, p. 141)
// ---------------------------------------------------------------------------
test("pedestrian discharger mount rules, pricing (+$25, 2 GE), remote trigger math, and publication gating match CfH p. 141", async () => {
  const eligible = eligiblePedestrianDischargers();
  assert.equal(eligible.length, 10, "all 10 Compendium one-shot dischargers are eligible");
  for (const key of eligible) {
    const spec = pedestrianDischargerSpec(key);
    assert.equal(spec.totalCost, PRESETS[key].system.cost + PEDESTRIAN_DISCHARGER_MOUNT_COST, key);
    assert.equal(spec.ge, PEDESTRIAN_DISCHARGER_GE, key);
    const data = pedestrianDischargerItemData(key);
    assert.equal(pedestrianDischargerItem(data), true, key);
    assert.equal(data.system.cost, PRESETS[key].system.cost + 25, key);
    assert.equal(data.system.ge, 2, key);
    assert.equal(pedestrianDischargerBulk(data), 2, key);
    assert.equal(pedestrianDischargerBulk({...data, system: {...data.system, wearMode: "laidDown"}}), 0, key);
    assert.deepEqual(sourceOf(data), PEDESTRIAN_DISCHARGER_SOURCE, key);
  }
  assert.equal(PEDESTRIAN_DISCHARGER_SETUP_PHASES, 10);

  // Remote detonator math (CfH p. 81: 4+ on 2d6, -1 per full 20"; 75" -> 7+; retry every other turn)
  assert.deepEqual([0, 19.9, 20, 40, 75].map(remoteDetonatorRequired), [4, 4, 5, 6, 7]);
  assert.equal(remoteDetonatorRoll({dice: 2, distance: 0}).detonated, false);
  assert.equal(remoteDetonatorRoll({dice: 7, distance: 75}).detonated, true);
  assert.equal(remoteDetonatorRoll({dice: 6, distance: 75}).detonated, false);
  assert.equal(remoteDetonatorRetryBlocked(1, 2), true);
  assert.equal(remoteDetonatorRetryBlocked(1, 3), false);

  // Publication gate: requires BOTH Catalog from Hell and Compendium
  const sapper = driver("DischargerBuyer");
  game.actors.push(sapper);
  await assert.rejects(command("setupPedestrianDischarger", sapper, {preset: "smokeDischarger"}), /Catalog from Hell.*does not allow/);
  allowPublications(["catalog-from-hell-1992"]);
  await assert.rejects(command("setupPedestrianDischarger", sapper, {preset: "smokeDischarger"}), /Compendium.*does not allow/);
});

test("pedestrian discharger takes 2s (10 phases) to set up, firing action to take down, and fires field & burst payloads via wired or remote trigger", async () => {
  allowPublications();
  const sapper = driver("DischargerOp"), bystander = driver("NearbyFoot");
  sapper.system.campaign = {fundsBase: 1000, ledger: {}, ledgerVersion: 1, log: []};
  game.actors.push(sapper, bystander);

  // Buy a pedestrian smoke discharger ($50 + $25 = $75, 2 GE) and a pedestrian flechette discharger ($50 + $25 = $75, 2 GE)
  const buySmoke = String(await command("buyPedestrianDischarger", sapper, {preset: "smokeDischarger"}));
  assert.match(buySmoke, /for \$75/);
  await command("setupPedestrianDischarger", sapper, {preset: "dartDischarger"});
  await command("setupPersonal", sapper, {preset: "detonator"});
  await command("setupPersonal", sapper, {preset: "detonator"});
  await command("setupPersonal", sapper, {preset: "plunger"});
  await command("setupPersonal", sapper, {preset: "contactWire"});
  // 2 + 2 + 0 + 0 + 1 + 1 = 6 GE
  assert.equal(personalLoad(sapper.items.contents), 6);

  const smokeItem = sapper.items.find(i => i.system.kind === PEDESTRIAN_DISCHARGER_KIND && i.system.personalProfile === "smokeDischarger");
  const dartItem = sapper.items.find(i => i.system.kind === PEDESTRIAN_DISCHARGER_KIND && i.system.personalProfile === "dartDischarger");

  const sapTok = token(sapper, 200, 200, 0);
  token(bystander, 300, 200, 0); // 1" away from (2, 2) -> inside 2" flechette burst!
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", sapper, {pace: "stationary"});
  await command("pedestrianPace", bystander, {pace: "stationary"});

  // Start 2-second (10-phase) wired setup for the smoke discharger
  const setupMsg = String(await command("changePedestrianDischarger", sapper, {itemId: smokeItem.id, mode: "laidDown", trigger: "wired", wireLength: 10}));
  assert.match(setupMsg, /completes in 10 phases \(2 seconds\)/);
  assert.equal(smokeItem.system.wearMode, "carried", "stays carried until 10 phases elapse");

  // Advance 9 phases -> still pending; 10th phase -> completes!
  await phases(9);
  assert.equal(smokeItem.system.wearMode, "carried");
  const doneMsg = String(await phases(1));
  assert.match(doneMsg, /setup completed \(wired, 10" wire; 0 GE while deployed\)/);
  assert.equal(smokeItem.system.wearMode, "laidDown");
  assert.equal(smokeItem.system.ge, 0);
  assert.equal(smokeItem.system.dischargerTrigger.trigger, "wired");
  assert.equal(smokeItem.system.dischargerTrigger.wireLength, 10);

  // Move out of 10" wire reach -> plunger trigger refused
  sapTok.x = 1400; // 12" away
  await assert.rejects(command("triggerPedestrianDischarger", sapper, {itemId: smokeItem.id}), /contact wire does not reach/i);

  // Move back within 10" wire reach -> trigger places smoke field!
  sapTok.x = 700; // 5" away
  const trigSmoke = String(await command("triggerPedestrianDischarger", sapper, {itemId: smokeItem.id}));
  assert.match(trigSmoke, /wired plunger; smoke field placed/);
  assert.equal(smokeItem.system.ammunition.value, 0);
  assert.equal(scene.drawings.contents.some(d => d.getFlag("ballistic-asphalt", "hazard")?.kind === "smoke"), true);

  // Next turn: set up flechette discharger with remote trigger (2 seconds = 10 phases), then test takedown on smoke discharger!
  await phases(5);
  sapTok.x = 200; // back beside smoke discharger at (2, 2)
  const downMsg = String(await command("changePedestrianDischarger", sapper, {itemId: smokeItem.id, mode: "carried"}));
  assert.match(downMsg, /took down Pedestrian smoke discharger.*firing action used/);
  assert.equal(smokeItem.system.wearMode, "carried");
  assert.equal(smokeItem.system.ge, 2);

  await phases(5);
  await command("changePedestrianDischarger", sapper, {itemId: dartItem.id, mode: "laidDown", trigger: "remote"});
  await phases(10);
  assert.equal(dartItem.system.wearMode, "laidDown");
  assert.equal(dartItem.system.dischargerTrigger.trigger, "remote");

  // Remote trigger from 25" away needs 5+ on 2d6. Roll 4 -> miss! Next turn blocked; 2 turns later succeeds!
  sapTok.x = 2700; // 25" away
  scriptDice({twos: [4]});
  const missRemote = String(await command("triggerPedestrianDischarger", sapper, {itemId: dartItem.id}));
  assert.match(missRemote, /missed \(2d6 4 vs 5/);
  assert.equal(dartItem.system.ammunition.value, 1);

  await phases(5); // Turn +1: retry blocked
  await assert.rejects(command("triggerPedestrianDischarger", sapper, {itemId: dartItem.id}), /every other turn/i);

  await phases(5); // Turn +2: retry allowed! Roll 6 vs 5 -> detonates flechette burst!
  scriptDice({twos: [6], ones: [4]});
  const hitRemote = String(await command("triggerPedestrianDischarger", sapper, {itemId: dartItem.id}));
  assert.match(hitRemote, /remote trigger \(2d6 6 vs 5\); its burst resolves at the end of this phase/);
  assert.equal(dartItem.system.ammunition.value, 0);
  assert.equal(encounter().grenades.some(g => g.type === "needles" && g.charge === dartItem.id), true);

  // Phase end resolves the flechette burst against the bystander 1" away!
  const beforeHp = bystander.system.health.value;
  await phases(1);
  assert.ok(bystander.system.health.value < beforeHp, "flechette discharger burst damaged nearby pedestrian");

  // Schema round-trip & template markers
  const reopenedDischarger = await reopened("weapon", dartItem.system);
  assert.equal(reopenedDischarger.dischargerTrigger.trigger, "remote");
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  for (const marker of [
    "data-limpet-beacons", 'data-action="emplaceLimpetBeacon"', 'data-action="toggleLimpetBeacon"',
    "data-pedestrian-discharger-purchase", 'data-action="setupPedestrianDischarger"', 'data-action="buyPedestrianDischarger"',
    "data-pedestrian-discharger-controls", 'data-action="changePedestrianDischarger"', 'data-action="triggerPedestrianDischarger"'
  ]) {
    assert.ok(hbs.includes(marker), marker);
  }
});
