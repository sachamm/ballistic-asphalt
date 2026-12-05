// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {inspectReplayState,replayEffects} from "../experiments/architecture/effect-replay.mjs";
import {inspectionJournal,inspectionPrefixes} from "./fixtures/replay-inspection-cases.mjs";
const copy=structuredClone,id=inspectionJournal.plan.id;
const inspect=(records,journal=inspectionJournal)=>inspectReplayState(journal.plan.id,journal,records);
for(const [index,{records,expected}]of inspectionPrefixes.entries())test(`inspection literal prefix ${index} advances all target expectations`,()=>{
  const before=JSON.stringify({records,inspectionJournal}),result=inspect(records);
  assert.deepEqual(result,expected);assert.ok(Object.isFrozen(result));assert.equal(JSON.stringify({records,inspectionJournal}),before);
});
const conflicts=[
  ["missing target",0,r=>{r.token=null;},"missing-target"],
  ["initial target changed",0,r=>{r.token.value.x=999;},"state-mismatch"],
  ["acknowledged target changed",1,r=>{r.actor.value.spent=99;},"state-mismatch"],
  ["fully acknowledged target changed",3,r=>{r.actor.value.spent=99;},"state-mismatch"],
  ["non-prefix target receipt",2,r=>{r.actor={value:{spent:0},receipts:[]};},"non-prefix"],
  ["missing intermediate receipt on repeated target",3,r=>{r.actor.receipts=[`${id}:2`];},"non-prefix"],
  ["known receipt on wrong target",0,r=>{r.token.receipts=[`${id}:0`];},"wrong-target"],
  ["known receipt copied to second target",3,r=>{r.token.receipts.push(`${id}:0`);},"wrong-target"],
  ["duplicate known receipt",1,r=>{r.actor.receipts.push(`${id}:0`);},"invalid-receipts"],
  ["duplicate unrelated receipt",0,r=>{r.actor.receipts=["other","other"];},"invalid-receipts"],
  ["empty receipt",0,r=>{r.actor.receipts=[""];},"invalid-receipts"],
  ["numeric receipt",0,r=>{r.actor.receipts=[1];},"invalid-receipts"],
  ["non-array receipt",0,r=>{r.actor.receipts={};},"invalid-receipts"]
];
for(const [label,index,change,reason]of conflicts)test(`inspection rejects ${label} without mutation`,()=>{
  const records=copy(inspectionPrefixes[index].records);change(records);const before=JSON.stringify(records);
  assert.deepEqual(inspect(records),{status:"conflict",acknowledged:null,total:3,reason});assert.equal(JSON.stringify(records),before);
});
test("unrelated opaque receipts and receipt array order do not establish another namespace",()=>{
  const records=copy(inspectionPrefixes[3].records);records.actor.receipts=[`${id}:other:0`,`${id}:2`,"unrelated",`${id}:0`];
  assert.deepEqual(inspect(records),inspectionPrefixes[3].expected);
});
test("zero effects are already applied without reading unused initial data",()=>{
  const journal=copy(inspectionJournal);journal.plan.effects=[];
  assert.deepEqual(inspect({},journal),{status:"applied",acknowledged:0,total:0,reason:null});
});
test("literal special target keys are retained as own data",()=>{
  for(const target of ["__proto__","constructor","toString"]){
    const journal=copy(inspectionJournal);journal.plan.effects=[{id:`${id}:0`,target,before:{x:0},after:{x:1}}];journal.plan.initial=Object.fromEntries([[target,{x:0}]]);
    const records=Object.fromEntries([[target,{value:{x:1},receipts:[`${id}:0`]}]]);
    assert.deepEqual(inspect(records,journal),{status:"applied",acknowledged:1,total:1,reason:null});
  }
});
test("inspection retains the existing finite-JSON equality boundary for signed zero",()=>{
  const records=copy(inspectionPrefixes[0].records);records.actor.value.spent=-0;
  assert.equal(inspect(records).status,"ready");assert.ok(Object.is(records.actor.value.spent,-0));
});
for(const [label,change]of [
  ["missing map entry",r=>{delete r.actor;}],
  ["extra map entry",r=>{r.unused={value:{untouched:true},receipts:[]};}],
  ["extra record key",r=>{r.actor.future=true;}],
  ["missing value",r=>{delete r.actor.value;}],
  ["missing receipts",r=>{delete r.actor.receipts;}],
  ["undefined record",r=>{r.actor=undefined;}],
  ["sparse receipts",r=>{r.actor.receipts=Array(1);}],
  ["symbol record metadata",r=>{r.actor[Symbol()]=true;}],
  ["custom record prototype",r=>{Object.setPrototypeOf(r.actor,{future:true});}],
  ["non-finite state",r=>{r.actor.value.spent=NaN;}]
])test(`inspection admits closed data before using ${label}`,()=>{
  const records=copy(inspectionPrefixes[0].records);change(records);assert.throws(()=>inspect(records));
});
test("inspection does not invoke data or receipt accessors",()=>{
  for(const scope of ["map","record","receipts","value"]){
    const records=copy(inspectionPrefixes[0].records);let reads=0;
    const [object,key]=scope==="map"?[records,"actor"]:scope==="record"?[records.actor,"value"]:scope==="value"?[records.actor.value,"spent"]:[records.actor.receipts,"0"];
    Object.defineProperty(object,key,{enumerable:true,configurable:true,get(){reads++;return scope==="receipts"?"other":0;}});
    assert.throws(()=>inspect(records));assert.equal(reads,0);
  }
});
function storeFor(index=0){
  const records=copy(inspectionPrefixes[index].records),journal=copy(inspectionJournal),calls=[];journal.status="prepared";
  const store={load:async()=>copy(journal),read:async target=>{calls.push({kind:"read",target});return copy(records[target]??undefined);},
    save:async(_,value)=>{calls.push({kind:"save",status:value.status});Object.assign(journal,copy(value));},
    write:async(target,value,receipt)=>{calls.push({kind:"write",target,receipt});records[target]={value:copy(value),receipts:[...records[target].receipts,receipt]};}
  };
  return{records,journal,calls,store};
}
for(let index=0;index<4;index++)test(`replay inspects prefix ${index} then writes only its suffix`,async()=>{
  const f=storeFor(index);assert.equal((await replayEffects(f.store,id)).status,"complete");
  assert.deepEqual(f.calls.filter(c=>c.kind==="write").map(c=>c.receipt),inspectionJournal.plan.effects.slice(index).map(e=>e.id));
  assert.deepEqual(f.records,inspectionPrefixes[3].records);
});
for(const [label,index,change]of conflicts)test(`replay preflight ${label} makes no target write`,async()=>{
  const f=storeFor(index);change(f.records);
  const result=await replayEffects(f.store,id);assert.ok(["blocked","recovery-required"].includes(result.status));assert.equal(f.calls.filter(c=>c.kind==="write").length,0);
});
test("reconciliation conflict cannot demote a prior recovery pause to blocked",async()=>{
  const f=storeFor();f.journal.status="recovery-required";f.records.token.value.x=999;
  assert.equal((await replayEffects(f.store,id,{reconcile:true})).status,"recovery-required");assert.equal(f.calls.filter(c=>c.kind==="write").length,0);
});
test("upfront read failures and unsupported data preserve the journal without target writes",async()=>{
  for(const malformed of [false,true]){
    const f=storeFor(),before=copy(f.journal),read=f.store.read;
    f.store.read=async target=>{if(target==="token"){if(malformed)return{value:{x:100},receipts:[],future:true};throw Error("Read failed");}return read(target);};
    await assert.rejects(replayEffects(f.store,id));assert.deepEqual(f.journal,before);assert.equal(f.calls.filter(c=>["write","save"].includes(c.kind)).length,0);
  }
});
test("unexpected receipt between preflight and fresh read pauses rather than skipping",async()=>{
  const f=storeFor(),read=f.store.read;let actorReads=0;
  f.store.read=async target=>{if(target==="actor"&&++actorReads===2){f.records.actor={value:{spent:1},receipts:[`${id}:0`]};}return read(target);};
  assert.equal((await replayEffects(f.store,id)).status,"recovery-required");assert.equal(f.calls.filter(c=>c.kind==="write").length,0);
});
test("a regressed own receipt on a repeated target pauses after earlier suffix writes",async()=>{
  const f=storeFor(),read=f.store.read;let actorReads=0;
  f.store.read=async target=>{if(target==="actor"&&++actorReads===3)f.records.actor.receipts=[];return read(target);};
  assert.equal((await replayEffects(f.store,id)).status,"recovery-required");assert.deepEqual(f.calls.filter(c=>c.kind==="write").map(c=>c.receipt),[`${id}:0`,`${id}:1`]);
});
test("later read failure pauses after already acknowledged suffix writes",async()=>{
  const f=storeFor(),read=f.store.read;let tokenReads=0;
  f.store.read=async target=>{if(target==="token"&&++tokenReads===2)throw Error("Later read failed");return read(target);};
  assert.equal((await replayEffects(f.store,id)).status,"recovery-required");assert.deepEqual(f.calls.filter(c=>c.kind==="write").map(c=>c.receipt),[`${id}:0`]);
});
for(const fresh of [false,true])test(`a ${fresh?"fresh-read":"preflight"} conflict does not retry a failed journal save`,async()=>{
  const f=storeFor(),read=f.store.read;let actorReads=0,saves=0;
  if(fresh)f.store.read=async target=>{if(target==="actor"&&++actorReads===2)f.records.actor.value.spent=99;return read(target);};
  else f.records.token.value.x=999;
  f.store.save=async()=>{saves++;throw Error("Journal acknowledgment uncertain");};
  await assert.rejects(replayEffects(f.store,id),/Journal acknowledgment uncertain/);assert.equal(saves,1);assert.equal(f.calls.filter(c=>c.kind==="write").length,0);
});
test("sequential target reads copy each result before the next await",async()=>{
  const f=storeFor(),shared=f.records.actor;let actorReads=0,tokenReads=0;
  f.store.read=async target=>{
    if(target==="actor"){actorReads++;if(actorReads===1)return shared;if(actorReads===2)return copy(inspectionPrefixes[0].records.actor);}
    if(target==="token"&&++tokenReads===1)shared.value.spent=99;
    return copy(f.records[target]);
  };
  assert.equal((await replayEffects(f.store,id)).status,"complete");assert.equal(f.calls.filter(c=>c.kind==="write").length,3);
});
