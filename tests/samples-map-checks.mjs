// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {buildSceneData, importSampleMap} from "../module/services/sample-library.mjs";
import {sceneTerrainRegions} from "../module/rules/terrain-scene.mjs";
import {counterCorners, counterPoint} from "../module/rules/geometry.mjs";
import {detectTerrainRegions, pointInPolygon, polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {edgeCrossing, edgeFromWall} from "../module/rules/edges.mjs";

const system = "ballistic-asphalt";
const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

export function readJpegSize(data, label = "jpeg") {
  assert.ok(data.length >= 4 && data.readUInt16BE(0) === 0xffd8, `${label} is not a JPEG`);
  let frame = 2;
  while (frame < data.length) {
    if (data[frame] !== 0xff) assert.fail(`${label} unexpected non-marker byte at ${frame}`);
    while (frame < data.length && data[frame] === 0xff) frame++;
    if (frame >= data.length) break;
    const marker = data[frame++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS (image scan follows)
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue; // stuffed or standalone
    if (SOF_MARKERS.has(marker)) {
      assert.ok(frame + 7 <= data.length, `${label} truncated SOF frame`);
      const height = data.readUInt16BE(frame + 3);
      const width = data.readUInt16BE(frame + 5);
      assert.ok(width > 0 && height > 0, `${label} invalid JPEG dimensions ${width}x${height}`);
      return {width, height};
    }
    assert.ok(frame + 2 <= data.length, `${label} truncated marker length`);
    const segLen = data.readUInt16BE(frame);
    assert.ok(segLen >= 2, `${label} invalid JPEG segment length`);
    frame += segLen;
  }
  assert.fail(`${label} missing SOF marker`);
}

export function checkMapCatalog(maps, edition, checkTerrain) {
  test("map backgrounds have native scene dimensions and unique provenance", () => {
    const ledger = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split("\n");
    const seen = new Set();
    for (const map of maps) {
      const path = "assets/samples/" + edition + "/maps/" + map.key + ".jpg";
      assert.equal(map.background, "systems/" + system + "/" + path);
      const data = readFileSync(new URL("../" + path, import.meta.url));
      const {width: imgWidth, height: imgHeight} = readJpegSize(data, path);
      if (!map.sizeTier || map.sizeTier === "standard") {
        assert.equal(imgHeight, map.height, path);
        assert.equal(imgWidth, map.width, path);
      } else {
        assert.ok(imgWidth <= map.width && imgHeight <= map.height, path);
        // Combined with the 4000 px side cap, 8000 px scenes intentionally encode at 4000 px wide (0.5x floor).
        assert.ok(imgWidth * 2 >= map.width && imgHeight * 2 >= map.height, `${path} too low resolution (${imgWidth}x${imgHeight} vs ${map.width}x${map.height})`);
        assert.equal(imgWidth * map.height, imgHeight * map.width, `${path} aspect mismatch (${imgWidth}x${imgHeight} vs ${map.width}x${map.height})`);
      }
      const hash = createHash("sha256").update(data).digest("hex");
      assert(!seen.has(hash), path);
      seen.add(hash);
      const rows = ledger.filter(line => line.includes(path));
      assert.equal(rows.length, 1, path);
      assert(rows[0].includes(hash) && rows[0].includes("GPL-3.0-only"), path);
    }
  });

  for (const map of maps) test(map.key + " admits " + edition + " terrain and clear starting lanes", () => {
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
    const edges = [], barriers = [];
    for (const [id, wall] of scene.walls.entries()) {
      const [x, y, u, v] = wall.c;
      assert(inside({x: x / scale, y: y / scale}) && inside({x: u / scale, y: v / scale}));
      assert(x !== u || y !== v);
      const edge = edgeFromWall({...wall, id, flag: wall.flags?.[system]?.edge}, scale);
      if (edge) edges.push(edge);
      else if (wall.move !== 0) {
        // A blocking Wall has no drop flag. Check both directions across its segment.
        const length = Math.hypot(u - x, v - y);
        barriers.push({
          a: {x: x / scale, y: y / scale}, b: {x: u / scale, y: v / scale},
          normal: {x: (y - v) / length, y: (u - x) / length}
        });
      }
    }
    checkTerrain({map, scene, sources, regions, edges});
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
      for (const edge of [...edges, ...barriers]) {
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
      assert.deepEqual(scene.flags[system].requiredPublications, map.requiredPublications ?? []);
      assert.deepEqual(scene.flags[system].spawns, map.spawns);
      assert.notEqual(scene.flags[system].spawns, map.spawns);
      assert.equal(journal.flags[system].sampleKey, map.key);
      const html = journal.pages[0].text.content;
      for (const heading of ["Scenario Brief", "Objectives", "Tactical Notes"]) assert(html.includes(heading), map.key);
    }
  });
}
