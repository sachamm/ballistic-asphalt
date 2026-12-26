// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 31: an exploding vehicle does 1d6 to each vehicle and pedestrian within 2 inches.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {counterGap,inExplosion,sideToward} from "../module/rules/explosion-blast.mjs";

beforeEach(resetGameplay);
const car=(x,y,rotation=0)=>({pose:{x,y,rotation},length:1,width:0.5});

test("reach is measured from counter to counter, edge to edge",()=>{
  assert.equal(counterGap(car(0,0),car(0,3)),2);assert.equal(counterGap(car(0,0),car(0,0.5)),0);assert.equal(counterGap(car(0,0),car(2.5,0)),2);
  assert.ok(Math.abs(counterGap(car(0,0),car(0,3,90))-2.25)<1e-9,"turned across");
  assert.ok(Math.abs(counterGap(car(0,0),car(3.5,5))-5)<1e-9,"corner to corner");
  assert.ok(inExplosion(car(0,0),car(0,3)));assert.ok(!inExplosion(car(0,0),car(0,3.01)));
});

test("the side hit is the one toward the wreck",()=>{
  const wreck={x:0,y:0};
  assert.deepEqual([{x:0,y:3,rotation:0},{x:0,y:3,rotation:180},{x:0,y:3,rotation:90},{x:0,y:3,rotation:270}].map(pose=>sideToward(pose,wreck)),["front","rear","left","right"]);
});

// B burns and carries explosive ammunition; on ones everywhere it explodes at the end of turn 1. One inch is 100 pixels.
async function scenario(place=()=>{}) {
  const p=driver("A pilot"),q=driver("B pilot"),a=vehicle("A",p),b=vehicle("B",q),foot=driver("Walker"),far=driver("Far walker");
  for(const person of [foot,far]){person.system.onFoot=true;person.system.pedestrian={pace:"stationary"};person.system.bodyArmor={value:6,max:6};}
  game.actors.push(p,q,a,b,foot,far);
  const f={p,q,a,b,foot,far,ta:token(a,400,700,0),tb:token(b,400,400,0),tf:token(foot,600,400,0),tr:token(far,1000,400,0)};canvas.scene=scene;place(f);
  await command("start");const weapon=await gun(b);await weapon.update({"system.explosive":true});await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  return f;
}
async function ones(run) {
  const Fixed=globalThis.Roll;globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{return await run();}finally{globalThis.Roll=Fixed;}
}
const armor=(actor,side)=>actor.system.armor[side].value;

test("a car and a pedestrian within 2 inches take a die each at the same phase end; one farther off doesn't",async()=>{
  const f=await scenario(),report=await ones(()=>command("next"));
  assert.match(report,/B's explosion reaches [^.]*A, front: 1d6 \[1\] = 1/);assert.match(report,/Walker: 1d6 \[1\] = 1/);assert.doesNotMatch(report,/Far walker/);
  assert.equal(armor(f.a,"front"),19);assert.equal(armor(f.a,"rear"),20);assert.equal(f.foot.system.bodyArmor.value,5);assert.equal(f.far.system.bodyArmor.value,6);
  assert.equal(saved.pending.length,0);assert.equal(saved.turn,2);
});

test("a wreck, complete cover and a wall between them are left out",async()=>{
  const f=await scenario(f=>{f.a.system.destroyed=true;f.foot.system.pedestrian.cover="safe";});
  assert.doesNotMatch(await ones(()=>command("next")),/explosion reaches/);assert.equal(armor(f.a,"front"),20);assert.equal(f.foot.system.bodyArmor.value,6);
  resetGameplay();const g=await scenario();CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;
  assert.doesNotMatch(await ones(()=>command("next")),/explosion reaches/);assert.equal(armor(g.a,"front"),20);
});

test("protected ammunition vents every magazine through the roof without a surface blast",async()=>{
  const f=await scenario();
  const weapon=f.b.items.find(item=>item.type==="weapon");
  // The saved schema includes the back half even on a short body.
  f.b.system.armor.topBack={value:0,max:0,metal:0,metalMax:0};
  await weapon.update({"system.mount":"rear","system.protectedAmmo":true,"system.ammoEjector":true,"system.magazines":[{id:"spare",ammunition:{value:1,max:20}}]});
  const report=await ones(()=>command("next"));
  assert.doesNotMatch(report,/disarmed next turn/);
  assert.match(report,/vents Test gun through the roof.*21 dice/);
  assert.equal(armor(f.b,"top"),9);
  assert.equal(weapon.system.ammunition.value,0);
  assert.equal(weapon.system.magazines[0].ammunition.value,0);
  assert.equal(Boolean(f.b.system.destroyed),false);
  assert.equal(armor(f.a,"front"),20);
  assert.equal(f.foot.system.bodyArmor.value,6);
});

test("a second turn end doesn't repeat the blast",async()=>{
  const f=await scenario();await ones(async()=>{for(let phase=0;phase<6;phase++)await command("next");});
  assert.equal(armor(f.a,"front"),19);
});

test("an explosion record lost after the wreck was saved is completed once by the retry, blast included",async()=>{
  const f=await scenario(),set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.explosionReminders?.[f.b.uuid]){failed=true;throw new Error("lost confirmation save");}return set.apply(this,args);};
  try{await assert.rejects(ones(()=>command("next")),/lost confirmation save/);}finally{game.settings.set=set;}
  assert.equal(f.b.system.destroyed,true);assert.equal(armor(f.a,"front"),20);assert.equal(saved.pending.length,0);
  await command("confirmPhaseEnd");assert.match(await ones(()=>command("next")),/explosion reaches/);
  assert.equal(armor(f.a,"front"),19);assert.equal(f.foot.system.bodyArmor.value,5);
});

test("discarding an unfinished phase end drops its queued blast with the explosion",async()=>{
  const f=await scenario();await ones(async()=>{
    const set=game.settings.set;let stop=false;
    game.settings.set=async function(...args){if(stop)throw new Error("lost fire record");const done=await set.apply(this,args);if(args[1]==="encounter"&&args[2]?.exploded?.[f.b.uuid])stop=true;return done;};
    try{await assert.rejects(command("next"));}finally{game.settings.set=set;}
  });
  assert.equal(saved.pending.length,2);assert.equal(armor(f.a,"front"),20);
  // Until the GM confirms or discards, advancing again stops before any queued blast is applied.
  await assert.rejects(command("next"),/did not confirm them/);assert.equal(saved.pending.length,2);assert.equal(armor(f.a,"front"),20);assert.ok(!saved.hitStarted);
  await command("discardPhaseDebris");assert.equal(saved.pending.length,0);assert.deepEqual({...saved.exploded},{});
});

test("walls that can't be read leave that target to the GM and don't stop the phase end",async()=>{
  const f=await scenario();CONFIG.Canvas.polygonBackends.sight.testCollision=()=>{throw new Error("no walls");};
  const report=await ones(()=>command("next"));assert.match(report,/A: whether B's explosion reaches it could not be checked; the GM decides/);
  assert.equal(armor(f.a,"front"),20);assert.equal(saved.turn,2);
});
