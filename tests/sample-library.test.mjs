// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_DRIVER_KEYS,
  DELUXE_DRIVER_ROSTER,
  DELUXE_MANUFACTURERS,
  DELUXE_MAP_KEYS,
  DELUXE_MAP_ROSTER,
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

test("canonical Round 1 Deluxe roster covers 25 drivers, 49 vehicles (10 distinct family keys & 11 divisions), and 16 maps", () => {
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

  assert.equal(DELUXE_MAP_ROSTER.length, 16);
  assert.equal(new Set(DELUXE_MAP_KEYS).size, 16);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "arena").length, 4);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "road").length, 3);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "truckStop").length, 2);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "military").length, 3);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "offroad").length, 4);
  assert.equal(DELUXE_MAP_ROSTER.some(m => m.key === "m-arena-split-oval"), true);

  assert.equal(filterSampleDrivers(DELUXE_DRIVER_ROSTER, { ruleset: "deluxe-1985" }).length, 25);
  assert.equal(filterSampleVehicles(DELUXE_VEHICLE_ROSTER, { ruleset: "deluxe-1985", query: "subcompact" }).length, 2);
  assert.equal(filterSampleMaps(DELUXE_MAP_ROSTER, { ruleset: "deluxe-1985" }).length, 16);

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
    design: { body: "compact", chassis: "standard", suspension: "light", plant: "car1", tire: "standard", wheels: 4, armorType: "plastic" },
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

  // Ten-wheel longnose tanker + cab turret on open-bed truck + bare cab 4-space turret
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

  // Legal rescue helicopter with skidStretcher crediting passenger space + free right door on heliStandard
  const rescueHeli = deluxeConstruction({
    design: { body: "heliSmall", plant: "heliSmall" },
    crew: 1,
    passengers: 1,
    items: [{ preset: "skidStretcher" }]
  });
  assert.equal(rescueHeli.valid, true, rescueHeli.errors.join("; "));
  assert.equal(rescueHeli.usedSpaces, 12, "heliSmall(10) + pilot(2) + stretcher passenger(0 interior)");

  const stdHeli = deluxeConstruction({
    design: { body: "heliStandard", plant: "heliStandard" },
    crew: 1,
    items: [{ preset: "cargoDoorRight" }]
  });
  assert.equal(stdHeli.valid, true, stdHeli.errors.join("; "));
  assert.equal(stdHeli.cost, 40000 + 20000, "first right cargo door is free on heliStandard");

  // Legal Grasshopper (heliMini ONLY, ground accel 5, air accel 5)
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
  assert.equal(reefer.spaces, 41);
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

  // extraMag pricing for Deluxe 2-shot radarMissile ($2050, 215 lb) & wireMissile ($850, 45 lb)
  const missiles = deluxeConstruction({
    design: { body: "midsize", plant: "car2" },
    crew: 1,
    items: [
      { preset: "radarMissile", mount: "front", extraMag: true },
      { preset: "wireMissile", mount: "rear", extraMag: true }
    ]
  });
  assert.equal(missiles.valid, true, missiles.errors.join("; "));
  assert.equal(missiles.cost, 600 + 1000 + 200 + 7000 + 2050 + 3300 + 850);
  assert.equal(missiles.weight, 1600 + 700 + 120 + 150 + 400 + 215 + 230 + 45);

  // --- Hard Rejections (regression coverage for Seat 2 & Codex findings) ---
  // bedBox bypass on compact
  const badBedBox = deluxeConstruction({
    design: { body: "compact", plant: "car1" },
    items: [{ preset: "gun", mount: "front", location: "bedBox" }]
  });
  assert.equal(badBedBox.valid, false);
  assert(badBedBox.errors.some(e => e.includes("armored box")));

  // Pooled turret capacity bypass on 40' van trailer
  const badPooledTurret = deluxeConstruction({
    design: { body: "semiVan", tire: "reinforced" },
    items: [
      { preset: "turret1", mount: "turret" },
      { preset: "turret1", mount: "turretBack" },
      { preset: "gun", mount: "turret" },
      { preset: "gun", mount: "turret" }
    ]
  });
  assert.equal(badPooledTurret.valid, false);
  assert(badPooledTurret.errors.some(e => e.includes("Front turret weapons/gunners")));

  // Car trailer wheels: 0 & explicit crew: 1
  const badTrailer = deluxeConstruction({
    design: { body: "trailerMini", wheels: 0, tire: "standard" },
    crew: 1
  });
  assert.equal(badTrailer.valid, false);
  assert(badTrailer.errors.some(e => e.includes("requires 2 wheels")));
  assert(badTrailer.errors.some(e => e.includes("Trailers cannot carry a driver")));

  // spec.overrides tampering
  const badOverride = deluxeConstruction({
    design: { body: "compact", plant: "car1" },
    items: [{ preset: "extinguisher", overrides: { cost: -5000, weight: -1000, spaces: -5 } }]
  });
  assert.equal(badOverride.valid, false);
  assert(badOverride.errors.some(e => e.includes("cannot override authoritative preset stats")));

  // Grasshopper on non-car body & conflicting plants
  const badGhpCycle = deluxeConstruction({ design: { body: "cycleLight", grasshopper: true, plant: "cycle5" } });
  assert.equal(badGhpCycle.valid, false);
  assert(badGhpCycle.errors.some(e => e.includes("midsize or luxury")));

  const badGhpConflict = deluxeConstruction({ design: { body: "luxury", grasshopper: true, plant: "car5", grasshopperPlant: "heliMini" } });
  assert.equal(badGhpConflict.valid, false);
  assert(badGhpConflict.errors.some(e => e.includes("Conflicting")));

  // Semi spoiler/airdam rejected (oversized = true)
  const badSemiAero = deluxeConstruction({
    design: { body: "semiVan", tire: "reinforced" },
    items: [{ preset: "spoiler" }, { preset: "airdam" }]
  });
  assert.equal(badSemiAero.valid, false);
  assert(badSemiAero.errors.some(e => e.includes("Spoilers")));
  assert(badSemiAero.errors.some(e => e.includes("Air dams")));

  // rocketPlatform3 rejects multi-shot launchers and car trailers
  const badRocket = deluxeConstruction({
    design: { body: "trailer6Van", tire: "standard" },
    items: [{ preset: "rocketPlatform3" }, { preset: "launcher", mount: "rocketPlatform" }]
  });
  assert.equal(badRocket.valid, false);
  assert(badRocket.errors.some(e => e.includes("vans or oversized")));
  assert(badRocket.errors.some(e => e.includes("single rockets only")));

  // jettisonJoining, guardActuator on cycle, bodyBlades on cycle, secondPlant in cargo, car cargo weapon, sidecar inward mount, brushcutter on heli, wheelguard bad armorType
  const badItems = deluxeConstruction({
    design: { body: "cycleMedium", plant: "cycle2", sidecar: "lightSidecar", sidecarSide: "right" },
    items: [
      { preset: "jettisonJoining" },
      { preset: "guardActuator" },
      { preset: "bodyBlades" },
      { preset: "gun", mount: "left", onSidecar: true },
      { preset: "wheelguard", guardCorner: "front", armorType: "carbon" }
    ]
  });
  assert.equal(badItems.valid, false);
  for (const needle of ["jettisonJoining", "retractable wheelguard actuators", "Body blades", "outer side", "carbon"]) {
    assert(badItems.errors.some(e => e.toLowerCase().includes(needle.toLowerCase())), `expected "${needle}" in ${badItems.errors.join("; ")}`);
  }

  const badCargoCar = deluxeConstruction({
    design: { body: "wagon", plant: "car2" },
    items: [
      { preset: "gun", mount: "rear", location: "cargo" },
      { preset: "secondPlantCar1", location: "cargo" }
    ]
  });
  assert.equal(badCargoCar.valid, false);
  assert(badCargoCar.errors.some(e => e.includes("Car cargo space cannot house")));

  const badHeliBrush = deluxeConstruction({
    design: { body: "heliSmall", plant: "heliSmall" },
    items: [{ preset: "brushcutter" }]
  });
  assert.equal(badHeliBrush.valid, false);
  assert(badHeliBrush.errors.some(e => e.includes("Brushcutters")));

  // Non-Deluxe design flags, metal bans, unknown division, NaN armor
  const badCar = deluxeConstruction({
    division: "div05",
    design: { body: "compact", suspension: "heavy", plant: "car5", tire: "steelbelt", streamlined: true, platinumCatalysts: true, metalFinish: "reflective" },
    armor: { front: "invalid" },
    metal: { front: 2 },
    sidecarMetal: { front: 1 },
    bedBoxMetal: { front: 1 },
    items: [{ preset: "smartLink" }, { preset: "rollCage" }, { preset: "mediumLaser" }, { preset: "gun", onSidecar: true }]
  });
  assert.equal(badCar.valid, false);
  for (const needle of ["div05", "car5", "streamlined", "platinumCatalysts", "metal finish", "non-negative integer", '"metal"', '"sidecarMetal"', '"bedBoxMetal"', "smartLink", "rollCage", "mediumLaser", "no valid sidecar"]) {
    assert(badCar.errors.some(e => e.toLowerCase().includes(needle.toLowerCase())), `expected "${needle}" in ${badCar.errors.join("; ")}`);
  }
});

test("deluxe-1985-verifier enforces 10 core skills, canonical skills, bodyArmorType, GE limits, and map checks", () => {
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

  // Conflicting top-level skill in campaign.skills rejected in BOTH verifier and builder
  const conflictDriver = {
    key: "d-conflict",
    name: "Conflict Driver",
    tier: "rookie",
    primarySkill: "driving",
    driving: -1,
    gunnery: 0,
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "driving", level: 0 }, { key: "handgunner", level: 0 }] },
    bodyArmorType: "legacy",
    backstory: "A former dispatch runner whose record accidentally duplicated a top-level skill key inside the campaign skill array.",
    carInventory: [{ vehicleKey: "v-sub-commuter-d5" }]
  };
  const conflictRes = verifyDeluxeDriver(conflictDriver, { knownVehicleKeys: known });
  assert.equal(conflictRes.valid, false);
  assert(conflictRes.errors.some(e => e.includes("top-level driver record")));
  assert.throws(() => buildDriverActorData(conflictDriver), RangeError);

  // bodyArmorType "none" rejected by verifier, normalized to "legacy" by builder
  const noneArmor = {
    key: "d-spec",
    name: "Tomas Test",
    tier: "rookie",
    primarySkill: "cyclist",
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "cyclist", level: 0 }, { key: "handgunner", level: 0 }, { key: "paramedic", level: 0 }] },
    bodyArmorType: "none",
    personalGear: [{ preset: "improvedArmor" }, { preset: "smg" }, { preset: "blastGrenade" }, { preset: "smokeGrenade" }, { preset: "paintGrenade" }, { preset: "concussionGrenade" }],
    backstory: "A courier raised on canyon switchbacks who learned trauma triage after pulling a rival rider clear of a burning van outside the southern depot.",
    carInventory: [{ vehicleKey: "v-cyc-courier-d5" }]
  };
  const specCheck = verifyDeluxeDriver(noneArmor, { knownVehicleKeys: known });
  assert.equal(specCheck.valid, false);
  assert(specCheck.errors.some(e => e.includes('"none"')));
  assert.equal(specCheck.maxGE, 5);
  const specActor = buildDriverActorData(noneArmor);
  assert.equal(specActor.system.bodyArmorType, "legacy");
  assert.equal(specActor.system.bodyArmor.max, 0);
  assert.equal(specActor.system.driving, -1);
  assert.equal(specActor.system.gunnery, -1);

  const badMap = verifyDeluxeMap({
    key: "m-bad",
    name: "Bad Map",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      { _id: "r1", name: "Bank", shapes: [{ type: "rectangle", x: 0, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "banked" } } } },
      { _id: "r2", name: "WallClimb", shapes: [{ type: "rectangle", x: 200, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "fixedObstacle", dp: 10, wall: "heavy", climb: 2, climbFeet: 15 } } } }
    ],
    walls: [{ c: [100, 100, 100, 100], dir: 1, flags: { "ballistic-asphalt": { edge: 1 } } }],
    spawns: [{ id: "a" }, { id: "b", x: "bad", y: 100 }]
  });
  assert.equal(badMap.valid, false);
  assert(badMap.errors.some(e => e.includes("banked")));
  assert(badMap.errors.some(e => e.includes("climb")));
  assert(badMap.errors.some(e => e.includes("non-zero length")));
  assert(badMap.errors.some(e => e.includes("finite numeric x and y")));
});

test("sample-library payload builders normalize Foundry v14 schemas, escape HTML, restore artwork, roll back failures, and gate GM imports", async () => {
  const drivers = [
    { key: "d1", name: "Nadia Okafor", tier: "rookie", ruleset: "deluxe-1985", primarySkill: "driving", driving: 0, gunnery: 0, mechanic: -1, portrait: "systems/ballistic-asphalt/assets/samples/deluxe/drivers/nadia.jpg", backstory: "Rookie.", campaign: { fundsBase: 1200 }, personalGear: [{ preset: "heavyPistol" }], carInventory: [{ vehicleKey: "v1", role: "gunner" }, { vehicleKey: "t1" }] },
    { key: "d2", name: "Darius Cole", tier: "pro", ruleset: "deluxe-1985", primarySkill: "trucker", driving: 0, gunnery: 1, mechanic: 0, backstory: "Freight.", carInventory: [{ vehicleKey: "v2" }] }
  ];
  assert.equal(filterSampleDrivers(drivers, { tier: "pro", primarySkill: "trucker", query: "freight" }).length, 1);

  assert.throws(() => buildDriverActorData({}), RangeError);
  assert.throws(() => buildVehicleActorData({}), RangeError);
  assert.throws(() => buildBrochureJournalData({}), RangeError);
  assert.throws(() => buildSceneData({}), RangeError);
  assert.throws(() => buildSceneData({ key: "m1", name: "Bad", unmarkedGround: "sand" }), RangeError);
  assert.throws(() => buildScenarioJournalData({}), RangeError);

  // Tire, Grasshopper plant, and wheel normalizations for Foundry v14 VehicleData / construction()
  const vRadial = buildVehicleActorData({
    key: "v-rad", name: "Radial Car",
    design: { body: "compact", tire: "radial", rearTires: { tire: "offroadSolid" } }
  });
  assert.equal(vRadial.system.design.tire, "resistant");
  assert.equal(vRadial.system.design.radial, true);
  assert.equal(vRadial.system.design.rearTires.tire, "solid");
  assert.equal(vRadial.system.design.rearTires.offroad, true);
  assert.equal(vRadial.system.design.wheels, 4);

  const vCycle = buildVehicleActorData({
    key: "v-cyc", name: "Cairn Sparrow",
    design: { body: "cycleLight", driverSide: "left", tire: "offroadSolid" }
  }, { stats: { acceleration: 5, topSpeed: 90, handlingClass: 1, powerCapacity: 150 } });
  assert.equal(vCycle.system.initialized, false);
  assert.equal(vCycle.system.design.driverSide, "");
  assert.equal(vCycle.system.design.wheels, 2);
  assert.equal(vCycle.system.design.tire, "solid");
  assert.equal(vCycle.system.design.offroad, true);
  assert.equal(vCycle.system.power.max, 150);

  const vGhp = buildVehicleActorData({
    key: "v-ghp", name: "Nomad Air",
    design: { body: "luxury", grasshopper: true, grasshopperPlant: "heliMini" }
  });
  assert.equal(vGhp.system.design.plant, "heliMini");
  assert.equal(vGhp.system.design.grasshopperPlant, undefined);

  assert.equal(buildVehicleActorData({ key: "t", name: "Trike", design: { body: "trikeMedium" } }).system.design.wheels, 3);
  assert.equal(buildVehicleActorData({ key: "k", name: "Truck", design: { body: "cabOverEngine" } }).system.design.wheels, 10);
  assert.equal(buildVehicleActorData({ key: "b", name: "Bus", design: { body: "bus40" } }).system.design.wheels, 10);
  assert.equal(buildVehicleActorData({ key: "c", name: "Mini", design: { body: "trailerMini" } }).system.design.wheels, 2);
  assert.equal(buildVehicleActorData({ key: "c2", name: "Reefer", design: { body: "trailer25Van" } }).system.design.wheels, 8);
  assert.equal(buildVehicleActorData({ key: "s", name: "Semi", design: { body: "semiVan", trailerFrontWheels: 4 } }).system.design.wheels, 12);
  assert.equal(buildVehicleActorData({ key: "h", name: "Heli", design: { body: "heliSmall" } }).system.design.wheels, 0);

  // formatStat never coerces "" or false into "0"
  const brochure = buildBrochureJournalData({
    key: "v1", name: "Mesa <Pocket>",
    marketing: { tagline: "Small & <tough>", highlights: ["<b>Easy</b> parking"] }
  }, {
    manufacturerName: "Mesa & Co",
    stats: { cost: Number.NaN, weight: 2210, maxLoad: 2300, topSpeed: "", acceleration: false, handlingClass: 3 }
  });
  assert.match(brochure.pages[0].text.content, /Mesa &amp; Co/);
  assert.match(brochure.pages[0].text.content, /&lt;b&gt;Easy&lt;\/b&gt;/);
  assert.doesNotMatch(brochure.pages[0].text.content, /NaN/);
  assert.match(brochure.pages[0].text.content, /— mph \/ — mph per turn/);

  const scene = buildSceneData({
    key: "m1", name: "Foundry Bowl", category: "arena", unmarkedGround: "road",
    background: "systems/ballistic-asphalt/assets/samples/deluxe/maps/bowl.jpg",
    backgroundColor: "#111111",
    regions: [{ _id: "short", name: "R1" }, { _id: "AbCdEfGh12345678", name: "R2" }],
    walls: [{ _id: "bad-id", c: [0, 0, 100, 0] }],
    spawns: []
  });
  assert.equal(scene.background, undefined);
  assert.equal(scene.initialLevel, "defaultLevel0000");
  assert.equal(scene.levels[0].background.src, "systems/ballistic-asphalt/assets/samples/deluxe/maps/bowl.jpg");
  assert.equal(scene.regions[0]._id, undefined);
  assert.equal(scene.regions[1]._id, "AbCdEfGh12345678");

  await assert.rejects(() => importSampleDriver(drivers[0], { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleVehicle({ key: "v1", name: "V", design: { body: "compact" } }, { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleMap({ key: "m1", name: "M" }, { user: { isGM: false } }), /Only the GM/);

  const prevActor = globalThis.Actor;
  const prevScene = globalThis.Scene;
  const prevJournal = globalThis.JournalEntry;
  const prevGame = globalThis.game;
  const created = { actors: [], scenes: [], journals: [], updates: [], embedded: [], deleted: [], activated: false };
  try {
    globalThis.game = { user: { isGM: true } };
    globalThis.Actor = {
      async create(data) {
        if (data.name === "CANCEL") return null;
        const doc = {
          id: `actor-${created.actors.length + 1}`,
          img: "systems/ballistic-asphalt/assets/pedestrian.svg",
          prototypeToken: { texture: { src: "systems/ballistic-asphalt/assets/vehicle.svg" } },
          async update(patch) { created.updates.push({ id: this.id, patch }); },
          async createEmbeddedDocuments(type, docs) {
            if (data.name === "FAIL_EMBED") throw new Error("embed boom");
            created.embedded.push({ id: this.id, type, count: docs.length });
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
          id: "scene-1",
          async createEmbeddedDocuments(type, docs) { created.embedded.push({ id: this.id, type, docs }); },
          async activate() { created.activated = true; },
          async delete() { created.deleted.push(this.id); }
        };
        created.scenes.push({ data, doc });
        return doc;
      }
    };
    globalThis.JournalEntry = {
      async create(data) {
        const doc = { id: `journal-${created.journals.length + 1}`, data, async delete() { created.deleted.push(this.id); } };
        created.journals.push(doc);
        return doc;
      }
    };

    const gm = { isGM: true };
    const dRes = await importSampleDriver(drivers[0], {
      user: gm,
      includeVehicles: true,
      resolvePersonalItem: gear => ({ name: gear.preset, type: "weapon" }),
      resolveVehicle: key => key === "v1"
        ? { sample: { key: "v1", name: "Pocket 4", design: { body: "subcompact" } }, items: [] }
        : key === "t1"
          ? { sample: { key: "t1", name: "Pod-3", design: { body: "trailerMini" } }, items: [] }
          : null
    });
    assert.equal(dRes.vehicles.length, 2);
    assert.equal(created.embedded.some(e => e.id === dRes.actor.id && e.type === "Item" && e.count === 1), true);
    const carEntry = created.actors.find(a => a.data.name === "Pocket 4");
    assert.equal(carEntry.data.system.crew[0].role, "gunner");
    const trailerEntry = created.actors.find(a => a.data.name === "Pod-3");
    assert.equal(trailerEntry.data.system.crew.length, 0);

    // Partial failure triggers best-effort delete cleanup
    await assert.rejects(() => importSampleVehicle({ key: "f", name: "FAIL_EMBED", design: { body: "compact" } }, { user: gm, items: [{ name: "MG" }] }), /embed boom/);
    assert.equal(created.deleted.length, 1);

    // Active game.user non-GM blocks caller passing spoofed { isGM: true }
    globalThis.game = { user: { isGM: false } };
    await assert.rejects(() => importSampleMap({ key: "m1", name: "Bowl" }, { user: gm }), /Only the GM/);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.Scene = prevScene;
    globalThis.JournalEntry = prevJournal;
    globalThis.game = prevGame;
  }
});
