// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {DELUXE_HEAVY_VEHICLES, resolveHeavyVehicleItem} from "../module/data/samples/deluxe/vehicles-heavy.mjs";
import {DELUXE_LIGHT_VEHICLES} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {buildVehicleActorData} from "../module/services/sample-library.mjs";
import {verifyDeluxeVehicle} from "./support/deluxe-1985-verifier.mjs";
import {coupledTrailerActor} from "../module/services/trailers.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, command, scene} from "./support/gameplay-fixture.mjs";

const catalog = new Map([...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES].map(v => [v.key, v]));

function setup() {
  resetGameplay();
  const get = game.settings.get;
  game.settings.get = (scope, key) => key.startsWith("publication-") ? true : get(scope, key);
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

test("each heavy sample builds with its advertised crew and passengers", async () => {
  for (const sample of DELUXE_HEAVY_VEHICLES) {
    setup();
    await build(sample.key);
  }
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
