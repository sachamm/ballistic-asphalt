// SPDX-License-Identifier: GPL-3.0-only
// The second driver position (Compendium, second edition, 1990, p. 89; issue #27). Numbers were read from the page
// image. The fixture's dice show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay,gun} from "./support/gameplay-fixture.mjs";
import {lostCycleDrivers} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {driverSwitch,secondDriverErrors,secondDriverId} from "../module/rules/second-driver.mjs";
import {controllerId,takeControlView} from "../module/rules/substitute-driver.mjs";
import {vehicleSpeedBlocker} from "../module/rules/movement-readiness.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

beforeEach(resetGameplay);
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);};
const unit=(extra={})=>({id:"u",type:"component",system:{...structuredClone(PRESETS.secondDriver.system),location:"equipment",...extra}});

test("it is $1,000, 50 lb and no space, at one gunner's station",()=>{
  const build=(items,gunners=1)=>construction({body:"luxury",crew:1+gunners,gunners,items});
  const bare=build([]),fitted=build([unit()]);
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[1000,50,0]);
  assert.doesNotMatch(fitted.errors.join(),/second driver/);
  assert.match(build([unit()],0).errors.join(),/no gunner/);
  assert.match(build([unit(),unit()]).errors.join(),/takes one/);
  assert.match(secondDriverErrors([unit()],{crew:1,gunners:1}).join(),/with a driver/);
  assert.deepEqual(secondDriverErrors([unit({location:"cargo"})],{crew:1,gunners:0}),[]);
});

test("its gunner is the one assigned, or the only one aboard",()=>{
  const crew=[{role:"driver",actorId:"d"},{role:"gunner",actorId:"g"},{role:"passenger",actorId:"p"}];
  assert.equal(secondDriverId([unit()],crew),"g");
  const two=[...crew,{role:"gunner",actorId:"h"}];
  assert.equal(secondDriverId([unit()],two),"");
  assert.equal(secondDriverId([unit({assignedCrew:"h"})],two),"h");
  assert.equal(secondDriverId([unit({assignedCrew:"p"})],crew),"g","a passenger's place is no gunner's station");
  const vehicle={crew:two,turnState:{}},items=[unit({assignedCrew:"h"})];
  assert.deepEqual(driverSwitch(items,vehicle,"h"),{substitute:{person:"h",seat:"backup"}});
  assert.match(driverSwitch(items,vehicle,"g").refusal,/gunner at the second/);
  assert.match(driverSwitch(items,vehicle,"d").refusal,/already/);
  assert.match(driverSwitch([],vehicle,"h").refusal,/no second/);
});

async function ride({speed=10}={}) {
  allow();
  const p=driver("Driver"),q=driver("Mate"),r=driver("Rider"),a=vehicle("Car",p),b=vehicle("Mark",driver("Other"));game.actors.push(p,q,r,a,b);
  a.system.crew.push({actorId:q.id,role:"gunner"},{actorId:r.id,role:"passenger"});
  q.system.campaign={skills:[{key:"driving",level:0}]};p.system.campaign={skills:[{key:"driving",level:0}]};
  const weapon=await gun(a);await command("preset",a,{preset:"secondDriver"});const second=a.items.at(-1);
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);a.system.power={value:100,max:100};
  const counter=token(a,400,1200,0),aim=token(b,400,800,180);canvas.scene=scene;await command("start");
  a.system.speed=speed;
  return {p,q,r,a,second,weapon,counter,aim,to:person=>command("switchDriver",a,{person:person.id}),
    move:(kind="straight",extra={})=>command("move",a,{tokenUuid:counter.uuid,kind,distance:1,...extra}),
    fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:counter.uuid,targetUuid:aim.uuid,person:q.id,side:"front",modifier:5})};
}

test("switching is a firing action, and the second driver drives with no penalty and no loss of fire",async()=>{
  const f=await ride(),turn=`${saved.id}:1`;
  assert.match(await f.to(f.q),/Mate has the controls of Car, from the second driver position/);
  assert.equal(controllerId(f.a.system),f.q.id);
  assert.equal(f.q.system.lastFired,turn);assert.notEqual(f.p.system.lastFired,turn);
  await assert.rejects(f.to(f.q),/already has the controls/);
  await f.move("bend",{angle:15});
  assert.equal(f.a.system.turnState.maneuver,1,"a D1 bend stays D1");
  await phases(5);f.counter.rotation=0;f.a.system.turnState.crash=null;
  // Steering and firing share the turn, as they do for any driver.
  f.a.system.speed=10;await f.move();await f.fire();
  assert.equal(f.q.system.lastFired,`${saved.id}:2`);
  assert.equal(vehicleSpeedBlocker({vehicle:f.a.system,items:f.a.items.contents,driver:f.q,vehicleUuid:f.a.uuid,state:saved})?.reason?.includes("substitute")??false,false);
  await phases(5);assert.equal(f.a.system.speed,10,"the speed is held");
  assert.equal(controllerId(f.a.system),f.q.id,"and so are the controls");
});

test("the driver takes the controls back, even with the gunner's switch destroyed",async()=>{
  const f=await ride();await f.to(f.q);
  f.second.system.durability.value=0;
  assert.match(await f.to(f.p),/Driver has the controls of Car\. The switch/);
  assert.equal(controllerId(f.a.system),f.p.id);
  assert.equal(f.p.system.lastFired,`${saved.id}:1`);
  await f.move();await phases(5);
  await assert.rejects(f.to(f.q),/switch at the gunner's station is destroyed/);
  await assert.rejects(f.to(f.r),/Choose the driver, or the gunner/);
});

test("with the driver out, the second driver goes on driving, from a stop as well",async()=>{
  const f=await ride();f.p.system.health.value=1;
  await f.to(f.q);await f.move();await phases(5);
  assert.equal(f.a.system.speed,10);
  assert.equal(takeControlView(f.a.system,id=>game.actors.get(id),{uuid:f.a.uuid}),null);
  await assert.rejects(command("takeControl",f.a,{person:f.r.id}),/Mate is driving from the second position/);
  await assert.rejects(f.to(f.p));
  f.a.system.speed=0;
  assert.equal(vehicleSpeedBlocker({vehicle:f.a.system,items:f.a.items.contents,driver:f.q,vehicleUuid:f.a.uuid,state:saved})?.reason?.includes("driver's seat")??false,false);
  // With the second driver out as well, someone in front can take over, as in any vehicle.
  f.a.system.speed=10;f.q.system.health.value=1;
  assert.deepEqual(takeControlView(f.a.system,id=>game.actors.get(id),{uuid:f.a.uuid}).people.map(person=>person.name),["Rider"]);
  assert.match(await command("takeControl",f.a,{person:f.r.id}),/\+D2/);
});

test("someone who is out of the vehicle or cannot use its controls takes none, and keeps their action",async()=>{
  const f=await ride();
  f.q.system.seatedVehicle="another";
  await assert.rejects(f.to(f.q),/cannot drive|another vehicle/);
  f.q.system.seatedVehicle="";f.q.system.onFoot=true;f.q.system.health.value=3;
  token(f.q,900,900,0);saved.participants.push(f.q.uuid);
  await assert.rejects(f.to(f.q),/cannot drive|outside|not aboard|on foot/i);
  assert.deepEqual([controllerId(f.a.system),f.q.system.lastFired??""],[f.p.id,""]);
});

test("if the second driver is put out, an able driver has the controls again when the phase ends",async()=>{
  const f=await ride();await f.to(f.q);await f.move();
  f.q.system.health.value=1;
  assert.match(String(await phases(1)),/Driver has the controls of Car again/);
  assert.equal(controllerId(f.a.system),f.p.id);
});

test("on a cycle, losing whoever has the controls is what crashes it",async()=>{
  const onCycle=async()=>{const f=await ride();Object.assign(f.a.system.design,{body:"cycleHeavy",wheels:2});f.a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));return f;};
  const checked=async()=>{const list=[];await lostCycleDrivers(saved,list);return list.join();},report=/its driver is out, so it goes to Crash Table 1/;
  let f=await onCycle();f.p.system.health.value=0;
  assert.match(await checked(),report,"without the switch, the driver's loss crashes it");
  resetGameplay();f=await onCycle();await f.to(f.q);f.p.system.health.value=0;
  assert.equal(await checked(),"");
  assert.equal(f.a.system.turnState.crash??null,null);
  f.q.system.health.value=0;
  assert.match(await checked(),report);
  assert.equal(f.a.system.turnState.driverLost,f.q.id);
  assert.equal(await checked(),"","and only once");
  // One who has left the cycle no longer drives it.
  resetGameplay();f=await onCycle();await f.to(f.q);f.p.system.health.value=0;f.q.system.seatedVehicle="another";
  assert.match(await checked(),report);
  assert.equal(f.a.system.turnState.driverLost,f.p.id);
});

test("a switch whose firing action cannot be saved leaves the controls where they were",async()=>{
  const f=await ride(),update=f.q.update;
  f.q.update=async()=>undefined;
  await assert.rejects(f.to(f.q),/nothing changed/);
  f.q.update=update;
  assert.equal(controllerId(f.a.system),f.p.id);
  f.q.system.lastFired=`${saved.id}:1`;
  await assert.rejects(f.to(f.q),/already acted this turn/);
});

test("the station is chosen between encounters, among the gunners",async()=>{
  const f=await ride();
  await assert.rejects(command("assignSecondDriver",f.a,{itemId:f.second.id,person:f.q.id}),/between encounters/);
  await command("end");
  assert.match(await command("assignSecondDriver",f.a,{itemId:f.second.id,person:f.q.id}),/Mate's station/);
  await assert.rejects(command("assignSecondDriver",f.a,{itemId:f.second.id,person:f.r.id}),/one of this vehicle's gunners/);
});
