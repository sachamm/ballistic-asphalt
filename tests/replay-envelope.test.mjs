// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {prepareReplay,replayEffects} from "../experiments/architecture/effect-replay.mjs";

function fixture() {
  const input={id:"original-envelope-probe",effects:[{target:"actor",before:{value:0},after:{value:1}}],random:[],initial:{actor:{value:0}},result:"Original metadata-admission fixture"};
  return {input,journal:{status:"prepared",plan:prepareReplay(input)}};
}
const malformed=[
  ["journal extra key",j=>{j.futureInstruction=true;}],
  ["plan extra key",j=>{j.plan.futureInstruction=true;}],
  ["effect extra key",j=>{j.plan.effects[0].futureInstruction=true;}],
  ...["status","plan"].map(key=>[`missing journal ${key}`,j=>{delete j[key];}]),
  ...["version","id","profile","effects","random","initial","result"].map(key=>[`missing plan ${key}`,j=>{delete j.plan[key];}]),
  ...["id","target","before","after"].map(key=>[`missing effect ${key}`,j=>{delete j.plan.effects[0][key];}]),
  ["future plan version",j=>{j.plan.version=2;}],
  ["future profile",j=>{j.plan.profile="future-profile";}],
  ["wrong caller identity",j=>{j.plan.id="other-intent";}],
  ["wrong effect sequence identity",j=>{j.plan.effects[0].id="other-effect";}],
  ["missing target baseline",j=>{delete j.plan.initial.actor;}],
  ["nonobject baselines",j=>{j.plan.initial=[];}],
  ["broken first baseline",j=>{j.plan.initial.actor.value=9;}],
  ["broken repeated-target continuity",j=>{j.plan.effects.push({id:`${j.plan.id}:1`,target:"actor",before:{value:9},after:{value:2}});}]
];
for(const [label,mutate]of malformed)test(`experimental ${label} rejects before target reads or any write`,async()=>{
  const {journal}=fixture();mutate(journal);const before=JSON.stringify(journal),calls={read:0,write:0,save:0};
  const store={load:async()=>journal,read:async target=>{calls.read++;return target==="actor"?{value:{value:0},receipts:[]}:undefined;},write:async()=>{calls.write++;},save:async()=>{calls.save++;}};
  await assert.rejects(replayEffects(store,"original-envelope-probe"));assert.deepEqual(calls,{read:0,write:0,save:0});assert.equal(JSON.stringify(journal),before);
});

for(const status of ["prepared","recovery-required","complete","blocked"])test(`a ${status} journal cannot hide unknown effect semantics`,async()=>{
  const {journal}=fixture();journal.status=status;journal.plan.effects[0].futureInstruction=true;const before=JSON.stringify(journal);
  const calls={read:0,write:0,save:0},store={load:async()=>journal,read:async()=>{calls.read++;return{value:{value:0},receipts:[]};},write:async()=>{calls.write++;},save:async()=>{calls.save++;}};
  await assert.rejects(replayEffects(store,journal.plan.id));assert.deepEqual(calls,{read:0,write:0,save:0});assert.equal(JSON.stringify(journal),before);
});

test("constructor rejects unsupported metadata instead of silently replacing it",()=>{
  const {input}=fixture();for(const change of [{futureInstruction:true},{version:2},{profile:"future-profile"},{id:1}])assert.throws(()=>prepareReplay({...input,...change}));
  assert.throws(()=>prepareReplay({...input,effects:[{...input.effects[0],futureInstruction:true}]}));
  for(const id of ["",1,{}])assert.throws(()=>prepareReplay({...input,effects:[{...input.effects[0],id}]}));
});

test("supported constructor reindexing and opaque fixture data remain intact for valid terminal journals",async()=>{
  const {input}=fixture();input.version=1;input.profile="legacy-alpha-unverified";input.effects[0].id="old-unsaved-index";input.random=[{opaqueAudit:"Original retained data"}];input.initial.readonlyFixture={opaqueState:true};
  const plan=prepareReplay(input);assert.equal(plan.effects[0].id,`${input.id}:0`);assert.equal(input.effects[0].id,"old-unsaved-index");assert.deepEqual(plan.random,input.random);assert.deepEqual(plan.initial.readonlyFixture,input.initial.readonlyFixture);
  for(const status of ["complete","blocked","recovery-required"]){const journal={status,plan,reason:"Original inspection note"},before=JSON.stringify(journal);assert.equal(await replayEffects({load:async()=>journal},plan.id),journal);assert.equal(JSON.stringify(journal),before);}
});
