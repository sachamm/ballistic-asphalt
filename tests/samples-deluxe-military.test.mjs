// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {MILITARY} from "../module/data/samples/deluxe/maps-military.mjs";
import {verifyDeluxeMap} from "./support/deluxe-1985-verifier.mjs";
import {sceneTerrainRegions, rampAtPoint} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions} from "../module/rules/terrain.mjs";
import {wallsOnLine} from "../module/rules/arena-walls.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {jumpLaunch} from "../module/rules/jumping.mjs";

const [fort, depot, pool] = MILITARY;

function terrain(map) {
  const sources = map.regions.map((r, i) => ({
    id: String(i), name: r.name, shapes: r.shapes, terrain: r.flags["ballistic-asphalt"].terrain
  }));
  const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);
  assert.deepEqual(unsupported, []);
  return {sources, regions};
}

// Run one car at a time on an intact base. Bend numbers count moving inches,
// while scoring and deadlines use the Deluxe phase schedule.
function drive(map, spawn, speed, turns, bends, goal) {
  const {sources, regions} = terrain(map);
  const schedule = movementSchedule(speed, {ruleset: map.ruleset});
  const path = [{x: spawn.x / 100, y: spawn.y / 100, rotation: spawn.rotation}];
  for (let stamp = 0; stamp < turns * schedule.length; stamp++) {
    const phase = stamp % schedule.length + 1;
    const turn = Math.floor(stamp / schedule.length) + 1;
    const distance = schedule[phase - 1];
    if (!distance) continue;
    const angle = bends[path.length];
    const plan = planVehicleMove({
      speed, body: "midsize", turn, phase, stamp, ruleset: map.ruleset,
      local: {spent: 0, maneuvered: false, phase: `drive:${turn}:${phase}`},
      geometry: {pose: path.at(-1), length: 1, width: 0.5, scale: 100},
      conditions: {weather: "dry", bank: "flat", surface: "paved"},
      terrainRegions: sources, unmarkedGround: map.unmarkedGround
    }, angle ? {kind: "bend", angle, distance} : {kind: "straight", distance});
    assert.deepEqual(detectTerrainRegions(plan.path, {}, regions), [], spawn.id + " move " + path.length);
    path.push(plan.preview);
    if (goal(plan.preview, phase, schedule)) return path;
  }
  assert.fail(spawn.id + " missed deadline");
}

test("military bases admit Deluxe tags and align native movement and sight with cover", () => {
  assert.deepEqual(MILITARY.map(m => m.key), ["m-mil-fort-redoubt", "m-mil-heliport-depot", "m-mil-proving-grounds"]);
  for (const map of MILITARY) {
    const result = verifyDeluxeMap(map);
    assert(result.valid, result.errors.join("\n"));
    assert.equal(map.category, "military");
    assert.equal(map.ruleset, "deluxe-1985");
    assert.deepEqual(map.spawns.map(s => s.id), ["west", "east"]);
    const {regions} = terrain(map);
    const solids = regions.filter(r => r.kind !== "ramp");
    assert.equal(map.walls.length, 4 * solids.length - (map === fort ? 2 : 0));
    for (const wall of map.walls) {
      const [a, b, c, d] = wall.c;
      const match = map.regions.find(({shapes: [{x, y, width, height}]}) =>
        (a === c && (a === x || a === x + width) && Math.min(b, d) === y && Math.abs(b - d) === height) ||
        (b === d && (b === y || b === y + height) && Math.min(a, c) === x && Math.abs(a - c) === width));
      assert(match, "Unmatched wall " + wall.c);
      const {kind} = match.flags["ballistic-asphalt"].terrain;
      assert.equal(wall.move, 20);
      assert.notEqual(kind, "ramp");
      assert.equal(wall.sight, kind === "crashBarrier" ? 0 : 20);
    }
  }
});

test("both patrols can scan, clear the median and switch lanes before lockdown", () => {
  for (const spawn of fort.spawns) {
    const eastbound = spawn.id === "west";
    const path = drive(fort, spawn, 40, 13, {31: 45, 39: -45}, p => eastbound ? p.x >= 41 : p.x <= 5);
    assert(path.some(p => Math.abs(p.x - 23) < 0.01 && p.y === (eastbound ? 11 : 17)));
    assert(Math.abs(path.at(-1).y - (eastbound ? 17 : 11)) < 1.5);
  }
  const {regions} = terrain(fort);
  assert.equal(wallsOnLine(regions, {x: 23, y: 11}, {x: 23, y: 17}).heavy.length, 1);
  assert.equal(wallsOnLine(regions, {x: 16, y: 11}, {x: 16, y: 17}).heavy.length, 0);
});

test("both cars can raid either side of the fuel bunker and the perimeter road stays open", () => {
  for (const spawn of depot.spawns) {
    const away = spawn.id === "west" ? 32.3 : 11.7;
    for (const a of [-45, 45]) {
      const path = drive(depot, spawn, 30, 12, {10: a, 18: -a, 24: -a, 32: a},
        (p, phase, schedule) => !schedule.slice(phase).some(Boolean) && Math.hypot(p.x - away, p.y - 16) < 3);
      assert(path.some(p => Math.hypot(p.x - (44 - away), p.y - 16) < 3));
    }
  }
  const {regions} = terrain(depot);
  const loop = [[3, 3, 90], [41, 3, 180], [41, 29, 270], [3, 29, 0], [3, 3, 90]];
  assert.deepEqual(detectTerrainRegions(loop.map(([x, y, rotation]) => ({x, y, rotation})), {}, regions), []);
  assert.deepEqual(wallsOnLine(regions, {x: 11.7, y: 16}, {x: 32.3, y: 16}).heavy.map(w => w.name), ["Fuel bunker"]);
});

test("both prototypes can take the yard bonus or launch and land in their own live lane", () => {
  const {regions} = terrain(pool);
  const runs = [];
  for (const spawn of pool.spawns) {
    const west = spawn.id === "west";
    const bends = west ? {2: -45, 14: 45, 31: 45, 40: -45} : {2: 45, 18: -45, 33: -45, 39: 45};
    const path = drive(pool, spawn, 40, 16, bends, p => west ? p.x >= 44 : p.x <= 4);
    assert.equal(path.length - 1, 47);
    runs.push(path);
    assert(path.some(p => Math.abs(p.x - 24) < 0.5 && p.y > 10 && p.y < 14));
    assert(path.at(-1).y > 18 && path.at(-1).y < 28);

    const start = {x: spawn.x / 100, y: spawn.y / 100, rotation: spawn.rotation};
    const lip = {...start, x: west ? 13 : 35};
    const finish = {...start, x: west ? 44 : 4};
    assert.deepEqual(detectTerrainRegions([start, finish], {}, regions).map(r => r.kind), ["ramp"]);
    assert.deepEqual(detectTerrainRegions([start, {...start, x: west ? 4 : 44}], {}, regions), []);
    const {angle} = rampAtPoint(regions, lip);
    assert.equal(angle, 20);
    for (const speed of [40, 50, 60, 70, 80]) {
      const {launches, inches} = jumpLaunch({speed, angle});
      assert(launches);
      const landing = {...lip, x: lip.x + (west ? inches : -inches)};
      assert(landing.x > 13 && landing.x < 35);
      assert.deepEqual(detectTerrainRegions([landing, finish], {}, regions), []);
    }
  }
  // Test each movement order against the other car before and after its move.
  for (const [moving, other] of [runs, runs.toReversed()]) {
    for (let i = 1; i < moving.length; i++) {
      for (const pose of [other[i - 1], other[i]]) {
        const occupied = {kind: "fixedObstacle", points: counterCorners(pose)};
        assert.deepEqual(detectTerrainRegions(moving.slice(i - 1, i + 1), {}, [occupied]), [], "move " + i);
      }
    }
  }
});
