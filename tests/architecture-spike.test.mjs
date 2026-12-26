// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {capture,memoryStore,worldSnapshot} from "./support/architecture-capture.mjs";
import {replayEffects} from "../experiments/architecture/effect-replay.mjs";
beforeEach(resetGameplay);
async function duel({speed=0}={}) {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);
  game.actors.push(p,q,a,b);a.system.speed=speed;
  const ga=await gun(a),gb=await gun(b),ta=token(a,0,400,0),tb=token(b,0,0,180);
  canvas.scene=scene;await command("start");return {p,q,a,b,ga,gb,ta,tb};
}
async function declareBoth(f) {
  await command("attack",f.a,{tokenUuid:f.ta.uuid,targetUuid:f.tb.uuid,itemId:f.ga.id,side:"front",person:f.p.id,modifier:1});
  await command("attack",f.b,{tokenUuid:f.tb.uuid,targetUuid:f.ta.uuid,itemId:f.gb.id,side:"front",person:f.q.id,modifier:1});
}
// These are characterized alpha outcomes, not independently refereed rule oracles.
for(const kind of ["move","mutualFire","miss"])test(`P0 ${kind}: legacy execution and extracted-effect replay agree`,async()=>{
  const f=await duel({speed:kind==="move"?10:0});
  if(kind==="miss") {
    const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=2;this.dice=[{results:[{result:1,active:true},{result:1,active:true}]}];}return this;}};
  }
  const {plan,final}=await capture(`p0-${kind}`,async()=>{
    if(kind==="move")return command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:1});
    if(kind==="mutualFire"){await declareBoth(f);return command("next");}
    return command("attack",f.a,{tokenUuid:f.ta.uuid,targetUuid:f.tb.uuid,itemId:f.ga.id,side:"front",person:f.p.id,modifier:20});
  });
  if(kind==="move"){assert.equal(f.ta.y,300);assert.equal(f.a.system.turnState.spent,1);assert.equal(plan.random.length,0);}
  if(kind==="mutualFire"){assert.equal(f.ga.system.ammunition.value,19);assert.equal(f.gb.system.ammunition.value,19);assert.equal(f.a.system.armor.front.value,17);assert.equal(f.b.system.armor.front.value,17);assert.equal(saved.pending.length,0);assert.equal(saved.phase,2);}
  if(kind==="miss"){assert.equal(f.ga.system.ammunition.value,19);assert.equal(saved.pending.length,0);assert.deepEqual(plan.random.map(entry=>entry.formula),["2d6"]);}
  const store=memoryStore(plan);globalThis.Roll=class{constructor(){throw new Error("Recovery must not reroll.");}};
  assert.equal((await replayEffects(store,plan.id)).status,"complete");assert.deepEqual(store.snapshot(),final);
  const count=store.writes;await replayEffects(store,plan.id);assert.equal(store.writes,count);
});
test("P0 invalid move changes neither legacy nor candidate state",async()=>{
  const f=await duel({speed:10}),before=worldSnapshot();
  await assert.rejects(capture("invalid-move",()=>command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:2})),/insufficient movement/);
  assert.deepEqual(worldSnapshot(),before);
});
for(const operation of ["move","mutualFire"])test(`P0 ${operation}: receipt prototype reconciles before/after every target-write boundary`,async()=>{
  const f=await duel({speed:operation==="move"?10:0});
  if(operation==="mutualFire")await declareBoth(f);
  const {plan,final}=await capture(`fault-${operation}`,()=>operation==="move"?command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:1}):command("next"));
  assert(plan.effects.length>=3);
  for(let index=0;index<plan.effects.length;index++)for(const after of [false,true]) {
    const store=memoryStore(plan,{failAt:index,after});
    assert.equal((await replayEffects(store,plan.id)).status,"recovery-required");
    const count=store.writes;await replayEffects(store,plan.id);assert.equal(store.writes,count,"ordinary retry cannot resume an uncertain write");
    assert.equal((await replayEffects(store,plan.id,{reconcile:true})).status,"complete");
    assert.deepEqual(store.snapshot(),final,`boundary ${index}, after ${after}`);
    for(const record of store.records.values())assert.equal(new Set(record.receipts).size,record.receipts.length);
  }
});
test("P0 external edits stop replay instead of overwriting owner changes",async()=>{
  const f=await duel({speed:10}),{plan}=await capture("external-edit",()=>command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:1}));
  const store=memoryStore(plan);store.records.get(plan.effects[0].target).value.system.speed=20;
  assert.equal((await replayEffects(store,plan.id)).status,"blocked");assert.equal(store.writes,0);
  const interrupted=memoryStore(plan,{failAt:1});await replayEffects(interrupted,plan.id);
  const record=interrupted.records.get(plan.effects[1].target);record.value.x=91;
  assert.equal((await replayEffects(interrupted,plan.id,{reconcile:true})).status,"recovery-required");assert.equal(record.value.x,91);
});
// The spike observed this failure leaving the movement spent with the counter
// unmoved, so the retry was refused. The move's writes are now read back
// (#98): a counter that did not move restores the turn state, and the retry
// is one ordinary move.
test("P0 legacy failure fixed: a Token write that does not move the counter spends nothing and can be retried",async()=>{
  const f=await duel({speed:10}),update=f.ta.update,prior=structuredClone(f.a.system.turnState);
  f.ta.update=async()=>{throw new Error("injected Token write failure");};
  await assert.rejects(command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:1}),/the counter did not move \(injected Token write failure\); nothing was spent/);
  assert.deepEqual(f.a.system.turnState,prior);assert.equal(f.ta.y,400);f.ta.update=update;
  await command("move",f.a,{tokenUuid:f.ta.uuid,kind:"straight",distance:1});
  assert.equal(f.a.system.turnState.spent,1);assert.equal(f.ta.y,300);
});
// The spike observed this retry applying the damage again (20 -> 17 -> 14).
// A queued hit now writes its armor damage with its step's marker in the same
// update (its record kept in the GM-only hit store), so a write that saved and
// threw is skipped on retry instead of reducing the armor again.
test("P0 legacy failure fixed: losing a damage acknowledgment no longer repeats queued damage on phase retry",async()=>{
  const f=await duel();await declareBoth(f);const update=f.b.update;let interrupted=false;
  f.b.update=async function(data){const result=await update.call(this,data);if(!interrupted&&Object.hasOwn(data,"system.armor.front.value")){interrupted=true;throw new Error("lost damage acknowledgment");}return result;};
  // The throw keeps the hit pending; the retry finds its saved marker.
  await assert.rejects(command("next"),/lost damage acknowledgment/);assert.equal(interrupted,true);assert.equal(saved.pending.length,2);
  await command("next");
  assert.equal(f.b.system.armor.front.value,17);assert.equal(f.a.system.armor.front.value,17);assert.equal(saved.pending.length,0);
});
