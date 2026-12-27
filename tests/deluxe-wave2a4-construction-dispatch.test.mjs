// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Wave 2A-4a Deluxe 1985 dispatch (heavy/cycle/heli in #861).
import {test} from "node:test";
import assert from "node:assert/strict";
import {DELUXE_RULESET,CLASSIC_RULESET} from "../module/rules/ruleset.mjs";
import {allowedPublications,allowedFamilies,basePublicationFor,presetAllowed} from "../module/rules/publications.mjs";
import {PRESETS,INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {construction,weaponEffectiveMaxDp,wheelProfile} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {powerRatePer10Miles,powerRange,rechargeCost,tripPower} from "../module/rules/power-supply.mjs";
import {plantUnits,secondPlantSystem} from "../module/rules/second-plant.mjs";
import {offeredArmorTypes} from "../module/rules/armor-types.mjs";
import {facingArmorRepair} from "../module/rules/armor-repair.mjs";
import {aerodynamicDifficulty,aimingBonus,equipmentHandling,volleyAimingBonuses} from "../module/rules/equipment.mjs";
import {wheelguardConstruction} from "../module/rules/wheelguards.mjs";
import {bodyPlatformCapacity,turretGunnerRefusal,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {stealthRefusal} from "../module/rules/stealth.mjs";
import {partPurchaseQuote,tireUnitProfile} from "../module/rules/purchases.mjs";
import {STOCK_DESIGNS,evaluateStockDesign,requireAllowedStockDesign,stockDesignAllowed,stockDesignChoices,stockDesignSources} from "../module/data/stock-designs.mjs";

const D = {ruleset: DELUXE_RULESET};
const dc = opts => construction({...opts, ruleset: DELUXE_RULESET});
const MID = {body: "midsize", plant: "car3", tire: "resistant"};
const NOT_DELUXE = /not available in Original \(Deluxe 1985\)/;

test("catalog has all 10 new 4-space turret/cupola/universal presets and Deluxe presets with unique names", () => {
  const keys = [
    "turret4", "popup4", "universalTurret4", "universalPopup4", "gunnerTurret4", "gunnerPopup4",
    "universalGunnerTurret3", "universalGunnerTurret4", "universalGunnerPopup3", "universalGunnerPopup4",
    "deluxeRadarMissile", "deluxeWireMissile", "deluxeTankGun", "deluxeStealth", "deluxeRemoteSender", "deluxeRocketPlatform"
  ];
  const deluxeAllowed = allowedPublications({}, D);
  for (const key of keys) {
    assert.ok(INSTALLABLE_PRESETS[key], key);
    assert.equal(presetAllowed(INSTALLABLE_PRESETS[key], deluxeAllowed), true, key);
  }
  assert.equal(PERSONAL_PRESETS.deluxeApFlechetteGrenade.system.cost, 50);
  assert.equal(PERSONAL_PRESETS.deluxeApFlechetteGrenade.system.weight, 0);
  const names = Object.values(PRESETS).map(p => p.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(auditEquipmentPresets().ok, true);
  for (const preset of Object.values(INSTALLABLE_PRESETS)) {
    assert.equal(preset.readyActions, undefined);
    assert.equal(preset.system?.readyActions, undefined);
  }
  const found = searchEquipment("", "", {allowed: deluxeAllowed}).map(e => e.value);
  assert.ok(found.includes("deluxeRadarMissile") && found.includes("universalGunnerTurret4"));
  assert.ok(!found.includes("smartLink") && !found.includes("rollCage"));
});

test("power-supply dispatches Deluxe range table and flat recharges while preserving Classic default", () => {
  assert.equal(powerRatePer10Miles(55), 10);
  assert.equal(powerRatePer10Miles(100, {helicopter: true}), 10);
  assert.equal(tripPower({max: 200, topSpeed: 100, speed: 60, miles: 10, ...D}), 11);
  assert.equal(powerRange({value: 200, max: 200, topSpeed: 100, speed: 55, ...D}), 200);
  assert.deepEqual(["cycle", "trike", "car", "truck", "helicopter"].map(family => rechargeCost({family, ...D})), [20, 20, 50, 100, 250]);
  assert.equal(rechargeCost({value: 100, max: 150}), 10);
  assert.equal(plantUnits("car1", [500, 500, 3, 5, 800], D), 200);
  assert.equal(plantUnits("car1", [500, 500, 3, 5, 800]), 150);
});

test("light vehicle construction dispatches Deluxe bodies, plants, tires, armor, HC cap, aero, and accessories", () => {
  assert.equal(dc(MID).valid, true);
  assert.equal(dc({body: "sedan", plant: "car3", tire: "resistant"}).valid, false);
  assert.equal(dc({body: "camper", plant: "car4", tire: "resistant"}).valid, false);
  assert.equal(dc({body: "pickup", chassis: "extraHeavy", wheels: 6, plant: "car4", tire: "solid"}).valid, true);
  assert.equal(dc({...MID, wheels: 6}).valid, false);
  const sub1 = dc({body: "subcompact", plant: "car1", tire: "standard"});
  assert.equal(sub1.topSpeed, 80);
  assert.equal(sub1.powerCapacity, 200);
  assert.equal(dc(MID).topSpeed, 100);
  assert.equal(dc({body: "van", plant: "car6", tire: "solid"}).topSpeed, 120);
  const hybridCar5 = dc({...MID, plant: "car5"});
  assert.equal(hybridCar5.valid, false);
  assert.ok(hybridCar5.topSpeed > 0);
  assert.equal(dc({body: "subcompact", suspension: "heavy", plant: "car1", tire: "standard"}).handlingClass, 3);
  assert.equal(dc({body: "subcompact", suspension: "heavy", plant: "car1", tire: "resistant", radial: true}).handlingClass, 3);
  assert.equal(dc({...MID, steelbelt: true}).valid, false);
  const mismatch = dc({...MID, rearTires: {tire: "solid"}});
  assert.equal(mismatch.tireMismatch, true);
  assert.equal(mismatch.handlingClass, 2);
  assert.equal(wheelProfile({tire: "solid"}, false, true, D).dp, 18);
  assert.deepEqual(offeredArmorTypes("plastic", true, D), ["plastic", "fireproof", "reflective", "reflectiveFireproof"]);
  assert.equal(dc({...MID, armorType: "radarproof"}).valid, false);
  assert.equal(dc({...MID, metal: {front: 2}}).valid, false);
  assert.equal(facingArmorRepair({design: {body: "midsize", armorType: "fireproof"}, armor: {front: {value: 5, max: 10}}}, "armor:front", D).multiplier, 3);
  const baseCar = dc(MID);
  const withSpoiler = dc({...MID, items: [PRESETS.spoiler], speed: 70});
  assert.deepEqual([withSpoiler.cost - baseCar.cost, withSpoiler.weight - baseCar.weight, withSpoiler.handlingClass], [500, 100, baseCar.handlingClass]);
  assert.equal(equipmentHandling([PRESETS.spoiler], {}, 70, {body: "midsize"}, D), 0);
  assert.equal(aerodynamicDifficulty([PRESETS.spoiler], 60, D), -1);
  assert.equal(aerodynamicDifficulty([PRESETS.spoiler, PRESETS.airdam], 60, D), -2);
  assert.equal(dc({body: "midsize", suspension: "offroad", plant: "car3", tire: "solid", offroad: true, items: [PRESETS.airdam]}).valid, false);
  assert.equal(dc({body: "trikeHeavy", chassis: "standard", reversed: true, plant: "cycle4", tire: "resistant", items: [PRESETS.airdam]}).valid, false);
  assert.equal(dc({...MID, armor: {front: 10}, items: [PRESETS.ramplate, PRESETS.brushcutter]}).valid, true);
  assert.equal(weaponEffectiveMaxDp({durability: {value: 3, max: 3}, magazines: [{id: "m1"}]}, D), 4);
  assert.equal(weaponEffectiveMaxDp({durability: {value: 3, max: 3}, magazines: [{id: "m1"}]}), 3);
  for (const key of ["smartLink", "singleComputer", "vehicleComputer", "rollCage", "safetySeat", "brakeControl", "activeSuspension", "decoyRamplate", "bumperSpikesFront", "armoredSearchlight"]) {
    assert.equal(dc({...MID, armor: {front: 10}, items: [PRESETS[key]]}).valid, false, key);
  }

  const wg = wheelguardConstruction({body: "midsize", armorType: "plastic", wheels: 4}, {guardCorner: "rear-left", armorType: "fireproof", guardArmor: {value: 10, max: 10}, guardMetal: {value: 0, max: 0}}, [1, 1], D);
  assert.deepEqual([wg.cost, wg.weight], [200, 40]);
  assert.throws(() => wheelguardConstruction({body: "midsize", armorType: "plastic", wheels: 4}, {guardCorner: "rear-left", armorType: "plastic", guardArmor: {value: 11, max: 11}, guardMetal: {value: 0, max: 0}}, [1, 1], D));

  const w1 = {id: "w1", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const w2 = {id: "w2", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const neural = {id: "n1", type: "component", system: {...structuredClone(PRESETS.neuralAim.system), aimingPosition: "driver", assignedCrew: "d1", assignedWeapon: "w1"}};
  const crew = [{actorId: "d1", role: "driver"}];
  assert.equal(aimingBonus({items: [w1, w2, neural], crew, personId: "d1", weapon: w1, shared: true, ruleset: CLASSIC_RULESET}), 0);
  assert.equal(aimingBonus({items: [w1, w2, neural], crew, personId: "d1", weapon: w1, shared: true, ...D}), 3);
  assert.equal(volleyAimingBonuses({weapons: [w1, w2], aimed: [w1, w2], items: [w1, w2, neural], crew, personId: "d1", ...D}).get("w2"), 3);
  assert.equal(stealthRefusal([PRESETS.deluxeStealth], "cycleMedium", D), "");
});

test("trike chassis/side weapons and turrets enforce Deluxe rules in construction and turrets.mjs", () => {
  assert.equal(dc({body: "trikeMedium", chassis: "heavy", plant: "cycle3", tire: "resistant"}).valid, false);
  const sideCannon = structuredClone(PRESETS.cannon);
  sideCannon.system.mount = "left";
  assert.equal(dc({body: "trikeHeavy", chassis: "standard", plant: "cycle4", tire: "resistant", items: [sideCannon]}).valid, false);
  const sideMg = structuredClone(PRESETS.gun);
  sideMg.system.mount = "left";
  assert.equal(dc({body: "trikeHeavy", chassis: "standard", plant: "cycle4", tire: "resistant", items: [sideMg]}).valid, true);

  assert.ok(!vehiclePurchaseMounts("minibus", "", D).includes("turretBack"));
  assert.equal(dc({body: "minibus", plant: "truckSmall", tire: "standard", wheels: 10, crew: 2, gunners: 1, items: [PRESETS.turret2, {...structuredClone(PRESETS.turret2), system: {...PRESETS.turret2.system, mount: "turretBack"}}]}).valid, false);

  assert.equal(dc({body: "van", plant: "car4", tire: "solid", crew: 2, gunners: 1, items: [PRESETS.universalGunnerTurret3]}).valid, true);
  assert.equal(bodyPlatformCapacity("van", D), 3);
  assert.equal(bodyPlatformCapacity("midsize", D), 0);
  const cupola = {id: "c1", type: "component", system: {...structuredClone(PRESETS.gunnerTurret3.system), assignedCrew: "g1"}};
  const cupGun = {id: "w1", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "turret"}};
  const frontGun = {id: "w2", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const sl = {id: "sl1", type: "component", system: {...structuredClone(PRESETS.smartLink.system), linkMembers: ["w1", "w2"]}};
  const crew = [{actorId: "d1", role: "driver"}, {actorId: "g1", role: "gunner"}];
  assert.equal(turretGunnerRefusal([cupola, cupGun, frontGun, sl], crew, "g1", frontGun, {ruleset: CLASSIC_RULESET}), "");
  assert.ok(turretGunnerRefusal([cupola, cupGun, frontGun, sl], crew, "g1", frontGun, D).length > 0);
});

test("stock designs key statsCache by ruleset and verify Deluxe-legal designs including tarmacPacer", () => {
  const deluxeAllowed = allowedPublications({}, D);
  const deluxeChoices = stockDesignChoices({allowed: deluxeAllowed, ...D});
  assert.ok(deluxeChoices.some(c => c.value === "tarmacPacer") && deluxeChoices.length >= 11);

  const classicChoices = stockDesignChoices({allowed: allowedPublications({}), ruleset: CLASSIC_RULESET});
  assert.notEqual(classicChoices.find(c => c.value === "tarmacPacer").label, deluxeChoices.find(c => c.value === "tarmacPacer").label);
  const classicStats = evaluateStockDesign(STOCK_DESIGNS.tarmacPacer, {ruleset: CLASSIC_RULESET});
  const deluxeStats = evaluateStockDesign(STOCK_DESIGNS.tarmacPacer, D);
  assert.equal(deluxeStats.valid, true);
  assert.equal(deluxeStats.powerCapacity, 200);
  assert.notEqual(classicStats.powerCapacity, deluxeStats.powerCapacity);
  assert.equal(stockDesignAllowed(STOCK_DESIGNS.tarmacPacer, deluxeAllowed, D), true);
  assert.equal(requireAllowedStockDesign(STOCK_DESIGNS.tarmacPacer, deluxeAllowed, D), STOCK_DESIGNS.tarmacPacer);
  const allPubs = allowedPublications({"classic-2014": true, "compendium-2e-1990": true}, D);
  assert.equal(stockDesignAllowed(STOCK_DESIGNS.brimstoneSaloon, allPubs, D), false);
  assert.throws(() => requireAllowedStockDesign(STOCK_DESIGNS.brimstoneSaloon, allPubs, D), /not valid under Original \(Deluxe 1985\)/);
  assert.ok(stockDesignSources(STOCK_DESIGNS.depotShuttle).some(s => s.sources?.some(src => src.publication === DELUXE_RULESET)));
  assert.equal(basePublicationFor(DELUXE_RULESET), DELUXE_RULESET);
  assert.ok(allowedFamilies(deluxeAllowed, DELUXE_RULESET).has("helicopter"));
});

test("Deluxe review regressions", () => {
  const md = {body: "midsize", tire: "resistant"};
  assert.throws(() => tireUnitProfile(md, {tire: "resistant", steelbelt: true}, D), NOT_DELUXE);
  assert.throws(() => partPurchaseQuote({type: "component", system: {kind: "tire", tireSpec: {tire: "resistant", steelbelt: true}}}, {design: md, ...D}), NOT_DELUXE);
  assert.throws(() => tireUnitProfile({body: "minibus", tire: "standard"}, {tire: "standard", steelbelt: true}, D), NOT_DELUXE);
  assert.throws(() => tireUnitProfile({body: "minibus", tire: "plasticCore"}, {tire: "plasticCore"}, D), NOT_DELUXE);
  assert.equal(tireUnitProfile({body: "minibus", tire: "solid"}, {tire: "solid"}, D).dp, 18);
  const radarSpoiler = structuredClone(PRESETS.spoiler);
  radarSpoiler.system.armorType = "radarproof";
  assert.equal(dc({...MID, items: [radarSpoiler]}).valid, false);
  assert.throws(() => partPurchaseQuote(radarSpoiler, {design: {body: "midsize", armorType: "plastic"}, ...D}), NOT_DELUXE);
  const badPersonal = structuredClone(PERSONAL_PRESETS.irGoggles);
  badPersonal.flags["ballistic-asphalt"].alsoIn = [{publication: "classic-2014", page: 46}];
  const audit = auditEquipmentPresets({}, {badPersonal});
  assert.equal(audit.ok, false);
  assert.deepEqual(audit.invalidGateEntries, ["personal:badPersonal"]);
  const mkG = (id, c) => ({id, type: "component", system: {...structuredClone(PRESETS.wheelguard.system), guardCorner: c, guardConfigured: true, guardArmor: {value: 5, max: 5}, guardMetal: {value: 0, max: 0}}});
  const [g1, g2] = [mkG("g1", "rear-left"), mkG("g2", "rear-right")];
  const act = {id: "a1", type: "component", system: {...structuredClone(PRESETS.guardActuator.system), guardMembers: ["g1", "g2"]}};
  const cBase = construction({...MID, items: [g1, g2]}), cAct = construction({...MID, items: [g1, g2, act]});
  assert.deepEqual([cAct.cost - cBase.cost, cAct.weight - cBase.weight, cAct.usedSpaces - cBase.usedSpaces], [250, 50, 1]);
  const dBase = dc({...MID, items: [g1, g2]}), dAct = dc({...MID, items: [g1, g2, act]});
  assert.equal(dAct.valid, true, dAct.errors.join("; "));
  assert.deepEqual([dAct.cost - dBase.cost, dAct.weight - dBase.weight, dAct.usedSpaces - dBase.usedSpaces], [500, 100, 2]);
  const actQuote = partPurchaseQuote(act, {design: {body: "midsize", armorType: "plastic", wheels: 4}, ...D});
  assert.deepEqual([actQuote.base, actQuote.weight, actQuote.total], [500, 100, 550]);
  assert.throws(() => partPurchaseQuote(PRESETS.guardActuator, {design: {body: "cycleLight", armorType: "plastic", wheels: 2}, ...D}), /retractable wheel guards/);
  assert.throws(() => partPurchaseQuote(PRESETS.guardActuator, {design: {body: "trikeHeavy", armorType: "plastic", wheels: 3}, ...D}), /retractable wheel guards/);
  const tank = {id: "t1", type: "component", system: {kind: "fuelTank", gas: {tank: "economy", gallons: 10}, durability: {value: 1, max: 1}}};
  assert.equal(dc({body: "minibus", plant: "truckGasSmall", tire: "standard", wheels: 10, items: [tank]}).valid, false);
  assert.equal(dc({body: "heliStandard", plant: "heliStandard", items: [PRESETS.deluxeRocketPlatform]}).valid, false);
  assert.throws(() => partPurchaseQuote(PRESETS.deluxeRocketPlatform, {design: {body: "heliStandard", armorType: "plastic"}, ...D}), /Rocket platform capacity/);
  assert.equal(dc({body: "minibus", plant: "truckSmall", tire: "solid", wheels: 10, rearTires: {tire: "plasticCore"}}).valid, false);
  assert.equal(dc({body: "minibus", plant: "truckSmall", tire: "solid", wheels: 10, wheelTires: [{index: 2, tire: "standard", steelbelt: true}]}).valid, false);
  const resCar5 = {id: "rp1", type: "component", system: secondPlantSystem("car5", PLANTS.car5, D)};
  assert.equal(dc({body: "van", plant: "car3", tire: "solid", items: [resCar5]}).valid, false);
  assert.equal(dc({body: "van", plant: "car3", tire: "solid", secondPlantRunning: "car5"}).valid, false);
  assert.throws(() => partPurchaseQuote(resCar5, {design: {body: "van", plant: "car3", armorType: "plastic"}, ...D}), NOT_DELUXE);
  const heliQ = partPurchaseQuote({type: "component", system: {kind: "plant", plant: "heliStandard"}}, {design: {body: "heliStandard", plant: "heliStandard", armorType: "plastic"}, ...D});
  assert.deepEqual([heliQ.base, heliQ.weight], [20000, 3500]);
  const ghQ = partPurchaseQuote({type: "component", system: {kind: "plant", plant: "heliMini"}}, {design: {body: "midsize", plant: "heliMini", grasshopper: true, armorType: "plastic"}, ...D});
  assert.deepEqual([ghQ.base, ghQ.weight], [10000, 2500]);
  assert.throws(() => partPurchaseQuote({type: "component", system: {kind: "plant", plant: "car5"}}, {design: {body: "midsize", plant: "car3", armorType: "plastic"}, ...D}), NOT_DELUXE);
  assert.throws(() => partPurchaseQuote({type: "component", system: {kind: "plant", plant: "gasSmall"}}, {design: {body: "midsize", plant: "car3", armorType: "plastic"}, ...D}), NOT_DELUXE);
  for (const armorType of [undefined, ""]) {
    const wgItem = {id: "wg", type: "component", system: {kind: "wheelguard", guardCorner: "rear-left", guardConfigured: true, ...(armorType !== undefined ? {armorType} : {}), guardArmor: {value: 5, max: 5}, guardMetal: {value: 0, max: 0}, durability: {value: 1, max: 1}}};
    const b = dc({...MID, armorType: "fireproof"}), w = dc({...MID, armorType: "fireproof", items: [wgItem]});
    const q = partPurchaseQuote(wgItem, {design: {body: "midsize", armorType: "fireproof", wheels: 4}, ...D});
    assert.deepEqual([w.cost - b.cost, w.weight - b.weight], [q.base, q.weight]);
  }
  assert.ok(stockDesignChoices(D).some(c => c.value === "tarmacPacer"));
});
