// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {DELUXE_MAPS as maps, DELUXE_MAP_BY_KEY as byKey} from "../module/data/samples/deluxe/maps.mjs";
import {filterSampleMaps} from "../module/services/sample-library.mjs";
import {verifyDeluxeMap} from "./support/deluxe-1985-verifier.mjs";

import {checkMapCatalog} from "./samples-map-checks.mjs";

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

checkMapCatalog(maps, "deluxe", ({map, scene, sources, edges}) => {
  const result = verifyDeluxeMap(map);
  assert(result.valid, result.errors.join("\n"));
  if (offroad.includes(map.key)) assert.equal(scene.flags[system].unmarkedGround, "offroad");
  if (map.key === "m-off-quarry-ridge" || roads.slice(0, 2).includes(map.key)) assert(edges.length > 0);
  if (map.key === roads[2]) assert(sources.some(s => s.terrain.collapseAt > 0));
});
