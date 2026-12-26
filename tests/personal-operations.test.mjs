// SPDX-License-Identifier: GPL-3.0-only
// Timed personal actions are held in the GM's records; the character's own copy decides nothing (#15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {encounter} from "../module/services/gameplay.mjs";
import {heldOperation,PERSONAL_OPERATIONS} from "../module/services/personal-operations.mjs";
import {resetGameplay,driver,token,command,scene,phases,documents} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const store=()=>game.settings.get("ballistic-asphalt",PERSONAL_OPERATIONS);
const put=value=>game.settings.set("ballistic-asphalt",PERSONAL_OPERATIONS,value);
async function refusing(key,refuse,run){const settings=game.settings,set=settings.set;settings.set=async function(scope,name,value){if(name===key&&refuse(value))throw new Error("offline");return set.apply(this,arguments);};try{return await run();}finally{settings.set=set;}}
// Someone on foot with a pistol holding 2 rounds and a full spare clip of 8, in an encounter.
async function shooter() {
  const p=driver("Loader");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1);await command("setupPersonalClip",p,{itemId:pistol.id});const clip=p.items.at(-1);pistol.system.ammunition.value=2;
  await command("start");
  return {p,pistol,clip,reload:()=>command("reloadPersonal",p,{itemId:pistol.id,clipId:clip.id}),rounds:()=>[pistol.system.ammunition.value,clip.system.ammunition.value]};
}
async function tube() {
  const p=driver("Loader"),q=driver("Helper");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);const foot=token(p,0,400,0),near=token(q,25,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"bazooka"});const weapon=p.items[0];await command("setupPersonalClip",p,{itemId:weapon.id});const shell=p.items[1];weapon.system.ammunition.value=0;
  await command("start");near.x=foot.x+25;near.y=foot.y;await command("reloadPersonal",p,{itemId:weapon.id,clipId:shell.id,person:q.id});
  return {p,q,weapon};
}

test("a new encounter has no actions; starting one records it with the GM, and finishing takes it out",async()=>{
  const f=await shooter();assert.deepEqual(store(),{encounter:encounter().id,entries:[]});
  await f.reload();assert.deepEqual(store().entries,[{person:f.p.uuid,operation:f.p.system.personalOperation}]);
  await phases(5);assert.deepEqual([f.rounds(),store().entries,f.p.system.personalOperation],[[8,2],[],{}]);
});

test("a copy its owner shortens, changes or clears decides nothing",async()=>{
  const f=await shooter();await f.reload();const held=heldOperation(f.p,encounter());
  f.p.system.personalOperation={...held,at:0,weapon:"other"};await phases(1);
  assert.deepEqual([f.rounds(),f.p.system.personalOperation],[[2,8],held],"not sooner, and the copy is put back");
  f.p.system.personalOperation={};
  await assert.rejects(command("pedestrianPace",f.p,{pace:"run",speed:5}),/equipment action/);assert.deepEqual(f.p.system.personalOperation,held,"still busy");
  f.p.system.personalOperation={};await phases(3);assert.deepEqual(f.rounds(),[2,8]);f.p.system.personalOperation={};
  assert.match(await command("next"),/reload completed/);assert.deepEqual([f.rounds(),f.p.system.personalOperation],[[8,2],{}]);
});

test("a forged copy is cleared at the phase end and does nothing",async()=>{
  const f=await shooter();f.p.system.personalOperation={encounter:encounter().id,owner:f.p.uuid,weapon:f.pistol.id,clip:f.clip.id,helper:"",at:0};
  assert.match(await phases(1),/Loader: a personal action with no GM record was cleared/);assert.deepEqual([f.rounds(),f.p.system.personalOperation],[[2,8],{}]);
});

test("an action the GM's record can't save does not start",async()=>{
  const f=await shooter();f.p.system.pedestrian.pace="run";f.p.system.pedestrian.speed=0;
  await refusing(PERSONAL_OPERATIONS,()=>true,()=>assert.rejects(f.reload(),/GM's record of this action could not be saved.*nothing changed/));
  assert.deepEqual([f.p.system.personalOperation,f.p.system.lastFired,f.p.system.pedestrian.pace,store().entries],[{},"","run",[]]);
  await f.reload();await phases(5);assert.deepEqual(f.rounds(),[8,2]);
});

test("an end that can't be recorded or saved is tried again, and never runs twice",async()=>{
  const f=await shooter();await f.reload();await phases(4);
  const report=await refusing(PERSONAL_OPERATIONS,()=>true,()=>command("next"));
  assert.match(report,/stays pending/);assert.deepEqual([f.rounds(),store().entries.length],[[2,8],1]);
  const update=f.p.update;f.p.update=async function(change,...rest){return "system.personalOperation" in change?undefined:update.call(this,change,...rest);};
  assert.match(await command("next"),/stays pending/);f.p.update=update;assert.deepEqual([f.rounds(),store().entries.length],[[2,8],1]);
  assert.match(await command("next"),/reload completed/);assert.deepEqual(f.rounds(),[8,2]);
  assert.doesNotMatch(await phases(2),/reload/);assert.deepEqual(f.rounds(),[8,2]);
});

test("a helped reload holds both people, whatever their copies say, and a missing reloader frees the helper",async()=>{
  const f=await tube();assert.deepEqual(store().entries.map(entry=>entry.person),[f.p.uuid,f.q.uuid]);
  f.q.system.personalOperation={};await phases(5);assert.deepEqual([f.weapon.system.ammunition.value,store().entries,f.q.system.personalOperation],[1,[],{}]);
  resetGameplay();const g=await tube();documents.delete(g.p.uuid);game.actors.splice(game.actors.indexOf(g.p),1);const state=encounter();state.participants=state.participants.filter(uuid=>uuid!==g.p.uuid);await game.settings.set("ballistic-asphalt","encounter",state);
  assert.match(await phases(5),/Helper: helping with a reload ended, since the reloader is gone/);assert.deepEqual([g.weapon.system.ammunition.value,g.q.system.personalOperation,store().entries],[0,{},[]]);
});

test("anyone's command puts back a cleared copy, so a busy person can't be used by others",async()=>{
  const f=await tube(),held=heldOperation(f.q,encounter());f.q.system.personalOperation={};
  await assert.rejects(command("pedestrianPace",f.p,{pace:"run",speed:5}));assert.deepEqual(f.q.system.personalOperation,held);
  f.q.system.personalOperation={};const update=f.q.update;f.q.update=async()=>undefined;
  await assert.rejects(command("pedestrianPace",f.q,{pace:"run",speed:5}),/unfinished personal action, and their record of it could not be saved/);f.q.update=update;
});

test("an encounter from before these records takes over its actions once",async()=>{
  const f=await shooter();await f.reload();await put({});
  await phases(1);assert.equal(store().entries.length,1);await phases(4);assert.deepEqual(f.rounds(),[8,2]);
  f.p.system.personalOperation={encounter:encounter().id,owner:f.p.uuid,weapon:f.pistol.id,clip:f.clip.id,helper:"",at:0};
  await phases(1);assert.deepEqual(f.rounds(),[8,2],"a later copy without a record is not taken over");
});

test("a new encounter drops an unfinished action",async()=>{
  const f=await shooter();await f.reload();await command("end");await command("start");
  assert.deepEqual([store(),f.p.system.personalOperation,f.rounds()],[{encounter:encounter().id,entries:[]},{},[2,8]]);
});
