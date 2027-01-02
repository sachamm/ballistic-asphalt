// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { CLASSIC_DRIVERS } from "../module/data/samples/classic/drivers.mjs";
import { CLASSIC_VEHICLE_ROSTER } from "../module/data/samples/classic/catalog-roster.mjs";
import { CLASSIC_HEAVY_VEHICLES as fleet, CLASSIC_HEAVY_VEHICLE_BY_KEY as byKey,
  CLASSIC_TRACTOR_BY_TRAILER as pairings } from "../module/data/samples/classic/vehicles-heavy.mjs";
import { resolveClassicVehicleItem } from "../module/data/samples/classic/vehicle-items.mjs";
import { divisionForCost } from "../module/data/samples/deluxe/catalog-roster.mjs";
import { requireAllowedStockDesign } from "../module/data/stock-designs.mjs";
import { isSemiFlatbed, isSemiTrailer, isTractorBody } from "../module/rules/big-rigs.mjs";
import { isTruckCab, isBusBody } from "../module/rules/oversized.mjs";
import { vehicleSkill, vehicleFamily } from "../module/rules/vehicles.mjs";
import { characterSkill } from "../module/rules/characters.mjs";
import { construction } from "../module/rules/construction.mjs";
import { buildVehicleActorData, buildBrochureJournalData } from "../module/services/sample-library.mjs";
import { designFor } from "../module/services/gameplay.mjs";
import { coupledTrailerActor } from "../module/services/trailers.mjs";
import { resetGameplay, driver, vehicle, command, token, scene } from "./support/gameplay-fixture.mjs";

const bodies = {
  truck: isTruckCab, bus: isBusBody, tractor: isTractorBody, trailer: isSemiTrailer,
  flatbed: isSemiFlatbed, helicopter: body => vehicleFamily(body) === "helicopter"
};
const allowed = new Set(["classic-2014", "compendium-2e-1990"]);

test("Classic heavy and air designs match the driver inventory and permitted publications", () => {
  const plans = CLASSIC_VEHICLE_ROSTER.filter(p => Object.hasOwn(bodies, p.family));
  assert.equal(plans.length, 15);
  assert.deepEqual(fleet.map(v => v.key), plans.map(p => p.key));
  assert.ok(fleet.some(v => v.design.body === "semiDualFlatbed"));
  for (const plan of plans) {
    const v = byKey[plan.key];
    assert.ok(Object.isFrozen(v.design) && Object.isFrozen(v.marketing.highlights));
    for (const field of ["name", "family", "role", "division", "ruleset"]) {
      assert.equal(v[field], plan[field], v.key + " " + field);
    }
    assert.ok(bodies[v.family](v.design.body), v.key);
    requireAllowedStockDesign(v, allowed, { ruleset: v.ruleset });
    const person = CLASSIC_DRIVERS.find(d => d.carInventory.some(i => i.vehicleKey === v.key));
    const trailer = isSemiTrailer(v.design.body);
    assert.equal(v.crew, trailer ? 0 : 1, v.key);
    const powered = trailer ? byKey[pairings[v.key]] : v;
    assert.ok(person.carInventory.some(i => i.vehicleKey === powered.key), v.key);
    assert.ok(characterSkill(person, vehicleSkill(powered.design)) >= 0, v.key);
  }
});

function setup() {
  resetGameplay({ ruleset: "classic-2014" });
  const get = game.settings.get;
  game.settings.get = (scope, key) => key.startsWith("publication-")
    ? allowed.has(key.slice("publication-".length)) : get(scope, key);
  canvas.scene = scene;
}

function points(map, field) {
  return Object.fromEntries(Object.entries(map).map(([face, pool]) => [face, pool[field]]));
}

async function build(v) {
  const roles = [
    ...Array(v.crew).fill("driver"), ...Array(v.gunners).fill("gunner"),
    ...Array(v.passengers + (v.design.luxuryPassengers ?? 0)).fill("passenger")
  ];
  const crew = roles.map(role => {
    const person = driver(role);
    game.actors.push(person);
    return { role, actorId: person.id };
  });
  const items = v.items.map(resolveClassicVehicleItem);
  const { system } = buildVehicleActorData(v, { items, crew });
  const stats = construction({
    ...system.design, ruleset: v.ruleset, items, crew: v.crew + v.gunners,
    gunners: v.gunners, passengers: v.passengers,
    armor: points(system.armor, "max"), metal: points(system.armor, "metalMax"),
    bedBoxArmor: points(system.bedBoxArmor, "max"), bedBoxMetal: points(system.bedBoxArmor, "metalMax")
  });
  assert.ok(stats.valid, v.key + " " + stats.errors.join(", "));
  assert.equal(divisionForCost(stats.cost), v.division, v.key);
  const payload = buildVehicleActorData(v, { items, stats, crew });
  const actor = vehicle(v.name, { id: "unassigned" });
  Object.assign(actor.system, payload.system);
  actor.items.splice(0);
  game.actors.push(actor);
  await actor.createEmbeddedDocuments("Item", payload.items);
  await command("build", actor);
  assert.equal(actor.system.initialized, true, v.key);
  const actual = designFor(actor);
  assert.ok(actual.valid, v.key + " " + actual.errors.join(", "));
  for (const key of ["cost", "weight", "acceleration", "topSpeed", "handlingClass"]) {
    assert.equal(actual[key], stats[key], v.key + " " + key);
  }
  return actor;
}

test("Classic heavy fleet initializes with advertised occupants, stats and illustrated brochures", async () => {
  for (const v of fleet) {
    setup();
    const actor = await build(v);
    const stats = designFor(actor);
    const manufacturerName = v.name.split(" ")[0];
    assert.equal(v.manufacturer, manufacturerName.toLowerCase());
    const html = buildBrochureJournalData(v, { stats, manufacturerName }).pages[0].text.content;
    assert.ok(v.marketing.brochureCopy.trim() && v.marketing.highlights.length && v.marketing.tagline.trim());
    for (const value of [v.image, v.name, v.marketing.modelYear, "$" + stats.cost.toLocaleString("en-US")]) {
      assert.ok(html.includes(value), v.key + " " + value);
    }
    assert.doesNotMatch(html, /\b(?:NaN|undefined)\b/);
    if (isSemiTrailer(v.design.body)) {
      assert.ok(html.includes("Empty weight:</strong> " + stats.weight.toLocaleString("en-US") + " lb"), v.key);
      assert.match(html, /tractor power plant limits the combined weight/);
      assert.match(html, /coupled tractor and load/);
      assert.doesNotMatch(html, /Top speed \/ Acceleration|Handling class:|\/ 0 lb/);
    }
    const path = "assets/samples/classic/vehicles/" + v.key + ".jpg";
    assert.equal(v.image, "systems/ballistic-asphalt/" + path);
  }
});

test("Classic heavy and air illustrations have distinct hashes and matching credits", () => {
  const sources = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split(/\r?\n/);
  const hashes = new Set();
  for (const v of fleet) {
    const path = "assets/samples/classic/vehicles/" + v.key + ".jpg";
    const bytes = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const rows = sources.filter(line => line.includes(path));
    assert.equal(rows.length, 1, path);
    assert.equal(rows[0].split("|").at(-2).trim(), "`" + hash + "`", path);
    hashes.add(hash);
  }
  assert.equal(hashes.size, fleet.length);
});

test("Classic helicopter brochures match occupied lift, cabin space and handling", async () => {
  for (const [key, spareLift, interior, handling] of [
    ["cv-samara", 1675, 3, 2], ["cv-crown", 6295, 6, 2],
    ["cv-snag", 2622, 2, 3], ["cv-ash", 1235, 1.5, 3]
  ]) {
    setup();
    const stats = designFor(await build(byKey[key]));
    assert.equal(stats.maxLoad - stats.weight, spareLift, key);
    assert.equal(stats.spaces - stats.usedSpaces, interior, key);
    assert.equal(stats.handlingClass, handling, key);
    if (key === "cv-samara" || key === "cv-crown") {
      const items = byKey[key].items.map(resolveClassicVehicleItem);
      const doors = items.filter(i => i.system.kind === "cargoDoor");
      assert.deepEqual(doors.map(i => i.system.mount), ["right"]);
      assert.equal(stats.cost, key === "cv-samara" ? 47400 : 73200);
    }
    if (key === "cv-crown") assert.equal(stats.cargoSpaces - stats.cargoUsed, 3);
  }
});

test("Classic bakery and refrigerated freight fit the advertised limits with loaded weapons", async () => {
  for (const [key, spaces, weight] of [["cv-breadline", 29, 5019], ["cv-cask", 24, 5431]]) {
    for (const [extraSpaces, extraWeight] of [[0, 0], [1, 0], [0, 1]]) {
      setup();
      const truck = await build(byKey[key]);
      const empty = designFor(truck);
      assert.equal(empty.cargoSpaces - empty.cargoUsed, spaces, key);
      assert.equal(empty.maxLoad - empty.weight, weight, key);
      await truck.createEmbeddedDocuments("Item", [{
        type: "component", name: "Crated goods",
        system: { location: "cargo", quantity: 1, spaces: spaces + extraSpaces, weight: weight + extraWeight }
      }]);
      const loaded = designFor(truck);
      // Loose cargo can overflow into the cab. Only the bed has the advertised storage conditions.
      assert.equal(loaded.cargoUsed - loaded.cargoSpaces, extraSpaces, key);
      assert.equal(loaded.weight - loaded.maxLoad, extraWeight, key);
      assert.equal(loaded.valid, extraWeight === 0, key);
      if (extraWeight) assert.ok(loaded.errors.includes("Maximum chassis load exceeded."), key);
      if (loaded.valid) assert.ok(loaded.acceleration > 0, key);
    }
  }
  setup();
  const shuttle = await build(byKey["cv-stave"]);
  assert.equal(shuttle.system.crew.filter(m => m.role === "passenger").length, 20);
  const stats = designFor(shuttle);
  assert.equal(stats.spaces - stats.usedSpaces, 3);
});

test("All five assigned Classic rigs couple with freight, accelerate and uncouple", async () => {
  // Mail and bridge runs carry example freight. Expedition runs use the rated limit.
  const loads = {
    "cv-folio": { weight: 6000, spaces: 60, gross: 22911 },
    "cv-leaf": { weight: 24000, spaces: 60, gross: 40725 },
    "cv-binding": { weight: 36000, spaces: 44, gross: 52157 },
    "cv-index": { weight: 59040, spaces: 48, gross: 80000 },
    "cv-atlas": { weight: 59760, spaces: 70, gross: 80000 }
  };
  assert.deepEqual(Object.keys(pairings).sort(), Object.keys(loads).sort());
  for (const [trailerKey, tractorKey] of Object.entries(pairings)) {
    setup();
    const tractor = await build(byKey[tractorKey]);
    const trailer = await build(byKey[trailerKey]);
    const { weight, spaces, gross } = loads[trailerKey];
    const empty = designFor(trailer);
    await trailer.createEmbeddedDocuments("Item", [{
      type: "component", name: "Test freight", system: { location: "cargo", weight, spaces, quantity: 1 }
    }]);
    const loaded = designFor(trailer);
    assert.ok(loaded.valid, trailerKey + " " + loaded.errors.join(", "));
    assert.equal(loaded.weight, empty.weight + weight);
    assert.equal(designFor(tractor).weight + loaded.weight, gross, trailerKey);
    token(tractor, 300, 300, 0);
    token(trailer, 600, 600, 90);
    await command("coupleTrailer", tractor, { trailerUuid: trailer.uuid });
    assert.equal(coupledTrailerActor(tractor), trailer);
    const rig = designFor(tractor);
    assert.ok(rig.valid && rig.acceleration > 0, tractorKey + " with " + trailerKey);
    if (trailerKey === "cv-folio") assert.equal(rig.topSpeed, 125);
    if (gross === 80000) {
      await trailer.createEmbeddedDocuments("Item", [{
        type: "component", name: "Extra freight", system: { location: "cargo", weight: 1, spaces: 0, quantity: 1 }
      }]);
      assert.equal(designFor(trailer).weight, loaded.weight + 1);
      const overloaded = designFor(tractor);
      assert.equal(overloaded.valid, false, trailerKey);
      assert.equal(overloaded.acceleration, 0, trailerKey);
    }
    await command("coupleTrailer", tractor, { uncouple: true });
    assert.equal(coupledTrailerActor(tractor), null);
  }
});
