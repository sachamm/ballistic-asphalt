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

test("canonical Round 1 Deluxe roster covers 25 drivers, 49 vehicles across all 9 families & 11 divisions, and 16 maps", () => {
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
  }
  assert.equal(DELUXE_MAP_ROSTER.length, 16);
  assert.equal(new Set(DELUXE_MAP_KEYS).size, 16);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "arena").length, 4);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "road").length, 3);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "truckStop").length, 2);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "military").length, 3);
  assert.equal(DELUXE_MAP_ROSTER.filter(m => m.category === "offroad").length, 4);

  assert.equal(divisionForCost(5000), "div5");
  assert.equal(divisionForCost(5001), "div10");
  assert.equal(divisionForCost(100000), "div100");
  assert.equal(divisionForCost(100001), "unlimited");
});

test("deluxe-1985-verifier enforces Deluxe construction math, HC cap, and disallowed options", () => {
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

  // Disallowed sedan, car5, metal armor, smartLink, rollCage
  const bad = deluxeConstruction({
    design: { body: "sedan", plant: "car5" }
  });
  assert.equal(bad.valid, false);
  const badCar = deluxeConstruction({
    design: { body: "compact", suspension: "heavy", plant: "car5", tire: "steelbelt", streamlined: true },
    armor: { front: 10 },
    metal: { front: 2 },
    items: [{ preset: "smartLink" }, { preset: "rollCage" }]
  });
  assert.equal(badCar.valid, false);
  assert(badCar.errors.some(e => e.includes("car5")));
  assert(badCar.errors.some(e => e.includes("streamlined")));
  assert(badCar.errors.some(e => e.includes("Metal armor")));
  assert(badCar.errors.some(e => e.includes("smartLink")));
  assert(badCar.errors.some(e => e.includes("rollCage")));

  // Legal Deluxe reefer trailer math: 25' van ($1600, 3300 lb, 11900 load, 46 sp) -> reefer $2880, 3795 lb, 10710 load, 41 sp
  const reefer = deluxeConstruction({
    design: { body: "trailer25Van", chassis: "standard", tire: "resistant", trailerConversion: "reefer" },
    armor: { front: 10, rear: 10, left: 5, leftBack: 5, right: 5, rightBack: 5, top: 2, topBack: 2, underbody: 2, underbodyBack: 2 }
  });
  assert.equal(reefer.valid, true, reefer.errors.join("; "));
  assert.equal(reefer.spaces, 41);
  assert.equal(reefer.maxLoad, 10710);
});

test("deluxe-1985-verifier enforces 10 core skills, flat 10-pt career math, GE limit, and map checks", () => {
  const known = new Set(["v-sub-commuter-d5"]);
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

  const badSkill = verifyDeluxeDriver({
    key: "d-bad",
    name: "Bad Driver",
    tier: "rookie",
    primarySkill: "driving",
    driving: 0,
    gunnery: 0,
    mechanic: -1,
    campaign: { prestige: 0, skills: [{ key: "streetwise", level: 0 }] },
    backstory: "Short",
    carInventory: [{ vehicleKey: "missing" }]
  }, { knownVehicleKeys: known });
  assert.equal(badSkill.valid, false);
  assert(badSkill.errors.some(e => e.includes("streetwise")));
  assert(badSkill.errors.some(e => e.includes("missing")));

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
  assert.equal(okMap.regionCount, 4, "collapsible building expands to 4 individual wall regions");
  assert.equal(okMap.wallCount, 1);

  const badMap = verifyDeluxeMap({
    key: "m-bad",
    name: "Bad Map",
    width: 1600,
    height: 1200,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    regions: [
      { _id: "r1", name: "Woods", shapes: [{ type: "rectangle", x: 0, y: 0, width: 200, height: 200 }], flags: { "ballistic-asphalt": { terrain: { kind: "woods" } } } }
    ],
    walls: [],
    spawns: [{ id: "a", x: 100, y: 100 }]
  });
  assert.equal(badMap.valid, false);
  assert(badMap.errors.some(e => e.includes("non-Deluxe terrain kind")));
});

test("sample-library filters and pure Foundry payload builders work and gate GM imports", async () => {
  const drivers = [
    { key: "d1", name: "Nadia Okafor", tier: "rookie", ruleset: "deluxe-1985", primarySkill: "driving", driving: 0, gunnery: 0, mechanic: -1, backstory: "Rookie.", carInventory: [{ vehicleKey: "v1" }] },
    { key: "d2", name: "Darius Cole", tier: "pro", ruleset: "deluxe-1985", primarySkill: "trucker", driving: 0, gunnery: 1, mechanic: 0, backstory: "Freight.", carInventory: [{ vehicleKey: "v2" }] }
  ];
  assert.equal(filterSampleDrivers(drivers, { tier: "pro" }).length, 1);
  assert.equal(filterSampleVehicles([{ key: "v1", name: "Pocket 4", family: "car", division: "div5", role: "commuter", manufacturer: "mesa", design: { body: "subcompact" } }], { division: "div5", role: "commuter" }).length, 1);
  assert.equal(filterSampleMaps([{ key: "m1", name: "Foundry Bowl", category: "arena", ruleset: "deluxe-1985" }], { category: "arena" }).length, 1);

  const dData = buildDriverActorData(drivers[0]);
  assert.equal(dData.type, "driver");
  assert.equal(dData.system.campaign.ledgerVersion, 1);
  assert.equal(dData.flags["ballistic-asphalt"].carInventory[0].vehicleKey, "v1");

  const vData = buildVehicleActorData({
    key: "v1", name: "Mesa Pocket 4", division: "div5", manufacturer: "mesa", role: "commuter",
    design: { body: "subcompact", chassis: "standard", suspension: "heavy", plant: "car1", tire: "reinforced", wheels: 4 },
    armor: { front: 12, rear: 8, left: 7, right: 7, top: 3, underbody: 3 },
    marketing: { headline: "City commute", tagline: "Small hull, real grit", brochureCopy: "Built for rough streets." }
  }, { stats: { acceleration: 5, topSpeed: 80, handlingClass: 3, powerUnits: 200, cost: 3590, weight: 2260, maxLoad: 2300 } });
  assert.equal(vData.type, "vehicle");
  assert.equal(vData.system.initialized, true);
  assert.equal(vData.system.armor.front.max, 12);

  const brochure = buildBrochureJournalData({ key: "v1", name: "Mesa Pocket 4", marketing: { tagline: "Small & tough", highlights: ["Easy parking"] } }, { manufacturerName: "Mesa Fabrication" });
  assert.match(brochure.pages[0].text.content, /Mesa Fabrication/);

  const scene = buildSceneData({ key: "m1", name: "Foundry Bowl", category: "arena", unmarkedGround: "road", regions: [], walls: [], spawns: [] });
  assert.equal(scene.grid.distance, 15);
  assert.equal(scene.flags["ballistic-asphalt"].unmarkedGround, "road");

  const guide = buildScenarioJournalData({ key: "m1", name: "Foundry Bowl", summary: "Oval bowl.", scenario: { brief: "Survive.", objectives: ["Last car running"] } });
  assert.match(guide.pages[0].text.content, /Last car running/);

  await assert.rejects(() => importSampleDriver(drivers[0], { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleVehicle({ key: "v1", name: "V", design: { body: "compact" } }, { user: { isGM: false } }), /Only the GM/);
  await assert.rejects(() => importSampleMap({ key: "m1", name: "M" }, { user: { isGM: false } }), /Only the GM/);
});
