// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_CAR_BODIES,
  DELUXE_CYCLE_BODIES,
  DELUXE_TRIKE_BODIES,
  DELUXE_LIGHT_BODIES,
  DELUXE_SIX_WHEEL_BODIES,
  DELUXE_MAX_BUILT_HC,
  DELUXE_POWER_UNITS,
  DELUXE_CAR_PLANTS,
  DELUXE_CYCLE_PLANTS,
  DELUXE_RANGE_ANCHORS,
  DELUXE_RECHARGE_MINUTES,
  DELUXE_RECHARGE_COSTS,
  DELUXE_CAR_TIRE_KEYS,
  DELUXE_ARMOR_TYPES,
  DELUXE_ARMOR_REPAIR_MULTIPLIERS,
  DELUXE_SIDECAR_FACINGS,
  DELUXE_EXTRA_MAGAZINE,
  DELUXE_NEURAL_LINK_SHARES_VOLLEY,
  DELUXE_TURRET_CAPACITIES,
  DELUXE_CUPOLA_CAPACITIES,
  DELUXE_UNIVERSAL_SURCHARGE,
  DELUXE_ROCKET_PLATFORM,
  DELUXE_AP_FLECHETTE_GRENADE,
  DELUXE_RETRACTABLE_WHEELGUARD,
  DELUXE_WHEELGUARD_MAX_POINTS,
  DELUXE_WHEELGUARD_INDEPENDENT_ARMOR,
  DELUXE_AERO_BASE,
  DELUXE_STEALTH_KIT,
  DELUXE_REMOTE_SENDER,
  DELUXE_BRUSHCUTTER_WITH_RAMPLATE_ALLOWED,
  deluxeCarBodyAllowed,
  deluxeLightBodyAllowed,
  deluxeSixWheelsAllowed,
  deluxeSixWheelsRequired,
  deluxeWheelCountErrors,
  deluxeBaseHandlingClass,
  deluxeBuiltHandlingClass,
  deluxeLightPlantAllowed,
  deluxePlantTopSpeed,
  deluxePlantPowerUnits,
  deluxePowerRatePer10Miles,
  deluxeTripPower,
  deluxePowerRange,
  deluxeRechargeCost,
  deluxeCarTireKey,
  deluxeCarTireAllowed,
  deluxeCarTireProfile,
  deluxeAxleMismatch,
  deluxeTireMismatchPenalty,
  deluxeArmorTypeAllowed,
  deluxeArmorRepairMultiplier,
  deluxeArmorUnitRates,
  deluxeArmorTotals,
  deluxeSidecarArmorErrors,
  deluxeTrikeChassisAllowed,
  deluxeTrikeChassisRefusal,
  deluxeTrikeSideWeaponCategory,
  deluxeTrikeSideWeaponAllowed,
  deluxeTrikeSideWeaponRefusal,
  deluxeAccessoryAllowed,
  deluxeAccessoryRefusal,
  deluxeExtraMagazineDpBonus,
  deluxeWeaponMaxDp,
  deluxeNeuralAimSharesInLink,
  deluxeTurretAllowed,
  deluxeRocketPlatformAllowed,
  deluxeRetractableWheelguardSpec,
  deluxeWheelguardConstruction,
  deluxeAeroCostWeight,
  deluxeAeroDifficulty,
  deluxeAeroRefusal
} from "../module/rules/deluxe/construction-light.mjs";
import { PRESETS } from "../module/data/equipment.mjs";
import {
  CAR_BODY_ORACLE,
  LIGHT_PLANT_ORACLE,
  RANGE_TABLE_ORACLE,
  TIRE_ORACLE,
  ARMOR_ORACLE,
  ACCESSORY_ORACLE
} from "./fixtures/deluxe-1985-construction-light.mjs";

test("Deluxe car bodies allow exactly 7 bodies and enforce 6-wheel pickup/van rules", () => {
  assert.deepEqual(DELUXE_CAR_BODIES, CAR_BODY_ORACLE.allowed);
  assert.equal(DELUXE_CAR_BODIES.length, 7);
  assert.equal(DELUXE_LIGHT_BODIES.length, 7 + DELUXE_CYCLE_BODIES.length + DELUXE_TRIKE_BODIES.length);
  assert.deepEqual(DELUXE_SIX_WHEEL_BODIES, CAR_BODY_ORACLE.sixWheelAllowed);

  for (const body of CAR_BODY_ORACLE.allowed) {
    assert.equal(deluxeCarBodyAllowed(body), true, `${body} should be allowed`);
    assert.equal(deluxeLightBodyAllowed(body), true);
  }
  for (const body of CAR_BODY_ORACLE.disallowed) {
    assert.equal(deluxeCarBodyAllowed(body), false, `${body} should be disallowed`);
    assert.equal(deluxeLightBodyAllowed(body), false);
  }

  for (const body of CAR_BODY_ORACLE.sixWheelAllowed) {
    assert.equal(deluxeSixWheelsAllowed(body), true);
    assert.equal(deluxeSixWheelsRequired(body, "extraHeavy"), true);
    assert.equal(deluxeSixWheelsRequired(body, "heavy"), false);
    assert.deepEqual(deluxeWheelCountErrors({ body, chassis: "heavy", wheels: 6 }), []);
    assert.deepEqual(deluxeWheelCountErrors({ body, chassis: "extraHeavy", wheels: 6 }), []);
    assert.ok(deluxeWheelCountErrors({ body, chassis: "extraHeavy", wheels: 4 }).length > 0);
  }
  for (const body of CAR_BODY_ORACLE.sixWheelDisallowed) {
    assert.equal(deluxeSixWheelsAllowed(body), false);
    assert.equal(deluxeSixWheelsRequired(body, "extraHeavy"), false);
    assert.ok(deluxeWheelCountErrors({ body, chassis: "heavy", wheels: 6 }).length > 0);
    assert.deepEqual(deluxeWheelCountErrors({ body, chassis: "heavy", wheels: 4 }), []);
  }
});

test("Deluxe light power plants expose 200 PU, exact top speeds, and omit car5", () => {
  assert.equal(DELUXE_POWER_UNITS, LIGHT_PLANT_ORACLE.powerUnits);
  assert.deepEqual(DELUXE_CAR_PLANTS, LIGHT_PLANT_ORACLE.car);
  assert.deepEqual(DELUXE_CYCLE_PLANTS, LIGHT_PLANT_ORACLE.cycle);

  for (const [plant, speed] of Object.entries(LIGHT_PLANT_ORACLE.car)) {
    assert.equal(deluxeLightPlantAllowed(plant, "midsize"), true);
    assert.equal(deluxePlantTopSpeed(plant), speed);
    assert.equal(deluxePlantPowerUnits(plant), 200);
  }
  for (const [plant, speed] of Object.entries(LIGHT_PLANT_ORACLE.cycle)) {
    assert.equal(deluxeLightPlantAllowed(plant, "cycleMedium"), true);
    assert.equal(deluxeLightPlantAllowed(plant, "trikeHeavy"), true);
    assert.equal(deluxePlantTopSpeed(plant), speed);
    assert.equal(deluxePlantPowerUnits(plant), 200);
  }
  for (const bad of LIGHT_PLANT_ORACLE.disallowedCarPlants) {
    assert.equal(deluxeLightPlantAllowed(bad, "midsize"), false);
  }
  assert.equal(deluxeLightPlantAllowed("car5"), false);
  assert.equal(deluxePlantTopSpeed("car5"), null);
  assert.equal(deluxePlantPowerUnits("car5"), null);
});

test("Deluxe piecewise Range Table matches all 7 anchors, <40, intermediate, >100, helicopter shift, trips, range, and recharges", () => {
  assert.equal(DELUXE_RANGE_ANCHORS.length, 7);

  for (const { speed, rate } of RANGE_TABLE_ORACLE.anchors) {
    assert.equal(deluxePowerRatePer10Miles(speed), rate, `anchor ${speed} mph`);
  }
  for (const { speed, expected } of RANGE_TABLE_ORACLE.below40) {
    assert.ok(Math.abs(deluxePowerRatePer10Miles(speed) - expected) < 1e-9, `<40 at ${speed} mph`);
  }
  // Low-speed helicopter extrapolation below 40 mph (guarded by Math.max(1, ...)).
  assert.equal(deluxePowerRatePer10Miles(1, { helicopter: true }), Math.max(1, 9 - (40 - (1 - 45)) / 15));

  for (const { speed, expected } of RANGE_TABLE_ORACLE.intermediate) {
    assert.ok(Math.abs(deluxePowerRatePer10Miles(speed) - expected) < 1e-9, `intermediate at ${speed} mph`);
  }
  for (const { speed, expected } of RANGE_TABLE_ORACLE.above100) {
    assert.ok(Math.abs(deluxePowerRatePer10Miles(speed) - expected) < 1e-9, `>100 at ${speed} mph`);
  }
  for (const { speed, expected } of RANGE_TABLE_ORACLE.helicopter) {
    assert.ok(
      Math.abs(deluxePowerRatePer10Miles(speed, { helicopter: true }) - expected) < 1e-9,
      `helicopter at ${speed} mph`
    );
  }

  for (const { miles, speed, opts, expectedPower } of RANGE_TABLE_ORACLE.trips) {
    assert.equal(deluxeTripPower(miles, speed, opts), expectedPower);
  }
  for (const { powerUnits, speed, opts, expectedMiles } of RANGE_TABLE_ORACLE.ranges) {
    assert.equal(deluxePowerRange(powerUnits, speed, opts), expectedMiles);
  }

  assert.equal(DELUXE_RECHARGE_MINUTES, RANGE_TABLE_ORACLE.recharges.minutes);
  assert.deepEqual(DELUXE_RECHARGE_COSTS, RANGE_TABLE_ORACLE.recharges.costs);
  for (const [family, cost] of Object.entries(RANGE_TABLE_ORACLE.recharges.costs)) {
    assert.equal(deluxeRechargeCost(family), cost);
  }
  assert.throws(() => deluxeRechargeCost("boat"), RangeError);
  assert.throws(() => deluxePowerRatePer10Miles(0), RangeError);
  assert.throws(() => deluxeTripPower(0, 60), RangeError);
  assert.throws(() => deluxePowerRange(-1, 60), RangeError);
  assert.throws(() => deluxePowerRange(1.8, 40), RangeError);
  // Round-trip consistency: any positive integer range returned by deluxePowerRange fits within the PU budget.
  for (const [pu, speed, opts] of [[200, 55, {}], [200, 60, {}], [200, 100, { helicopter: true }], [15, 40, {}], [1, 40, {}]]) {
    const miles = deluxePowerRange(pu, speed, opts);
    if (miles > 0) {
      assert.ok(deluxeTripPower(miles, speed, opts) <= pu, `round-trip ${pu} PU at ${speed} mph`);
    }
  }
});

test("Deluxe discrete car tires enforce 6 valid types and -1 HC axle mismatch penalty", () => {
  assert.equal(DELUXE_CAR_TIRE_KEYS.length, 6);

  for (const row of TIRE_ORACLE.valid) {
    assert.equal(deluxeCarTireKey(row.spec), row.key);
    assert.equal(deluxeCarTireAllowed(row.spec), true);
    const profile = deluxeCarTireProfile(row.spec);
    assert.equal(profile.cost, row.cost);
    assert.equal(profile.weight, row.weight);
    assert.equal(profile.dp, row.dp);
    assert.equal(deluxeCarTireProfile(row.spec, { small: true }).weight, row.weight / 2);
  }

  for (const bad of TIRE_ORACLE.invalid) {
    assert.equal(deluxeCarTireKey(bad), null, `should reject ${JSON.stringify(bad)}`);
    assert.equal(deluxeCarTireAllowed(bad), false);
    assert.throws(() => deluxeCarTireProfile(bad), RangeError);
  }

  // Matched front/rear axles -> 0 HC penalty; mismatched -> -1 HC penalty.
  assert.equal(deluxeAxleMismatch({ tire: "resistant", radial: true }, { tire: "resistant", radial: true }), false);
  assert.equal(deluxeTireMismatchPenalty({ tire: "resistant", radial: true }, { tire: "resistant", radial: true }), 0);

  assert.equal(deluxeAxleMismatch({ tire: "resistant", radial: true }, { tire: "solid" }), true);
  assert.equal(deluxeTireMismatchPenalty({ tire: "resistant", radial: true }, { tire: "solid" }), -1);

  // Array form covering 4-wheel and 6-wheel layouts.
  const matchedFour = Array(4).fill({ tire: "solid", offroad: true });
  assert.equal(deluxeTireMismatchPenalty(matchedFour), 0);
  const splitFour = [{ tire: "resistant" }, { tire: "resistant" }, { tire: "solid" }, { tire: "solid" }];
  assert.equal(deluxeTireMismatchPenalty(splitFour), -1);
  const unevenFront = [{ tire: "resistant" }, { tire: "solid" }, { tire: "solid" }, { tire: "solid" }];
  assert.equal(deluxeTireMismatchPenalty(unevenFront), -1);
  const matchedSix = Array(6).fill({ tire: "solid", offroad: true });
  assert.equal(deluxeTireMismatchPenalty(matchedSix), 0);
  const sixthTireDiffers = [
    { tire: "solid", offroad: true },
    { tire: "solid", offroad: true },
    { tire: "solid", offroad: true },
    { tire: "solid", offroad: true },
    { tire: "solid", offroad: true },
    { tire: "solid" }
  ];
  assert.equal(deluxeTireMismatchPenalty(sixthTireDiffers), -1);
});

test("Deluxe armor allows 4 plastic types only, 3x fireproof repair, Math.round totals, and stated-formula rates", () => {
  assert.deepEqual(DELUXE_ARMOR_TYPES, ARMOR_ORACLE.allowed);
  assert.deepEqual(DELUXE_ARMOR_REPAIR_MULTIPLIERS, ARMOR_ORACLE.repairMultipliers);

  for (const type of ARMOR_ORACLE.allowed) {
    assert.equal(deluxeArmorTypeAllowed(type), true);
    assert.equal(deluxeArmorRepairMultiplier(type), ARMOR_ORACLE.repairMultipliers[type]);
  }
  for (const bad of ARMOR_ORACLE.disallowed) {
    assert.equal(deluxeArmorTypeAllowed(bad), false);
    assert.throws(() => deluxeArmorRepairMultiplier(bad), RangeError);
  }

  for (const row of ARMOR_ORACLE.statedFormulas) {
    const unit = deluxeArmorUnitRates(row.baseCost, row.baseWeight, row.armorType);
    assert.equal(unit.costPerPoint, row.costPerPoint, `${row.label} costPerPoint`);
    assert.equal(unit.weightPerPoint, row.weightPerPoint, `${row.label} weightPerPoint`);
    const totals = deluxeArmorTotals(row.points, row.baseCost, row.baseWeight, row.armorType);
    assert.equal(totals.cost, row.expectedCost, `${row.label} rounded cost`);
    assert.equal(totals.weight, row.expectedWeight, `${row.label} rounded weight`);
  }
});

test("Deluxe cycles, sidecars, trikes, and built HC cap enforce exact restrictions", () => {
  // Sidecar: 5 armor faces only (no top).
  assert.deepEqual(DELUXE_SIDECAR_FACINGS, ["front", "rear", "left", "right", "underbody"]);
  assert.equal(DELUXE_SIDECAR_FACINGS.includes("top"), false);
  assert.deepEqual(deluxeSidecarArmorErrors({ front: 5, rear: 5, left: 5, right: 5, underbody: 2 }), []);
  assert.ok(deluxeSidecarArmorErrors({ front: 5, top: 1 }).length > 0);

  // Trike: standard chassis only.
  assert.equal(deluxeTrikeChassisAllowed("standard"), true);
  for (const badChassis of ["light", "heavy", "extraHeavy"]) {
    assert.equal(deluxeTrikeChassisAllowed(badChassis), false);
    assert.ok(deluxeTrikeChassisRefusal("trikeHeavy", badChassis).length > 0);
  }
  assert.equal(deluxeTrikeChassisRefusal("trikeHeavy", "standard"), "");
  assert.equal(deluxeTrikeChassisRefusal("midsize", "heavy"), "");

  // Trike side weapons: MGs, flamethrowers, lasers, RR, rockets/launchers only.
  const allowedSidePresets = [
    ["gun", "mg"],
    ["rotary", "mg"],
    ["flame", "flamethrower"],
    ["laser", "laser"],
    ["lightLaser", "laser"],
    ["recoilless", "recoilless"],
    ["rocket", "rocket"],
    ["launcher", "rocket"],
    ["microLauncher", "rocket"]
  ];
  for (const [key, expectedCategory] of allowedSidePresets) {
    const item = { ...structuredClone(PRESETS[key]), system: { ...structuredClone(PRESETS[key].system), mount: "left" } };
    assert.equal(deluxeTrikeSideWeaponCategory(item), expectedCategory, `PRESETS.${key} category`);
    assert.equal(deluxeTrikeSideWeaponAllowed(item), true, `PRESETS.${key} allowed on trike side`);
    assert.equal(deluxeTrikeSideWeaponRefusal("trikeHeavy", item), "");
  }

  const disallowedSidePresets = ["cannon", "antiArmor", "grenadeLauncher", "spikeProjector", "mine", "oil"];
  for (const key of disallowedSidePresets) {
    const item = { ...structuredClone(PRESETS[key]), system: { ...structuredClone(PRESETS[key].system), mount: "right" } };
    assert.equal(deluxeTrikeSideWeaponAllowed(item), false, `PRESETS.${key} disallowed on trike side`);
    assert.ok(deluxeTrikeSideWeaponRefusal("trikeHeavy", item).length > 0);
    // Front mount is not subject to the side-weapon restriction.
    const frontItem = { ...item, system: { ...item.system, mount: "front" } };
    assert.equal(deluxeTrikeSideWeaponRefusal("trikeHeavy", frontItem), "");
  }
  // An explicit unsupported weaponCategory must be authoritative over heuristic fallback.
  const explicitDisallowed = {
    system: {
      weaponCategory: "cannon",
      kind: "projectile",
      burst: true,
      explosive: false,
      damage: "2d6",
      spaces: 2,
      mount: "left"
    }
  };
  assert.equal(deluxeTrikeSideWeaponCategory(explicitDisallowed), null);
  assert.equal(deluxeTrikeSideWeaponAllowed(explicitDisallowed), false);
  assert.ok(deluxeTrikeSideWeaponRefusal("trikeHeavy", explicitDisallowed).length > 0);

  // Built HC cap = 3, no subcompact +1 bonus.
  assert.equal(DELUXE_MAX_BUILT_HC, 3);
  assert.equal(deluxeBaseHandlingClass({ body: "subcompact", suspension: "heavy" }), 3);
  assert.equal(deluxeBaseHandlingClass({ body: "subcompact", suspension: "light" }), 1);
  assert.equal(deluxeBuiltHandlingClass(4), 3);
  assert.equal(deluxeBuiltHandlingClass(3), 3);
  assert.equal(deluxeBuiltHandlingClass(2), 2);
});

test("Deluxe p. 31-33 & p. 58 accessories enforce allow/deny gates and exact numeric profiles", () => {
  // Disallowed accessories (string keys and real PRESETS items).
  for (const key of ACCESSORY_ORACLE.disallowedKeys) {
    assert.equal(deluxeAccessoryAllowed(key), false, `${key} should be disallowed`);
    assert.ok(deluxeAccessoryRefusal(key).length > 0);
  }
  for (const presetKey of [
    "smartLink",
    "singleComputer",
    "precisionSingleComputer",
    "vehicleComputer",
    "rollCage",
    "safetySeat",
    "brakeControl",
    "activeSuspension",
    "decoyRamplate",
    "bumperSpikesFront",
    "bumperSpikesRear",
    "armoredSearchlight"
  ]) {
    assert.equal(deluxeAccessoryAllowed(PRESETS[presetKey]), false, `PRESETS.${presetKey} should be disallowed`);
    assert.ok(deluxeAccessoryRefusal(PRESETS[presetKey]).length > 0);
  }
  for (const key of ACCESSORY_ORACLE.allowedKeys) {
    assert.equal(deluxeAccessoryAllowed(key), true, `${key} should be allowed`);
    assert.equal(deluxeAccessoryRefusal(key), "");
  }
  assert.equal(deluxeAccessoryAllowed(PRESETS.searchlight), true);

  // Extra magazine: +1 DP, stays below turret space.
  assert.equal(DELUXE_EXTRA_MAGAZINE.bonusDp, 1);
  assert.equal(DELUXE_EXTRA_MAGAZINE.countsAgainstTurretSpace, false);
  assert.equal(deluxeExtraMagazineDpBonus(0), 0);
  assert.equal(deluxeExtraMagazineDpBonus(2), 2);
  assert.equal(deluxeExtraMagazineDpBonus([{ id: "m1" }, { id: "m2" }, { id: "m3" }]), 3);
  assert.equal(deluxeWeaponMaxDp(3, 2), 5);

  // Neural link shares across linked set.
  assert.equal(DELUXE_NEURAL_LINK_SHARES_VOLLEY, true);
  assert.equal(deluxeNeuralAimSharesInLink("neuralAim"), true);
  assert.equal(deluxeNeuralAimSharesInLink("aimingComputer"), false);

  // Turrets (1-4 sp + pop-up) & Cupolas (3-4 sp + pop-up) & Universal Cupolas (+$1,000).
  assert.deepEqual(DELUXE_TURRET_CAPACITIES, [1, 2, 3, 4]);
  assert.deepEqual(DELUXE_CUPOLA_CAPACITIES, [3, 4]);
  assert.equal(DELUXE_UNIVERSAL_SURCHARGE, 1000);
  for (const cap of [1, 2, 3, 4]) {
    assert.equal(deluxeTurretAllowed({ capacity: cap, popUp: true }).allowed, true);
  }
  assert.equal(deluxeTurretAllowed({ capacity: 5 }).allowed, false);
  assert.equal(deluxeTurretAllowed({ capacity: 2, manned: true }).allowed, false);
  const uniCupola = deluxeTurretAllowed({ capacity: 4, manned: true, popUp: true, universal: true });
  assert.equal(uniCupola.allowed, true);
  assert.equal(uniCupola.universalCost, 1000);

  // Rocket platform: 1 size (3-sp), vans/oversized only, 2 DP.
  assert.equal(DELUXE_ROCKET_PLATFORM.capacity, 3);
  assert.equal(DELUXE_ROCKET_PLATFORM.dp, 2);
  assert.equal(deluxeRocketPlatformAllowed("van").allowed, true);
  assert.equal(deluxeRocketPlatformAllowed("van").dp, 2);
  assert.equal(deluxeRocketPlatformAllowed("bus30", { oversized: true }).allowed, true);
  assert.equal(deluxeRocketPlatformAllowed("midsize").allowed, false);
  assert.equal(deluxeRocketPlatformAllowed("van", { capacity: 2 }).allowed, false);

  // AP flechette grenade: 0 lb, $50, $25 reload.
  assert.deepEqual(DELUXE_AP_FLECHETTE_GRENADE, { weight: 0, cost: 50, reloadCost: 25 });

  // Retractable wheelguards: per-guard $250 / 50 lb / 1 sp, 10 ph deploy, no cycles/trikes.
  assert.deepEqual(DELUXE_RETRACTABLE_WHEELGUARD, {
    perGuard: true,
    cost: 250,
    weight: 50,
    spaces: 1,
    deployPhases: 10
  });
  const fourGuards = deluxeRetractableWheelguardSpec("midsize", 4);
  assert.equal(fourGuards.allowed, true);
  assert.equal(fourGuards.cost, 1000);
  assert.equal(fourGuards.weight, 200);
  assert.equal(fourGuards.spaces, 4);
  assert.equal(fourGuards.deployPhases, 10);
  assert.equal(deluxeRetractableWheelguardSpec("cycleHeavy", 2).allowed, false);
  assert.equal(deluxeRetractableWheelguardSpec("trikeHeavy", 2).allowed, false);

  // Wheelguards: max 10 pts, independent plastic armor type.
  assert.equal(DELUXE_WHEELGUARD_MAX_POINTS, 10);
  assert.equal(DELUXE_WHEELGUARD_INDEPENDENT_ARMOR, true);
  const wg = deluxeWheelguardConstruction({ body: "midsize", corner: "front-left", points: 10, armorType: "fireproof" });
  assert.equal(wg.cost, 200);
  assert.equal(wg.weight, 40);
  assert.throws(() => deluxeWheelguardConstruction({ body: "midsize", corner: "front-left", points: 11 }), RangeError);
  assert.throws(() => deluxeWheelguardConstruction({ body: "midsize", corner: "front-left", points: 5, armorType: "metal" }), RangeError);

  // Spoiler / airdam: flat $500 / 100 lb (x armor mult), 0 HC, -D1 each at >= 60 mph.
  assert.equal(DELUXE_AERO_BASE.handlingClassBonus, 0);
  for (const row of ACCESSORY_ORACLE.aeroCostsByArmor) {
    assert.deepEqual(deluxeAeroCostWeight(row.armorType), { cost: row.cost, weight: row.weight });
  }
  assert.equal(deluxeAeroDifficulty({ spoiler: true, airdam: true, speed: 55 }), 0);
  assert.equal(deluxeAeroDifficulty({ spoiler: true, airdam: false, speed: 60 }), -1);
  assert.equal(deluxeAeroDifficulty({ spoiler: false, airdam: true, speed: 60 }), -1);
  assert.equal(deluxeAeroDifficulty({ spoiler: true, airdam: true, speed: 60 }), -2);
  // No airdam on cycles, any trike, oversized, or off-road suspension.
  assert.ok(deluxeAeroRefusal({ kind: "spoiler", body: "cycleMedium" }).length > 0);
  assert.ok(deluxeAeroRefusal({ kind: "airdam", body: "cycleMedium" }).length > 0);
  assert.ok(deluxeAeroRefusal({ kind: "airdam", body: "trikeHeavy" }).length > 0);
  assert.ok(deluxeAeroRefusal({ kind: "airdam", body: "trikeXL" }).length > 0);
  assert.ok(deluxeAeroRefusal({ kind: "airdam", body: "bus30", oversized: true }).length > 0);
  assert.ok(deluxeAeroRefusal({ kind: "airdam", body: "pickup", suspension: "offroad" }).length > 0);
  assert.equal(deluxeAeroRefusal({ kind: "airdam", body: "midsize", suspension: "heavy" }), "");
  assert.equal(deluxeAeroRefusal({ kind: "spoiler", body: "trikeHeavy", suspension: "heavy" }), "");

  // Stealth kit, remote sender, and brushcutter + ramplate legality.
  assert.deepEqual(DELUXE_STEALTH_KIT, { cost: 16000, weight: 200, spaces: 2, dp: 2 });
  assert.deepEqual(DELUXE_REMOTE_SENDER, { spaces: 0, weight: 0, cost: 2000, powerDrain: 0 });
  assert.equal(DELUXE_BRUSHCUTTER_WITH_RAMPLATE_ALLOWED, true);
});
