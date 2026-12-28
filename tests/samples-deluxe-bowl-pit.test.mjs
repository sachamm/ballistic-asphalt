// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {BOWL_PIT} from "../module/data/samples/deluxe/maps-bowl-pit.mjs";
import {sceneTerrainRegions, rampAtPoint} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions} from "../module/rules/terrain.mjs";
import {jumpLaunch} from "../module/rules/jumping.mjs";

function terrain(map) {
  const sources = map.regions.map((r, i) => ({
    id: String(i), name: r.name, shapes: r.shapes, terrain: r.flags["ballistic-asphalt"].terrain
  }));
  const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);
  assert.deepEqual(unsupported, []);
  return regions;
}

test("Foundry Bowl keeps three lap lines clear and exposes cuts to debris and low rails", () => {
  const regions = terrain(BOWL_PIT[0]);
  const hits = path => detectTerrainRegions(path, {}, regions).map(hit => hit.kind);
  for (const radius of [7.65, 9.5, 10.8]) {
    const lap = [];
    for (let angle = -90; angle <= 270; angle += 10) {
      const rad = angle * Math.PI / 180;
      const point = x => ({x: x + radius * Math.cos(rad), y: 14 + radius * Math.sin(rad), rotation: angle + 180});
      if (angle <= 90) lap.push(point(32));
      if (angle >= 90) lap.push(point(14));
    }
    assert.deepEqual(hits([...lap, lap[0]]), []);
  }
  assert.deepEqual(hits([{x: 4.6, y: 14, rotation: 90}, {x: 41.5, y: 14, rotation: 90}]), ["debris"]);
  assert.deepEqual(hits([{x: 31, y: 4.5, rotation: 90}, {x: 36, y: 10, rotation: 135}]), ["crashBarrier"]);
});

test("Crossfire Pit leaves a ground lane and clear landings from both jump decks", () => {
  const regions = terrain(BOWL_PIT[1]);
  const hits = path => detectTerrainRegions(path, {}, regions).map(hit => hit.kind);
  assert.deepEqual(hits([{x: 5, y: 12, rotation: 90}, {x: 27, y: 12, rotation: 90}]), []);
  for (const {x, y, rotation} of BOWL_PIT[1].spawns) {
    const direction = rotation === 90 ? 1 : -1;
    const start = {x: x / 100, y: y / 100, rotation};
    const lip = {...start, x: start.x + 7 * direction};
    const {angle} = rampAtPoint(regions, lip);
    assert.equal(angle, 20);
    assert.deepEqual(hits([start, {...start, x: start.x + 21.5 * direction}]), ["ramp"]);
    for (const speed of [40, 50, 60, 70, 80]) {
      const {inches, launches} = jumpLaunch({speed, angle});
      assert(launches);
      const landing = {...lip, x: lip.x + direction * inches};
      assert(landing.x > 2.5 && landing.x < 29.5);
      assert.deepEqual(hits([landing]), []);
    }
  }
});
