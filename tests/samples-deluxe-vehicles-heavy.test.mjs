// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {DELUXE_VEHICLE_ROSTER, divisionForCost} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {DELUXE_DRIVERS} from "../module/data/samples/deluxe/drivers.mjs";
import {DELUXE_LIGHT_VEHICLES} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {
  DELUXE_HEAVY_VEHICLES as vehicles, DELUXE_HEAVY_VEHICLE_BY_KEY as byKey, resolveHeavyVehicleItem
} from "../module/data/samples/deluxe/vehicles-heavy.mjs";
import {verifyDeluxeVehicle} from "./support/deluxe-1985-verifier.mjs";
import {construction} from "../module/rules/construction.mjs";
import {buildVehicleActorData, buildBrochureJournalData} from "../module/services/sample-library.mjs";

test("the full Deluxe garage covers all 49 driver inventory keys and 11 divisions", () => {
  const roster = [...DELUXE_LIGHT_VEHICLES, ...vehicles];
  const inventory = new Set(DELUXE_DRIVERS.flatMap(d => d.carInventory.map(i => i.vehicleKey)));
  assert.equal(roster.length, 49);
  assert.equal(new Set(roster.map(v => v.division)).size, 11);
  assert.deepEqual(new Set(roster.map(v => v.key)), inventory);
  assert.equal(new Set(roster.map(v => v.marketing.headline)).size, 49);
  assert.equal(new Set(roster.map(v => v.marketing.tagline)).size, 49);
  for (const [i, vehicle] of vehicles.entries()) {
    const expected = DELUXE_VEHICLE_ROSTER[24 + i];
    for (const field of ["key","name","manufacturer","family","role","ruleset","division"]) {
      assert.equal(vehicle[field], expected[field], vehicle.key + " " + field);
    }
    assert.equal(vehicle.design.body, expected.body);
    assert.equal(byKey[vehicle.key], vehicle);
    assert(Object.isFrozen(vehicle.design) && Object.isFrozen(vehicle.marketing.highlights));
    assert.equal(vehicle.marketing.highlights.length, 4, vehicle.key);
    assert.equal(vehicle.marketing.brochureCopy.split("\n\n").length, 2, vehicle.key);
    assert(vehicle.roleSummary.length >= 80 && vehicle.roleSummary.length <= 160, vehicle.key);
  }
});

test("heavy and airborne designs retain division and weight through actor construction", () => {
  for (const v of vehicles) {
    const stats = verifyDeluxeVehicle(v);
    assert(stats.valid, v.key + " " + stats.errors.join(", "));
    assert.equal(divisionForCost(stats.cost), v.division, v.key);
    const items = v.items.map(resolveHeavyVehicleItem);
    const actor = buildVehicleActorData(v, { items, stats });
    const core = construction({
      ...actor.system.design, items: actor.items, crew: v.crew + v.gunners,
      passengers: v.passengers, gunners: v.gunners,
      armor: Object.fromEntries(Object.entries(actor.system.armor).map(([face, pool]) => [face, pool.max]))
    });
    assert(core.valid, v.key + " " + core.errors.join(", "));
    assert.equal(core.weight, stats.weight, v.key);
    // Deluxe charges 80% for the refrigerated conversion. Compendium charges 60%.
    assert.equal(core.cost + (v.design.trailerConversion === "reefer" ? 320 : 0), stats.cost, v.key);
    assert.equal(divisionForCost(core.cost), v.division, v.key);
    if (!v.design.plant) {
      assert.equal(stats.powerUnits, 0, v.key);
      assert.deepEqual(actor.system.power, { value: 0, max: 0 }, v.key);
    }
    assert.equal(actor.img, v.image);
    assert.equal(actor.system.design.wheels, v.design.wheels);
    const html = buildBrochureJournalData(v, { stats }).pages[0].text.content;
    if (v.family === "semiTrailer") {
      const label = v.gunners ? "Weight before freight" : "Empty weight";
      assert.ok(html.includes(label + ":</strong> " + stats.weight.toLocaleString("en-US") + " lb"), v.key);
      assert.match(html, /coupled tractor and load/);
      assert.doesNotMatch(html, /Top speed \/ Acceleration|Handling class:|\/ 0 lb/);
    }
    assert(html.includes(v.image) && html.includes(stats.cost.toLocaleString("en-US")), v.key);
    assert.doesNotMatch(html, /\b(?:NaN|undefined)\b/);
  }
});

test("Kestrel aircraft preserve the scout, rescue, patrol, transport and hybrid configurations", () => {
  const [scout, rescue, patrol, transport, hybrid] = vehicles.slice(-5);
  assert.equal(scout.design.stowaway, true);
  assert.equal(rescue.items.filter(i => i.preset === "skidStretcher").length, 2);
  assert(!rescue.items.map(resolveHeavyVehicleItem).some(i => i.type === "weapon"));
  assert.equal(patrol.items.find(i => i.preset === "laser").mount, "turret");
  assert.equal(transport.items.find(i => i.preset === "rotary").mount, "rear");
  assert.equal(hybrid.design.grasshopper, true);
  assert.deepEqual(vehicles.slice(-5).map(v => v.design.wheels), [0,0,0,0,4]);
});

test("all 25 heavy and airborne dealer illustrations match their unique provenance records", () => {
  const ledger = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split("\n");
  const hashes = new Set();
  for (const vehicle of vehicles) {
    const file = "assets/samples/deluxe/vehicles/" + vehicle.key + ".jpg";
    assert.equal(vehicle.image, "systems/ballistic-asphalt/" + file);
    const data = readFileSync(new URL("../" + file, import.meta.url));
    assert.equal(data.readUInt16BE(0), 0xffd8);
    // Baseline JPEG frame header stores height followed by width.
    const frame = data.indexOf(Buffer.from([0xff, 0xc0]));
    assert(frame > 0, file);
    assert.equal(data.readUInt16BE(frame + 5), 512, file);
    assert.equal(data.readUInt16BE(frame + 7), 768, file);
    const hash = createHash("sha256").update(data).digest("hex");
    const rows = ledger.filter(line => line.includes(file));
    assert.equal(rows.length, 1);
    assert(rows[0].includes(hash) && rows[0].includes("GPL-3.0-only"));
    assert(!hashes.has(hash));
    hashes.add(hash);
  }
});
