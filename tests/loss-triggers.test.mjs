// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,scene,token,gun,saved,observer} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {checkSensor,monitor,signalledWeapons} from "../module/rules/loss-triggers.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-catalog-2038-1988"||get(s,k);
});

async function rig(kind="damageSensor") {
  const p=driver("Crew"),a=vehicle("Car",p);game.actors.push(a,p);
  token(a,500,700,0);canvas.scene=scene;
  const watched=await gun(a);
  await command("preset",a,{preset:"smoke"});const w=a.items.at(-1);
  await command("preset",a,{preset:kind});const t=a.items.at(-1);
  const payload={itemId:t.id,target:kind==="damageSensor"?watched.id:p.id,members:[w.id]};
  const wire=(change={})=>command("wireTrigger",a,{...payload,...change});
  const start=async()=>{await wire();await command("build",a);await command("start");};
  const hit=()=>saved.pending.push({actorUuid:kind==="damageSensor"?a.uuid:p.uuid,weapon:true,amount:1,side:"front",
    travelHeading:0,...(kind==="damageSensor"?{directItemId:watched.id}:{})});
  return {a,p,w,t,payload,wire,start,hit,watched};
}

test("component loss fires the connected weapon once even for successive hits",async()=>{
  const {w,start,hit,watched}=await rig();await start();
  hit();hit();await command("next");
  assert.equal(watched.system.durability.value,1);
  assert.equal(w.system.ammunition.value,9);assert.equal(scene.drawings.length,1);
});
test("the hit destroying a watched part can fire a forward gun",async()=>{
  const {a,watched,wire}=await rig(),q=driver("Other"),b=vehicle("Target",q);
  game.actors.push(q,b);token(b,500,200,180);
  await gun(a);const reply=a.items.at(-1);reply.system.toHit=2;
  await wire({members:[reply.id]});
  await command("build",a);await command("build",b);await command("start");
  saved.pending.push({actorUuid:a.uuid,weapon:true,amount:3,side:"front",travelHeading:0,directItemId:watched.id});
  const report=await command("next");
  assert.equal(watched.system.durability.value,0);
  assert.equal(reply.system.ammunition.value,19,report);assert.equal(b.system.armor.front.value,17);
});
test("deadman switch ignores a conscious injury, then fires on unconsciousness",async()=>{
  const {p,w,start,hit}=await rig("deadmanSwitch");await start();
  hit();await command("next");assert.equal(p.system.health.value,2);assert.equal(w.system.ammunition.value,10);
  hit();await command("next");assert.equal(p.system.health.value,1);assert.equal(w.system.ammunition.value,9);
});
test("a plant blast in the new turn can trip a deadman switch after queue resolution",async()=>{
  const {a,p,w,start}=await rig("deadmanSwitch");await start();
  for(let n=0;n<4;n++)await command("next");
  p.system.health.value=2;
  const plant=a.items.find(item=>item.system.kind==="plant");
  a.system.turnState.plantBlast={encounter:saved.id,turn:2,plant:plant.id};
  const result=await command("next");
  assert.equal(p.system.health.value,1);assert.equal(w.system.ammunition.value,9,result);
  assert.equal(w.system.lastFired,saved.id+":2");
});
test("wiring is owned, requires the right target and unique weapons, and locks during play",async()=>{
  const {a,p,t,w,wire,payload,start}=await rig();
  await assert.rejects(execute({action:"wireTrigger",actorUuid:a.uuid,payload},observer),/own/);
  await assert.rejects(wire({target:p.id}),/component/);await assert.rejects(wire({target:t.id}),/component/);
  await assert.rejects(wire({members:[w.id,w.id]}),/once/);
  await assert.rejects(wire({members:[t.id]}),/weapon/);
  await wire();await wire({target:"",members:[]});assert.equal(t.system.watchTarget,"");
  await start();await assert.rejects(wire(),/between encounters/);
});
test("crew removal, a broken switch or a lost gun invalidates the automatic response",async()=>{
  const {a,p,w,t,wire}=await rig("deadmanSwitch");await wire();
  const items=a.items.contents,read=()=>monitor(t,a.system,items,()=>p),before=read();
  p.system.health.value=0;
  const ready=()=>signalledWeapons(before,read(),a.system,items,"t");
  assert.deepEqual(ready(),[w]);w.system.durability.value=0;assert.deepEqual(ready(),[]);
  w.system.durability.value=1;t.system.durability.value=0;assert.deepEqual(ready(),[]);
  t.system.durability.value=1;a.system.crew[0].role="passenger";assert.deepEqual(ready(),[]);
  assert.throws(()=>checkSensor(t,a.system,items,()=>p,p.id,[w.id]),/crew/);
});
