// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,saved} from "./support/gameplay-fixture.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {MAX_CLASSIC_CONTROL_HANDLING,MAX_CONTROL_HANDLING,controlHandlingColumns,controlTarget,controlRequirement,controlCheck,recoverHandling} from "../module/rules/handling.mjs";
import {salvageMetalPlatePlan,metalPlateInstallPlan,reworkScrapMetal,metalPatchPlan} from "../module/rules/dueltrack-metal.mjs";
import {
  ARTICULATED_MOUNT_SPEC,RING_MOUNT_SPEC,LOW_TECH_SETTING,LOW_TECH_OCCUPANT_TO_HIT,LOW_TECH_GUNNER_SPACES,
  mountedHandWeaponSpaces,articulatedMountModifier,ringMountStepDistance,ringMountCanRotate,
  ringMountBlocksOtherVehicular,validateLowTechMounts,lowTechWeaponAvailability,lowTechAdditionalMetalUnit,
  lowTechBodySkin,lowTechPassThrough,lowTechInteriorBurstCrew,lowTechVehicleErrors,lowTechBaseHandlingClass
} from "../module/rules/low-tech-campaign.mjs";
import {construction} from "../module/rules/construction.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {encounter} from "../module/services/gameplay.mjs";

let lowTechEnabled = false;
let dueltrackAllowed = true;

beforeEach(() => {
  resetGameplay();
  lowTechEnabled = false;
  dueltrackAllowed = true;
  const get = game.settings.get;
  game.settings.get = (scope, key) => {
    if (key === publicationSettingKey("dueltrack-1986")) return dueltrackAllowed;
    if (key === publicationSettingKey("compendium-2e-1990")) return true;
    if (key === LOW_TECH_SETTING) return lowTechEnabled;
    return get(scope, key);
  };
});

test("Dueltrack back cover HC 8 and HC 9 columns are safe at every printed speed up to 300 mph", () => {
  assert.equal(MAX_CLASSIC_CONTROL_HANDLING, 7);
  assert.equal(MAX_CONTROL_HANDLING, 9);
  assert.deepEqual(controlHandlingColumns({dueltrack: false}).slice(0, 3), [7, 6, 5]);
  assert.deepEqual(controlHandlingColumns({dueltrack: true}).slice(0, 4), [9, 8, 7, 6]);
  for (let speed = 5; speed <= 300; speed += 5) {
    for (const sign of [-1, 1]) {
      assert.equal(controlTarget(speed * sign, 8), 0, `speed ${speed * sign}, HC 8`);
      assert.equal(controlTarget(speed * sign, 9), 0, `speed ${speed * sign}, HC 9`);
    }
  }
  // Stepping down from HC 9 by D3 lands on HC 6 (target 3 at 300 mph).
  const req = controlRequirement({speed: 300, handling: 9, difficulty: 3});
  assert.equal(req.handling, 6);
  assert.equal(req.target, 3);
  assert.equal(controlCheck({speed: 300, handling: 9, difficulty: 3, roll: 3}).success, true);
  assert.equal(controlCheck({speed: 300, handling: 9, difficulty: 3, roll: 2}).success, false);
  // Racing car with HC 8 and +1 reflex recovers up to 9 without clamping at 7.
  assert.equal(recoverHandling({handling: 2, handlingClass: 8, skill: 0, reflex: 1}), 9);
});

test("Dueltrack p. 12 metal armor salvage, same-vehicle reuse, cross-body conversion and scrap patching", () => {
  const donor = {
    design: {body: "midsize", armorType: "plastic", metalFinish: "plain"},
    armor: {front: {value: 0, max: 0, metal: 17, metalMax: 17}}
  };
  // Salvaging 17 intact midsize metal points loses 1 point automatically -> 16 points (640 lbs).
  const salvaged = salvageMetalPlatePlan({system: donor, facing: "front", inventoryId: "plate-1"});
  assert.equal(salvaged.difficulty, "easy");
  assert.equal(salvaged.destroyed, 1);
  assert.equal(salvaged.usable, 16);
  assert.equal(salvaged.weight, 640);
  // Reinstalling on same body (midsize) and same facing (front) is Easy with no waste.
  const direct = metalPlateInstallPlan({
    entry: salvaged.entry,
    system: {design: {body: "midsize", armorType: "plastic", metalFinish: "plain"}},
    targetFacing: "front"
  });
  assert.equal(direct.mode, "direct");
  assert.equal(direct.difficulty, "easy");
  assert.equal(direct.points, 16);
  assert.equal(direct.wasteWeight, 0);
  assert.equal(direct.scrapWeight, 0);
  // Converting 16 midsize metal points (640 lbs) to a pickup (55 lbs/pt) is Very Hard:
  // 10% waste = 64 lbs -> 576 lbs usable -> floor(576 / 55) = 10 points + 26 lbs spare scrap.
  const converted = metalPlateInstallPlan({
    entry: salvaged.entry,
    system: {design: {body: "pickup", armorType: "plastic", metalFinish: "plain"}},
    targetFacing: "front"
  });
  assert.equal(converted.mode, "convert");
  assert.equal(converted.difficulty, "veryHard");
  assert.equal(converted.wasteWeight, 64);
  assert.equal(converted.usableWeight, 576);
  assert.equal(converted.points, 10);
  assert.equal(converted.scrapWeight, 26);
  // Different facing on the same body also requires Very Hard conversion with 10% weight loss.
  const refaced = metalPlateInstallPlan({
    entry: salvaged.entry,
    system: {design: {body: "midsize", armorType: "plastic", metalFinish: "plain"}},
    targetFacing: "rear"
  });
  assert.equal(refaced.mode, "convert");
  assert.equal(refaced.difficulty, "veryHard");
  assert.equal(refaced.points, 14); // floor(576 / 40) = 14
  assert.equal(refaced.scrapWeight, 16);
  // Reworking leftover scrap loses another 10%.
  const reworked = reworkScrapMetal({scrapWeight: 100, targetUnitWeight: 40});
  assert.equal(reworked.wasteWeight, 10);
  assert.equal(reworked.usableWeight, 90);
  assert.equal(reworked.points, 2);
  assert.equal(reworked.remainingScrap, 10);
  // Patching without salvage: Hard job, 1 point/roll, 1.5x original metal cost and 1.5x metal weight.
  const patch = metalPatchPlan({
    system: {
      design: {body: "midsize", armorType: "plastic", metalFinish: "plain"},
      armor: {front: {value: 0, max: 0, metal: 3, metalMax: 5}}
    },
    facing: "front",
    availableScrapWeight: 60
  });
  assert.equal(patch.difficulty, "hard");
  assert.equal(patch.restored, 1);
  assert.equal(patch.nextValue, 4);
  // Midsize metal unit = 2.5 * $16 = $40, 5 * 8 = 40 lbs -> 1.5x = $60 and 60 lbs scrap (20 lbs lost).
  assert.equal(patch.cost, 60);
  assert.equal(patch.scrapRequired, 60);
  assert.equal(patch.scrapLost, 20);
  assert.throws(() => metalPatchPlan({
    system: {
      design: {body: "midsize", armorType: "plastic", metalFinish: "plain"},
      armor: {front: {value: 0, max: 0, metal: 3, metalMax: 5}}
    },
    facing: "front",
    availableScrapWeight: 59
  }), /requires 60 lbs/);
});

test("Dueltrack p. 12 metal salvage, conversion install and scrap patching services work between encounters", async () => {
  const mech = driver("Mechanic");
  mech.system.mechanic = 3;
  const wreck = vehicle("Wreck", mech);
  const pickup = vehicle("Pickup", mech);
  pickup.system.design = {body: "pickup", chassis: "standard", suspension: "heavy", plant: "car4", tire: "standard", armorType: "plastic", metalFinish: "plain", wheels: 4, budget: 0};
  wreck.system.design = {body: "midsize", chassis: "extraHeavy", suspension: "heavy", plant: "car3", tire: "standard", armorType: "plastic", metalFinish: "plain", wheels: 4, budget: 0};
  for (const side of Object.keys(wreck.system.armor)) wreck.system.armor[side] = {value: 0, max: 0, metal: 0, metalMax: 0};
  for (const side of Object.keys(pickup.system.armor)) pickup.system.armor[side] = {value: 0, max: 0, metal: 0, metalMax: 0};
  wreck.system.armor.front = {value: 0, max: 0, metal: 17, metalMax: 17};
  pickup.system.service = {fundsBase: 500, ledger: {}, ledgerVersion: 1, minutes: 0, log: [], salvaged: []};
  game.actors.push(mech, wreck, pickup);
  await command("build", wreck);
  await command("build", pickup);
  const Original = globalThis.Roll;
  try {
    globalThis.Roll = class extends Original {
      async evaluate() { this.total = 12; this.dice = [{results: [{result: 6, active: true}, {result: 6, active: true}]}]; return this; }
    };
    const salvageReport = await command("service", wreck, {operation: "salvageMetalPlate", facing: "front", person: mech.id, tools: "garage"});
    assert.match(salvageReport, /1 point lost, 16 usable points, 640 lbs stored/);
    assert.equal(wreck.system.armor.front.metal, 0);
    assert.equal(wreck.system.armor.front.metalMax, 0);
    const plate = wreck.system.service.salvaged.at(-1);
    assert.equal(plate.metalPlate.points, 16);
    // Transfer salvaged plate to pickup and convert it (16 midsize -> 10 pickup + 26 lbs scrap).
    pickup.system.service.salvaged.push(structuredClone(plate));
    const installReport = await command("service", pickup, {operation: "installMetalPlate", target: `stock:${plate.inventoryId}`, facing: "front", person: mech.id, tools: "garage"});
    assert.match(installReport, /fitted 10 points of salvaged metal armor on front/);
    assert.match(installReport, /26 lbs scrap saved/);
    assert.equal(pickup.system.armor.front.metal, 10);
    assert.equal(pickup.system.armor.front.metalMax, 10);
    assert.equal(pickup.system.service.salvaged.find(s => s.scrapMetal)?.scrapMetal.weight, 26);
    // Damage pickup metal armor to 9/10 and patch 1 point (pickup metal = 2.5*$22=$55, 5*11=55 lb -> 1.5x = $82.5, 82.5 lb).
    pickup.system.armor.front.metal = 9;
    const patchReport = await command("service", pickup, {operation: "patchMetalArmor", facing: "front", person: mech.id, tools: "garage", availableScrapWeight: 90});
    assert.match(patchReport, /patched 1 point of front metal armor to 10\/10/);
    assert.match(patchReport, /\$82\.5, 82\.5 lbs scrap metal used/);
    assert.equal(pickup.system.armor.front.metal, 10);
    // Blocked when Dueltrack publication is disabled.
    dueltrackAllowed = false;
    pickup.system.armor.front.metal = 9;
    await assert.rejects(command("service", pickup, {operation: "patchMetalArmor", facing: "front", person: mech.id, tools: "garage"}), /Dueltrack/);
  } finally {
    globalThis.Roll = Original;
  }
});

test("Dueltrack pp. 14-17 low-tech gun mounts, availability, weak bodywork and construction limits", () => {
  assert.deepEqual([ARTICULATED_MOUNT_SPEC.cost, ARTICULATED_MOUNT_SPEC.weight, ARTICULATED_MOUNT_SPEC.spaces], [500, 50, 1]);
  assert.deepEqual([RING_MOUNT_SPEC.cost, RING_MOUNT_SPEC.weight, RING_MOUNT_SPEC.spaces], [1000, 200, 4]);
  assert.equal(mountedHandWeaponSpaces("articulatedMount", 3), 0);
  assert.equal(mountedHandWeaponSpaces("articulatedMount", 4), 1);
  assert.equal(mountedHandWeaponSpaces("ringMount", 6), 0);
  assert.equal(articulatedMountModifier("gunner"), 0);
  assert.equal(articulatedMountModifier("driver"), -2);
  assert.equal(ringMountStepDistance("front", "right"), 1);
  assert.equal(ringMountStepDistance("front", "rear"), 2);
  assert.equal(ringMountCanRotate("front", "left"), true);
  assert.equal(ringMountCanRotate("front", "rear"), false);
  assert.equal(ringMountCanRotate("front", "right", {rotatedThisTurn: true}), false);
  assert.equal(ringMountBlocksOtherVehicular(true), true);
  assert.equal(LOW_TECH_OCCUPANT_TO_HIT, -5);
  assert.equal(LOW_TECH_GUNNER_SPACES, 1);
  assert.equal(lowTechBaseHandlingClass("midsize"), 1);
  assert.equal(lowTechBaseHandlingClass("van"), 0);

  // Construction rules for articulated and ring mounts.
  assert.ok(validateLowTechMounts({body: "cycleHeavy", items: [{system: {kind: "articulatedMount"}}]}).some(e => /Cycles/.test(e)));
  assert.ok(validateLowTechMounts({body: "cycleHeavy", items: [{system: {kind: "ringMount"}}]}).some(e => /Cycles/.test(e)));
  assert.ok(validateLowTechMounts({body: "midsize", armor: {top: {max: 5}}, items: [{system: {kind: "ringMount"}}]}).some(e => /top armor/.test(e)));
  assert.ok(validateLowTechMounts({body: "midsize", armor: {top: {max: 0}}, items: [{system: {kind: "ringMount"}}, {system: {kind: "ringMount"}}]}).some(e => /at most one/.test(e)));
  assert.deepEqual(validateLowTechMounts({body: "midsize", armor: {top: {max: 0}}, items: [{system: {kind: "ringMount"}}]}), []);

  // Rarity multipliers & additional metal armor.
  assert.deepEqual(lowTechWeaponAvailability("oil"), {available: true, rarity: "common", costMultiplier: 1});
  assert.deepEqual(lowTechWeaponAvailability("mg"), {available: true, rarity: "rare", costMultiplier: 2});
  assert.deepEqual(lowTechWeaponAvailability("recoilless"), {available: true, rarity: "veryRare", costMultiplier: 4});
  assert.deepEqual(lowTechWeaponAvailability("laser"), {available: false, rarity: "unavailable", costMultiplier: null});
  assert.deepEqual(lowTechAdditionalMetalUnit({cost: 16, weight: 8}), {cost: 80, weight: 80});

  // Weak bodywork skin, pass-through roll and interior burst rules.
  assert.equal(lowTechBodySkin({handWeapon: true, antiVehicle: false}), 2);
  assert.equal(lowTechBodySkin({handWeapon: true, antiVehicle: true}), 1);
  assert.equal(lowTechBodySkin({handWeapon: false}), 1);
  assert.equal(lowTechPassThrough(1).passedThrough, true);
  assert.equal(lowTechPassThrough(2).passedThrough, true);
  assert.equal(lowTechPassThrough(3).passedThrough, false);
  assert.deepEqual(lowTechInteriorBurstCrew({burst: true, crewIds: ["a", "b", "c"], struckCrewIds: ["a"], reachedCrewCompartment: true}), ["b", "c"]);
  assert.deepEqual(lowTechInteriorBurstCrew({burst: true, crewIds: ["a", "b"], struckCrewIds: [], reachedCrewCompartment: false}), []);
  assert.deepEqual(lowTechInteriorBurstCrew({burst: false, crewIds: ["a", "b"], struckCrewIds: ["a"], reachedCrewCompartment: true}), []);

  // Low-tech construction validation.
  const bad = lowTechVehicleErrors({body: "trikeLight", chassis: "heavy", suspension: "heavy", tire: "resistant", plant: "gas400"}, [{name: "Turret", system: {kind: "turret"}}]);
  assert.ok(bad.some(e => /Trikes/.test(e)));
  assert.ok(bad.some(e => /Chassis/.test(e)));
  assert.ok(bad.some(e => /Suspension/.test(e)));
  assert.ok(bad.some(e => /standard tires/.test(e)));
  assert.ok(bad.some(e => /350 cid/.test(e)));
  assert.ok(bad.some(e => /Turret/.test(e)));
  const stats = construction({body: "midsize", chassis: "standard", suspension: "light", plant: "gas250", tire: "standard", lowTech: true, items: [
    fuelTankPart("light", 10),
    {name: "Ring mount", system: {kind: "ringMount", cost: 1000, weight: 200, spaces: 4}}
  ]});
  assert.equal(stats.valid, true, stats.errors.join("; "));
  assert.deepEqual(equipmentGateFor("articulatedMount").readyActions, ["passive"]);
  assert.deepEqual(equipmentGateFor("ringMount").readyActions, ["rotateRingMount"]);
});

test("ring mount rotates up to 90 degrees per turn during an encounter", async () => {
  const p = driver("Pilot"), car = vehicle("LowTech", p);
  car.system.armor.top = {value: 0, max: 0, metal: 0, metalMax: 0};
  game.actors.push(p, car);
  await command("preset", car, {preset: "ringMount"});
  const mount = car.items.at(-1);
  await command("build", car);
  // Between encounters, any initial facing is allowed.
  await command("rotateRingMount", car, {itemId: mount.id, facing: "rear"});
  assert.equal(mount.system.mount, "rear");
  await command("start");
  // Cannot swing 180 degrees from rear to front in one turn.
  await assert.rejects(command("rotateRingMount", car, {itemId: mount.id, facing: "front"}), /at most 90 degrees/);
  // Swinging 90 degrees from rear to left succeeds once per turn.
  await command("rotateRingMount", car, {itemId: mount.id, facing: "left"});
  assert.equal(mount.system.mount, "left");
  // Second rotation in the same turn is refused.
  await assert.rejects(command("rotateRingMount", car, {itemId: mount.id, facing: "front"}), /already been rotated/);
  // Next turn allows another 90-degree swing.
  saved.turn = 2;
  await command("rotateRingMount", car, {itemId: mount.id, facing: "front"});
  assert.equal(mount.system.mount, "front");
});

test("opt-in low-tech combat applies weak bodywork skin, pass-through roll and interior burst to all crew", async () => {
  lowTechEnabled = true;
  const p = driver("Driver"), g = driver("Gunner"), car = vehicle("Sedan", p);
  car.system.crew = [{actorId: p.id, role: "driver"}, {actorId: g.id, role: "gunner"}];
  for (const side of Object.keys(car.system.armor)) car.system.armor[side] = {value: 0, max: 0, metal: 0, metalMax: 0};
  game.actors.push(p, g, car);
  await command("start");

  // 1) Weak bodywork skin: hand weapon takes 2 metal pts off bare skin; pass-through roll 2 skips interior damage!
  const Original = globalThis.Roll;
  try {
    let forced = 2;
    globalThis.Roll = class extends Original {
      async evaluate() {
        await super.evaluate();
        if (this.formula === "1d6") this.total = forced;
        return this;
      }
    };
    const passReport = await command("damage", car, {side: "front", amount: 3, handWeapon: true});
    assert.match(passReport, /armor absorbed 2; 1 penetrated \(pass-through 1d6=2: shot passed straight through\)/);
    assert.equal(p.system.health.value, 3);
    assert.equal(g.system.health.value, 3);
    // 2) Pass-through roll 4 + burst weapon hitting crew compartment injures ALL remaining crew!
    // Front hit with no plant/front weapons enters crew compartment first deterministically.
    forced = 4;
    car.items.splice(0, car.items.length);
    const burstReport = await command("damage", car, {side: "front", amount: 2, burst: true});
    assert.match(burstReport, /armor absorbed 1; 1 penetrated/);
    // Vehicular burst weapon sees 1 metal pt skin -> 1 penetrated into crew -> both Driver and Gunner take burst damage!
    assert.ok(p.system.health.value < 3 && g.system.health.value < 3, `${burstReport} (p=${p.system.health.value}, g=${g.system.health.value})`);
  } finally {
    globalThis.Roll = Original;
  }
});
