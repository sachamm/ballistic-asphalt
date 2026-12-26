// SPDX-License-Identifier: GPL-3.0-only
// P0 characterization traces (#33): a move, a declaration, a phase settlement
// and a conditional miss through the real command adapter, checked against a
// ledger written by hand. The check must fail when a write is omitted or a
// cost is charged twice; the controls at the end prove that it does.
import {test} from "node:test";
import assert from "node:assert/strict";
import {adapterTrace,cases} from "./support/architecture-traces.mjs";

// The quantities a command may spend or change, read from one saved state.
function ledger(state,names) {
  const car=uuid=>({spent:state[uuid].system.turnState.spent??0,handling:state[uuid].system.handling,front:state[uuid].system.armor.front.value});
  const gun=uuid=>({ammunition:state[uuid].system.ammunition.value,sustained:state[uuid].system.sustained});
  const counter=uuid=>({x:state[uuid].x,y:state[uuid].y,rotation:state[uuid].rotation});
  const encounter=state[names.encounter];
  return {
    carA:car(names.carA),carB:car(names.carB),gunA:gun(names.gunA),gunB:gun(names.gunB),
    counterA:counter(names.counterA),counterB:counter(names.counterB),
    pilotA:{lastFired:state[names.pilotA].system.lastFired},pilotB:{lastFired:state[names.pilotB].system.lastFired},
    encounter:{turn:encounter.turn,phase:encounter.phase,pending:encounter.pending.length,movementStarted:encounter.movementStarted}
  };
}
function changes(before,after) {
  const changed={};
  for(const [name,fields] of Object.entries(after))for(const [field,value] of Object.entries(fields))if(before[name][field]!==value)changed[`${name}.${field}`]=[before[name][field],value];
  return changed;
}
// Consecutive writes to one store collapse to one entry: how many updates a
// hit or the encounter takes is the adapter's business, the ledger is not.
function writes(step,names) {
  const label=uuid=>Object.keys(names).find(name=>names[name]===uuid)??uuid,list=[];
  for(const event of step.events)if(event.type==="write") {
    const entry=`${label(event.target)} ${event.status}`;
    if(list.at(-1)!==entry)list.push(entry);
  }
  return list;
}
const rolls=step=>step.events.filter(event=>event.type==="roll").map(event=>`${event.formula}=${event.total}`);

function checkTrace(trace,expected) {
  const {names}=trace.context,state=structuredClone(trace.initial);
  assert.equal(trace.steps.length,expected.length,"step count");
  for(const [index,step] of trace.steps.entries()) {
    const want=expected[index],label=`step ${index+1} (${step.action})`,before=ledger(state,names);
    // Every saved change must have gone through a logged write.
    for(const event of step.events)if(event.type==="write"&&event.after!==undefined) {
      assert.deepEqual(event.before,state[event.target],`${label}: write continuity for ${event.target}`);
      state[event.target]=event.after;
    }
    assert.deepEqual(state,step.reloaded,`${label}: saved state differs from the logged writes`);
    assert.deepEqual(changes(before,ledger(step.reloaded,names)),want.changes,`${label}: ledger`);
    assert.deepEqual(writes(step,names),want.writes,`${label}: writes`);
    assert.deepEqual(rolls(step),want.rolls??[],`${label}: rolls`);
    if(want.error)assert.match(step.error??"",want.error,`${label}: error`);
    else assert.equal(step.error,undefined,`${label}: error`);
  }
}

// Expected results, written from the fixture and not copied from a run. Car A
// starts at 10 mph, so its phase-1 allowance is 1 inch; a counter inch is 100
// pixels and A faces up the scene (y falls). Each gun holds 20 rounds, does
// 1d6, and every fixture die shows 3; each car's front armor is 20 and its
// handling 3. These are the alpha profile's outcomes as built, not checked
// against the printed rules: that is the separate oracle gate.
const shot=(pilot,car,gun,pending)=>({
  writes:[`${pilot} saved`,`${car} saved`,`${gun} saved`,"encounter saved"],rolls:["2d6=6","1d6=3"],
  changes:{[`${pilot}.lastFired`]:["","duel:1"],[`${gun}.ammunition`]:[20,19],[`${gun}.sustained`]:[0,1],"encounter.pending":[pending-1,pending]}
});
const move={writes:["carA saved","counterA saved","encounter saved"],changes:{"carA.spent":[0,1],"counterA.y":[400,300],"encounter.movementStarted":[false,true]}};
// A 3-point hit takes 3 armor and is a D1 hazard: handling 3 falls to 2.
const struck=car=>({[`${car}.front`]:[20,17],[`${car}.handling`]:[3,2]});
const expected={
  move:[move],
  // Two inches when one is allowed: refused before any write or roll.
  invalid:[{writes:[],changes:{},error:/insufficient movement/}],
  declaration:[shot("pilotA","carA","gunA",1)],
  // Both hits wait in the queue and settle together when the phase advances.
  mutualFire:[shot("pilotA","carA","gunA",1),shot("pilotB","carB","gunB",2),{
    writes:["encounter saved","carB saved","encounter saved","carA saved","encounter saved"],rolls:["1d2=2","1d2=2"],
    changes:{...struck("carA"),...struck("carB"),"encounter.pending":[2,0],"encounter.phase":[1,2]}
  }],
  // A to-hit roll of 2 misses whatever the modifier. The round and the
  // pilot's shot are still spent; no damage is rolled and nothing is queued.
  // The encounter save records who attacked whom (issue #590).
  miss:[{writes:["pilotA saved","carA saved","gunA saved","encounter saved"],rolls:["2d6=2"],changes:{"pilotA.lastFired":["","duel:1"],"gunA.ammunition":[20,19],"gunA.sustained":[0,1]}}],
  // #98: a counter that did not move restores the turn state, and the retry
  // is one ordinary move.
  tokenFailure:[{writes:["carA saved","counterA failed","carA saved"],changes:{},error:/the counter did not move \(injected write failure\); nothing was spent/},move],
  // The armor write saves and its reply is lost. The phase stops with both
  // hits still queued; the retry finishes B's hit without taking the armor
  // again or rerolling it, then settles A's.
  lostReply:[shot("pilotA","carA","gunA",1),shot("pilotB","carB","gunB",2),{
    writes:["encounter saved","carB lost","encounter saved"],rolls:["1d2=2"],error:/injected lost reply/,changes:{"carB.front":[20,17]}
  },{
    writes:["carB saved","encounter saved","carA saved","encounter saved"],rolls:["1d2=2"],
    changes:{"carB.handling":[3,2],...struck("carA"),"encounter.pending":[2,0],"encounter.phase":[1,2]}
  }]
};

for(const kind of cases)test(`P0 adapter trace: ${kind}`,async()=>{
  const trace=await adapterTrace(kind);
  checkTrace(trace,expected[kind]);
  // The transcript is plain JSON and names who asked and who resolved.
  assert.deepEqual(JSON.parse(JSON.stringify(trace)),trace);
  assert.equal(trace.context.requester,"gm");assert.equal(trace.context.resolver,"gm");
  if(kind==="invalid")assert.equal(trace.steps[0].events.length>0&&trace.steps[0].events.every(event=>event.type==="read"),true);
});
test("P0 adapter trace: every case has an expectation and the same run repeats exactly",async()=>{
  assert.deepEqual(Object.keys(expected).sort(),[...cases].sort());
  const outline=trace=>trace.steps.map(step=>[step.error,step.events.map(event=>[event.type,event.method,event.target,event.status,event.total])]);
  assert.deepEqual(outline(await adapterTrace("mutualFire")),outline(await adapterTrace("mutualFire")));
});

// Controls: each runs the real adapter with one fault and must be rejected.
test("P0 adapter trace control: a cancelled encounter write on a move is caught",async()=>{
  const trace=await adapterTrace("move",{interrupt:target=>target==="Encounter"?"cancelled":undefined});
  assert.throws(()=>checkTrace(trace,expected.move),/step 1 \(move\): ledger/);
});
test("P0 adapter trace control: a cancelled pilot write on a miss is caught",async()=>{
  const trace=await adapterTrace("miss",{interrupt:(target,patch)=>Object.hasOwn(patch,"system.lastFired")?"cancelled":undefined});
  assert.throws(()=>checkTrace(trace,expected.miss),/step 1 \(attack\): ledger/);
});
test("P0 adapter trace control: a round charged twice is caught",async()=>{
  const trace=await adapterTrace("miss",{interrupt:(target,patch)=>{if(patch.items)patch.items[0].system.ammunition.value-=1;}});
  // The adapter reads the round count back and reports this one itself.
  assert.match(trace.steps[0].error,/conflicting value 18/);
  assert.throws(()=>checkTrace(trace,expected.miss),/step 1 \(attack\): ledger/);
});
test("P0 adapter trace control: a second armor write for one hit is caught",async()=>{
  const trace=await adapterTrace("mutualFire",{interrupt:(target,patch)=>{if(Object.hasOwn(patch,"system.armor.front.value"))patch["system.armor.front.value"]-=3;}});
  assert.throws(()=>checkTrace(trace,expected.mutualFire),/step 3 \(next\): ledger/);
});
test("P0 adapter trace control: a caller's fault adds to the case's own",async()=>{
  // The counter write still fails as the case says; the cancelled restore is extra.
  let cancel=false;
  const trace=await adapterTrace("tokenFailure",{interrupt:(target,patch)=>{
    if(target==="Scene.scene.Token.t7"){cancel=true;return undefined;}
    if(cancel&&Object.hasOwn(patch,"system.turnState")){cancel=false;return "cancelled";}
  }});
  const [first]=trace.steps,names=trace.context.names;
  assert.deepEqual(first.events.filter(event=>event.type==="write").map(event=>`${event.target} ${event.status}`),[`${names.carA} saved`,`${names.counterA} failed`,`${names.carA} cancelled`]);
  assert.match(first.error,/Do not repeat the move/);
  assert.throws(()=>checkTrace(trace,expected.tokenFailure),/step 1 \(move\): ledger/);
});
test("P0 adapter trace control: a saved change with no logged write is caught",async()=>{
  const trace=await adapterTrace("move"),[step]=trace.steps;
  step.events=step.events.filter(event=>event.type!=="write"||event.target!==trace.context.names.counterA);
  assert.throws(()=>checkTrace(trace,expected.move),/saved state differs from the logged writes/);
});
