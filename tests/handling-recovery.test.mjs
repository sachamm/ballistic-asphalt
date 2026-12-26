// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 40, by Sacha's ruling of 2026-12-26: handling recovers as a turn
// begins, not as it ends (p. 9). Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,phases} from "./support/gameplay-fixture.mjs";
import {producedRegionId,PHASE_DEBRIS} from "../module/services/debris-production.mjs";

beforeEach(resetGameplay);
const ID="ballistic-asphalt";

// A car with handling class 3 at the last phase of turn 1, its handling at -3.
async function lastPhase({handling=-3,driving=0}={}) {
  const p=driver("Pilot"),a=vehicle("A",p);p.system.driving=driving;game.actors.push(p,a);
  await command("build",a);token(a,0,400,0);canvas.scene=scene;await command("start");
  assert.equal(a.system.handlingClass,3);
  a.system.handling=handling;saved.phase=5;
  return {p,a};
}
// The records earlier versions saved: no `turnStart`, and the digest they made.
async function legacyRecord({step,fire}) {
  const record={stamp:`${saved.id}:${saved.turn}:${saved.phase}`,...(step?{step}:{}),...(fire?{fire}:{})};
  record.digest=producedRegionId(`ledger:${JSON.stringify([record.stamp,record.step,record.fire,undefined,undefined,undefined,undefined])}`);
  await game.settings.set(ID,PHASE_DEBRIS,record);
}
// Fails the first encounter save of the next turn, after its first effects.
async function failedAdvance() {
  const turn=saved.turn,set=game.settings.set;let failed=false;
  game.settings.set=async(scope,key,value)=>{if(!failed&&key==="encounter"&&value?.turn===turn+1){failed=true;throw new Error("refused");}return set(scope,key,value);};
  try{await assert.rejects(command("next"));}finally{game.settings.set=set;}
  assert.ok(failed);assert.equal(saved.turn,turn);
}

test("handling recovers once, as the next turn begins, by handling class and driver skill up to the starting status",async()=>{
  const {a}=await lastPhase({driving:1});
  saved.phase=1;await phases(4);assert.equal(saved.phase,5);
  assert.equal(a.system.handling,-3,"nothing during the turn");
  await command("next");assert.deepEqual([saved.turn,saved.phase],[2,1]);
  assert.equal(a.system.handling,1,"HC 3 and Driver +1");
  await phases(4);assert.equal(a.system.handling,1);
  await command("next");assert.equal(a.system.handling,3,"no higher than the handling class");
});

test("an encounter starts at full handling, with no recovery owed for its first turn",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("build",a);a.system.handling=-6;
  await command("start");assert.equal(a.system.handling,3);assert.equal(a.system.turnState.recovered,undefined);
});

test("only the encounter's vehicles recover: one added after it began waits for the next encounter",async()=>{
  await lastPhase();
  const q=driver("Late"),late=vehicle("Late",q);game.actors.push(q,late);late.system.handling=-3;token(late,400,400,0);
  await command("next");assert.equal(late.system.handling,-3);
});

test("handling lost to fire at the end of the turn is recovered from as the next turn begins",async()=>{
  const {a}=await lastPhase({handling:3});a.system.tires[0].value=1;a.system.burning=true;
  await command("next");
  assert.equal(a.system.tires[0].value,0);assert.equal(a.system.handlingClass,1);
  assert.equal(a.system.handling,-5,"-6 for the lost tire, then the minimum or class of 1");
});

test("a driver the turn's fire puts out of action gives no skill to the recovery",async()=>{
  const {p,a}=await lastPhase({driving:2});a.system.burning=true;p.system.health.value=2;
  await command("next");
  assert.equal(p.system.health.value,1);assert.equal(a.system.handling,-2,"D2 for the injury (p. 30), then HC 3 without Driver +2");
});

test("a driver who has the controls back as the turn begins gives their skill to the recovery",async()=>{
  const {a}=await lastPhase({driving:2}),q=driver("Front");game.actors.push(q);
  a.system.crew.push({actorId:q.id,role:"passenger"});a.system.turnState.substitute={person:q.id,seat:"front"};
  assert.match(await command("next"),/Pilot has the controls of A again/);
  assert.equal(a.system.handling,2,"HC 3 and Driver +2");
});

test("a spinning vehicle recovers handling like any other",async()=>{
  const {a}=await lastPhase({handling:-6});a.system.speed=60;
  a.system.turnState.crash={kind:"spin",angle:90,deceleration:20,started:true,direction:1,travelHeading:0};
  await command("skipMovement",a).catch(()=>{});await command("next");
  assert.equal(a.system.turnState.crash.kind,"spin");assert.equal(a.system.speed,40);assert.equal(a.system.handling,-3);
});

test("an advance retried after its last save failed recovers handling only once",async()=>{
  const {a}=await lastPhase();
  await failedAdvance();assert.equal(a.system.handling,0);
  await command("next");assert.equal(saved.turn,2);assert.equal(a.system.handling,0);
  await phases(5);assert.equal(a.system.handling,3,"and again at the next turn");
});

test("a turn end an earlier version applied but did not finish does not recover twice",async()=>{
  const {a}=await lastPhase({handling:0});// recovered from -3 by that version
  await legacyRecord({fire:{summaries:["Earlier turn end"]}});
  assert.match(await command("next"),/Earlier turn end/);
  assert.equal(saved.turn,2);assert.equal(a.system.handling,0);
  a.system.handling=-3;await phases(5);assert.equal(saved.turn,3);assert.equal(a.system.handling,0,"the next turn recovers");
});

test("an earlier version's failed retry keeps its recovery from being repeated",async()=>{
  const {a}=await lastPhase({handling:0});await legacyRecord({fire:{summaries:[]}});
  await failedAdvance();assert.equal(a.system.handling,0);
  await command("next");assert.equal(saved.turn,2);assert.equal(a.system.handling,0);
});

test("a turn end an earlier version began: confirmed keeps its recovery, re-run recovers as the turn begins",async()=>{
  for(const action of ["confirmPhaseEnd","discardPhaseDebris"]) {
    resetGameplay();const {a}=await lastPhase({handling:action==="confirmPhaseEnd"?0:-3});
    await legacyRecord({step:"fire"});
    await assert.rejects(command("next"),/end-of-turn effects \(handling recovery, fire,/);
    await command(action);await command("next");
    assert.equal(saved.turn,2);assert.equal(a.system.handling,0,action);
  }
});

test("a turn end this version began and the GM confirmed still recovers as the next turn begins",async()=>{
  const {a}=await lastPhase(),update=a.update;let failed=false;
  a.update=async function(data){if(!failed&&"system.burning" in data){failed=true;throw new Error("lost update");}return update.call(this,data);};
  try{await assert.rejects(command("next"),/lost update/);}finally{a.update=update;}
  await assert.rejects(command("next"),/end-of-turn effects \(fire, speed losses/);
  await command("confirmPhaseEnd");assert.equal(a.system.handling,-3);
  await command("next");assert.equal(saved.turn,2);assert.equal(a.system.handling,0);
});
