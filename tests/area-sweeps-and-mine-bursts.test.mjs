// SPDX-License-Identifier: GPL-3.0-only
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  AREA_SWEEP_MAX_SPAN, MINE_BURST_RADIUS,
  areaEffectWeapon, areaSweepDamage, validateSweepCluster, validateCasualtySelection
} from "../module/rules/area-sweeps.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {encounter, execute} from "../module/services/gameplay.mjs";
import {scene, driver, vehicle, token, command, roadDrawing, resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(() => resetGameplay());

for (const ruleset of ["classic-2014", "deluxe-1985"]) for (const maxRange of [2.3, 3])
test(`${ruleset} sweep checks smoke on the selected line at range ${maxRange}`, async () => {
  resetGameplay({ruleset});
  canvas.scene = scene;
  const pilot = driver("Pilot"), car = vehicle("Car", pilot), first = driver("First"), next = driver("Next");
  for (const p of [first, next]) p.system.pedestrian = {pace: "stationary"};
  game.actors.push(pilot, car, first, next);
  token(car, 0, 500, 0);
  const targets = [token(first, 0, 250, 0), token(next, 50, 275, 0)];
  for (const target of targets) Object.assign(target, {width: 0.25, height: 0.25});
  const [gun] = await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);
  gun.system.maxRange = maxRange;
  await command("start");
  // Smoke covers the first center (2.38 inches away), beyond its reachable near edge.
  roadDrawing({x: 8, y: 258, rotation: 0, shape: {width: 10, height: 10},
    flags: {"ballistic-asphalt": {hazard: {kind: "smoke", created: 1, checked: []}}}});
  // A roll of six just hits in clear air with both stationary bonuses and the pedestrian penalty.
  const report = await command("areaSweep", car, {itemId: gun.id, targetUuids: targets.map(t => t.uuid), modifier: 2});
  assert.match(report, maxRange < 2.38 ? /2\/2 hits/ : /1\/2 hits/);
});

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

test("compact 2D square cluster accepts all adjacent pairs regardless of input order and rejects diagonals", () => {
  const square = [
    {id: "a", x: 0, y: 0, ownerId: "p1"},
    {id: "b", x: 0.3, y: 0, ownerId: "p1"},
    {id: "c", x: 0, y: 0.3, ownerId: "p1"},
    {id: "d", x: 0.3, y: 0.3, ownerId: "p1"}
  ];
  for (const pair of [["a", "b"], ["a", "c"], ["b", "d"], ["c", "d"]]) {
    assert.deepEqual(validateCasualtySelection(square, 2, pair), pair);
  }
  assert.throws(() => validateCasualtySelection(square, 2, ["a", "d"]), /stand next to each other/);
  assert.throws(() => validateCasualtySelection(square, 2, ["b", "c"]), /stand next to each other/);
});

test("area sweep rejects duplicate tokens for the same actor and invalid damage formulas before spending ammo", async () => {
  const drv = driver("Gunner");
  const p1 = driver("Ped A"), p2 = driver("Ped B");
  for (const p of [p1, p2]) {
    p.system.pedestrian = {pace: "stationary"};
    p.system.bodyArmor = {value: 20, max: 20};
  }
  const car = vehicle("Gun car", drv);
  const [gun] = await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);
  game.actors.push(drv, p1, p2, car);
  token(car, 0, 500, 0);
  const t1a = token(p1, 0, 200, 0);
  const t1b = token(p1, 30, 200, 0);
  const t2 = token(p2, 40, 200, 0);
  canvas.scene = scene;

  await command("start");
  const startAmmo = gun.system.ammunition.value;
  await assert.rejects(command("areaSweep", car, {itemId: gun.id, targetUuids: [t1a.uuid, t1b.uuid]}), /each pedestrian actor once/);
  assert.equal(gun.system.ammunition.value, startAmmo);
  assert.ok(!gun.system.lastFired);

  await gun.update({"system.damage": "1d8"});
  await assert.rejects(command("areaSweep", car, {itemId: gun.id, targetUuids: [t1a.uuid, t2.uuid]}), /d6/i);
  assert.equal(gun.system.ammunition.value, startAmmo);
  assert.ok(!gun.system.lastFired);
  assert.ok(!drv.system.lastFired);
});

test("infrared area sweep applies smoke attenuation per selected victim", async () => {
  const drv = driver("IR Gunner");
  drv.system.gunnery = 3;
  const clear = driver("Clear"), smoked = driver("Smoked");
  for (const p of [clear, smoked]) {
    p.system.pedestrian = {pace: "stationary"};
    p.system.bodyArmor = {value: 20, max: 20};
  }
  const car = vehicle("IR car", drv);
  car.system.power = {value: 20, max: 20};
  const irPreset = structuredClone(PRESETS.laser);
  irPreset.system.infrared = true;
  const [, ir] = await car.createEmbeddedDocuments("Item", [
    {name: "Plant", type: "component", system: {kind: "plant", durability: {value: 10, max: 10}}},
    irPreset
  ]);
  game.actors.push(drv, clear, smoked, car);
  token(car, 0, 500, 0);
  const tClear = token(clear, 0, 200, 0);
  const tSmoked = token(smoked, 80, 200, 0);
  // Smoke cloud covering firing line to tSmoked (0.5" along path) but not tClear
  roadDrawing({
    x: 40, y: 300, rotation: 0, shape: {width: 80, height: 50},
    flags: {"ballistic-asphalt": {hazard: {kind: "smoke", placedTurn: 1, expiresTurn: 5, checked: [], contacts: {}}}}
  });
  canvas.scene = scene;

  await command("start");
  // Default 3d6 = 9; clear gets ceil(9/2) = 5 (20->15); smoked crosses >0.5" diagonally -> -2/die (-6) -> 3 -> ceil(3/2) = 2 (20->18)
  await command("areaSweep", car, {itemId: ir.id, targetUuids: [tClear.uuid, tSmoked.uuid], modifier: 10});
  await command("next");
  assert.equal(clear.system.bodyArmor.value, 15);
  assert.equal(smoked.system.bodyArmor.value, 18);
});

test("mine burst evaluates triggering vehicle cover at detonation pose rather than movement endpoint", async () => {
  const drv = driver("Driver"), ped = driver("Bystander");
  ped.system.pedestrian = {pace: "stationary"};
  ped.system.bodyArmor = {value: 20, max: 20};
  const car = vehicle("Runner", drv);
  car.system.speed = 30;
  game.actors.push(drv, ped, car);
  // Car moves north (rotation 0, y decreases) from y=500 to y=400 (1" = 100px)
  // Mine at (0, 450) triggers as front wheels reach it; pedestrian at (0, 390) is within 1" of mine
  // At movement endpoint y=400, car hull (length 1"=100px -> y=350..450) would sit between mine (450) and ped (390)
  // At detonation pose (front wheels at 450 -> car center around y=500), car does NOT block mine (450) to ped (390)
  token(car, 0, 500, 0);
  token(ped, 0, 390, 0);
  roadDrawing({
    x: -25, y: 425, rotation: 0, shape: {width: 50, height: 50},
    flags: {"ballistic-asphalt": {hazard: {kind: "mine", placedTurn: 1, expiresTurn: 99, checked: [], contacts: {}}}}
  });
  canvas.scene = scene;

  await command("start");
  await command("move", car, {kind: "straight", distance: 1});
  await command("next");
  assert.ok(ped.system.bodyArmor.value < 20, "bystander ahead should take mine burst damage using detonation pose for cover");
});

test("direct-contact mine detonating under a vehicle does not self-shield bystanders beside the vehicle", async () => {
  const drv = driver("Driver"), sidePed = driver("Side Bystander");
  sidePed.system.pedestrian = {pace: "stationary"};
  sidePed.system.bodyArmor = {value: 20, max: 20};
  const car = vehicle("OverMine", drv);
  car.system.speed = 30;
  game.actors.push(drv, sidePed, car);
  // Car token at (0, 500) covers x=0..50, y=500..600 (center 25, 550).
  // Mine centered at (25, 525) lies strictly inside the car footprint at detonation.
  // Side bystander token at (60, 475) has center (85, 525), 0.6" directly beside the mine.
  token(car, 0, 500, 0);
  token(sidePed, 60, 475, 0);
  roadDrawing({
    x: 0, y: 500, rotation: 0, shape: {width: 50, height: 50},
    flags: {"ballistic-asphalt": {hazard: {kind: "mine", placedTurn: 1, expiresTurn: 99, checked: [], contacts: {}}}}
  });
  canvas.scene = scene;

  await command("start");
  await command("move", car, {kind: "straight", distance: 1});
  await command("next");
  assert.ok(sidePed.system.bodyArmor.value < 20, "bystander beside the vehicle should not be self-shielded by an under-vehicle mine detonation");
});

test("contested multi-owner sweep requires GM confirmation before attacker can select casualties, and areaEffect: false disables sweep", async () => {
  assert.equal(areaEffectWeapon({...PRESETS.gun.system, areaEffect: false}), false);
  assert.equal(areaEffectWeapon({kind: "projectile", damage: "2d6", toHit: 7}), false);

  const attackerUser = {id: "uAttacker", isGM: false};
  const ownerA = {id: "uA", isGM: false};
  const ownerB = {id: "uB", isGM: false};
  const bystanderUser = {id: "uOther", isGM: false};
  const prevUsers = game.users;
  const gmUser = game.users.activeGM;
  game.users = {activeGM: gmUser, contents: [attackerUser, ownerA, ownerB, bystanderUser, gmUser]};

  const setOwner = (doc, uid) => {
    doc.ownership = {[uid]: 3};
    doc.testUserPermission = (u, level) => Boolean(u.isGM || u.id === uid || level === "OBSERVER");
  };
  const runAs = (user, action, actor, payload = {}) => {
    const st = encounter();
    return execute({action, actorUuid: actor?.uuid, payload: {phase: `${st.id}:${st.turn}:${st.phase}`, ...payload}}, user);
  };

  try {
    const drv = driver("Sweeper");
    setOwner(drv, "uAttacker");
    drv.system.gunnery = 3;
    const p1 = driver("Owner A Ped");
    setOwner(p1, "uA");
    const p2 = driver("Owner B Ped");
    setOwner(p2, "uB");
    for (const p of [p1, p2]) {
      p.system.pedestrian = {pace: "stationary"};
      p.system.bodyArmor = {value: 20, max: 20};
    }
    const car = vehicle("Sweep car", drv);
    setOwner(car, "uAttacker");
    const [gun] = await car.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);
    game.actors.push(drv, p1, p2, car);
    token(car, 0, 500, 0);
    const t1 = token(p1, 0, 200, 0);
    const t2 = token(p2, 40, 200, 0);
    canvas.scene = scene;

    await command("start");

    // 1 hit, 1 miss -> pending sweep across two different owners
    const OrigRoll = globalThis.Roll;
    const results = [
      {total: 10, dice: [5, 5]},
      {total: 2, dice: [1, 1]},
      {total: 4, dice: [4]}
    ];
    globalThis.Roll = class {
      constructor(formula) { this.formula = formula; }
      async evaluate() { const r = results.shift(); this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
    };
    try {
      await runAs(attackerUser, "areaSweep", car, {itemId: gun.id, targetUuids: [t1.uuid, t2.uuid]});
    } finally {
      globalThis.Roll = OrigRoll;
    }

    const sweep = encounter().pendingSweeps[0];
    assert.ok(sweep);

    // Single owner cannot unilaterally choose when multiple players own targets
    await assert.rejects(runAs(ownerA, "selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t1.uuid]}), /Own all swept pedestrians/);
    // Attacker cannot bypass defenders by claiming contested before GM confirms disagreement
    await assert.rejects(runAs(attackerUser, "selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t1.uuid], contested: true}), /Only the GM can confirm multi-owner disagreement/);
    // Non-GM cannot authorize contested mode
    await assert.rejects(runAs(attackerUser, "selectSweepCasualties", car, {sweepId: sweep.id, authorizeContested: true}), /Only the GM can confirm multi-owner disagreement/);
    // GM confirms disagreement
    await runAs(gmUser, "selectSweepCasualties", car, {sweepId: sweep.id, authorizeContested: true});
    // Unrelated non-owner still cannot choose contested casualties
    await assert.rejects(runAs(bystanderUser, "selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t1.uuid], contested: true}), /Only the attacker or GM/);
    // Attacker can now choose casualties after GM confirmation
    await runAs(attackerUser, "selectSweepCasualties", car, {sweepId: sweep.id, selectedTargetUuids: [t2.uuid], contested: true});
    assert.equal(encounter().pendingSweeps.length, 0);
    await command("next");
    assert.equal(p1.system.bodyArmor.value, 20);
    assert.equal(p2.system.bodyArmor.value, 18);
  } finally {
    game.users = prevUsers;
  }
});
