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

  // Roster entries work directly with filter helpers on ruleset and body query.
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
  // Legal subcompact Div 5: $300 body + $450 heavy susp (150%) + $500 car1 + $400 reinforced tires (4x100) + $1500 gun + 40 pts armor ($440, 200 lb) = $3590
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
  assert.equal(good.handlingClass, 3, "Deluxe HC caps at 3");

  // Exact 1/3 facing cap allows 3 + 1/3 spaces on a 10-space compact (10/3 = 3.333..., above floor(10/3) = 3)
  const fractional = deluxeConstruction({
    design: { body: "compact", chassis: "standard", suspension: "light", plant: "car1", tire: "standard", wheels: 4, armorType: "plastic" },
    crew: 1,
    items: [{ preset: "cannon", mount: "front" }, { preset: "miniRocket", mount: "front" }]
  });
  assert.equal(fractional.valid, true, fractional.errors.join("; "));

  // Front/rear tire mismatch does NOT apply -1 HC (only withholds PRR +1 HC)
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
  assert.equal(heavyPickup.handlingClass, 2, "heavy susp 3 minus 1 for pickup > 5500 lb");

  // Light tire chains & hitch pricing
  const towingCar = deluxeConstruction({
    design: { body: "midsize", suspension: "improved", plant: "car2", tire: "reinforced", hitch: "standard", hitchRelease: "quickRelease" },
    crew: 1,
    items: [{ preset: "lightTireChains" }]
  });
  assert.equal(towingCar.valid, true, towingCar.errors.join("; "));
  // $600 body + $600 susp + $1000 plant + $400 tires + $350 hitch + $900 release + $80 chains = $3930
  assert.equal(towingCar.cost, 3930);

  // Cycle off-road suspension (300%, HC 2) + off-road solid tires ($600, 40 lb) + sidecar PRR +1 HC
  const offroadCycle = deluxeConstruction({
    design: { body: "cycleMedium", suspension: "offroad", plant: "cycle2", tire: "offroadSolid" },
    crew: 1,
    armor: { front: 4, rear: 4 }
  });
  assert.equal(offroadCycle.valid, true, offroadCycle.errors.join("; "));
  assert.equal(offroadCycle.handlingClass, 2);
  // $300 body + $900 OR susp + $1000 plant + $1200 tires + $88 armor = $3488; 300+150+80+150+40 = 720 lb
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
  assert.equal(sidecarPrr.handlingClass, 3, "improved (1) + sidecar improved (1) + PRR (1) = 3");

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
  // Base 500 + plant 150 + 3 half-tires 60 + crew 150 + rear guard 10 + frontLeft guard 20 = 890 lb
  assert.equal(revTrike.weight, 890);

  // Ten-wheel longnose tanker: cab armor $32/15 lb, bed armor $30/14 lb, tank >= 20 on BED ONLY, accel 2.5
  const tanker = deluxeConstruction({
    design: { body: "cabLongHood", bed: "tank", chassis: "heavy", plant: "truckRegular", tire: "reinforced" },
    crew: 1,
    armor: { front: 10, left: 10, right: 10, top: 5, underbody: 5, cabBack: 5, bedFront: 20, leftBack: 20, rightBack: 20, topBack: 20, underbodyBack: 20, rear: 20 }
  });
  assert.equal(tanker.valid, true, tanker.errors.join("; "));
  assert.equal(tanker.acceleration, 2.5);
  assert.equal(tanker.topSpeed, 100);
  // Cab 45 pts * ($32/15) + Bed 120 pts * ($30/14)
  assert.equal(tanker.cost, 12500 + 6250 + 6150 + 15000 + 3000 + 45 * 32 + 120 * 30);

  // Legal 40' semi-trailer (unpowered — accel 0, topSpeed 0)
  const semi = deluxeConstruction({
    division: "div60",
    design: { body: "semiVan", chassis: "standard", kingpin: "standard", tire: "reinforced", trailerFrontWheels: 0 },
    crew: 0,
    armor: { front: 20, rear: 20, left: 15, leftBack: 15, right: 15, rightBack: 15, top: 5, topBack: 5, underbody: 5, underbodyBack: 5 }
  });
  assert.equal(semi.valid, true, semi.errors.join("; "));
  assert.equal(semi.acceleration, 0);
  assert.equal(semi.topSpeed, 0);

  // Legal transport helicopter with heliSuper (topSpeed 200)
  const transportHeli = deluxeConstruction({
    design: { body: "heliTransport", plant: "heliSuper" },
    crew: 1,
    armor: { front: 10, rear: 10, left: 10, right: 10, top: 5, underbody: 5 }
  });
  assert.equal(transportHeli.valid, true, transportHeli.errors.join("; "));
  assert.equal(transportHeli.topSpeed, 200);

  // Legal Grasshopper uses heliMini ONLY (no car plant double-charge), ground accel 5 / air accel 5
  const grasshopper = deluxeConstruction({
    design: { body: "luxury", grasshopper: true, grasshopperPlant: "heliMini", suspension: "light", tire: "reinforced" },
    crew: 1,
    armor: { front: 5, rear: 5, left: 5, right: 5, top: 5, underbody: 5 }
  });
  assert.equal(grasshopper.valid, true, grasshopper.errors.join("; "));
  assert.equal(grasshopper.acceleration, 5);
  assert.equal(grasshopper.airAcceleration, 5);
  assert.equal(grasshopper.topSpeed, 180);
  // $800 body + $15000 grasshopper + $10000 heliMini + $400 tires + $600 armor = $26800
  assert.equal(grasshopper.cost, 26800);

  // Legal Deluxe reefer trailer math: 25' van ($1600, 3300 lb, 11900 load, 46 sp) -> reefer $2880, 3795 lb, 10710 load, 41 sp
  const reefer = deluxeConstruction({
    design: { body: "trailer25Van", chassis: "standard", tire: "resistant", trailerConversion: "reefer" },
    armor: { front: 10, rear: 10, left: 5, leftBack: 5, right: 5, rightBack: 5, top: 2, topBack: 2, underbody: 2, underbodyBack: 2 }
  });
  assert.equal(reefer.valid, true, reefer.errors.join("; "));
  assert.equal(reefer.spaces, 41);
  assert.equal(reefer.maxLoad, 10710);

  // Grenade launcher unloaded ($1000 / 200 lb) + explicit rounds
  const gl = deluxeConstruction({
    design: { body: "compact", suspension: "light", plant: "car1", tire: "standard" },
    crew: 1,
    items: [{ preset: "grenadeLauncher", mount: "front", grenadeRounds: ["smokeGrenade", "blastGrenade"] }]
  });
  assert.equal(gl.valid, true, gl.errors.join("; "));
  // $400 + $500 + $200 + $1000 + $20 + $25 = $2145
  assert.equal(gl.cost, 2145);
  // 1300 + 500 + 120 + 150 + 200 + 8 = 2278 lb
  assert.equal(gl.weight, 2278);

  // Hard rejections: sedan, car5, metal (body/sidecar/bedBox), nonexistent sidecar, NaN, unknown division, non-Deluxe items, heli Compendium options, turret+rocketPlatform on van
  assert.equal(deluxeConstruction({ design: { body: "sedan", plant: "car5" } }).valid, false);

  const badCar = deluxeConstruction({
    division: "div05",
    design: { body: "compact", suspension: "heavy", plant: "car5", tire: "steelbelt", streamlined: true },
    armor: { front: "invalid" },
    metal: { front: 2 },
    sidecarMetal: { front: 1 },
    bedBoxMetal: { front: 1 },
    items: [{ preset: "smartLink" }, { preset: "rollCage" }, { preset: "mediumLaser" }, { preset: "gun", onSidecar: true }]
  });
  assert.equal(badCar.valid, false);
  for (const needle of ["div05", "car5", "streamlined", "non-negative integer", '"metal"', '"sidecarMetal"', '"bedBoxMetal"', "smartLink", "rollCage", "mediumLaser", "no valid sidecar"]) {
    assert(badCar.errors.some(e => e.includes(needle)), `expected error containing "${needle}", got: ${badCar.errors.join("; ")}`);
  }

  const badVanTurrets = deluxeConstruction({
    design: { body: "van", plant: "car3" },
    items: [{ preset: "turret1" }, { preset: "rocketPlatform3" }, { preset: "gun", mount: "rocketPlatform" }]
  });
  assert.equal(badVanTurrets.valid, false);
  assert(badVanTurrets.errors.some(e => e.includes("exceed body limit")));
  assert(badVanTurrets.errors.some(e => e.includes("single rockets")));

  const badHeli = deluxeConstruction({
    design: { body: "heliSmall", plant: "heliSmall", retractableLandingGear: true, mainRotorArmor: 2, cacr: true }
  });
  assert.equal(badHeli.valid, false);
  assert(badHeli.errors.some(e => e.includes("retractableLandingGear")));
  assert(badHeli.errors.some(e => e.includes("mainRotorArmor")));
  assert(badHeli.errors.some(e => e.includes("cacr")));

  const badBus = deluxeConstruction({
    design: { body: "bus30", chassis: "light", plant: "truckSmall" }
  });
  assert.equal(badBus.valid, false);
  assert(badBus.errors.some(e => e.includes("light chassis")));
  assert(badBus.errors.some(e => e.includes("Regular, Large or Super")));
});

test("deluxe-1985-verifier enforces 10 core skills, driver defaults, 18 personal items, GE limits, and map checks", () => {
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

  // Non-driving specialist omitting driving/gunnery matches buildDriverActorData default (-1)
  const specialist = {
    key: "d-spec",
    name: "Tomas Test",
    tier: "rookie",
    primarySkill: "cyclist",
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "cyclist", level: 0 }, { key: "handgunner", level: 0 }, { key: "paramedic", level: 0 }] },
    bodyArmorType: "standard",
    personalGear: [{ preset: "improvedArmor" }, { preset: "smg" }, { preset: "blastGrenade" }, { preset: "smokeGrenade" }, { preset: "paintGrenade" }, { preset: "concussionGrenade" }],
    backstory: "A courier raised on canyon switchbacks who learned trauma triage after pulling a rival rider clear of a burning van outside the southern depot.",
    carInventory: [{ vehicleKey: "v-cyc-courier-d5" }]
  };
  const specCheck = verifyDeluxeDriver(specialist, { knownVehicleKeys: known });
  assert.equal(specCheck.valid, false, "improvedArmor gear drops maxGE to 5 while carrying 6 GE");
  assert.equal(specCheck.maxGE, 5);
  const specActor = buildDriverActorData(specialist);
  assert.equal(specActor.system.driving, -1);
  assert.equal(specActor.system.gunnery, -1);
  assert.equal(specActor.system.bodyArmor.max, 3);

  const badDriver = verifyDeluxeDriver({
    key: "d-bad",
    name: "Bad Driver",
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    bodyArmorType: "impact",
    personalGear: [{ preset: "medikit" }],
    campaign: { prestige: 0, skillPoints: [{ key: "running", points: 10 }], skills: [{ key: "streetwise", level: 0 }] },
    backstory: "Short",
    carInventory: [{ vehicleKey: "missing" }]
  }, { knownVehicleKeys: known });
  assert.equal(badDriver.valid, false);
  for (const needle of ["impact", "medikit", "running", "streetwise", "missing"]) {
    assert(badDriver.errors.some(e => e.includes(needle)), `expected "${needle}" in ${badDriver.errors.join("; ")}`);
  }

  const okMap = verifyDeluxeMap({
    key: "m-test",
    name: "Test Arena",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      {
        _id: "r1",
        name: "North Wall",
        shapes: [{ type: "rectangle", x: 100, y: 100, width: 200, height: 100 }],
        flags: { "ballistic-asphalt": { terrain: { kind: "fixedObstacle", dp: 15, wall: "heavy", collapseAt: 2, heightFeet: 15 } } }
      }
    ],
    walls: [
      { c: [0, 600, 1600, 600], dir: 1, move: 0, sight: 0, light: 0, sound: 0, flags: { "ballistic-asphalt": { edge: 1 } } }
    ],
    spawns: [{ id: "a", x: 400, y: 600 }, { id: "b", x: 1200, y: 600 }]
  });
  assert.equal(okMap.valid, true, okMap.errors.join("; "));
  assert.equal(okMap.regionCount, 4);
  assert.equal(okMap.wallCount, 1);

  const badMap = verifyDeluxeMap({
    key: "m-bad",
    name: "Bad Map",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      { _id: "r1", name: "Bank", shapes: [{ type: "rectangle", x: 0, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "banked" } } } },
      { _id: "r2", name: "Climb", shapes: [{ type: "rectangle", x: 200, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "climb" } } } }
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

test("sample-library payload builders use Foundry v14 schemas, escape HTML, restore artwork, and gate GM imports", async () => {
  const drivers = [
    { key: "d1", name: "Nadia Okafor", tier: "rookie", ruleset: "deluxe-1985", primarySkill: "driving", driving: 0, gunnery: 0, mechanic: -1, portrait: "systems/ballistic-asphalt/assets/samples/deluxe/drivers/nadia.jpg", backstory: "Rookie.", campaign: { fundsBase: 1200 }, carInventory: [{ vehicleKey: "v1" }, { vehicleKey: "t1" }] },
    { key: "d2", name: "Darius Cole", tier: "pro", ruleset: "deluxe-1985", primarySkill: "trucker", driving: 0, gunnery: 1, mechanic: 0, backstory: "Freight.", carInventory: [{ vehicleKey: "v2" }] }
  ];
  assert.equal(filterSampleDrivers(drivers, { tier: "pro", primarySkill: "trucker", query: "freight" }).length, 1);
  assert.equal(filterSampleVehicles([{ key: "v1", name: "Pocket 4", family: "car", division: "div5", role: "commuter", manufacturer: "mesa", ruleset: "deluxe-1985", design: { body: "subcompact" } }], { division: "div5", role: "commuter", manufacturer: "mesa", family: "car", ruleset: "deluxe-1985" }).length, 1);
  assert.equal(filterSampleMaps([{ key: "m1", name: "Foundry Bowl", category: "arena", ruleset: "deluxe-1985", summary: "Oval" }], { category: "arena", ruleset: "deluxe-1985", query: "oval" }).length, 1);

  assert.throws(() => buildDriverActorData({}), RangeError);
  assert.throws(() => buildVehicleActorData({}), RangeError);
  assert.throws(() => buildBrochureJournalData({}), RangeError);
  assert.throws(() => buildSceneData({}), RangeError);
  assert.throws(() => buildSceneData({ key: "m1", name: "Bad", unmarkedGround: "sand" }), RangeError);
  assert.throws(() => buildScenarioJournalData({}), RangeError);

  const dData = buildDriverActorData(drivers[0]);
  assert.equal(dData.type, "driver");
  assert.equal(dData.system.campaign.ledgerVersion, 1);
  assert.equal(dData.system.campaign.fundsBase, 1200);
  assert.equal(dData.flags["ballistic-asphalt"].carInventory[0].vehicleKey, "v1");

  const vCycle = buildVehicleActorData({
    key: "v-cyc", name: "Cairn Sparrow",
    design: { body: "cycleLight", driverSide: "left" },
    image: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/sparrow.jpg",
    tokenImage: "systems/ballistic-asphalt/assets/cycle.svg"
  }, { stats: { acceleration: 5, topSpeed: 90, handlingClass: 1, powerCapacity: 150 } });
  assert.equal(vCycle.system.initialized, false, "uninitialized until built/tires recorded");
  assert.equal(vCycle.system.design.driverSide, "");
  assert.equal(vCycle.system.power.max, 150);

  const brochure = buildBrochureJournalData({
    key: "v1", name: "Mesa <Pocket>",
    marketing: { tagline: "Small & <tough>", highlights: ["<b>Easy</b> parking"] }
  }, {
    manufacturerName: "Mesa & Co",
    stats: { cost: Number.NaN, weight: 2210, maxLoad: 2300, topSpeed: "<script>", acceleration: 5, handlingClass: 3 }
  });
  assert.match(brochure.pages[0].text.content, /Mesa &amp; Co/);
  assert.match(brochure.pages[0].text.content, /&lt;b&gt;Easy&lt;\/b&gt;/);
  assert.doesNotMatch(brochure.pages[0].text.content, /<script>/);
  assert.doesNotMatch(brochure.pages[0].text.content, /NaN/);

  const scene = buildSceneData({
    key: "m1", name: "Foundry Bowl", category: "arena", unmarkedGround: "road",
    background: "systems/ballistic-asphalt/assets/samples/deluxe/maps/bowl.jpg",
    backgroundColor: "#111111",
    regions: [{ _id: "short", name: "R1" }, { _id: "AbCdEfGh12345678", name: "R2" }],
    walls: [{ _id: "bad-id", c: [0, 0, 100, 0] }],
    spawns: []
  });
  assert.equal(scene.background, undefined, "v14 uses levels[].background");
  assert.equal(scene.backgroundColor, undefined);
  assert.equal(scene.initialLevel, "defaultLevel0000");
  assert.equal(scene.levels[0].background.src, "systems/ballistic-asphalt/assets/samples/deluxe/maps/bowl.jpg");
  assert.equal(scene.regions[0]._id, undefined, "strips invalid short ID");
  assert.equal(scene.regions[1]._id, "AbCdEfGh12345678", "keeps valid 16-char ID");
  assert.equal(scene.walls[0]._id, undefined);

  const guide = buildScenarioJournalData({ key: "m1", name: "Foundry Bowl", summary: "Oval <bowl>.", scenario: { brief: "Survive.", objectives: ["Last car running"] } });
  assert.match(guide.pages[0].text.content, /&lt;bowl&gt;/);

  await assert.rejects(() => importSampleDriver(drivers[0], { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleVehicle({ key: "v1", name: "V", design: { body: "compact" } }, { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleMap({ key: "m1", name: "M" }, { user: { isGM: false } }), /Only the GM/);

  // Mock Foundry globals for GM import happy paths, preCreateActor art restoration, and cancelled creation.
  const prevActor = globalThis.Actor;
  const prevScene = globalThis.Scene;
  const prevJournal = globalThis.JournalEntry;
  const created = { actors: [], scenes: [], journals: [], updates: [], embedded: [], activated: false };
  try {
    globalThis.Actor = {
      async create(data) {
        if (data.name === "CANCEL") return null;
        const doc = {
          id: `actor-${created.actors.length + 1}`,
          // Simulate preCreateActor overwriting img & token src to defaults
          img: "systems/ballistic-asphalt/assets/pedestrian.svg",
          prototypeToken: { texture: { src: "systems/ballistic-asphalt/assets/vehicle.svg" } },
          async update(patch) { created.updates.push({ id: this.id, patch }); },
          async createEmbeddedDocuments(type, docs) { created.embedded.push({ id: this.id, type, count: docs.length }); }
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
          async activate() { created.activated = true; }
        };
        created.scenes.push({ data, doc });
        return doc;
      }
    };
    globalThis.JournalEntry = {
      async create(data) {
        const doc = { id: `journal-${created.journals.length + 1}`, data };
        created.journals.push(doc);
        return doc;
      }
    };

    const gm = { isGM: true };
    const vRes = await importSampleVehicle({
      key: "v1", name: "Pocket 4",
      design: { body: "subcompact" },
      image: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket.jpg",
      tokenImage: "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket-tok.jpg"
    }, { user: gm, items: [{ name: "MG" }], stats: { cost: 3590, weight: 2210, maxLoad: 2300, topSpeed: 80, acceleration: 5, handlingClass: 3 }, createBrochure: true, manufacturerName: "Mesa" });
    assert.ok(vRes.actor && vRes.journal);
    assert.equal(created.updates[0].patch.img, "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket.jpg");
    assert.equal(created.updates[0].patch["prototypeToken.texture.src"], "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/pocket-tok.jpg");

    const dRes = await importSampleDriver(drivers[0], {
      user: gm,
      includeVehicles: true,
      vehicleCatalog: {
        v1: { sample: { key: "v1", name: "Pocket 4", design: { body: "subcompact" } }, items: [] },
        t1: { sample: { key: "t1", name: "Pod-3", design: { body: "trailerMini" } }, items: [] }
      }
    });
    assert.equal(dRes.vehicles.length, 2);
    const carCrew = created.actors.find(a => a.data.name === "Pocket 4" && a.data.system.crew.length > 0);
    assert.equal(carCrew.data.system.crew[0].actorId, dRes.actor.id);
    const trailerEntry = created.actors.find(a => a.data.name === "Pod-3");
    assert.equal(trailerEntry.data.system.crew.length, 0, "trailers do not receive driver crew");

    const mRes = await importSampleMap({
      key: "m1", name: "Bowl", unmarkedGround: "road",
      regions: [{ _id: "short", name: "R1" }],
      walls: [{ c: [0, 0, 100, 0] }]
    }, { user: gm, createScenarioJournal: true, activate: true });
    assert.ok(mRes.scene && mRes.journal);
    assert.equal(created.activated, true);

    await assert.rejects(() => importSampleVehicle({ key: "x", name: "CANCEL", design: { body: "compact" } }, { user: gm }), /Failed to create/);
    await assert.rejects(() => importSampleDriver({ key: "x", name: "CANCEL" }, { user: gm }), /Failed to create/);
    await assert.rejects(() => importSampleMap({ key: "x", name: "CANCEL" }, { user: gm }), /Failed to create/);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.Scene = prevScene;
    globalThis.JournalEntry = prevJournal;
  }
});
