// SPDX-License-Identifier: GPL-3.0-only
// Fire from a vehicle in flight (Classic pp. 15-16; Sacha's decisions of
// 2026-12-23, issue #205): personal weapons and hand-thrown grenades used by
// someone aboard take the airborne -2, and dropped weapons place nothing.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene,saved,RegionDocument} from "./support/gameplay-fixture.mjs";
import {airborneDropWasted} from "../module/rules/airborne.mjs";
beforeEach(resetGameplay);

const flight=counter=>({kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:1,takeoff:{turn:1,phase:1},expectedLanding:{turn:1,phase:2},id:"set",counter:counter.uuid});

test("a dropped weapon is wasted while any flight record, even an unreadable one, is present",()=>{
  assert.equal(airborneDropWasted({airborne:{kind:"jump"}}),true);
  assert.equal(airborneDropWasted({airborne:{kind:"unknown"}}),true);
  assert.equal(airborneDropWasted({airborne:null}),false);
  assert.equal(airborneDropWasted({}),false);
  assert.equal(airborneDropWasted(undefined),false);
});

// A passenger seated in a stationary car at (4.25, 4.5) inches, with a pedestrian target to the west.
async function passengerShot(airborne) {
  resetGameplay();
  const d=driver("Driver"),rider=driver("Passenger"),q=driver("Foot target"),a=vehicle("Jump car",d);
  rider.system.onFoot=false;rider.system.seatedVehicle=a.uuid;a.system.crew.push({actorId:rider.id,role:"passenger"});
  q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=10;
  game.actors.push(d,rider,q,a);const counter=token(a,400,400,0),target=token(q,0,400,0);canvas.scene=scene;
  await command("setupPersonal",rider,{preset:"rifle"});const weapon=rider.items[0];await command("start");
  if(airborne)a.system.turnState.airborne=flight(counter);
  return command("personalAttack",rider,{itemId:weapon.id,targetUuid:target.uuid,firingSide:"left"});
}

test("a passenger's personal shot from the airborne vehicle takes -2, and from a grounded one does not",async()=>{
  assert.match(await passengerShot(true),/"airborne":-2/);
  assert.doesNotMatch(await passengerShot(false),/airborne/);
});

async function thrownGrenade(airborne) {
  resetGameplay();
  const p=driver("Seated grenadier"),a=vehicle("Jump car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;
  game.actors.push(p,a);const counter=token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);await command("start");
  if(airborne)a.system.turnState.airborne=flight(counter);
  const report=await command("throwGrenade",p,{itemId:item.id,x:4,y:4.5,firingSide:"left"});
  const modifiers=structuredClone(saved.grenades[0].modifiers);
  // Five phases later the landing roll sums every recorded modifier.
  a.system.turnState.airborne=null;await phases(5);
  const landed=saved.grenadeHistory?.at(-1)??saved.grenades[0];
  return {report,modifiers,landing:landed.landingTotal-landed.landingDice};
}

test("a grenade thrown from the airborne vehicle takes -2, and from a grounded one does not",async()=>{
  const air=await thrownGrenade(true),ground=await thrownGrenade(false);
  assert.match(air.report,/\(airborne -2\)/);assert.equal(air.modifiers.airborne,-2);
  assert.doesNotMatch(ground.report,/airborne/);assert.equal(ground.modifiers.airborne,undefined);
  // Nothing else about the throw changes.
  const {airborne,...rest}=air.modifiers;assert.deepEqual(rest,ground.modifiers);
  // The landing roll counts the -2.
  assert.equal(air.landing,ground.landing-2);
});

// A car whose rear drop puts its field just behind the counter.
async function dropper(preset,airborne) {
  resetGameplay();
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const counter=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const weapon=a.items.find(item=>item.type==="weapon"&&["mine","improvedMine","spikes","oil","burningOil","smoke","paint"].includes(item.system.kind));
  await command("start");
  if(airborne)a.system.turnState.airborne=flight(counter);
  return {p,a,counter,weapon,ammunition:weapon.system.ammunition.value};
}

const droppedPresets=["mine","improvedMine","remoteMine","dualMine","remoteImprovedMine","dualImprovedMine","spikes","oil","burningOil","smoke","tearGasSmoke","paint"];
for(const preset of droppedPresets)test(`a ${preset} dropped from the airborne vehicle spends its shot and places nothing; grounded it places a field`,async()=>{
  const air=await dropper(preset,true);
  const report=await command("attack",air.a,{tokenUuid:air.counter.uuid,itemId:air.weapon.id,person:air.p.id});
  assert.match(report,/dropped from the airborne vehicle has no effect; no field placed, shot used/);
  assert.equal(scene.drawings.length,0);
  assert.equal(air.weapon.system.ammunition.value,air.ammunition-1);
  assert.equal(air.weapon.system.lastFired,`${saved.id}:${saved.turn}`);
  // The firing action is spent too.
  await assert.rejects(command("attack",air.a,{tokenUuid:air.counter.uuid,itemId:air.weapon.id,person:air.p.id}),/already fired/);

  const ground=await dropper(preset,false);
  const placed=await command("attack",ground.a,{tokenUuid:ground.counter.uuid,itemId:ground.weapon.id,person:ground.p.id});
  assert.match(placed,/placed .* field/);assert.equal(scene.drawings.length,1);
  assert.equal(ground.weapon.system.ammunition.value,ground.ammunition-1);
});

test("an automatic dropper firing while airborne spends its shot and places nothing",async()=>{
  const {a,weapon,ammunition}=await dropper("oil",true);
  // A stationary vehicle drops in phase 5.
  weapon.system.automatic=true;saved.phase=5;
  const report=await command("next");
  assert.match(report,/dropped from the airborne vehicle has no effect; no field placed, shot used/);
  assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,ammunition-1);
});

test("a dropped weapon fired airborne over water skips the port roll",async()=>{
  const {p,a,counter,weapon}=await dropper("oil",true);
  const lake=new RegionDocument();lake.name="Lake";lake.documentName="Region";
  Object.assign(lake.source,{name:"Lake",shapes:[{type:"rectangle",x:0,y:0,width:5000,height:5000,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:1}}}});
  scene.regions.push(lake);
  let rolled=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled++;return super.evaluate();}};
  let report;try{report=await command("attack",a,{tokenUuid:counter.uuid,itemId:weapon.id,person:p.id});}finally{globalThis.Roll=BaseRoll;}
  assert.doesNotMatch(report,/port roll|water/);assert.match(report,/no field placed, shot used/);assert.equal(rolled,0);
  // Grounded in the same lake, the port roll is made.
  a.system.turnState.airborne=null;saved.turn++;
  assert.match(await command("attack",a,{tokenUuid:counter.uuid,itemId:weapon.id,person:p.id}),/port roll/);
});
