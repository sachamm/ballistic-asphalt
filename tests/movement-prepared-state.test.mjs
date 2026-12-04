// SPDX-License-Identifier: GPL-3.0-only
// Prepared-state coherence characterization, not a new movement-rule oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
async function fixture() {
  const pilot=driver("Pilot"),lastPilot=driver("Later pilot"),car=vehicle("Car",pilot),later=vehicle("Later participant",lastPilot);
  game.actors.push(pilot,lastPilot,car,later);car.system.speed=60;const source=token(car,150,500,0);canvas.scene=scene;await command("start");saved.participants=[car.uuid,later.uuid];
  return {car,later,source,payload:{tokenUuid:source.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
function acknowledge(f) {
  Object.assign(f.car.system.turnState,{spent:.25,maneuver:2,trace:[{x:1.75,y:5.75,rotation:0}],externalMarker:{"literal.key":["acknowledged",{preserve:true}]}});
  return structuredClone(f.car.system.turnState);
}
for(const stage of ["before capture","initial gathering","handling refresh","final gathering"])test(`ordinary Move retains the ${stage} turn state used by its final plan`,async()=>{
  const f=await fixture(),resolve=fromUuid,update=f.car.update;let lookups=0,acknowledged;
  if(stage==="before capture")acknowledged=acknowledge(f);
  else if(stage==="handling refresh") {
    f.car.system.equipmentHandling=-1;
    f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling"))acknowledged=acknowledge(f);return result;};
  } else globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid)lookups++;if(uuid===f.later.uuid&&lookups===(stage==="initial gathering"?1:2)&&!acknowledged){await Promise.resolve();acknowledged=acknowledge(f);}return resolve(uuid);};
  try {
    await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert(acknowledged);
    const state=f.car.system.turnState;
    assert.deepEqual(state.externalMarker,acknowledged.externalMarker);assert.equal(state.maneuver,2);assert.equal(state.spent,1.25);assert.equal(state.allowance,2);
    assert.deepEqual(state.trace.slice(0,acknowledged.trace.length),acknowledged.trace);
    assert.deepEqual(state.trace.at(-1),{x:1.75,y:4.5,rotation:0});assert.equal(f.source.y,400);
    assert.equal(state.phase,acknowledged.phase);assert.equal(state.turnStartSpeed,acknowledged.turnStartSpeed);assert.equal(saved.movementStarted,true);
  }finally{globalThis.fromUuid=resolve;f.car.update=update;}
});
