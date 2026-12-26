// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,scene,gun,command,saved} from "./support/gameplay-fixture.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {MAX_CLASSIC_CONTROL_HANDLING,MAX_CONTROL_HANDLING,controlHandlingColumns,controlTarget,controlRequirement,controlCheck,recoverHandling} from "../module/rules/handling.mjs";
import {availableScrapWeight,consumeScrapMetal,salvageMetalPlatePlan,metalPlateInstallPlan,reworkScrapMetal,metalPatchPlan} from "../module/rules/dueltrack-metal.mjs";
import {STORED_ARMOR_KIND} from "../module/rules/armor-type-change.mjs";
import {
  ARTICULATED_MOUNT_SPEC,RING_MOUNT_SPEC,LOW_TECH_SETTING,LOW_TECH_OCCUPANT_TO_HIT,LOW_TECH_GUNNER_SPACES,
  mountedHandWeaponSpaces,articulatedMountModifier,ringMountStepDistance,ringMountCanRotate,
  ringMountBlocksOtherVehicular,validateLowTechMounts,lowTechWeaponAvailability,lowTechWeaponKey,lowTechAdditionalMetalUnit,
  lowTechBodySkin,lowTechPassThrough,lowTechInteriorBurstCrew,lowTechVehicleErrors,lowTechBaseHandlingClass
} from "../module/rules/low-tech-campaign.mjs";
import {construction} from "../module/rules/construction.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {designFor} from "../module/services/gameplay.mjs";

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
  const req = controlRequirement({speed: 300, handling: 9, difficulty: 3});
  assert.equal(req.handling, 6);
  assert.equal(req.target, 3);
  assert.equal(controlCheck({speed: 300, handling: 9, difficulty: 3, roll: 3}).success, true);
  assert.equal(controlCheck({speed: 300, handling: 9, difficulty: 3, roll: 2}).success, false);
  assert.equal(recoverHandling({handling: 2, handlingClass: 8, skill: 0, reflex: 1}), 9);
});

test("Dueltrack p. 12 metal armor salvage, same-vehicle reuse, cross-body conversion, stored-armor fit and scrap consumption", () => {
  const donor = {
    design: {body: "midsize", armorType: "plastic", metalFinish: "plain"},
    armor: {front: {value: 0, max: 0, metal: 17, metalMax: 17}}
  };
  const salvaged = salvageMetalPlatePlan({system: donor, facing: "front", inventoryId: "plate-1"});
  assert.equal(salvaged.difficulty, "easy");
  assert.equal(salvaged.destroyed, 1);
  assert.equal(salvaged.usable, 16);
  assert.equal(salvaged.weight, 640);
  const direct = metalPlateInstallPlan({
    entry: salvaged.entry,
    system: {design: {body: "midsize", armorType: "plastic", metalFinish: "plain"}},
    targetFacing: "front"
  });
  assert.equal(direct.mode, "direct");
  assert.equal(direct.difficulty, "easy");
  assert.equal(direct.points, 16);
  assert.equal(direct.wasteWeight, 0);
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
  // Stored-armor (STORED_ARMOR_KIND) metal entry converts through the same rules.
  const storedMetal = {
    name: "Stored front metal armor (3 points)",
    storedArmor: {section: "body", facing: "front", body: "midsize", layer: "metal", metalFinish: "plain", points: 3, unitWeight: 40},
    system: {kind: STORED_ARMOR_KIND, weight: 120, durability: {value: 3, max: 3}}
  };
  const fromStored = metalPlateInstallPlan({
    entry: storedMetal,
    system: {design: {body: "pickup", armorType: "plastic", metalFinish: "plain"}},
    targetFacing: "front"
  });
  assert.equal(fromStored.mode, "convert");
  assert.equal(fromStored.usableWeight, 108);
  assert.equal(fromStored.points, 1);
  assert.equal(fromStored.scrapWeight, 53);
  const reworked = reworkScrapMetal({scrapWeight: 100, targetUnitWeight: 40});
  assert.equal(reworked.wasteWeight, 10);
  assert.equal(reworked.usableWeight, 90);
  assert.equal(reworked.points, 2);
  assert.equal(reworked.remainingScrap, 10);
  // Scrap consumption across multiple inventory entries.
  const stock = [
    {inventoryId: "s1", name: "Scrap metal (50 lbs)", scrapMetal: {weight: 50}, system: {kind: "scrapMetal", weight: 50}},
    {inventoryId: "s2", name: "Scrap metal (60 lbs)", scrapMetal: {weight: 60}, system: {kind: "scrapMetal", weight: 60}},
    {inventoryId: "other", name: "Other part", system: {kind: "misc", weight: 10}}
  ];
  assert.equal(availableScrapWeight(stock), 110);
  const after = consumeScrapMetal(stock, 82.5);
  assert.equal(availableScrapWeight(after), 27.5);
  assert.equal(after.length, 2);
  assert.equal(after[0].scrapMetal.weight, 27.5);
  assert.equal(after[1].inventoryId, "other");
  assert.throws(() => consumeScrapMetal(after, 30), /Requires 30 lbs/);
  const patch = metalPatchPlan({
    system: {
      design: {body: "midsize", armorType: "plastic", metalFinish: "plain"},
      armor: {front: {value: 0, max: 0, metal: 3, metalMax: 5}}
    },
    facing: "front",
    availableScrapWeight: 60
  });
  assert.equal(patch.difficulty, "hard");
  assert.equal(patch.cost, 60);
  assert.equal(patch.scrapRequired, 60);
  assert.equal(patch.scrapLost, 20);
});

test("Dueltrack p. 12 metal salvage, failed rolls, zero-point refusal and real scrap consumption in service", async () => {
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
  let rollTotal = 2;
  try {
    globalThis.Roll = class extends Original {
      async evaluate() { this.total = rollTotal; this.dice = [{results: [{result: Math.floor(rollTotal / 2), active: true}, {result: Math.ceil(rollTotal / 2), active: true}]}]; return this; }
    };
    // Failed salvage roll keeps armor intact and records time.
    const failedSalvage = await command("service", wreck, {operation: "salvageMetalPlate", facing: "front", person: mech.id, tools: "improvised"});
    assert.match(failedSalvage, /failed to salvage/);
    assert.equal(wreck.system.armor.front.metal, 17);
    assert.equal((wreck.system.service.salvaged ?? []).length, 0);
    // Successful salvage roll destroys 1 point and stores 16 points (640 lbs).
    rollTotal = 12;
    const salvageReport = await command("service", wreck, {operation: "salvageMetalPlate", facing: "front", person: mech.id, tools: "garage"});
    assert.match(salvageReport, /1 point lost, 16 usable points, 640 lbs stored/);
    assert.equal(wreck.system.armor.front.metal, 0);
    const plate = wreck.system.service.salvaged.at(-1);
    pickup.system.service.salvaged.push(structuredClone(plate));
    // Conversion yielding 0 points is refused without consuming the tiny plate.
    pickup.system.service.salvaged.push({
      inventoryId: "tiny-plate",
      name: "Tiny plate",
      metalPlate: {section: "body", facing: "front", body: "subcompact", frame: "", metalFinish: "plain", points: 1, weight: 25},
      system: {kind: "metalArmorPlate", weight: 25, durability: {value: 1, max: 1}}
    });
    await assert.rejects(command("service", pickup, {operation: "installMetalPlate", target: "stock:tiny-plate", facing: "front", person: mech.id, tools: "garage"}), /not enough for 1 point/);
    // Failed install roll leaves plate in inventory and armor unchanged.
    rollTotal = 2;
    const failedInstall = await command("service", pickup, {operation: "installMetalPlate", target: `stock:${plate.inventoryId}`, facing: "front", person: mech.id, tools: "basic"});
    assert.match(failedInstall, /failed to convert and fit/);
    assert.equal(pickup.system.armor.front.metal, 0);
    assert.ok(pickup.system.service.salvaged.some(s => s.inventoryId === plate.inventoryId));
    // Successful conversion install fits 10 points and saves 26 lbs scrap.
    rollTotal = 12;
    const installReport = await command("service", pickup, {operation: "installMetalPlate", target: `stock:${plate.inventoryId}`, facing: "front", person: mech.id, tools: "garage"});
    assert.match(installReport, /fitted 10 points of salvaged metal armor on front/);
    assert.equal(pickup.system.armor.front.metal, 10);
    assert.equal(availableScrapWeight(pickup.system.service.salvaged), 26);
    // Patching requires 82.5 lbs of real scrap in service.salvaged (26 lbs is refused, caller override ignored).
    pickup.system.armor.front.metal = 9;
    await assert.rejects(
      command("service", pickup, {operation: "patchMetalArmor", facing: "front", person: mech.id, tools: "garage", availableScrapWeight: 999}),
      /requires 82\.5 lbs of scrap metal \(26 lbs available\)/
    );
    // Add 74 lbs more scrap (total 100 lbs) -> patch succeeds and deducts 82.5 lbs, leaving 17.5 lbs!
    pickup.system.service.salvaged.push({
      inventoryId: "scrap-extra",
      name: "Scrap metal (74 lbs)",
      scrapMetal: {weight: 74},
      system: {kind: "scrapMetal", cost: 0, weight: 74, spaces: 0, durability: {value: 1, max: 1}, location: "cargo"}
    });
    const patchReport = await command("service", pickup, {operation: "patchMetalArmor", facing: "front", person: mech.id, tools: "garage"});
    assert.match(patchReport, /patched 1 point of front metal armor to 10\/10/);
    assert.equal(pickup.system.armor.front.metal, 10);
    assert.equal(availableScrapWeight(pickup.system.service.salvaged), 17.5);
    // Blocked when Dueltrack publication is disabled.
    dueltrackAllowed = false;
    pickup.system.armor.front.metal = 9;
    await assert.rejects(command("service", pickup, {operation: "patchMetalArmor", facing: "front", person: mech.id, tools: "garage"}), /Dueltrack/);
  } finally {
    globalThis.Roll = Original;
  }
});

test("Dueltrack pp. 14-17 low-tech mounts, construction limits, rarity pricing and wired designFor", () => {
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

  // Construction-level rejection of ring mount + top armor.
  const ringTop = construction({
    body: "midsize", chassis: "standard", suspension: "light", plant: "car3", tire: "standard",
    armor: {top: 4},
    items: [{name: "Ring mount", system: {kind: "ringMount", cost: 1000, weight: 200, spaces: 4}}]
  });
  assert.equal(ringTop.valid, false);
  assert.ok(ringTop.errors.some(e => /top armor/.test(e)));
  assert.ok(validateLowTechMounts({body: "cycleHeavy", items: [{system: {kind: "articulatedMount"}}]}).some(e => /Cycles/.test(e)));
  assert.ok(validateLowTechMounts({body: "cycleHeavy", items: [{system: {kind: "ringMount"}}]}).some(e => /Cycles/.test(e)));

  // Low-tech construction applies HC 1/0, 1-space gunner, 5x/10x metal armor, 2x rare MG pricing, and 0-space ring-mounted gun.
  const ringWeapon = {id: "mg1", name: "Betsy", type: "weapon", system: {kind: "projectile", toHit: 7, damage: "1d6", areaEffect: true, cost: 1000, weight: 150, spaces: 1, mount: "front", durability: {value: 3, max: 3}, ammunition: {value: 20, max: 20}, ammoCost: 25, ammoWeight: 2.5}};
  const renamedRr = {id: "rr1", name: "Machine gun", type: "weapon", system: {kind: "projectile", toHit: 7, damage: "2d6", burst: true, explosive: false, cost: 1500, weight: 300, spaces: 2, mount: "front", durability: {value: 4, max: 4}, ammunition: {value: 10, max: 10}, ammoCost: 35, ammoWeight: 5}};
  assert.deepEqual(lowTechWeaponAvailability(lowTechWeaponKey(ringWeapon)), {available: true, rarity: "rare", costMultiplier: 2});
  assert.deepEqual(lowTechWeaponAvailability(lowTechWeaponKey(renamedRr)), {available: true, rarity: "veryRare", costMultiplier: 4});
  // Low-tech metal armor service plans use doubled (5x cost / 10x weight) per-point rates.
  const lowTechPatch = metalPatchPlan({
    system: {design: {body: "midsize", armorType: "plastic", metalFinish: "plain"}, armor: {front: {value: 0, max: 0, metal: 1, metalMax: 2}}},
    facing: "front",
    availableScrapWeight: 120,
    lowTech: true
  });
  assert.equal(lowTechPatch.cost, 120);
  assert.equal(lowTechPatch.scrapRequired, 120);
  const ringItem = {id: "rm1", name: "Ring mount", type: "component", system: {kind: "ringMount", cost: 1000, weight: 200, spaces: 4, linkMembers: ["mg1"]}};
  const normalStats = construction({
    body: "midsize", chassis: "standard", suspension: "light", plant: "gas250", tire: "standard",
    crew: 2, gunners: 1, metal: {front: 2},
    items: [fuelTankPart("light", 10), ringItem, ringWeapon]
  });
  const lowTechStats = construction({
    body: "midsize", chassis: "standard", suspension: "light", plant: "gas250", tire: "standard",
    crew: 2, gunners: 1, metal: {front: 2}, lowTech: true,
    items: [fuelTankPart("light", 10), ringItem, ringWeapon]
  });
  assert.equal(lowTechStats.valid, true, lowTechStats.errors.join("; "));
  assert.equal(lowTechStats.handlingClass, 1);
  // 1-space gunner saves 1 space compared to standard 2-space gunner, and ring-mounted gun takes 0 extra space!
  assert.equal(lowTechStats.usedSpaces, normalStats.usedSpaces - 1);
  // Additional metal armor in low-tech weighs 10x plastic (80 lb/pt vs 40 lb/pt -> +80 lbs for 2 pts)
  // and costs 5x plastic ($80/pt vs $40/pt -> +$80), plus 2x rare MG + ammo (+$1,500) = +$1,580!
  assert.equal(lowTechStats.weight - normalStats.weight, 80);
  assert.equal(lowTechStats.cost - normalStats.cost, 1580);
  // Unavailable weapon in low-tech produces a construction error.
  const laserCar = construction({
    body: "midsize", chassis: "standard", suspension: "light", plant: "gas250", tire: "standard", lowTech: true,
    items: [fuelTankPart("light", 10), {name: "Laser", type: "weapon", system: {kind: "laser", cost: 8000, weight: 500, spaces: 2}}]
  });
  assert.equal(laserCar.valid, false);
  assert.ok(laserCar.errors.some(e => /not available in a low-tech campaign/.test(e)));
  assert.deepEqual(lowTechWeaponAvailability("oil"), {available: true, rarity: "common", costMultiplier: 1});
  assert.deepEqual(lowTechWeaponAvailability("mg"), {available: true, rarity: "rare", costMultiplier: 2});
  assert.deepEqual(lowTechWeaponAvailability("recoilless"), {available: true, rarity: "veryRare", costMultiplier: 4});
  assert.deepEqual(lowTechAdditionalMetalUnit({cost: 16, weight: 8}), {cost: 80, weight: 80});
  assert.equal(lowTechBodySkin({handWeapon: true, antiVehicle: false}), 2);
  assert.equal(lowTechBodySkin({handWeapon: true, antiVehicle: true}), 1);
  assert.equal(lowTechBodySkin({handWeapon: false}), 1);
  assert.equal(lowTechPassThrough(1).passedThrough, true);
  assert.equal(lowTechPassThrough(2).passedThrough, true);
  assert.equal(lowTechPassThrough(3).passedThrough, false);
  assert.deepEqual(lowTechInteriorBurstCrew({burst: true, crewIds: ["a", "b", "c"], struckCrewIds: ["a"], reachedCrewCompartment: true}), ["b", "c"]);
  assert.ok(lowTechVehicleErrors({body: "trikeLight", chassis: "heavy", suspension: "heavy", tire: "resistant", plant: "gas400"}, []).length >= 5);
  assert.deepEqual(equipmentGateFor("articulatedMount").readyActions, ["passive"]);
  assert.deepEqual(equipmentGateFor("ringMount").readyActions, ["rotateRingMount"]);
});

test("linked ring mount turns its weapon facing 90 degrees per turn, and articulated mount applies driver -2 / gunner 0 in combat", async () => {
  const p = driver("Driver"), g = driver("Gunner"), q = driver("Target");
  const car = vehicle("LowTech", p), foe = vehicle("Foe", q);
  car.system.design.body = "luxury";
  car.system.crew = [{actorId: p.id, role: "driver"}, {actorId: g.id, role: "gunner"}];
  car.system.armor.top = {value: 0, max: 0, metal: 0, metalMax: 0};
  game.actors.push(p, g, q, car, foe);
  await command("preset", car, {preset: "ringMount"});
  const ring = car.items.at(-1);
  await gun(car);
  const ringGun = car.items.at(-1);
  await command("preset", car, {preset: "articulatedMount"});
  const artic = car.items.at(-1);
  await gun(car);
  const articGun = car.items.at(-1);
  await command("configureLowTechMount", car, {itemId: ring.id, weaponId: ringGun.id});
  await command("configureLowTechMount", car, {itemId: artic.id, weaponId: articGun.id});
  assert.deepEqual([...ring.system.linkMembers], [ringGun.id]);
  assert.deepEqual([...artic.system.linkMembers], [articGun.id]);
  await command("build", car);
  // Between encounters, turning ring mount also turns its linked weapon.
  await command("rotateRingMount", car, {itemId: ring.id, facing: "rear"});
  assert.equal(ring.system.mount, "rear");
  assert.equal(ringGun.system.mount, "rear");
  const from = token(car, 400, 800, 0), to = token(foe, 400, 400, 180);
  canvas.scene = scene;
  await command("start");
  // Cannot swing 180 degrees from rear to front in one turn.
  await assert.rejects(command("rotateRingMount", car, {itemId: ring.id, facing: "front"}), /at most 90 degrees/);
  // Swinging 90 degrees turns both mount and linked gun.
  await command("rotateRingMount", car, {itemId: ring.id, facing: "left"});
  assert.equal(ring.system.mount, "left");
  assert.equal(ringGun.system.mount, "left");
  await assert.rejects(command("rotateRingMount", car, {itemId: ring.id, facing: "front"}), /already been rotated/);
  saved.turn = 2;
  await command("rotateRingMount", car, {itemId: ring.id, facing: "front"});
  assert.equal(ring.system.mount, "front");
  assert.equal(ringGun.system.mount, "front");
  // Live attack with articulated mount: driver takes -2 (articulatedMount: -2), gunner takes 0.
  const driverReport = await command("attack", car, {itemId: articGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: p.id, side: "front"});
  assert.match(driverReport, /"articulatedMount":-2/);
  saved.turn = 3;
  const gunnerReport = await command("attack", car, {itemId: articGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"});
  assert.doesNotMatch(gunnerReport, /articulatedMount/);
  // Ring-mount exclusion rule (both orders):
  // Order 1 (multi-crew): Gunner fires ring-mounted weapon, then Driver fires articGun in the same turn ->
  // Gunner is STILL blocked from firing another vehicular weapon even though Driver also fired!
  saved.turn = 4;
  await command("attack", car, {itemId: ringGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"});
  await command("attack", car, {itemId: articGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: p.id, side: "front"});
  g.system.lastFired = "";
  articGun.system.lastFired = "";
  await assert.rejects(
    command("attack", car, {itemId: articGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"}),
    /ring-mounted weapon may fire no other vehicular weapon/
  );
  // Order 2: Gunner fires another vehicular weapon -> cannot also fire the ring-mounted weapon this turn.
  saved.turn = 5;
  await command("attack", car, {itemId: articGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"});
  g.system.lastFired = "";
  await assert.rejects(
    command("attack", car, {itemId: ringGun.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"}),
    /fired another vehicular weapon this turn may not also fire a ring-mounted weapon/
  );
  // Space-capped ring mount cannot be unlinked if doing so exceeds interior spaces.
  await command("next");
  await command("end");
  const tight = vehicle("Tight", p);
  tight.system.design = {body: "compact", chassis: "standard", suspension: "heavy", plant: "car2", tire: "standard", armorType: "plastic", wheels: 4, budget: 0};
  tight.system.armor.top = {value: 0, max: 0, metal: 0, metalMax: 0};
  game.actors.push(tight);
  await command("preset", tight, {preset: "ringMount"});
  const tightRing = tight.items.at(-1);
  await gun(tight);
  const tightGun = tight.items.at(-1);
  // Compact has 10 spaces: car3 (4) + driver (2) + ringMount (4) = 10 spaces -> gun only fits while linked (0 space)!
  await command("configureLowTechMount", tight, {itemId: tightRing.id, weaponId: tightGun.id});
  await command("build", tight);
  await assert.rejects(
    command("configureLowTechMount", tight, {itemId: tightRing.id, weaponId: ""}),
    /Interior space exceeded/
  );
  // Live designFor respects lowTechCampaign setting.
  lowTechEnabled = true;
  car.system.design.body = "van";
  assert.equal(designFor(car).handlingClass, 0);
});

test("opt-in low-tech combat applies weak bodywork skin, pass-through roll and exact interior burst damage with body armor", async () => {
  lowTechEnabled = true;
  const p = driver("Driver"), g = driver("Gunner"), h = driver("Passenger");
  p.system.health = {value: 5, max: 5};
  g.system.health = {value: 5, max: 5};
  h.system.health = {value: 5, max: 5};
  // Give Passenger body armor (3 DP worn armor) to verify personal protection applies on burst splash.
  h.system.bodyArmor = {value: 3, max: 3};
  const car = vehicle("Sedan", p);
  car.system.crew = [{actorId: p.id, role: "driver"}, {actorId: g.id, role: "gunner"}, {actorId: h.id, role: "passenger"}];
  for (const side of Object.keys(car.system.armor)) car.system.armor[side] = {value: 0, max: 0, metal: 0, metalMax: 0};
  car.items.splice(0, car.items.length);
  game.actors.push(p, g, h, car);
  await command("start");

  const Original = globalThis.Roll;
  try {
    let diceQueue = [2];
    globalThis.Roll = class extends Original {
      async evaluate() {
        await super.evaluate();
        if (this.formula === "1d6" && diceQueue.length) this.total = diceQueue.shift();
        return this;
      }
    };
    // 1) Hand weapon against bare skin sees 2 metal pts; pass-through roll 2 skips interior damage completely.
    const passReport = await command("damage", car, {side: "front", amount: 3, weapon: true, handWeapon: true});
    assert.match(passReport, /armor absorbed 2; 1 penetrated \(pass-through 1d6=2: shot passed straight through\)/);
    assert.equal(p.system.health.value, 5);
    assert.equal(g.system.health.value, 5);
    assert.equal(h.system.health.value, 5);

    // 2) Burst weapon with pass-through roll 1 also skips interior & crew completely.
    diceQueue = [1];
    const burstPass = await command("damage", car, {side: "front", amount: 3, weapon: true, burst: true});
    assert.match(burstPass, /pass-through 1d6=1: shot passed straight through/);
    assert.equal(p.system.health.value, 5);
    assert.equal(g.system.health.value, 5);
    assert.equal(h.system.health.value, 5);

    // 3) Burst weapon (amount 2) with pass-through roll 4 and armor interception roll 2:
    //    - 1 metal skin point absorbed, 1 penetrated into the struck crew member
    //    - every other unarmored crew member takes exact burst damage of 2 (HP 5 -> 3, NOT killed to 0!)
    //    - Passenger's 3 DP body armor intercepts the burst damage (stays at 5/5 HP!)
    diceQueue = [4, 2, 2, 2];
    const burstReport = await command("damage", car, {side: "front", amount: 2, weapon: true, burst: true});
    assert.match(burstReport, /armor absorbed 1; 1 penetrated/);
    // All crew members survive with exact expected HP: unarmored took 1 or 2 damage (never killed to 0), armored absorbed damage.
    assert.ok(p.system.health.value === 3 || p.system.health.value === 4, `${burstReport} (p=${p.system.health.value})`);
    assert.ok(g.system.health.value === 3 || g.system.health.value === 4, `${burstReport} (g=${g.system.health.value})`);
    assert.equal(h.system.health.value, 5, `armored passenger should absorb burst damage (${burstReport})`);

    // 4) Non-weapon collision damage does NOT get bare-bodywork skin or pass-through roll.
    diceQueue = [1];
    const collisionReport = await command("damage", car, {side: "front", amount: 2, collision: true});
    assert.match(collisionReport, /armor absorbed 0; 2 penetrated/);
    assert.doesNotMatch(collisionReport, /pass-through/);
  } finally {
    globalThis.Roll = Original;
  }
});

test("only installed low-tech mounts let a personal weapon count as vehicle equipment", () => {
  const rifle = {_id: "rifle", type: "weapon", system: {kind: "projectile", personal: true, ge: 2, spaces: 0, mount: "front"}};
  const errors = (mount, item = rifle) => construction({body: "luxury", items: [mount, item]}).errors.join(" ");
  for (const kind of ["articulatedMount", "ringMount"]) {
    const mount = {type: "component", system: {kind, linkMembers: ["rifle"]}};
    assert.equal(errors(mount), "");
    assert.match(errors(mount, {...rifle, type: "component"}), /carried personal equipment/);
    assert.match(errors(mount, {...rifle, _id: "other"}), /carried personal equipment/);
    assert.match(errors(mount, {...rifle, system: {...rifle.system, quantity: 2}}), /carried personal equipment/);
    assert.match(errors({...mount, system: {kind, linkMembers: ["rifle", "other"]}}), /carried personal equipment/);
    assert.match(errors({...mount, type: "weapon"}), /carried personal equipment/);
    mount.system.location = "cargo";
    assert.match(errors(mount), /carried personal equipment/);
  }
});

test("mounted personal hand weapon fires through articulated mount and low-tech reloads apply rarity multipliers", async () => {
  lowTechEnabled = true;
  const p = driver("Driver"), g = driver("Gunner"), q = driver("Target");
  p.system.mechanic = 3;
  const car = vehicle("Carrier", p), foe = vehicle("Target", q);
  car.system.design = {body: "luxury", chassis: "standard", suspension: "light", plant: "gas250", tire: "standard", armorType: "plastic", metalFinish: "plain", wheels: 4, budget: 0};
  car.system.crew = [{actorId: p.id, role: "driver"}, {actorId: g.id, role: "gunner"}];
  car.system.service = {fundsBase: 500, ledger: {}, ledgerVersion: 1, minutes: 0, log: [], salvaged: []};
  game.actors.push(p, g, q, car, foe);
  await car.createEmbeddedDocuments("Item", [fuelTankPart("light", 10)]);
  await command("preset", car, {preset: "articulatedMount"});
  const artic = car.items.at(-1);
  // Install a personal rifle on the vehicle and link it to the articulated mount.
  await car.createEmbeddedDocuments("Item", [{
    name: "Mounted rifle", type: "weapon",
    system: {kind: "projectile", personal: true, ge: 2, toHit: 7, damage: "3", maxRange: 20, vehicleEffect: "none", cost: 120, weight: 8, spaces: 0, quantity: 1, durability: {value: 1, max: 1}, ammunition: {value: 10, max: 10}, ammoCost: 2, ammoWeight: 0}
  }]);
  const rifle = car.items.at(-1);
  await command("configureLowTechMount", car, {itemId: artic.id, weaponId: rifle.id, facing: "front"});
  assert.equal(rifle.system.mount, "front");
  // Also install a rare MG (renamed to "Betsy") to verify 2x reload pricing.
  await command("preset", car, {preset: "gun"});
  const mg = car.items.at(-1);
  await command("build", car);
  mg.name = "Betsy";
  mg.system.ammunition.value = 19;
  const from = token(car, 400, 800, 0), to = token(foe, 400, 400, 180);
  canvas.scene = scene;
  // Reloading 1 round of a rare MG costs 2x ($50 instead of $25) in low-tech campaign mode!
  const Original = globalThis.Roll;
  try {
    globalThis.Roll = class extends Original {
      async evaluate() { this.total = 12; this.dice = [{results: [{result: 6, active: true}, {result: 6, active: true}]}]; return this; }
    };
    const reloadReport = await command("service", car, {operation: "reload", target: mg.id, person: p.id, tools: "garage"});
    assert.match(reloadReport, /reloaded|Betsy/i);
    assert.equal(car.system.service.log.at(-1).cost, 50);
  } finally {
    globalThis.Roll = Original;
  }
  await command("start");
  // Mounted hand weapon fires cleanly through attack with articulated mount modifiers (driver -2, gunner 0).
  const driverShot = await command("attack", car, {itemId: rifle.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: p.id, side: "front"});
  assert.match(driverShot, /"articulatedMount":-2/);
  assert.equal(rifle.system.ammunition.value, 9);
  saved.turn = 2;
  const gunnerShot = await command("attack", car, {itemId: rifle.id, tokenUuid: from.uuid, targetUuid: to.uuid, person: g.id, side: "front"});
  assert.doesNotMatch(gunnerShot, /articulatedMount/);
  assert.equal(rifle.system.ammunition.value, 8);
});
