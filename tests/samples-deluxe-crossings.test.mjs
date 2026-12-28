// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CROSSINGS} from "../module/data/samples/deluxe/maps-crossings.mjs";
import {DELUXE_LIGHT_VEHICLE_BY_KEY} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {buildScenarioJournalData} from "../module/services/sample-library.mjs";
import {verifyDeluxeVehicle, verifyDeluxeMap} from "./support/deluxe-1985-verifier.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {lineCrossesPolygon} from "../module/rules/arena-walls.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {detectTerrainRegions, pointInPolygon} from "../module/rules/terrain.mjs";
import {sceneTerrainRegions, terrainMovementPlan, waterUnder} from "../module/rules/terrain-scene.mjs";

const [wash, creek] = CROSSINGS;
const car = {length: 1, width: 0.5, scale: 100};
const point = (x, y) => ({x: x / car.scale, y: y / car.scale});

function terrain(map) {
  assert.deepEqual(verifyDeluxeMap(map).errors, []);
  assert.equal(map.unmarkedGround, "offroad");
  const sources = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, car.scale);
  assert.deepEqual(unsupported, []);
  return {sources, regions};
}

// Run at starting speed, assuming successful control rolls and no hostile fire.
// Check the entire counter against solid Walls, even while turning.
function run(map, spawn, speed, count, bends = {}) {
  const {sources, regions} = terrain(map);
  const walls = map.walls.map(({c: [x, y, u, v], move, sight}) => {
    assert.equal(move, 20);
    assert.equal(sight, 20);
    return [point(x, y), point(u, v)];
  });
  const schedule = movementSchedule(speed, {ruleset: map.ruleset});
  assert.equal(schedule.length, 10);
  assert(schedule.some(Boolean));
  const path = [{...point(spawn.x, spawn.y), rotation: spawn.rotation}];
  const scout = verifyDeluxeVehicle(DELUXE_LIGHT_VEHICLE_BY_KEY["v-mid-recon-d25"]);
  const guide = buildScenarioJournalData(map).pages[0].text.content;
  assert.match(guide, /5 mph per turn in water, even with off-road suspension/);
  assert.match(guide, /Do not allow shots targeting tires in water/);
  let stamp = 0, wetTurns = 0;
  let currentSpeed = speed;
  while (path.length <= count) {
    const phase = stamp % schedule.length + 1;
    const turn = Math.floor(stamp / schedule.length) + 1;
    // Model the GM's Deluxe adjustment and spend acceleration before the next schedule.
    if (phase === 1 && turn > 1 && waterUnder(regions, [path.at(-1)], car).length) {
      wetTurns++;
      currentSpeed -= 5;
      currentSpeed += Math.min(5, scout.acceleration);
    }
    assert.equal(currentSpeed, speed);
    const distance = schedule[phase - 1];
    stamp++;
    if (!distance) continue;
    const angle = bends[path.length];
    const plan = planVehicleMove({
      speed: currentSpeed, body: "midsize", phase, stamp: stamp - 1, ruleset: map.ruleset,
      local: {spent: 0, maneuvered: false, phase: `drive:${turn}:${phase}`},
      geometry: {...car, pose: path.at(-1)}, conditions: {weather: "dry", bank: "flat", surface: "offroad"},
      terrainRegions: sources, unmarkedGround: map.unmarkedGround
    }, angle ? {kind: "bend", angle, distance} : {kind: "straight", distance});
    if (path.length === 1) assert.deepEqual(detectTerrainRegions(plan.path, car, regions), [], spawn.id);
    for (const pose of plan.path) {
      const footprint = counterCorners(pose);
      assert(!walls.some(([a, b]) => lineCrossesPolygon(a, b, footprint)), spawn.id);
    }
    path.push(plan.preview);
  }
  const contacts = detectTerrainRegions(path, car, regions);
  const events = terrainMovementPlan(contacts, {speed, suspension: "offroad"});
  assert.equal(events.stop, null);
  const water = events.steps.filter(s => s.code === "water-travel");
  assert.equal(water.length, 1);
  assert(wetTurns > 0, spawn.id);
  assert.equal(water[0].effect.depthFeet, map === wash ? 1 : 1.5);
  return {path, contacts, stamp};
}

test("Dry Wash scouts can scan on opposite sides of the fin and rejoin beyond the water", () => {
  assert.equal(wash.spawns.length, 2);
  for (const spawn of wash.spawns) {
    const side = spawn.id === "sun" ? -1 : 1;
    const {path, stamp} = run(wash, spawn, 40, 44, {4: 45 * side, 9: -45 * side, 31: -45 * side, 36: 45 * side});
    const scan = path.find(p => p.x >= 19);
    assert(Math.abs(scan.y - (14 + side * 5.2)) <= 1.5);
    const finish = path.find(p => p.x >= 43);
    assert(finish && finish.y >= 11 && finish.y <= 17);
    assert(stamp <= 14 * 10);
  }
  const gravel = terrain(wash).regions.filter(r => r.kind === "gravel");
  assert.equal(gravel.length, 3);
  for (const [x, y] of [[1200, 750], [2450, 1800], [3500, 1300]]) {
    assert(gravel.some(r => pointInPolygon(point(x, y), r.points)));
  }
});

test("both Timberline pairs can link on turn five and deliver on turn ten", () => {
  const {regions} = terrain(creek);
  assert.equal(creek.spawns.length, 4);
  for (const spawn of creek.spawns) {
    const {path, contacts, stamp} = run(creek, spawn, 30, 30);
    assert.deepEqual(contacts.map(hit => hit.kind), ["water"]);
    assert.deepEqual(waterUnder(regions, [path[15]], car).map(r => r.depthFeet), [1.5]);
    assert.equal(path.at(-1).y, spawn.rotation === 180 ? 33 : 3);
    assert(path.at(-1).x >= 15 && path.at(-1).x <= 21);
    assert.equal(Math.ceil(stamp / 10), 10);
  }
});

test("leaving the Timberline ford on either side stalls even off-road cars", () => {
  const {regions} = terrain(creek);
  for (const rotation of [90, 270]) {
    const path = [{x: 18, y: 18, rotation}, {x: rotation === 90 ? 24 : 12, y: 18, rotation}];
    const contacts = detectTerrainRegions(path, car, regions);
    const plan = terrainMovementPlan(contacts, {speed: 30, suspension: "offroad"});
    assert.equal(plan.stop.name, rotation === 90 ? "East pool" : "West pool");
    assert.equal(plan.steps.at(-1).code, "water-stall");
    assert.equal(plan.steps.at(-1).effect.depthFeet, 5);
  }
});

test("all four three-foot drains catch a slow car but can be crossed at starting speed", () => {
  const {regions} = terrain(creek);
  for (const y of [10, 26]) for (const x of [13.3, 22.7]) {
    const contacts = detectTerrainRegions([{x: x - 1, y, rotation: 90}, {x: x + 1, y, rotation: 90}], car, regions);
    assert.deepEqual(contacts.map(hit => hit.kind), ["ditch"]);
    assert.equal(terrainMovementPlan(contacts, {speed: 20}).steps[0].code, "ditch-fall-in");
    const fast = terrainMovementPlan(contacts, {speed: 30});
    assert.equal(fast.stop, null);
    assert.equal(fast.steps[0].difficulty, 3);
  }
});
