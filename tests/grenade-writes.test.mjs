// SPDX-License-Identifier: GPL-3.0-only
// Throwing a grenade, setting its timer and loading or firing a vehicle's launcher read their writes back (#35).
// A refused or failed save throws, launches or loads nothing; a flight that cannot be saved after the spend is named for the GM.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {scene,driver,vehicle,token,command,phases,resetGameplay,saved} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as done");};
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};
async function grenadier(preset="smokeGrenade") {
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const item=p.items.at(-1);
  return {p,item,toss:()=>command("throwGrenade",p,{itemId:item.id,x:0.25,y:2.5})};
}

for(const mode of ["cancel","throw"]) test(`a throw that is not saved (${mode}) leaves the grenade in hand and the action unspent`,async()=>{
  const f=await grenadier();await command("start");const update=f.p.update;
  f.p.update=refuse[mode];
  const error=await failure(f.toss());
  assert.match(error.message,/^Grenadier: the throw of .* could not be saved \(.*\); nothing changed\.$/);
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");
  assert.equal(f.item.system.charges.value,1);assert.equal(f.p.system.lastFired,"");assert.equal((saved.grenades??[]).length,0);
  f.p.update=update;await f.toss();assert.equal(f.item.system.charges.value,0);assert.equal(saved.grenades.length,1);
});

test("a throw saves the grenade and the thrower's action in one update",async()=>{
  const f=await grenadier();await command("start");const update=f.p.update,updates=[];
  f.p.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
  f.item.update=async()=>assert.fail("the grenade is saved through its thrower");
  await f.toss();
  assert.equal(updates.length,1);assert.equal(updates[0].items[0]._id,f.item.id);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a thrown grenade whose flight cannot be saved is named for the GM",async()=>{
  const f=await grenadier();await command("start");const set=game.settings.set;
  game.settings.set=async()=>{throw new Error("secret store detail");};
  const error=await failure(f.toss());game.settings.set=set;
  assert.match(error.message,/^Grenadier: .* was thrown, but its flight was not saved \(.*secret store detail.*\)\. Do not repeat it: the GM resolves this grenade by hand\.$/);
  assert.equal(error.committed,true);assert.doesNotMatch(error.publicMessage,/secret store detail/);assert.equal(f.item.system.charges.value,0);
});

test("a timer set between encounters, or whose setting ends at a phase end, is reported only once saved",async()=>{
  const f=await grenadier("oilGrenade"),update=f.p.update;
  f.p.update=refuse.cancel;
  assert.match((await failure(command("setGrenadeTimer",f.p,{itemId:f.item.id,delay:3}))).message,/the grenade's new timer could not be saved \(the update was refused\); nothing changed\./);
  assert.equal(f.item.system.grenadeDelay,1);f.p.update=update;
  await command("start");await command("setGrenadeTimer",f.p,{itemId:f.item.id,delay:4});
  f.p.update=async function(change,...rest){return change.items?undefined:update.call(this,change,...rest);};
  let report="";for(let i=0;i<8&&!/timer setting/.test(report);i++)report=await phases(1);
  assert.match(report,/the end of the timer setting could not be saved \(the update was refused\); it stays pending and is tried again at the next phase end\./);
  assert.equal(f.item.system.grenadeDelay,1);assert.equal(f.p.system.personalOperation.kind,"grenadeSetting");
  f.p.update=update;
  assert.match(await phases(1),/timer now 4 seconds/);assert.equal(f.item.system.grenadeDelay,4);assert.equal(f.p.system.personalOperation.kind,undefined);
});

async function launcherCar() {
  const gunner=driver("Gunner");gunner.system.gunnery=1;
  const car=vehicle("Launcher car",gunner);car.system.service={funds:500,minutes:0,log:[],salvaged:[],replacements:[]};
  game.actors.push(gunner,car);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);
  const launcher=car.items.find(item=>item.system.kind==="grenadeLauncher");
  token(car,0,500,0);canvas.scene=scene;
  return {gunner,car,launcher,items:update=>function(change,...rest){return change.items?refuse.cancel():update.call(this,change,...rest);}};
}

test("a vehicle launcher's load that is not saved says so, and says when it was already paid for",async()=>{
  const f=await launcherCar(),update=f.car.update;
  f.car.update=f.items(update);
  assert.match((await failure(command("loadGrenadeLauncher",f.car,{itemId:f.launcher.id,rounds:["smoke:impact"]}))).message,/the grenades could not be loaded \(the update was refused\); nothing changed\.$/);
  const paid=await failure(command("loadGrenadeLauncher",f.car,{itemId:f.launcher.id,rounds:["smoke:impact"],paid:true}));
  assert.match(paid.message,/\$\d+ was paid, but the grenades could not be loaded \(the update was refused\)\. Do not buy them again: the GM loads them or refunds the payment\.$/);
  assert.equal(f.launcher.system.ammunition.value,0);
  f.car.update=update;
  assert.match(await command("loadGrenadeLauncher",f.car,{itemId:f.launcher.id,rounds:["smoke:impact"]}),/1 grenade recorded/);assert.equal(f.launcher.system.ammunition.value,1);
});

test("a vehicle launcher's shot that is not saved launches nothing",async()=>{
  const f=await launcherCar(),update=f.car.update,crew=f.gunner.update;
  await command("loadGrenadeLauncher",f.car,{itemId:f.launcher.id,rounds:["smoke:impact","smoke:impact"]});await command("start");
  const fire=()=>command("fireGrenadeLauncher",f.car,{itemId:f.launcher.id,x:0.25,y:2});
  // The crew member's action is not recorded: nothing is spent.
  f.gunner.update=refuse.cancel;
  assert.match((await failure(fire())).message,/nothing was launched\.$/);
  assert.equal(f.launcher.system.ammunition.value,2);assert.equal((saved.grenades??[]).length,0);f.gunner.update=crew;
  // The launcher's round is not saved: nothing flies, and the action stays used.
  f.car.update=f.items(update);
  assert.match((await failure(fire())).message,/the launch could not be saved \(the update was refused\)\. Nothing was launched; this firing action is used\.$/);
  assert.equal(f.launcher.system.ammunition.value,2);assert.equal((saved.grenades??[]).length,0);assert.equal(f.gunner.system.lastFired,`${saved.id}:1`);
  f.car.update=update;
});

test("a vehicle launcher's round and stamp are one update of the vehicle; an unsaved flight is named for the GM",async()=>{
  const f=await launcherCar(),update=f.car.update,updates=[];
  await command("loadGrenadeLauncher",f.car,{itemId:f.launcher.id,rounds:["smoke:impact"]});await command("start");
  f.car.update=async function(change,...rest){if(change.items)updates.push(change);return update.call(this,change,...rest);};
  f.launcher.update=async()=>assert.fail("the launcher is saved through its vehicle");
  const set=game.settings.set;game.settings.set=async()=>{throw new Error("secret store detail");};
  const error=await failure(command("fireGrenadeLauncher",f.car,{itemId:f.launcher.id,x:0.25,y:2}));game.settings.set=set;
  assert.equal(updates.length,1);assert.equal(f.launcher.system.ammunition.value,0);
  assert.match(error.message,/a smoke grenade was launched, but its flight was not saved \(.*\)\. Do not repeat it: the GM resolves this grenade by hand\.$/);
  assert.equal(error.committed,true);assert.doesNotMatch(error.publicMessage,/secret store detail/);
});
