// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {OVERPASS_CANYON} from "../module/data/samples/deluxe/maps-overpass-canyon.mjs";
import {OVAL_YARD} from "../module/data/samples/deluxe/maps-oval-yard.mjs";
import {sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions, pointInPolygon} from "../module/rules/terrain.mjs";
import {edgeFromWall, edgeCrossing, traceEdgeSupport} from "../module/rules/edges.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {buildScenarioJournalData} from "../module/services/sample-library.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";

function readTerrain(map) {
  const sources = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, 100);
  assert.deepEqual(unsupported, []);
  return {sources, regions};
}

function straight(count) {
  return Array.from({length: count}, () => ({kind: "straight", distance: 1}));
}

function routes(id, canyon) {
  if (canyon) {
    // Four 45-degree bends per switchback. The chaser starts seven inches further back.
    const bend = (n, angle) => [...straight(n - 1), {kind: "bend", angle, distance: 1}];
    return [[...[id === "relay" ? 29 : 36, 4, 4, 4].flatMap(n => bend(n, 45)),
      ...[31, 5, 5, 5].flatMap(n => bend(n, -45)), ...straight(36)]];
  }
  if (!id.endsWith("wing")) return [straight(57)];
  const cut = straight(54);
  for (let i = 5; i < 14; i++) cut[i] = {kind: "drift", distance: 1, drift: -0.25};
  return [straight(54), cut];
}

for (const map of OVERPASS_CANYON) test(map.key + " drops outward and keeps all advertised routes on pavement", () => {
  const {sources, regions} = readTerrain(map);
  const canyon = map.key === "m-road-canyon-switchback";
  const edges = map.walls.map((w, i) => edgeFromWall({
    ...w, id: String(i), flag: w.flags?.["ballistic-asphalt"]?.edge
  }, 100)).filter(Boolean);
  assert.equal(edges.length, canyon ? 51 : 4);
  for (const edge of edges) {
    const point = t => ({
      x: (edge.a.x + edge.b.x) / 2 + t * edge.normal.x,
      y: (edge.a.y + edge.b.y) / 2 + t * edge.normal.y
    });
    const inside = point(-0.09), outside = point(0.09);
    assert(regions.some(r => pointInPolygon(inside, r.points)));
    assert(!regions.some(r => pointInPolygon(outside, r.points)));
    assert.equal(edgeCrossing(edge, inside, outside), 1);
    assert.equal(edgeCrossing(edge, outside, inside), -1);
  }
  const speed = canyon ? 40 : 50;
  const schedule = movementSchedule(speed, {ruleset: map.ruleset});
  assert(schedule.slice(0, 10).some(Boolean));
  const fixed = regions.filter(r => r.kind === "fixedObstacle");
  for (const s of map.spawns) for (const moves of routes(s.id, canyon)) {
    let pose = {x: s.x / 100, y: s.y / 100, rotation: s.rotation};
    let stamp = -1;
    for (const move of moves) {
      do { stamp++; } while (!schedule[stamp % 10]);
      const phase = stamp % 10 + 1;
      const support = {family: "car", edges, off: {}};
      const plan = planVehicleMove({
        speed, body: "midsize", phase, stamp, ruleset: map.ruleset,
        local: {spent: 0, maneuvered: false, phase: "drive:" + (1 + Math.floor(stamp / 10)) + ":" + phase},
        geometry: {pose, length: 1, width: 0.5, scale: 100},
        conditions: {weather: "dry", bank: "flat", surface: "paved"},
        support, terrainRegions: sources, unmarkedGround: map.unmarkedGround
      }, move);
      assert.equal(plan.ground?.surface, "paved", s.id);
      assert.deepEqual(detectTerrainRegions(plan.path, {}, fixed), [], s.id);
      assert.equal(traceEdgeSupport({...support, poses: plan.path, length: 1, width: 0.5}).dropped.length, 0);
      pose = plan.preview;
    }
    if (canyon) assert(pose.x >= 43 && pose.y > 27 && pose.y < 31);
    else assert(s.rotation === 90 ? pose.x >= 61 : pose.x <= 3);
  }
});

test("both starting directions offer a ramp bypass on the oval and a clear outside lane in the yard", () => {
  const [oval, yard] = OVAL_YARD;
  function lap(bottom) {
    const radius = (bottom - 360) / 2, center = bottom - radius;
    const path = [[2800, 360, 90]];
    for (const half of [0, 1]) for (let i = 0; i <= 36; i++) {
      const a = (half + i / 36) * Math.PI;
      path.push([(half ? 1600 : 4000) + radius * Math.sin(a), center - radius * Math.cos(a), 90 + half * 180 + i * 5]);
    }
    return [...path, path[0]];
  }
  for (const flip of [false, true]) {
    function contacts(map, points) {
      const path = points.map(([x, y, rotation]) => ({
        x: (flip ? map.width - x : x) / 100, y: (flip ? map.height - y : y) / 100,
        rotation: (rotation + (flip ? 180 : 0)) % 360
      }));
      return detectTerrainRegions(path, {}, readTerrain(map).regions).map(hit => hit.kind);
    }
    assert.deepEqual(contacts(oval, lap(2420)), ["ramp"]);
    assert.deepEqual(contacts(oval, lap(2530)), []);
    assert.deepEqual(contacts(yard, [[400,1500,90],[510,1390,0],[510,480,0],[680,310,90],
      [3520,310,90],[3690,480,180],[3690,1390,180],[3800,1500,90]]), []);
    assert.deepEqual(contacts(yard, [[400,1500,90],[3800,1500,90]]), ["debris","fixedObstacle","debris"]);
  }
});

test("Overpass simultaneous scans retain both departing wings' armor for the tiebreak", () => {
  const map = OVERPASS_CANYON[0];
  const schedule = movementSchedule(50, {ruleset: map.ruleset});
  // Eleven complete turns and the first phase of turn twelve at starting speed.
  const before = 11 * schedule.reduce((sum, distance) => sum + distance, 0);
  const finish = before + schedule[0];
  assert.equal(finish, 56);
  assert.equal(map.spawns.length, 4);
  for (const {id, x, rotation} of map.spawns) {
    const east = rotation === 90;
    const center = inches => x + (east ? 1 : -1) * inches * map.grid.size;
    if (id.endsWith("mail")) {
      assert.equal(center(finish), east ? 6100 : 300);
    } else {
      const end = east ? map.width : 0;
      assert(Math.abs(center(before) - end) > map.grid.size / 2);
      assert.equal(center(finish), end);
    }
  }
  // The GM adjudicates this scenario from the imported journal.
  const guide = buildScenarioJournalData(map).pages[0].text.content;
  assert.match(guide, /reaches or passes.*eastbound x 6100, westbound x 300/);
  assert.match(guide, /same-phase scans.*mail cars, then the wings/);
  assert.match(guide, /retires safely.*exterior armor at exit for ties.*cannot return or fire/);
  assert.match(guide, /lost overboard counts as zero/);
});
