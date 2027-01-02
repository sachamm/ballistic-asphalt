// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {
  DELUXE_ARMOR_TYPES,
  DELUXE_BUS_BODIES,
  DELUXE_BUS_LUXURY_BODIES,
  DELUXE_BUS_MAX_TURRETS,
  DELUXE_CAR_TRAILER_KEYS,
  DELUXE_DISALLOWED_RIG_OPTIONS,
  DELUXE_DISALLOWED_SEMI_BODIES,
  DELUXE_DISALLOWED_TRAILER_CONVERSIONS,
  DELUXE_GRASSHOPPER_SPEC,
  DELUXE_HELICOPTER_ACCESSORY_KEYS,
  DELUXE_HELICOPTER_ALLOWED_ACCESSORIES,
  DELUXE_HELICOPTER_BODY_KEYS,
  DELUXE_HELICOPTER_DISALLOWED_ACCESSORIES,
  DELUXE_HELICOPTER_PLANT_KEYS,
  DELUXE_HELICOPTER_POWER_UNITS,
  DELUXE_HELICOPTER_RECHARGE_COST,
  DELUXE_HELICOPTER_TOP_SPEEDS,
  DELUXE_LUXURY_SEATING,
  DELUXE_SEMI_TRAILER_KEYS,
  DELUXE_TRACTOR_BODY_KEYS,
  DELUXE_TRACTOR_PLANTS,
  DELUXE_TRAILER_CONVERSIONS,
  DELUXE_TRAILER_HITCH_ARMOR_ALLOWED,
  DELUXE_TRUCK_BED_KEYS,
  DELUXE_TRUCK_CAB_KEYS,
  DELUXE_TRUCK_PLANT_KEYS,
  DELUXE_TRUCK_POWER_UNITS,
  DELUXE_TRUCK_RECHARGE_COST,
  DELUXE_TRUCK_TIRES,
  DELUXE_TRUCK_TIRE_KEYS,
  DELUXE_TRUCK_TOP_SPEED,
  deluxeBusLuxurySeatingAllowed,
  deluxeBusMaxTurrets,
  deluxeGrasshopperSpec,
  deluxeHelicopterDesign,
  deluxeHelicopterDesignerChoices,
  deluxeHelicopterPerformance,
  deluxeHelicopterTopSpeed,
  deluxeHitchConstruction,
  deluxeLuxurySeatSources,
  deluxeOversizedDesign,
  deluxeOversizedTerrain,
  deluxeSemiTrailerDesignerChoices,
  deluxeSemiTrailerValidation,
  deluxeTractorDesignerChoices,
  deluxeTractorValidation,
  deluxeTrailerConversionAllowed,
  deluxeTrailerConversionStats,
  deluxeTruckAcceleration,
  deluxeTruckPlantSpec,
  deluxeTruckTire,
  deluxeTruckTopSpeed,
  isDeluxeArmorType,
  isDeluxeBusBody,
  isDeluxeGrasshopperEligibleBody,
  isDeluxeHelicopterAccessory,
  isDeluxeSemiTrailer,
  isDeluxeTractorBody,
  isDeluxeTruckBed,
  isDeluxeTruckCab,
  isDeluxeTruckPlant,
  isDeluxeTruckTire
} from "../module/rules/deluxe/construction-heavy.mjs";
import {
  DELUXE_BUS_CASES,
  DELUXE_FLATBED_TRAILER_KEYS,
  DELUXE_GRASSHOPPER_CASES,
  DELUXE_HELICOPTER_PLANT_CASES,
  DELUXE_REEFER_TRAILER_CASES,
  DELUXE_TRUCK_ACCEL_CASES,
  DELUXE_TRUCK_PLANT_CASES,
  DELUXE_TRUCK_TIRE_CASES
} from "./fixtures/deluxe-1985-construction-heavy.mjs";

test("Deluxe ten-wheel cabs, 15-foot beds, and truck tires match pp. 37-38", () => {
  assert.deepEqual(DELUXE_TRUCK_CAB_KEYS, ["cabOverEngine", "cabLongHood"]);
  assert.deepEqual(DELUXE_TRUCK_BED_KEYS, ["open", "box", "chilled", "tank", "tipper"]);
  assert.equal(isDeluxeTruckCab("cabOverEngine"), true);
  assert.equal(isDeluxeTruckCab("sedan"), false);
  assert.equal(isDeluxeTruckBed("chilled"), true);
  assert.equal(isDeluxeTruckBed("flatbed"), false);

  assert.deepEqual(DELUXE_TRUCK_TIRE_KEYS, ["standard", "reinforced", "resistant", "solid"]);
  assert.equal(isDeluxeTruckTire("plasticCore"), false);
  assert.throws(() => deluxeTruckTire("plasticCore"), RangeError);

  for (const row of DELUXE_TRUCK_TIRE_CASES) {
    assert.deepEqual(DELUXE_TRUCK_TIRES[row.type], [row.cost, row.weight, row.dp]);
    const tire = deluxeTruckTire(row.type);
    assert.equal(tire.cost, row.cost);
    assert.equal(tire.weight, row.weight);
    assert.equal(tire.dp, row.dp);
    assert.equal(tire.spikeImmune, row.spikeImmune);
    assert.equal(tire.debrisImmune, row.debrisImmune);
    assert.deepEqual(tire.errors, []);
  }

  const flagged = deluxeTruckTire("solid", { steelbelt: true, fireproof: true, radial: true });
  assert.equal(flagged.errors.length, 3);
  assert.equal(flagged.dp, 18);

  assert.deepEqual(deluxeOversizedTerrain({ body: "cabOverEngine", tire: "solid" }), {
    oversized: true,
    debrisProofTires: true,
    spikeProofTires: true
  });
  assert.deepEqual(deluxeOversizedTerrain({ body: "cabOverEngine", tire: "resistant" }), {
    oversized: true,
    debrisProofTires: false,
    spikeProofTires: false
  });
});

test("Deluxe truck plants have 100 mph top speed, 200 PU, $100 recharge, and 2.5/5 accel", () => {
  assert.equal(DELUXE_TRUCK_TOP_SPEED, 100);
  assert.equal(DELUXE_TRUCK_POWER_UNITS, 200);
  assert.equal(DELUXE_TRUCK_RECHARGE_COST, 100);
  assert.equal(DELUXE_TRUCK_PLANT_KEYS.length, 5);
  assert.equal(isDeluxeTruckPlant("truckGasSmall"), false);

  for (const row of DELUXE_TRUCK_PLANT_CASES) {
    const spec = deluxeTruckPlantSpec(row.plant);
    assert.equal(spec.cost, row.cost);
    assert.equal(spec.weight, row.weight);
    assert.equal(spec.spaces, row.spaces);
    assert.equal(spec.dp, row.dp);
    assert.equal(spec.maxLoad, row.maxLoad);
    assert.equal(spec.topSpeed, 100);
    assert.equal(spec.powerUnits, 200);
    assert.equal(spec.rechargeCost, 100);
    assert.equal(deluxeTruckTopSpeed(row.maxLoad, row.maxLoad), 100);
    assert.equal(deluxeTruckTopSpeed(row.maxLoad, row.maxLoad + 1), 0);
  }

  for (const row of DELUXE_TRUCK_ACCEL_CASES) {
    assert.equal(deluxeTruckAcceleration(row.speed), row.acceleration);
  }
});

test("Deluxe buses allow luxury seating on all 3 bodies and cap minibus to 1 turret", () => {
  assert.deepEqual(Object.keys(DELUXE_BUS_BODIES), ["minibus", "bus30", "bus40"]);
  assert.deepEqual(DELUXE_BUS_LUXURY_BODIES, ["minibus", "bus30", "bus40"]);
  assert.deepEqual(DELUXE_BUS_MAX_TURRETS, { minibus: 1, bus30: 2, bus40: 2 });
  assert.deepEqual(DELUXE_LUXURY_SEATING, { spaces: 3, weight: 200, cost: 500 });

  for (const row of DELUXE_BUS_CASES) {
    assert.equal(isDeluxeBusBody(row.body), true);
    assert.equal(deluxeBusMaxTurrets(row.body), row.maxTurrets);
    assert.equal(deluxeBusLuxurySeatingAllowed(row.body), row.luxuryAllowed);
    assert.deepEqual(deluxeLuxurySeatSources(row.body), [{ publication: "deluxe-1985", page: row.luxuryPage }]);

    const legal = deluxeOversizedDesign({
      body: row.body,
      plant: "truckSmall",
      tire: "reinforced",
      crew: 1,
      luxuryPassengers: 2,
      turrets: row.maxTurrets
    });
    assert.equal(legal.valid, true, `${row.body} with luxury seating failed: ${legal.errors.join("; ")}`);
    assert.equal(legal.topSpeed, 100);
    assert.equal(legal.tireDP, 9);
    assert.equal(legal.powerUnits, 200);
    assert.equal(legal.rechargeCost, 100);

    const tooManyTurrets = deluxeOversizedDesign({
      body: row.body,
      plant: "truckSmall",
      tire: "reinforced",
      crew: 1,
      turrets: row.maxTurrets + 1
    });
    assert.equal(tooManyTurrets.valid, false);
  }

  assert.equal(deluxeBusLuxurySeatingAllowed("cabOverEngine"), false);
  assert.deepEqual(deluxeLuxurySeatSources("cabOverEngine"), []);
});

test("Deluxe oversized design uses Math.round for weight and cost and rejects non-Deluxe armor/tires/plants", () => {
  assert.deepEqual(DELUXE_ARMOR_TYPES, ["plastic", "fireproof", "reflective", "reflectiveFireproof"]);
  assert.equal(isDeluxeArmorType("metal"), false);
  assert.equal(isDeluxeArmorType("radarproof"), false);

  // Reflective armor weight factor 1.1 on cabOverEngine (14 lb/pt -> 15.4 lb/pt) with 1 pt => .4 rounds down via Math.round.
  const rounded = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "solid",
    bed: "box",
    armorType: "reflective",
    armor: { front: 1 },
    bedArmor: { rear: 1 },
    crew: 1
  });
  // Cost: 10500 + 8000 + 10*1500 + 30*1.1 (33) + 2300 + 30*1.1 (33) = 35866
  // Weight: 3000 + 2500 + 10*150 + 14*1.1 (15.4) + 1150 + 14*1.1 (15.4) + 150 = 8330.8 -> Math.round = 8331
  assert.equal(rounded.valid, true);
  assert.equal(rounded.cost, 35866);
  assert.equal(rounded.weight, 8331);
  assert.equal(rounded.spikeImmuneTires, true);
  assert.equal(rounded.debrisImmuneTires, true);

  // 1 pt of reflective armor on cabOverEngine only (no bed): 14 * 1.1 = 15.4 -> rounds DOWN to 15 (not ceil 16).
  const roundDown = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    armorType: "reflective",
    armor: { front: 1 },
    crew: 1
  });
  // Weight: 3000 + 2500 + 600 + 15.4 + 150 = 6265.4 -> Math.round = 6265
  assert.equal(roundDown.valid, true);
  assert.equal(roundDown.weight, 6265);

  const invalid = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckGasSmall",
    tire: "plasticCore",
    armorType: "radarproof",
    luxuryPassengers: 1,
    crew: 1
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.topSpeed, 0);
  assert.equal(invalid.acceleration, 0);
  assert.ok(invalid.errors.some(err => err.includes("radarproof")));
  assert.ok(invalid.errors.some(err => err.includes("truckGasSmall")));
  assert.ok(invalid.errors.some(err => err.includes("plasticCore")));
  assert.ok(invalid.errors.some(err => err.includes("Luxury bus seating")));

  const badFacing = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "box",
    armor: { roofTypo: 10 },
    bedArmor: { backTypo: 5 },
    crew: 1
  });
  assert.equal(badFacing.valid, false);
  assert.ok(badFacing.errors.some(err => err.includes("roofTypo")));
  assert.ok(badFacing.errors.some(err => err.includes("backTypo")));

  // Tank-bed minimum armor (20 pts per face).
  const tankUnderArmored = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "tank",
    bedArmor: { front: 20, rear: 20, left: 20, right: 20, top: 20, underbody: 19 },
    crew: 1
  });
  assert.equal(tankUnderArmored.valid, false);
  assert.ok(tankUnderArmored.errors.some(err => err.includes("tank bed")));

  const tankOk = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "tank",
    bedArmor: { front: 20, rear: 20, left: 20, right: 20, top: 20, underbody: 20 },
    crew: 1
  });
  assert.equal(tankOk.valid, true, tankOk.errors.join("; "));

  // Open-bed armor restriction (underbody only) and overload capacity allowance.
  const openBedBadArmor = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "open",
    bedArmor: { front: 5, underbody: 5 },
    crew: 1
  });
  assert.equal(openBedBadArmor.valid, false);
  assert.ok(openBedBadArmor.errors.some(err => err.includes("open bed")));

  const openBedOk = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "open",
    bedArmor: { underbody: 10 },
    bedUsed: 25,
    crew: 1
  });
  assert.equal(openBedOk.valid, true, openBedOk.errors.join("; "));

  // Tipper-bed armor restriction (no top).
  const tipperBadArmor = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "tipper",
    bedArmor: { top: 5 },
    crew: 1
  });
  assert.equal(tipperBadArmor.valid, false);
  assert.ok(tipperBadArmor.errors.some(err => err.includes("tipping bed")));

  const tipperOk = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "tipper",
    bedArmor: { front: 5, rear: 5, left: 5, right: 5, underbody: 5 },
    crew: 1
  });
  assert.equal(tipperOk.valid, true, tipperOk.errors.join("; "));

  // Enclosed-bed capacity (box = 30 spaces).
  const boxAtLimit = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "box",
    bedUsed: 30,
    crew: 1
  });
  assert.equal(boxAtLimit.valid, true, boxAtLimit.errors.join("; "));

  const boxOverLimit = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    bed: "box",
    bedUsed: 31,
    crew: 1
  });
  assert.equal(boxOverLimit.valid, false);
  assert.ok(boxOverLimit.errors.some(err => err.includes("Load bed space exceeded")));

  const overloadedTruck = deluxeOversizedDesign({
    body: "cabOverEngine",
    plant: "truckSmall",
    tire: "standard",
    otherWeight: 10000,
    crew: 1
  });
  assert.equal(overloadedTruck.valid, false);
  assert.equal(overloadedTruck.topSpeed, 0);
  assert.equal(overloadedTruck.acceleration, 0);
});

test("Deluxe car trailers (13) apply Deluxe reefer math and reject tanker, dumper, and hitch armor", () => {
  assert.equal(DELUXE_CAR_TRAILER_KEYS.length, 13);
  assert.deepEqual(DELUXE_TRAILER_CONVERSIONS, ["", "reefer"]);
  assert.deepEqual(DELUXE_DISALLOWED_TRAILER_CONVERSIONS, ["tanker", "dumper"]);
  assert.equal(DELUXE_TRAILER_HITCH_ARMOR_ALLOWED, false);
  assert.equal(deluxeTrailerConversionAllowed("reefer"), true);
  assert.equal(deluxeTrailerConversionAllowed("tanker"), false);
  assert.equal(deluxeTrailerConversionAllowed("dumper"), false);

  for (const row of DELUXE_REEFER_TRAILER_CASES) {
    const stats = deluxeTrailerConversionStats(row.body, "reefer");
    assert.deepEqual(stats.errors, []);
    assert.equal(stats.cost, row.cost);
    assert.equal(stats.weight, row.weight);
    assert.equal(stats.load, row.load);
    assert.equal(stats.spaces, row.spaces);
  }

  for (const flatbed of DELUXE_FLATBED_TRAILER_KEYS) {
    const flatReefer = deluxeTrailerConversionStats(flatbed, "reefer");
    assert.equal(flatReefer.errors.length, 1);
  }

  const tanker = deluxeTrailerConversionStats("trailer15Van", "tanker");
  assert.equal(tanker.errors.length, 1);
  const dumper = deluxeTrailerConversionStats("trailer15Van", "dumper");
  assert.equal(dumper.errors.length, 1);

  const okHitch = deluxeHitchConstruction({ hitch: "heavy", hitchRelease: "explosive", hitchArmor: 0 });
  assert.deepEqual(okHitch.errors, []);
  assert.equal(okHitch.cost, 900);
  assert.equal(okHitch.weight, 30);
  assert.equal(okHitch.maxLoad, 12000);
  assert.equal(okHitch.dp, 2);

  const armoredHitch = deluxeHitchConstruction({ hitch: "heavy", hitchArmor: 5 });
  assert.equal(armoredHitch.errors.length, 1);
  assert.equal(armoredHitch.armorCost, 0);
  assert.equal(armoredHitch.armorWeight, 0);
});

test("Deluxe tractors (4) and semis (5) reject semiDualFlatbed, 5th-wheel guard, emergency plate, and windjammer", () => {
  assert.deepEqual(DELUXE_TRACTOR_BODY_KEYS, [
    "tractorCabover",
    "tractorLongnose",
    "tractorSleeperCabover",
    "tractorSleeperLongnose"
  ]);
  assert.deepEqual(DELUXE_SEMI_TRAILER_KEYS, [
    "semiFlatbed",
    "semiVan",
    "semiReefer",
    "semiTanker",
    "semiDumper"
  ]);
  assert.deepEqual(DELUXE_TRACTOR_PLANTS, ["truckRegular", "truckLarge", "truckSuper"]);
  assert.deepEqual(DELUXE_DISALLOWED_SEMI_BODIES, ["semiDualFlatbed"]);
  assert.ok(DELUXE_DISALLOWED_RIG_OPTIONS.includes("fifthWheelGuard"));
  assert.ok(DELUXE_DISALLOWED_RIG_OPTIONS.includes("emergencyPlate"));
  assert.ok(DELUXE_DISALLOWED_RIG_OPTIONS.includes("windjammer"));

  assert.equal(isDeluxeTractorBody("tractorCabover"), true);
  assert.equal(isDeluxeSemiTrailer("semiVan"), true);
  assert.equal(isDeluxeSemiTrailer("semiDualFlatbed"), false);

  const goodTractor = deluxeTractorValidation({
    body: "tractorLongnose",
    plant: "truckLarge",
    tire: "solid"
  });
  assert.equal(goodTractor.valid, true);
  assert.equal(goodTractor.topSpeed, 100);
  assert.equal(goodTractor.powerUnits, 200);
  assert.equal(goodTractor.rechargeCost, 100);

  const badTractor = deluxeTractorValidation({
    body: "tractorLongnose",
    plant: "truckGasLarge",
    tire: "solid",
    fifthWheelGuard: 10,
    windjammer: true
  });
  assert.equal(badTractor.valid, false);
  assert.equal(badTractor.topSpeed, 0);
  assert.equal(badTractor.acceleration, 0);
  assert.ok(badTractor.errors.some(err => err.includes("truckGasLarge")));
  assert.ok(badTractor.errors.some(err => err.includes("Fifth-wheel guard")));
  assert.ok(badTractor.errors.some(err => err.includes("Cab air deflectors")));

  const goodSemi = deluxeSemiTrailerValidation({ body: "semiReefer", tire: "resistant" });
  assert.equal(goodSemi.valid, true);
  assert.equal(goodSemi.turretCapacity, 4);
  assert.equal(goodSemi.maxTurrets, 2);

  const badSemi = deluxeSemiTrailerValidation({
    body: "semiDualFlatbed",
    tire: "solid",
    emergencyPlate: true
  });
  assert.equal(badSemi.valid, false);
  assert.ok(badSemi.errors.some(err => err.includes("semiDualFlatbed")));
  assert.ok(badSemi.errors.some(err => err.includes("emergency plates")));

  const tractorChoices = deluxeTractorDesignerChoices({ body: "tractorCabover" });
  assert.deepEqual(tractorChoices.plant, ["truckRegular", "truckLarge", "truckSuper"]);
  assert.equal(tractorChoices.flag("windjammer"), false);

  const semiChoices = deluxeSemiTrailerDesignerChoices({ body: "semiVan" });
  assert.equal(semiChoices.flag("emergencyPlate"), false);
  assert.equal(semiChoices.flag("assaultRamp"), true);
  assert.throws(() => deluxeSemiTrailerDesignerChoices({ body: "semiDualFlatbed" }), RangeError);

  for (const mod of ["radial", "offroad", "slick", "snowTire"]) {
    const modTractor = deluxeTractorValidation({
      body: "tractorLongnose",
      plant: "truckLarge",
      tire: "solid",
      [mod]: true
    });
    assert.equal(modTractor.valid, false, `tractor should reject ${mod}`);
    const modSemi = deluxeSemiTrailerValidation({
      body: "semiVan",
      tire: "solid",
      [mod]: true
    });
    assert.equal(modSemi.valid, false, `semitrailer should reject ${mod}`);
  }

  assert.equal(deluxeSemiTrailerValidation({ body: "semiTanker", assaultRamp: true }).valid, false);
  assert.equal(deluxeSemiTrailerValidation({ body: "semiTanker", wheelRamps: true }).valid, false);
  assert.equal(deluxeSemiTrailerValidation({ body: "semiVan", bedBox: true }).valid, false);
  assert.equal(deluxeSemiTrailerValidation({ body: "semiFlatbed", bedBox: true, wheelRamps: true }).valid, true);
  assert.equal(deluxeSemiTrailerValidation({ body: "semiVan", assaultRamp: true, wheelRamps: true }).valid, true);

  // Chassis and suspension validation on tractors and semitrailers.
  const badTractorChassis = deluxeTractorValidation({
    body: "tractorLongnose",
    chassis: "light",
    suspension: "light",
    plant: "truckLarge",
    tire: "solid"
  });
  assert.equal(badTractorChassis.valid, false);
  assert.ok(badTractorChassis.errors.some(err => err.includes("chassis")));
  assert.ok(badTractorChassis.errors.some(err => err.includes("suspension")));

  const goodTractorHeavyChassis = deluxeTractorValidation({
    body: "tractorLongnose",
    chassis: "extraHeavy",
    suspension: "heavy",
    plant: "truckLarge",
    tire: "solid"
  });
  assert.equal(goodTractorHeavyChassis.valid, true);

  const badSemiChassisSusp = deluxeSemiTrailerValidation({
    body: "semiVan",
    chassis: "heavy",
    suspension: "light",
    tire: "solid"
  });
  assert.equal(badSemiChassisSusp.valid, false);
  assert.ok(badSemiChassisSusp.errors.some(err => err.includes("chassis")));
  assert.ok(badSemiChassisSusp.errors.some(err => err.includes("suspension")));
});

test("Deluxe helicopters (4 bodies, 4 plants, 7 accessories + skids + hangGlider) reject Compendium extras", () => {
  assert.deepEqual(DELUXE_HELICOPTER_BODY_KEYS, ["heliOneMan", "heliSmall", "heliStandard", "heliTransport"]);
  assert.deepEqual(DELUXE_HELICOPTER_PLANT_KEYS, ["heliMini", "heliSmall", "heliStandard", "heliSuper"]);
  assert.deepEqual(DELUXE_HELICOPTER_TOP_SPEEDS, {
    heliMini: 180,
    heliSmall: 200,
    heliStandard: 200,
    heliSuper: 200
  });
  assert.equal(DELUXE_HELICOPTER_POWER_UNITS, 200);
  assert.equal(DELUXE_HELICOPTER_RECHARGE_COST, 250);
  assert.deepEqual(DELUXE_HELICOPTER_ACCESSORY_KEYS, [
    "stowaway",
    "winch",
    "personalParachute",
    "vehicularParachute",
    "skidStretcher",
    "pontoons",
    "bombBay"
  ]);
  for (const key of [...DELUXE_HELICOPTER_ACCESSORY_KEYS, "skids", "hangGlider"]) {
    assert.equal(isDeluxeHelicopterAccessory(key), true);
    assert.ok(DELUXE_HELICOPTER_ALLOWED_ACCESSORIES.includes(key));
  }
  for (const excluded of [
    "cacr",
    "extraMainBlades",
    "extraTailBlades",
    "improvedTail",
    "maneuverFoils",
    "retractableLandingGear",
    "rotorArmor",
    "bombRack",
    "weaponWings",
    "rotorCamera"
  ]) {
    assert.equal(isDeluxeHelicopterAccessory(excluded), false);
    assert.ok(DELUXE_HELICOPTER_DISALLOWED_ACCESSORIES.includes(excluded));
  }

  for (const row of DELUXE_HELICOPTER_PLANT_CASES) {
    assert.equal(deluxeHelicopterTopSpeed(row.plant), row.topSpeed);
    assert.equal(deluxeHelicopterTopSpeed(row.plant, row.overWeight), 0);
    assert.deepEqual(deluxeHelicopterPerformance(row.plant, row.lightWeight), {
      acceleration: row.lightAccel,
      topSpeed: row.topSpeed
    });
    assert.deepEqual(deluxeHelicopterPerformance(row.plant, row.heavyWeight), {
      acceleration: row.heavyAccel,
      topSpeed: row.topSpeed
    });
    assert.deepEqual(deluxeHelicopterPerformance(row.plant, row.overWeight), {
      acceleration: 0,
      topSpeed: 0
    });
  }

  const goodHeli = deluxeHelicopterDesign({
    body: "heliOneMan",
    plant: "heliMini",
    stowaway: true,
    pontoons: true,
    armorType: "reflective",
    armor: { front: 1 },
    crew: 1,
    equipmentKinds: ["winch", "skidStretcher", "hangGlider"]
  });
  // Weight: 500 + 2500 + 8*1.1 (8.8) + 50 + 150 = 3208.8 -> Math.round = 3209
  // Cost: 10000 + 1000 + 10000 + 16*1.1 (17.6) + 500 = 21517.6 -> Math.round = 21518
  assert.equal(goodHeli.valid, true, goodHeli.errors.join("; "));
  assert.equal(goodHeli.weight, 3209);
  assert.equal(goodHeli.cost, 21518);
  assert.equal(goodHeli.topSpeed, 180);
  assert.equal(goodHeli.acceleration, 10);
  assert.equal(goodHeli.skidDP, 8);
  assert.equal(goodHeli.powerUnits, 200);
  assert.equal(goodHeli.rechargeCost, 250);

  const badHeli = deluxeHelicopterDesign({
    body: "heliSmall",
    plant: "heliSmall",
    cacr: true,
    extraMainBlades: 1,
    improvedTail: true,
    maneuverFoils: 1,
    retractableLandingGear: true,
    mainRotorArmor: 5,
    weaponWingSize: "light",
    equipmentKinds: ["bombRack", "rotorCamera"]
  });
  assert.equal(badHeli.valid, false);
  assert.equal(badHeli.errors.length, 9);

  const choices = deluxeHelicopterDesignerChoices({ body: "heliStandard" });
  assert.equal(choices.wheels, 0);
  assert.equal(choices.flag("pontoons"), true);
  assert.equal(choices.flag("stowaway"), false);
  assert.equal(choices.flag("cacr"), false);
  assert.equal(choices.flag("retractableLandingGear"), false);

  const oneManChoices = deluxeHelicopterDesignerChoices({ body: "heliOneMan" });
  assert.equal(oneManChoices.flag("stowaway"), true);

  const preservedStowaway = deluxeHelicopterDesignerChoices({ body: "heliStandard", stowaway: true });
  assert.equal(preservedStowaway.flag("stowaway"), true);

  const lonePilotTurret = deluxeHelicopterDesign({
    body: "heliOneMan",
    plant: "heliMini",
    crew: 1,
    turretGunner: true,
    used: 4
  });
  assert.equal(lonePilotTurret.valid, false);
  assert.equal(lonePilotTurret.usedSpaces, 14);
  assert.ok(lonePilotTurret.errors.some(err => err.includes("turret gunner")));

  const pilotPlusGunner = deluxeHelicopterDesign({
    body: "heliSmall",
    plant: "heliSmall",
    crew: 2,
    turretGunner: true
  });
  assert.equal(pilotPlusGunner.valid, true, pilotPlusGunner.errors.join("; "));
  assert.equal(pilotPlusGunner.usedSpaces, 12);

  const zeroCargoWeapon = deluxeHelicopterDesign({
    body: "heliSmall",
    plant: "heliSmall",
    crew: 1,
    sideBottomCargoSpaces: 1
  });
  assert.equal(zeroCargoWeapon.valid, false);
  assert.ok(zeroCargoWeapon.errors.some(err => err.includes("cargo space")));

  const stowawayViaEquipment = deluxeHelicopterDesign({
    body: "heliStandard",
    plant: "heliStandard",
    crew: 1,
    equipmentKinds: ["stowaway"]
  });
  assert.equal(stowawayViaEquipment.valid, false);
  assert.ok(stowawayViaEquipment.errors.some(err => err.includes("collapsible kit")));

  const pontoonsViaEquipment = deluxeHelicopterDesign({
    body: "heliOneMan",
    plant: "heliMini",
    crew: 1,
    equipmentKinds: ["pontoons"]
  });
  assert.equal(pontoonsViaEquipment.valid, true);
  assert.equal(pontoonsViaEquipment.pontoons, true);
  assert.equal(pontoonsViaEquipment.cost, 20500);
  assert.equal(pontoonsViaEquipment.weight, 3200);

  const nullArmorAndEquipment = deluxeHelicopterDesign({
    body: "heliOneMan",
    plant: "heliMini",
    armor: null,
    equipmentKinds: null,
    crew: 1
  });
  assert.equal(nullArmorAndEquipment.valid, true);
  assert.deepEqual(deluxeHelicopterDesignerChoices({ body: "heliOneMan", plant: null }).plant, [
    "heliMini",
    "heliSmall",
    "heliStandard",
    "heliSuper"
  ]);
});

test("Deluxe car-only convertible helicopter allows only midsize/luxury, no turrets, listed top speed, 5 mph ground accel", () => {
  assert.deepEqual(DELUXE_GRASSHOPPER_SPEC.allowedBodies, ["midsize", "luxury"]);
  assert.deepEqual(DELUXE_GRASSHOPPER_SPEC.allowedPlants, ["heliMini", "heliSmall"]);
  assert.equal(DELUXE_GRASSHOPPER_SPEC.allowTurrets, false);
  assert.equal(DELUXE_GRASSHOPPER_SPEC.groundAcceleration, 5);
  assert.equal(isDeluxeGrasshopperEligibleBody("midsize"), true);
  assert.equal(isDeluxeGrasshopperEligibleBody("luxury"), true);
  assert.equal(isDeluxeGrasshopperEligibleBody("sedan"), false);

  for (const row of DELUXE_GRASSHOPPER_CASES) {
    const spec = deluxeGrasshopperSpec(row);
    assert.equal(spec.valid, row.valid);
    if (row.valid) {
      assert.equal(spec.airAcceleration, row.airAcceleration);
      assert.equal(spec.airTopSpeed, row.airTopSpeed);
      assert.equal(spec.groundAcceleration, row.groundAcceleration);
      assert.equal(spec.groundTopSpeed, row.groundTopSpeed);
      assert.equal(spec.allowTurrets, false);
    }
  }

  const turreted = deluxeGrasshopperSpec({
    body: "midsize",
    plant: "heliMini",
    weight: 4200,
    turrets: 1
  });
  assert.equal(turreted.valid, false);
  assert.ok(turreted.errors.some(err => err.includes("turrets")));

  const overloaded = deluxeGrasshopperSpec({
    body: "luxury",
    plant: "heliMini",
    weight: 5200
  });
  assert.equal(overloaded.valid, false);
  assert.equal(overloaded.airAcceleration, 0);
  assert.equal(overloaded.airTopSpeed, 0);
  assert.equal(overloaded.groundAcceleration, 0);
  assert.equal(overloaded.groundTopSpeed, 0);

  const invalidPlantGrasshopper = deluxeGrasshopperSpec({
    body: "midsize",
    plant: "heliSuper",
    weight: 4200
  });
  assert.equal(invalidPlantGrasshopper.valid, false);
  assert.equal(invalidPlantGrasshopper.groundAcceleration, 0);
  assert.equal(invalidPlantGrasshopper.groundTopSpeed, 0);

  // Prohibited Compendium helicopter upgrades rejected on Grasshoppers.
  for (const [label, extra] of [
    ["improvedTail", { improvedTail: true }],
    ["maneuverFoils", { maneuverFoils: 1 }],
    ["mainRotorArmor", { mainRotorArmor: 5 }],
    ["tailRotorArmor", { tailRotorArmor: 3 }],
    ["weaponWingSize", { weaponWingSize: "light" }],
    ["wingArmor", { wingArmor: 4 }],
    ["bombRack", { equipmentKinds: ["bombRack"] }],
    ["rotorCamera", { equipmentKinds: ["rotorCamera"] }]
  ]) {
    const res = deluxeGrasshopperSpec({
      body: "midsize",
      plant: "heliMini",
      weight: 4200,
      ...extra
    });
    assert.equal(res.valid, false, `Helicopter conversion should reject ${label}`);
  }
});
