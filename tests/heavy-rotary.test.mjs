// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992) p. 20: heavy rotary machine gun (HVMG).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {loadableRounds} from "../module/rules/mixed-loads.mjs";
import {heavyRotaryMountRefusal,heavyRotaryFireHazard,isHeavyRotary,isHeavyRotaryOversized,HEAVY_ROTARY_SOURCE} from "../module/rules/heavy-rotary.mjs";
import {publicationSettingKey,sourceOf,militaryOf} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";

const BOOK = "catalog-from-hell-1992";
const allow = () => {
  const get = game.settings.get;
  game.settings.get = (scope, key) => key === publicationSettingKey(BOOK) ? true : get(scope, key);
};

beforeEach(resetGameplay);

test("heavy rotary machine gun carries verified p. 20 numbers, small-bore port class, and all six MG ammo variants", () => {
  const preset = PRESETS.heavyRotary, data = preset.system;
  assert.deepEqual(sourceOf(preset), HEAVY_ROTARY_SOURCE);
  assert.equal(militaryOf(preset), false);
  assert.equal(isHeavyRotary(preset), true);
  assert.deepEqual(
    [preset.type, data.kind, data.toHit, data.damage, data.cost, data.weight, data.spaces, data.durability, data.ammunition, data.ammoCost, data.ammoWeight, data.areaEffect],
    ["weapon", "projectile", 6, "4d6", 7000, 650, 3, {value: 5, max: 5}, {value: 10, max: 10}, 75, 15, true]
  );
  // Loaded totals match p. 20 and p. 200: $7,750 and 800 lb.
  assert.equal(data.cost + data.ammunition.max * data.ammoCost, 7750);
  assert.equal(data.weight + data.ammunition.max * data.ammoWeight, 800);
  assert.equal(weaponDeclarationClass(data), "smallBore");

  const variants = Object.entries(AMMUNITION_VARIANTS).filter(([, v]) => v.weapons.includes("heavyRotary")).map(([k]) => k).sort();
  assert.deepEqual(variants, ["antipersonnel", "explosiveRounds", "highDensity", "incendiary", "tracer", "training"]);
  assert.equal(PRESETS.heavyRotaryHighDensity.system.damage, "4d6+4");
  assert.equal(PRESETS.heavyRotaryHighDensity.system.ammoCost, 150);
  assert.equal(PRESETS.heavyRotaryHighDensity.system.ammoWeight, 30);
  assert.equal(PRESETS.heavyRotaryIncendiary.system.ammoCost, 112.5);
  assert.equal(PRESETS.heavyRotaryAntipersonnel.system.ammoCost, 375);
  assert.equal(PRESETS.heavyRotaryExplosiveRounds.system.halfBurst, true);
  assert.equal(PRESETS.heavyRotaryTracer.system.damage, "4d6-4");
  assert.equal(PRESETS.heavyRotaryTraining.system.ammoCost, 1);
  assert.equal(isHeavyRotary(PRESETS.heavyRotaryTracer), true);
  assert.equal(isHeavyRotary(PRESETS.heavyRotaryHighDensity), true);
  assert.match(heavyRotaryMountRefusal({...structuredClone(PRESETS.heavyRotaryTracer), system: {...structuredClone(PRESETS.heavyRotaryTracer.system), mount: "left"}}, "van"), /front or rear/);

  const mixed = loadableRounds(data);
  assert.ok(mixed.includes("heavyRotary") && mixed.includes("heavyRotaryHighDensity") && mixed.includes("heavyRotaryIncendiary"));
});

test("mounting rules: front/rear only on non-oversized vehicles; turrets and sides allowed on oversized vehicles", () => {
  const hvmg = (mount, extra = {}) => ({...structuredClone(PRESETS.heavyRotary), system: {...structuredClone(PRESETS.heavyRotary.system), mount, ...extra}});

  // Non-oversized van: front and rear legal; left, right, turret, pod refused.
  assert.equal(heavyRotaryMountRefusal(hvmg("front"), "van"), "");
  assert.equal(heavyRotaryMountRefusal(hvmg("rear"), "van"), "");
  assert.match(heavyRotaryMountRefusal(hvmg("turret"), "van"), /turret-mounted on oversized/);
  assert.match(heavyRotaryMountRefusal(hvmg("left"), "van"), /front or rear/);
  assert.match(heavyRotaryMountRefusal(hvmg("front", {podSide: "left"}), "van"), /front or rear/);
  assert.match(heavyRotaryMountRefusal(hvmg("front", {pintle: true}), "van"), /front or rear/);

  // Oversized bus & oversized hovercraft: turret and side mounts legal.
  assert.equal(isHeavyRotaryOversized("bus30"), true);
  assert.equal(isHeavyRotaryOversized("hoverCargo"), true);
  assert.equal(isHeavyRotaryOversized("van"), false);
  assert.equal(heavyRotaryMountRefusal(hvmg("turret"), "bus30"), "");
  assert.equal(heavyRotaryMountRefusal(hvmg("turretBack"), "bus30"), "");
  assert.equal(heavyRotaryMountRefusal(hvmg("left"), "bus30"), "");
  assert.equal(heavyRotaryMountRefusal(hvmg("turret"), "hoverCargo"), "");

  // Construction enforces mount restrictions on vans, buses, and sidecars.
  const vanFront = construction({body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6", items: [hvmg("front")]});
  assert.equal(vanFront.errors.some(e => /heavy rotary/i.test(e)), false, vanFront.errors.join("; "));
  const vanSide = construction({body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6", items: [hvmg("left")]});
  assert.equal(vanSide.errors.some(e => /front or rear/i.test(e)), true);
  const vanTurret = construction({body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6", items: [PRESETS.turret3, hvmg("turret")]});
  assert.equal(vanTurret.errors.some(e => /turret-mounted on oversized/i.test(e)), true);

  const busTurret = construction({body: "bus30", chassis: "standard", plant: "truckRegular", tire: "standard", items: [PRESETS.turret3, hvmg("turret")]});
  assert.equal(busTurret.errors.some(e => /heavy rotary/i.test(e)), false, busTurret.errors.join("; "));

  const sidecarSide = sidecarConstruction({frame: "heavySidecar", side: "right", armor: {front: 1, rear: 1, left: 1, right: 1, top: 1, underbody: 1}, items: [hvmg("right")]});
  assert.equal(sidecarSide.errors.some(e => /front or rear/i.test(e)), true);
});

test("firing hazard helper: D1 per HVMG on non-oversized, 0 on oversized", () => {
  assert.equal(heavyRotaryFireHazard("van", 1), 1);
  assert.equal(heavyRotaryFireHazard("van", 2), 2);
  assert.equal(heavyRotaryFireHazard("bus30", 2), 0);
  assert.equal(heavyRotaryFireHazard("hoverCargo", 1), 0);
  assert.equal(heavyRotaryFireHazard("van", 0), 0);
});

test("firing an HVMG on a non-oversized vehicle applies a D1 hazard; linked pair applies cumulative D2; bus takes none", async () => {
  allow();
  const gunner = driver("Gunner"), other = driver("Other");
  const van = vehicle("Van", gunner);
  Object.assign(van.system.design, {body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6"});
  van.system.speed = 30; van.system.handling = 3; van.system.handlingClass = 3;
  const mark = vehicle("Target", other);
  game.actors.push(gunner, other, van, mark);
  token(van, 0, 400, 0);
  const target = token(mark, 0, 200, 0);
  canvas.scene = scene;

  await command("preset", van, {preset: "heavyRotary", mount: "front"});
  const gun1 = van.items.at(-1);
  await command("start");
  van.system.speed = 30;
  van.system.handling = 3;
  await command("skipMovement", van);

  const BaseRoll = Roll;
  globalThis.Roll = class extends BaseRoll {
    async evaluate() {
      await super.evaluate();
      if (this.formula === "2d6") { this.total = 10; this.dice = [{results: [{result: 5, active: true}, {result: 5, active: true}]}]; }
      if (this.formula === "4d6") { this.total = 14; this.dice = [{results: [3, 4, 4, 3].map(r => ({result: r, active: true}))}]; }
      if (this.formula === "1d6") { this.total = 6; this.dice = [{results: [{result: 6, active: true}]}]; }
      return this;
    }
  };

  const report1 = await command("attack", van, {itemId: gun1.id, person: gunner.id, targetUuid: target.uuid, side: "rear"});
  assert.match(report1, /heavy rotary machine gun recoil \(D1 hazard\)/i);
  assert.equal(van.system.handling, 2, "D1 hazard reduces handling by 1");
  assert.equal(gun1.system.ammunition.value, 9);

  // Oversized bus firing an HVMG takes no recoil hazard.
  await command("next");
  await command("end");
  const busDriver = driver("BusDriver");
  const bus = vehicle("Bus", busDriver);
  Object.assign(bus.system.design, {body: "bus30", chassis: "standard", plant: "truckRegular", tire: "standard"});
  bus.system.speed = 30; bus.system.handling = 1; bus.system.handlingClass = 1;
  game.actors.push(busDriver, bus);
  token(bus, 100, 400, 0);
  await command("preset", bus, {preset: "heavyRotary", mount: "front"});
  const busGun = bus.items.at(-1);
  await command("start");
  bus.system.speed = 30;
  bus.system.handling = 1;
  await command("skipMovement", van);
  await command("skipMovement", bus);
  const busReport = await command("attack", bus, {itemId: busGun.id, person: busDriver.id, targetUuid: target.uuid, side: "rear"});
  assert.doesNotMatch(busReport, /heavy rotary machine gun recoil/i);
  assert.equal(bus.system.handling, 1, "oversized bus takes no recoil hazard");
});

test("linked pair of HVMGs applies cumulative D2 hazard on a non-oversized vehicle", async () => {
  allow();
  const gunner = driver("Gunner"), other = driver("Other");
  const van = vehicle("Van", gunner);
  Object.assign(van.system.design, {body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6"});
  van.system.speed = 30; van.system.handling = 4; van.system.handlingClass = 4;
  const mark = vehicle("Target", other);
  game.actors.push(gunner, other, van, mark);
  token(van, 0, 400, 0);
  const target = token(mark, 0, 200, 0);
  canvas.scene = scene;

  await command("preset", van, {preset: "heavyRotary", mount: "front"});
  const g1 = van.items.at(-1);
  await command("preset", van, {preset: "heavyRotary", mount: "front"});
  const g2 = van.items.at(-1);
  await command("preset", van, {preset: "weaponLink"});
  const link = van.items.at(-1);
  await command("configureLink", van, {itemId: link.id, members: [g1.id, g2.id]});
  await command("start");
  van.system.speed = 30;
  van.system.handling = 4;
  await command("skipMovement", van);

  const BaseRoll = Roll;
  globalThis.Roll = class extends BaseRoll {
    async evaluate() {
      await super.evaluate();
      if (this.formula === "2d6") { this.total = 10; this.dice = [{results: [{result: 5, active: true}, {result: 5, active: true}]}]; }
      if (this.formula === "4d6") { this.total = 12; this.dice = [{results: [3, 3, 3, 3].map(r => ({result: r, active: true}))}]; }
      if (this.formula === "1d6") { this.total = 6; this.dice = [{results: [{result: 6, active: true}]}]; }
      return this;
    }
  };

  const report = await command("attack", van, {itemId: link.id, person: gunner.id, targetUuid: target.uuid, side: "rear"});
  assert.match(report, /heavy rotary machine gun recoil \(D2 hazard\)/i);
  assert.equal(van.system.handling, 2, "two linked HVMGs impose cumulative D2 hazard");
});

test("HVMG area sweep also imposes a D1 hazard on a non-oversized vehicle", async () => {
  allow();
  const gunner = driver("Gunner"), p1 = driver("Ped1"), p2 = driver("Ped2");
  p1.system.onFoot = true; p2.system.onFoot = true;
  const van = vehicle("Van", gunner);
  Object.assign(van.system.design, {body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6"});
  van.system.speed = 30; van.system.handling = 3; van.system.handlingClass = 3;
  game.actors.push(gunner, p1, p2, van);
  token(van, 0, 400, 0);
  const t1 = token(p1, 0, 200, 0), t2 = token(p2, 25, 200, 0);
  canvas.scene = scene;

  await command("preset", van, {preset: "heavyRotary", mount: "front"});
  const gun = van.items.at(-1);
  await command("start");
  van.system.speed = 30;
  van.system.handling = 3;
  await command("skipMovement", van);
  await command("finishPedestrianMove", p1);
  await command("finishPedestrianMove", p2);

  const BaseRoll = Roll;
  globalThis.Roll = class extends BaseRoll {
    async evaluate() {
      await super.evaluate();
      if (this.formula === "2d6") { this.total = 12; this.dice = [{results: [{result: 6, active: true}, {result: 6, active: true}]}]; }
      if (this.formula === "4d6") { this.total = 12; this.dice = [{results: [3, 3, 3, 3].map(r => ({result: r, active: true}))}]; }
      if (this.formula === "1d6") { this.total = 6; this.dice = [{results: [{result: 6, active: true}]}]; }
      return this;
    }
  };

  const report = await command("areaSweep", van, {itemId: gun.id, person: gunner.id, targetUuids: [t1.uuid, t2.uuid]});
  assert.match(report, /heavy rotary machine gun recoil \(D1 hazard\)/i);
  assert.equal(van.system.handling, 2, "area sweep with HVMG applies D1 recoil hazard");
});
