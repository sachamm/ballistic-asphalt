// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 15 and 30: a vehicle whose driver is wounded or killed meets a D2 hazard.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,setSaved,scene,driver,vehicle,token,command,phases,resetGameplay,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

async function ride({speed=0,armor=0,system={},design={}}={}) {
  const p=driver("Ada"),q=driver("Gunner"),a=vehicle("Car",p);game.actors.push(p,q,a);
  a.system.crew.push({actorId:q.id,role:"gunner"});Object.assign(a.system.design,design);Object.assign(a.system,system);
  p.system.bodyArmor={value:armor,max:3};
  token(a,400,1200,90);canvas.scene=scene;await command("start");await phases(1);a.system.speed=speed;
  return {p,q,a};
}
const report=/Ada was injured while driving, a D2 hazard/;
const hurt=(person,amount,rest={})=>command("injurePerson",person,{amount,...rest});
const marks=a=>a.system.turnState.driverInjuries??[];

test("a wounded driver is a D2 hazard, once",async()=>{
  const {p,a}=await ride();const before=a.system.handling;
  assert.match(await hurt(p,1),report);
  assert.equal(a.system.handling,before-2);assert.equal(marks(a).length,1);
  // It counts against the shots of the phase, like any hazard.
  assert.equal(a.system.turnState.hazard.difficulty,2);
  assert.doesNotMatch(await phases(1),report);assert.equal(marks(a).length,1);
});

test("each injury is a hazard of its own, until the driver is out",async()=>{
  const {p,a}=await ride();
  assert.match(await hurt(p,1),report);
  // Knocked out: the page counts it, though nobody able is left at the controls.
  assert.match(await hurt(p,1),report);assert.equal(p.system.health.value,1);assert.equal(marks(a).length,2);
  // Killed while already unconscious: they were no longer driving.
  assert.doesNotMatch(await hurt(p,1),report);assert.equal(marks(a).length,2);
});

test("body armor that stops the damage leaves no hazard",async()=>{
  const {p,a}=await ride({armor:3});const before=a.system.handling;
  assert.doesNotMatch(await hurt(p,3),report);assert.equal(a.system.handling,before);
  assert.match(await hurt(p,1),report);
});

test("only the person at the controls counts",async()=>{
  const {p,q,a}=await ride();
  assert.doesNotMatch(await hurt(q,1),/while driving/);
  a.system.turnState.substitute={person:q.id,seat:"front"};
  assert.doesNotMatch(await hurt(p,1),report);
  q.system.health.value=3;assert.match(await hurt(q,1),/Gunner was injured while driving/);
});

test("a driver outside the vehicle, or outside an encounter, causes none",async()=>{
  const {p,a}=await ride();p.system.seatedVehicle="Actor.other";
  assert.doesNotMatch(await hurt(p,1),report);p.system.seatedVehicle=a.uuid;p.system.health.value=3;
  await command("end");assert.doesNotMatch(await hurt(p,1),report);assert.equal(marks(a).length,0);
});

test("at speed the control roll is made, and a loss crashes the vehicle",async()=>{
  const {p,a}=await ride({speed:100});a.system.handling=-6;
  assert.match(await hurt(p,1),/a D2 hazard: handling -6; unavoidable control loss/);assert.ok(a.system.turnState.crash);
});

test("a moving cycle whose driver is put out goes to the crash table instead",async()=>{
  const cycle={design:{body:"cycleMedium",wheels:2},system:{tires:["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}))},speed:10};
  const {p,a}=await ride(cycle);
  assert.match(await hurt(p,1),report);const handling=a.system.handling;
  assert.doesNotMatch(await hurt(p,1),report);assert.equal(a.system.handling,handling);assert.equal(marks(a).length,2);
  const next=await phases(1);assert.match(next,/its driver is out, so it goes to Crash Table 1/);assert.doesNotMatch(next,report);
});

test("a hit queued for the phase end that wounds the driver rolls after the hit, and not against the shots",async()=>{
  const {p,a}=await ride();
  setSaved({...saved,pending:[{actorUuid:p.uuid,amount:1}]});
  assert.match(await phases(1),report);assert.equal(p.system.health.value,2);assert.equal(marks(a).length,1);
  assert.equal(a.system.turnState.hazard??null,null);
});

test("the end-of-turn fire that wounds the driver is a hazard at that phase end",async()=>{
  const {p,a}=await ride();await phases(3);assert.equal(saved.phase,5);a.system.burning=true;
  assert.match(await phases(1),report);assert.equal(p.system.health.value,2);assert.equal(marks(a).length,1);
  // Before the next turn begins: it costs that turn's shots nothing.
  assert.equal(a.system.turnState.hazard??null,null);
});

test("a hazard that could not be saved is reported and still owed",async()=>{
  const {p,a}=await ride();const notices=gmNotices(),update=a.update;
  a.update=async function(change){if(change["system.turnState.driverInjuries"])return undefined;return update.call(this,change);};
  assert.match(await hurt(p,1),/injury hazard was not applied/);assert.equal(p.system.health.value,2);assert.equal(notices.length,1);
  a.update=update;assert.match(await phases(1),report);assert.equal(marks(a).length,1);
});

test("an injury recorded before this rule existed is not rolled for",async()=>{
  const {p,a}=await ride();p.system.health.value=2;p.system.medical={log:[{action:"injury",health:2,encounter:saved.id,at:1}]};
  assert.doesNotMatch(await phases(1),report);assert.equal(marks(a).length,0);
});

test("in the air the road below adds nothing",async()=>{
  const {p,a}=await ride();const before=a.system.handling;a.system.conditions={...a.system.conditions,weather:"heavyRain"};
  assert.match(await hurt(p,1),report);assert.equal(a.system.handling,before-4);
  a.system.handling=before;p.system.health.value=3;a.system.turnState.airborne={distance:1};
  assert.match(await hurt(p,1),report);assert.equal(a.system.handling,before-2);
});
