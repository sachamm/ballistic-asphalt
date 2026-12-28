// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {FLATS_QUARRY} from "../module/data/samples/deluxe/maps-flats-quarry.mjs";
import {edgeCrossing, edgeFromWall, traceEdgeSupport} from "../module/rules/edges.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {sceneTerrainRegions, terrainMovementPlan} from "../module/rules/terrain-scene.mjs";
import {buildScenarioJournalData} from "../module/services/sample-library.mjs";
import {detectTerrainRegions, fixedObstacleImpact} from "../module/rules/terrain.mjs";
import {verifyDeluxeMap} from "./support/deluxe-1985-verifier.mjs";

const [flats, quarry] = FLATS_QUARRY;
const size = {length: 1, width: 0.5};

function terrain(map) {
  const result = verifyDeluxeMap(map);
  assert(result.valid, result.errors.join("\n"));
  const sources = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, 100);
  assert.deepEqual(unsupported, []);
  const edges = map.walls.map((w, i) => edgeFromWall({...w, id: String(i), flag: w.flags?.["ballistic-asphalt"]?.edge}, 100)).filter(Boolean);
  return {sources, regions, edges};
}

// Exercise one car at a time at its starting speed, assuming it keeps control.
function route(map, spawn, speed, moves) {
  const {sources, regions, edges} = terrain(map);
  const schedule = movementSchedule(speed, {ruleset: map.ruleset});
  assert(schedule.slice(0, 10).some(Boolean));
  const support = {family: "car", edges, off: {}};
  let pose = {x: spawn.x / 100, y: spawn.y / 100, rotation: spawn.rotation};
  const poses = [pose], turnEnds = [];
  let stamp = -1;
  for (const move of moves) {
    do { stamp++; } while (!schedule[stamp % 10]);
    const phase = stamp % 10 + 1;
    const plan = planVehicleMove({
      speed, phase, stamp, ruleset: map.ruleset, body: "midsize",
      local: {spent: 0, maneuvered: false, phase: "drive:" + (1 + Math.floor(stamp / 10)) + ":" + phase},
      geometry: {...size, pose, scale: 100}, conditions: {weather: "dry", bank: "flat", surface: "paved"},
      support, terrainRegions: sources, unmarkedGround: map.unmarkedGround
    }, {...move, distance: 1});
    assert.equal(plan.ground.surface, "offroad");
    assert.deepEqual(traceEdgeSupport({...support, poses: plan.path, ...size}).dropped, []);
    poses.push(...plan.path.slice(1));
    pose = plan.preview;
    if (!schedule.slice(phase, 10).some(Boolean)) turnEnds.push(pose);
  }
  const contacts = detectTerrainRegions(poses, size, regions);
  return {poses, turnEnds, pose, contacts, turn: 1 + Math.floor(stamp / 10)};
}

test("Flats basalt screens block shots across all four rocks but leave the timing lanes open", () => {
  const {regions, edges} = terrain(flats);
  assert.deepEqual(edges, []);
  const rocks = regions.filter(r => r.kind === "fixedObstacle");
  assert.equal(rocks.length, 4);
  assert.equal(flats.walls.filter(w => w.move === 20).length, 24);
  for (const rock of rocks) {
    assert.equal(rock.dp, 150);
    assert.equal(rock.points.length, 6);
    for (const [i, a] of rock.points.entries()) {
      const b = rock.points[(i + 1) % rock.points.length];
      const segment = [a.x, a.y, b.x, b.y].map(n => Math.round(n * 100));
      const wall = flats.walls.find(w => w.c.every((n, j) => n === segment[j]));
      assert(wall && wall.sight === 20 && wall.move === 20 && wall.dir === 0, rock.name);
    }
  }
  // Intersect horizontal shots with both sides of each closed sight screen.
  function crossings(left, right, y) {
    return flats.walls.filter(({c: [x1, y1, x2, y2], sight}) => {
      if (!sight || (y1 > y) === (y2 > y)) return false;
      const x = x1 + (x2 - x1) * (y - y1) / (y2 - y1);
      return left < x && x < right;
    }).length;
  }
  for (const [left, right, y] of [[1050, 1775, 2000], [1700, 2300, 950]]) {
    assert.equal(crossings(left, right, y), 2);
    assert.equal(crossings(5400 - right, 5400 - left, 3000 - y), 2);
  }
  for (const y of [1300, 1500, 1700]) assert.equal(crossings(300, 5100, y), 0);
});

const straight = n => Array.from({length: n}, () => ({kind: "straight"}));

test("Flats guide distinguishes exact depletion from displacement despite shared tag removal", () => {
  const rock = terrain(flats).regions.find(r => r.kind === "fixedObstacle");
  const impact = incomingDamage => fixedObstacleImpact({collisionType: "head-on", incomingDamage, objectDp: rock.dp});
  assert.equal(impact(149).remainingDp, 1);
  assert(impact(150).destroyed && impact(151).destroyed);
  const guide = buildScenarioJournalData(flats).pages[0].text.content;
  assert.match(guide, /damage exceeds.*displace the boulder.*Region and six native Walls/);
  assert.match(guide, /exact match.*in place at zero DP.*six Walls and Region outline.*resolve further impacts by hand/);
});

test("all six rubble footprints screen ground-level shots without adding drop edges", () => {
  for (const map of [flats, quarry]) {
    const {regions} = terrain(map);
    const rubble = regions.filter(r => r.kind === "rubble");
    assert.equal(rubble.length, map === flats ? 4 : 2);
    const screens = map.walls.filter(w => w.move === 0 && w.sight === 20);
    assert.equal(screens.length, rubble.reduce((sum, r) => sum + r.points.length, 0));
    for (const {points, name} of rubble) for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % points.length];
      const c = [a.x, a.y, b.x, b.y].map(n => Math.round(n * 100));
      assert(screens.some(w => w.dir === 0 && w.c.every((v, j) => v === c[j])), name);
    }
    assert(map.scenario.tacticalNotes.some(note => note.includes("elevated sight")));
  }
});

test("Flats drivers can take the seam or bypass it, clock a speed and bank it in time", () => {
  for (const spawn of flats.spawns) for (const bypass of [false, true]) {
    const moves = straight(47);
    if (bypass) {
      for (let i = 4; i < 10; i++) moves[i] = {kind: "drift", drift: 0.25};
      for (let i = 14; i < 20; i++) moves[i] = {kind: "drift", drift: -0.25};
    }
    const {poses, pose, contacts, turn} = route(flats, spawn, 50, moves);
    assert(poses.some(p => Math.hypot(p.x - 27, p.y - 15) < 3.2));
    assert(Math.abs(pose.x - (spawn.rotation === 90 ? 51 : 3)) < 1e-6);
    assert(pose.y >= 11 && pose.y <= 19 && turn <= 11);
    if (bypass) assert.deepEqual(contacts, []);
    else {
      assert.deepEqual(contacts.map(c => c.kind), ["ditch"]);
      const fast = terrainMovementPlan(contacts, {speed: 50});
      assert.equal(fast.stop, null);
      assert.equal(fast.steps[0].difficulty, 1);
      assert.equal(terrainMovementPlan(contacts, {speed: 40}).steps[0].difficulty, 3);
      assert.equal(terrainMovementPlan(contacts, {speed: 20}).steps[0].code, "ditch-fall-in");
    }
  }
});

test("Flats wide depressions stop even the fast line, and rock and rubble contacts differ", () => {
  const {regions} = terrain(flats);
  for (const [x, y, code] of [[4, 7, "ditch-fall-in"], [11, 20, "fixed-obstacle"], [18, 1, "rubble-blocked"]]) {
    const path = [x, x + 5].map(x => ({x, y, rotation: 90}));
    const result = terrainMovementPlan(detectTerrainRegions(path, size, regions), {speed: 50});
    assert(result.stop);
    assert.equal(result.steps[0].code, code);
  }
});

test("Both Quarry doglegs can reach the loop at a scoring turn end and traverse the crest", () => {
  for (const spawn of quarry.spawns) {
    const moves = straight(45);
    moves[11] = {kind: "bend", angle: -45};
    moves[33] = {kind: "bend", angle: 45};
    const {turnEnds, pose, contacts} = route(quarry, spawn, 40, moves);
    assert.deepEqual(contacts, []);
    assert(Math.hypot(turnEnds[5].x - 24, turnEnds[5].y - 16) < 3);
    assert(spawn.rotation === 90 ? pose.x > 41 && pose.y < 10 : pose.x < 7 && pose.y > 22);
  }
});

test("Every Quarry lip points off the ridge, with actual wheel drops on both sides", () => {
  const {edges} = terrain(quarry);
  assert.equal(edges.length, 26);
  for (const edge of edges) {
    const sign = edge.height === 2 ? -1 : 1;
    assert.equal(edge.height, sign === -1 ? 2 : 3);
    const point = dy => ({x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 + dy});
    assert.equal(edgeCrossing(edge, point(-sign), point(sign)), 1);
    assert.equal(edgeCrossing(edge, point(sign), point(-sign)), -1);
  }
  for (const [rotation, y, height] of [[0, 19.3, 2], [180, 28.3, 3]]) {
    const poses = [24, y].map(y => ({x: 2, y, rotation}));
    const {drop} = traceEdgeSupport({...size, edges, poses});
    assert.equal(drop.kind, "front");
    assert.equal(edges[drop.edges[0]].height, height);
    assert.equal(traceEdgeSupport({...size, edges, poses: poses.toReversed()}).drop, null);
  }
});
