// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {filterPreviewSnapshot} from "../module/sheets/preview-core.mjs";
import {encounterActionDescriptors} from "../module/sheets/view-models/encounter-actions.mjs";
import {buildVehicleSchematicVM} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {buildPublicVehicleVM} from "../module/sheets/view-models/public-vehicle-vm.mjs";

function vehicle(index) {
  const id = `car${index}`, driverId = `driver${index}`;
  const items = Array.from({length:20}, (_, i) => ({
    id:`${id}-${i}`, name:`Fitting ${i}`, type:i < 4 ? "weapon" : "component",
    system:i < 4
      ? {kind:"projectile", mount:["front","left","right","rear"][i], spaces:1, weight:50, lastFired:"race:1:1"}
      : {kind:"weaponLink", weight:0}
  }));
  return {
    uuid:`Actor.${id}`, name:id, type:"vehicle", items,
    system:{design:{body:"midsize"}, speed:30 + index * 5, acceleration:10, topSpeed:100,
      crew:[{actorId:driverId,role:"driver"}], turnState:{phase:"race:1:1",spent:0}},
    crewActors:[{id:driverId, uuid:`Actor.${driverId}`, type:"driver", system:{health:{value:3}}}]
  };
}

test("12 vehicles and 100 hazards: combined view-model p95 stays below 50 ms", t => {
  const participants = Array.from({length:12}, (_, i) => vehicle(i));
  const state = {active:true, id:"race", turn:1, phase:1, participants:participants.map(p => p.uuid)};
  const user = {id:"player", isGM:false};
  const snapshot = {hazards:Array.from({length:100}, (_, i) => ({
    kind:"debris", x:i % 10, y:Math.floor(i / 10), drawing:{id:`debris${i}`, hidden:i % 10 === 0}
  }))};

  function buildScene() {
    // Descriptors forward the snapshot. Include the actual visibility pass once per scene.
    const filteredSceneSnapshot = filterPreviewSnapshot(snapshot, user);
    return participants.map(actor => {
      const {items, crewActors} = actor;
      return {
        bar:encounterActionDescriptors({state, actor, items, crewActors, participants, filteredSceneSnapshot, user}),
        schematic:buildVehicleSchematicVM({vehicle:actor, items}),
        exterior:buildPublicVehicleVM({vehicle:actor, items, state})
      };
    });
  }

  for (const {bar, schematic, exterior} of buildScene()) {
    assert.equal(bar.status, "ready");
    assert.equal(bar.actions.find(action => action.id === "attack").previewSpec.scene.hazards.length, 90);
    assert.equal(schematic.totals.unavailable, false);
    assert.equal(schematic.zeroSpaceRail.length, 16);
    assert.equal(exterior.knownWeapons.length, 4);
  }
  for (let i = 0; i < 10; i++) buildScene();
  function measure() {
    const samples = Array.from({length:60}, () => {
      const start = performance.now();
      buildScene();
      return performance.now() - start;
    }).sort((a,b) => a - b);
    const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
    t.diagnostic(`Combined scene p95 ${p95.toFixed(2)} ms over ${samples.length} samples`);
    return p95;
  }
  // Parallel test workers can preempt this process. Confirm a miss with one
  // complete second window, retaining all samples in each reported percentile.
  let p95 = measure();
  if (p95 >= 50) p95 = measure();
  assert.ok(p95 < 50, `Combined scene p95 was ${p95.toFixed(2)} ms`);
});
