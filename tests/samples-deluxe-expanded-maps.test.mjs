// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, statSync} from "node:fs";
import {DELUXE_EXPANDED_MAPS, DELUXE_MAPS, DELUXE_MAP_BY_KEY} from "../module/data/samples/deluxe/maps.mjs";
import {DELUXE_MAP_ROSTER, MAP_SIZE_ORDER, MAP_SIZE_TIERS} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {edgeFromWall} from "../module/rules/edges.mjs";
import {pointInPolygon} from "../module/rules/terrain.mjs";

const EXPANDED_TIERS = ["large", "panoramic", "grandSquare", "colossal"];

test("expanded map catalog defines 20 maps across 4 strictly larger tiers (<= 8000 px per side)", () => {
  assert.equal(DELUXE_EXPANDED_MAPS.length, 20);
  assert.equal(DELUXE_MAPS.length, 36);
  const expandedKeys = new Set(DELUXE_EXPANDED_MAPS.map(m => m.key));
  assert.equal(expandedKeys.size, 20);

  const standardMaps = DELUXE_MAPS.filter(m => !expandedKeys.has(m.key));
  assert.equal(standardMaps.length, 16);
  const maxStandardArea = Math.max(...standardMaps.map(m => m.width * m.height));

  for (const tier of EXPANDED_TIERS) {
    const spec = MAP_SIZE_TIERS[tier];
    assert.ok(spec && spec.width <= 8000 && spec.height <= 8000, `${tier} exceeds 8000 px cap`);
    assert.ok(spec.width * spec.height > maxStandardArea, `${tier} must exceed every standard map area (${maxStandardArea})`);
    const maps = DELUXE_EXPANDED_MAPS.filter(m => m.sizeTier === tier);
    assert.equal(maps.length, 5, `${tier} must contain 5 maps`);
    for (const map of maps) {
      assert.equal(map.width, spec.width, map.key);
      assert.equal(map.height, spec.height, map.key);
      assert.equal(DELUXE_MAP_BY_KEY[map.key], map);
      assert.equal(Object.hasOwn(map, "markings"), false, `${map.key} must not embed decorative markings`);
      assert.ok(typeof map.summary === "string" && map.summary.length > 40, map.key);
      assert.ok(typeof map.scenario?.brief === "string" && map.scenario.brief.length > 40, map.key);
      assert.ok(Array.isArray(map.scenario?.objectives) && map.scenario.objectives.length >= 1, map.key);
      assert.ok(Array.isArray(map.scenario?.tacticalNotes) && map.scenario.tacticalNotes.length >= 1, map.key);
      const rel = `../assets/samples/deluxe/maps/${map.key}.jpg`;
      const imgUrl = new URL(rel, import.meta.url);
      const bytes = statSync(imgUrl).size;
      assert.ok(bytes < 2_600_000, `${map.key} JPEG exceeds 2.6 MB cap (${bytes} bytes)`);
      const data = readFileSync(imgUrl);
      assert.equal(data.readUInt16BE(0), 0xffd8, map.key);
      let frame = 2;
      while (frame < data.length && ![0xffc0, 0xffc2].includes(data.readUInt16BE(frame))) {
        frame += 2 + data.readUInt16BE(frame + 2);
      }
      assert.ok(frame < data.length, map.key);
      const imgH = data.readUInt16BE(frame + 5);
      const imgW = data.readUInt16BE(frame + 7);
      assert.ok(imgW <= 4000 && imgH <= 4000, `${map.key} exceeds 4000 px side cap (${imgW}x${imgH})`);
      assert.equal(imgW * map.height, imgH * map.width, `${map.key} exact aspect ratio mismatch (${imgW}x${imgH} vs ${map.width}x${map.height})`);
      const roster = DELUXE_MAP_ROSTER.find(entry => entry.key === map.key);
      assert.ok(roster && roster.sizeTier === tier && roster.wave === "R1-4", `${map.key} roster entry`);
    }
  }
  assert.deepEqual(MAP_SIZE_ORDER, ["standard", "large", "panoramic", "grandSquare", "colossal"]);
});

test("expanded maps cover 6 themes with off-road grounds, edge drops, collapsible city blocks, and 6-spawn colossal arenas", () => {
  const categories = new Set(DELUXE_EXPANDED_MAPS.map(m => m.category));
  assert.deepEqual([...categories].sort(), ["arena", "city", "military", "offroad", "road", "stop"]);

  for (const map of DELUXE_EXPANDED_MAPS) {
    if (map.category === "offroad") {
      assert.equal(map.unmarkedGround, "offroad", map.key);
    }
    if (map.category === "city") {
      assert.ok(
        map.regions.some(r => (r.flags?.["ballistic-asphalt"]?.terrain?.collapseAt ?? 0) > 0),
        `${map.key} must include collapsible buildings`
      );
    }
    if (map.sizeTier === "colossal") {
      assert.equal(map.spawns.length, 6, `${map.key} colossal map must define 6 spawns`);
    }
  }

  for (const edgeKey of ["m-city-harborfront-ave", "m-road-twin-viaduct", "m-off-badlands-valley"]) {
    const map = DELUXE_MAP_BY_KEY[edgeKey];
    assert.ok(
      map.walls.some(w => (w.flags?.["ballistic-asphalt"]?.edge ?? 0) > 0),
      `${edgeKey} must include edge drop walls`
    );
  }
});

test("every edge wall drop normal points away from the drivable paved surface", () => {
  const harbor = DELUXE_MAP_BY_KEY["m-city-harborfront-ave"];
  const piers = harbor.regions
    .filter(r => /loading pier/i.test(r.name))
    .map(r => {
      const {x, y, width, height} = r.shapes[0];
      return [{x: x / 100, y: y / 100}, {x: (x + width) / 100, y: y / 100}, {x: (x + width) / 100, y: (y + height) / 100}, {x: x / 100, y: (y + height) / 100}];
    });
  for (const [idx, wall] of harbor.walls.entries()) {
    const flag = wall.flags?.["ballistic-asphalt"]?.edge;
    if (!flag) continue;
    const edge = edgeFromWall({...wall, id: String(idx), flag}, 100);
    const mid = {x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2};
    const dropSide = {x: mid.x + edge.normal.x * 0.25, y: mid.y + edge.normal.y * 0.25};
    assert.ok(dropSide.y > 32.6, `harbor edge ${idx} drop side must lie over harbor water (y=${dropSide.y})`);
    assert.equal(piers.some(poly => pointInPolygon(dropSide, poly)), false, `harbor edge ${idx} drop side must not point onto a pier`);
  }

  const viaduct = DELUXE_MAP_BY_KEY["m-road-twin-viaduct"];
  const decks = viaduct.regions
    .filter(r => r.flags?.["ballistic-asphalt"]?.terrain?.kind === "paved")
    .map(r => {
      const {x, y, width, height} = r.shapes[0];
      return [{x: x / 100, y: y / 100}, {x: (x + width) / 100, y: y / 100}, {x: (x + width) / 100, y: (y + height) / 100}, {x: x / 100, y: (y + height) / 100}];
    });
  for (const [idx, wall] of viaduct.walls.entries()) {
    const flag = wall.flags?.["ballistic-asphalt"]?.edge;
    if (!flag) continue;
    const edge = edgeFromWall({...wall, id: String(idx), flag}, 100);
    const mid = {x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2};
    const dropSide = {x: mid.x + edge.normal.x * 0.25, y: mid.y + edge.normal.y * 0.25};
    assert.equal(decks.some(poly => pointInPolygon(dropSide, poly)), false, `viaduct edge ${idx} drop side must not point onto a deck`);
  }

  const badlands = DELUXE_MAP_BY_KEY["m-off-badlands-valley"];
  for (const [idx, wall] of badlands.walls.entries()) {
    const flag = wall.flags?.["ballistic-asphalt"]?.edge;
    if (!flag) continue;
    const edge = edgeFromWall({...wall, id: String(idx), flag}, 100);
    const mid = {x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2};
    const dropSide = {x: mid.x + edge.normal.x * 0.25, y: mid.y + edge.normal.y * 0.25};
    assert.ok(dropSide.y < 4.8 || dropSide.y > 59.2, `badlands edge ${idx} drop side must face away from valley floor (y=${dropSide.y})`);
  }
});
