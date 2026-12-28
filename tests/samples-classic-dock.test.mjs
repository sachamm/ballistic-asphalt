// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_MAP_BY_KEY} from "../module/data/samples/classic/maps.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {waterSpeed, hullChange, sailingBody} from "../module/rules/amphibious.mjs";
import {sceneTerrainRegions, waterUnder} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions, pointInPolygon} from "../module/rules/terrain.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {edgeCrossing} from "../module/rules/edges.mjs";

const map = CLASSIC_MAP_BY_KEY["cm-mil-dock"];
const terrainRegions = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
const {regions} = sceneTerrainRegions(terrainRegions, map.grid.size);
const obstacles = regions.filter(r => r.kind !== "water");
const walls = map.walls.filter(w => w.move).map(({c}) => {
  const [x, y, u, v] = c.map(value => value / map.grid.size);
  const length = Math.hypot(u - x, v - y);
  return {a: {x, y}, b: {x: u, y: v}, normal: {x: (y - v) / length, y: (u - x) / length}};
});

// Isolate navigation from combat and failed handling rolls. Stamps count phases from zero.
const routes = [
  {name: "north", retract: 85, signal: [13, 1], delivery: [23, 1]},
  {name: "south", retract: 90, signal: [14, 1], delivery: [24, 3]},
  {name: "south accelerated", retract: 71, signal: [12, 3], delivery: [19, 3]}
];
for (const start of map.spawns) for (const route of routes) {
  test("Needle Sound " + start.id + " to " + route.name + " clears both slips", () => {
    const south = route.name !== "north", sign = start.id === "west" ? 1 : -1;
    const straight = n => Array(n).fill(0);
    const angles = [0, -30, -15, ...straight(6), 15, 30, ...straight(4)].map(a => a * sign * (south ? -1 : 1));
    if (south) angles.push(...[15, 15, ...straight(7), -15, -15, -15, -15, ...straight(7), 15, 15].map(a => a * sign));
    const system = {design: {body: "luxury"}, amphibious: {water: false}};
    let pose = {x: start.x / 100, y: start.y / 100, rotation: start.rotation};
    let speed = 20, move = 0, signal, delivery;
    for (let stamp = 0; stamp < 26 * 5 && !delivery; stamp++) {
      const phase = stamp % 5 + 1, turn = Math.floor(stamp / 5) + 1;
      if (stamp === 30 || stamp === route.retract) system.amphibious = hullChange(system, {stamp, id: "dock", working: true});
      if (system.amphibious.due === stamp) system.amphibious = {water: !system.amphibious.water};
      const body = sailingBody(system);
      if (route.name === "south accelerated" && stamp === 40) {
        speed = waterSpeed({speed, target: 30, acceleration: 10, topSpeed: 80}).speed;
      }
      if (!movementSchedule(speed)[phase - 1]) continue;
      const angle = angles[move++] ?? 0;
      const geometry = {pose, width: 0.5, length: 1, scale: 100};
      const {preview, path} = planVehicleMove({
        geometry, conditions: {}, phase, speed, stamp, body, local: {spent: 0}, terrainRegions,
        unmarkedGround: map.unmarkedGround,
        positionProjection: {version: 1, kind: "integer-pixel-position", scale: 100, offsetX: 25, offsetY: 50}
      }, {kind: angle ? "bend" : "straight", angle, distance: 1});
      assert.deepEqual(detectTerrainRegions(path, {}, obstacles), []);
      for (const p of path) {
        const corners = counterCorners(p);
        for (const w of walls) {
          assert(!pointInPolygon(w.a, corners) && !pointInPolygon(w.b, corners));
          for (const [i, corner] of corners.entries()) assert.equal(edgeCrossing(w, corner, corners[(i + 1) % 4]), 0);
        }
      }
      const water = waterUnder(regions, path, geometry);
      if (water.length) assert.equal(body, "dinghy");
      if (!signal && (preview.x - 26) * sign >= 0) {
        const y = pose.y + (preview.y - pose.y) * (26 - pose.x) / (preview.x - pose.x);
        assert.equal(water[0].depthFeet, 15);
        assert(south ? y >= 25.5 && y <= 29.5 : y >= 8 && y <= 12 && speed <= 20);
        signal = [turn, phase];
      }
      if ((preview.x - (sign > 0 ? 46 : 6)) * sign >= 0) {
        assert.equal(body, "luxury");
        assert(!system.amphibious.pending && signal);
        assert(south ? preview.y >= 19 && preview.y <= 25 : preview.y >= 7 && preview.y <= 13);
        delivery = [turn, phase];
      }
      pose = preview;
    }
    assert.deepEqual(signal, route.signal);
    assert.deepEqual(delivery, route.delivery);
  });
}
