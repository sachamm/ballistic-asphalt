// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Wave 2A-4 Deluxe 1985 construction, catalog, publications,
// heavy vehicle, helicopter, and stock design dispatch.
import {test} from "node:test";
import assert from "node:assert/strict";
import {DELUXE_RULESET,CLASSIC_RULESET} from "../module/rules/ruleset.mjs";
import {allowedPublications,allowedFamilies,basePublicationFor,presetAllowed} from "../module/rules/publications.mjs";
import {PRESETS,INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {construction,weaponEffectiveMaxDp,wheelProfile} from "../module/rules/construction.mjs";
import {powerRatePer10Miles,powerRange,rechargeCost,tripPower} from "../module/rules/power-supply.mjs";
import {plantUnits} from "../module/rules/second-plant.mjs";
import {offeredArmorTypes} from "../module/rules/armor-types.mjs";
import {facingArmorRepair} from "../module/rules/armor-repair.mjs";
import {aerodynamicDifficulty,aimingBonus,equipmentHandling,volleyAimingBonuses} from "../module/rules/equipment.mjs";
import {wheelguardConstruction} from "../module/rules/wheelguards.mjs";
import {bodyPlatformCapacity,turretGunnerRefusal,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {stealthRefusal} from "../module/rules/stealth.mjs";
import {cycleBladeOutcome,cyclePushTarget,sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {oversizedDesign,oversizedTopSpeed,truckTire} from "../module/rules/oversized.mjs";
import {luxurySeatSources} from "../module/rules/truck-stop.mjs";
import {hitchConstruction,trailerConversionStats} from "../module/rules/car-trailers.mjs";
import {assaultRampClosePhases,emergencyPlateConstruction,fifthWheelGuardConstruction,semiTrailerErrors,windjammerConstruction,windjammerRetractPhases} from "../module/rules/big-rigs.mjs";
import {grasshopperSpec,helicopterClimbDeductions,helicopterCrashResult,helicopterDesign,helicopterPerformance} from "../module/rules/helicopters.mjs";
import {STOCK_DESIGNS,evaluateStockDesign,stockDesignAllowed,stockDesignChoices,stockDesignSources} from "../module/data/stock-designs.mjs";

const D = {ruleset: DELUXE_RULESET};

test("catalog has all 10 new 4-space turret/cupola/universal presets and Deluxe presets with unique names", () => {
  const tenTurrets = [
    "turret4", "popup4", "universalTurret4", "universalPopup4",
    "gunnerTurret4", "gunnerPopup4",
    "universalGunnerTurret3", "universalGunnerTurret4",
    "universalGunnerPopup3", "universalGunnerPopup4"
  ];
  const deluxePresets = [
    "deluxeRadarMissile", "deluxeWireMissile", "deluxeTankGun", "deluxeBomb",
    "deluxeStealth", "deluxeRemoteSender", "deluxeRocketPlatform"
  ];
  for (const key of [...tenTurrets, ...deluxePresets]) {
    assert.ok(INSTALLABLE_PRESETS[key], `Missing preset ${key}`);
    assert.equal(presetAllowed(INSTALLABLE_PRESETS[key], allowedPublications({}, D)), true, `${key} should be allowed in Deluxe`);
  }
  assert.ok(PERSONAL_PRESETS.deluxeApFlechetteGrenade);
  assert.equal(PERSONAL_PRESETS.deluxeApFlechetteGrenade.system.cost, 50);
  assert.equal(PERSONAL_PRESETS.deluxeApFlechetteGrenade.system.weight, 0);

  // Globally unique names across PRESETS.
  const names = Object.values(PRESETS).map(p => p.name);
  assert.equal(new Set(names).size, names.length);

  // Audit passes cleanly and readyActions are never stored on preset definitions.
  assert.equal(auditEquipmentPresets().ok, true);
  for (const preset of Object.values(INSTALLABLE_PRESETS)) {
    assert.equal(preset.readyActions, undefined);
    assert.equal(preset.system?.readyActions, undefined);
  }
  // Deluxe search includes Deluxe presets and excludes Classic-only disallowed items.
  const deluxeAllowed = allowedPublications({}, D);
  const found = searchEquipment("", "", {allowed: deluxeAllowed}).map(e => e.value);
  assert.ok(found.includes("deluxeRadarMissile"));
  assert.ok(found.includes("universalGunnerTurret4"));
  assert.ok(!found.includes("smartLink"));
  assert.ok(!found.includes("rollCage"));
});

test("power-supply dispatches Deluxe range table and flat recharges while preserving Classic default", () => {
  assert.equal(powerRatePer10Miles(55), 10);
  assert.equal(powerRatePer10Miles(100, {helicopter: true}), 10);
  assert.equal(tripPower({max: 200, topSpeed: 100, speed: 60, miles: 10, ruleset: DELUXE_RULESET}), 11);
  assert.equal(powerRange({value: 200, max: 200, topSpeed: 100, speed: 55, ruleset: DELUXE_RULESET}), 200);
  assert.equal(rechargeCost({family: "cycle", ruleset: DELUXE_RULESET}), 20);
  assert.equal(rechargeCost({family: "trike", ruleset: DELUXE_RULESET}), 20);
  assert.equal(rechargeCost({family: "car", ruleset: DELUXE_RULESET}), 50);
  assert.equal(rechargeCost({family: "truck", ruleset: DELUXE_RULESET}), 100);
  assert.equal(rechargeCost({family: "helicopter", ruleset: DELUXE_RULESET}), 250);
  // Classic default untouched.
  assert.equal(rechargeCost({value: 100, max: 150}), 10);
  assert.equal(plantUnits("car1", [500, 500, 3, 5, 800], D), 200);
  assert.equal(plantUnits("car1", [500, 500, 3, 5, 800]), 150);
});

test("light vehicle construction dispatches Deluxe bodies, plants, tires, armor, HC cap, aero, and accessories", () => {
  // 7 car bodies only; sedan and camper rejected in Deluxe.
  assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", ruleset: DELUXE_RULESET}).valid, true);
  assert.equal(construction({body: "sedan", plant: "car3", tire: "resistant", ruleset: DELUXE_RULESET}).valid, false);
  assert.equal(construction({body: "camper", plant: "car4", tire: "resistant", ruleset: DELUXE_RULESET}).valid, false);

  // 6-wheel pickup & van legal; 6-wheel midsize rejected.
  assert.equal(construction({body: "pickup", chassis: "extraHeavy", wheels: 6, plant: "car4", tire: "solid", ruleset: DELUXE_RULESET}).valid, true);
  assert.equal(construction({body: "midsize", wheels: 6, plant: "car3", tire: "resistant", ruleset: DELUXE_RULESET}).valid, false);

  // Listed plant top speeds (80/90/100/100/120) and 200 PU; hybrid car5 falls back to formula.
  assert.equal(construction({body: "subcompact", plant: "car1", tire: "standard", ruleset: DELUXE_RULESET}).topSpeed, 80);
  assert.equal(construction({body: "subcompact", plant: "car1", tire: "standard", ruleset: DELUXE_RULESET}).powerCapacity, 200);
  assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", ruleset: DELUXE_RULESET}).topSpeed, 100);
  assert.equal(construction({body: "van", plant: "car6", tire: "solid", ruleset: DELUXE_RULESET}).topSpeed, 120);
  const hybridCar5 = construction({body: "midsize", plant: "car5", tire: "resistant", ruleset: DELUXE_RULESET});
  assert.equal(hybridCar5.valid, false);
  assert.ok(hybridCar5.topSpeed > 0);

  // HC cap 3 and no subcompact +1 bonus.
  const sub = construction({body: "subcompact", suspension: "heavy", plant: "car1", tire: "standard", ruleset: DELUXE_RULESET});
  assert.equal(sub.handlingClass, 3);
  const subRad = construction({body: "subcompact", suspension: "heavy", plant: "car1", tire: "resistant", radial: true, ruleset: DELUXE_RULESET});
  assert.equal(subRad.handlingClass, 3);

  // 6 discrete car tires & mismatch -1 HC.
  assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", steelbelt: true, ruleset: DELUXE_RULESET}).valid, false);
  const mismatch = construction({body: "midsize", plant: "car3", tire: "resistant", rearTires: {tire: "solid"}, ruleset: DELUXE_RULESET});
  assert.equal(mismatch.tireMismatch, true);
  assert.equal(mismatch.handlingClass, 2);

  // 4 plastic armor types only; fireproof repair is 3x in Deluxe.
  assert.deepEqual(offeredArmorTypes("plastic", true, D), ["plastic", "fireproof", "reflective", "reflectiveFireproof"]);
  assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", armorType: "radarproof", ruleset: DELUXE_RULESET}).valid, false);
  assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", metal: {front: 2}, ruleset: DELUXE_RULESET}).valid, false);
  const repair = facingArmorRepair({design: {body: "midsize", armorType: "fireproof"}, armor: {front: {value: 5, max: 10}}}, "armor:front", D);
  assert.equal(repair.multiplier, 3);

  // Flat $500/100 lb Spoiler & Airdam, 0 HC, -D1 each at >= 60 mph.
  const baseCar = construction({body: "midsize", plant: "car3", tire: "resistant", ruleset: DELUXE_RULESET});
  const withSpoiler = construction({body: "midsize", plant: "car3", tire: "resistant", items: [PRESETS.spoiler], speed: 70, ruleset: DELUXE_RULESET});
  assert.equal(withSpoiler.cost - baseCar.cost, 500);
  assert.equal(withSpoiler.weight - baseCar.weight, 100);
  assert.equal(withSpoiler.handlingClass, baseCar.handlingClass);
  assert.equal(equipmentHandling([PRESETS.spoiler], {}, 70, {body: "midsize"}, D), 0);
  assert.equal(aerodynamicDifficulty([PRESETS.spoiler], 60, D), -1);
  assert.equal(aerodynamicDifficulty([PRESETS.spoiler, PRESETS.airdam], 60, D), -2);
  // No airdam on off-road suspension or reversed trike in Deluxe.
  assert.equal(construction({body: "midsize", suspension: "offroad", plant: "car3", tire: "solid", offroad: true, items: [PRESETS.airdam], ruleset: DELUXE_RULESET}).valid, false);
  assert.equal(construction({body: "trikeHeavy", chassis: "standard", reversed: true, plant: "cycle4", tire: "resistant", items: [PRESETS.airdam], ruleset: DELUXE_RULESET}).valid, false);

  // Brushcutter + Ramplate legal in Deluxe.
  const brushRam = construction({body: "midsize", plant: "car3", tire: "resistant", armor: {front: 10}, items: [PRESETS.ramplate, PRESETS.brushcutter], ruleset: DELUXE_RULESET});
  assert.equal(brushRam.valid, true, brushRam.errors.join("; "));

  // Extra magazine +1 DP effective max DP in Deluxe.
  assert.equal(weaponEffectiveMaxDp({durability: {value: 3, max: 3}, magazines: [{id: "m1"}]}, D), 4);
  assert.equal(weaponEffectiveMaxDp({durability: {value: 3, max: 3}, magazines: [{id: "m1"}]}), 3);

  // Disallowed accessories rejected in Deluxe.
  for (const key of ["smartLink", "singleComputer", "vehicleComputer", "rollCage", "safetySeat", "brakeControl", "activeSuspension", "decoyRamplate", "bumperSpikesFront", "armoredSearchlight"]) {
    assert.equal(construction({body: "midsize", plant: "car3", tire: "resistant", armor: {front: 10}, items: [PRESETS[key]], ruleset: DELUXE_RULESET}).valid, false, `${key} should be rejected in Deluxe`);
  }

  // Independent plastic armor type on wheelguards (max 10 pts).
  const wg = wheelguardConstruction({body: "midsize", armorType: "plastic", wheels: 4}, {guardCorner: "rear-left", armorType: "fireproof", guardArmor: {value: 10, max: 10}, guardMetal: {value: 0, max: 0}}, [1, 1], D);
  assert.equal(wg.cost, 200);
  assert.equal(wg.weight, 40);
  assert.throws(() => wheelguardConstruction({body: "midsize", armorType: "plastic", wheels: 4}, {guardCorner: "rear-left", armorType: "plastic", guardArmor: {value: 11, max: 11}, guardMetal: {value: 0, max: 0}}, [1, 1], D));

  // Neural weapon link shares bonus in linked volley in Deluxe.
  const w1 = {id: "w1", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const w2 = {id: "w2", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const neural = {id: "n1", type: "component", system: {...structuredClone(PRESETS.neuralAim.system), aimingPosition: "driver", assignedCrew: "d1", assignedWeapon: "w1"}};
  const crew = [{actorId: "d1", role: "driver"}];
  assert.equal(aimingBonus({items: [w1, w2, neural], crew, personId: "d1", weapon: w1, shared: true, ruleset: CLASSIC_RULESET}), 0);
  assert.equal(aimingBonus({items: [w1, w2, neural], crew, personId: "d1", weapon: w1, shared: true, ruleset: DELUXE_RULESET}), 3);
  assert.equal(volleyAimingBonuses({weapons: [w1, w2], aimed: [w1, w2], items: [w1, w2, neural], crew, personId: "d1", ruleset: DELUXE_RULESET}).get("w2"), 3);

  // Single stealth kit works on cycles in Deluxe.
  assert.equal(stealthRefusal([PRESETS.deluxeStealth], "cycleMedium", D), "");
});

test("cycles, sidecars, and trikes enforce Deluxe rules", () => {
  // Trikes require standard chassis + side-weapon restriction.
  assert.equal(construction({body: "trikeMedium", chassis: "heavy", plant: "cycle3", tire: "resistant", ruleset: DELUXE_RULESET}).valid, false);
  const sideCannon = structuredClone(PRESETS.cannon);
  sideCannon.system.mount = "left";
  assert.equal(construction({body: "trikeHeavy", chassis: "standard", plant: "cycle4", tire: "resistant", items: [sideCannon], ruleset: DELUXE_RULESET}).valid, false);
  const sideMg = structuredClone(PRESETS.gun);
  sideMg.system.mount = "left";
  assert.equal(construction({body: "trikeHeavy", chassis: "standard", plant: "cycle4", tire: "resistant", items: [sideMg], ruleset: DELUXE_RULESET}).valid, true);

  // 5-face sidecar armor (no top).
  const scBad = sidecarConstruction({body: "cycleHeavy", frame: "heavySidecar", armor: {front: 5, top: 2}, ruleset: DELUXE_RULESET});
  assert.equal(scBad.valid, false);
  const scOk = sidecarConstruction({body: "cycleHeavy", frame: "heavySidecar", armor: {front: 5, rear: 5, left: 2, right: 5, underbody: 2}, ruleset: DELUXE_RULESET});
  assert.equal(scOk.valid, true);

  // Deluxe cycle blade damage and no push-reverse.
  assert.equal(cycleBladeOutcome({speed: 15, die: 2, ruleset: DELUXE_RULESET}).damage, 1);
  assert.equal(cycleBladeOutcome({speed: 35, die: 2, ruleset: DELUXE_RULESET}).damage, 3);
  assert.throws(() => cyclePushTarget(-2.5, D));
});

test("oversized trucks, buses, car trailers, big rigs, turrets, and helicopters dispatch to Deluxe", () => {
  // Truck tire DP 6/9/14/18 and top speed 100.
  assert.deepEqual(["standard", "reinforced", "resistant", "solid"].map(t => truckTire(t, D).dp), [6, 9, 14, 18]);
  assert.equal(wheelProfile({tire: "solid"}, false, true, D).dp, 18);
  assert.equal(oversizedTopSpeed(40000, 15000, D), 100);
  assert.equal(oversizedDesign({body: "minibus", plant: "truckSmall", tire: "standard", ruleset: DELUXE_RULESET}).topSpeed, 100);

  // Single-turret minibus in Deluxe; luxury seating on all 3 bus bodies.
  assert.ok(!vehiclePurchaseMounts("minibus", "", D).includes("turretBack"));
  const twoTurretMini = construction({
    body: "minibus", plant: "truckSmall", tire: "standard", wheels: 10, crew: 2, gunners: 1,
    items: [PRESETS.turret2, {...structuredClone(PRESETS.turret2), system: {...PRESETS.turret2.system, mount: "turretBack"}}],
    ruleset: DELUXE_RULESET
  });
  assert.equal(twoTurretMini.valid, false);
  for (const bus of ["minibus", "bus30", "bus40"]) {
    assert.ok(luxurySeatSources(bus).some(s => s.publication === DELUXE_RULESET));
  }

  // Car trailers: Deluxe reefer (+80% cost, -10% floor spaces & load, +15% round wt); no tanker/dumper/hitch armor.
  const reefer = trailerConversionStats("trailer10Van", "reefer", D);
  assert.equal(reefer.cost, Math.round(700 * 1.8));
  assert.equal(reefer.weight, Math.round(1600 * 1.15));
  assert.equal(reefer.load, 4700 - Math.floor(4700 * 0.1));
  assert.equal(reefer.spaces, 20 - Math.floor(20 * 0.1));
  assert.ok(trailerConversionStats("trailer10Van", "tanker", D).errors.length > 0);
  assert.ok(trailerConversionStats("trailer10Van", "dumper", D).errors.length > 0);
  assert.ok(hitchConstruction({hitch: "standard", hitchArmor: 2}, D).errors.length > 0);

  // Big rigs: no semiDualFlatbed, 5th-wheel guard, emergency plate, windjammer; 1 * P phase scaling.
  assert.equal(assaultRampClosePhases(CLASSIC_RULESET), 5);
  assert.equal(assaultRampClosePhases(DELUXE_RULESET), 10);
  assert.equal(windjammerRetractPhases(CLASSIC_RULESET), 5);
  assert.equal(windjammerRetractPhases(DELUXE_RULESET), 10);
  assert.ok(fifthWheelGuardConstruction({body: "tractorCabover", fifthWheelGuard: 5}, D).errors.length > 0);
  assert.ok(emergencyPlateConstruction({body: "semiVan", emergencyPlate: true}, D).errors.length > 0);
  assert.ok(windjammerConstruction({body: "tractorCabover", windjammer: true}, D).errors.length > 0);
  assert.ok(semiTrailerErrors({body: "semiDualFlatbed", chassis: "standard", suspension: "heavy", tire: "standard", ruleset: DELUXE_RULESET}).length > 0);

  // Turrets: Universal Cupolas legal in Deluxe; gunner fires cupola only; 3-space rocket platform vans/oversized only.
  const vanCupola = construction({body: "van", plant: "car4", tire: "solid", crew: 2, gunners: 1, items: [PRESETS.universalGunnerTurret3], ruleset: DELUXE_RULESET});
  assert.equal(vanCupola.valid, true, vanCupola.errors.join("; "));
  assert.equal(bodyPlatformCapacity("van", D), 3);
  assert.equal(bodyPlatformCapacity("midsize", D), 0);
  const cupola = {id: "c1", type: "component", system: {...structuredClone(PRESETS.gunnerTurret3.system), assignedCrew: "g1"}};
  const cupGun = {id: "w1", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "turret"}};
  const frontGun = {id: "w2", type: "weapon", system: {...structuredClone(PRESETS.gun.system), mount: "front"}};
  const sl = {id: "sl1", type: "component", system: {...structuredClone(PRESETS.smartLink.system), linkMembers: ["w1", "w2"]}};
  const crew = [{actorId: "d1", role: "driver"}, {actorId: "g1", role: "gunner"}];
  assert.equal(turretGunnerRefusal([cupola, cupGun, frontGun, sl], crew, "g1", frontGun, {ruleset: CLASSIC_RULESET}), "");
  assert.ok(turretGunnerRefusal([cupola, cupGun, frontGun, sl], crew, "g1", frontGun, D).length > 0);

  // Helicopters: listed top speeds 180/200, car-only Grasshopper, 1d6 crash table, 10-phase climb deductions.
  assert.equal(helicopterPerformance(5000, 3500, {plant: "heliMini", ruleset: DELUXE_RULESET}).topSpeed, 180);
  assert.equal(helicopterPerformance(8000, 5000, {plant: "heliSmall", ruleset: DELUXE_RULESET}).topSpeed, 200);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", cacr: true, ruleset: DELUXE_RULESET}).valid, false);
  const gh = grasshopperSpec({body: "midsize", plant: "heliSmall", weight: 5000, ruleset: DELUXE_RULESET});
  assert.equal(gh.valid, true);
  assert.equal(gh.groundAcceleration, 5);
  assert.equal(gh.groundTopSpeed, 200);
  assert.equal(grasshopperSpec({body: "sedan", plant: "heliSmall", weight: 5000, ruleset: DELUXE_RULESET}).valid, false);
  assert.equal(grasshopperSpec({body: "midsize", plant: "heliSmall", weight: 5000, turrets: 1, ruleset: DELUXE_RULESET}).valid, false);
  const crash = helicopterCrashResult({dice: 1, speed: 60, ruleset: DELUXE_RULESET});
  assert.equal(crash.table, 4);
  assert.equal(crash.kind, "involuntaryVeer");
  const climb10 = helicopterClimbDeductions({schedule: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], phase: 6, climbInches: 0.5, ruleset: DELUXE_RULESET});
  assert.equal(climb10.deductions.length, 10);
});

test("stock designs key statsCache by ruleset and verify 11 existing designs including tarmacPacer are Deluxe-legal", () => {
  const deluxeAllowed = allowedPublications({}, D);
  const deluxeChoices = stockDesignChoices({allowed: deluxeAllowed, ruleset: DELUXE_RULESET});
  const deluxeKeys = deluxeChoices.map(c => c.value);
  assert.ok(deluxeKeys.includes("tarmacPacer"), "tarmacPacer must be Deluxe-legal");
  assert.equal(deluxeChoices.length, 11, `Expected 11 Deluxe-legal stock designs, got ${deluxeChoices.length}: ${deluxeKeys.join(", ")}`);

  // Verify statsCache does not collide between Classic and Deluxe.
  const classicStats = evaluateStockDesign(STOCK_DESIGNS.tarmacPacer, {ruleset: CLASSIC_RULESET});
  const deluxeStats = evaluateStockDesign(STOCK_DESIGNS.tarmacPacer, {ruleset: DELUXE_RULESET});
  assert.equal(deluxeStats.valid, true);
  assert.equal(deluxeStats.powerCapacity, 200);
  assert.notEqual(classicStats.powerCapacity, deluxeStats.powerCapacity);
  assert.equal(stockDesignAllowed(STOCK_DESIGNS.tarmacPacer, deluxeAllowed, D), true);
  assert.ok(stockDesignSources(STOCK_DESIGNS.depotShuttle).some(s => s.sources?.some(src => src.publication === DELUXE_RULESET)));
  assert.equal(basePublicationFor(DELUXE_RULESET), DELUXE_RULESET);
  assert.ok(allowedFamilies(deluxeAllowed, DELUXE_RULESET).has("helicopter"));
});
