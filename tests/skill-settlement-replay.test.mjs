// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {prepareSkillSettlementProbe as prepare} from "../experiments/architecture/skill-settlement-replay.mjs";
import {replayEffects,canonical} from "../experiments/architecture/effect-replay.mjs";
import {foundryReceiptStore} from "../experiments/architecture/foundry-receipt-store.mjs";
import {mergePath} from "./support/gameplay-fixture.mjs";
import {memoryStore} from "./support/architecture-capture.mjs";
import {ACQUISITION_SETTLEMENT_POLICY as acquisition} from "./fixtures/skill-advancement-policy.mjs";
import {SKILL_RECEIPT_ORACLE as oracle} from "./fixtures/skill-settlement-receipt.mjs";
const input=()=>({id:oracle.id,targetUuid:oracle.targetUuid,input:{version:1,...structuredClone(acquisition.input)}});

test("pre-wrapper literal state strings and receipt identity match the exact settlement",()=>{
  const source=input(),before=structuredClone(source),result=prepare(source),effect=result.replay.effects[0];
  assert.deepEqual(source,before);assert.deepEqual(effect.before,{[oracle.path]:oracle.before});assert.deepEqual(effect.after,{[oracle.path]:oracle.after});assert.equal(effect.id,oracle.receipt);
  assert.equal(result.settlement.after.fundsDollars,"500.25");assert.equal(result.replay.result.kind,"synthetic-settlement-persistence-only");assert.deepEqual(result.pathsByTarget,{[oracle.targetUuid]:[oracle.path]});
  const inspect=value=>{if(value&&typeof value==="object"){assert(Object.isFrozen(value));for(const child of Object.values(value))inspect(child);}};inspect(result);
});

for(const after of [false,true])test(`memory ${after?"lost acknowledgment":"before-write refusal"} pauses ordinary replay and explicit inspection completes once`,async()=>{
  const {replay}=prepare(input()),store=memoryStore(replay,{failAt:0,after});
  assert.equal((await replayEffects(store,replay.id)).status,"recovery-required");const count=store.writes;
  assert.equal(store.snapshot()[oracle.targetUuid][oracle.path],after?oracle.after:oracle.before);
  await replayEffects(store,replay.id);assert.equal(store.writes,count);
  assert.equal((await replayEffects(store,replay.id,{reconcile:true})).status,"complete");
  assert.equal(store.snapshot()[oracle.targetUuid][oracle.path],oracle.after);assert.deepEqual(store.records.get(oracle.targetUuid).receipts,[oracle.receipt]);
  const finalWrites=store.writes;await replayEffects(store,replay.id);assert.equal(store.writes,finalWrites);
});

test("conflicting money or completion state refuses replay rather than overwriting it",async()=>{
  for(const mutate of [state=>{state.state.fundsDollars="1200.25";},state=>{state.state.training.money="already-paid";}]){
    const {replay}=prepare(input()),store=memoryStore(replay),state=JSON.parse(oracle.before);mutate(state);store.records.get(oracle.targetUuid).value[oracle.path]=canonical(state);
    assert.equal((await replayEffects(store,replay.id)).status,"blocked");assert.equal(store.writes,0);
  }
});

test("the target is bound into serialized state and cannot be substituted by identical balances",async()=>{
  const original=prepare(input()),other=prepare({...input(),targetUuid:"Actor.QRSTUVWXYZabcd34"});
  assert.notEqual(original.replay.effects[0].before[oracle.path],other.replay.effects[0].before[oracle.path]);
  const store=memoryStore(other.replay);store.records.get("Actor.QRSTUVWXYZabcd34").value[oracle.path]=oracle.before;
  assert.equal((await replayEffects(store,other.replay.id)).status,"blocked");assert.equal(store.writes,0);
});

function document(notes) {
  return {data:{system:{notes}},flags:{},calls:[],toObject(){return structuredClone(this.data);},getFlag(scope,key){return this.flags[key];},async update(patch){this.calls.push(structuredClone(patch));for(const [key,value]of Object.entries(patch)){if(key===oracle.path)this.data.system.notes=value;else mergePath(this.flags,key.split(".").at(-1),value);}return this;}};
}
test("adapter sends the full synthetic state and receipt together, preserving literal JSON",async()=>{
  const {replay,pathsByTarget}=prepare(input()),actor=document(oracle.before),journal=document(""),store=foundryReceiptStore({journalDocument:journal,resolve:async target=>target===oracle.targetUuid?actor:undefined,pathsByTarget});
  await store.save(replay.id,{status:"prepared",plan:replay});assert.equal((await replayEffects(store,replay.id)).status,"complete");
  assert.deepEqual(actor.calls,[{[oracle.path]:oracle.after,"flags.ballistic-asphalt.p0EffectReceipts":[oracle.receipt]}]);
  assert.deepEqual((await store.load(replay.id)).plan,replay);assert.equal(actor.data.system.notes,oracle.after);
});

test("canceled scalar persistence leaves both synthetic state and receipt unacknowledged",async()=>{
  const {replay,pathsByTarget}=prepare(input()),actor=document(oracle.before),journal=document(""),update=actor.update;actor.update=async()=>undefined;
  const store=foundryReceiptStore({journalDocument:journal,resolve:async()=>actor,pathsByTarget});await store.save(replay.id,{status:"prepared",plan:replay});
  assert.equal((await replayEffects(store,replay.id)).status,"recovery-required");assert.equal(actor.data.system.notes,oracle.before);assert.deepEqual((await store.read(oracle.targetUuid)).receipts,[]);
  actor.update=update;assert.equal((await replayEffects(store,replay.id,{reconcile:true})).status,"complete");assert.deepEqual(actor.flags.p0EffectReceipts,[oracle.receipt]);
});

test("wrapper admission rejects unsupported identity/shapes without accessors or target coercion",()=>{
  let reads=0;const value=input();Object.defineProperty(value,"input",{enumerable:true,get(){reads++;return input().input;}});assert.throws(()=>prepare(value));
  for(const targetUuid of [null,1,Symbol("target"),{toString(){reads++;return oracle.targetUuid;}},"Actor.short","Scene.ABCDEFGHIJKLMN12.Token.QRSTUVWXYZabcd34"])assert.throws(()=>prepare({...input(),targetUuid}));
  for(const id of ["","x".repeat(129),null,{},Symbol("id")])assert.throws(()=>prepare({...input(),id}));
  assert.throws(()=>prepare({...input(),extra:1}));assert.throws(()=>prepare(Object.assign(Object.create({}),input())));assert.equal(reads,0);
});

test("different input field ordering yields identical serialized replay plans",()=>{
  const value=input(),reverse=Object.fromEntries(Object.entries(value).reverse());reverse.input=Object.fromEntries(Object.entries(value.input).reverse());reverse.input.training=Object.fromEntries(Object.entries(value.input.training).reverse());
  assert.equal(JSON.stringify(prepare(reverse)),JSON.stringify(prepare(value)));
});
