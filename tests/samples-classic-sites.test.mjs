// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_MAP_BY_KEY as maps} from "../module/data/samples/classic/maps.mjs";
import {movementPreview, counterCorners, counterPoint, sweptPoses} from "../module/rules/geometry.mjs";
import {movementSchedule, changeSpeed, maneuverDifficulty} from "../module/rules/movement.mjs";
import {sceneTerrainRegions, waterUnder} from "../module/rules/terrain-scene.mjs";
import {pointInPolygon, polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {edgeCrossing} from "../module/rules/edges.mjs";
import {boatBendPose, boatGroundingCheck, boatManeuverLimit} from "../module/rules/boats.mjs";
import {hoverManeuverLimit} from "../module/rules/hovercraft.mjs";

const repeat = (count, value = 0) => Array(count).fill(value);
const start = s => ({x: s.x / 100, y: s.y / 100, rotation: s.rotation});
const offset = (pose, distance) => ({...pose, ...counterPoint(pose, distance)});

// Solo paths assume successful handling checks. Coordinates below use tabletop inches.
function course(map) {
  const sources = map.regions.map((r, i) => ({...r, id: String(i), terrain: r.flags["ballistic-asphalt"].terrain}));
  const {regions, unsupported} = sceneTerrainRegions(sources, 100);
  assert.deepEqual(unsupported, []);
  const walls = map.walls.filter(w => w.move).map(w => {
    const [x, y, u, v] = w.c.map(n => n / 100);
    const length = Math.hypot(u - x, v - y);
    return {a: {x, y}, b: {x: u, y: v}, normal: {x: (y - v) / length, y: (u - x) / length}};
  });
  function travel(from, to, speed) {
    for (const pose of sweptPoses(from, to, 0.04)) {
      const corners = counterCorners(pose);
      for (const p of corners) {
        assert(p.x > 0 && p.y > 0 && p.x * 100 < map.width && p.y * 100 < map.height, map.key);
        if (map.key === "cm-off-tide") assert(regions.some(r => pointInPolygon(p, r.points)));
      }
      for (const wall of walls) {
        assert(!pointInPolygon(wall.a, corners) && !pointInPolygon(wall.b, corners));
        corners.forEach((p, i) => assert.equal(edgeCrossing(wall, p, corners[(i + 1) % 4]), 0, map.key));
      }
      for (const r of regions) {
        if (!polygonsOverlapInterior(r.points, corners)) continue;
        if (r.kind === "woods") assert(speed <= 20);
        else assert(["paved", "water"].includes(r.kind), r.name);
      }
    }
    return to;
  }
  return {regions, travel};
}

function drive(map, spawn, speeds, bends) {
  const {travel} = course(map);
  const path = [start(spawn)], ends = [];
  let speed = speeds[0];
  for (const target of speeds) {
    assert.equal(changeSpeed({speed, target, acceleration: 10, topSpeed: 100}).difficulty, 0);
    speed = target;
    for (const distance of movementSchedule(speed)) {
      if (!distance) continue;
      const angle = bends[path.length] ?? 0, prev = path.at(-1);
      path.push(travel(prev, movementPreview(prev, {kind: angle ? "bend" : "straight", angle, distance}), speed));
    }
    ends.push(path.at(-1));
  }
  return {path, ends};
}

function crossing(path, axis, line) {
  const i = path.findIndex((p, n) => n && (path[n - 1][axis] - line) * (p[axis] - line) <= 0);
  assert(i > 0);
  const a = path[i - 1], b = path[i], other = axis === "x" ? "y" : "x";
  return a[other] + (b[other] - a[other]) * (line - a[axis]) / (b[axis] - a[axis]);
}

test("Cinder Vault arms both lanes and permits a full stop inside the rival terminal", () => {
  const map = maps["cm-mil-cinder-vault"];
  for (const spawn of map.spawns) for (const d of [-15, 15]) {
    for (const [speeds, bends] of [
      [[...repeat(9, 40), 30, 20, 10, 0], [0, -d, -d, ...repeat(8), ...repeat(5, d), ...repeat(11), ...repeat(5, -d)]],
      [[...repeat(8, 40), 30, 20, 20, 10, 0], [0, -d, -d, ...repeat(8), d, d, 0, 0, d, ...repeat(5), -d, -d, ...repeat(5), d, d, d]]
    ]) {
      const {path, ends} = drive(map, spawn, speeds, [0, ...bends]);
      assert(Math.abs(crossing(path, "x", 23) - 15) <= 4);
      for (const p of counterCorners(ends[12])) {
        assert(Math.abs(p.x - (spawn.id === "west" ? 41 : 5)) <= 3 && Math.abs(p.y - 15) <= 2.5);
      }
    }
  }
});

test("Pineglass permits two consecutive cable readings via open ground or woods", () => {
  const map = maps["cm-mil-pineglass"];
  for (const spawn of map.spawns) for (const d of [-15, 15]) {
    for (const [turns, bends] of [
      [8, [d, d, d, ...repeat(9), -d, -d, -d]],
      [9, [...repeat(6), d, d, d, d, ...repeat(6), -d, -d, -d, -d]]
    ]) {
      const {ends} = drive(map, spawn, [...repeat(turns, 20), 10, 0], [0, ...bends]);
      assert([9, 27].some(x => ends.slice(-2).every(p => Math.hypot(p.x - x, p.y - 18) <= 2.6)));
    }
  }
});

const mirror = (moves, sign) => Object.fromEntries(Object.entries(moves).map(([n, a]) => [n, a * sign]));

test("Cinder Bloom permits matching or opposite gates from either start", () => {
  const map = maps["cm-off-cinder"];
  for (const [i, spawn] of map.spawns.entries()) for (const route of ["standard", "premium", "accelerated"]) {
    const premium = route !== "standard";
    const moves = premium ? {9: 15, 10: 15, 26: -15, 27: -15}
      : {6: -15, 8: -15, 17: 15, 18: 15, 22: 15, 23: 15, 32: -15, 33: -15};
    const speeds = route === "accelerated" ? [30, 30, 30, 40, 50, 50, 40, 30, 40, 50]
      : premium ? repeat(13, 30) : [30, ...repeat(9, 40)];
    const {path} = drive(map, spawn, speeds, mirror(moves, i ? -1 : 1));
    const timing = speeds.flatMap((speed, turn) => movementSchedule(speed).flatMap((distance, phase) =>
      Array(distance).fill({speed, turn: turn + 1, phase: phase + 1})));
    const atLine = y => timing[path.findIndex(p => p.y <= y) - 1];
    const gates = [31.5, 12.5].map(y => {
      if (premium) assert(atLine(y).speed <= 30);
      return crossing(path, "y", y);
    });
    if (route !== "premium") {
      const {turn, phase} = atLine(4);
      assert.deepEqual([turn, phase], [10, 5]);
    }
    assert(gates.every(x => (x >= 8 && x <= 13) || (x >= 19 && x <= 24)));
    assert.equal((gates[0] < 16) !== (gates[1] < 16), premium);
    assert(Math.abs(crossing(path, "y", 4) - 16) <= 9);
  }
});

test("Seedfall supports two turn-end readings and escape on either loop", () => {
  const map = maps["cm-off-seedfall"];
  for (const sign of [-1, 1]) for (const open of [true, false]) {
    const moves = open ? {12: -30, 13: -30, 21: 30, 22: 30, 23: -15, 24: -15, 30: 15, 31: 15, 35: 30, 41: -30}
      : {2: -15, 4: -15, 17: 15, 19: 15};
    const speeds = open ? repeat(15, 30) : [30, 30, ...repeat(17, 20)];
    const {path, ends} = drive(map, map.spawns[0], speeds, mirror(moves, sign));
    const y = sign === 1 ? 7 : 23;
    const onPlate = p => Math.abs(p.x - 23) <= 2.5 && Math.abs(p.y - y) <= 2.5;
    assert(ends.some((p, i) => i && onPlate(p) && onPlate(ends[i - 1])));
    assert(Math.abs(crossing(path, "x", 41.5) - (sign === 1 ? 7.5 : 22.5)) <= 3.5);
  }
});

test("Tideglass deep bypass trades four inches for avoiding the soft sill", () => {
  const map = maps["cm-off-tide"], {regions, travel} = course(map);
  for (const r of regions) {
    const result = boatGroundingCheck({body: "speedboat", waterDepth: r.depthFeet / 15, speed: 40, bottom: "soft", jetDrive: false});
    assert.equal(result.hazard, r.depthFeet === 15 ? 0 : 2);
  }
  for (const [i, spawn] of map.spawns.entries()) for (const bypass of [true, false]) {
    const d = i ? 30 : -30;
    const moves = bypass ? [0, d, ...repeat(11), -d, ...repeat(17), -d, ...repeat(11), d, ...repeat(3)]
      : [0, 0, ...repeat(6, "drift"), ...repeat(34)];
    let pose = start(spawn), steps = 0;
    const hits = new Set();
    for (const move of moves) {
      const kind = move === "drift" ? "drift" : move ? "bend" : "straight";
      const cmd = {kind, angle: kind === "bend" ? move : 0, drift: kind === "drift" ? -Math.sign(d) * 0.25 : 0, distance: 1, speed: 40};
      assert(boatManeuverLimit("speedboat", kind, maneuverDifficulty(cmd)).allowed);
      if (kind === "bend") {
        pose = travel(pose, boatBendPose(pose, {angle: move, distance: 0}));
        cmd.kind = "straight";
      }
      const next = movementPreview(pose, cmd);
      for (const r of waterUnder(regions, sweptPoses(pose, next), {length: 1, width: 0.5})) hits.add(r.name);
      pose = travel(pose, next);
      steps++;
      if (pose.x >= 44) break;
    }
    assert(pose.x >= 44 && pose.y >= 10 && pose.y <= 18);
    assert.equal(steps, bypass ? 45 : 41);
    assert.equal(hits.has("Soft sill"), !bypass);
  }
});

test("Reedlight hover pilots can win via the hub or go directly to either flank", () => {
  const map = maps["cm-off-reed"], {regions, travel} = course(map);
  const bearings = {North: [180], South: [0], West: [90], East: [270], Hub: [90, 270]};
  for (const [i, spawn] of map.spawns.entries()) for (const side of [-1, 1]) for (const viaHub of [true, false]) {
    let p = start(spawn), heading = p.rotation;
    const tagged = new Map();
    // Rotate onto the hub, realign, then round the far end of the filter in two quarter turns.
    const bends = viaHub ? [20, 21, 22, 29, 30, 31] : [6, 7];
    const reverseBends = viaHub ? [] : [18, 19];
    const rotations = viaHub ? {14: 90, 15: -90, 36: 90} : {20: -90};
    for (let n = 1; n <= (viaHub ? 36 : 21); n++) {
      const angle = side * 30 * (bends.includes(n) ? 1 : reverseBends.includes(n) ? -1 : 0);
      const rotate = side * (rotations[n] ?? 0);
      const kind = angle ? "bend" : rotate ? "rotate" : "straight";
      const difficulty = rotate ? 2 : maneuverDifficulty({speed: 30, kind, angle});
      assert(hoverManeuverLimit("hoverSmall", kind, difficulty, {flushBend: !!angle}).allowed);
      if (angle) {
        // Bend the velocity arrow, keeping the bow against its rear.
        assert.equal(heading, p.rotation);
        const arrow = travel(p, offset(p, 1));
        p = travel(arrow, offset(movementPreview(arrow, {kind, angle}), -1));
        heading = p.rotation;
      } else {
        if (rotate) p = travel(p, {...p, rotation: (p.rotation + rotate + 360) % 360});
        p = travel(p, {...offset({...p, rotation: heading}, 1), rotation: p.rotation});
      }
      for (const r of regions) {
        if (!tagged.has(r.name) && pointInPolygon(p, r.points) && bearings[r.name].includes(p.rotation)) tagged.set(r.name, n);
      }
    }
    assert.equal(tagged.get(i ? "South" : "North"), 5);
    const flank = side * (i ? -1 : 1) > 0 ? "West" : "East";
    if (viaHub) {
      assert.equal(tagged.get("Hub"), 14);
      assert.equal(tagged.get(flank), 36);
      assert.equal(tagged.size, 3);
    } else assert(tagged.has(flank));
  }
});

test("Emberline admits each scanner after opening and a return to the finish lane", () => {
  const map = maps["cm-stop-emberline"];
  for (const spawn of map.spawns) for (const side of [-1, 0, 1]) {
    const near = side === (spawn.id === "north" ? -1 : 1);
    const d = side * (near ? 30 : 45), gap = near ? 11 : 10;
    const bends = side ? [0, d, ...repeat(gap), -d, ...repeat(near ? 18 : 21), -d, ...repeat(gap), d] : [];
    const finish = !side ? 43 : near ? 46 : 49;
    const {path} = drive(map, spawn, repeat(Math.ceil(finish / 3), 30), bends);
    assert(Math.abs(crossing(path, "x", 25) - (15 + side * 7)) <= 1.6);
    // At T7 P5 a direct hit interrupts the middle approach but leaves both detours open.
    assert.equal(Math.hypot(path[21].x - 25, path[21].y - 15) <= 3, side === 0);
    if (!side) {
      assert(path[21].x < 25 && path[22].x >= 25);
      // Take a direct-hit lockout on turn seven, then scan on the first move of turn nine.
      const delayed = drive(map, spawn, [...repeat(5, 30), ...repeat(3, 20), ...repeat(8, 30)], []);
      assert(Math.hypot(delayed.ends[6].x - 25, delayed.ends[6].y - 15) <= 3);
      assert(delayed.ends[7].x < 25 && delayed.path[22].x >= 25);
      assert(Math.abs(crossing(delayed.path, "x", 25) - 15) <= 1.6);
      assert(delayed.ends[15].x >= 46.5);
    }
    assert.equal(path.findIndex(p => p.x >= 46.5), finish);
    assert(Math.abs(crossing(path, "x", 46.5) - 15) <= 3);
  }
});

test("Rimehook can score six without interference and avoid the first blast via either flank", () => {
  const map = maps["cm-stop-rimehook"];
  const sockets = [9.5, 18, 26.5];
  const socket = p => sockets.find(x => Math.hypot(p.x - x, p.y - 21) <= 1.7);
  // Model the GM's solo tally. A direct hit at the middle socket suppresses that turn only.
  function score(ends, directHits = [], firstTurn = 1) {
    let last, points = 0;
    const scores = [];
    for (const [index, p] of ends.entries()) {
      const turn = firstTurn + index;
      if (directHits.includes(turn) && Math.hypot(p.x - 18, p.y - 21) <= 3) continue;
      const x = socket(p);
      if (!x || x === last) continue;
      last = x;
      points += x === 18 ? 2 : 1;
      scores.push([turn, points]);
    }
    return scores;
  }
  // The interrupted middle visit cannot unlock the last scored socket.
  const visits = [9.5, 18, 9.5].map(x => ({x, y: 21}));
  assert.deepEqual(score(visits, [16], 15), [[15, 1]]);
  assert.deepEqual(score(visits, [], 15), [[15, 1], [16, 3], [17, 4]]);

  for (const spawn of map.spawns) for (const side of [-1, 1]) {
    const bends = [0, ...repeat(16), 45, 45, ...repeat(6), 45, 45, 45, 45, 30, 0, 0, 0, -30];
    const {ends} = drive(map, spawn, repeat(15, 30), bends.map(a => a * side));
    assert.deepEqual(score(ends), [[6, 2], [8, 3], [12, 5], [15, 6]]);
    assert.deepEqual(score(ends, [6]), [[8, 1], [12, 3], [15, 4]]);
    // Lose three inches early so the first middle reading falls after the turn-six blast.
    const recovery = drive(map, spawn, [30, 20, 20, 20, ...repeat(12, 30)], bends.map(a => a * side));
    assert.deepEqual(score(recovery.ends, [6, 16]), [[7, 2], [9, 3], [13, 5], [16, 6]]);
    const outer = [0, 45, 30, ...repeat(6), -30, -45].map(a => a * side);
    const alternate = drive(map, spawn, repeat(7, 30), outer);
    assert(Math.hypot(alternate.ends[5].x - 18, alternate.ends[5].y - 21) > 3.7);
    assert([9.5, 26.5].includes(socket(alternate.ends[6])));
  }
});
