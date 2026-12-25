// SPDX-License-Identifier: GPL-3.0-only
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  SIDECAR_FRAMES, sidecarConstruction, cycleSidecarLinkAllowed, sidecarArc,
  cycleTrikeSizeModifier, trikeTopTargetable, trikeExposedWheelHit,
  cycleFrontRearLocation, cycleSideLocation, sidecarVisible,
  onSidecarSideStrictly, wholeCycleSidecarSplit, sidecarPassThrough,
  cycleBladeOutcome, detachedSidecarStep
} from "../module/rules/cycles-trikes.mjs";
import {construction} from "../module/rules/construction.mjs";
import {vehicleArc} from "../module/rules/vehicles.mjs";
import {linkedWeapons} from "../module/rules/equipment.mjs";
import {PRESETS, CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";
import {encounter, designFor} from "../module/services/gameplay.mjs";
import {scene, driver, vehicle, token, command, resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(() => resetGameplay());

test("sidecar construction, HC addition, separate loads, firing arcs, and link rules follow Classic pp. 52-53", () => {
  assert.equal(SIDECAR_FRAMES.lightSidecar.spaces, 2);
  assert.equal(SIDECAR_FRAMES.heavySidecar.spaces, 3);

  // Light cycle cannot pull a sidecar
  const badLight = construction({body: "cycleLight", plant: "cycle2", suspension: "improved", sidecar: "lightSidecar"});
  assert.equal(badLight.valid, false);
  assert.ok(badLight.errors.some(e => e.includes("medium and heavy cycles")));

  // Medium cycle with heavy suspension (HC 2) + light sidecar with improved suspension (HC 1) -> combined HC 3
  const rocket = structuredClone(PRESETS.lightRocket);
  rocket.system.onSidecar = true;
  rocket.system.mount = "right";
  const good = construction({
    body: "cycleMedium", plant: "cycle3", suspension: "heavy", tire: "standard",
    sidecar: "lightSidecar", sidecarSide: "right", sidecarSuspension: "improved",
    items: [rocket, structuredClone(CYCLE_ACCESSORIES.jettisonJoining)]
  });
  assert.equal(good.valid, true, good.errors.join("; "));
  assert.equal(good.handlingClass, 3);
  assert.equal(good.sidecar.spaces, 2);
  assert.equal(good.sidecar.usedSpaces, 0.5);
  assert.equal(good.weight, good.cycleWeight + good.sidecar.weight);

  // Sidecar extra magazines count toward sidecar weight, cost, and space
  const loadedGun = structuredClone(PRESETS.gun);
  loadedGun.system.onSidecar = true;
  loadedGun.system.mount = "front";
  loadedGun.system.magazines = [
    {id: "m1", ammunition: {value: 20, max: 20}},
    {id: "m2", ammunition: {value: 20, max: 20}},
    {id: "m3", ammunition: {value: 20, max: 20}}
  ];
  const overloadedSidecar = sidecarConstruction({body: "cycleHeavy", frame: "heavySidecar", side: "right", items: [loadedGun]});
  assert.equal(overloadedSidecar.valid, false);
  assert.ok(overloadedSidecar.errors.some(e => e.includes("maximum load")));
  assert.ok(overloadedSidecar.errors.some(e => e.includes("interior space")));

  // Sidecar weapon on wrong side (left when sidecar is on right) is rejected
  const wrongSideGun = structuredClone(PRESETS.gun);
  wrongSideGun.system.onSidecar = true;
  wrongSideGun.system.mount = "left";
  const badMount = sidecarConstruction({body: "cycleMedium", frame: "lightSidecar", side: "right", items: [wrongSideGun]});
  assert.equal(badMount.valid, false);

  // Sidecar arcs
  const src = {x: 0, y: 0, rotation: 0};
  assert.equal(sidecarArc(src, {x: 5, y: 0}, "right", "right"), true);
  assert.equal(sidecarArc(src, {x: -5, y: 0}, "left", "right"), false);
  assert.equal(vehicleArc(src, {x: 5, y: 0}, "right", "cycleMedium", {onSidecar: true, sidecarSide: "right"}), true);
  assert.equal(vehicleArc(src, {x: 5, y: 0}, "right", "cycleMedium", {onSidecar: false}), false);

  // Cycle-to-sidecar weapon links allowed only when both are dropped weapons
  const cycleGun = {id: "w1", type: "weapon", system: {kind: "projectile", mount: "front", location: "equipment", onSidecar: false, durability: {value: 3}}};
  const scGun = {id: "w2", type: "weapon", system: {kind: "projectile", mount: "front", location: "equipment", onSidecar: true, durability: {value: 3}}};
  const cycleOil = {id: "w3", type: "weapon", system: {kind: "oil", mount: "rear", location: "equipment", onSidecar: false, durability: {value: 3}}};
  const scSmoke = {id: "w4", type: "weapon", system: {kind: "smoke", mount: "rear", location: "equipment", onSidecar: true, durability: {value: 3}}};
  assert.equal(cycleSidecarLinkAllowed([cycleGun, scGun]), false);
  assert.equal(cycleSidecarLinkAllowed([cycleOil, scSmoke]), true);
  const link = {id: "l1", type: "component", system: {kind: "smartLink", location: "equipment", durability: {value: 1}, linkMembers: ["w1", "w2"]}};
  assert.throws(() => linkedWeapons([cycleGun, scGun, link], "l1"), /cycle weapon cannot be linked to a sidecar weapon/);
});

test("cycle/trike targeting size modifiers, hit location tables, sidecar visibility, and blades follow Classic pp. 26-27, 53", () => {
  assert.equal(cycleTrikeSizeModifier({body: "cycleHeavy", firerArc: "front"}), -3);
  assert.equal(cycleTrikeSizeModifier({body: "cycleHeavy", firerArc: "left"}), -2);
  assert.equal(cycleTrikeSizeModifier({body: "trikeLight", firerArc: "front", side: "top"}), -5);
  assert.equal(cycleTrikeSizeModifier({body: "trikeXL", firerArc: "right", side: "right"}), 0);
  assert.equal(cycleTrikeSizeModifier({body: "cycleHeavy", firerArc: "front", targetType: "tire"}), 0);
  assert.equal(cycleTrikeSizeModifier({body: "trikeLight", firerArc: "front", side: "top", targetType: "turret"}), 0);

  assert.equal(trikeTopTargetable({firerArc: "front"}), true);
  assert.equal(trikeTopTargetable({firerArc: "left"}), true);
  assert.equal(trikeTopTargetable({firerArc: "rear"}), false);

  assert.deepEqual(trikeExposedWheelHit({reversed: false, side: "front", roll: 11}), {wheelHit: true, tireCorner: "front"});
  assert.deepEqual(trikeExposedWheelHit({reversed: false, side: "front", roll: 10}), {wheelHit: false, tireCorner: null});
  assert.deepEqual(trikeExposedWheelHit({reversed: true, side: "rear", roll: 12}), {wheelHit: true, tireCorner: "rear"});

  assert.deepEqual(cycleFrontRearLocation(11, "front"), {kind: "tire", tireCorner: "front"});
  assert.deepEqual(cycleFrontRearLocation(10, "rear"), {kind: "armor", side: "rear"});
  assert.deepEqual(cycleSideLocation(5), {kind: "driver"});
  assert.deepEqual(cycleSideLocation(7), {kind: "plant"});
  assert.deepEqual(cycleSideLocation(9, {weaponCount: 0}), {kind: "reroll"});
  assert.deepEqual(cycleSideLocation(9, {weaponCount: 2, weaponPick: 1}), {kind: "weapon", weaponIndex: 1});
  assert.deepEqual(cycleSideLocation(12, {tirePick: 1}), {kind: "tire", tireIndex: 1});

  assert.equal(sidecarVisible("right", 90), true);
  assert.equal(sidecarVisible("right", 0), true);
  assert.equal(sidecarVisible("right", 20), true);
  assert.equal(sidecarVisible("right", 340), true);
  assert.equal(sidecarVisible("right", 270), false);
  assert.equal(onSidecarSideStrictly("right", 0), false);
  assert.equal(onSidecarSideStrictly("right", 20), false);
  assert.equal(onSidecarSideStrictly("right", 160), false);
  assert.equal(onSidecarSideStrictly("right", 90), true);
  assert.equal(wholeCycleSidecarSplit(4), "cycle");
  assert.equal(wholeCycleSidecarSplit(5), "sidecar");
  assert.equal(sidecarPassThrough(2, 2), true);
  assert.equal(sidecarPassThrough(3, 2), false);

  assert.deepEqual(cycleBladeOutcome({speed: 60, ram: true}), {hit: true, bonusDamage: 2, hazard: 0});
  assert.deepEqual(cycleBladeOutcome({speed: 60, die: 3}), {hit: true, damage: 3, hazard: 2});
  assert.deepEqual(cycleBladeOutcome({speed: 60, die: 4}), {hit: false, damage: 0, hazard: 0});
  assert.deepEqual(detachedSidecarStep(25), {nextSpeed: 20, crashCheckRequired: true, stopped: false});
});

test("cycle weapon hits use Classic p. 26 exposed location tables and sidecar pass-through", async () => {
  const atkDrv = driver("Attacker");
  atkDrv.system.gunnery = 4;
  const attacker = vehicle("Attacker car", atkDrv);
  const [cannon] = await attacker.createEmbeddedDocuments("Item", [structuredClone(PRESETS.cannon)]);

  const cycDrv = driver("Cyclist");
  cycDrv.system.health = {value: 3, max: 3};
  const cycle = vehicle("Heavy cycle", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  cycle.system.tires = [{label: "Tire 1", corner: "front", value: 4, max: 4}, {label: "Tire 2", corner: "rear", value: 4, max: 4}];
  cycle.system.sidecar = {attached: true, frame: "lightSidecar", side: "right", spaces: 2};
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: f === "left" || f === "right" ? 10 : 0, max: f === "left" || f === "right" ? 10 : 0, metal: 0, metalMax: 0}]));
  await cycle.createEmbeddedDocuments("Item", [{name: "Plant", type: "component", system: {kind: "plant", durability: {value: 4, max: 4}}}]);
  const plant = cycle.items.find(i => i.system.kind === "plant");

  game.actors.push(atkDrv, attacker, cycDrv, cycle);
  // Attacker positioned to the LEFT of the cycle (opposite the right-mounted sidecar)
  token(attacker, 0, 500, 90);
  const tCycle = token(cycle, 200, 500, 0);
  canvas.scene = scene;

  await command("start");
  // Cannot target right-mounted sidecar from the left side
  await assert.rejects(command("attack", attacker, {itemId: cannon.id, targetUuid: tCycle.uuid, targetType: "sidecar"}), /opposite side/);

  // Attack cycle from left side: hit (2d6=12), damage 3d6=10, side location 2d6=6 (plant, 4 DP -> 6 excess), pass-through 1d6=2 <= 2 (hits sidecar left armor!)
  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 12, dice: [6, 6]}, // to-hit
    {total: 10, dice: [4, 3, 3]}, // damage
    {total: 6, dice: [3, 3]}, // cycle side table -> power plant (4 DP)
    {total: 2, dice: [2]}, // sidecar pass-through 1d6 <= 2 -> hits sidecar!
    {total: 6, dice: [3, 3]}, // control roll if any
    {total: 6, dice: [3, 3]}
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [3, 3]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    await command("attack", attacker, {itemId: cannon.id, targetUuid: tCycle.uuid, modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.equal(plant.system.durability.value, 0, "cycle power plant should absorb 4 DP");
  assert.equal(cycle.system.sidecarArmor.left.value, 4, "6 excess damage should pass through to opposite-side sidecar left armor (10 -> 4)");
});

test("trike top targeting rejects rear shots, auto-hits exposed turret, and front/rear 11-12 hits exposed single wheel", async () => {
  const atkDrv = driver("Shooter");
  atkDrv.system.gunnery = 4;
  const shooter = vehicle("Shooter car", atkDrv);
  const [gun] = await shooter.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);

  const trkDrv = driver("Triker");
  const trike = vehicle("Light trike", trkDrv);
  trike.system.design = {body: "trikeLight", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "resistant", armorType: "plastic", wheels: 3, budget: 0, reversed: false};
  trike.system.tires = [
    {label: "Tire 1", corner: "front", value: 9, max: 9},
    {label: "Tire 2", corner: "rear-left", value: 9, max: 9},
    {label: "Tire 3", corner: "rear-right", value: 9, max: 9}
  ];
  game.actors.push(atkDrv, shooter, trkDrv, trike);
  // Shooter directly BEHIND trike (trike facing north rotation 0, shooter south at y=700 facing north 0)
  const tShooter = token(shooter, 200, 700, 0);
  const tTrike = token(trike, 200, 500, 0);
  canvas.scene = scene;

  await command("start");
  await assert.rejects(command("attack", shooter, {itemId: gun.id, targetUuid: tTrike.uuid, side: "top"}), /cannot be targeted from behind/);

  // Move shooter in FRONT of trike (y=300 facing south 180)
  await tShooter.update({y: 300, rotation: 180});
  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 12, dice: [6, 6]}, // to-hit
    {total: 4, dice: [4]}, // 1d6 damage
    {total: 11, dice: [5, 6]} // trike front exposed-wheel roll -> 11 hits front wheel!
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [3, 3]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    await command("attack", shooter, {itemId: gun.id, targetUuid: tTrike.uuid, side: "front", modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.equal(trike.system.tires[0].value, 5, "trike front 2d6=11 should strike exposed front wheel (9 -> 5)");
  assert.equal(trike.system.armor.front.value, 20, "trike front armor should remain untouched when exposed wheel is hit");
});

test("jettisonSidecar detaches sidecar, breaks cycle-sidecar links, disables sidecar weapons, and cycleBladePass strikes adjacent pedestrians", async () => {
  const cycDrv = driver("Rider");
  const ped = driver("Walker");
  ped.system.pedestrian = {pace: "stationary"};
  ped.system.bodyArmor = {value: 20, max: 20};
  const cycle = vehicle("Sidecar bike", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "improved", sidecarArmorType: "plastic"};
  for (const face of ["left", "right", "top", "underbody"]) cycle.system.armor[face] = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.armor.front = {value: 10, max: 10, metal: 0, metalMax: 0};
  cycle.system.armor.rear = {value: 10, max: 10, metal: 0, metalMax: 0};
  cycle.system.speed = 60;
  cycle.system.handling = 3;
  cycle.system.handlingClass = 3;
  const scGunData = structuredClone(PRESETS.gun);
  scGunData.system.onSidecar = true;
  scGunData.system.mount = "front";
  const cycOilData = structuredClone(PRESETS.oil);
  cycOilData.system.onSidecar = false;
  await cycle.createEmbeddedDocuments("Item", [
    scGunData,
    cycOilData,
    structuredClone(CYCLE_ACCESSORIES.jettisonJoining),
    structuredClone(CYCLE_ACCESSORIES.cycleBlades),
    {name: "Link", type: "component", system: {kind: "weaponLink", location: "equipment", durability: {value: 1, max: 1}, linkMembers: []}}
  ]);
  const scGun = cycle.items.find(i => i.system.onSidecar);
  const cycOil = cycle.items.find(i => i.system.kind === "oil");
  const link = cycle.items.find(i => i.system.kind === "weaponLink");
  await link.update({"system.linkMembers": [scGun.id, cycOil.id]});

  await command("build", cycle);
  assert.equal(cycle.system.handlingClass, 3);
  assert.equal(cycle.system.sidecar.attached, true);

  game.actors.push(cycDrv, ped, cycle);
  token(cycle, 200, 500, 0);
  const tPed = token(ped, 250, 300, 0);
  canvas.scene = scene;

  await command("start");
  await command("move", cycle, {kind: "straight", distance: 1});
  await command("move", cycle, {kind: "straight", distance: 1});
  // Cycle blade adjacent pass at 60 mph: default 1d6 = 3 (hit!) -> 3 damage + D2 hazard
  const bladeReport = await command("cycleBladePass", cycle, {targetUuid: tPed.uuid});
  assert.match(bladeReport, /3 damage queued/);
  // Repeating cycleBladePass against the same pedestrian in the same phase is rejected
  await assert.rejects(command("cycleBladePass", cycle, {targetUuid: tPed.uuid}), /already been checked/);

  // Jettison sidecar
  const jettisonReport = await command("jettisonSidecar", cycle, {});
  assert.match(jettisonReport, /sidecar jettisoned at 60 mph/);
  assert.equal(cycle.system.sidecar.attached, false);
  assert.equal(cycle.system.design.sidecar, "heavySidecar", "original sidecar frame preserved for post-encounter recovery");
  assert.equal(designFor(cycle).valid, true, "cycle design remains valid after jettisoning sidecar");
  assert.equal(cycle.system.handlingClass, -1, "HC drops by 1 while preserving untrained cyclist driverPenalty (0 -> -1)");
  assert.equal(link.system.linkMembers.length, 0, "cycle-to-sidecar link members cleared on jettison");
  assert.equal(encounter().detachedSidecars.length, 1);

  // Detached sidecar vehicular weapon cannot fire even on a fresh turn (including areaSweep)
  await command("next");
  assert.equal(ped.system.bodyArmor.value, 17, "pedestrian took 3 blade damage at phase end");
  await cycDrv.update({"system.lastFired": ""});
  await cycle.update({"system.speed": 0, "system.turnState.crash": null});
  await assert.rejects(command("attack", cycle, {itemId: scGun.id, targetUuid: tPed.uuid}), /detached sidecar/);
  await assert.rejects(command("areaSweep", cycle, {itemId: scGun.id, targetUuids: [tPed.uuid, tPed.uuid]}), /detached sidecar/);

  // Advance remaining phases through turn end (phase 5) -> detached sidecar decelerates 60 -> 55 mph
  for (let i = 0; i < 4; i++) await command("next");
  assert.equal(cycle.system.sidecar.detachedSpeed, 55, "detached sidecar should decelerate by 5 mph at turn end");
  assert.equal(encounter().detachedSidecars[0].speed, 55);

  // Rebuilding between encounters reattaches the sidecar, restores combined HC (3), and preserves sidecar damage
  await command("end");
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: f === "front" ? 6 : 0, max: f === "front" ? 10 : 0, metal: 0, metalMax: 0}]));
  // As if those 10 points had been bought and installed (#23: armor beyond the record is refused).
  cycle.system.installedArmor.sidecar.front.plastic = 10;
  await command("build", cycle);
  assert.equal(cycle.system.sidecar.attached, true);
  assert.equal(cycle.system.handlingClass, 3, "rebuilding after jettison recalculates HC for the reattached sidecar");
  assert.equal(cycle.system.sidecarArmor.front.max, 10, "sidecarArmor design field flows into built sidecar armor");
  assert.equal(cycle.system.sidecarArmor.front.value, 6, "sidecar armor damage persists across rebuild instead of silently repairing");

  // Removing the sidecar from the design and rebuilding clears stale runtime attachment
  await cycle.deleteEmbeddedDocuments("Item", [scGun.id, cycle.items.find(i => i.system.kind === "jettisonJoining").id]);
  // As a paid removal does, the built-sidecar record changes with the design (Sacha, 2026-12-23).
  await cycle.update({"system.design.sidecar": "", "system.originalConstruction.sidecar": "", "system.originalConstruction.sidecarSuspension": "", "system.originalConstruction.sidecarSide": ""});
  await command("build", cycle);
  assert.equal(cycle.system.sidecar.attached, false, "clearing design.sidecar resets stale sidecar attachment on rebuild");
});

test("VehicleData and WeaponData schemas declare sidecar and onSidecar fields", async () => {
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
    const {VehicleData, WeaponData} = await import("../module/data-models/records.mjs");
    const vSchema = VehicleData.defineSchema();
    assert.ok("sidecar" in vSchema, "VehicleData must declare sidecar state");
    assert.ok("sidecarArmor" in vSchema, "VehicleData must declare sidecarArmor");
    assert.ok("sidecar" in vSchema.design.fields, "VehicleData.design must declare sidecar");
    assert.ok("sidecarSide" in vSchema.design.fields, "VehicleData.design must declare sidecarSide");
    const wSchema = WeaponData.defineSchema();
    assert.ok("onSidecar" in wSchema, "WeaponData must declare onSidecar");
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

test("whole-cycle fire from the sidecar side splits 1-4 cycle / 5-6 sidecar and direct sidecar targeting damages sidecar armor", async () => {
  const atkDrv = driver("Shooter");
  atkDrv.system.gunnery = 4;
  const shooter = vehicle("Shooter car", atkDrv);
  const [gun] = await shooter.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);

  const cycDrv = driver("Cyclist");
  const cycle = vehicle("Heavy cycle", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  cycle.system.tires = [{label: "Tire 1", corner: "front", value: 4, max: 4}, {label: "Tire 2", corner: "rear", value: 4, max: 4}];
  cycle.system.sidecar = {attached: true, frame: "lightSidecar", side: "right", spaces: 2};
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: f === "left" || f === "right" ? 10 : 0, max: f === "left" || f === "right" ? 10 : 0, metal: 0, metalMax: 0}]));

  game.actors.push(atkDrv, shooter, cycDrv, cycle);
  // Shooter to the RIGHT of the cycle (facing west 270, firing at right-mounted sidecar side)
  token(shooter, 400, 500, 270);
  const tCycle = token(cycle, 200, 500, 0);
  canvas.scene = scene;

  await command("start");
  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 12, dice: [6, 6]}, // to-hit
    {total: 4, dice: [4]}, // 1d6 damage
    {total: 5, dice: [5]} // whole-cycle 1d6 split -> 5 hits sidecar!
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [3, 3]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    await command("attack", shooter, {itemId: gun.id, targetUuid: tCycle.uuid, modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.equal(cycle.system.sidecarArmor.right.value, 6, "whole-cycle 1d6=5 should route 4 damage to sidecar right armor (10 -> 6)");
});

test("fireWeapon applies exact Classic p. 26-27 size modifiers for cycle front (-3) and light trike top (-5) without double-counting", async () => {
  const atkDrv = driver("Marksman");
  const shooter = vehicle("Marksman car", atkDrv);
  const [gun1, gun2] = await shooter.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun), structuredClone(PRESETS.gun)]);

  const cycDrv = driver("Cyclist");
  const cycle = vehicle("Light cycle", cycDrv);
  cycle.system.design = {body: "cycleLight", chassis: "standard", suspension: "heavy", plant: "cycle2", tire: "standard", armorType: "plastic", wheels: 2, budget: 0};

  const trkDrv = driver("Triker");
  const trike = vehicle("Light trike", trkDrv);
  trike.system.design = {body: "trikeLight", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "resistant", armorType: "plastic", wheels: 3, budget: 0, reversed: false};

  game.actors.push(atkDrv, shooter, cycDrv, cycle, trkDrv, trike);
  token(shooter, 200, 300, 180); // facing south
  const tCycle = token(cycle, 140, 500, 0); // facing north -> shooter in cycle's front arc
  const tTrike = token(trike, 260, 500, 0); // facing north -> shooter in trike's front arc
  canvas.scene = scene;

  await command("start");
  const cycleReport = await command("attack", shooter, {itemId: gun1.id, targetUuid: tCycle.uuid});
  assert.match(cycleReport, /"size":-3\b/, "cycle front shot should apply exact -3 size modifier");
  await atkDrv.update({"system.lastFired": ""});
  const trikeTopReport = await command("attack", shooter, {itemId: gun2.id, targetUuid: tTrike.uuid, side: "top"});
  assert.match(trikeTopReport, /"size":-5\b/, "light trike top shot from front should apply exact -5 size modifier (-3 front -2 top)");
});

test("crew action assigns sidecarPassenger, accounts for sidecar load/space, and penetrating sidecar hits injure the passenger", async () => {
  const atkDrv = driver("Shooter");
  atkDrv.system.gunnery = 4;
  const shooter = vehicle("Shooter car", atkDrv);
  const [gun] = await shooter.createEmbeddedDocuments("Item", [structuredClone(PRESETS.gun)]);

  const cycDrv = driver("Cyclist");
  const scRider = driver("Sidecar Rider");
  scRider.system.health = {value: 3, max: 3};
  scRider.system.bodyArmor = {value: 0, max: 0};
  const cycle = vehicle("Passenger bike", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  for (const face of ["left", "right", "top", "underbody"]) cycle.system.armor[face] = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.armor.front = {value: 5, max: 5, metal: 0, metalMax: 0};
  cycle.system.armor.rear = {value: 5, max: 5, metal: 0, metalMax: 0};
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: 0, max: 0, metal: 0, metalMax: 0}]));

  game.actors.push(atkDrv, shooter, cycDrv, scRider, cycle);
  await command("crew", cycle, {person: scRider.id, role: "sidecarPassenger"});
  assert.equal(cycle.system.sidecar.passengerId, scRider.id);
  assert.equal(cycle.system.crew.some(m => m.actorId === scRider.id), false, "sidecar passenger is not in cycle crew");
  await command("build", cycle);
  assert.equal(designFor(cycle).sidecar.usedSpaces, 1, "a passenger in an unarmed sidecar takes one space (Classic p. 51)");

  token(shooter, 400, 500, 270);
  const tCycle = token(cycle, 200, 500, 0);
  canvas.scene = scene;
  await command("start");
  await command("attack", shooter, {itemId: gun.id, targetUuid: tCycle.uuid, targetType: "sidecar", modifier: 10});
  await command("next");
  assert.ok(scRider.system.health.value < 3, "penetrating sidecar hit should injure the assigned sidecar passenger");
});

test("sidecarPassenger can fire sidecar-mounted weapons but not cycle-mounted weapons, and built reversed trike rear 11-12 hits rear wheel", async () => {
  const cycDrv = driver("Cyclist");
  const scRider = driver("Sidecar Gunner");
  scRider.system.gunnery = 3;
  const cycle = vehicle("Gunner bike", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  for (const face of ["left", "right", "top", "underbody"]) cycle.system.armor[face] = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.armor.front = {value: 5, max: 5, metal: 0, metalMax: 0};
  cycle.system.armor.rear = {value: 5, max: 5, metal: 0, metalMax: 0};
  const scGunData = structuredClone(PRESETS.gun);
  scGunData.system.onSidecar = true;
  scGunData.system.mount = "front";
  const cycGunData = structuredClone(PRESETS.gun);
  cycGunData.system.onSidecar = false;
  cycGunData.system.mount = "front";
  await cycle.createEmbeddedDocuments("Item", [scGunData, cycGunData]);
  const scGun = cycle.items.find(i => i.system.onSidecar);
  const cycGun = cycle.items.find(i => !i.system.onSidecar);

  const trkDrv = driver("RevTriker");
  const revTrike = vehicle("Reversed trike", trkDrv);
  revTrike.system.design = {body: "trikeMedium", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "resistant", armorType: "plastic", wheels: 3, budget: 0, reversed: true};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) revTrike.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};

  game.actors.push(cycDrv, scRider, cycle, trkDrv, revTrike);
  await command("crew", cycle, {person: scRider.id, role: "sidecarPassenger"});
  await command("build", cycle);
  await command("build", revTrike);
  assert.equal(revTrike.system.tires[2].corner, "rear");

  token(cycle, 200, 500, 0);
  const tTrike = token(revTrike, 200, 300, 0); // cycle directly behind reversed trike
  canvas.scene = scene;

  await command("start");
  // Sidecar passenger cannot fire cycle-mounted weapon
  await assert.rejects(command("attack", cycle, {itemId: cycGun.id, person: scRider.id, targetUuid: tTrike.uuid}), /only fire sidecar-mounted weapons/);

  // Sidecar passenger fires sidecar-mounted weapon at reversed trike's rear -> 2d6=12 hits exposed rear tire (index 2)!
  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 12, dice: [6, 6]}, // to-hit
    {total: 4, dice: [4]}, // 1d6 damage
    {total: 12, dice: [6, 6]} // reversed trike rear exposed-wheel roll -> 12 hits rear tire!
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [3, 3]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    await command("attack", cycle, {itemId: scGun.id, person: scRider.id, targetUuid: tTrike.uuid, modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.equal(revTrike.system.tires[0].value, revTrike.system.tires[0].max, "front-left tire should be untouched");
  assert.equal(revTrike.system.tires[2].value, revTrike.system.tires[2].max - 4, "built reversed trike rear tire (index 2) should take 4 damage");
});

test("personal weapon attack against a sidecar cycle applies size modifier and whole-cycle split, and cycle collision spares sidecar passenger", async () => {
  const ped = driver("Pedestrian Shooter");
  ped.system.pedestrian = {pace: "stationary"};
  ped.system.gunnery = 4;
  await ped.createEmbeddedDocuments("Item", [{
    name: "Heavy rifle", type: "weapon",
    system: {kind: "personalWeapon", personal: true, ge: 2, damage: "2d6", toHit: 7, maxRange: 20, vehicleEffect: "full", durability: {value: 2, max: 2}, ammunition: {value: 10, max: 10}}
  }]);
  const rifle = ped.items[0];

  const cycDrv = driver("Cyclist");
  const scRider = driver("Sidecar Rider");
  scRider.system.health = {value: 3, max: 3};
  const cycle = vehicle("Sidecar cycle", cycDrv);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "heavySidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  for (const face of ["left", "right", "top", "underbody"]) cycle.system.armor[face] = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.armor.front = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.armor.rear = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: f === "left" || f === "right" ? 10 : 0, max: f === "left" || f === "right" ? 10 : 0, metal: 0, metalMax: 0}]));

  game.actors.push(ped, cycDrv, scRider, cycle);
  await command("crew", cycle, {person: scRider.id, role: "sidecarPassenger"});
  await command("build", cycle);

  token(ped, 350, 500, 270); // to the right of the cycle (sidecar side)
  const tCycle = token(cycle, 200, 500, 0);
  canvas.scene = scene;

  await command("start");
  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 12, dice: [6, 6]}, // to-hit
    {total: 5, dice: [3, 2]}, // 2d6 damage
    {total: 6, dice: [6]} // whole-cycle 1d6 split -> 6 hits sidecar!
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [3, 3]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  let report;
  try {
    report = await command("personalAttack", ped, {itemId: rifle.id, targetUuid: tCycle.uuid, modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.match(report, /"size":-2\b/, "personal attack against cycle side applies -2 size modifier");
  assert.equal(cycle.system.sidecarArmor.right.value, 5, "personal attack whole-cycle split 1d6=6 damages sidecar right armor (10 -> 5)");

  // Non-weapon collision damage against the cycle itself spares the sidecar passenger
  await command("damage", cycle, {side: "front", amount: 20, collision: true});
  assert.equal(scRider.system.health.value, 3, "cycle collision via prepareVehicleDamage must not injure the sidecar passenger");

  // Jettison rejects while an occupied sidecar passenger is aboard
  await cycle.createEmbeddedDocuments("Item", [structuredClone(CYCLE_ACCESSORIES.jettisonJoining)]);
  await assert.rejects(command("jettisonSidecar", cycle, {}), /Disembark the sidecar passenger/);

  // Personal weapon with vehicleEffect: "none" deals 0 damage to both cycle and sidecar (deterministic roll)
  await ped.createEmbeddedDocuments("Item", [{
    name: "Light pistol", type: "weapon",
    system: {kind: "personalWeapon", personal: true, ge: 1, damage: "1d6", toHit: 7, maxRange: 20, vehicleEffect: "none", durability: {value: 1, max: 1}, ammunition: {value: 10, max: 10}}
  }]);
  const pistol = ped.items.at(-1);
  await ped.update({"system.lastFired": ""});
  const plant = cycle.items.find(i => i.system.kind === "plant");
  const cycleFrontBefore = cycle.system.armor.front.value;
  const plantBefore = plant.system.durability.value;
  const driverBefore = cycDrv.system.health.value;
  const sidecarBefore = cycle.system.sidecarArmor.right.value;
  const pistolRolls = [
    {total: 12, dice: [6, 6]}, // guaranteed hit
    {total: 6, dice: [6]} // rolled 6 damage, scaled to 0 by vehicleEffect: "none"
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = pistolRolls.shift() ?? {total: 6, dice: [6]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  let pistolReport;
  try {
    pistolReport = await command("personalAttack", ped, {itemId: pistol.id, targetUuid: tCycle.uuid, modifier: 10});
    await command("next");
  } finally {
    globalThis.Roll = OrigRoll;
  }
  assert.match(pistolReport, /0 damage queued/, "vehicleEffect: none at range queues 0 damage");
  assert.equal(cycle.system.armor.front.value, cycleFrontBefore, "vehicleEffect: none weapon must not damage cycle armor");
  assert.equal(plant.system.durability.value, plantBefore, "vehicleEffect: none weapon must not damage cycle power plant");
  assert.equal(cycDrv.system.health.value, driverBefore, "vehicleEffect: none weapon must not injure cycle driver");
  assert.equal(cycle.system.sidecarArmor.right.value, sidecarBefore, "vehicleEffect: none weapon must not damage sidecar armor");
  assert.equal(scRider.system.health.value, 3, "vehicleEffect: none weapon must not injure sidecar passenger");
});

test("cycle side-table power plant destruction settles dependent equipment and configureLink rejects invalid cycle-sidecar links", async () => {
  const d1 = driver("Rider");
  const cycle = vehicle("Settled Cycle", d1);
  cycle.system.design = {body: "cycleHeavy", chassis: "standard", suspension: "heavy", plant: "cycle3", tire: "standard", armorType: "plastic", wheels: 2, budget: 0, sidecar: "lightSidecar", sidecarSide: "right", sidecarSuspension: "light", sidecarArmorType: "plastic"};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) cycle.system.armor[face] = {value: 0, max: 0, metal: 0, metalMax: 0};
  cycle.system.sidecarArmor = Object.fromEntries(["front", "rear", "left", "right", "top", "underbody"].map(f => [f, {value: 0, max: 0, metal: 0, metalMax: 0}]));
  const tc = {name: "Targeting Computer", type: "component", system: {kind: "targetingComputer", location: "equipment", weight: 5, cost: 1000, spaces: 0, requiresPlant: true, durability: {value: 1, max: 1}}};
  const link = {name: "Smart Link", type: "component", system: {kind: "smartLink", location: "equipment", weight: 1, cost: 500, spaces: 0, durability: {value: 1, max: 1}, linkMembers: []}};
  const cGun = {name: "Cycle MG", type: "weapon", system: {kind: "projectile", mount: "front", location: "equipment", onSidecar: false, damage: "1d6", toHit: 7, weight: 150, cost: 1000, spaces: 1, durability: {value: 3, max: 3}, ammunition: {value: 20, max: 20}}};
  const sGun = {name: "Sidecar MG", type: "weapon", system: {kind: "projectile", mount: "front", location: "equipment", onSidecar: true, damage: "1d6", toHit: 7, weight: 150, cost: 1000, spaces: 1, durability: {value: 3, max: 3}, ammunition: {value: 20, max: 20}}};
  await cycle.createEmbeddedDocuments("Item", [tc, link, cGun, sGun]);
  const linkItem = cycle.items.find(i => i.system.kind === "smartLink");
  const cycleGun = cycle.items.find(i => i.name === "Cycle MG");
  const sidecarGun = cycle.items.find(i => i.name === "Sidecar MG");
  await assert.rejects(
    command("configureLink", cycle, {itemId: linkItem.id, members: [cycleGun.id, sidecarGun.id]}),
    /cycle weapon cannot be linked to a sidecar weapon/
  );

  await command("build", cycle, {});
  game.actors.push(d1, cycle);
  token(cycle, 0, 0, 0);
  canvas.scene = scene;
  await command("start");

  const plant = cycle.items.find(i => i.system.kind === "plant");
  const computer = cycle.items.find(i => i.system.kind === "targetingComputer");
  assert.ok(plant.system.durability.value > 0);
  assert.equal(computer.system.durability.value, 1);

  const OrigRoll = globalThis.Roll;
  const rolls = [
    {total: 7, dice: [4, 3]}, // side table 7 -> power plant
    {total: 6, dice: [6]} // pass-through 1d6=6 > 2 -> misses sidecar
  ];
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { const r = rolls.shift() ?? {total: 6, dice: [6]}; this.total = r.total; this.dice = [{results: r.dice.map(result => ({result}))}]; return this; }
  };
  try {
    await command("damage", cycle, {side: "left", amount: plant.system.durability.value + 5, weapon: true});
  } finally {
    globalThis.Roll = OrigRoll;
  }

  assert.equal(plant.system.durability.value, 0, "side-table hit destroys cycle power plant");
  assert.equal(computer.system.durability.value, 0, "settleDependents disables targeting computer when cycle power plant is destroyed");

  // Sidecar passenger with unsupported rules.schemaVersion is rejected by startEncounter via ruleDocuments
  await command("end");
  const badRider = driver("Unsupported Rider");
  game.actors.push(badRider);
  await command("crew", cycle, {person: badRider.id, role: "sidecarPassenger"});
  badRider.system.rules = {edition: "classic-2014", schemaVersion: 99};
  await assert.rejects(command("start"), /schema|unsupported|rules/i);
});
