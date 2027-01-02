// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {statSync} from "node:fs";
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
  "cm-road-gravity-run": "slope",
  "cm-stop-emberline": "fixedObstacle",
  "cm-stop-rimehook": "fixedObstacle",
  "cm-mil-cinder-vault": "pit",
  "cm-mil-pineglass": "woods",
  "cm-mil-dock": "water",
  "cm-off-cinder": "pit",
  "cm-off-seedfall": "woods",
  "cm-off-tide": "water",
  "cm-off-reed": "paved"
};

test("Classic maps resolve by category, ruleset, name and key", () => {
  assert.equal(Object.keys(byKey).length, maps.length);
  for (const m of maps) {
    const criteria = {category: m.category, ruleset: "classic-2014", query: m.name};
    assert.deepEqual(filterSampleMaps(maps, criteria), [m], m.key);
    assert.deepEqual(filterSampleMaps(maps, {...criteria, ruleset: "deluxe-1985"}), []);
    assert.equal(byKey[m.key], m);
    assert.ok(Object.isFrozen(m.regions) && Object.isFrozen(m.scenario.objectives));
  }
  assert.equal(maps.length, Object.keys(encounters).length);
  for (const [category, prefix] of Object.entries({
    arena: "arena", road: "road", stop: "stop", military: "mil", offroad: "off"
  })) {
    const matches = filterSampleMaps(maps, {category, ruleset: "classic-2014"});
    const expected = Object.keys(encounters).filter(key => key.startsWith("cm-" + prefix + "-"));
    assert.deepEqual(matches.map(m => m.key).sort(), expected.sort());
  }
});

test("standard Classic map JPEGs stay below 2.6 MB", () => {
  for (const map of maps) {
    const bytes = statSync(new URL(`../assets/samples/classic/maps/${map.key}.jpg`, import.meta.url)).size;
    assert.ok(bytes < 2_600_000, `${map.key} JPEG exceeds 2.6 MB cap (${bytes} bytes)`);
  }
});

checkMapCatalog(maps, "classic", ({map, scene, regions}) => {
  assert.equal(map.ruleset, "classic-2014");
  assert.deepEqual(scene.grid, {
    type: 1, size: 100, distance: 15, units: "ft",
    style: "quarterInch", color: "#dbe6f2", alpha: 0.32, thickness: 2
  });
  assert.ok(map.spawns.length >= 2);
  assert.ok(map.scenario.brief.trim() && map.scenario.objectives.length && map.scenario.tacticalNotes.length);
  const required = scene.flags["ballistic-asphalt"].requiredPublications;
  for (const id of required) assert.ok(Object.hasOwn(PUBLICATIONS, id), id);
  const kinds = new Set(regions.map(r => r.kind));
  assert.ok(kinds.has(encounters[map.key]), map.key);
  if (kinds.has("slope")) assert.ok(required.includes(SLOPE_SOURCE.publication));
  if (ATLAS_TERRAIN_KINDS.some(kind => kinds.has(kind)) || regions.some(r => r.steepSideways)) {
    assert.ok(required.includes(ROAD_ATLAS_SOURCE.publication));
  }
});
