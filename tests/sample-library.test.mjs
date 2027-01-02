// SPDX-License-Identifier: GPL-3.0-only
import {construction} from "../module/rules/construction.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_LIGHT_VEHICLE_BY_KEY} from "../module/data/samples/classic/vehicles-light.mjs";
import {DELUXE_LIGHT_VEHICLE_BY_KEY} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {
  DELUXE_DRIVER_KEYS,
  DELUXE_DRIVER_ROSTER,
  DELUXE_MANUFACTURERS,
  DELUXE_MAP_KEYS,
  DELUXE_MAP_ROSTER,
  MAP_SIZE_ORDER,
  MAP_SIZE_TIERS,
  DELUXE_VEHICLE_KEYS,
  DELUXE_VEHICLE_ROSTER,
  DIVISIONS,
  SKILL_TIERS,
  divisionForCost
} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {
  buildBrochureJournalData,
  buildDriverActorData,
  buildScenarioJournalData,
  buildSceneData,
  buildVehicleActorData,
  filterSampleDrivers,
  filterSampleMaps,
  filterSampleVehicles,
  importSampleDriver,
  importSampleMap,
  importSampleVehicle
} from "../module/services/sample-library.mjs";
import {
  deluxeConstruction,
  verifyDeluxeDriver,
  verifyDeluxeMap
} from "./support/deluxe-1985-verifier.mjs";

test("canonical Round 1 Deluxe roster covers 25 drivers, 49 vehicles (10 distinct family keys & 11 divisions), and 54 maps across 8 size tiers", () => {
  assert.equal(DELUXE_DRIVER_ROSTER.length, 25);
  assert.equal(new Set(DELUXE_DRIVER_KEYS).size, 25);
  for (const tier of Object.keys(SKILL_TIERS)) {
    assert.equal(DELUXE_DRIVER_ROSTER.filter(d => d.tier === tier).length, 5, `5 drivers in ${tier}`);
  }
  assert.equal(DELUXE_VEHICLE_ROSTER.length, 49);
  assert.equal(new Set(DELUXE_VEHICLE_KEYS).size, 49);
  const families = new Set(DELUXE_VEHICLE_ROSTER.map(v => v.family));
  for (const expected of ["car", "cycle", "trike", "truck", "bus", "carTrailer", "tractor", "semiTrailer", "helicopter", "grasshopper"]) {
    assert(families.has(expected), `missing family ${expected}`);
  }
  for (const div of Object.keys(DIVISIONS)) {
    assert(DELUXE_VEHICLE_ROSTER.some(v => v.division === div), `missing division ${div}`);
  }
  for (const v of DELUXE_VEHICLE_ROSTER) {
    assert(Object.hasOwn(DELUXE_MANUFACTURERS, v.manufacturer), `unknown manufacturer ${v.manufacturer}`);
    assert.equal(v.ruleset, "deluxe-1985");
  }
  assert.equal(Object.hasOwn(DELUXE_MANUFACTURERS, "cairn"), true);
  assert.equal(Object.hasOwn(DELUXE_MANUFACTURERS, "granite"), false);
  assert.equal(DELUXE_VEHICLE_ROSTER.some(v => /ironhorse|granite|harrier|osprey|aegis/i.test(v.name)), false);

  assert.deepEqual(MAP_SIZE_ORDER, ["standard", "large", "panoramic", "grandSquare", "colossal", "mega", "grandCorridor", "titan"]);
  for (const tier of MAP_SIZE_ORDER) {
    assert.ok(MAP_SIZE_TIERS[tier]?.label, `missing MAP_SIZE_TIERS.${tier}`);
  }
  assert.equal(DELUXE_MAP_ROSTER.length, 54);
  assert.equal(new Set(DELUXE_MAP_KEYS).size, 54);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "city").length, 7);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "arena").length, 11);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "road").length, 8);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "truckStop").length, 9);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "military").length, 8);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "offroad").length, 11);
  assert.equal(DELUXE_MAP_ROSTER.some(m => m.key === "m-arena-split-oval"), true);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.sizeTier === "standard").length, 16);
  for (const tier of ["large", "panoramic", "grandSquare", "colossal"]) {
    assert.equal(DELUXE_MAP_ROSTER.filter(m => m.sizeTier === tier).length, 5, `5 maps in ${tier}`);
  }
  for (const tier of ["mega", "grandCorridor", "titan"]) {
    assert.equal(DELUXE_MAP_ROSTER.filter(m => m.sizeTier === tier).length, 6, `6 maps in ${tier}`);
  }

  assert.equal(filterSampleDrivers(DELUXE_DRIVER_ROSTER, { ruleset: "deluxe-1985" }).length, 25);
  assert.equal(filterSampleVehicles(DELUXE_VEHICLE_ROSTER, { ruleset: "deluxe-1985", query: "subcompact" }).length, 2);
  assert.equal(filterSampleMaps(DELUXE_MAP_ROSTER, { ruleset: "deluxe-1985" }).length, 54);

  assert.equal(divisionForCost(5000), "div5");
  assert.equal(divisionForCost(5001), "div10");
  assert.equal(divisionForCost(100000), "div100");
  assert.equal(divisionForCost(100001), "unlimited");
  assert.throws(() => divisionForCost(-1), RangeError);
  assert.throws(() => divisionForCost(Number.NaN), RangeError);
});

test("deluxe-1985-verifier enforces Deluxe construction math, rules parity, and hard rejections", () => {
  // Legal subcompact Div 5
  const good = deluxeConstruction({
    division: "div5",
    design: { body: "subcompact", chassis: "standard", suspension: "heavy", plant: "car1", tire: "reinforced", wheels: 4, armorType: "plastic" },
    crew: 1,
    armor: { front: 12, rear: 8, left: 7, right: 7, top: 3, underbody: 3 },
    items: [{ preset: "gun", mount: "front" }]
  });
  assert.equal(good.valid, true, good.errors.join("; "));
  assert.equal(good.cost, 3590);
  assert.equal(good.weight, 2210);
  assert.equal(good.acceleration, 5);
  assert.equal(good.topSpeed, 80);
  assert.equal(good.handlingClass, 3);

  // Exact 1/3 facing cap allows 3 + 1/3 spaces on a 10-space compact
  const fractional = deluxeConstruction({
    design: { body: "compact", chassis: "standard", suspension: "light", plant: "car2", tire: "standard", wheels: 4, armorType: "plastic" },
    crew: 1,
    items: [{ preset: "cannon", mount: "front" }, { preset: "miniRocket", mount: "front" }]
  });
  assert.equal(fractional.valid, true, fractional.errors.join("; "));

  // Front/rear tire mismatch does NOT subtract -1 HC
  const mixedTires = deluxeConstruction({
    design: { body: "compact", suspension: "improved", plant: "car2", tire: "radial", rearTires: { tire: "reinforced" } },
    crew: 1
  });
  assert.equal(mixedTires.valid, true, mixedTires.errors.join("; "));
  assert.equal(mixedTires.handlingClass, 2);

  // Pickup > 5500 lb receives -1 HC penalty
  const heavyPickup = deluxeConstruction({
    design: { body: "pickup", chassis: "extraHeavy", wheels: 6, suspension: "heavy", plant: "car4", tire: "solid" },
    crew: 1,
    armor: { front: 40, rear: 30, left: 30, right: 30, top: 20, underbody: 20 }
  });
  assert.equal(heavyPickup.valid, true, heavyPickup.errors.join("; "));
  assert(heavyPickup.weight > 5500);
  assert.equal(heavyPickup.handlingClass, 2);

  // Light tire chains, hitch pricing, and cycle light hitch
  const towingCar = deluxeConstruction({
    design: { body: "midsize", suspension: "improved", plant: "car2", tire: "reinforced", hitch: "standard", hitchRelease: "quickRelease" },
    crew: 1,
    items: [{ preset: "lightTireChains" }]
  });
  assert.equal(towingCar.valid, true, towingCar.errors.join("; "));
  assert.equal(towingCar.cost, 3930);

  const cycleHitch = deluxeConstruction({
    design: { body: "cycleMedium", suspension: "light", plant: "cycle2", tire: "reinforced", hitch: "light" },
    crew: 1
  });
  assert.equal(cycleHitch.valid, true, cycleHitch.errors.join("; "));

  // Cycle OR suspension + offroadSolid + sidecar PRR +1 HC
  const offroadCycle = deluxeConstruction({
    design: { body: "cycleMedium", suspension: "offroad", plant: "cycle2", tire: "offroadSolid" },
    crew: 1,
    armor: { front: 4, rear: 4 }
  });
  assert.equal(offroadCycle.valid, true, offroadCycle.errors.join("; "));
  assert.equal(offroadCycle.handlingClass, 2);
  assert.equal(offroadCycle.cost, 3488);
  assert.equal(offroadCycle.weight, 720);

  const sidecarPrr = deluxeConstruction({
    design: { body: "cycleMedium", suspension: "improved", plant: "cycle2", tire: "radial", sidecar: "heavySidecar", sidecarSuspension: "improved" },
    crew: 1,
    sidecarPassenger: true,
    sidecarArmor: { front: 1, rear: 1, right: 1 },
    items: [{ preset: "gun", mount: "front", onSidecar: true }]
  });
  assert.equal(sidecarPrr.valid, true, sidecarPrr.errors.join("; "));
  assert.equal(sidecarPrr.handlingClass, 3);

  // Reversed trike wheelguard: rear is cycle (2 lb/pt), front is car (4 lb/pt)
  const revTrike = deluxeConstruction({
    design: { body: "trikeMedium", reversed: true, suspension: "improved", plant: "cycle2", tire: "reinforced" },
    crew: 1,
    items: [
      { preset: "wheelguard", guardCorner: "rear", guardArmor: { max: 5 } },
      { preset: "wheelguard", guardCorner: "frontLeft", guardArmor: { max: 5 } }
    ]
  });
  assert.equal(revTrike.valid, true, revTrike.errors.join("; "));
  assert.equal(revTrike.weight, 890);

  // Ten-wheel carrier 1/3 cap (tankGun 10 sp <= 30/3), carrier turretBack & extraMag routed to cargoUsed
  const boxTruck = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "extraHeavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [
      { preset: "tankGun", mount: "rear" },
      { preset: "turret3", mount: "turretBack" },
      { preset: "gun", mount: "leftBack", extraMag: true }
    ]
  });
  assert.equal(boxTruck.valid, true, boxTruck.errors.join("; "));
  assert.equal(boxTruck.usedSpaces, 12, "cab holds plant(10) + crew(2) only");
  assert.equal(boxTruck.cargoUsed, 14, "carrier holds tankGun(10) + turretBack(2) + gun(1) + extraMag(1)");

  // Ten-wheel tipper extraMag charges cargoUsed & carrierWeaponSpaces
  const tipperTruck = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "tipper", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [{ preset: "gun", mount: "rear", extraMag: true }]
  });
  assert.equal(tipperTruck.valid, true, tipperTruck.errors.join("; "));
  assert.equal(tipperTruck.cargoUsed, 2);

  // semiDumper extraMag charges usedSpaces & carrierWeaponSpaces
  const dumperSemi = deluxeConstruction({
    design: { body: "semiDumper", tire: "reinforced" },
    items: [{ preset: "gun", mount: "rear", extraMag: true }]
  });
  assert.equal(dumperSemi.valid, true, dumperSemi.errors.join("; "));
  assert.equal(dumperSemi.usedSpaces, 2);

  // Ten-wheel longnose tanker + cab turret on open-bed truck + bare cab turret
  const tanker = deluxeConstruction({
    design: { body: "cabLongHood", bed: "tank", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    armor: { front: 10, left: 10, right: 10, top: 5, underbody: 5, cabBack: 5, bedFront: 20, leftBack: 20, rightBack: 20, topBack: 20, underbodyBack: 20, rear: 20 }
  });
  assert.equal(tanker.valid, true, tanker.errors.join("; "));
  assert.equal(tanker.acceleration, 2.5);
  assert.equal(tanker.cost, 12500 + 6250 + 6150 + 15000 + 3000 + 45 * 32 + 120 * 30);

  const openBedCabTurret = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "open", bedBox: true, chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    bedBoxArmor: { front: 10, rear: 10, left: 5, right: 5, top: 5, underbody: 5 },
    items: [
      { preset: "turret2", mount: "turret" },
      { preset: "rotary", mount: "turret" },
      { preset: "gun", mount: "rear", location: "bedBox" }
    ]
  });
  assert.equal(openBedCabTurret.valid, true, openBedCabTurret.errors.join("; "));

  const bareCabTurret = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "", chassis: "standard", plant: "truckRegular", tire: "standard" },
    crew: 1,
    items: [{ preset: "turret3", mount: "turret" }]
  });
  assert.equal(bareCabTurret.valid, true, bareCabTurret.errors.join("; "));

  // Legal 40' semi-trailer (oversized = true, unpowered = accel 0, cargoDoorLeft & side antiArmor allowed)
  const semi = deluxeConstruction({
    division: "div60",
    design: { body: "semiVan", chassis: "standard", kingpin: "standard", tire: "reinforced", trailerFrontWheels: 0 },
    armor: { front: 20, rear: 20, left: 15, leftBack: 15, right: 15, rightBack: 15, top: 5, topBack: 5, underbody: 5, underbodyBack: 5 },
    items: [
      { preset: "cargoDoorLeft" },
      { preset: "antiArmor", mount: "left" },
      { preset: "turret1", mount: "turret" },
      { preset: "gun", mount: "turret" },
      { preset: "turret1", mount: "turretBack" },
      { preset: "gun", mount: "turretBack" }
    ]
  });
  assert.equal(semi.valid, true, semi.errors.join("; "));
  assert.equal(semi.acceleration, 0);
  assert.equal(semi.topSpeed, 0);

  // Legal rescue helicopter with skidStretcher & free right cargo door
  const rescueHeli = deluxeConstruction({
    design: { body: "heliSmall", plant: "heliSmall" },
    crew: 1,
    passengers: 1,
    items: [{ preset: "skidStretcher" }]
  });
  assert.equal(rescueHeli.valid, true, rescueHeli.errors.join("; "));
  assert.equal(rescueHeli.usedSpaces, 12);

  const stdHeli = deluxeConstruction({
    design: { body: "heliStandard", plant: "heliStandard" },
    crew: 1,
    items: [{ preset: "cargoDoorRight" }, { preset: "gun", mount: "rear", extraMag: true }]
  });
  assert.equal(stdHeli.valid, true, stdHeli.errors.join("; "));
  assert.equal(stdHeli.cargoUsed, 2, "rear weapon and its extraMag charge helicopter cargoUsed");
  assert.equal(stdHeli.cost, 40000 + 20000 + 1500 + 550);

  // Legal helicopter conversion (heliMini ONLY, ground accel 5, air accel 5)
  const grasshopper = deluxeConstruction({
    design: { body: "luxury", grasshopper: true, grasshopperPlant: "heliMini", suspension: "light", tire: "reinforced" },
    crew: 1,
    armor: { front: 5, rear: 5, left: 5, right: 5, top: 5, underbody: 5 }
  });
  assert.equal(grasshopper.valid, true, grasshopper.errors.join("; "));
  assert.equal(grasshopper.acceleration, 5);
  assert.equal(grasshopper.airAcceleration, 5);
  assert.equal(grasshopper.topSpeed, 180);
  assert.equal(grasshopper.cost, 26800);

  // Legal Deluxe reefer trailer math
  const reefer = deluxeConstruction({
    design: { body: "trailer25Van", chassis: "standard", tire: "resistant", trailerConversion: "reefer" },
    armor: { front: 10, rear: 10, left: 5, leftBack: 5, right: 5, rightBack: 5, top: 2, topBack: 2, underbody: 2, underbodyBack: 2 }
  });
  assert.equal(reefer.valid, true, reefer.errors.join("; "));
  assert.equal(reefer.spaces, 42);
  assert.equal(reefer.maxLoad, 10710);

  // Grenade launcher unloaded + explicit rounds + extraMag with explicit rounds
  const gl = deluxeConstruction({
    design: { body: "compact", suspension: "light", plant: "car1", tire: "standard" },
    crew: 1,
    items: [{ preset: "grenadeLauncher", mount: "front", grenadeRounds: ["smokeGrenade", "blastGrenade"], extraMag: true, extraMagGrenadeRounds: ["concussionGrenade"] }]
  });
  assert.equal(gl.valid, true, gl.errors.join("; "));
  assert.equal(gl.cost, 400 + 500 + 200 + 1000 + 20 + 25 + 50 + 40);
  assert.equal(gl.weight, 1300 + 500 + 120 + 150 + 200 + 8 + 15 + 4);

  // --- Hard Rejections (Seat 2, Seat 4, and Codex regression suite) ---
  // cargoPlant bypass on wagon
  const badCargoPlant = deluxeConstruction({
    design: { body: "wagon", plant: "car2" },
    items: [{ preset: "gun", mount: "rear", location: "cargoPlant" }]
  });
  assert.equal(badCargoPlant.valid, false);
  assert(badCargoPlant.errors.some(e => e.includes('cannot use location "cargoPlant"')));

  // Open-bed truck location: "cargo" without bedBox
  const badOpenCargo = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "open", plant: "truckRegular", tire: "standard" },
    crew: 1,
    items: [{ preset: "gun", mount: "rear", location: "cargo" }]
  });
  assert.equal(badOpenCargo.valid, false);
  assert(badOpenCargo.errors.some(e => e.includes('location: "bedBox"')));

  // Bogus/unsupported mounts on compact car
  const badMounts = deluxeConstruction({
    design: { body: "compact", plant: "car1" },
    items: [
      { preset: "gun", mount: "bogusFront" },
      { preset: "gun", mount: "leftBack" }
    ]
  });
  assert.equal(badMounts.valid, false);
  assert(badMounts.errors.some(e => e.includes("bogusFront")));
  assert(badMounts.errors.some(e => e.includes("leftBack")));

  // Fixed wheel mismatches & non-car rearTires
  assert(deluxeConstruction({ design: { body: "cycleMedium", plant: "cycle2", wheels: 4, rearTires: { tire: "offroadSolid" } } }).errors.some(e => e.includes("2 wheels")));
  assert(deluxeConstruction({ design: { body: "cycleMedium", plant: "cycle2", rearTires: { tire: "offroadSolid" } } }).errors.some(e => e.includes("Rear tire overrides")));
  assert(deluxeConstruction({ design: { body: "cabOverEngine", plant: "truckRegular", wheels: 0 } }).errors.some(e => e.includes("10 wheels")));
  assert(deluxeConstruction({ design: { body: "semiVan", wheels: 6 } }).errors.some(e => e.includes("8 wheels")));

  // Helicopter 1/3 cap, cargo non-weapon ban, chassis/suspension/tire/wheels bans
  const badHeli = deluxeConstruction({
    design: { body: "heliSmall", plant: "heliSmall", chassis: "heavy", suspension: "offroad", tire: "solid", wheels: 3 },
    items: [
      { preset: "cannon", mount: "front" },
      { preset: "cannon", mount: "front" },
      { preset: "gun", mount: "front" },
      { preset: "extinguisher", location: "cargo" }
    ]
  });
  assert.equal(badHeli.valid, false);
  for (const needle of ["chassis", "suspension", "road tires", "0 wheels", "1/3 limit", "non-weapon"]) {
    assert(badHeli.errors.some(e => e.toLowerCase().includes(needle)), `expected "${needle}" in ${badHeli.errors.join("; ")}`);
  }

  // Car trailer fixed front gun & front-half dropped mine
  const badCarTrailer = deluxeConstruction({
    design: { body: "trailer20Van", tire: "standard" },
    items: [{ preset: "gun", mount: "front" }, { preset: "mine", mount: "left" }]
  });
  assert.equal(badCarTrailer.valid, false);
  assert(badCarTrailer.errors.some(e => e.includes("fixed front-firing")));
  assert(badCarTrailer.errors.some(e => e.includes("ahead of the rear section")));

  // sidecarSide enum & bodyBlades qty/onSidecar
  const badSidecar = deluxeConstruction({
    design: { body: "cycleMedium", plant: "cycle2", sidecar: "heavySidecar", sidecarSide: "top" },
    items: [{ preset: "bodyBlades", quantity: 2, onSidecar: true }]
  });
  assert.equal(badSidecar.valid, false);
  assert(badSidecar.errors.some(e => e.includes("sidecarSide")));
  assert(badSidecar.errors.some(e => e.includes("main vehicle only")));
  assert(badSidecar.errors.some(e => e.includes("At most one set")));

  // bedBox bypass on compact, pooled turret bypass, overrides, grasshopper, rocketPlatform3, jettisonJoining
  assert(deluxeConstruction({ design: { body: "compact", plant: "car1" }, items: [{ preset: "gun", mount: "front", location: "bedBox" }] }).errors.some(e => e.includes("armored box")));
  assert(deluxeConstruction({
    design: { body: "semiVan", tire: "reinforced" },
    items: [{ preset: "turret1", mount: "turret" }, { preset: "turret1", mount: "turretBack" }, { preset: "gun", mount: "turret" }, { preset: "gun", mount: "turret" }]
  }).errors.some(e => e.includes("Front turret weapons/gunners")));
  assert(deluxeConstruction({ design: { body: "trailerMini", wheels: 0, tire: "standard" }, crew: 1 }).errors.some(e => e.includes("requires 2 wheels")));
  assert(deluxeConstruction({ design: { body: "compact", plant: "car1" }, items: [{ preset: "extinguisher", overrides: { cost: -5000 } }] }).errors.some(e => e.includes("cannot override")));
  assert(deluxeConstruction({ design: { body: "cycleLight", grasshopper: true, plant: "cycle5" } }).errors.some(e => e.includes("midsize or luxury")));
  assert(deluxeConstruction({ design: { body: "luxury", grasshopper: true, plant: "car5", grasshopperPlant: "heliMini" } }).errors.some(e => e.includes("Conflicting")));
  assert(deluxeConstruction({ design: { body: "trailer6Van", tire: "standard" }, items: [{ preset: "rocketPlatform3" }, { preset: "launcher", mount: "rocketPlatform" }] }).errors.some(e => e.includes("single rockets only")));
  assert(deluxeConstruction({ design: { body: "semiVan", tire: "reinforced" }, items: [{ preset: "spoiler" }, { preset: "airdam" }] }).errors.some(e => e.includes("Spoilers")));
  assert(deluxeConstruction({ design: { body: "cycleMedium", plant: "cycle2", sidecar: "lightSidecar", sidecarSide: "right" }, items: [{ preset: "jettisonJoining" }, { preset: "guardActuator" }, { preset: "wheelguard", guardCorner: "front", armorType: "carbon" }] }).errors.some(e => e.includes("jettisonJoining")));
  assert(deluxeConstruction({ design: { body: "wagon", plant: "car2" }, items: [{ preset: "gun", mount: "rear", location: "cargo" }, { preset: "secondPlantCar1", location: "cargo" }] }).errors.some(e => e.includes("Car cargo space cannot house")));
  assert(deluxeConstruction({ design: { body: "heliSmall", plant: "heliSmall" }, items: [{ preset: "brushcutter" }] }).errors.some(e => e.includes("Brushcutters")));

  // Cargo weapons still count toward 1/3 facing cap; ten-wheel cab weapons cannot use location "cargo"
  assert(deluxeConstruction({
    design: { body: "heliTransport", plant: "heliSuper" },
    items: [{ preset: "cannon", mount: "left", location: "cargo", quantity: 5 }]
  }).errors.some(e => e.includes("1/3 limit")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "extraHeavy", plant: "truckRegular" },
    items: [{ preset: "cannon", mount: "rear", location: "cargo", quantity: 4 }]
  }).errors.some(e => e.includes("1/3 limit")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "extraHeavy", plant: "truckRegular" },
    items: [{ preset: "cannon", mount: "front", location: "cargo" }]
  }).errors.some(e => e.includes('cab weapon "cannon" cannot use location "cargo"')));

  // Flatbed goesInBedBox checked before mount allowlist; semiFlatbed rejects underbodyBack; open-bed box rejects front
  const flatBox = deluxeConstruction({
    design: { body: "trailer10Flatbed", bedBox: true, tire: "standard" },
    items: [{ preset: "gun", mount: "rear" }]
  });
  assert.equal(flatBox.valid, true, flatBox.errors.join("; "));
  assert(deluxeConstruction({
    design: { body: "semiFlatbed", bedBox: true, tire: "standard" },
    items: [{ preset: "gun", mount: "underbodyBack" }]
  }).errors.some(e => e.includes("invalid mount")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "open", bedBox: true, plant: "truckRegular" },
    items: [{ preset: "gun", mount: "front", location: "bedBox" }]
  }).errors.some(e => e.includes("forward-firing")));

  // Ten-wheel carrier turretBack extraMag charges cargoUsed, not cab usedSpaces
  const rearTurretMag = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [
      { preset: "turret2", mount: "turretBack" },
      { preset: "gun", mount: "turretBack", extraMag: true }
    ]
  });
  assert.equal(rearTurretMag.valid, true, rearTurretMag.errors.join("; "));
  assert.equal(rearTurretMag.usedSpaces, 12);
  assert.equal(rearTurretMag.cargoUsed, 3);

  // rocketPlatform3 rejects turretBack when maxTurrets < 2; oversized rejects suspension "offroad"
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "open", plant: "truckRegular" },
    items: [{ preset: "rocketPlatform3", mount: "turretBack" }]
  }).errors.some(e => e.includes("rear rocket platform")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "tipper", plant: "truckRegular" },
    items: [{ preset: "rocketPlatform3", mount: "turretBack" }]
  }).errors.some(e => e.includes("rear rocket platform")));
  assert(deluxeConstruction({
    design: { body: "van", plant: "car3" },
    items: [{ preset: "rocketPlatform3", mount: "turretBack" }]
  }).errors.some(e => e.includes("rear rocket platform")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", suspension: "offroad", plant: "truckRegular" }
  }).errors.some(e => e.includes("does not accept suspension")));

  // Unattached sidecar armor/riders rejected; prototype & array-coerced keys rejected cleanly
  const badUnattachedSc = deluxeConstruction({
    design: { body: "compact", plant: "car1", chassis: ["heavy"], armorType: "constructor" },
    sidecarArmor: { front: 10 },
    sidecarPassenger: true
  });
  assert.equal(badUnattachedSc.valid, false);
  assert(badUnattachedSc.errors.some(e => e.includes("Invalid chassis")));
  assert(badUnattachedSc.errors.some(e => e.includes("sidecarArmor requires")));
  assert(badUnattachedSc.errors.some(e => e.includes("sidecarPassenger/sidecarGunner requires")));
  assert(badUnattachedSc.errors.some(e => e.includes("constructor")));

  // rocketPlatform3 occupies its front/back turret slot (no same-section stacking with turrets or duplicate platforms)
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", plant: "truckRegular" },
    items: [{ preset: "turret2", mount: "turretBack" }, { preset: "rocketPlatform3", mount: "turretBack" }]
  }).errors.some(e => e.includes("rear turret(s) or rocket platform")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", plant: "truckRegular" },
    items: [{ preset: "turret2", mount: "turret" }, { preset: "rocketPlatform3", mount: "turret" }]
  }).errors.some(e => e.includes("front turret or rocket platform")));
  assert(deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", plant: "truckRegular" },
    items: [{ preset: "rocketPlatform3", mount: "turret", quantity: 2 }]
  }).errors.some(e => e.includes("front turret or rocket platform")));
  assert(deluxeConstruction({
    design: { body: "bus40", plant: "truckRegular" },
    items: [{ preset: "turret2", mount: "turretBack" }, { preset: "rocketPlatform3", mount: "turretBack" }]
  }).errors.some(e => e.includes("rear turret(s) or rocket platform")));
  const splitPlatformAndTurret = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [{ preset: "rocketPlatform3", mount: "turret" }, { preset: "turret2" }]
  });
  assert.equal(splitPlatformAndTurret.valid, true, splitPlatformAndTurret.errors.join("; "));
  assert.equal(splitPlatformAndTurret.cargoUsed, 2);

  // Long flatbed trailers admit side defensive smoke/dropped weapons in rear armored box (while blocking fixed front)
  const semiFlatSmoke = deluxeConstruction({
    design: { body: "semiFlatbed", bedBox: true, tire: "reinforced" },
    items: [{ preset: "smoke", mount: "left" }]
  });
  assert.equal(semiFlatSmoke.valid, true, semiFlatSmoke.errors.join("; "));
  assert(deluxeConstruction({
    design: { body: "semiFlatbed", bedBox: true, tire: "reinforced" },
    items: [{ preset: "smoke", mount: "front" }]
  }).errors.some(e => e.includes("fixed front-firing")));
  assert(deluxeConstruction({
    design: { body: "semiFlatbed", bedBox: true, tire: "reinforced" },
    items: [{ preset: "smoke", mount: "leftBack" }]
  }).errors.some(e => e.includes("invalid mount")));

  // Cross-body design.* applicability guards reject ineligible body options
  assert(deluxeConstruction({ design: { body: "trikeMedium", plant: "cycle2", sidecar: "lightSidecar" } }).errors.some(e => e.includes("Sidecars")));
  const badCrossBody = deluxeConstruction({
    design: {
      body: "compact", plant: "car1",
      sidecar: "lightSidecar", sidecarSide: "right", bedBox: true, bed: "box", cabDoors: true,
      assaultRamp: true, sleeperAreas: 1, luxuryPassengers: 1, pontoons: true, stowaway: true,
      reversed: true, wheelRamps: true, kingpin: "heavy", trailerFrontWheels: 2,
      trailerConversion: "reefer", grasshopperPlant: "heliMini"
    }
  });
  assert.equal(badCrossBody.valid, false);
  for (const needle of [
    "Sidecars", "sidecarSide", "Truck beds", "Cab doors", "Armored weapon box",
    "Assault ramp", "Sleeper areas", "Luxury passenger", "Pontoons", "Collapsible",
    "Reversed trike", "Wheel ramps", "Kingpin", "trailerFrontWheels",
    "Trailer conversions", "grasshopperPlant"
  ]) {
    assert(badCrossBody.errors.some(e => e.includes(needle)), `expected "${needle}" in ${badCrossBody.errors.join("; ")}`);
  }
  assert(deluxeConstruction({ design: { body: "cabOverEngine", cabDoors: true, plant: "truckRegular" } }).errors.some(e => e.includes("Cab doors")));

  // Codex P2: turret/rocketPlatform placement is order-independent when mixing explicit & auto mounts
  const splitPlatformAndTurretReversed = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [{ preset: "turret2" }, { preset: "rocketPlatform3", mount: "turret" }]
  });
  assert.equal(splitPlatformAndTurretReversed.valid, true, splitPlatformAndTurretReversed.errors.join("; "));
  assert.equal(splitPlatformAndTurretReversed.usedSpaces, splitPlatformAndTurret.usedSpaces);
  assert.equal(splitPlatformAndTurretReversed.cargoUsed, 2);

  // Codex P3: automatic two-platform split (rocketPlatform3 is 0 interior/cargo spaces, $150/200 lb each)
  const bareBoxTruck = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1
  });
  const splitTwoPlatforms = deluxeConstruction({
    design: { body: "cabOverEngine", bed: "box", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    items: [{ preset: "rocketPlatform3", quantity: 2 }]
  });
  assert.equal(splitTwoPlatforms.valid, true, splitTwoPlatforms.errors.join("; "));
  assert.equal(splitTwoPlatforms.usedSpaces, 12);
  assert.equal(splitTwoPlatforms.cargoUsed, 0);
  assert.equal(splitTwoPlatforms.cost, bareBoxTruck.cost + 300);
  assert.equal(splitTwoPlatforms.weight, bareBoxTruck.weight + 400);

  // Seat 2 P2-1: array-coerced & non-coercible design.body rejected cleanly without throwing RangeError/TypeError
  for (const coerced of [["bus40"], ["semiTanker"], ["cycleLight"], ["heliOneMan"], ["trailer10Van"], { toString: null }, [{ toString: "compact" }]]) {
    const res = deluxeConstruction({ design: { body: coerced } });
    assert.equal(res.valid, false);
    assert(res.errors.some(e => e.includes("Unsupported Deluxe 1985 body")), `expected body guard for ${JSON.stringify(coerced)}: ${res.errors.join("; ")}`);
  }

  // Seat 2 P2-2: unpowered trailers reject design.plant
  for (const [tBody, tPlant] of [["trailer10Van", "car1"], ["trailerMini", "cycle1"], ["semiVan", "truckRegular"], ["semiFlatbed", "truckRegular"]]) {
    assert(deluxeConstruction({ design: { body: tBody, plant: tPlant } }).errors.some(e => e.includes("Trailers cannot mount a power plant.")), `expected plant ban for ${tBody}`);
  }

  // Seat 2 P3-1: rearTires disallowed flags rejected even when rearTires.tire is omitted
  assert(deluxeConstruction({ design: { body: "compact", plant: "car1", rearTires: { slick: true } } }).errors.some(e => e.includes('Rear tire option "slick"')));
  assert(deluxeConstruction({ design: { body: "cycleMedium", plant: "cycle2", rearTires: { slick: true } } }).errors.some(e => e.includes("Rear tire overrides are only allowed on cars.")));
});

test("deluxe-1985-verifier enforces 10 core skills, canonical skills, bodyArmorType, GE limits, malformed input safety, and BaseWall defaults", () => {
  const known = new Set(["v-sub-commuter-d5", "v-cyc-courier-d5"]);
  const ok = verifyDeluxeDriver({
    key: "d-test",
    name: "Test Driver",
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "handgunner", level: 0 }] },
    bodyArmorType: "standard",
    personalGear: [{ preset: "heavyPistol" }, { preset: "smokeGrenade" }],
    backstory: "Raised near the western freight yards, she saved every paycheck from night-shift dispatch runs to buy a beat-up subcompact and enter her first sanctioned weekend heat.",
    carInventory: [{ vehicleKey: "v-sub-commuter-d5", nickname: "Daily" }]
  }, { knownVehicleKeys: known });
  assert.equal(ok.valid, true, ok.errors.join("; "));
  assert.equal(ok.totalPoints, 30);

  // Reject storedIn, grouped grenades/armor, and invalid vehicleGear; accept valid vehicleGear
  const okWithVehicleGear = verifyDeluxeDriver({
    key: "d-vg",
    name: "Tool Runner",
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: 0,
    campaign: { prestige: 0, skills: [{ key: "handgunner", level: 0 }] },
    bodyArmorType: "standard",
    personalGear: [{ preset: "bodyArmor" }, { preset: "heavyPistol" }, { preset: "smokeGrenade" }, { preset: "smokeGrenade" }],
    vehicleGear: [{ preset: "tools", quantity: 1, notes: "Stowed in trunk" }],
    backstory: "She keeps a full tool roll bolted inside her compact trunk rather than strapped to her belt during long pit-lane turnaround runs.",
    carInventory: [{ vehicleKey: "v-sub-commuter-d5", nickname: "Wrench" }]
  }, { knownVehicleKeys: known });
  assert.equal(okWithVehicleGear.valid, true, okWithVehicleGear.errors.join("; "));

  const badGearRules = verifyDeluxeDriver({
    key: "d-bad-gear",
    name: "Bad Gear",
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    bodyArmorType: "standard",
    personalGear: [
      { preset: "tools", storedIn: "vehicle" },
      { preset: "smokeGrenade", quantity: 2 },
      { preset: "bodyArmor", quantity: 2 }
    ],
    vehicleGear: [{ preset: "laserRifle" }, { preset: "tools", quantity: 0 }],
    backstory: "Tests verifier rejections for invalid personal storage, grouped grenades, grouped armor, and invalid vehicleGear rows.",
    carInventory: [{ vehicleKey: "v-sub-commuter-d5" }]
  }, { knownVehicleKeys: known });
  assert.equal(badGearRules.valid, false);
  assert(badGearRules.errors.some(e => e.includes("storedIn")));
  assert(badGearRules.errors.some(e => e.includes("individual entries (quantity 1)")));
  assert(badGearRules.errors.some(e => e.includes("Personal armor")));
  assert(badGearRules.errors.some(e => e.includes("Vehicle-stowed gear \"laserRifle\"")));
  assert(badGearRules.errors.some(e => e.includes("vehicleGear(\"tools\").quantity must be >= 1")));

  // Conflicting top-level skill in campaign.skills rejected in BOTH verifier and builder
  const conflictDriver = {
    key: "d-conflict",
    name: "Conflict Driver",
    tier: "rookie",
    primarySkill: "driving",
    driving: -1,
    gunnery: 0,
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "driving", level: 0 }] },
    bodyArmorType: "legacy",
    backstory: "A former dispatch runner whose record accidentally duplicated a top-level skill key inside the campaign skill array.",
    carInventory: [{ vehicleKey: "v-sub-commuter-d5" }]
  };
  assert.equal(verifyDeluxeDriver(conflictDriver, { knownVehicleKeys: known }).valid, false);
  assert.throws(() => buildDriverActorData(conflictDriver), RangeError);

  // Malformed rows return diagnostics rather than throwing TypeError
  const malformedDriver = verifyDeluxeDriver({
    tier: "rookie",
    primarySkill: "driving",
    campaign: { skills: [null], skillPoints: [null] },
    personalGear: [null],
    carInventory: [null]
  }, { knownVehicleKeys: known });
  assert.equal(malformedDriver.valid, false);
  assert(malformedDriver.errors.length >= 4);

  // carInventory malformed rows caught even when knownVehicleKeys is omitted; missing key/name caught
  const badInvDefault = verifyDeluxeDriver({
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    backstory: "A dispatch driver with a long enough backstory to satisfy the narrative floor while having a null vehicle inventory row.",
    carInventory: [null]
  });
  assert.equal(badInvDefault.valid, false);
  assert(badInvDefault.errors.some(e => e.includes("non-empty string key")));
  assert(badInvDefault.errors.some(e => e.includes("non-empty string name")));
  assert(badInvDefault.errors.some(e => e.includes("non-empty string vehicleKey")));

  const malformedMap = verifyDeluxeMap(null);
  assert.equal(malformedMap.valid, false);

  // Positive valid map with collapsible building & explicit 0 edge-wall restrictions
  const okMap = verifyDeluxeMap({
    key: "m-ok",
    name: "Valid Bowl",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      { _id: "r1", name: "Block", shapes: [{ type: "rectangle", x: 100, y: 100, width: 200, height: 100 }], flags: { "ballistic-asphalt": { terrain: { kind: "fixedObstacle", dp: 15, wall: "heavy", collapseAt: 2, heightFeet: 15 } } } }
    ],
    walls: [
      { c: [0, 600, 1600, 600], dir: 1, move: 0, sight: 0, light: 0, sound: 0, flags: { "ballistic-asphalt": { edge: 1 } } },
      { c: [200, 200, 400, 200] }
    ],
    spawns: [{ id: "a", x: 400, y: 600 }, { id: "b", x: 1200, y: 600 }]
  });
  assert.equal(okMap.valid, true, okMap.errors.join("; "));
  assert.equal(okMap.regionCount, 4);
  assert.equal(okMap.wallCount, 2);

  // Edge walls must declare explicit 0 restrictions (BaseWall defaults omitted to 20); ALL walls need integer c coords
  const badEdgeMap = verifyDeluxeMap({
    key: "m-edge",
    name: "Bad Edge Map",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      { _id: "r1", name: "Bank", shapes: [{ type: "rectangle", x: 0, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "banked" } } } },
      { _id: "r2", name: "WallClimb", shapes: [{ type: "rectangle", x: 200, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "fixedObstacle", dp: 10, wall: "heavy", climb: 2, climbFeet: 15 } } } }
    ],
    walls: [
      { c: [100.5, 100, 200, 100], dir: 1, flags: { "ballistic-asphalt": { edge: 1 } } },
      { c: [10, 20.5, 30, 40] }
    ],
    spawns: [{ id: "a", x: 100, y: 100 }, { id: "b", x: 200, y: 200 }]
  });
  assert.equal(badEdgeMap.valid, false);
  assert(badEdgeMap.errors.filter(e => e.includes("integer coordinates")).length === 2);
  assert(badEdgeMap.errors.some(e => e.includes("must not block")));
  assert(badEdgeMap.errors.some(e => e.includes("banked")));
  assert(badEdgeMap.errors.some(e => e.includes("climb")));
});

test("Deluxe and Classic brochure journals preserve the two catalog paragraphs", () => {
  for (const vehicle of [DELUXE_LIGHT_VEHICLE_BY_KEY["v-trk-xl-d25"], CLASSIC_LIGHT_VEHICLE_BY_KEY["cv-spool"]]) {
    const parts = vehicle.marketing.brochureCopy.split("\n\n");
    assert.equal(parts.length, 2, vehicle.key);
    const expected = parts.map(brochureCopy => buildBrochureJournalData({
      key: vehicle.key, name: vehicle.name, marketing: { brochureCopy }
    }).pages[0].text.content);
    const html = buildBrochureJournalData(vehicle).pages[0].text.content;
    assert.deepEqual(html.match(/<p>[^<]*<\/p>/g), expected, vehicle.key);
  }
});

test("brochure journals escape each paragraph and ignore empty blocks while preserving single newlines", () => {
  const render = brochureCopy => buildBrochureJournalData({
    key: "test", name: "Test", marketing: { brochureCopy }
  }).pages[0].text.content;
  assert.equal(render("  \n\n <b>First</b> \r\n \t\r\n\r\n Second & last \n\n "),
    "<p>&lt;b&gt;First&lt;/b&gt;</p>\n<p>Second &amp; last</p>");
  assert.equal(render("One\nline break"), "<p>One\nline break</p>");
  assert.equal(render(" \r\n\r\n "), "");
});

test("sample-library payload builders normalize Foundry v14 schemas, restore artwork, preserve journal-before-activate ordering, and roll back incomplete/failed imports", async () => {
  const drivers = [
    { key: "d1", name: "Nadia Okafor", tier: "rookie", ruleset: "deluxe-1985", primarySkill: "driving", driving: 0, gunnery: 0, mechanic: -1, portrait: "systems/ballistic-asphalt/assets/samples/deluxe/drivers/nadia.jpg", backstory: "Rookie.", campaign: { fundsBase: 1200 }, personalGear: [{ preset: "heavyPistol" }], carInventory: [{ vehicleKey: "v1", role: "gunner" }, { vehicleKey: "t1" }] }
  ];

  // Omitted suspension/tire defaults match Deluxe verifier (light/standard on cars/cycles/trikes, heavy/standard on oversized/trailers)
  const vCarDefault = buildVehicleActorData({ key: "c0", name: "Default Car", design: { body: "compact", plant: "car1" } });
  assert.equal(vCarDefault.system.design.suspension, "light");
  assert.equal(vCarDefault.system.design.tire, "standard");
  assert.equal(vCarDefault.system.design.wheels, 4);

  const vSemiDefault = buildVehicleActorData({ key: "s0", name: "Default Semi", design: { body: "semiVan" } });
  assert.equal(vSemiDefault.system.design.suspension, "heavy");
  assert.equal(vSemiDefault.system.design.tire, "standard");
  assert.equal(vSemiDefault.system.design.wheels, 8);

  const vRadial = buildVehicleActorData({
    key: "v-rad", name: "Radial Car",
    design: { body: "compact", tire: "radial", rearTires: { tire: "offroadSolid" } }
  });
  assert.equal(vRadial.system.design.tire, "resistant");
  assert.equal(vRadial.system.design.radial, true);
  assert.equal(vRadial.system.design.rearTires.tire, "solid");
  assert.equal(vRadial.system.design.rearTires.offroad, true);

  const vGhp = buildVehicleActorData({ key: "v-ghp", name: "Nomad Air", design: { body: "luxury", grasshopper: true, grasshopperPlant: "heliMini" } });
  assert.equal(vGhp.system.design.plant, "heliMini");
  assert.equal(vGhp.system.design.grasshopperPlant, undefined);

  assert.equal(buildVehicleActorData({ key: "b", name: "Boat", design: { body: "dinghy" } }).system.design.wheels, 0);
  assert.equal(buildVehicleActorData({ key: "hv", name: "Hover", design: { body: "hoverSmall" } }).system.design.wheels, 0);
  assert.equal(buildVehicleActorData({ key: "hl", name: "Heli Gear", design: { body: "heliSmall", retractableLandingGear: true } }).system.design.wheels, 3);
  assert.equal(buildVehicleActorData({ key: "f1", name: "Formula", design: { body: "formulaOne" } }).system.design.suspension, "heavy");

  // Zero-wheel craft retain initialized state without tires; wheeled vehicles still require non-empty tires
  const heliInitEmpty = buildVehicleActorData({ key: "h-init", name: "Heli Init", initialized: true, tires: [], design: { body: "heliSmall" } });
  assert.equal(heliInitEmpty.system.initialized, true);
  assert.deepEqual(heliInitEmpty.system.tires, []);

  const heliInitOmitted = buildVehicleActorData({ key: "h-init2", name: "Heli Init 2", initialized: true, design: { body: "heliSmall" } });
  assert.equal(heliInitOmitted.system.initialized, true);
  assert.deepEqual(heliInitOmitted.system.tires, []);

  const boatInitEmpty = buildVehicleActorData({ key: "b-init", name: "Boat Init", initialized: true, tires: [], design: { body: "dinghy" } });
  assert.equal(boatInitEmpty.system.initialized, true);
  assert.deepEqual(boatInitEmpty.system.tires, []);

  const heliGearNoTires = buildVehicleActorData({ key: "hg-0", name: "Heli Gear 0", initialized: true, tires: [], design: { body: "heliSmall", retractableLandingGear: true } });
  assert.equal(heliGearNoTires.system.initialized, false);
  const heliGearTires = [{ value: 4, max: 4 }];
  const heliGearWithTires = buildVehicleActorData({ key: "hg-1", name: "Heli Gear 1", initialized: true, tires: heliGearTires, design: { body: "heliSmall", retractableLandingGear: true } });
  assert.equal(heliGearWithTires.system.initialized, true);
  assert.deepEqual(heliGearWithTires.system.tires, heliGearTires);

  const carNoTires = buildVehicleActorData({ key: "c-0", name: "Car 0", initialized: true, tires: [], design: { body: "compact" } });
  assert.equal(carNoTires.system.initialized, false);
  const carTires = [{ value: 6, max: 6 }];
  const carWithTires = buildVehicleActorData({ key: "c-1", name: "Car 1", initialized: true, tires: carTires, design: { body: "compact" } });
  assert.equal(carWithTires.system.initialized, true);
  assert.deepEqual(carWithTires.system.tires, carTires);

  // buildDriverActorData exposes wornArmor default, vehicleGear flag, and Vehicle-Stowed Equipment notes
  const driverPayload = buildDriverActorData({
    key: "d-vg-build",
    name: "Trunk Mechanic",
    bodyArmorType: "standard",
    vehicleGear: [{ preset: "tools", quantity: 1, notes: "Stowed in primary vehicle" }]
  });
  assert.equal(driverPayload.system.wornArmor, "");
  assert.deepEqual(driverPayload.flags["ballistic-asphalt"].vehicleGear, [{ preset: "tools", quantity: 1, notes: "Stowed in primary vehicle" }]);
  assert.match(driverPayload.system.notes, /Vehicle-Stowed Equipment:/);
  assert.match(driverPayload.system.notes, /- tools: Stowed in primary vehicle/);

  // formatStat never coerces "" or false into "0"
  const brochure = buildBrochureJournalData({
    key: "v1", name: "Mesa <Pocket>",
    marketing: { tagline: "Small & <tough>", highlights: ["<b>Easy</b> parking"] }
  }, {
    manufacturerName: "Mesa & Co",
    stats: { cost: Number.NaN, weight: 2210, maxLoad: 2300, topSpeed: "", acceleration: false, handlingClass: 3 }
  });
  assert.match(brochure.pages[0].text.content, /— mph \/ — mph per turn/);
  assert.doesNotMatch(brochure.pages[0].text.content, /NaN/);

  // buildSceneData fills omitted edge-wall restriction fields with 0 (matching preCreateWall)
  const scene = buildSceneData({
    key: "m1", name: "Edge Arena", unmarkedGround: "road",
    background: "systems/ballistic-asphalt/assets/samples/deluxe/maps/edge.jpg",
    regions: [{ _id: "short", name: "R1" }, { _id: "AbCdEfGh12345678", name: "R2" }],
    walls: [{ _id: "bad-id", c: [0, 0, 100, 0], dir: 1, flags: { "ballistic-asphalt": { edge: 1 } } }]
  });
  assert.equal(scene.background, undefined);
  assert.equal(scene.initialLevel, "defaultLevel0000");
  assert.equal(scene.walls[0]._id, undefined);
  assert.equal(scene.walls[0].move, 0);
  assert.equal(scene.walls[0].sight, 0);
  assert.equal(scene.walls[0].light, 0);
  assert.equal(scene.walls[0].sound, 0);

  const prevActor = globalThis.Actor;
  const prevScene = globalThis.Scene;
  const prevJournal = globalThis.JournalEntry;
  const prevGame = globalThis.game;
  const events = [];
  const created = { actors: [], scenes: [], journals: [], updates: [], deleted: [], activated: false };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.Actor = {
      async create(data) {
        if (data.name === "CANCEL") return null;
        const alreadyCustom = data.name === "KEEP_ART";
        const doc = {
          id: `actor-${created.actors.length + 1}`,
          img: alreadyCustom ? data.img : "systems/ballistic-asphalt/assets/pedestrian.svg",
          prototypeToken: { texture: { src: alreadyCustom ? data.prototypeToken.texture.src : "systems/ballistic-asphalt/assets/vehicle.svg" } },
          async update(patch) { created.updates.push({ id: this.id, patch }); },
          async createEmbeddedDocuments(type, docs) {
            if (data.name === "FAIL_EMBED") throw new Error("embed boom");
            if (data.name === "PARTIAL_EMBED") return docs.slice(0, Math.max(0, docs.length - 1));
            return docs.map((d, i) => ({ ...d, id: `${type}-${i}` }));
          },
          async delete() { created.deleted.push(this.id); }
        };
        created.actors.push({ data, doc });
        return doc;
      }
    };
    globalThis.Scene = {
      async create(data) {
        if (data.name === "CANCEL") return null;
        const doc = {
          id: `scene-${created.scenes.length + 1}`,
          async createEmbeddedDocuments(type, docs) {
            if (data.name === "PARTIAL_WALL" && type === "Wall") return [];
            return docs.map((d, i) => ({ ...d, id: `${type}-${i}` }));
          },
          async activate() { events.push("activate"); created.activated = true; },
          async delete() { created.deleted.push(this.id); }
        };
        created.scenes.push({ data, doc });
        return doc;
      }
    };
    globalThis.JournalEntry = {
      async create(data) {
        if (data.name.startsWith("CANCEL_J")) return null;
        if (data.name.startsWith("FAIL_J")) throw new Error("journal boom");
        events.push("journal");
        const doc = { id: `journal-${created.journals.length + 1}`, data, async delete() { created.deleted.push(this.id); } };
        created.journals.push(doc);
        return doc;
      }
    };

    const gm = { isGM: true };

    // 1. importSampleVehicle happy path + restoreActorArtwork patch assertion + no-op when art already matches
    const vRes = await importSampleVehicle({
      key: "v1", name: "Pocket 4", design: { body: "subcompact" },
      image: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket.jpg",
      tokenImage: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket-tok.jpg"
    }, { user: gm, items: [{ name: "MG" }], createBrochure: true, manufacturerName: "Mesa" });
    assert.ok(vRes.actor && vRes.journal);
    assert.equal(created.updates.length, 1);
    assert.equal(created.updates[0].patch.img, "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket.jpg");
    assert.equal(created.updates[0].patch["prototypeToken.texture.src"], "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket-tok.jpg");

    await importSampleVehicle({
      key: "v2", name: "KEEP_ART", design: { body: "subcompact" },
      image: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/keep.jpg",
      tokenImage: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/keep-tok.jpg"
    }, { user: gm });
    assert.equal(created.updates.length, 1, "no update emitted when artwork already matches");

    // 2. importSampleDriver happy path with resolvePersonalItem, resolveVehicle, role override & trailer crew skip
    const dRes = await importSampleDriver(drivers[0], {
      user: gm,
      includeVehicles: true,
      resolvePersonalItem: gear => ({ name: gear.preset, type: "weapon" }),
      resolveVehicle: key => key === "v1"
        ? { sample: { key: "v1", name: "Gunner Car", design: { body: "subcompact" } }, items: [] }
        : key === "t1"
          ? { sample: { key: "t1", name: "Pod-3", design: { body: "trailerMini" } }, items: [] }
          : null
    });
    assert.equal(dRes.vehicles.length, 2);
    assert.equal(created.actors.find(a => a.data.name === "Gunner Car").data.system.crew[0].role, "gunner");
    assert.equal(created.actors.find(a => a.data.name === "Pod-3").data.system.crew.length, 0);

    // 2a. Explicit trailer gunner assignments are preserved on both carTrailer & semiTrailer; trailer driver seats stay suppressed
    const tCrewRes = await importSampleDriver({
      key: "d-trailer-crew",
      name: "Trailer Crew Test",
      carInventory: [
        { vehicleKey: "tv-gunner", role: "gunner" },
        { vehicleKey: "ts-gunner", role: "gunner" },
        { vehicleKey: "tv-driver", role: "driver" },
        { vehicleKey: "ts-default" }
      ]
    }, {
      user: gm,
      includeVehicles: true,
      resolveVehicle: key => ({
        "tv-gunner": { sample: { key: "tv-gunner", name: "Vault Gunner", design: { body: "trailer20Van" } }, items: [] },
        "ts-gunner": { sample: { key: "ts-gunner", name: "Bulwark Gunner", design: { body: "semiDumper" } }, items: [] },
        "tv-driver": { sample: { key: "tv-driver", name: "Mini Driver", design: { body: "trailerMini" } }, items: [] },
        "ts-default": { sample: { key: "ts-default", name: "Semi Default", design: { body: "semiVan" } }, items: [] }
      }[key] ?? null)
    });
    assert.deepEqual(created.actors.find(a => a.data.name === "Vault Gunner").data.system.crew, [{ actorId: tCrewRes.actor.id, role: "gunner" }]);
    assert.deepEqual(created.actors.find(a => a.data.name === "Bulwark Gunner").data.system.crew, [{ actorId: tCrewRes.actor.id, role: "gunner" }]);
    assert.deepEqual(created.actors.find(a => a.data.name === "Mini Driver").data.system.crew, []);
    assert.deepEqual(created.actors.find(a => a.data.name === "Semi Default").data.system.crew, []);

    // 2b. importSampleDriver links system.wornArmor for armored drivers and skips it for legacy/unarmored drivers
    const updatesBeforeArmor = created.updates.length;
    const armoredRes = await importSampleDriver({
      key: "d-armored",
      name: "Armored Driver",
      bodyArmorType: "standard",
      bodyArmor: { value: 3, max: 3 },
      personalGear: [{ preset: "heavyPistol" }, { preset: "bodyArmor" }]
    }, {
      user: gm,
      resolvePersonalItem: gear => gear.preset === "bodyArmor"
        ? { name: "Body armor", type: "component", system: { personal: true, kind: "personalArmor", armorProtection: "standard", quantity: 1, durability: { value: 3, max: 3 } } }
        : { name: "Heavy pistol", type: "weapon", system: { personal: true, kind: "personalWeapon", quantity: 1 } }
    });
    const wornUpdates = created.updates.slice(updatesBeforeArmor).filter(u => u.id === armoredRes.actor.id && "system.wornArmor" in u.patch);
    assert.deepEqual(wornUpdates.map(u => u.patch["system.wornArmor"]), ["Item-1"]);

    const updatesBeforeLegacy = created.updates.length;
    const legacyRes = await importSampleDriver({
      key: "d-legacy",
      name: "Unarmored Driver",
      bodyArmorType: "legacy",
      bodyArmor: { value: 0, max: 0 },
      personalGear: [{ preset: "heavyPistol" }]
    }, {
      user: gm,
      resolvePersonalItem: () => ({ name: "Heavy pistol", type: "weapon", system: { personal: true, kind: "personalWeapon", quantity: 1 } })
    });
    assert.equal(
      created.updates.slice(updatesBeforeLegacy).some(u => u.id === legacyRes.actor.id && "system.wornArmor" in u.patch),
      false,
      "unarmored drivers must not emit system.wornArmor updates"
    );

    // 3. importSampleMap creates journal BEFORE activating scene
    events.length = 0;
    const mRes = await importSampleMap({
      key: "m1", name: "Bowl", unmarkedGround: "road",
      regions: [{ _id: "short", name: "R1" }],
      walls: [{ c: [0, 0, 100, 0], dir: 1, flags: { "ballistic-asphalt": { edge: 1 } } }]
    }, { user: gm, createScenarioJournal: true, activate: true });
    assert.ok(mRes.scene && mRes.journal);
    assert.deepEqual(events, ["journal", "activate"]);

    // 4. Failed journal creation on map does NOT activate scene and rolls back scene
    events.length = 0;
    const delBefore = created.deleted.length;
    await assert.rejects(() => importSampleMap({ key: "m2", name: "FAIL_J", unmarkedGround: "road" }, { user: gm, createScenarioJournal: true, activate: true }), /journal boom/);
    assert.deepEqual(events, []);
    assert.equal(created.deleted.length, delBefore + 1);

    // 5. Cancelled/partial creation triggers rollback on Vehicle, Driver, and Map
    await assert.rejects(() => importSampleVehicle({ key: "x", name: "CANCEL", design: { body: "compact" } }, { user: gm }), /Failed to create/);
    await assert.rejects(() => importSampleDriver({ key: "x", name: "CANCEL" }, { user: gm }), /Failed to create/);
    await assert.rejects(() => importSampleMap({ key: "x", name: "CANCEL" }, { user: gm }), /Failed to create/);
    await assert.rejects(() => importSampleVehicle({ key: "x", name: "PARTIAL_EMBED", design: { body: "compact" } }, { user: gm, items: [{ name: "A" }, { name: "B" }] }), /Incomplete vehicle Item/);
    await assert.rejects(() => importSampleVehicle({ key: "x", name: "CANCEL_J", design: { body: "compact" } }, { user: gm, createBrochure: true }), /Failed to create brochure journal/);
    await assert.rejects(() => importSampleMap({ key: "x", name: "PARTIAL_WALL", walls: [{ c: [0, 0, 100, 0] }] }, { user: gm }), /Incomplete Wall/);
    await assert.rejects(() => importSampleVehicle({ key: "f", name: "FAIL_EMBED", design: { body: "compact" } }, { user: gm, items: [{ name: "MG" }] }), /embed boom/);
    assert.equal(created.deleted.length, delBefore + 5, "all partial/failed imports rolled back created documents");

    // 5b. Unresolved personal gear & unresolved 2nd vehicle trigger full rollback (driver + 1st vehicle deleted)
    const delBeforeMulti = created.deleted.length;
    await assert.rejects(() => importSampleDriver(drivers[0], {
      user: gm,
      resolvePersonalItem: () => null
    }), /Unresolved personal gear/);
    assert.equal(created.deleted.length, delBeforeMulti + 1);

    await assert.rejects(() => importSampleDriver(drivers[0], {
      user: gm,
      includeVehicles: true,
      vehicleCatalog: {
        v1: { sample: { key: "v1", name: "First Car", design: { body: "subcompact" } }, items: [] }
      }
    }), /Unresolved vehicleKey "t1"/);
    assert.equal(created.deleted.length, delBeforeMulti + 3, "driver and first created vehicle both rolled back");

    // Check the actual create payload, before any gameplay initialization can repair it.
    for (const [design, expected] of [
      [{ body: "trailerMini", tire: "standard", wheels: 2 }, 0],
      [{ body: "semiVan", tire: "reinforced", wheels: 8 }, 0],
      [{ body: "compact", plant: "car2", tire: "standard", wheels: 4 }, 200]
    ]) {
      const sample = { key: design.body, name: design.body, design, crew: design.plant ? 1 : 0 };
      const stats = deluxeConstruction(sample);
      assert(stats.valid, stats.errors.join(", "));
      assert.equal(stats.powerUnits, expected, design.body);
      const core = construction({ ...design, crew: sample.crew });
      assert(core.valid, core.errors.join(", "));
      assert.equal(core.powerCapacity, expected, design.body);
      await importSampleVehicle(sample, { user: gm, stats });
      assert.deepEqual(created.actors.at(-1).data.system.power, { value: expected, max: expected }, design.body);
    }

    // 6. Active game.user non-GM blocks caller passing spoofed { isGM: true }
    globalThis.game = { user: { isGM: false } };
    await assert.rejects(() => importSampleMap({ key: "m1", name: "Bowl" }, { user: gm }), /Only the GM/);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.Scene = prevScene;
    globalThis.JournalEntry = prevJournal;
    globalThis.game = prevGame;
  }
});
