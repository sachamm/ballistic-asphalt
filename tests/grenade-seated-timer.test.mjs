// SPDX-License-Identifier: GPL-3.0-only
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const idle=actor=>assert.equal(actor.system.personalOperation?.kind,undefined);

// A car with a driver and a seated gunner who carries a saved timer grenade.
async function seatedCrew(preset="smokeGrenade",{impactFuse=false}={}) {
  const d=driver("Wheelman"),g=driver("Gunner"),a=vehicle("Timer car",d);a.system.crew.push({actorId:g.id,role:"gunner"});
  for(const person of [d,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  globalThis.game.actors.push(d,g,a);token(a,400,400,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",g,{preset,impactFuse});const item=g.items.at(-1);
  await command("setupPersonal",d,{preset,impactFuse});return {d,g,a,item,driverItem:d.items.at(-1)};
}

test("a seated gunner sets a grenade timer over five phases without activating it",async()=>{
  const {g,item}=await seatedCrew();await command("start");
  const report=await command("setGrenadeTimer",g,{itemId:item.id,delay:3});
  assert.match(report,/setting grenade timer in Timer car; completes in five phases/);
  assert.equal(g.system.personalOperation.kind,"grenadeSetting");assert.equal(g.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.equal(item.system.grenadeDelay,1);
  await assert.rejects(command("throwGrenade",g,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"}),/pending action/);
  await phases(4);assert.equal(item.system.grenadeDelay,1);
  await phases(1);assert.equal(item.system.grenadeDelay,3);idle(g);
  assert.equal(item.system.charges.value,1);assert.equal(saved.grenades?.length??0,0);
});

// Sacha, 2026-12-23 (#17): "Setting the timer uses the driver's action for the
// turn, the same as it does for anyone else. The driver gives up firing that
// turn to do it." The driver keeps driving.
test("a driver setting a grenade timer keeps driving but gives up firing until it completes",async()=>{
  const {d,a,driverItem}=await seatedCrew();await gun(a);const weapon=a.items.at(-1);await command("setupPersonal",d,{preset:"smokeGrenade"});const spare=d.items.at(-1);
  a.system.speed=50;await command("start");await command("move",a,{kind:"straight",distance:1});
  const report=await command("setGrenadeTimer",d,{itemId:driverItem.id,delay:4});
  assert.match(report,/Wheelman: setting grenade timer in Timer car; completes in five phases/);
  assert.equal(d.system.personalOperation.kind,"grenadeSetting");assert.equal(d.system.lastFired,`${saved.id}:${saved.turn}`);
  // Still the vehicle's driver in the next phase: speed changes and movement work.
  await phases(1);
  await command("speed",a,{speed:40});assert.equal(a.system.speed,40);
  const y=scene.tokens.contents.find(token=>token.actor===a).y;await command("move",a,{kind:"straight",distance:1});
  assert.notEqual(scene.tokens.contents.find(token=>token.actor===a).y,y);
  // No firing or throwing while the setting runs.
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:d.id,targetUuid:a.uuid}),/busy with personal equipment|already acted/);
  await assert.rejects(command("throwGrenade",d,{itemId:spare.id,x:2.25,y:4.5,firingSide:"left"}),/pending action/);
  // Five phases from the start, as for anyone: movement is resolved each phase first.
  for(let i=0;i<3;i++){try{await command("move",a,{kind:"straight",distance:1});}catch{}await phases(1);}
  assert.equal(driverItem.system.grenadeDelay,1);
  try{await command("move",a,{kind:"straight",distance:1});}catch{}
  await phases(1);assert.equal(driverItem.system.grenadeDelay,4);idle(d);
});

test("another personal-equipment operation still leaves the vehicle without a driver",async()=>{
  const {d,a}=await seatedCrew();await command("setupPersonal",d,{preset:"heavyPistol"});const pistol=d.items.at(-1);pistol.system.ammunition.value=2;
  await command("setupPersonalClip",d,{itemId:pistol.id,clipType:"standard"});const clip=d.items.at(-1);
  await command("start");
  await command("reloadPersonal",d,{itemId:pistol.id,clipId:clip.id});assert.ok(d.system.personalOperation.encounter);assert.notEqual(d.system.personalOperation.kind,"grenadeSetting");
  await assert.rejects(command("speed",a,{speed:10}),/busy with personal equipment/);assert.equal(a.system.speed,0);
});

test("the seated setting shares the turn's firing action and needs a recorded vehicle",async()=>{
  const {g,a,item}=await seatedCrew();await command("setupPersonal",g,{preset:"smokeGrenade"});const second=g.items.at(-1);await command("start");
  await command("throwGrenade",g,{itemId:second.id,x:2.25,y:4.5,firingSide:"left"});
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:2}),/firing action/);idle(g);
  a.system.crew=a.system.crew.filter(member=>member.actorId!==g.id);g.system.seatedVehicle="";await phases(5);
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:2}),/occupied vehicle before setting a grenade timer/);idle(g);
});

test("an impact fuse cannot take a timer setting from a seat",async()=>{
  const {g,item}=await seatedCrew("smokeGrenade",{impactFuse:true});await command("start");
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:2}),/impact fuse replaces the timer/);
  idle(g);assert.equal(g.system.lastFired,"");
});

test("a moving vehicle must finish its movement before a seated timer setting starts",async()=>{
  const {g,a,item}=await seatedCrew();a.system.speed=10;await command("start");
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:2}),/movement to resolve/);idle(g);
  await command("move",a,{kind:"straight",distance:1});
  await command("setGrenadeTimer",g,{itemId:item.id,delay:2});assert.equal(g.system.personalOperation.delay,2);
});

test("a hook-cancelled actor update is reported, not claimed",async()=>{
  const {g,item}=await seatedCrew();await command("start");
  const original=g.update;g.update=async()=>undefined;
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:5}),/was not recorded; nothing changed/);
  g.update=original;idle(g);assert.equal(item.system.grenadeDelay,1);
  await command("setGrenadeTimer",g,{itemId:item.id,delay:5});assert.equal(g.system.personalOperation.delay,5);
});

test("a seated gunner knocked out mid-setting keeps the previous delay",async()=>{
  const {g,item}=await seatedCrew();await command("start");
  await command("setGrenadeTimer",g,{itemId:item.id,delay:4});g.system.health.value=1;
  const report=await phases(5);assert.match(report,/timer setting cancelled/);
  assert.equal(item.system.grenadeDelay,1);idle(g);
});

test("an attached sidecar passenger can set a grenade timer",async()=>{
  const rider=driver("Rider"),passenger=driver("Sidecar passenger"),cycle=vehicle("Timer bike",rider);
  cycle.system.design={...cycle.system.design,body:"cycleHeavy",plant:"cycle3",wheels:2,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  cycle.system.sidecar={attached:true,passengerId:passenger.id};
  for(const person of [rider,passenger]){person.system.onFoot=false;person.system.seatedVehicle=cycle.uuid;}
  globalThis.game.actors.push(rider,passenger,cycle);token(cycle,400,400,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",passenger,{preset:"smokeGrenade"});const item=passenger.items.at(-1);await command("start");
  assert.match(await command("setGrenadeTimer",passenger,{itemId:item.id,delay:2}),/in Timer bike/);
  await phases(5);assert.equal(item.system.grenadeDelay,2);
});

test("vehicle-weapon fire and a seated timer setting share the gunner's action both ways",async()=>{
  const {g,a,item}=await seatedCrew(),weapon=await gun(a),other=driver("Target driver"),b=vehicle("Target car",other);
  globalThis.game.actors.push(other,b);const target=token(b,400,100,180);await command("start");
  await command("setGrenadeTimer",g,{itemId:item.id,delay:2});
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:g.id,targetUuid:target.uuid,side:"front"}),/busy with personal equipment/);assert.equal(weapon.system.ammunition.value,20);
  await phases(5);assert.equal(item.system.grenadeDelay,2);
  await command("attack",a,{itemId:weapon.id,person:g.id,targetUuid:target.uuid,side:"front"});assert.equal(weapon.system.ammunition.value,19);
  await assert.rejects(command("setGrenadeTimer",g,{itemId:item.id,delay:4}),/firing action/);idle(g);
});
