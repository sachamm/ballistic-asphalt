// SPDX-License-Identifier: GPL-3.0-only
// The radio blocker (Compendium, second edition, 1990, pp. 87-88; issue #27). Numbers were read from the page images.
// The fixture's dice show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {withinMiles,BLOCKER_SOURCE} from "../module/rules/radio-blocker.mjs";
import {blockedAt,blockerOn,controlBlocked,radioBlocked} from "../module/services/radio-blocker.mjs";
import {radarDown} from "../module/services/radar-jammer.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990",MILE=352;
beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);
});
// A car with a blocker, a car `inches` ahead of it, and a third car ten inches in front of the second.
async function field(inches,{blocker=["radioBlocker"],near=[],far=[]}={}) {
  const people=["Sender","Near","Far"].map(name=>driver(name)),cars=people.map((person,i)=>vehicle(["Blocker","Near car","Far car"][i],person));
  game.actors.push(...people,...cars);canvas.scene=scene;
  const tokens=[token(cars[0],400,0,0),token(cars[1],400,inches*100,0),token(cars[2],400,(inches+10)*100,0)];
  for(const [i,keys] of [blocker,near,far].entries())for(const preset of keys) {
    await command("preset",cars[i],{preset});
    if(cars[i].items.at(-1).type==="weapon")cars[i].items.at(-1).system.mount="front";
  }
  for(const car of cars)await command("build",car);
  await command("start");
  const on=(value=true)=>command("switchJammer",cars[0],{person:people[0].id,on:value,device:"radioBlocker"});
  return {people,cars,tokens,on};
}

test("the blocker as printed, and its two ranges",()=>{
  const {cost,weight,spaces,durability}=PRESETS.radioBlocker.system;
  assert.deepEqual([cost,weight,spaces,durability.max,BLOCKER_SOURCE],[5000,200,2,1,{publication:BOOK,page:87}]);
  assert.equal(equipmentGateFor("radioBlocker").readyActions.includes("switchJammer"),true);
  assert.deepEqual([withinMiles({x:0,y:0},{x:0,y:3*MILE},3),withinMiles({x:0,y:0},{x:1,y:3*MILE},3),withinMiles({x:0,y:0},{x:MILE,y:0},1)],[true,false,true]);
});

test("switching it on is a firing action, and it costs two power units a minute",async()=>{
  const f=await field(20),[car]=f.cars;
  assert.equal(blockerOn(car,encounter()),false);
  assert.match(String(await f.on()),/switches the radio blocker on \(firing action\)/);
  assert.equal(blockerOn(car,encounter()),true);
  assert.equal(car.system.turnState.jammer??null,null,"it is not the radar jammer");
  await assert.rejects(f.on(false),/already used/);
  const power=car.system.power.value,reports=[];
  // A minute is sixty turns of five phases.
  for(let i=0;i<300;i++)reports.push(String(await phases(1)));
  assert.equal(reports.filter(text=>/radio blocker used 2 power units for a minute/.test(text)).length,1);
  assert.equal(car.system.power.value,power-2);
  assert.match(String(await f.on(false)),/switches the radio blocker off/);
  assert.equal(blockerOn(car,encounter()),false);
});

test("radar within three miles is out, its own vehicle's included, and works beyond",async()=>{
  for(const [inches,down] of [[20,true],[3*MILE-1,true],[3*MILE+1,false]]) {
    resetGameplay();
    const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);
    const f=await field(inches,{near:["radar"]}),scan=()=>command("scanRadar",f.cars[1],{tokenUuid:f.tokens[1].uuid});
    await f.on();
    assert.equal(radarDown(f.cars[1],encounter()),down,`${inches}`);
    assert.equal(radarDown(f.cars[0],encounter()),true);
    if(down)await assert.rejects(scan(),/radio blocker/);else assert.match(String(await scan()),/inches/);
  }
});

test("a blocker that is off, broken or out of the encounter reaches nothing",async()=>{
  const f=await field(20),state=()=>encounter(),point={x:4,y:5};
  assert.equal(blockedAt(state(),scene,point),false);
  await f.on();
  assert.deepEqual([blockedAt(state(),scene,point),blockedAt(state(),{id:"other"},point),radioBlocked(f.people[1],state())],[true,false,false],"a person with no counter is nowhere");
  assert.equal(controlBlocked(f.cars[1],state()),true);
  f.cars[0].items.contents.find(item=>item.system.kind==="radioBlocker").system.durability.value=0;
  assert.equal(blockedAt(state(),scene,point),false);
  assert.match(String(await phases(1)),/radio blocker shut down because the device is out of service/);
});

test("a radar-guided missile is refused under a blocker, and one in flight goes out of control within a mile",async()=>{
  const f=await field(20,{far:["radarMissile"]}),[,near,far]=f.cars,missile=far.items.contents.find(item=>item.system.missileGuidance==="radar");
  f.tokens[2].y=(20+30)*100;
  const fire=()=>command("attack",far,{itemId:missile.id,tokenUuid:f.tokens[2].uuid,targetUuid:f.tokens[1].uuid,person:f.people[2].id,side:"rear"});
  assert.match(String(await fire()),/the missile is away/);
  await f.on();
  assert.match(String(await phases(1)),/blocker/);
  assert.equal(encounter().missiles.length,0);
  assert.equal(near.system.armor.rear.value,20);
  missile.system.ammunition.value=1;
  await phases(5);
  await assert.rejects(fire(),/radio blocker|radar/i);
  assert.equal(missile.system.ammunition.value,1);
});

test("radio control is lost within a mile and the car is driverless",async()=>{
  const f=await field(20,{near:["guidanceReceiver"],far:["guidanceSender"]});
  const [,car,sender]=f.cars,[,,operator]=f.people;
  assert.equal(controlBlocked(car,encounter()),false);
  await f.on();
  assert.equal(controlBlocked(car,encounter()),true);
  f.tokens[0].y=-MILE*100;
  assert.equal(controlBlocked(car,encounter()),false,"beyond a mile the control signal holds");
  assert.equal(radioBlocked(car,encounter()),true,"though other radio within three miles does not");
  assert.ok(sender&&operator);
});

test("a remotely driven car cannot be steered while a blocker is within a mile of it",async()=>{
  const people=["Sender","Controller","Pilot"].map(name=>driver(name)),[jam,controller,pilot]=people;
  const blocker=vehicle("Blocker",jam),sender=vehicle("Console",controller),car=vehicle("Drone",pilot);car.system.crew=[];
  game.actors.push(...people,blocker,sender,car);canvas.scene=scene;
  token(blocker,1600,500,0);token(sender,800,500,0);token(car,300,500,0);
  await command("preset",blocker,{preset:"radioBlocker"});await command("preset",sender,{preset:"guidanceSender"});await command("preset",car,{preset:"guidanceReceiver"});
  for(const actor of [blocker,sender,car])await command("build",actor);
  controller.system.seatedVehicle=sender.uuid;
  await command("pairGuidance",car,{senderId:sender.id,operatorId:controller.id});
  car.system.speed=45;
  await command("start");
  await command("speed",car,{speed:50});
  await command("move",car,{kind:"bend",angle:15,distance:1});
  await command("switchJammer",blocker,{person:jam.id,on:true,device:"radioBlocker"});
  await command("next");
  await assert.rejects(command("move",car,{kind:"bend",angle:15,distance:1}),/driverless/);
});

test("it needs two power units: with fewer it does not switch on, and it shuts down with no draw it cannot pay",async()=>{
  const f=await field(20),[car]=f.cars;
  car.system.power.value=1;
  await assert.rejects(f.on(),/needs power/);
  car.system.power.value=3;
  await f.on();
  car.system.turnState.radioBlockerUse={encounter:encounter().id,through:-1,phases:299};
  assert.match(String(await phases(1)),/used 2 power units.*shut down without a working supply/s);
  assert.deepEqual([car.system.power.value,car.system.turnState.radioBlocker],[1,null]);
  assert.equal(blockerOn(car,encounter()),false);
});

test("a radar-guided missile that flies into the blocker's mile goes out of control where it enters",async()=>{
  const f=await field(MILE-20,{far:["radarMissile"]}),[blocker,near,far]=f.cars,missile=far.items.contents.find(item=>item.system.missileGuidance==="radar");
  // The launcher stands thirty inches beyond the target, outside the mile; the target is inside it.
  f.tokens[2].y=(MILE+10)*100;
  await f.on();
  const before=near.system.armor.rear.value,reports=[];
  reports.push(String(await command("attack",far,{itemId:missile.id,tokenUuid:f.tokens[2].uuid,targetUuid:f.tokens[1].uuid,person:f.people[2].id,side:"rear"})));
  assert.match(reports[0],/the missile is away/);
  for(let i=0;i<10&&encounter().missiles.length;i++)reports.push(String(await phases(1)));
  assert.match(reports.at(-1),/goes out of control near a radio blocker/);
  assert.equal(near.system.armor.rear.value,before);
  assert.equal(blockerOn(blocker,encounter()),true);
  // From the front of the blocker's middle the mile ends at that many inches; it fell no more than a quarter inch in.
  const y=Number(reports.at(-1).match(/comes down at \([\d.]+, ([\d.]+)\)/)[1]);
  assert.ok(y>MILE-1&&y<=MILE+1,`${y}`);
});

test("another vehicle's blocker stops an autopilot that steers by radar, and its handling follows",async()=>{
  const f=await field(20,{near:["navigationUnit","mapCard","autopilot","radar","radarJammer"]}),[,car]=f.cars;
  await command("end");
  await command("programAutopilot",car,{route:"Mill Road to the docks",cruise:40,turning:15,passing:55,positionFix:true});
  await command("start");
  const driving=car.system.turnState.driverPenalty,base=car.system.handlingClass+driving;
  assert.ok(driving>0);
  await f.on();
  assert.deepEqual([car.system.turnState.driverPenalty,car.system.handlingClass],[0,base],"no computer drives it");
  // Its own jammer going off changes nothing while the blocker reaches it.
  await command("switchJammer",car,{person:f.people[1].id,on:true});
  await phases(5);
  await command("switchJammer",car,{person:f.people[1].id,on:false});
  assert.equal(car.system.handlingClass,base);
  // Out of reach, the next phase end gives it back.
  f.tokens[0].y=-4*MILE*100;
  await phases(1);
  assert.deepEqual([car.system.turnState.driverPenalty,car.system.handlingClass],[driving,base-driving]);
});
