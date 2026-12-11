// SPDX-License-Identifier: GPL-3.0-only
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  AREA_SWEEP_MAX_SPAN, MINE_BURST_RADIUS,
  areaEffectWeapon, areaSweepDamage, validateSweepCluster, validateCasualtySelection
} from "../module/rules/area-sweeps.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {scene, driver, vehicle, token, command, roadDrawing, resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(() => resetGameplay());

test("area-effect eligibility, damage halving/flamethrower exception, cluster span and contiguous casualty selection follow Classic p. 28", () => {
  assert.equal(AREA_SWEEP_MAX_SPAN, 1);
  assert.equal(MINE_BURST_RADIUS, 1);
  for (const key of ["gun", "rotary", "lightLaser", "mediumLaser", "laser", "heavyLaser", "infraredLaser", "flame", "spikeProjector"]) {
    assert.equal(areaEffectWeapon(PRESETS[key].system), true, `${key} should be area-effect`);
  }
  for (const key of ["cannon", "recoilless", "antiArmor", "rocket", "launcher", "mine", "grenadeLauncher"]) {
    assert.equal(areaEffectWeapon(PRESETS[key].system), false, `${key} should not be area-effect`);
  }
  // Legacy saved item without areaEffect property still matches via PRESETS fallback
  const legacyGun = structuredClone(PRESETS.gun.system);
  delete legacyGun.areaEffect;
  assert.equal(areaEffectWeapon(legacyGun), true);

  // Half rounded up (Classic p. 28 example: 13 -> 7), full damage for flamethrowers
  assert.equal(areaSweepDamage(13), 7);
  assert.equal(areaSweepDamage(1), 1);
  assert.equal(areaSweepDamage(4), 2);
  assert.equal(areaSweepDamage(0), 0);
  assert.equal(areaSweepDamage(13, {flamethrower: true}), 13);

  // 4 pedestrians in a 1-inch line
  const line = [
    {id: "p1", x: 0, y: 0, ownerId: "u1"},
    {id: "p2", x: 0.3, y: 0, ownerId: "u1"},
    {id: "p3", x: 0.6, y: 0, ownerId: "u1"},
    {id: "p4", x: 0.9, y: 0, ownerId: "u1"}
  ];
  assert.equal(validateSweepCluster(line).length, 4);
  assert.throws(() => validateSweepCluster([line[0]]), /at least two/);
  assert.throws(() => validateSweepCluster([line[0], {...line[1], x: 1.2}]), /within one inch/);

  // Contiguous slices allowed; non-contiguous rejected
  assert.deepEqual(validateCasualtySelection(line, 2, ["p3", "p4"]), ["p3", "p4"]);
  assert.deepEqual(validateCasualtySelection(line, 2, ["p2", "p3"]), ["p2", "p3"]);
  assert.throws(() => validateCasualtySelection(line, 2, ["p1", "p3"]), /stand next to each other/);
  assert.throws(() => validateCasualtySelection(line, 2, ["p1", "p4"]), /stand next to each other/);
  assert.throws(() => validateCasualtySelection(line, 2, ["p1", "p2"], {chooser: "attacker", contested: true}), /multiple players/);

  // Multi-owner disagreement delegates to attacker
  const mixedOwners = line.map((p, i) => ({...p, ownerId: i < 2 ? "u1" : "u2"}));
  assert.deepEqual(validateCasualtySelection(mixedOwners, 2, ["p1", "p2"], {chooser: "attacker", contested: true}), ["p1", "p2"]);
  assert.throws(() => validateCasualtySelection(mixedOwners, 2, ["p1", "p2"], {chooser: "defender", contested: true}), /attacker chooses/);
});

test("mine detonation deals 1d6 burst damage to exposed pedestrians within 1 inch and respects cover and range", async () => {
  const drv = driver("Mine driver");
  const nearPed = driver("Near exposed");
  const farPed = driver("Far ped");
  const coveredPed = driver("Covered ped");
  nearPed.system.pedestrian = {pace: "stationary"};
  farPed.system.pedestrian = {pace: "stationary"};
  coveredPed.system.pedestrian = {pace: "stationary", cover: "safe"};
  nearPed.system.bodyArmor = {value: 10, max: 10};
  farPed.system.bodyArmor = {value: 10, max: 10};
  coveredPed.system.bodyArmor = {value: 10, max: 10};
  const car = vehicle("Car", drv);
  car.system.speed = 30;
  game.actors.push(drv, nearPed, farPed, coveredPed, car);
  token(car, 0, 500, 0);
  // Mine centered at (0.25, 4.0) ahead of the north-facing car
  roadDrawing({
    x: 0, y: 375, rotation: 0, shape: {width: 50, height: 50},
    flags: {"ballistic-asphalt": {hazard: {kind: "mine", created: 1, checked: []}}}
  });
  // Near pedestrian ahead of the mine (~0.7 in from mine center, unobstructed)
  token(nearPed, 50, 325, 0);
  // Far pedestrian at 3 in from mine center
  token(farPed, 325, 325, 0);
  // Covered pedestrian ahead of the mine (~0.7 in from mine center, safe cover)
  token(coveredPed, 0, 325, 0);
  canvas.scene = scene;

  await command("start");
  await command("move", car, {kind: "straight", distance: 1});
  await command("next");

  assert.ok(nearPed.system.bodyArmor.value < 10, "Exposed pedestrian within 1 inch must take mine burst damage");
  assert.equal(farPed.system.bodyArmor.value, 10, "Pedestrian beyond 1 inch must not take mine burst damage");
  assert.equal(coveredPed.system.bodyArmor.value, 10, "Covered pedestrian must not take mine burst damage");
});

test("multi-person area sweep queues pending defender casualty selection, blocks phase advance until resolved, and applies half rounded-up damage", async () => {
  const drv = driver("Sweeper");
  drv.system.gunnery = 2;
  const p1 = driver("Ped 1"), p2 = driver("Ped 2"), p3 = driver("Ped 3");
  for (const p of [p1, p2, p3]) {
    p.system.pedestrian = {pace: "stationary"};
    p.system.bodyArmor = {value: 20, max: 20};
  }
  const car = vehicle("Laser car", drv);
  car.system.power = {value: 50, max: 50};
  await car.createEmbeddedDocuments("Item", [
    {name: "Plant", type: "component", system: {kind: "plant", durability: {value: 10, max: 10}}},
    structuredClone(PRESETS.laser),
    structuredClone(PRESETS.cannon)
  ]);
  const laser = car.items.find(i => i.system.kind === "laser");
  const cannon = car.items.find(i => i.system.kind === "projectile");
  game.actors.push(drv, p1, p2, p3, car);
  token(car, 0, 500, 0);
  const t1 = token(p1, 0, 200, 0);
  const t2 = token(p2, 30, 200, 0);
  const t3 = token(p3, 60, 200, 0);
  canvas.scene = scene;

  await command("start");
  // Non-area-effect weapon rejected
  await assert.rejects(command("areaSweep", car, {itemId: cannon.id, targetUuids: [t1.uuid, t2.uuid]}), /Only area-effect weapons/);

  // Deterministic roll sequence: 2 hits + 1 miss, then 3d6 = 13 -> Math.ceil(13/2) = 7 each
  const OrigRoll = globalThis.Roll;
  const results = [
    {total: 10, dice: [5, 5]},
    {total: 9, dice: [4, 5]},
    {total: 2, dice: [1, 1]},
    {total: 13, dice: [5, 4, 4]}
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = results.shift(); this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    const report = await command("areaSweep", car, {itemId: laser.id, targetUuids: [t1.uuid, t2.uuid, t3.uuid]});
    assert.match(report, /2\/3 hits/);
    assert.match(report, /7 damage each/);
  } finally {
    globalThis.Roll = OrigRoll;
  }

  const sweep = encounter().pendingSweeps[0];
  assert.ok(sweep);
  assert.equal(sweep.hits, 2);
  assert.equal(sweep.perVictimDamage, 7);

  // Phase advance and encounter end are blocked while casualty selection is pending
  await assert.rejects(command("next"), /pending area-sweep casualty selection/);
  await assert.rejects(command("end"), /pending area-sweep casualty selection/);

  // Non-contiguous selection [t1, t3] is rejected
  await assert.rejects(command("selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t1.uuid, t3.uuid]}), /stand next to each other/);

  // Contiguous selection [t2, t3] succeeds and resolves 7 damage to p2 and p3 only
  await command("selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t2.uuid, t3.uuid]});
  assert.equal(encounter().pendingSweeps.length, 0);
  await command("next");
  assert.equal(p1.system.bodyArmor.value, 20);
  assert.equal(p2.system.bodyArmor.value, 13);
  assert.equal(p3.system.bodyArmor.value, 13);
});

test("flamethrower area sweep deals full rolled damage to all hit pedestrians", async () => {
  const drv = driver("Flame driver");
  drv.system.gunnery = 3;
  const p1 = driver("Target A"), p2 = driver("Target B");
  for (const p of [p1, p2]) {
    p.system.pedestrian = {pace: "stationary"};
    p.system.bodyArmor = {value: 20, max: 20};
  }
  const car = vehicle("Flame car", drv);
  await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.flame)]);
  const flame = car.items.find(i => i.system.kind === "flame");
  game.actors.push(drv, p1, p2, car);
  token(car, 0, 500, 0);
  const t1 = token(p1, 0, 200, 0);
  const t2 = token(p2, 40, 200, 0);
  canvas.scene = scene;

  await command("start");
  const report = await command("areaSweep", car, {itemId: flame.id, targetUuids: [t1.uuid, t2.uuid], modifier: 10});
  assert.match(report, /2\/2 hits/);
  assert.match(report, /3 damage queued to all 2 targets/); // default 1d6 = 3, full damage (NOT halved to 2)
  await command("next");
  assert.equal(p1.system.bodyArmor.value, 17);
  assert.equal(p2.system.bodyArmor.value, 17);
});

test("WeaponData schema declares areaEffect flag", async () => {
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
    assert.ok("areaEffect" in schema, "WeaponData must declare areaEffect");
  } finally {
    globalThis.foundry = prevFoundry;
  }
});
