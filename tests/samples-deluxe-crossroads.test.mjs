// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CROSSROADS} from "../module/data/samples/deluxe/maps-crossroads.mjs";
import {movementPreview} from "../module/rules/geometry.mjs";
import {sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions, evaluateTerrainContacts} from "../module/rules/terrain.mjs";
import {wallsOnLine} from "../module/rules/arena-walls.mjs";
import {breachedBuilding} from "../module/rules/buildings.mjs";

const [map] = CROSSROADS;
const sources = map.regions.map((r, i) => ({
  id: String(i), name: r.name, shapes: r.shapes, terrain: r.flags["ballistic-asphalt"].terrain
}));
const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);

test("all four couriers can collect the recording and clear their left exit", () => {
  assert.deepEqual(unsupported, []);
  const exits = {north: p => p.x > 34, east: p => p.y > 34, south: p => p.x < 2, west: p => p.y < 2};
  assert.deepEqual(map.spawns.map(s => s.id).sort(), Object.keys(exits).sort());
  for (const {id, x, y, rotation} of map.spawns) {
    const path = [{x: x / 100, y: y / 100, rotation}];
    // Check geometry independently of acceleration and handling rolls.
    for (let step = 0; step < 34; step++) {
      const move = step >= 15 && step < 18 ? {kind: "bend", angle: -30} : {kind: "straight"};
      path.push(movementPreview(path.at(-1), move));
    }
    assert(path.some(p => Math.abs(p.x - 18) < 2 && Math.abs(p.y - 18) < 2), id);
    assert(exits[id](path.at(-1)), id);
    assert.deepEqual(detectTerrainRegions(path, {}, regions), [], id);
  }
});

test("each service lane has open curb cuts and a hazardous striped curb", () => {
  for (const east of [false, true]) for (const south of [false, true]) {
    const pose = (x, y, angle) => ({
      x: east ? 36 - x : x, y: south ? 36 - y : y,
      rotation: (south ? 180 : 0) + (east === south ? angle : -angle)
    });
    const path = [pose(5.8, 16, 0), pose(5.8, 7.4, 0)];
    for (let angle = 10; angle <= 90; angle += 10) {
      const rad = angle * Math.PI / 180;
      path.push(pose(7.7 - 1.9 * Math.cos(rad), 7.4 - 1.9 * Math.sin(rad), angle));
    }
    path.push(pose(16, 5.5, 90));
    assert.deepEqual(detectTerrainRegions(path, {}, regions), []);
    const contacts = detectTerrainRegions([pose(10, 16, 0), pose(10, 14, 0)], {}, regions);
    assert.deepEqual(evaluateTerrainContacts(contacts).curbsEntered.map(c => c.hazard), [3]);
  }
});

test("twelve shops provide structural cover and collapse at the advertised breach count", () => {
  const shops = sources.filter(s => s.terrain.collapseAt);
  assert.equal(shops.length, 12);
  assert.equal(shops.filter(s => s.terrain.collapseAt === 4).length, 4);
  for (const {terrain, shapes: [shape], name} of shops) {
    const {x, y, width, height} = shape;
    const outside = {x: (x + width / 2) / 100, y: (y - 20) / 100};
    const center = {...outside, y: (y + height / 2) / 100};
    assert.equal(wallsOnLine(regions, outside, center).heavy.length, 1, name);
    assert([3, 4].includes(terrain.collapseAt));
    let state = terrain;
    for (let run = 0; run < terrain.collapseAt; run++) {
      assert.equal(state.kind, "fixedObstacle", name);
      state = breachedBuilding(state, {run});
    }
    assert.equal(state.kind, "rubble", name);
  }
});
