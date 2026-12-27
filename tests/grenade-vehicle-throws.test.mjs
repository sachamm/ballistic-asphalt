// SPDX-License-Identifier: GPL-3.0-only
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {phaseKey} from "../module/services/gameplay.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

// Force the landing 2d6 to a chosen pair of dice; other rolls stay seeded.
function landingDice(first,second) {
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=first+second;this.dice=[{results:[{result:first,active:true},{result:second,active:true}]}];}return this;}};
}
// A seated crew member in a car whose counter centre sits at (4.25, 4.5) inches, heading north.
async function seatedGrenadier(preset="smokeGrenade",{impactFuse=false}={}) {
  const p=driver("Seated grenadier"),a=vehicle("Grenade car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;
  globalThis.game.actors.push(p,a);token(a,400,400,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",p,{preset,impactFuse});return {p,a,item:p.items.at(-1)};
}

test("a seated occupant throws through the chosen side, spends the firing action and gets no adjacent placement",async()=>{
  const {p,a,item}=await seatedGrenadier();await command("start");
  await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"right"}),/side arc/);assert.equal(item.system.charges.value,1);
  await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:10.5,y:4.5,firingSide:"right"}),/five inches/);assert.equal(item.system.charges.value,1);
  const report=await command("throwGrenade",p,{itemId:item.id,x:4,y:4.5,firingSide:"left"});
  assert.match(report,/thrown from Grenade car; landing roll in five phases/);assert.doesNotMatch(report,/moving vehicle/);
  const grenade=saved.grenades[0];
  assert.equal(grenade.placed,false);assert.equal(grenade.fromVehicle,true);assert.equal(grenade.vehicle,a.uuid);assert.equal(grenade.actor,p.uuid);
  assert.deepEqual(grenade.origin,{x:4.25,y:4.5});assert.equal(grenade.modifiers.range,4);assert.equal(grenade.modifiers.vehicle,0);
  assert.equal(item.system.charges.value,0);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("throwing from a moving vehicle applies the specific -2 rather than stacking the generic hand-weapon penalty",async()=>{
  const {p,a,item}=await seatedGrenadier();a.system.speed=10;await command("start");
  await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.5,firingSide:"left"}),/movement to resolve/);assert.equal(item.system.charges.value,1);
  await command("move",a,{kind:"straight",distance:1});
  const report=await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.5,firingSide:"left"});
  assert.match(report,/moving vehicle -2/);
  assert.deepEqual(saved.grenades[0].origin,{x:4.25,y:3.5});assert.deepEqual(saved.grenades[0].modifiers,{range:0,vehicle:-2,skill:0,maneuver:0,visibility:0,other:0});
});

test("the throwing vehicle's own counter does not deflect its grenade, and an exact landing uses the target square",async()=>{
  const {p,item}=await seatedGrenadier("smokeGrenade",{impactFuse:true});await command("start");landingDice(6,6);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  assert.equal(saved.grenades.length,0);assert.deepEqual(saved.grenadeHistory[0].position,{x:2.25,y:4.5});
  assert.doesNotMatch(saved.grenadeHistory[0].landingReport,/solid-object/);assert.equal(scene.drawings.length,1);
});

for(const pair of [[1,1],[1,2]])test(`a natural ${pair[0]+pair[1]} from a vehicle drops the grenade inside it, where an impact fuse sets it off at once`,async()=>{
  const {p,a,item}=await seatedGrenadier("blastGrenade",{impactFuse:true});await command("start");landingDice(...pair);
  const before=structuredClone(a.system.armor);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left",modifier:10});await phases(5);
  const record=saved.grenadeHistory[0];
  assert.equal(record.insideVehicle,a.uuid);assert.deepEqual(record.position,{x:4.25,y:4.5});assert.match(record.landingReport,/dropped inside the throwing vehicle/);
  // Inside, no outside blast: the occupant and the interior take it (tests/grenade-inside-vehicle.test.mjs).
  assert.equal(record.blastRoll,3);assert.equal(scene.drawings.length,0);
  assert.equal(saved.pending.filter(hit=>hit.cause==="grenade blast").length,0);
  assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.cause]),[[p.uuid,"grenade blast inside the vehicle"],[a.uuid,"grenade blast inside the vehicle"]]);assert.deepEqual(a.system.armor,before);
});

test("a natural 4 from a vehicle is an ordinary miss, not a mishap",async()=>{
  const {p,item}=await seatedGrenadier("smokeGrenade",{impactFuse:true});await command("start");landingDice(2,2);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  assert.equal(saved.grenadeHistory[0].insideVehicle,undefined);assert.equal(scene.drawings.length,1);
});

test("a seated thrower shares the crew firing action and cannot throw without a recorded vehicle",async()=>{
  const {p,a,item}=await seatedGrenadier();await command("setupPersonal",p,{preset:"smokeGrenade"});const second=p.items.at(-1);await command("start");
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  await assert.rejects(command("throwGrenade",p,{itemId:second.id,x:2.25,y:4.5,firingSide:"left"}),/firing action/);assert.equal(second.system.charges.value,1);
  a.system.crew=[];p.system.seatedVehicle="";await phases(5);
  await assert.rejects(command("throwGrenade",p,{itemId:second.id,x:2.25,y:4.5,firingSide:"left"}),/occupied vehicle/);assert.equal(second.system.charges.value,1);
});

test("a crash that prevents aimed fire also blocks a seated grenade throw",async()=>{
  const {p,a,item}=await seatedGrenadier();await command("start");
  a.system.turnState={...a.system.turnState,phase:phaseKey(saved),spent:0,maneuver:0,firePenalty:null};
  await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"}),/crash prevents aimed fire/);
  assert.equal(item.system.charges.value,1);assert.equal(saved.grenades?.length??0,0);
});

test("a timer grenade dropped inside a vehicle is reported where the vehicle is when it goes off",async()=>{
  const {p,a,item}=await seatedGrenadier();a.system.speed=10;await command("start");landingDice(1,1);
  await command("move",a,{kind:"straight",distance:1});
  await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.5,firingSide:"left"});
  a.system.speed=0;await phases(5);assert.equal(saved.grenades[0].insideVehicle,a.uuid);assert.deepEqual(saved.grenades[0].position,{x:4.25,y:3.5});
  scene.tokens.contents.find(token=>token.actor===a).y=200;await phases(5);
  const record=saved.grenadeHistory[0];assert.deepEqual(record.position,{x:4.25,y:2.5});assert.equal(scene.drawings.length,0);
});

// Sacha, 2026-12-25 (#17): a grenade targets a square or object; the speed of the thrower's vehicle is irrelevant.
for(const [name,dice] of [["an exact landing",[6,6]],["a miss",[2,2]]])test(`${name}: a grenade from a car at 50 mph comes down where one from a parked car does`,async()=>{
  const landings=[];
  for(const speed of [0,50]) {
    resetGameplay();const {p,a,item}=await seatedGrenadier("smokeGrenade",{impactFuse:true}),counter=scene.tokens.contents.find(entry=>entry.actor===a);
    counter.y=speed?1100:1000;a.system.speed=speed;await command("start");landingDice(...dice);
    const drive=async()=>{if(speed)await command("move",a,{kind:"straight",distance:1});};
    await drive();
    await command("throwGrenade",p,{itemId:item.id,x:2.25,y:10.5,firingSide:"left"});
    assert.deepEqual(saved.grenades[0].origin,{x:4.25,y:10.5});assert.equal(saved.grenades[0].modifiers.vehicle,speed?-2:0);
    // The car drives on for the whole flight.
    for(let phase=0;phase<5;phase++){await command("next");await drive();}
    assert.equal(counter.y,speed?500:1000);
    assert.equal(saved.grenadeHistory.length,1);landings.push(saved.grenadeHistory[0].position);
  }
  assert.deepEqual(landings[1],landings[0]);
  if(dice[0]===6)assert.deepEqual(landings[1],{x:2.25,y:10.5});else assert.notDeepEqual(landings[1],{x:2.25,y:10.5});
});

for(const [targetOffset,penalty] of [[-20,-2],[-9.99,0],[10,-1],[19.99,-1]])test("a hand throw from a car counts height in either direction: "+targetOffset,async()=>{
  const {p,item}=await seatedGrenadier();await command("start");
  const aim={itemId:item.id,x:2.25,y:4.5,firingSide:"left"};
  await assert.rejects(command("throwGrenade",p,{...aim,targetOffset:75}),/five inches/);
  landingDice(6,6);
  await command("throwGrenade",p,{...aim,targetOffset});
  assert.equal(saved.grenades[0].modifiers.height??0,penalty);
  await phases(5);
  assert.equal(saved.grenades[0].landingTotal,12+penalty);
  assert.equal(saved.grenades[0].elevation,targetOffset);
});
