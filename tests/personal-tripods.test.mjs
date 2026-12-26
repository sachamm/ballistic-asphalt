// SPDX-License-Identifier: GPL-3.0-only
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  TRIPOD_MAX_SPACES, TRIPOD_CARRY_GE, TRIPOD_CARGO_SPACES, TRIPOD_EXTRA_MAGAZINE_GE,
  TRIPOD_GUNSHIELD_GE, TRIPOD_GUNSHIELD_MAX_POINTS,
  eligibleTripodPresets, tripodMountSpec, tripodWeapon, tripodMagazine,
  tripodCarryBulk, tripodGunnery, tripodShieldInterception, activeTripodShield
} from "../module/rules/personal-tripods.mjs";
import {personalLoad,personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {storageMove} from "../module/rules/personal-storage.mjs";
import {construction} from "../module/rules/construction.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {injurePerson} from "../module/services/medical.mjs";
import {saved, scene, driver, vehicle, token, command, phases, resetGameplay} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";

beforeEach(() => resetGameplay());

test("tripod mount specifications enforce Classic space, cost, bulk, cargo and gunshield limits", () => {
  const eligible = eligibleTripodPresets();
  assert.ok(eligible.includes("gun"));
  assert.ok(eligible.includes("rotary"));
  assert.ok(eligible.includes("lightLaser"));
  assert.ok(eligible.includes("laser"));
  assert.ok(!eligible.includes("cannon"));
  assert.ok(!eligible.includes("antiArmor"));
  assert.ok(!eligible.includes("heavyLaser"));
  assert.ok(!eligible.includes("mine"));
  assert.ok(!eligible.includes("oil"));
  assert.ok(!eligible.includes("smoke"));

  const single = tripodMountSpec("gun");
  assert.equal(single.weaponSpaces, 1);
  assert.equal(single.tripodSurcharge, 100);
  assert.equal(single.unloadedCost, 1100);
  assert.equal(single.loadedCost, 1600);
  assert.equal(single.ge, TRIPOD_CARRY_GE);
  assert.equal(single.cargoSpaces, TRIPOD_CARGO_SPACES);
  assert.equal(single.requiresBattery, false);

  const shielded = tripodMountSpec("gun", {gunshieldArmor: 10});
  assert.equal(shielded.shieldPoints, TRIPOD_GUNSHIELD_MAX_POINTS);
  assert.equal(shielded.shieldCost, 100);
  assert.equal(shielded.shieldWeight, 40);
  assert.equal(shielded.unloadedCost, 1200);
  assert.equal(shielded.ge, TRIPOD_CARRY_GE + TRIPOD_GUNSHIELD_GE);

  const linked = tripodMountSpec(["gun", "gun"], {gunshieldArmor: 5});
  assert.equal(linked.weaponSpaces, TRIPOD_MAX_SPACES);
  assert.equal(linked.tripodSurcharge, 200);
  assert.equal(linked.linkCost, 50);
  assert.equal(linked.shieldCost, 50);
  assert.equal(linked.unloadedCost, 2300);

  const beam = tripodMountSpec("lightLaser");
  assert.equal(beam.requiresBattery, true);

  assert.throws(() => tripodMountSpec("cannon"), /tripod weapon preset/);
  assert.throws(() => tripodMountSpec(["rotary", "gun"]), /at most two spaces/);
  const pair = tripodWeapon(["gun", "gun"], {gunshieldArmor: 5});
  assert.equal(personalLoadedPrice(pair), linked.loadedCost);
  assert.equal(pair.system.weight, linked.weight - linked.ammoWeight);
  assert.equal(personalLoad([pair]), 6);
  assert.equal(pair.system.spaces, 2);
  assert.equal(pair.system.tripodLinked[0].rounds, 20);
  assert.equal(tripodWeapon(Array(6).fill("miniRocket")).system.tripodLinked.length, 5);
  assert.throws(() => tripodWeapon(Array(7).fill("miniRocket")), /at most two spaces/);
  assert.throws(() => tripodWeapon(["targetingLaser", "gun"]), /targeting aid/);
  assert.throws(() => tripodMountSpec("gun", {gunshieldArmor: 11}), /Tripod gunshield armor/);
  assert.throws(() => tripodMountSpec("gun", {gunshieldArmor: -1}), /Tripod gunshield armor/);
});

test("tripod weapons, extra magazines and backpacks enforce carrying bulk and storage boundaries", () => {
  const gun = {id: "t1", ...tripodWeapon("gun")};
  const mag = {id: "m1", ...tripodMagazine("gun")};
  assert.equal(gun.system.ge, 5);
  assert.equal(gun.system.spaces, 2);
  assert.equal(mag.system.ge, TRIPOD_EXTRA_MAGAZINE_GE);
  assert.equal(mag.system.cost, 50 + 20 * 25);
  assert.equal(mag.system.weight, 15 + 20 * 2.5);
  assert.equal(personalLoad([gun]), 5);
  assert.equal(personalLoad([gun, mag]), 7);
  gun.system.wearMode = "laidDown";
  mag.system.wearMode = "laidDown";
  assert.equal(tripodCarryBulk(gun), 0);
  assert.equal(tripodCarryBulk(mag), 0);
  assert.equal(personalLoad([gun, mag]), 0);

  const pack = {id: "pack", ...structuredClone(PERSONAL_PRESETS.backpack)};
  pack.system.wearMode = "laidDown";
  gun.system.wearMode = "carried";
  assert.throws(() => storageMove([pack, gun], gun.id, pack.id), /supported equipment/);

  assert.throws(() => tripodMagazine("rocket"), /Disposable/);
  assert.throws(() => tripodMagazine("lightLaser"), /ammunition magazines/);
});

test("tripod gunnery uses Gunner skill with -2 untrained penalty and wounded penalty", () => {
  assert.equal(tripodGunnery({gunnery: -1, health: {value: 3}}), -2);
  assert.equal(tripodGunnery({gunnery: 0, health: {value: 3}}), 0);
  assert.equal(tripodGunnery({gunnery: 2, health: {value: 3}}), 2);
  assert.equal(tripodGunnery({gunnery: 2, health: {value: 2}}), 0);
  assert.equal(tripodGunnery({gunnery: -1, health: {value: 2}}), -4);
});

test("tripod gunshield intercepts on 1-4 as a vehicular component and bypasses on 5-6", () => {
  assert.deepEqual(
    tripodShieldInterception({amount: 3, shieldDP: 5, die: 4, vehicleEffect: "none"}),
    {intercepted: true, effective: 0, shieldDamage: 0, remainingShieldDP: 5, overflow: 0}
  );
  assert.deepEqual(
    tripodShieldInterception({amount: 5, shieldDP: 1, die: 2, vehicleEffect: "half"}),
    {intercepted: true, effective: 2, shieldDamage: 1, remainingShieldDP: 0, overflow: 1}
  );
  assert.deepEqual(
    tripodShieldInterception({amount: 7, shieldDP: 4, die: 1, vehicleEffect: "full"}),
    {intercepted: true, effective: 7, shieldDamage: 4, remainingShieldDP: 0, overflow: 3}
  );
  assert.deepEqual(
    tripodShieldInterception({amount: 7, shieldDP: 4, die: 5, vehicleEffect: "full"}),
    {intercepted: false, effective: 7, shieldDamage: 0, remainingShieldDP: 4, overflow: 7}
  );
  assert.deepEqual(
    tripodShieldInterception({amount: 7, shieldDP: 0, die: 1, vehicleEffect: "full"}),
    {intercepted: false, effective: 7, shieldDamage: 0, remainingShieldDP: 0, overflow: 7}
  );
});

test("vehicle construction allocates three spaces for tripod gunners and two cargo spaces for tripod weapons", () => {
  const baseline = construction({body: "van", crew: 2, gunners: 1, passengers: 0, items: []});
  const withTripodGunner = construction({body: "van", crew: 2, gunners: 1, tripodOperators: 1, passengers: 0, items: []});
  assert.equal(withTripodGunner.usedSpaces - baseline.usedSpaces, 1);

  const cargoTripod = tripodWeapon("gun");
  cargoTripod.system.location = "cargo";
  const withCargo = construction({body: "van", crew: 1, gunners: 0, items: [cargoTripod]});
  assert.equal(withCargo.cargoUsed, 2);

  assert.throws(() => construction({body: "van", crew: 1, gunners: 0, tripodOperators: 1}), /among the vehicle's gunners/);
});

test("tripod purchase, deploy, external magazine reload and on-foot firing work end to end", async () => {
  const operator = driver("Tripod operator");
  operator.system.gunnery = 2;
  operator.system.campaign = {funds: 3000, log: []};
  operator.system.pedestrian = {pace: "stationary"};
  const targetDriver = driver("Far target");
  targetDriver.system.pedestrian = {pace: "stationary"};
  targetDriver.system.bodyArmor = {value: 20, max: 20};
  game.actors.push(operator, targetDriver);
  token(operator, 0, 3000, 0);
  const target = token(targetDriver, 0, 0, 0); // 30 inches away (> 20-inch hand-weapon max)
  canvas.scene = scene;

  const buyReport = await command("buyTripod", operator, {preset: "gun", gunshieldArmor: 5});
  assert.match(buyReport, /\$1650/);
  assert.equal(fundsBalance(operator.system.campaign), 1350);
  const tripod = operator.items.at(-1);
  assert.equal(tripod.system.ge, 6);
  assert.equal(tripod.system.tripodShield.value, 5);

  await assert.rejects(command("buyTripodMagazine", operator, {itemId: tripod.id}), /6-GE carrying limit/);
  await command("changeTripod", operator, {itemId: tripod.id, mode: "laidDown"});
  assert.equal(tripod.system.ge, 0);
  await assert.rejects(command("removePersonal", operator, {itemId: tripod.id}), /Pick up this deployed tripod/);

  await command("buyTripodMagazine", operator, {itemId: tripod.id});
  const mag = operator.items.at(-1);
  assert.equal(fundsBalance(operator.system.campaign), 800);
  await command("changeTripod", operator, {itemId: mag.id, mode: "laidDown"});
  tripod.system.ammunition.value = 18;

  await command("start");
  const fireReport = await command("fireTripod", operator, {itemId: tripod.id, targetUuid: target.uuid, modifier: 10});
  assert.match(fireReport, /"skill":2/);
  assert.match(fireReport, /hit/);
  assert.equal(tripod.system.ammunition.value, 17);
  await assert.rejects(command("reloadTripod", operator, {itemId: tripod.id, magazineId: mag.id}), /firing action/);

  await phases(5);
  const reloadReport = await command("reloadTripod", operator, {itemId: tripod.id, magazineId: mag.id});
  assert.match(reloadReport, /loaded 3 rounds/);
  assert.equal(tripod.system.ammunition.value, 20);
  assert.equal(mag.system.ammunition.value, 17);
});

test("powered tripod weapons require a battery on foot and reject normal vehicle passengers", async () => {
  const shooter = driver("Beam operator");
  shooter.system.gunnery = -1;
  shooter.system.pedestrian = {pace: "stationary"};
  const victim = driver("Target");
  victim.system.pedestrian = {pace: "stationary"};
  game.actors.push(shooter, victim);
  token(shooter, 0, 400, 0);
  const target = token(victim, 0, 0, 0);
  canvas.scene = scene;

  await command("setupTripod", shooter, {preset: "lightLaser", initialMode: "laidDown"});
  const laser = shooter.items.at(-1);
  await command("start");
  await assert.rejects(command("fireTripod", shooter, {itemId: laser.id, targetUuid: target.uuid}), /operational battery/);

  await shooter.createEmbeddedDocuments("Item", [{
    name: "Tripod battery",
    type: "component",
    system: {personal: true, kind: "tripodBattery", ge: 0, wearMode: "laidDown", storagePose: laser.system.storagePose, power: {value: 5, max: 5}, durability: {value: 1, max: 1}}
  }]);
  const battery = shooter.items.at(-1);
  const report = await command("fireTripod", shooter, {itemId: laser.id, batteryId: battery.id, targetUuid: target.uuid, modifier: 10});
  assert.match(report, /"skill":-2/);
  assert.equal(battery.system.power.value, 4);
});

test("vehicle tripod operation requires a dedicated three-space tripodGunner rather than a passenger", async () => {
  const drv = driver("Driver");
  const pax = driver("Passenger");
  const foe = driver("Foe");
  foe.system.pedestrian = {pace: "stationary"};
  const van = vehicle("Van", drv);
  van.system.design.body = "van";
  van.system.crew.push({actorId: pax.id, role: "passenger"});
  pax.system.onFoot = false;
  pax.system.seatedVehicle = van.uuid;
  game.actors.push(drv, pax, foe, van);
  token(van, 0, 400, 0);
  const target = token(foe, 400, 400, 0); // right arc of van facing north
  canvas.scene = scene;

  await command("setupTripod", pax, {preset: "gun"});
  const tripod = pax.items.at(-1);
  const designPax = designFor(van);
  await command("start");
  await assert.rejects(command("fireTripod", pax, {itemId: tripod.id, targetUuid: target.uuid, firingSide: "right"}), /normal passenger cannot operate/);
  await command("end");

  await command("crew", van, {person: pax.id, role: "tripodGunner"});
  const designTripod = designFor(van);
  assert.equal(designTripod.usedSpaces - designPax.usedSpaces, 3); // a passenger in the cargo area -> tripodGunner 3 spaces
  await command("start");
  // Ground-deployed tripod cannot be fired from inside a moving vehicle
  tripod.system.wearMode = "laidDown";
  tripod.system.storagePose = {scene: scene.id, x: 0, y: 4, scale: 100};
  await assert.rejects(command("fireTripod", pax, {itemId: tripod.id, targetUuid: target.uuid, firingSide: "right"}), /Pick up this ground-deployed tripod/);
  tripod.system.wearMode = "carried";
  tripod.system.storagePose = {};
  const report = await command("fireTripod", pax, {itemId: tripod.id, targetUuid: target.uuid, firingSide: "right", modifier: 10});
  assert.match(report, /hit/);
  assert.equal(tripod.system.ammunition.value, 19);
  // A tripod gunner's shot is a vehicle weapon's, not a hand weapon's, for what the fight earns.
  assert.deepEqual(saved.fight.now.origins, [{vehicle: van.uuid, person: pax.uuid, skill: "gunnery", hand: false}]);

  // Vehicle tripod beam requires an operational installed plant, not a cargo spare
  await command("next");
  await command("end");
  await command("removePersonal", pax, {itemId: tripod.id});
  await command("setupTripod", pax, {preset: "lightLaser"});
  const vanLaser = pax.items.at(-1);
  van.items.unshift(
    {id: "cargo-plant", type: "component", system: {kind: "plant", location: "cargo", durability: {value: 10, max: 10}}},
    {id: "broken-plant", type: "component", system: {kind: "plant", location: "equipment", durability: {value: 0, max: 10}}}
  );
  await command("start");
  await assert.rejects(command("fireTripod", pax, {itemId: vanLaser.id, targetUuid: target.uuid, firingSide: "right"}), /Insufficient vehicle power/);
});

test("deployed tripod gunshield intercepts weapon hits as vehicular armor before personal injury", async () => {
  const operator = driver("Shielded gunner");
  operator.system.pedestrian = {pace: "stationary"};
  operator.system.health = {value: 3, max: 3};
  operator.system.bodyArmor = {value: 0, max: 0};
  game.actors.push(operator);
  token(operator, 0, 400, 0);
  canvas.scene = scene;

  await command("setupTripod", operator, {preset: "gun", gunshieldArmor: 3});
  const tripod = operator.items.at(-1);
  await command("changeTripod", operator, {itemId: tripod.id, mode: "laidDown"});
  const pose = tripod.system.storagePose;

  // Out of reach: gunshield does not intercept even on die 1
  const farHit = await injurePerson(operator, 1, {active: true, id: "e1", turn: 1, phase: 1}, {
    weaponHit: true, vehicleEffect: "full", tripodShieldInterceptionDie: 1,
    pose: {...pose, x: pose.x + 2}
  });
  assert.doesNotMatch(farHit, /tripod gunshield/);
  assert.equal(tripod.system.tripodShield.value, 3);
  assert.equal(operator.system.health.value, 2);
  operator.system.health.value = 3;

  // Pistol (vehicleEffect "none") intercepted on 1-4: 0 shield damage, 0 operator injury
  const pistolHit = await injurePerson(operator, 2, {active: true, id: "e1", turn: 1, phase: 1}, {
    weaponHit: true, vehicleEffect: "none", tripodShieldInterceptionDie: 3, pose
  });
  assert.match(pistolHit, /tripod gunshield 1d6 3, 0 shield damage \(3 DP left\), 0 overflow/);
  assert.equal(tripod.system.tripodShield.value, 3);
  assert.equal(operator.system.health.value, 3);

  // SMG (vehicleEffect "half") intercepted on 1-4: 5 -> 2 shield damage, 0 overflow
  const smgHit = await injurePerson(operator, 5, {active: true, id: "e1", turn: 1, phase: 1}, {
    weaponHit: true, vehicleEffect: "half", tripodShieldInterceptionDie: 4, pose
  });
  assert.match(smgHit, /tripod gunshield 1d6 4, 2 shield damage \(1 DP left\), 0 overflow/);
  assert.equal(tripod.system.tripodShield.value, 1);
  assert.equal(operator.system.health.value, 3);

  // Vehicular hit (vehicleEffect "full") intercepted on 1-4: 3 -> 1 shield damage (0 left), 2 overflow to operator
  const cannonHit = await injurePerson(operator, 3, {active: true, id: "e1", turn: 1, phase: 1}, {
    weaponHit: true, vehicleEffect: "full", tripodShieldInterceptionDie: 1, pose
  });
  assert.match(cannonHit, /tripod gunshield 1d6 1, 1 shield damage \(0 DP left\), 2 overflow/);
  assert.equal(tripod.system.tripodShield.value, 0);
  assert.equal(operator.system.health.value, 1);
});

test("activeTripodShield fails closed without matching scene poses and setupTripod rejects unpositioned deployment", async () => {
  const operator = driver("No-scene operator");
  game.actors.push(operator);
  canvas.scene = null;
  await assert.rejects(command("setupTripod", operator, {preset: "gun", gunshieldArmor: 5, initialMode: "laidDown"}), /Place this character on a scene/);
  await command("setupTripod", operator, {preset: "gun", gunshieldArmor: 5});
  const carriedTripod = operator.items.at(-1);
  await assert.rejects(command("changeTripod", operator, {itemId: carriedTripod.id, mode: "laidDown"}), /Place this character on a scene/);

  const unpositioned = {
    system: {onFoot: true},
    items: [{type: "weapon", system: {personal: true, kind: "tripodWeapon", wearMode: "laidDown", durability: {value: 3}, tripodShield: {value: 5, max: 5}, storagePose: {}}}]
  };
  assert.equal(activeTripodShield(unpositioned, {scene: "s1", x: 1, y: 1, scale: 100}), null);
  assert.equal(activeTripodShield(unpositioned, null), null);
});

test("personalAttack rejects tripod weapons and queues real vehicleEffect through advancePhase against gunshields", async () => {
  const attacker = driver("Attacker");
  attacker.system.pedestrian = {pace: "stationary"};
  const defender = driver("Defender");
  defender.system.pedestrian = {pace: "stationary"};
  defender.system.health = {value: 3, max: 3};
  defender.system.bodyArmor = {value: 0, max: 0};
  game.actors.push(attacker, defender);
  token(attacker, 0, 400, 0);
  const defToken = token(defender, 0, 0, 0);
  canvas.scene = scene;

  await command("setupTripod", attacker, {preset: "gun", initialMode: "laidDown"});
  const tripod = attacker.items.at(-1);
  await command("setupPersonal", attacker, {preset: "heavyPistol"});
  const pistol = attacker.items.at(-1);
  await command("setupTripod", defender, {preset: "gun", gunshieldArmor: 5, initialMode: "laidDown"});
  const defShield = defender.items.at(-1);

  await command("start");
  await assert.rejects(command("personalAttack", attacker, {itemId: tripod.id, targetUuid: defToken.uuid}), /tripod firing action/);

  // Pistol has vehicleEffect: "none"; default fixture Roll returns 3 (intercepted on 1-4) -> 0 shield damage, 0 injury
  await command("personalAttack", attacker, {itemId: pistol.id, targetUuid: defToken.uuid, modifier: 10});
  const phaseReport = await command("next");
  assert.match(phaseReport, /tripod gunshield 1d6 3, 0 shield damage \(5 DP left\), 0 overflow/);
  assert.equal(defShield.system.tripodShield.value, 5);
  assert.equal(defender.system.health.value, 3);
});

test("tripod rocket pods fire full salvos, burst weapons hit nearby pedestrians, and projected spikes preserve restrictions", async () => {
  const operator = driver("Heavy operator");
  operator.system.gunnery = 2;
  operator.system.pedestrian = {pace: "stationary"};
  const bystander = driver("Bystander");
  bystander.system.pedestrian = {pace: "stationary"};
  bystander.system.bodyArmor = {value: 20, max: 20};
  const foeDriver = driver("Foe driver");
  const foeCar = vehicle("Foe car", foeDriver);
  game.actors.push(operator, bystander, foeDriver, foeCar);
  token(operator, 0, 1000, 0);
  const carToken = token(foeCar, 0, 0, 0);
  token(bystander, 100, 150, 0); // exposed near the southern impact point, inside 2-inch burst radius
  canvas.scene = scene;

  await command("setupTripod", operator, {preset: "rocketPod", initialMode: "laidDown"});
  const pod = operator.items.at(-1);
  pod.system.durability.value = 2; // 4 live rockets max per rocketPodSize(2, 6)
  await command("setupTripod", operator, {preset: "spikeProjector", initialMode: "laidDown"});
  const spikes = operator.items.at(-1);
  await command("setupTripod", operator, {preset: "recoilless", initialMode: "laidDown"});
  const rl = operator.items.at(-1);

  await command("start");
  // Projected spikes reject vehicle body targets and apply -4 to tire shots
  await assert.rejects(command("fireTripod", operator, {itemId: spikes.id, targetUuid: carToken.uuid, targetType: "body"}), /Projected spikes cannot target vehicle armor/);
  const spikeReport = await command("fireTripod", operator, {itemId: spikes.id, targetUuid: carToken.uuid, targetType: "tire", tire: 0, modifier: 12});
  assert.match(spikeReport, /"other":8/); // modifier 12 - 4 projected-spike penalty

  // Next turn: rocket pod fires full salvo (4 rockets) and empties pod
  await phases(5);
  const podReport = await command("fireTripod", operator, {itemId: pod.id, targetUuid: carToken.uuid, modifier: 10});
  assert.equal(pod.system.rockets, 0);
  assert.equal(pod.system.ammunition.value, 0);
  assert.match(podReport, /burst/);
  await command("next");
  assert.ok(bystander.system.bodyArmor.value < 20);

  // Next turn: recoilless burst hits nearby pedestrian
  await phases(4);
  const beforeArmor = bystander.system.bodyArmor.value;
  await command("fireTripod", operator, {itemId: rl.id, targetUuid: carToken.uuid, modifier: 10});
  await command("next");
  assert.ok(bystander.system.bodyArmor.value < beforeArmor);
});

test("data-model schemas declare all tripod fields and permit the tripodGunner crew role", async () => {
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
    const {VehicleData, WeaponData, ComponentData} = await import("../module/data-models/records.mjs");
    const vehicleSchema = VehicleData.defineSchema();
    const crewRoleField = vehicleSchema.crew.element.fields.role;
    assert.equal(crewRoleField.opts.choices, undefined);

    const weaponSchema = WeaponData.defineSchema();
    for (const key of ["tripodShield", "wearMode", "storagePose", "personalProfile", "ammunition", "vehicleEffect", "personal", "ge", "kind"]) {
      assert.ok(key in weaponSchema, `WeaponData must declare ${key}`);
    }
    assert.ok(weaponSchema.wearMode.opts.choices.includes("laidDown"));
    assert.ok(weaponSchema.wearMode.opts.choices.includes("carried"));

    const componentSchema = ComponentData.defineSchema();
    for (const key of ["wearMode", "storagePose", "personalProfile", "ammunition", "power", "personal", "ge", "kind"]) {
      assert.ok(key in componentSchema, `ComponentData must declare ${key}`);
    }
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

test("a seated tripod gunner needs its carrier counter named when the vehicle has two", async () => {
  const drv = driver("Driver"), pax = driver("Gunner"), foe = driver("Foe");
  foe.system.pedestrian = {pace: "stationary"};
  const van = vehicle("Van", drv);
  van.system.design.body = "van";
  van.system.crew.push({actorId: pax.id, role: "tripodGunner"});
  pax.system.onFoot = false;
  pax.system.seatedVehicle = van.uuid;
  game.actors.push(drv, pax, foe, van);
  const first = token(van, 0, 400, 0);
  token(van, 800, 800, 0); // a second counter of the same vehicle
  const target = token(foe, 400, 400, 0);
  canvas.scene = scene;
  await command("setupTripod", pax, {preset: "gun"});
  const tripod = pax.items.at(-1);
  await command("start");
  const order = {itemId: tripod.id, targetUuid: target.uuid, firingSide: "right", modifier: 10};
  await assert.rejects(command("fireTripod", pax, order), /This record has 2 counters on one scene/);
  await assert.rejects(command("fireTripod", pax, {...order, carrierTokenUuid: target.uuid}), /Select this vehicle's owned scene token first/);
  assert.equal(tripod.system.ammunition.value, 20, "nothing fired");
  assert.match(await command("fireTripod", pax, {...order, carrierTokenUuid: first.uuid}), /hit/);
  assert.equal(tripod.system.ammunition.value, 19);
});
