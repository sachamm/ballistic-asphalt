// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {foundryReceiptStore} from "../experiments/architecture/foundry-receipt-store.mjs";
import {prepareReplay,replayEffects} from "../experiments/architecture/effect-replay.mjs";
function document(value){
  return {value:structuredClone(value),flags:{},writes:[],toObject(){return structuredClone(this.value);},getFlag(scope,key){return this.flags[key];},async update(changes){this.writes.push(changes);for(const [path,value]of Object.entries(changes)){if(path.startsWith("flags."))this.flags[path.split(".").at(-1)]=structuredClone(value);else {const parts=path.split(".");let target=this.value;for(const key of parts.slice(0,-1))target=target[key]??={};target[parts.at(-1)]=structuredClone(value);}}}};
}
function fixture(){
  const journalDocument=document({}),actor=document({system:{turnState:{spent:0},speed:10}}),token=document({x:100,y:400});
  const documents={actor,token};
  const store=foundryReceiptStore({journalDocument,resolve:async id=>documents[id],pathsByTarget:{actor:["system.turnState.spent"],token:["x","y"]}});
  const plan=prepareReplay({id:"receipt-probe",initial:{actor:{"system.turnState.spent":0},token:{x:100,y:400}},effects:[{target:"actor",before:{"system.turnState.spent":0},after:{"system.turnState.spent":1}},{target:"token",before:{x:100,y:400},after:{x:100,y:300}}],random:[],result:"Characterized move, not a new rules oracle"});
  return {store,plan,journalDocument,actor,token,documents};
}
test("P0 Foundry adapter writes a scalar effect and receipt in the same target update",async()=>{
  const {store,plan,actor,token,journalDocument}=fixture();await store.save(plan.id,{status:"prepared",plan});
  assert.equal(typeof journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),"string");
  assert.deepEqual((await store.load(plan.id)).plan.effects[0].after,{"system.turnState.spent":1},"Literal dotted field paths survive journal encoding");
  assert.equal((await replayEffects(store,plan.id)).status,"complete");
  assert.deepEqual(actor.writes,[{"system.turnState.spent":1,"flags.ballistic-asphalt.p0EffectReceipts":["receipt-probe:0"]}]);
  assert.deepEqual(token.writes,[{x:100,y:300,"flags.ballistic-asphalt.p0EffectReceipts":["receipt-probe:1"]}]);
  assert.equal(actor.value.system.speed,10);
});
for(const boundary of [0,1])for(const after of [false,true])test(`P0 Foundry adapter ${after?"after":"before"} boundary ${boundary} retains uncertain state until explicit reconciliation`,async()=>{
  const {store,plan}=fixture();await store.save(plan.id,{status:"prepared",plan});
  const write=store.write;let count=0,failed=false;
  store.write=async(...args)=>{const index=count++,fail=!failed&&index===boundary;if(fail){failed=true;if(after)await write(...args);throw new Error("Injected acknowledgment boundary");}await write(...args);};
  assert.equal((await replayEffects(store,plan.id)).status,"recovery-required");const attempts=count;
  assert.equal((await replayEffects(store,plan.id)).status,"recovery-required");assert.equal(count,attempts);
  assert.equal((await replayEffects(store,plan.id,{reconcile:true})).status,"complete");
  assert.deepEqual((await store.read("actor")).receipts,["receipt-probe:0"]);assert.deepEqual((await store.read("token")).receipts,["receipt-probe:1"]);
});
test("P0 Foundry adapter preserves unrelated fields and stops external relevant edits",async()=>{
  const {store,plan,actor}=fixture();await store.save(plan.id,{status:"prepared",plan});actor.value.system.turnState.spent=0.5;
  assert.equal((await replayEffects(store,plan.id)).status,"blocked");assert.equal(actor.writes.length,0);
});
test("P0 Foundry adapter rejects flag writes, untracked keys and non-scalar state",async()=>{
  const {store,actor,journalDocument}=fixture();
  for(const paths of [["flags.private"],["system.speed","system.speed"],["__proto__.value"],["constructor.name"],["system.prototype.name"],["system..speed"]])assert.throws(()=>foundryReceiptStore({journalDocument,resolve:()=>actor,pathsByTarget:{actor:paths}}));
  await assert.rejects(store.write("actor",{"system.speed":100},"bad"),/write set/);
  await assert.rejects(store.write("actor",{"system.turnState.spent":NaN},"bad"),/write set/);
  await assert.rejects(store.write("actor",{"system.turnState.spent":1},""),/receipt/);
  assert.equal(actor.writes.length,0);
});

test("P0 canceled target update cannot mark unchanged state complete",async()=>{
  const {store,plan,actor}=fixture();await store.save(plan.id,{status:"prepared",plan});
  const update=actor.update;actor.update=async()=>undefined;
  assert.equal((await replayEffects(store,plan.id)).status,"recovery-required");
  assert.equal(actor.value.system.turnState.spent,0);assert.deepEqual((await store.read("actor")).receipts,[]);
  actor.update=update;assert.equal((await replayEffects(store,plan.id,{reconcile:true})).status,"complete");
});
test("P0 canceled journal update stops the adapter rather than pretending its pause persisted",async()=>{
  const {store,plan,journalDocument}=fixture();await store.save(plan.id,{status:"prepared",plan});
  journalDocument.update=async()=>undefined;
  await assert.rejects(store.save(plan.id,{status:"recovery-required",plan}),/did not persist/);
  await assert.rejects(replayEffects(store,plan.id),/persistence is uncertain/);
  await assert.rejects(store.write("actor",{"system.turnState.spent":1},"bad"),/persistence is uncertain/);
});
test("P0 corrupt journal status, versions, effects and read/write sets stop before target mutation",async()=>{
  for(const corrupt of [j=>{j.status="invalid-status";},j=>{j.plan.version=2;},j=>{j.plan.profile="future";},j=>{j.plan.effects[0].id="different";},j=>{j.plan.effects[0].target="other";},j=>{j.plan.effects[0].after={"system.speed":99};},j=>{j.plan.effects[0].before["system.turnState.spent"]=1;}]) {
    const {store,plan,journalDocument,actor,token}=fixture(),journal={status:"prepared",plan};corrupt(journal);
    await assert.rejects(store.save(plan.id,journal));assert.equal(journalDocument.writes.length,0);
    journalDocument.flags.p0ReceiptJournal=JSON.stringify(journal);
    await assert.rejects(replayEffects(store,plan.id));assert.equal(actor.writes.length,0);assert.equal(token.writes.length,0);
  }
});
test("P0 malformed existing receipts stop inspection and writes",async()=>{
  for(const receipts of [null,[""],["same","same"],[1]]) {
    const {store,actor}=fixture();actor.flags.p0EffectReceipts=receipts;
    await assert.rejects(store.read("actor"),/Invalid experiment receipts/);
    await assert.rejects(store.write("actor",{"system.turnState.spent":1},"new"),/Invalid experiment receipts/);
    assert.equal(actor.writes.length,0);
  }
});
test("P0 persisted path projection rejects inherited scalar fields",async()=>{
  const {store,actor}=fixture();actor.toObject=()=>({system:{turnState:Object.create({spent:0})}});
  await assert.rejects(store.read("actor"),/persisted finite scalar/);
  await assert.rejects(store.write("actor",{"system.turnState.spent":1},"new"),/persisted finite scalar/);
  assert.equal(actor.writes.length,0);
});
test("P0 a journal identity cannot be reused for changed intent",async()=>{
  const {store,plan,journalDocument}=fixture();await store.save(plan.id,{status:"prepared",plan});
  const altered=structuredClone(plan);altered.effects[0].after["system.turnState.spent"]=99;
  await assert.rejects(store.save(plan.id,{status:"prepared",plan:altered}),/intent cannot be replaced/);
  assert.equal(journalDocument.writes.length,1);
});

test("P0 repeated target effects advance their own expected state and retain separate receipts",async()=>{
  const {store,plan:original,actor}=fixture(),effects=structuredClone(original.effects);
  effects.splice(1,0,{target:"actor",before:{"system.turnState.spent":1},after:{"system.turnState.spent":2}});
  const plan=prepareReplay({...original,effects});await store.save(plan.id,{status:"prepared",plan});
  assert.equal((await replayEffects(store,plan.id)).status,"complete");
  assert.equal(actor.value.system.turnState.spent,2);assert.deepEqual((await store.read("actor")).receipts,["receipt-probe:0","receipt-probe:1"]);
});

for(const [label,random]of [["one random hole",Array(1)],["two random holes",Array(2)],["unknown array property",Object.assign([],{futureMeaning:true})]])test(`P0 ${label} cannot be saved as a changed or unreadable journal`,async()=>{
  const {store,plan,journalDocument,actor,token}=fixture(),malformed={...plan,random};
  await assert.rejects(store.save(plan.id,{status:"prepared",plan:malformed}),TypeError);
  assert.equal(journalDocument.writes.length,0);assert.equal(actor.writes.length,0);assert.equal(token.writes.length,0);assert.equal(journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),undefined);
  await store.save(plan.id,{status:"prepared",plan});const before=journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal");
  await assert.rejects(store.save(plan.id,{status:"prepared",plan:malformed}),TypeError);
  assert.equal(journalDocument.writes.length,1);assert.equal(journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),before);assert.deepEqual((await store.load(plan.id)).plan,plan);
});

for(const [label,change]of [
  ["future journal metadata",j=>{j.futureMeaning=true;}],
  ["future plan metadata",j=>{j.plan.futureMeaning=true;}],
  ["future effect metadata",j=>{j.plan.effects[0].futureMeaning=true;}],
  ["missing result",j=>{delete j.plan.result;}],
  ["complete with future effect",j=>{j.status="complete";j.plan.effects[0].futureMeaning=true;}],
  ["blocked with future journal",j=>{j.status="blocked";j.futureMeaning=true;}]
])test(`P0 ${label} stops save/load/replay without replacing opaque journal text`,async()=>{
  const {store,plan,journalDocument,actor,token}=fixture();await store.save(plan.id,{status:"prepared",plan});const healthy=journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),bad={status:"prepared",plan:structuredClone(plan)};change(bad);
  await assert.rejects(store.save(plan.id,bad));assert.equal(journalDocument.writes.length,1);assert.equal(journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),healthy);
  const raw=JSON.stringify(bad);journalDocument.flags.p0ReceiptJournal=raw;
  await assert.rejects(store.load(plan.id));await assert.rejects(replayEffects(store,plan.id));assert.equal(journalDocument.writes.length,1);assert.equal(journalDocument.getFlag("ballistic-asphalt","p0ReceiptJournal"),raw);assert.equal(actor.writes.length,0);assert.equal(token.writes.length,0);
});

for(const [label,make]of [
  ["sparse",()=>Array(1)],
  ["extra-property",()=>Object.assign(["earlier-effect"],{futureMeaning:true})],
  ["symbol-property",()=>Object.assign(["earlier-effect"],{[Symbol("future")]:true})]
]) {
  test(`P0 ${label} receipts reject inspection before copying away unknown data`,async()=>{
    const {store,actor}=fixture(),receipts=make();actor.flags.p0EffectReceipts=receipts;
    await assert.rejects(store.read("actor"));assert.equal(actor.writes.length,0);assert.equal(actor.flags.p0EffectReceipts,receipts);
  });
  test(`P0 ${label} receipts reject a write before values or receipts change`,async()=>{
    const {store,actor}=fixture(),receipts=make();actor.flags.p0EffectReceipts=receipts;
    await assert.rejects(store.write("actor",{"system.turnState.spent":1},"new-effect"));assert.equal(actor.writes.length,0);assert.equal(actor.value.system.turnState.spent,0);assert.equal(actor.flags.p0EffectReceipts,receipts);
  });
}

test("P0 unsupported path-list shapes reject before constructor spreading or getters",()=>{
  const {journalDocument,actor}=fixture();let reads=0;const inherited=["system.speed"];Object.setPrototypeOf(inherited,Object.create(Array.prototype,{some:{get(){reads++;return()=>false;}}}));
  for(const paths of [Array(1),Object.assign(["system.speed"],{futureMeaning:true}),inherited])assert.throws(()=>foundryReceiptStore({journalDocument,resolve:()=>actor,pathsByTarget:{actor:paths}}));
  const configuration={};Object.defineProperty(configuration,"actor",{enumerable:true,get(){reads++;return["system.speed"];}});assert.throws(()=>foundryReceiptStore({journalDocument,resolve:()=>actor,pathsByTarget:configuration}));assert.equal(reads,0);assert.equal(journalDocument.writes.length,0);assert.equal(actor.writes.length,0);
});

test("P0 receipt prototype methods cannot execute during admission",async()=>{
  const {store,actor}=fixture();let reads=0;const receipts=["earlier-effect"];Object.setPrototypeOf(receipts,Object.create(Array.prototype,{some:{get(){reads++;return()=>false;}}}));actor.flags.p0EffectReceipts=receipts;
  await assert.rejects(store.read("actor"));await assert.rejects(store.write("actor",{"system.turnState.spent":1},"new-effect"));assert.equal(reads,0);assert.equal(actor.writes.length,0);assert.equal(actor.flags.p0EffectReceipts,receipts);
});
