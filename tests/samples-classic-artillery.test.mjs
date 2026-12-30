// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {resetGameplay, driver, vehicle, command, gm, owner, setSaved} from "./support/gameplay-fixture.mjs";
import {CLASSIC_MAP_BY_KEY} from "../module/data/samples/classic/maps.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute, encounter} from "../module/services/gameplay.mjs";

for (const [id, turn, distance] of [["emberline", 7, 11], ["rimehook", 6, 12.4]]) {
  test(id + " journal macro fires the scheduled battery through the GM service", async () => {
    resetGameplay();
    const map = CLASSIC_MAP_BY_KEY["cm-stop-" + id];
    const crew = driver("Range driver"), car = vehicle("Range car", crew, {body: "midsize", plant: "car3"});
    game.actors.push(crew, car);
    await command("build", car);
    car.system.speed = 30;
    await command("start", car, {participants: [car.uuid]});
    setSaved({...encounter(), turn, phase: 5});

    const script = map.scenario.tacticalNotes.find(note => note.startsWith("await "));
    assert.ok(script);
    const requestAction = (action, actorUuid, payload) => ({action, actorUuid, payload});
    const request = await runInNewContext("(async () => { return " + script + " })()", {
      game: {ballisticAsphalt: {requestAction}}, canvas: {tokens: {controlled: [{actor: car}]}}
    });
    assert.equal(request.action, "fireArtillery");
    assert.equal(request.actorUuid, car.uuid);
    assert.equal(request.payload.batteryId, id);
    assert.equal(request.payload.targetKey, id + "-cross");
    assert.equal(request.payload.rangeMiles, distance * 15 / 5280);
    await assert.rejects(execute(request, owner), /Only the GM/);
    await assert.rejects(execute(request, gm), /Truck Stop/);

    const get = game.settings.get;
    const setting = publicationSettingKey("truck-stop-1983");
    assert(map.requiredPublications.includes("truck-stop-1983"));
    game.settings.get = (scope, key) => key === setting ? true : get(scope, key);
    // The fixture rolls six on 2d6. Sustained spotting makes the second shot hit.
    assert.match(await execute(request, gm), /vs 7 .*miss/);
    setSaved({...encounter(), turn: turn + 9});
    await assert.rejects(execute(request, gm), /reloading/);
    if (id === "rimehook") {
      setSaved({...encounter(), turn: 16});
      assert.match(await execute(request, gm), /vs 6 .*direct hit/);
    }
  });
}

for (const key of ["cm-arena-glasshouse", "cm-stop-emberline", "cm-stop-rimehook"]) {
  test(key + " warns before requesting an action without a selection", async () => {
    const script = CLASSIC_MAP_BY_KEY[key].scenario.tacticalNotes.find(note => note.includes(".requestAction("));
    const warnings = [], requests = [], controlled = [];
    const run = () => runInNewContext("(async () => { " + script + " })()", {
      canvas: {tokens: {controlled}},
      ui: {notifications: {warn: message => warnings.push(message)}},
      game: {ballisticAsphalt: {
        encounter: () => ({id: "trial", turn: 2, phase: 3}),
        requestAction: (...args) => requests.push(args)
      }}
    });
    await run();
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /select/i);
    assert.equal(requests.length, 0);

    const actor = {uuid: "Actor.car"};
    controlled.push({actor, document: {actor, uuid: "Token.car"}});
    await run();
    assert.equal(warnings.length, 1);
    assert.equal(requests.length, 1);
    const [action, uuid, payload] = requests[0];
    assert.equal(uuid, actor.uuid);
    if (key === "cm-arena-glasshouse") {
      assert.equal(action, "shootCeiling");
      assert.equal(payload.tokenUuid, "Token.car");
      assert.equal(payload.phase, "trial:2:3");
      assert.deepEqual([payload.itemId, payload.x, payload.y], ["WEAPON_ID", 20, 14]);
    } else assert.equal(action, "fireArtillery");
  });
}
