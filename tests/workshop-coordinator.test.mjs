// SPDX-License-Identifier: GPL-3.0-only
// The Catalogue's install queue (UI/UX Workbench spec §6.3, #965).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,gm} from "./support/gameplay-fixture.mjs";
import {resolveGmQuery} from "../module/services/gameplay.mjs";
import {WorkshopCoordinator,DRAFT_HELD} from "../module/sheets/workshop-coordinator.mjs";

const T="Actor.t";
// A record whose version is a plain string, and a GM that answers when told to.
function bench(options={}) {
  const actor={uuid:T,name:"Pat",v:"v0"},sent=[],notices=[],waiting=[];
  let id=0;
  const coordinator=new WorkshopCoordinator({resolve:uuid=>uuid===T?actor:null,version:record=>record.v,newId:()=>`operation-${++id}`,refusal:()=>options.refusal?.()??"",
    send:(action,uuid,payload)=>{sent.push({action,uuid,...payload});return new Promise((resolve,reject)=>waiting.push({resolve,reject}));}});
  coordinator.addEventListener("notice",event=>notices.push(event.detail));
  const answer=async(status,result={})=>{waiting.shift().resolve({status,result:{text:`${status}.`,...result}});await new Promise(setImmediate);};
  return {actor,sent,notices,waiting,coordinator,answer,add:key=>coordinator.install(T,{presetKey:key,destinationId:"carried"})};
}

test("installs go one at a time, each against the version the last answer named",async()=>{
  const b=bench(),done=[b.add("a"),b.add("b"),b.add("c")];
  assert.equal(b.sent.length,1);assert.equal(b.sent[0].baseActorVersion,"v0");assert.deepEqual(b.coordinator.entries(T).map(row=>row.status),["sending","queued","queued"]);
  await b.answer("complete",{resultingActorVersion:"v1"});
  assert.equal(b.sent[1].baseActorVersion,"v1","before the broadcast reaches this client");assert.equal(b.actor.v,"v0");
  await b.answer("complete",{resultingActorVersion:"v2"});assert.equal(b.sent[2].baseActorVersion,"v2");
  await b.answer("complete",{resultingActorVersion:"v3"});
  assert.deepEqual((await Promise.all(done)).map(row=>row.status),["complete","complete","complete"]);
  assert.equal(new Set(b.sent.map(row=>row.operationId)).size,3);assert.equal(b.coordinator.activeDraftRevision(T),0,"saved installs are no draft edits");
  assert.equal(b.notices.length,3);assert.equal(b.coordinator.busy(T),false);
});

test("a new run uses the last answer only until this client has caught up",async()=>{
  const b=bench();b.add("a");await b.answer("complete",{resultingActorVersion:"v1"});
  b.add("b");assert.equal(b.sent[1].baseActorVersion,"v1","still the older record here");await b.answer("complete",{resultingActorVersion:"v2"});
  b.actor.v="v1";b.coordinator.observe(T);b.add("c");assert.equal(b.sent[2].baseActorVersion,"v2","one broadcast behind");await b.answer("complete",{resultingActorVersion:"v3"});
  // Caught up, then everything removed again: the record is back at an older version for good.
  b.actor.v="v3";b.coordinator.observe(T);b.actor.v="v0";b.add("d");assert.equal(b.sent[3].baseActorVersion,"v0");await b.answer("complete",{resultingActorVersion:"v4"});
  b.actor.v="someone else";b.add("e");assert.equal(b.sent[4].baseActorVersion,"someone else");
});

test("a refusal cancels what waits, says so once and leaves the target usable",async()=>{
  const b=bench();b.add("a");const waiting=[b.add("b"),b.add("c")];
  await b.answer("failed",{text:"Too heavy."});
  assert.deepEqual((await Promise.all(waiting)).map(row=>row.status),["cancelled","cancelled"]);assert.equal(b.sent.length,1);
  assert.deepEqual(b.notices.map(row=>row.text),["Too heavy. 2 waiting installs were cancelled."]);
  assert.equal(b.coordinator.blockOf(T),null);b.add("d");assert.equal(b.sent.length,2);
});

for(const [name,stop] of [["partly saved",b=>b.answer("partial")],["unanswered",b=>b.answer("unconfirmed")],["lost",async b=>{b.waiting.shift().reject(new Error("socket"));await new Promise(setImmediate);}]])
test(`a ${name} install blocks the target until it is reconciled, and is never sent again`,async t=>{
  t.mock.method(console,"error",()=>{});
  const b=bench();b.add("a");b.add("b");await stop(b);
  const operationId=b.sent[0].operationId;
  assert.equal(b.sent.length,1);assert.equal(b.notices.length,1);assert.equal(b.coordinator.blockOf(T).operationId,operationId);
  assert.throws(()=>b.add("c"));assert.equal(b.sent.length,1);
  let check=b.coordinator.reconcile(T);assert.deepEqual([b.sent[1].action,b.sent[1].operationId,b.sent[1].mode],["reconcileInstall",operationId,"check"]);
  assert.throws(()=>b.add("c"),"nothing is sent during the check");
  await b.answer("unconfirmed");await check;assert.ok(b.coordinator.blockOf(T),"a check that gets no answer settles nothing");
  check=b.coordinator.reconcile(T,"finish");await b.answer("complete",{outcome:"complete"});await check;
  assert.equal(b.coordinator.blockOf(T),null);b.actor.v="v9";b.add("c");assert.equal(b.sent.at(-1).baseActorVersion,"v9");
});

test("a half-saved change found on the record itself also blocks installs while it is being reconciled",async()=>{
  const b=bench();
  b.actor.flags={"ballistic-asphalt":{operations:{"operation-old":{operationId:"operation-old",targetActorUuid:T,status:"partial",label:"adding a radio",steps:[{id:"a",label:"a",kind:"update",fields:[{path:"v",before:"x",after:"y"}],items:[]}]}}}};
  assert.throws(()=>b.add("a"),/partly saved/);const check=b.coordinator.reconcile(T,"finish");
  assert.throws(()=>b.add("a"),/partly saved/);assert.equal(b.coordinator.blockOf(T).operationId,"operation-old");
  delete b.actor.flags;await b.answer("complete");await check;assert.equal(b.coordinator.blockOf(T),null);
  b.add("a");assert.equal(b.sent.at(-1).action,"installCataloguePreset");
});

test("an unsaved draft stops immediate installs and cancels the ones not sent yet",async()=>{
  const b=bench(),editor={};b.add("a");const second=b.add("b");
  b.coordinator.touchDraft(T,editor);assert.equal((await second).status,"cancelled");assert.equal(b.coordinator.activeDraftRevision(T),1);
  await b.answer("complete",{resultingActorVersion:"v1"});assert.throws(()=>b.add("c"),new RegExp(DRAFT_HELD.slice(0,20)));
  b.coordinator.discardDraft(T,editor);assert.equal(b.coordinator.activeDraftRevision(T),2);b.add("c");assert.equal(b.sent.length,2);
});

test("losing access or starting an encounter stops the queue; a forgotten target keeps nothing",async()=>{
  let refusal="";const b=bench({refusal:()=>refusal});b.add("a");b.add("b");refusal="Change personal loadouts between encounters.";
  await b.answer("complete",{resultingActorVersion:"v1"});assert.equal(b.sent.length,1);assert.match(b.notices.at(-1).text,/between encounters/);
  assert.throws(()=>b.add("c"),/between encounters/);
  refusal="";b.coordinator.lockTarget(T);const last=b.add("d");const count=b.notices.length;b.coordinator.forget(T);
  assert.equal(b.coordinator.targetUuid,"");assert.deepEqual(b.coordinator.entries(T),[]);await b.answer("complete",{resultingActorVersion:"v2"});await last;
  assert.equal(b.notices.length,count,"no late notice about a record this user may no longer see");
});

test("two installs in a row are saved through the GM's own service",async()=>{
  resetGameplay();ui.notifications.info=()=>{};
  foundry.utils.randomID=(ids=>(length=16)=>`id${String(++ids).padStart(length-2,"0")}`)(0);
  const p=driver("Queue");game.actors.push(p);
  const coordinator=new WorkshopCoordinator({resolve:()=>p,send:async(action,actorUuid,payload)=>{const result=await resolveGmQuery({action,actorUuid,payload},{user:gm});return {status:result.status,result};}});
  const ended=await Promise.all([coordinator.install(p.uuid,{presetKey:"smg",destinationId:"carried"}),coordinator.install(p.uuid,{presetKey:"bodyArmor",destinationId:"worn"})]);
  assert.deepEqual(ended.map(row=>row.status),["complete","complete"],ended.map(row=>row.text).join(" "));
  assert.equal(p.items.length,2);assert.equal(p.system.wornArmor,p.items[1].id);
});
