// SPDX-License-Identifier: GPL-3.0-only
// Local checkpoint characterization, not atomicity or movement-rule oracles.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,prepareVehicleMove,previewMove,movementPreviewFeedback,clearPreview,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,documents,saved,scene,driver,vehicle,token,command,owner,gm} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture() {
  const pilot=driver("Pilot"),otherPilot=driver("Other pilot"),car=vehicle("Car",pilot),other=vehicle("Other",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);car.system.speed=10;
  const source=token(car,150,500,0);token(other,900,900,0);canvas.scene=scene;await command("start");
  Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});
  return {car,other,source,payload:{tokenUuid:source.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
const state=()=>JSON.stringify({world:worldSnapshot(),sceneId:scene.id,grid:scene.grid});
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))if(d.update){const original=d.update;d.update=async function(...args){writes.push({id:d.id,patch:structuredClone(args[0])});return original.apply(this,args);};restore.push(()=>d.update=original);}
  const set=game.settings.set;game.settings.set=async(...args)=>{writes.push({kind:"Setting"});return set(...args);};restore.push(()=>game.settings.set=set);
  const roll=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=roll);
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
const changes=[
  ["X",f=>f.source.x++],["Y",f=>f.source.y++],["rotation",f=>f.source.rotation=15],
  ["width",f=>f.source.width=.75],["height",f=>f.source.height=1.25],
  ["grid size",()=>scene.grid.size=83],["grid distance",()=>scene.grid.distance=12],
  ["scene identity",()=>scene.id="replaced-scene"]
];
for(const [name,change]of changes)for(const stage of ["early-gather","final-gather","early-return","final-return"])test(`${name} change during ${stage} stops further movement effects`,async()=>{
  const f=await fixture(),trace=observe(),resolve=fromUuid;let calls=0,afterInjection;
  const final=stage.startsWith("final"),inject=()=>{assert.equal(afterInjection,undefined);change(f);afterInjection=state();};
  if(stage.endsWith("gather"))globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid)calls++;if(uuid===f.other.uuid&&calls===(final?2:1)&&afterInjection===undefined){await Promise.resolve();inject();}return resolve(uuid);};
  else {
    const schema=f.source.constructor.schema,rotation=schema.getField("rotation"),field=Object.assign(Object.create(Object.getPrototypeOf(rotation)),rotation,{validate(value){const result=rotation.validate(value);if(++calls===(final?2:1))queueMicrotask(inject);return result;}});
    f.source.constructor={schema:{getField:key=>key==="rotation"?field:schema.getField(key)}};
  }
  try {
    await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),/position, size or scene changed/);
    assert.notEqual(afterInjection,undefined);assert.equal(state(),afterInjection);assert.equal(trace.writes.length,final?1:0);assert.deepEqual(trace.rolls,[]);
    if(final)assert(Object.hasOwn(trace.writes[0].patch,"system.equipmentHandling"));
    assert.equal(f.car.system.turnState.spent,0);assert.equal(saved.movementStarted,false);
  }finally{globalThis.fromUuid=resolve;trace.stop();}
});
for(const [name,change]of changes)for(const stage of ["gather","return"])test(`Preview rejects ${name} changed during ${stage} without drawing or writes`,async()=>{
  const f=await fixture(),trace=observe(),resolve=fromUuid;let injected=false,afterInjection,drawn=0;
  const inject=()=>{change(f);injected=true;afterInjection=state();};
  globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};canvas.controls={addChild(){throw new Error("Unexpected graphic");}};
  if(stage==="gather")globalThis.fromUuid=async uuid=>{if(uuid===f.other.uuid&&!injected){await Promise.resolve();inject();}return resolve(uuid);};
  else {
    const schema=f.source.constructor.schema,rotation=schema.getField("rotation"),field=Object.assign(Object.create(Object.getPrototypeOf(rotation)),rotation,{validate(value){const result=rotation.validate(value);queueMicrotask(inject);return result;}});
    f.source.constructor={schema:{getField:key=>key==="rotation"?field:schema.getField(key)}};
  }
  try {
    await assert.rejects(previewMove(f.car,f.payload,owner,{origin:"geometry-check"}),/position, size or scene changed/);
    assert(injected);assert.equal(state(),afterInjection);assert.equal(drawn,0);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);
    const feedback=movementPreviewFeedback(f.car.uuid);assert.equal(feedback.status,"rejected");assert.match(feedback.message,/position, size or scene changed/);
  }finally{globalThis.fromUuid=resolve;clearPreview();trace.stop();}
});
test("changes before source capture and handling-refresh changes rebuild from their fresh geometry",async()=>{
  const f=await fixture(),resolve=fromUuid,update=f.car.update;let injected=false,refreshed=false;
  globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid&&!injected){await Promise.resolve();f.source.x++;injected=true;}return resolve(uuid);};
  f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling")){f.source.x+=2;refreshed=true;}return result;};
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert(injected&&refreshed);assert.equal(f.source.x,153);assert.equal(f.source.y,400);assert.equal(f.car.system.turnState.spent,1);}
  finally{globalThis.fromUuid=resolve;f.car.update=update;}
});
test("saved geometry checkpoints ignore interpolated display fields and unrelated source properties",async()=>{
  const f=await fixture(),resolve=fromUuid,source=f.source.toObject(true);f.source.toObject=()=>structuredClone(source);
  globalThis.fromUuid=async uuid=>{if(uuid===f.other.uuid){await Promise.resolve();Object.assign(f.source,{x:999,y:777,rotation:123,width:2,height:2,alpha:.25});}return resolve(uuid);};
  try{const plan=await prepareVehicleMove(f.car,f.payload,gm);assert.deepEqual(plan.sourceGeometry,{sceneId:scene.id,x:150,y:500,rotation:0,width:.5,height:1,gridSize:100,gridDistance:15});assert.equal(plan.tokenPatch.x,150);assert.equal(plan.tokenPatch.y,400);}
  finally{globalThis.fromUuid=resolve;}
});
