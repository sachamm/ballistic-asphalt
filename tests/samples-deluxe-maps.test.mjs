// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {DELUXE_MAPS as maps, DELUXE_MAP_BY_KEY as byKey} from "../module/data/samples/deluxe/maps.mjs";
import {buildSceneData, filterSampleMaps, importSampleMap} from "../module/services/sample-library.mjs";
import {verifyDeluxeMap} from "./support/deluxe-1985-verifier.mjs";
import {sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {counterCorners, counterPoint} from "../module/rules/geometry.mjs";
import {detectTerrainRegions, pointInPolygon, polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {edgeCrossing, edgeFromWall} from "../module/rules/edges.mjs";

const system = "ballistic-asphalt";
const arenas = ["m-arena-foundry-bowl", "m-arena-crossfire-pit", "m-arena-split-oval", "m-arena-scrapyard-gauntlet"];
const roads = ["m-road-overpass-ambush", "m-road-canyon-switchback", "m-road-strip-crossroads"];

const stops = ["m-stop-iron-mesa", "m-stop-crossroads-oasis"];
const military = ["m-mil-fort-redoubt", "m-mil-heliport-depot", "m-mil-proving-grounds"];
const offroad = ["m-off-dry-wash", "m-off-timberline-creek", "m-off-alkali-flats", "m-off-quarry-ridge"];

test("all sixteen planned encounters are available by key and category", () => {
  for (const [category, keys] of Object.entries({arena: arenas, road: roads, stop: stops, military, offroad})) {
    const matches = filterSampleMaps(maps, {category, ruleset: "deluxe-1985"});
    assert(matches.every(m => m.category === category && m.ruleset === "deluxe-1985"), category);
    assert.deepEqual(matches.filter(m => keys.includes(m.key)).map(m => m.key), keys);
    for (const map of matches) assert.equal(byKey[map.key], map);
  }
  assert.equal(Object.keys(byKey).length, maps.length);
});

test("map backgrounds have native scene dimensions and unique provenance", () => {
  const ledger = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split("\n");
  const seen = new Set();
  for (const map of maps) {
    const path = "assets/samples/deluxe/maps/" + map.key + ".jpg";
    assert.equal(map.background, "systems/" + system + "/" + path);
    const data = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(data.readUInt16BE(0), 0xffd8);
    let frame = 2;
    while (frame < data.length && ![0xffc0, 0xffc2].includes(data.readUInt16BE(frame))) {
      frame += 2 + data.readUInt16BE(frame + 2);
    }
    assert(frame < data.length, path);
    assert.equal(data.readUInt16BE(frame + 5), map.height, path);
    assert.equal(data.readUInt16BE(frame + 7), map.width, path);
    const hash = createHash("sha256").update(data).digest("hex");
    assert(!seen.has(hash), path);
    seen.add(hash);
    const rows = ledger.filter(line => line.includes(path));
    assert.equal(rows.length, 1, path);
    assert(rows[0].includes(hash) && rows[0].includes("GPL-3.0-only"), path);
  }
});

for (const map of maps) test(map.key + " admits Deluxe terrain and clear starting lanes", () => {
  const result = verifyDeluxeMap(map);
  assert(result.valid, result.errors.join("\n"));
  const scene = buildSceneData(map);
  assert.equal(scene.padding, 0);
  const scale = scene.grid.size;
  const inside = ({x, y}) => x >= 0 && x <= scene.width / scale && y >= 0 && y <= scene.height / scale;
  const sources = scene.regions.map((r, i) => ({
    id: String(i), name: r.name, shapes: r.shapes, terrain: r.flags[system].terrain
  }));
  const {regions, unsupported} = sceneTerrainRegions(sources, scale);
  assert.deepEqual(unsupported, []);
  assert(regions.length > 0);
  for (const region of regions) assert(region.points.every(inside), region.name);
  const edges = [];
  for (const [id, wall] of scene.walls.entries()) {
    const [x, y, u, v] = wall.c;
    assert(inside({x: x / scale, y: y / scale}) && inside({x: u / scale, y: v / scale}));
    assert(x !== u || y !== v);
    const edge = edgeFromWall({...wall, id, flag: wall.flags?.[system]?.edge}, scale);
    if (edge) edges.push(edge);
  }
  if (offroad.includes(map.key)) assert.equal(scene.flags[system].unmarkedGround, "offroad");
  if (map.key === "m-off-quarry-ridge" || roads.slice(0, 2).includes(map.key)) assert(edges.length > 0);
  if (map.key === roads[2]) assert(sources.some(s => s.terrain.collapseAt > 0));
  const solid = regions.filter(r => ["fixedObstacle", "crashBarrier", "bunker", "obstacle"].includes(r.kind));
  const occupied = new Map();
  for (const {id, x, y, rotation} of map.spawns) {
    assert(id && !occupied.has(id));
    assert(Number.isFinite(rotation));
    const start = {x: x / scale, y: y / scale, rotation};
    const end = {...counterPoint(start, 1), rotation};
    const footprint = counterCorners(start);
    assert(footprint.every(inside) && counterCorners(end).every(inside), id);
    for (const other of occupied.values()) assert(!polygonsOverlapInterior(footprint, other), id);
    occupied.set(id, footprint);
    // A straight first move sweeps a two-inch rectangle, including the starting counter.
    const swept = counterCorners({...counterPoint(start, 0.5), rotation}, 2);
    for (const edge of edges) {
      assert(!pointInPolygon(edge.a, swept) && !pointInPolygon(edge.b, swept), id);
      for (const [i, corner] of swept.entries()) {
        assert.equal(edgeCrossing(edge, corner, swept[(i + 1) % swept.length]), 0, id);
      }
    }
    assert.deepEqual(detectTerrainRegions([start, end], {}, solid), [], id);
  }
});

test("GM imports preserve scene geometry, spawn flags and the scenario guide", async t => {
  const previous = {Scene: globalThis.Scene, JournalEntry: globalThis.JournalEntry};
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.Scene = {create: async data => ({
    ...data, Region: [], Wall: [],
    async createEmbeddedDocuments(type, docs) {
      this[type].push(...docs);
      return docs;
    }
  })};
  globalThis.JournalEntry = {create: async data => data};
  for (const map of maps) {
    const {scene, journal} = await importSampleMap(map, {user: {isGM: true}, createScenarioJournal: true});
    assert.equal(scene.levels[0].background.src, map.background);
    assert.deepEqual(scene.Region, map.regions);
    assert.deepEqual(scene.Wall, map.walls ?? []);
    assert.deepEqual(scene.flags[system].spawns, map.spawns);
    assert.notEqual(scene.flags[system].spawns, map.spawns);
    assert.equal(journal.flags[system].sampleKey, map.key);
    const html = journal.pages[0].text.content;
    for (const heading of ["Scenario Brief", "Objectives", "Tactical Notes"]) assert(html.includes(heading), map.key);
  }
});
