// SPDX-License-Identifier: GPL-3.0-only
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  GRENADE_LAUNCHER_CAPACITY, GRENADE_LAUNCHER_ROUND_WEIGHT, SUPPORTED_LAUNCHER_GRENADES,
  validateGrenadeRounds, grenadeRoundsCost, grenadeRoundsWeight,
  grenadeLauncherFeeds, nextGrenadeRound, consumeGrenadeRound, loadGrenadeFeed
} from "../module/rules/grenade-launcher.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {eligibleTripodPresets} from "../module/rules/personal-tripods.mjs";
import {scene, driver, vehicle, token, command, phases, resetGameplay} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";

beforeEach(() => resetGameplay());

test("grenade launcher rules validate payloads, exact FIFO order, and per-round cost and weight", () => {
  const tenMixed = ["smoke", "paint", "burningOil", "inert", "fragmentation", "needles", "thermal", "smokeFire", "smoke", "fragmentation"];
  assert.equal(tenMixed.length, GRENADE_LAUNCHER_CAPACITY);
  assert.deepEqual(validateGrenadeRounds(tenMixed), tenMixed);
  assert.equal(grenadeRoundsWeight(tenMixed), 10 * GRENADE_LAUNCHER_ROUND_WEIGHT);
  assert.equal(grenadeRoundsCost(tenMixed), 20 + 20 + 75 + 5 + 25 + 20 + 100 + 75 + 20 + 25);

  assert.throws(() => validateGrenadeRounds(["napalm"]), /grenade payload/);
  assert.deepEqual(validateGrenadeRounds(["foam"]), ["foam"]);
  assert.equal(grenadeRoundsCost(["foam"]), 30);
  assert.deepEqual(validateGrenadeRounds(["flash"]), ["flash"]);
  assert.equal(grenadeRoundsCost(["flash"]), 150);
  assert.deepEqual(validateGrenadeRounds(["irritant"]), ["irritant"]);
  assert.equal(grenadeRoundsCost(["irritant"]), 30);
  assert.deepEqual(validateGrenadeRounds(["concussion"]), ["concussion"]);
  assert.equal(grenadeRoundsCost(["concussion"]), 40);
  assert.throws(() => validateGrenadeRounds(Array(11).fill("smoke")), /at most 10/);
  assert.ok(eligibleTripodPresets().includes("grenadeLauncher"),"Classic p. 46 bars only dropped weapons from a tripod");

  const data = {
    ammunition: {value: 2, max: 10},
    grenadeRounds: ["smoke", "thermal"],
    magazines: [{id: "m1", ammunition: {value: 2, max: 10}, grenadeRounds: ["fragmentation", "paint"]}],
    selectedMagazine: "",
    magazineOrder: ["m1"]
  };
  assert.equal(grenadeLauncherFeeds(data).length, 2);
  assert.equal(nextGrenadeRound(data).round, "smoke");

  const after1 = consumeGrenadeRound(data);
  assert.equal(after1.round, "smoke");
  assert.deepEqual(after1.grenadeRounds, ["thermal"]);
  assert.equal(after1.ammunition.value, 1);

  const after2 = consumeGrenadeRound({...data, ...after1});
  assert.equal(after2.round, "thermal");
  assert.deepEqual(after2.grenadeRounds, []);
  assert.equal(after2.ammunition.value, 0);

  // Automatically continues to extra magazine m1 in exact load order
  const after3 = consumeGrenadeRound({...data, ...after2});
  assert.equal(after3.round, "fragmentation");
  assert.equal(after3.selectedMagazine, "m1");
  assert.deepEqual(after3.magazines[0].grenadeRounds, ["paint"]);
  assert.equal(after3.magazines[0].ammunition.value, 1);

  // Fail closed when ammunition.value does not match grenadeRounds.length
  assert.throws(() => grenadeLauncherFeeds({...data, ammunition: {value: 3, max: 10}}), /exact grenade load order/);
  assert.equal(SUPPORTED_LAUNCHER_GRENADES.thermal, 100);
});

test("construction accounts for 240 lb loaded launcher, 55 lb loaded spare magazine, and exact mixed costs", () => {
  const baseline = construction({});
  const launcher = structuredClone(PRESETS.grenadeLauncher);
  const tenRounds = Array(10).fill("fragmentation"); // 10 * $25 = $250, 10 * 4 = 40 lb
  const loaded = loadGrenadeFeed(launcher.system, {rounds: tenRounds, mode: "replace"});
  Object.assign(launcher.system, {ammunition: loaded.ammunition, grenadeRounds: loaded.grenadeRounds});
  const withLauncher = construction({items: [launcher]});
  assert.equal(withLauncher.weight - baseline.weight, 240);
  assert.equal(withLauncher.cost - baseline.cost, 1250);
  assert.equal(withLauncher.usedSpaces - baseline.usedSpaces, 2);

  // Add a full 10-round spare magazine with 10 smoke grenades ($20 each = $200 + $50 hardware = $250, 15 + 40 = 55 lb)
  launcher.system.magazines = [{id: "spare1", ammunition: {value: 10, max: 10}, grenadeRounds: Array(10).fill("smoke")}];
  const withSpare = construction({items: [launcher]});
  assert.equal(withSpare.weight - withLauncher.weight, 55);
  assert.equal(withSpare.cost - withLauncher.cost, 250);
  assert.equal(withSpare.usedSpaces - withLauncher.usedSpaces, 1);

  // Out-of-sync launcher produces a construction error
  launcher.system.ammunition.value = 9;
  const invalid = construction({items: [launcher]});
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.some(e => /exact grenade load order/.test(e)));
});

test("mixed grenade launcher loads, pays for campaign reloads, fires in FIFO order, and resolves each payload", async () => {
  const drv = driver("Launcher driver");
  drv.system.gunnery = 2;
  const ped = driver("Exposed pedestrian");
  ped.system.pedestrian = {pace: "stationary"};
  ped.system.bodyArmor = {value: 10, max: 10};
  const car = vehicle("Launcher car", drv);
  car.system.service = {funds: 500, minutes: 0, log: [], salvaged: [], replacements: []};
  game.actors.push(drv, ped, car);
  await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.grenadeLauncher)]);
  const launcher = car.items.find(item => item.system.kind === "grenadeLauncher");
  token(car, 0, 500, 0); // facing north at (0.25, 5.5)
  token(ped, 0, 100, 0); // north of car in front arc
  canvas.scene = scene;

  // Generic service reload is rejected for mixed grenade launchers
  await assert.rejects(command("service", car, {operation: "reload", target: launcher.id, person: drv.id}), /grenade launcher loading action/);

  // Setup load primary magazine with [smoke:impact, fragmentation:impact]
  const loadReport = await command("loadGrenadeLauncher", car, {itemId: launcher.id, rounds: ["smoke:impact", "fragmentation:impact"]});
  assert.match(loadReport, /\[smoke:impact, fragmentation:impact\]/);
  assert.equal(launcher.system.ammunition.value, 2);
  assert.deepEqual(launcher.system.grenadeRounds, ["smoke:impact", "fragmentation:impact"]);

  // Install an extra magazine and paid-load [burningOil:impact] ($75 + $50 impact fuse = $125)
  await command("magazine", car, {itemId: launcher.id, operation: "add"});
  const spareId = launcher.system.magazines[0].id;
  const paidReport = await command("loadGrenadeLauncher", car, {itemId: launcher.id, magazineId: spareId, rounds: ["burningOil:impact"], paid: true});
  assert.match(paidReport, /\$125 paid/);
  assert.equal(fundsBalance(car.system.service), 375);
  // The service record row reads target, outcome and minutes (#186): a paid load is a completed purchase.
  assert.deepEqual((({operation, target, minutes, success, cost}) => ({operation, target, minutes, success, cost}))(car.system.service.log.at(-1)), {operation: "loadGrenadeLauncher", target: launcher.name, minutes: 0, success: true, cost: 125});
  assert.deepEqual(launcher.system.magazines[0].grenadeRounds, ["burningOil:impact"]);

  await command("start");
  // Ordinary fireWeapon rejects grenadeLauncher
  await assert.rejects(command("attack", car, {itemId: launcher.id, targetUuid: scene.tokens.contents[1].uuid}), /grenade launcher firing action/);

  // Shot 1: pops "smoke:impact", lands in 5 phases, creates smoke drawing
  const shot1 = await command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.25, y: 2});
  assert.match(shot1, /launched smoke grenade \(to hit 7/);
  assert.deepEqual(launcher.system.grenadeRounds, ["fragmentation:impact"]);
  assert.equal(launcher.system.ammunition.value, 1);

  await phases(5);
  assert.ok(scene.drawings.some(d => d.getFlag("ballistic-asphalt", "hazard")?.kind === "smoke"));

  // Shot 2: pops "fragmentation:impact", lands in 5 phases, queues blast damage on exposed pedestrian
  const shot2 = await command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.125, y: 1.125, modifier: 10});
  assert.match(shot2, /launched fragmentation grenade/);
  assert.deepEqual(launcher.system.grenadeRounds, []);
  assert.equal(launcher.system.ammunition.value, 0);

  await phases(5);
  await command("next"); // resolve pending blast damage
  assert.ok(ped.system.bodyArmor.value < 10);

  // Shot 3: automatically switches to spare magazine and pops "burningOil:impact"
  await phases(4);
  const shot3 = await command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.25, y: 3, modifier: 10});
  assert.match(shot3, /launched burningOil grenade/);
  assert.equal(launcher.system.selectedMagazine, spareId);
  assert.equal(launcher.system.magazines[0].ammunition.value, 0);
  assert.deepEqual(launcher.system.magazines[0].grenadeRounds, []);

  await phases(5);
  assert.ok(scene.drawings.some(d => ["oil", "burningOil"].includes(d.getFlag("ballistic-asphalt", "hazard")?.kind)));
});

test("launcher negates maneuver difficulty and rejects unaimed linked-fire bypasses", async () => {
  const drv = driver("Linked driver");
  const foeDrv = driver("Foe driver");
  const car = vehicle("Linked car", drv);
  const foe = vehicle("Foe car", foeDrv);
  game.actors.push(drv, foeDrv, car, foe);
  const rearLauncher = structuredClone(PRESETS.grenadeLauncher);
  rearLauncher.system.mount = "rear";
  await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun), rearLauncher]);
  const gun = car.items.find(item => item.system.kind === "projectile");
  const launcher = car.items.find(item => item.system.kind === "grenadeLauncher");
  await command("loadGrenadeLauncher", car, {itemId: launcher.id, rounds: ["smoke"]});
  await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.weaponLink)]);
  const link = car.items.find(item => item.system.kind === "weaponLink");
  await command("configureLink", car, {itemId: link.id, members: [gun.id, launcher.id], aimedWeapon: gun.id});
  token(car, 0, 500, 0);
  const foeToken = token(foe, 0, 100, 0);
  canvas.scene = scene;

  await command("start");
  // Mixed link with unaimed rear grenade launcher must reject without desyncing ammo/grenadeRounds
  await assert.rejects(command("attack", car, {itemId: link.id, targetUuid: foeToken.uuid}), /grenade launcher firing action/);
  assert.equal(launcher.system.ammunition.value, 1);
  assert.deepEqual(launcher.system.grenadeRounds, ["smoke"]);

  // Maneuver difficulty is applied as a negative penalty in launcher modifiers
  car.system.turnState = {...(car.system.turnState ?? {}), maneuver: 3, maneuverPhase: `${car.system.turnState?.encounter ?? ""}`};
  const {encounter} = await import("../module/services/gameplay.mjs");
  const st = encounter();
  car.system.turnState.maneuverPhase = `${st.id}:${st.turn}:${st.phase}`;
  await command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.25, y: 7});
  const queued = encounter().grenades.at(-1);
  assert.equal(queued.modifiers.maneuver, -3);
  assert.equal(queued.fuse, "timer");
});

test("launcher to-hit 7 governs landing deviation, initialized vehicles require paid loads, and magazineSwitch selects non-empty feeds", async () => {
  const {grenadeDeviation} = await import("../module/rules/grenades.mjs");
  // Deterministic total=7: launcher (required=7) hits (1d6-3, min 0), thrown (required=9) misses by 2 (1d6+1)
  assert.deepEqual(grenadeDeviation({dice: 6, total: 7, required: 7}), {disaster: false, exact: false, formula: "1d6-3", minimum: 0});
  assert.deepEqual(grenadeDeviation({dice: 6, total: 7, required: 9}), {disaster: false, exact: false, formula: "1d6+1", minimum: 0});

  const drv = driver("Precision driver");
  drv.system.gunnery = 1; // +1 skill + 6 (2d6 default 3+3) = 7 total at range 1-3.99 (0 range mod)
  const car = vehicle("Precision car", drv);
  car.system.initialized = true;
  car.system.service = {funds: 200, minutes: 0, log: [], salvaged: [], replacements: []};
  game.actors.push(drv, car);
  await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.grenadeLauncher)]);
  const launcher = car.items.find(item => item.system.kind === "grenadeLauncher");
  token(car, 0, 500, 0);
  canvas.scene = scene;

  // Initialized vehicle rejects unpaid restock and requires paid: true
  await assert.rejects(command("loadGrenadeLauncher", car, {itemId: launcher.id, rounds: ["thermal"]}), /Use paid grenade loading/);
  await command("loadGrenadeLauncher", car, {itemId: launcher.id, rounds: ["smoke"], paid: true});
  await command("magazine", car, {itemId: launcher.id, operation: "add"});
  const spareId = launcher.system.magazines[0].id;
  await command("loadGrenadeLauncher", car, {itemId: launcher.id, magazineId: spareId, rounds: ["paint:impact"], paid: true});

  // Without magazineSwitch, cannot switch away from non-empty primary
  await assert.rejects(command("magazine", car, {itemId: launcher.id, operation: "select", magazineId: spareId}), /magazine selector/);
  await command("magazine", car, {itemId: launcher.id, operation: "selector"});
  await command("magazine", car, {itemId: launcher.id, operation: "select", magazineId: spareId});
  assert.equal(launcher.system.selectedMagazine, spareId);

  // Rejects requesting a free impact fuse on a timer-fused round, and rejects overweight loads
  await command("magazine", car, {itemId: launcher.id, operation: "select", magazineId: ""});
  await command("start");
  await assert.rejects(command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.25, y: 2.5, fuse: "impact"}), /uses a timer fuse/);
  await command("magazine", car, {itemId: launcher.id, operation: "select", magazineId: spareId});

  // Fire selected spare ("paint:impact") at range 3 in -> total = 6 + 1 = 7 vs 7 (1d6-3 formula, NOT 1d6+1)
  car.system.topSpeed = 0; // sentinel to verify acceleration/topSpeed refresh without resetting encounter handling
  car.system.handlingClass = 1;
  car.system.turnState = {...(car.system.turnState ?? {}), driverPenalty: 2};
  const fireReport = await command("fireGrenadeLauncher", car, {itemId: launcher.id, x: 0.25, y: 2.5});
  assert.match(fireReport, /launched paint grenade/);
  assert.ok(car.system.topSpeed > 0);
  assert.equal(car.system.handlingClass, 1);
  assert.equal(car.system.turnState.driverPenalty, 2);
  await phases(5);
  const {encounter} = await import("../module/services/gameplay.mjs");
  const history = encounter().grenadeHistory.at(-1);
  assert.equal(history.landingTotal, 7);
  assert.match(history.landingReport, /total 7 vs 7/);
  assert.match(history.landingReport, /1d6-3/);

  // Overweight chassis load is rejected before mutating weapon or debiting funds
  await command("end");
  car.system.armor.front.max = 200; // pushes midsize vehicle near 4,800 lb limit
  const fundsBefore = fundsBalance(car.system.service);
  await assert.rejects(
    command("loadGrenadeLauncher", car, {itemId: launcher.id, magazineId: spareId, rounds: Array(10).fill("smoke"), paid: true}),
    /maximum chassis load/i
  );
  assert.equal(fundsBalance(car.system.service), fundsBefore);
  assert.equal(launcher.system.magazines[0].ammunition.value, 0);
});

test("WeaponData schema declares grenadeRounds on both the weapon and extra magazines", async () => {
  const prevFoundry = globalThis.foundry;
  class Field { constructor(opts = {}) { this.opts = opts; } }
  class SchemaField extends Field { constructor(fields, opts = {}) { super(opts); this.fields = fields; } }
  class ArrayField extends Field { constructor(element, opts = {}) { super(opts); this.element = element; } }
  globalThis.foundry = {
    ...(prevFoundry ?? {}),
    abstract: {TypeDataModel: class {}},
    data: {
      ...(prevFoundry?.data ?? {}),
      fields: {
        NumberField: Field, StringField: Field, SchemaField, ArrayField,
        BooleanField: Field, ObjectField: Field, AnyField: Field
      }
    }
  };
  try {
    const {WeaponData} = await import("../module/data-models/records.mjs");
    const schema = WeaponData.defineSchema();
    assert.ok("grenadeRounds" in schema, "WeaponData must declare grenadeRounds");
    assert.ok("grenadeRounds" in schema.magazines.element.fields, "WeaponData.magazines must declare grenadeRounds");
  } finally {
    globalThis.foundry = prevFoundry;
  }
});
