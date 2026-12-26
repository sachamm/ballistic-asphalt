// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 39: a roll against a vehicle skill adds the vehicle's handling class less 2.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {vehicleSkillModifier} from "../module/rules/characters.mjs";
import {skillVehicleOptions} from "../module/services/vehicle-skill.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {saved,scene,driver,vehicle,token,command,owner,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

function dice(total) {
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?total:0;this.dice=[];return this;}};
}
function car(name,person,handlingClass,design={}) {
  const a=vehicle(name,person);Object.assign(a.system,{handlingClass});Object.assign(a.system.design,design);game.actors.push(a);return a;
}
const pilot=(name="Pilot",system={})=>{const p=driver(name);Object.assign(p.system,system);game.actors.push(p);return p;};
const check=(p,rest={})=>command("skillCheck",p,{skill:"driving",...rest});

test("the adjustment is the handling class less 2",()=>assert.deepEqual([3,2,1,-1].map(vehicleSkillModifier),[1,0,-1,-3]));

test("a Driving check adds it, on top of the skill and the typed modifier",async()=>{
  const p=pilot("Pilot",{driving:1}),a=car("Car",p,3);dice(4);
  assert.match(await check(p),/^Pilot, Driving \(Car, handling class 3: \+1\): 2d6 4, additional modifier 0, total 6; failure/);
  assert.match(await check(p,{modifier:1}),/additional modifier 1, total 7; success/);
  a.system.handlingClass=1;assert.match(await check(p),/handling class 1: -1\).*total 4;/);
  a.system.handlingClass=2;assert.match(await check(p),/handling class 2: 0\).*total 5;/);
});

test("an untrained driver's cut to the vehicle's handling class is not counted twice",async()=>{
  const p=pilot("Novice",{driving:-1}),a=car("Car",p,1);a.system.turnState.driverPenalty=2;dice(9);
  assert.match(await check(p),/handling class 3: \+1\).*total 6;/);
});

test("only the vehicle the skill drives counts, and other skills take none",async()=>{
  const p=pilot();car("Car",p,3);dice(7);
  assert.match(await check(p,{skill:"cyclist"}),/Cyclist \(not driving a vehicle\).*total 3;/);
  assert.match(await check(p,{skill:"running"}),/^Pilot, Running: .*total 7;/);
  await assert.rejects(check(p,{skill:"running",skillVehicle:"none"}),/applies only to Driving and Cyclist/);
  const rider=pilot("Rider",{campaign:{skills:[{key:"cyclist",level:1}],log:[]}});car("Bike",rider,1,{body:"cycleMedium",wheels:2});
  assert.match(await check(rider,{skill:"cyclist"}),/Bike, handling class 1: -1\).*total 7;/);
});

test("a driver of several vehicles chooses one, or the encounter's counts",async()=>{
  const plain=globalThis.Roll,p=pilot(),a=car("Car",p,3),b=car("Van",p,0);dice(7);
  await assert.rejects(check(p),/driver of several vehicles \(Car, Van\)\. Choose/);
  assert.match(await check(p,{skillVehicle:b.uuid}),/Van, handling class 0: -2\).*total 5;/);
  assert.deepEqual(skillVehicleOptions(p,saved).map(entry=>[entry.value,entry.modifier]),[[a.uuid,"+1"],[b.uuid,"-2"]]);
  token(a,400,400,0);canvas.scene=scene;globalThis.Roll=plain;await command("start");dice(7);
  assert.match(await check(p),/Car, handling class/);
  // The one left out of the fight is neither offered nor taken.
  assert.deepEqual(skillVehicleOptions(p,encounter()).map(entry=>entry.value),[a.uuid]);
  await assert.rejects(check(p,{skillVehicle:b.uuid}),/not driving that vehicle/);
  p.system.seatedVehicle=b.uuid;assert.match(await check(p),/Van, handling class/);
});

test("an unlinked counter's vehicle in the encounter counts, and not the record it was made from",async()=>{
  const p=pilot(),base=car("Car",p,3),copy=vehicle("Car copy",p);copy.system.handlingClass=1;
  const counter=token(copy,400,400,0);counter.actorLink=false;canvas.scene=scene;await command("start");dice(7);
  assert.ok(encounter().participants.includes(copy.uuid));
  assert.match(await check(p),/Car copy, handling class 1: -1\)/);
  assert.deepEqual(skillVehicleOptions(p,encounter()).map(entry=>entry.value),[copy.uuid]);
  await assert.rejects(check(p,{skillVehicle:base.uuid}),/not driving that vehicle/);
});

test("someone else's vehicle is refused, and only the GM leaves the vehicle out",async()=>{
  const p=pilot(),q=pilot("Other");car("Car",p,3);const other=car("Van",q,0);dice(7);
  await assert.rejects(check(p,{skillVehicle:other.uuid}),/not driving that vehicle/);
  assert.match(await check(p,{skillVehicle:"none"}),/no vehicle counted\).*total 7;/);
  await assert.rejects(execute({action:"skillCheck",actorUuid:p.uuid,payload:{phase:phaseKey(encounter()),skill:"driving",skillVehicle:"none"}},owner),/Only the GM can leave the vehicle out/);
});

test("each side of a contest takes its own vehicle",async()=>{
  const p=pilot("Ace"),q=pilot("Bolt");car("Car",p,3);car("Van",q,1);dice(7);
  const contest=rest=>command("skillContest",p,{kind:"quick",skill:"driving",opponent:q.id,opponentSkill:"driving",...rest});
  assert.match(await contest(),/Ace, Driving \(Car, handling class 3: \+1\).*total 8.*Bolt, Driving \(Van, handling class 1: -1\).*total 6.*Ace wins/);
  assert.match(await contest({skillVehicle:"none",opponentVehicle:"none"}),/Inconclusive \(tie\)/);
});
