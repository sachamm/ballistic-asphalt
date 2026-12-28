// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {STOPS} from "../module/data/samples/deluxe/maps-stops.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {detectTerrainRegions, ditchCrossingResult} from "../module/rules/terrain.mjs";
import {sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {counterSize} from "../module/rules/vehicles.mjs";

const [mesa, oasis] = STOPS;
const body = "cabOverEngine";
const {height: length, width} = counterSize(body);
const truck = {length, width};

function terrain(map) {
  const sources = map.regions.map(r => ({id: r.name, shapes: r.shapes, terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);
  assert.deepEqual(unsupported, []);
  return {sources, regions};
}

// Replay a clean run at the stated speed, assuming successful control rolls.
// Check the whole rotating counter, including the bed behind the front inch.
function drive(map, spawn, speed, deadline, steps, bends) {
  const {sources, regions} = terrain(map);
  const {ruleset, grid: {size: scale}} = map;
  const schedule = movementSchedule(speed, {ruleset});
  const route = [{x: spawn.x / scale, y: spawn.y / scale, rotation: spawn.rotation}];
  let stamp = -1;
  for (let i = 1; i <= steps; i++) {
    do { stamp++; } while (!schedule[stamp % 10]);
    const phase = stamp % 10 + 1, turn = Math.floor(stamp / 10) + 1;
    assert(turn <= deadline);
    const move = bends[i] ? {kind: "bend", angle: bends[i], distance: 1} : {kind: "straight", distance: 1};
    const plan = planVehicleMove({
      body, speed, ruleset, phase, stamp,
      local: {phase: `drive:${turn}:${phase}`, spent: 0, maneuvered: false},
      geometry: {pose: route.at(-1), scale, ...truck},
      conditions: {weather: "dry", bank: "flat", surface: "paved"},
      terrainRegions: sources, unmarkedGround: map.unmarkedGround
    }, move);
    assert.equal(plan.ground.surface, "paved");
    route.push(plan.preview);
  }
  for (const pose of route) for (const {x, y} of counterCorners(pose, length, width)) {
    assert(x >= 0 && x <= map.width / scale && y >= 0 && y <= map.height / scale);
  }
  assert.deepEqual(detectTerrainRegions(route, truck, regions).map(hit => hit.id), [], spawn.id);
  return route;
}

test("Iron Mesa fits both haulers abreast at the double ticket and offers each a straight run", () => {
  const middle = [];
  for (const spawn of mesa.spawns) {
    const eastbound = spawn.rotation === 90;
    for (const contest of [false, true]) {
      const route = drive(mesa, spawn, 40, 14, contest ? 44 : 43, contest ? {4: -45, 9: 45} : {});
      const ticket = route.find(p => eastbound ? p.x >= 24 : p.x <= 24);
      assert(Math.abs(ticket.y - (contest ? 16 : spawn.y / 100)) < 1.2);
      if (contest) middle.push(ticket.y);
      const last = route.at(-1);
      assert(eastbound ? last.x >= 44 : last.x <= 4);
      assert(last.y > 9.6 && last.y < 22.4);
    }
  }
  assert(Math.abs(middle[0] - middle[1]) > width);
});

test("Oasis trucks pass both clockwise checks and take their assigned exits", () => {
  for (const [i, spawn] of oasis.spawns.entries()) {
    const route = drive(oasis, spawn, 30, 16, 42, {17: 45, 22: 45});
    // Rotate each run back to the north approach: east scan, south scan, west gate.
    const local = route.map(({x, y}) => {
      for (let n = 0; n < i; n++) [x, y] = [y, 42 - x];
      return {x, y};
    });
    const first = local.find(p => p.y >= 21);
    assert(first.x > 25.12 && first.x < 27.7);
    const second = local.find(p => p.x <= 21);
    assert(second.y > 25.12 && second.y < 27.7);
    const last = local.at(-1);
    assert(last.x <= 3 && last.y > 14.1 && last.y < 27.9);
  }
});

test("Oasis keeps the pedestrian recesses open and the exterior drains impassable", () => {
  const {regions} = terrain(oasis);
  const drains = regions.filter(r => r.kind === "ditch");
  assert.equal(drains.length, 8);
  for (const ditch of drains) {
    const span = axis => Math.max(...ditch.points.map(p => p[axis])) - Math.min(...ditch.points.map(p => p[axis]));
    assert(Math.abs(Math.min(span("x"), span("y")) * 15 - ditch.widthFeet) < 1e-6);
    assert.equal(ditchCrossingResult({...ditch, speed: 30}).outcome, "fall-in");
  }
  const hits = x => detectTerrainRegions([{x, y: 10.8, rotation: 270}], truck, regions).map(hit => hit.kind);
  assert.deepEqual(hits(13.4), ["bunker"]);
  assert.deepEqual(hits(11), ["fixedObstacle"]);
});
