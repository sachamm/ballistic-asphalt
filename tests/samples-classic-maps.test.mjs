// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_MAPS as maps, CLASSIC_MAP_BY_KEY as byKey} from "../module/data/samples/classic/maps.mjs";
import {filterSampleMaps} from "../module/services/sample-library.mjs";
import {PUBLICATIONS} from "../module/rules/publications.mjs";
import {ATLAS_TERRAIN_KINDS, ROAD_ATLAS_SOURCE} from "../module/rules/atlas-terrain.mjs";
import {SLOPE_SOURCE} from "../module/rules/slope.mjs";
import {checkMapCatalog} from "./samples-map-checks.mjs";

const encounters = {
  "cm-arena-switchbank": "slope",
  "cm-arena-lantern": "pit",
  "cm-arena-glasshouse": "ceiling",
  "cm-arena-relay": "brush",
  "cm-road-cedar-cut": "woods",
  "cm-road-subsidence": "hole",
  "cm-road-gravity-run": "slope"
};

test("Classic arena and road scenarios resolve by category, ruleset and key", () => {
  assert.equal(Object.keys(byKey).length, maps.length);
  for (const category of ["arena", "road"]) {
    const matches = filterSampleMaps(maps, {category, ruleset: "classic-2014"});
    const expected = Object.keys(encounters).filter(key => key.startsWith("cm-" + category + "-"));
    assert.deepEqual(matches.map(m => m.key).sort(), expected.sort());
    for (const m of matches) {
      assert.equal(byKey[m.key], m);
      assert.ok(Object.isFrozen(m.regions) && Object.isFrozen(m.scenario.objectives));
    }
  }
});

checkMapCatalog(maps, "classic", ({map, scene, regions}) => {
  assert.equal(map.ruleset, "classic-2014");
  assert.deepEqual(scene.grid, {type: 1, size: 100, distance: 15, units: "ft"});
  assert.ok(map.spawns.length >= 2);
  assert.ok(map.scenario.brief.trim() && map.scenario.objectives.length && map.scenario.tacticalNotes.length);
  const required = scene.flags["ballistic-asphalt"].requiredPublications;
  for (const id of required) assert.ok(Object.hasOwn(PUBLICATIONS, id), id);
  const kinds = new Set(regions.map(r => r.kind));
  if (Object.hasOwn(encounters, map.key)) assert.ok(kinds.has(encounters[map.key]), map.key);
  if (kinds.has("slope")) assert.ok(required.includes(SLOPE_SOURCE.publication));
  if (ATLAS_TERRAIN_KINDS.some(kind => kinds.has(kind)) || regions.some(r => r.steepSideways)) {
    assert.ok(required.includes(ROAD_ATLAS_SOURCE.publication));
  }
});
