// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_MAP_BY_KEY as byKey} from "../module/data/samples/classic/maps.mjs";
import {changeSpeed, movementSchedule} from "../module/rules/movement.mjs";
import {footprintSurface} from "../module/rules/surface-footprint.mjs";
import {edgeFromWall, edgeCrossing} from "../module/rules/edges.mjs";
import {movementPreview, counterCorners, sweptPoses} from "../module/rules/geometry.mjs";
import {detectTerrainRegions, polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {sceneTerrainRegions, surfaceAtPoint} from "../module/rules/terrain-scene.mjs";
import {slopeAtPoint, slopeSpeed} from "../module/rules/slope.mjs";
import {woodsRangeModifier, holeFallCheck, holeOverlapSquares,
  brushLineEffect, ceilingAtPoint, ceilingAttackResult, pitEdgeResult, pitOverlapFraction} from "../module/rules/atlas-terrain.mjs";

function terrain(map) {
  const sources = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);
  assert.deepEqual(unsupported, []);
  return regions;
}

// Trace one-inch moves in scene grid units. Timing, control rolls and other cars
// remain encounter decisions. These checks measure clear space for a car.
function trace(map, start, angles) {
  const scale = map.grid.size;
  const poses = [{x: start.x / scale, y: start.y / scale, rotation: start.rotation}];
  for (const angle of angles) {
    const next = movementPreview(poses.at(-1), {kind: angle ? "bend" : "straight", angle});
    for (const {x, y} of counterCorners(next)) {
      assert(x > 0 && y > 0 && x * scale < map.width && y * scale < map.height, start.id);
    }
    poses.push(next);
  }
  return poses;
}

const straight = n => Array(n).fill(0);

test("Switchbank gives each lane both hairpins and three uphill gates", () => {
  const map = byKey["cm-arena-switchbank"];
  const regions = terrain(map);
  const outer = [15, 0, 15, 15, 0, 15, 0, 15, 15, 0, 15, 15, 0, 15, 0, 15, 15, 0, 15];
  const inner = [15, 15, 30, 15, 15, 15, 15, 30, 15, 15];
  for (const start of map.spawns) {
    const [right, left] = start.id === "north" ? [outer, inner] : [inner, outer];
    const poses = trace(map, start, [...straight(29), ...right, ...straight(25),
      ...left.map(angle => -angle), ...straight(23)]);
    const hits = detectTerrainRegions(poses, {}, regions);
    assert.deepEqual(hits.map(h => h.kind), ["slope", "slope", "slope"]);
    assert.equal(poses.length, 107);
    assert(poses.at(-1).x > 33 && poses.at(-1).y > 22);
  }
  for (const [y, uphill] of [[6, 90], [16, 270], [26, 90]]) {
    const slope = slopeAtPoint(regions, {x: 24, y});
    assert.equal(slopeSpeed(40, slope, uphill).speed, 35);
    assert.equal(slopeSpeed(40, slope, (uphill + 180) % 360).speed, 45);
  }
});

test("Lantern has mirrored access to all three seals and four open pit edges", () => {
  const map = byKey["cm-arena-lantern"];
  const regions = terrain(map);
  for (const start of map.spawns) {
    // Four turns at 30 mph, then 40 mph from turn five. Assume successful control rolls.
    const poses = trace(map, start, [...straight(10), 30, 30, 30, ...straight(17),
      -45, -45, -45, -45, -30, ...straight(4), 30, ...straight(4)]);
    const targets = start.id === "west" ? [6.5, 16, 25.5, 16] : [25.5, 16, 6.5, 16];
    for (const [i, turn] of [4, 6, 9, 12].entries()) {
      const step = 12 + (turn - 4) * 4;
      assert(Math.hypot(poses[step].x - 20, poses[step].y - targets[i]) <= 2.14);
    }
    assert.deepEqual(detectTerrainRegions(poses, {}, regions), []);
  }
  const pits = regions.filter(r => r.kind === "pit");
  assert.equal(pits.length, 4);
  for (const {points} of pits) {
    const edge = Math.min(...points.map(p => p.x));
    const y = Math.min(...points.map(p => p.y)) + 2;
    for (const [offset, outcome] of [[-0.51, "clear"], [0, "control-roll"], [0.01, "auto-fall"]]) {
      const overlap = pitOverlapFraction({x: edge + offset, y, rotation: 90}, {length: 1, width: 0.5}, points);
      assert.equal(pitEdgeResult(overlap).outcome, outcome);
    }
  }
});

test("Glasshouse has two scoring approaches, clear bypasses and a single-hit ceiling threshold", () => {
  const map = byKey["cm-arena-glasshouse"];
  const regions = terrain(map);
  for (const start of map.spawns) {
    const poses = trace(map, start, straight(29));
    assert.deepEqual(detectTerrainRegions(poses, {}, regions).map(hit => hit.kind), ["ceiling"]);
  }
  for (const y of [550, 2250]) {
    const aisle = trace(map, {x: 750, y, rotation: 90}, straight(25));
    assert.deepEqual(detectTerrainRegions(aisle, {}, regions), []);
  }
  const ceiling = ceilingAtPoint(regions, {x: 20, y: 14});
  assert.equal(ceilingAtPoint(regions, {x: 15, y: 14}), null);
  assert.equal(ceilingAttackResult({damage: 4, dp: ceiling.dp}).collapsed, false);
  assert.equal(ceilingAttackResult({damage: 5, dp: ceiling.dp}).collapsed, true);
});

test("Relay allows either ring order from each home, with brush screening direct fire", () => {
  const map = byKey["cm-arena-relay"];
  const regions = terrain(map);
  const obstacles = regions.filter(r => r.kind !== "brush");
  const phases = movementSchedule(30);
  const timeline = Array.from({length: 24}, (_, turn) =>
    phases.flatMap((distance, phase) => Array(distance).fill([turn + 1, phase + 1]))).flat();
  for (const start of map.spawns) for (const first of [6, 26]) {
    const home = start.x / 100;
    let car = {x: home, y: 16, rotation: start.rotation};
    let moves = 0;
    for (const [x, y] of [[22, first], [44 - home, 16], [22, 32 - first], [home, 16]]) {
      while (Math.hypot(x - car.x, y - car.y) > 2.15) {
        // Steer toward the ring with at most one 15-degree bend per inch.
        const bearing = Math.atan2(x - car.x, car.y - y) * 180 / Math.PI;
        const delta = (bearing - car.rotation + 540) % 360 - 180;
        const angle = Math.max(-15, Math.min(15, Math.round(delta / 15) * 15));
        const next = movementPreview(car, {kind: angle ? "bend" : "straight", angle});
        assert.deepEqual(detectTerrainRegions([car, next], {}, obstacles), []);
        assert(counterCorners(next).every(p => p.x > 0 && p.x < 44 && p.y > 0 && p.y < 32));
        car = next;
        assert(++moves <= 66, start.id);
      }
    }
    assert.equal(moves, 66);
    assert.deepEqual(timeline[moves - 1], [22, 5]);
  }
  assert.match(map.scenario.objectives.join(" "), /same phase are simultaneous/);
  const from = {x: 11, y: 11}, to = {x: 18.5, y: 11};
  assert.equal(brushLineEffect(from, to, regions).modifier, -4);
  assert.equal(brushLineEffect(from, to, regions, {radarOrIr: true}).modifier, 0);
  assert(brushLineEffect(from, to, regions, {laser: true, radarOrIr: true}).blocked);
});

test("Gravity Run admits a slow dock pass, a pursuit and a complete gravel stop", () => {
  const map = byKey["cm-road-gravity-run"];
  const regions = terrain(map);
  // Eastbound cars descend twice on the through route but climb in the escape bed.
  for (const [x, y, expected] of [[17, 10.4, 55], [38, 14, 55], [38, 10.4, 45]]) {
    const slope = slopeAtPoint(regions, {x, y});
    assert(slope && !slope.conflict);
    assert.equal(slopeSpeed(50, slope, 90).speed, expected);
    assert.equal(slopeSpeed(0, slope, 90).speed, 0);
  }
  const edges = map.walls.map((w, id) => edgeFromWall({
    ...w, id, flag: w.flags?.["ballistic-asphalt"]?.edge
  }, 100)).filter(Boolean);
  assert.equal(edges.length, 3);
  for (const edge of edges) {
    const x = (edge.a.x + edge.b.x) / 2, y = (edge.a.y + edge.b.y) / 2;
    assert.equal(edge.height, 2);
    assert.equal(edgeCrossing(edge, {x, y: y - 0.5}, {x, y: y + 0.5}), 1);
  }
  for (const [id, targets, finish] of [
    ["pilot", [50, 50, 50, 50, 50, 50, 45, 40, 40, 40], [10, 1]],
    ["pursuer", [50, 50, 50, 50, 50, 50, 50, 45, 40, 40, 40, 40], [11, 2]],
    ["pilot", [50, 50, 50, 50, 50, 40, 30, 20, 10, 0], null]
  ]) {
    const start = map.spawns.find(s => s.id === id);
    let car = {x: start.x / 100, y: start.y / 100, rotation: start.rotation};
    let speed = 50, step = id === "pilot" ? 0 : -6, crossing = null;
    const surface = pose => footprintSurface(regions, pose, {length: 1, width: 0.5, body: "midsize"}, "offroad");
    for (const [turn, target] of targets.entries()) {
      assert.equal(changeSpeed({speed, target, acceleration: 5, topSpeed: 100}).difficulty, 0);
      speed = target;
      for (const [phase, distance] of movementSchedule(speed).entries()) {
        if (!distance) continue;
        step++;
        const angle = !finish ? 0 : step === 14 ? 15 : step === 28 ? -15 : 0;
        const next = movementPreview(car, {kind: angle ? "bend" : "straight", angle, distance});
        for (const pose of sweptPoses(car, next, 0.05)) {
          const ground = surface(pose);
          assert(!ground.uncovered);
          assert(ground.surface === "paved" || (!finish && ground.surface === "gravel"));
        }
        car = next;
        if (car.x >= 51) {
          assert(speed <= 40 && car.y >= 12.2 && car.y <= 17);
          crossing = [turn + 1, phase + 1];
          break;
        }
      }
      if (crossing) break;
      const grade = slopeAtPoint(regions, car);
      if (grade) speed = slopeSpeed(speed, grade, car.rotation).speed;
    }
    assert.deepEqual(crossing, finish);
    if (!finish) {
      assert.equal(speed, 0);
      assert.equal(surface(car).surface, "gravel");
      assert(car.x >= 42 && car.x <= 48 && car.y >= 8.9 && car.y <= 10.7);
    }
  }
});

function checkRoad(poses, regions) {
  const hazards = regions.filter(r => r.kind === "woods" || r.kind === "hole");
  for (let i = 1; i < poses.length; i++) {
    for (const pose of sweptPoses(poses[i - 1], poses[i], 0.025)) {
      const corners = counterCorners(pose);
      for (const p of corners) assert.equal(surfaceAtPoint(regions, p).surface, "paved");
      for (const r of hazards) assert(!polygonsOverlapInterior(corners, r.points), r.name);
    }
  }
}

test("Both Cedar Cut cars can use either fork and deliver through the marked finish", () => {
  const map = byKey["cm-road-cedar-cut"];
  const regions = terrain(map);
  assert.equal(woodsRangeModifier({x: 26, y: 8}, {x: 26, y: 16}, regions), -6);
  for (const start of map.spawns) for (const bend of [-15, 15]) {
    const poses = trace(map, start, [...straight(start.id === "tail" ? 5 : 0),
      bend, ...straight(14), -bend, ...straight(4), -bend, ...straight(14), bend, ...straight(5)]);
    checkRoad(poses, regions);
    const gate = poses.find(p => p.x >= 26);
    assert(Math.abs(gate.y - (bend < 0 ? 8 : 16)) <= 1.8);
    const finish = poses.at(-1);
    assert(poses.at(-2).x < 48 && finish.x >= 48 && Math.abs(finish.y - 12) <= 1.8);
  }
});

test("Subsidence has ten full-counter falls and two clear approaches to the brass plate", () => {
  const map = byKey["cm-road-subsidence"];
  const regions = terrain(map);
  const holes = regions.filter(r => r.kind === "hole");
  assert.equal(holes.length, 10);
  for (const {points} of holes) {
    const mean = axis => points.reduce((sum, p) => sum + p[axis], 0) / points.length;
    const squares = holeOverlapSquares({x: mean("x"), y: mean("y"), rotation: 90},
      {length: 1, width: 0.5}, points);
    assert.equal(squares, 8);
    assert(holeFallCheck({squares}).fell);
  }
  for (const start of map.spawns) {
    const poses = trace(map, start, [0, -15, ...straight(3), 15, ...straight(14)]);
    checkRoad(poses, regions);
    let distance = 0, speed = 30;
    for (const target of [30, 30, 30, 30, 30, 20, 20, 10, 0]) {
      assert.equal(changeSpeed({speed, target, acceleration: 5, topSpeed: 100}).difficulty, 0);
      speed = target;
      distance += movementSchedule(speed).reduce((a, b) => a + b, 0);
    }
    assert.equal(distance, poses.length - 1);
    for (const {x, y} of counterCorners(poses.at(-1))) assert(x >= 21 && x <= 25 && y >= 9.5 && y <= 12.5);
  }
});
