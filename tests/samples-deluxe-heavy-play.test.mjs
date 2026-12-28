// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {DELUXE_HEAVY_VEHICLES, resolveHeavyVehicleItem} from "../module/data/samples/deluxe/vehicles-heavy.mjs";
import {DELUXE_LIGHT_VEHICLES} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {buildBrochureJournalData, buildVehicleActorData} from "../module/services/sample-library.mjs";
import {verifyDeluxeVehicle} from "./support/deluxe-1985-verifier.mjs";
import {coupledTrailerActor} from "../module/services/trailers.mjs";
import {CLASSIC_RULESET, DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, command, scene} from "./support/gameplay-fixture.mjs";

const catalog = new Map([...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES].map(v => [v.key, v]));

const publications = new Set(["publication-compendium-2e-1990", "publication-truck-stop-1983"]);

function setup(ruleset = CLASSIC_RULESET) {
  resetGameplay({ruleset});
  const get = game.settings.get;
  game.settings.get = (scope, key) => key.startsWith("publication-") ? publications.has(key) : get(scope, key);
  canvas.scene = scene;
}

async function build(key) {
  const sample = catalog.get(key);
  const roles = [
    ...Array(sample.crew).fill("driver"),
    ...Array(sample.gunners).fill("gunner"),
    ...Array(sample.passengers + (sample.design.luxuryPassengers ?? 0)).fill("passenger")
  ];
  const crew = roles.map(role => {
    const person = driver(role);
    game.actors.push(person);
    return { role, actorId: person.id };
  });
  const stats = verifyDeluxeVehicle(sample);
  const payload = buildVehicleActorData(sample, { crew, stats, items: sample.items.map(resolveHeavyVehicleItem) });
  const actor = vehicle(sample.name, {id: "unassigned"});
  Object.assign(actor.system, payload.system);
  actor.items.splice(0);
  game.actors.push(actor);
  await actor.createEmbeddedDocuments("Item", payload.items);
  await command("build", actor);
  assert.equal(actor.system.initialized, true, key);
  assert.equal(designFor(actor).weight, stats.weight, key);
  return actor;
}

test("Compendium and Truck Stop suffice for all heavy builds with advertised occupants", async () => {
  for (const sample of DELUXE_HEAVY_VEHICLES) {
    setup();
    await build(sample.key);
  }
});

test("rescue winches use the right door and the Goshawk pays for its opening", async () => {
  for (const key of ["v-hel-small-d60", "v-hel-std-d100", "v-hel-trn-unl"]) {
    setup();
    const actor = await build(key);
    const mounts = kind => [...actor.items].filter(i => i.system.kind === kind).map(i => i.system.mount);
    assert.deepEqual(mounts("winch"), ["right"], key);
    assert.deepEqual(mounts("cargoDoor"), key === "v-hel-small-d60" ? ["right"] : [], key);
  }
  const sample = catalog.get("v-hel-small-d60");
  const stats = verifyDeluxeVehicle(sample);
  assert.equal(stats.cost, 48300);
  assert.equal(stats.weight, 7450);
  assert.equal(stats.maxLoad - stats.weight, 550);
  assert.equal(stats.spaces - stats.usedSpaces, 2);
  const brochure = buildBrochureJournalData(sample, { stats });
  assert.match(brochure.pages[0].text.content, /550 pounds to spare/);
  assert.match(brochure.pages[0].text.content, /550 lb of spare lift/);
});

test("car trailer pairings and all twelve tractor combinations couple with positive acceleration and uncouple", async () => {
  const pairs = [
    ["v-cyc-courier-d5", "v-trl-mini-d5"],
    ["v-wgn-utility-d15", "v-trl-flat-d10"],
    ["v-10w-chilled-d40", "v-trl-van-d20"],
    ["v-10w-chilled-d40", "v-trl-reefer-d30"]
  ];
  for (const key of catalog.keys()) {
    if (!key.startsWith("v-trc-")) continue;
    for (const trailer of catalog.keys()) if (trailer.startsWith("v-semi-")) pairs.push([key, trailer]);
  }
  assert.equal(pairs.length, 16);
  for (const [tractorKey, trailerKey] of pairs) {
    setup();
    const tractor = await build(tractorKey);
    const trailer = await build(trailerKey);
    token(tractor, 300, 300, 0);
    token(trailer, 600, 600, 90);
    await command("coupleTrailer", tractor, { trailerUuid: trailer.uuid });
    assert.equal(coupledTrailerActor(tractor), trailer);
    const rig = designFor(tractor);
    assert(rig.valid && rig.acceleration > 0, tractorKey + " with " + trailerKey);
    await command("coupleTrailer", tractor, { uncouple: true });
    assert.equal(coupledTrailerActor(tractor), null);
  }
});

test("Frost-25 fits 35 Deluxe or 32 Compendium freight spaces at the Deluxe weight limit", async () => {
  const key = "v-trl-reefer-d30";
  const stats = verifyDeluxeVehicle(catalog.get(key));
  assert.equal(stats.spaces - stats.usedSpaces, 35);
  const freight = stats.maxLoad - stats.weight;
  assert.equal(freight, 2163);
  const brochure = buildBrochureJournalData(catalog.get(key), { stats });
  assert.match(brochure.pages[0].text.content, /35 freight spaces.*Compendium builder.*32 spaces and 2,163 lb/);
  for (const [ruleset, capacity, maxLoad] of [[CLASSIC_RULESET, 39, 11900], [DELUXE_RULESET, 42, 10710]]) {
    const limit = capacity - 7;
    for (const spaces of [limit, limit + 1]) {
      setup(ruleset);
      const trailer = await build(key);
      await trailer.createEmbeddedDocuments("Item", [{
        type: "component", name: "Refrigerated cargo",
        system: { location: "cargo", weight: freight, spaces, quantity: 1 }
      }]);
      const loaded = designFor(trailer);
      assert.equal(loaded.weight, 10710);
      assert.equal(loaded.spaces, capacity);
      assert.equal(loaded.maxLoad, maxLoad);
      assert.equal(loaded.valid, spaces === limit);
      if (spaces > limit) assert(loaded.errors.includes("Interior space exceeded."));
    }
  }
});
