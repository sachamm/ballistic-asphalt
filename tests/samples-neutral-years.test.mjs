// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { CLASSIC_DRIVERS } from "../module/data/samples/classic/drivers.mjs";
import { CLASSIC_MAPS, CLASSIC_MAP_BY_KEY } from "../module/data/samples/classic/maps.mjs";
import { CLASSIC_VEHICLES } from "../module/data/samples/classic/vehicles.mjs";
import { DELUXE_DRIVERS } from "../module/data/samples/deluxe/drivers.mjs";
import { DELUXE_MAPS } from "../module/data/samples/deluxe/maps.mjs";
import { DELUXE_HEAVY_VEHICLES } from "../module/data/samples/deluxe/vehicles-heavy.mjs";
import { DELUXE_LIGHT_VEHICLES } from "../module/data/samples/deluxe/vehicles-light.mjs";

const vehicles = [...CLASSIC_VEHICLES, ...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES];
const drivers = [...CLASSIC_DRIVERS, ...DELUXE_DRIVERS];
const maps = [...CLASSIC_MAPS, ...DELUXE_MAPS];

// Publisher catalog titles carry a year of their own and may be cited.
// Only text counts: map geometry may hold any number.
const text = value => typeof value === "string" ? [value]
  : value && typeof value === "object" ? Object.values(value).flatMap(text) : [];
const withoutTitles = value => text(value).join("\n").replace(/\b20\d\d(?= Catalog\b)/g, "");
const storyYear = /\b20[2-9]\d\b/;

test("No sample vehicle, driver or map carries the old setting year", () => {
  for (const [kind, samples] of Object.entries({ vehicles, drivers, maps })) {
    assert.ok(samples.length, kind);
    for (const sample of samples) assert.ok(!withoutTitles(sample).includes("2034"), sample.key);
  }
});

test("Sample copy and stories name no in-world year", () => {
  for (const v of vehicles) {
    assert.match(v.marketing.modelYear, /^(?:Mark|Series) [IV]+$|^Spec [A-Z]$/, v.key);
    assert.doesNotMatch(withoutTitles([v.roleSummary, v.marketing]), storyYear, v.key);
  }
  for (const d of drivers) {
    assert.doesNotMatch(withoutTitles([d.backstory, d.campaign?.log, d.carInventory]), storyYear, d.key);
  }
  // Objectives and tactical notes are left out because they quote pixel coordinates.
  for (const m of maps) assert.doesNotMatch(withoutTitles([m.summary, m.scenario?.brief]), storyYear, m.key);
});

test("Seedfall turns on faulty frost trials", () => {
  const seedfall = CLASSIC_MAP_BY_KEY["cm-off-seedfall"];
  assert.doesNotMatch(JSON.stringify(seedfall), /blight/i);
  assert.match(seedfall.scenario.brief, /cold store/);
  assert.match(seedfall.scenario.brief, /frost trials/);
});
