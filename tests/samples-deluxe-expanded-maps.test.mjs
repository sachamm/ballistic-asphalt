// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, statSync} from "node:fs";
import {DELUXE_EXPANDED_MAPS, DELUXE_MAPS, DELUXE_MAP_BY_KEY} from "../module/data/samples/deluxe/maps.mjs";
import {DELUXE_MAP_ROSTER, MAP_SIZE_ORDER, MAP_SIZE_TIERS} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {edgeFromWall} from "../module/rules/edges.mjs";
import {pointInPolygon, polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {pedestrianTerrainAt} from "../module/rules/pedestrian-water.mjs";
import {sceneTerrainRegions, surfaceAtPoint, waterAtPoint, waterUnder} from "../module/rules/terrain-scene.mjs";
import {tabletopScale} from "../module/services/scene-walls.mjs";
import {readJpegSize} from "./samples-map-checks.mjs";

const R14_TIERS = ["large", "panoramic", "grandSquare", "colossal"];
const R15_TIERS = ["mega", "grandCorridor", "titan"];
const EXPANDED_TIERS = [...R14_TIERS, ...R15_TIERS];

function terrainRegions(map) {
  const sources = map.regions.map((r, i) => ({
    id: String(i), name: r.name, shapes: r.shapes, terrain: r.flags?.["ballistic-asphalt"]?.terrain
  })).filter(r => r.terrain);
  const {regions, unsupported} = sceneTerrainRegions(sources, map.grid.size);
  assert.deepEqual(unsupported, [], map.key);
  return regions;
}

function rectToPoly(r, scale) {
  const {x, y, width, height} = r.shapes[0];
  return [
    {x: x / scale, y: y / scale},
    {x: (x + width) / scale, y: y / scale},
    {x: (x + width) / scale, y: (y + height) / scale},
    {x: x / scale, y: (y + height) / scale}
  ];
}

test("expanded map catalog defines 38 maps across 7 strictly larger tiers with lean exact-aspect JPEGs", () => {
  assert.equal(DELUXE_EXPANDED_MAPS.length, 38);
  assert.equal(DELUXE_MAPS.length, 54);
  const expandedKeys = new Set(DELUXE_EXPANDED_MAPS.map(m => m.key));
  assert.equal(expandedKeys.size, 38);

  const standardMaps = DELUXE_MAPS.filter(m => !expandedKeys.has(m.key));
  assert.equal(standardMaps.length, 16);
  const maxStandardAreaSqIn = Math.max(...standardMaps.map(m => (m.width / (m.grid?.size ?? 100)) * (m.height / (m.grid?.size ?? 100))));
  const maxColossalAreaSqIn = (MAP_SIZE_TIERS.colossal.width / 100) * (MAP_SIZE_TIERS.colossal.height / 100);

  for (const tier of EXPANDED_TIERS) {
    const spec = MAP_SIZE_TIERS[tier];
    const isR15 = R15_TIERS.includes(tier);
    const expectedGrid = isR15 ? 50 : 100;
    const expectedCount = isR15 ? 6 : 5;
    const expectedWave = isR15 ? "R1-5" : "R1-4";
    assert.ok(spec && spec.width <= 8000 && spec.height <= 8000, `${tier} exceeds 8000 px scene cap`);
    assert.equal(spec.gridSize, expectedGrid, tier);
    const areaSqIn = (spec.width / spec.gridSize) * (spec.height / spec.gridSize);
    assert.ok(areaSqIn > (isR15 ? maxColossalAreaSqIn : maxStandardAreaSqIn), `${tier} area ${areaSqIn} sq in must strictly exceed prior tier cap`);
    const maps = DELUXE_EXPANDED_MAPS.filter(m => m.sizeTier === tier);
    assert.equal(maps.length, expectedCount, `${tier} must contain ${expectedCount} maps`);
    for (const map of maps) {
      assert.equal(map.width, spec.width, map.key);
      assert.equal(map.height, spec.height, map.key);
      assert.equal(map.grid.size, expectedGrid, map.key);
      assert.equal(map.grid.distance, 15, map.key);
      assert.equal(map.grid.units, "ft", map.key);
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
      const {width: imgW, height: imgH} = readJpegSize(readFileSync(imgUrl), map.key);
      assert.ok(imgW <= 4000 && imgH <= 4000, `${map.key} exceeds 4000 px side cap (${imgW}x${imgH})`);
      assert.ok(imgW * 2 >= map.width && imgH * 2 >= map.height, `${map.key} too low resolution (${imgW}x${imgH} vs ${map.width}x${map.height})`);
      assert.equal(imgW * map.height, imgH * map.width, `${map.key} exact aspect ratio mismatch (${imgW}x${imgH} vs ${map.width}x${map.height})`);
      const roster = DELUXE_MAP_ROSTER.find(entry => entry.key === map.key);
      assert.ok(roster && roster.sizeTier === tier && roster.wave === expectedWave, `${map.key} roster entry`);
    }
  }
  assert.deepEqual(MAP_SIZE_ORDER, ["standard", "large", "panoramic", "grandSquare", "colossal", "mega", "grandCorridor", "titan"]);
});

test("expanded maps cover 6 themes with off-road grounds, edge drops, collapsible city blocks, and tier spawn counts", () => {
  const categories = new Set(DELUXE_EXPANDED_MAPS.map(m => m.category));
  assert.deepEqual([...categories].sort(), ["arena", "city", "military", "offroad", "road", "stop"]);

  for (const tier of R15_TIERS) {
    const tierCats = new Set(DELUXE_EXPANDED_MAPS.filter(m => m.sizeTier === tier).map(m => m.category));
    assert.deepEqual([...tierCats].sort(), ["arena", "city", "military", "offroad", "road", "stop"], `${tier} must cover all 6 themes`);
  }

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
    if (map.sizeTier === "colossal" || map.sizeTier === "mega" || map.sizeTier === "grandCorridor") {
      assert.equal(map.spawns.length, 6, `${map.key} must define 6 spawns`);
    }
    if (map.sizeTier === "titan") {
      assert.equal(map.spawns.length, 8, `${map.key} titan map must define 8 spawns`);
    }
  }

  for (const edgeKey of [
    "m-city-harborfront-ave", "m-road-twin-viaduct", "m-off-badlands-valley",
    "m-road-triway-interchange", "m-city-canal-boulevard", "m-road-canyon-causeway"
  ]) {
    const map = DELUXE_MAP_BY_KEY[edgeKey];
    assert.ok(
      map.walls.some(w => (w.flags?.["ballistic-asphalt"]?.edge ?? 0) > 0),
      `${edgeKey} must include edge drop walls`
    );
  }
});

test("every edge wall drop normal points away from the drivable paved surface", () => {
  const harbor = DELUXE_MAP_BY_KEY["m-city-harborfront-ave"];
  const piers = harbor.regions.filter(r => /loading pier/i.test(r.name)).map(r => rectToPoly(r, 100));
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
  const decks = viaduct.regions.filter(r => r.flags?.["ballistic-asphalt"]?.terrain?.kind === "paved").map(r => rectToPoly(r, 100));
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

  for (const key of ["m-road-triway-interchange", "m-city-canal-boulevard", "m-road-canyon-causeway"]) {
    const map = DELUXE_MAP_BY_KEY[key];
    const scale = map.grid.size;
    assert.equal(scale, 50, key);
    const paved = map.regions
      .filter(r => ["paved", "shoulder"].includes(r.flags?.["ballistic-asphalt"]?.terrain?.kind))
      .map(r => rectToPoly(r, scale));
    for (const [idx, wall] of map.walls.entries()) {
      const flag = wall.flags?.["ballistic-asphalt"]?.edge;
      if (!flag) continue;
      const edge = edgeFromWall({...wall, id: String(idx), flag}, scale);
      const mid = {x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2};
      const dropSide = {x: mid.x + edge.normal.x * 0.25, y: mid.y + edge.normal.y * 0.25};
      assert.equal(paved.some(poly => pointInPolygon(dropSide, poly)), false, `${key} edge ${idx} drop side must not point onto paved/shoulder surface`);
    }
  }
});

test("shallow river fords span deep channels without gaps or overlap and resolve to 1 ft", () => {
  for (const key of ["m-off-pinewood-basin", "m-off-marshwater-delta", "m-off-timber-gorge", "m-off-riverlands-frontier"]) {
    const map = DELUXE_MAP_BY_KEY[key];
    const scale = map.grid.size;
    const regions = terrainRegions(map);
    const deep = regions.filter(r => r.kind === "water" && r.depthFeet > 1);
    const fords = regions.filter(r => r.kind === "water" && r.depthFeet <= 1);
    assert.ok(fords.length >= 2, `${key} must define at least two shallow fords`);
    for (const ford of fords) {
      const rawFord = map.regions.find(r => r.name === ford.name);
      const {x, y, width, height} = rawFord.shapes[0];
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const sy = (y + (height * i) / steps) / scale;
        const west = {x: x / scale, y: sy};
        const east = {x: (x + width) / scale, y: sy};
        for (const deepRegion of deep) {
          assert.equal(pointInPolygon(west, deepRegion.points), false, `${key} ${ford.name} west edge enters deep water at y=${Math.round(sy * scale)}`);
          assert.equal(pointInPolygon(east, deepRegion.points), false, `${key} ${ford.name} east edge enters deep water at y=${Math.round(sy * scale)}`);
        }
      }
      const center = {x: (x + width / 2) / scale, y: (y + height / 2) / scale};
      const label = `${key} ${ford.name}`;
      assert.deepEqual(waterAtPoint(regions, center).map(w => w.depthFeet), [1], label);
      assert.equal(pedestrianTerrainAt(regions, center).depthFeet, 1, label);
      const vehicle = waterUnder(regions, [{...center, rotation: 90}], {length: 1, width: 0.5});
      assert.deepEqual(vehicle.map(w => w.depthFeet), [1], label);
      for (const py of [y - 1, y + height + 1]) {
        const adjacent = waterAtPoint(regions, {x: center.x, y: py / scale});
        assert.deepEqual(adjacent.map(w => w.depthFeet), [4], `${label} must join deep water at y=${py}`);
      }
    }
  }
});

test("Twin-Span Viaduct has continuous 30-foot drops around the crossover gaps", () => {
  const map = DELUXE_MAP_BY_KEY["m-road-twin-viaduct"];
  const decks = map.regions.filter(r => r.name.endsWith("crossover deck")).map(r => r.shapes[0]).sort((a, b) => a.x - b.x);
  assert.equal(decks.length, 3);
  function checkDrop(c, nx, ny) {
    const wall = map.walls.find(w => w.c.every((v, i) => v === c[i]));
    const edge = wall && edgeFromWall({...wall, flag: wall.flags?.["ballistic-asphalt"]?.edge}, map.grid.size);
    assert.equal(edge?.height, 2, `missing 2-inch drop along ${c}`);
    assert.ok(Math.abs(edge.normal.x - nx) < 1e-9 && Math.abs(edge.normal.y - ny) < 1e-9, `wrong drop direction along ${c}`);
  }
  const north = map.regions.find(r => r.name === "North deck span").shapes[0];
  const top = north.y + north.height;
  const bottom = map.regions.find(r => r.name === "South deck span").shapes[0].y;
  let gapStart = 0;
  for (const {x, y, width, height} of decks) {
    assert.equal(y, top);
    assert.equal(y + height, bottom);
    checkDrop([gapStart, top, x, top], 0, 1);
    checkDrop([gapStart, bottom, x, bottom], 0, -1);
    checkDrop([x, top, x, bottom], -1, 0);
    gapStart = x + width;
    checkDrop([gapStart, top, gapStart, bottom], 1, 0);
  }
  checkDrop([gapStart, top, map.width, top], 0, 1);
  checkDrop([gapStart, bottom, map.width, bottom], 0, -1);
});

test("Redrock Canyon Causeway crossover decks guard every side lip facing the chasm", () => {
  const causeway = DELUXE_MAP_BY_KEY["m-road-canyon-causeway"];
  const scale = causeway.grid.size;
  const expected = [
    [1220, -1], [1860, 1],
    [2680, -1], [3320, 1],
    [4140, -1], [4780, 1],
    [5600, -1], [6240, 1]
  ];
  const edges = causeway.walls
    .map((w, idx) => ({wall: w, edge: edgeFromWall({...w, id: String(idx), flag: w.flags?.["ballistic-asphalt"]?.edge}, scale)}))
    .filter(entry => entry.edge);
  for (const [x, nx] of expected) {
    const match = edges.find(({wall}) => wall.c[0] === x && wall.c[2] === x && wall.c[1] === 1500 && wall.c[3] === 2000);
    assert.ok(match, `missing vertical chasm edge at x=${x}, y=1500..2000`);
    assert.equal(match.edge.height, 3, `vertical chasm edge at x=${x} must be a 3-inch drop`);
    assert.ok(Math.abs(match.edge.normal.x - nx) < 1e-9 && Math.abs(match.edge.normal.y) < 1e-9, `vertical chasm edge at x=${x} must point outward (nx=${nx})`);
  }
});

test("grid.size 50 ultra-large scenes convert pixels to exact inches via tabletopScale and sceneTerrainRegions", () => {
  const sector = DELUXE_MAP_BY_KEY["m-city-metro-sector-nine"];
  assert.equal(tabletopScale(sector), 50);
  const plaza = sector.regions.find(r => r.flags?.["ballistic-asphalt"]?.terrain?.kind === "paved" && r.shapes?.[0]?.type === "rectangle");
  assert.ok(plaza);
  const {x, y, width, height} = plaza.shapes[0];
  const {regions} = sceneTerrainRegions([{id: "0", name: plaza.name, shapes: plaza.shapes, terrain: plaza.flags["ballistic-asphalt"].terrain}], 50);
  assert.equal(regions.length, 1);
  assert.equal(regions[0].points[0].x, x / 50);
  assert.equal(regions[0].points[0].y, y / 50);
  assert.equal(regions[0].points[2].x, (x + width) / 50);
  assert.equal(regions[0].points[2].y, (y + height) / 50);
});

test("Pinewood haul roads and both Badlands seasonal creek crossings retain gravel under 1 ft of water", () => {
  for (const [key, crossings] of [
    ["m-off-pinewood-basin", [[3240, 1560], [3140, 3360]]],
    ["m-off-badlands-valley", [[4000, 1150], [3650, 3500]]]
  ]) {
    const map = DELUXE_MAP_BY_KEY[key];
    const regions = terrainRegions(map);
    for (const [x, y] of crossings) {
      const center = {x: x / map.grid.size, y: y / map.grid.size};
      const label = `${key} crossing at (${x}, ${y})`;
      assert.equal(surfaceAtPoint(regions, center).surface, "gravel", label);
      assert.deepEqual(waterAtPoint(regions, center).map(w => w.depthFeet), [1], label);
    }
  }
});

test("Harborfront loading piers stay dry with 12 ft of water between and beyond them", () => {
  const map = DELUXE_MAP_BY_KEY["m-city-harborfront-ave"];
  const regions = terrainRegions(map);
  for (const x of [1700, 4000, 6300]) {
    const center = {x: x / map.grid.size, y: 3530 / map.grid.size};
    assert.equal(surfaceAtPoint(regions, center).surface, "paved");
    assert.deepEqual(waterUnder(regions, [{...center, rotation: 0}], {length: 1, width: 0.5}), [], `pier at x=${x}`);
  }
  for (const [x, y] of [[600, 3530], [2850, 3530], [5150, 3530], [7400, 3530], [4000, 3900]]) {
    const water = waterAtPoint(regions, {x: x / map.grid.size, y: y / map.grid.size});
    assert.deepEqual(water.map(w => w.depthFeet), [12], `harbor water at (${x}, ${y})`);
  }
});

test("expanded maps keep pavement dry and gravel and shallow crossings clear of deep water", () => {
  for (const map of DELUXE_EXPANDED_MAPS) {
    const regions = terrainRegions(map);
    const water = regions.filter(r => r.kind === "water");
    const dryLand = regions.filter(r => ["paved", "shoulder"].includes(r.kind));
    const crossings = regions.filter(r => r.kind === "gravel" || (r.kind === "water" && r.depthFeet <= 1));
    for (const w of water) {
      for (const l of dryLand) {
        assert.equal(polygonsOverlapInterior(w.points, l.points), false, `${map.key}: ${l.name} must not overlap water ${w.name}`);
      }
      if (w.depthFeet > 1) {
        for (const crossing of crossings) {
          assert.equal(polygonsOverlapInterior(w.points, crossing.points), false, `${map.key}: ${crossing.name} must not overlap deep water ${w.name}`);
        }
      }
    }
  }
  const canal = DELUXE_MAP_BY_KEY["m-city-canal-boulevard"];
  const cScale = canal.grid.size;
  const cWater = terrainRegions(canal).filter(r => r.kind === "water");
  for (const px of [1410, 3500, 5590]) {
    const pt = {x: px / cScale, y: 3060 / cScale};
    assert.deepEqual(cWater.filter(w => pointInPolygon(pt, w.points)), [], `canal pier center (${px}, 3060) must be dry`);
  }
  for (const [wx, wy] of [[500, 3060], [2450, 3060], [3500, 3400]]) {
    const pt = {x: wx / cScale, y: wy / cScale};
    const hits = cWater.filter(w => pointInPolygon(pt, w.points));
    assert.equal(hits.length, 1, `canal water (${wx}, ${wy}) must match one water region`);
    assert.equal(hits[0].depthFeet, 12, `canal water (${wx}, ${wy}) must be 12 ft deep`);
  }
});
