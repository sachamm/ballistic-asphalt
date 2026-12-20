// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,command,boardingFixture,phases,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function seatedFixture({harness=false}={}) {
  const fixture=await boardingFixture({harness});const {p,payload}=fixture;
  await command("door",p,{...payload,open:true});await phases(5);
  await command("board",p,{...payload,harness});await phases(harness?25:5);
  assert.equal(p.system.onFoot,false);return fixture;
}

test("an occupant jumps from a moving vehicle at once, takes collision injury and waits until next turn",async()=>{
  const {p,a,foot,payload}=await seatedFixture();a.system.speed=40;
  const report=await command("jumpFromVehicle",p,payload);
  assert.match(report,/1d6 at 30 mph rolled 3, 3 injury/);
  assert.equal(p.system.onFoot,true);assert.equal(p.system.seatedVehicle,"");assert.equal(foot.hidden,false);
  assert.equal(p.system.health.value,0);assert.deepEqual(p.system.boarding,{});
  assert.equal(a.system.speed,40,"the vehicle keeps moving without its occupant");
  assert(saved.participants.includes(p.uuid));
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("body armor does not cushion a jump but impact armor halves it",async()=>{
  const plain=await seatedFixture();plain.p.system.bodyArmorType="standard";plain.p.system.bodyArmor={value:3,max:3};plain.a.system.speed=20;
  await command("jumpFromVehicle",plain.p,plain.payload);
  assert.equal(plain.p.system.health.value,2);assert.equal(plain.p.system.bodyArmor.value,3);
  resetGameplay();
  const padded=await seatedFixture();padded.p.system.bodyArmorType="impact";padded.p.system.bodyArmor={value:6,max:6};padded.a.system.speed=40;
  await command("jumpFromVehicle",padded.p,padded.payload);
  assert.equal(padded.p.system.health.value,3);assert.equal(padded.p.system.bodyArmor.value,5);
});

test("a jump at ten mph or less causes no injury and rolls no dice",async()=>{
  const {p,a,payload}=await seatedFixture();a.system.speed=10;
  const BaseRoll=Roll;let rolls=0;globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);rolls++;}};
  try{const report=await command("jumpFromVehicle",p,payload);assert.match(report,/no injury at 0 mph/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(rolls,0);assert.equal(p.system.health.value,3);assert.equal(p.system.onFoot,true);
});

test("the jumper cannot move or fire again until the next turn",async()=>{
  const {p,a,payload}=await seatedFixture();a.system.speed=15;
  await command("jumpFromVehicle",p,payload);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:12.5}),/next turn/);
  a.system.speed=0;await phases(5);await command("pedestrianPace",p,{pace:"run",speed:12.5});assert.equal(p.system.pedestrian.pace,"run");
});

test("jumps require a moving on-road vehicle, an open door and no engaged harness",async()=>{
  const outside=await boardingFixture({harness:false});outside.a.system.speed=30;
  await assert.rejects(command("jumpFromVehicle",outside.p,outside.payload),/not aboard/);
  resetGameplay();
  const stopped=await seatedFixture();
  await assert.rejects(command("jumpFromVehicle",stopped.p,stopped.payload),/ordinary exit/);
  stopped.a.system.speed=30;
  await assert.rejects(command("jumpFromVehicle",stopped.p,{...stopped.payload,side:"right"}),/Open the door/);
  stopped.a.system.conditions={surface:"offroad",weather:"dry",bank:"flat"};
  await assert.rejects(command("jumpFromVehicle",stopped.p,stopped.payload),/GM records/);
  assert.equal(stopped.p.system.onFoot,false);assert.equal(stopped.p.system.health.value,3);
  resetGameplay();
  const strapped=await seatedFixture({harness:true});strapped.a.system.speed=30;
  await assert.rejects(command("jumpFromVehicle",strapped.p,strapped.payload),/harness/);
  assert.equal(strapped.p.system.onFoot,false);
});
