// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {driver,vehicle,token,scene,command,resetGameplay,saved,owner,observer} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {radioRoll} from "../module/rules/radio-control.mjs";

beforeEach(()=>{
  resetGameplay();canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});

test("each complete twenty inches increases the target number by one",()=>{
  assert.deepEqual([0,19.999,20,40,75,180].map(d=>radioRoll(d,4).needed),[4,4,5,6,7,13]);
  assert.equal(radioRoll(20,5).hit,true);
  assert.equal(radioRoll(20,4).hit,false);
  assert.throws(()=>radioRoll(-1,4));
});

async function operator(){
  const person=driver("Operator");
  game.actors.push(person);
  const counter=token(person,200,200,0);
  await command("setupPersonal",person,{preset:"radioSender"});
  return {person,counter,send:payload=>command("radioSignal",person,payload)};
}
async function nextTurn(person) {
  saved.turn++;
  saved.phase=1;
  await command("finishPedestrianMove",person);
}

test("radio emplacement consumes the upgraded detonator, misses at distance and enforces the retry turn",async()=>{
  const {person,counter,send}=await operator();
  for(const preset of ["plastique","detonator","radioDetonator"])await command("setupPersonal",person,{preset});
  const [brick,plain,receiver]=person.items.slice(-3);
  await command("start");
  await command("finishPedestrianMove",person);
  await command("emplaceExplosive",person,{itemId:brick.id,trigger:"radio"});
  assert.equal(receiver.system.charges.value,0);
  assert.equal(plain.system.charges.value,1);
  const chargeId=saved.explosives[0].id;
  await nextTurn(person);
  counter.x=7700;
  await assert.rejects(execute({actorUuid:person.uuid,action:"radioSignal",payload:{chargeId,phase:phaseKey(saved)}},observer),/own/i);
  assert.match(await send({chargeId}),/Miss/);
  assert.equal(saved.explosives.length,1);
  await nextTurn(person);
  counter.x=500;
  await assert.rejects(send({chargeId}),/full turn/);
  await nextTurn(person);
  assert.match(await send({chargeId}),/radio roll/);
  assert.equal(saved.explosives.length,0);
  assert.equal(saved.explosiveHistory.at(-1).trigger,"radio");
});

test("the handheld sender triggers an owned radio bomb but cannot fire a standard charge",async()=>{
  const {person,send}=await operator(),p=driver("Pilot"),car=vehicle("Rammer",p);
  game.actors.push(p,car);
  token(car,500,500,0);
  for(const preset of ["rammingBomb","radioBomb"])await command("preset",car,{preset});
  const [ordinary,radio]=car.items.slice(-2);
  await command("build",car);await command("start");await command("finishPedestrianMove",person);
  const vehicleId=car.id;
  await assert.rejects(send({vehicleId,itemId:ordinary.id}),/radio-equipped/);
  assert.match(await send({vehicleId,itemId:radio.id}),/1 BP/);
  assert.ok(radio.system.bombSpent);
  assert.ok(!ordinary.system.bombSpent);
  assert.ok(!p.system.lastFired);
  assert.equal(person.system.lastFired,saved.id+":"+saved.turn);
});

test("a radio mine field needs no added detonator and spends the sender's action",async()=>{
  const {person,send}=await operator(),p=driver("Pilot"),car=vehicle("Layer",p);
  game.actors.push(p,car);const t=token(car,0,400,0);
  await command("build",car);await command("preset",car,{preset:"remoteMine"});
  const layer=car.items.find(i=>i.system.mineTrigger==="remote");
  await command("start");await command("finishPedestrianMove",person);
  await command("attack",car,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const fieldId=scene.drawings[0].id;
  assert.match(await send({fieldId,vehicleId:car.id}),/radio roll/);
  assert.equal(saved.detonatedMines.length,1);
  assert.equal(person.system.lastFired,saved.id+":"+saved.turn);
});

async function pair(weapon="gun",reserve=false) {
  const person=driver("Controller"),other=driver("Pilot"),sender=vehicle("Console",person),car=vehicle("Drone",other),target=vehicle("Target",other);
  car.system.crew=[];
  game.actors.push(person,other,sender,car,target);
  const consoleToken=token(sender,800,500,0),source=token(car,300,500,0),mark=token(target,300,200,0);
  await command("preset",sender,{preset:"guidanceSender"});
  await command("preset",car,{preset:"guidanceReceiver"});
  await command("preset",car,{preset:weapon});
  const gun=car.items.at(-1);
  if(weapon==="grenadeLauncher")await command("loadGrenadeLauncher",car,{itemId:gun.id,rounds:["fragmentation"]});
  if(reserve)for(const actor of [sender,car])await command("preset",actor,{preset:"electricLaserBattery"});
  for(const actor of [car,sender,target])await command("build",actor);
  person.system.seatedVehicle=sender.uuid;
  const base=car.system.handlingClass;
  const payload={senderId:sender.id,operatorId:person.id};
  const connect=()=>command("pairGuidance",car,payload);
  return {car,sender,person,base,source,mark,gun,consoleToken,payload,connect};
}
test("a console controls speed and steering with the remote HC penalty, until the sender breaks",async()=>{
  const {car,sender,person,base,connect}=await pair();
  await connect();
  assert.equal(car.system.handlingClass,base-3);
  car.system.speed=45;
  await command("start");
  assert.equal(car.system.handlingClass,base-3);
  assert.equal(car.system.turnState.reflexCheck.driverUuid,person.uuid);
  assert.deepEqual(car.system.crew,[]);
  await assert.rejects(connect(),/between encounters/);
  await command("speed",car,{speed:50});
  await command("move",car,{kind:"bend",angle:15,distance:1});
  await command("next");
  sender.items.find(item=>item.system.kind==="guidanceSender").system.durability.value=0;
  await assert.rejects(command("move",car,{kind:"bend",angle:15,distance:1}),/driverless/);
});
test("a shot from an empty controlled vehicle uses the remote operator's firing action",async()=>{
  const {car,person,source,mark,gun,connect}=await pair();
  await connect();
  await command("start");
  const payload={person:person.id,tokenUuid:source.uuid,targetUuid:mark.uuid,itemId:gun.id};
  const report=await command("attack",car,payload);
  assert.match(report,/-3/);
  assert.equal(person.system.lastFired,saved.id+":"+saved.turn);
  await assert.rejects(command("attack",car,payload),/already|fired|action/);
});
test("each remote endpoint can meter its own battery with no plant charge",async()=>{
  const {car,sender,connect}=await pair("gun",true);
  for(const actor of [sender,car]){
    actor.system.power.value=0;
    actor.system.guidanceMeter={remainder:17996};
  }
  await connect();await command("start");
  const charge=()=>[sender,car].map(actor=>actor.items.find(item=>item.system.kind==="electricLaserBattery").system.power.value);
  await command("next");
  assert.deepEqual(charge(),[99,100]);
  await command("next");
  assert.deepEqual(charge(),[99,99]);
});

test("the two meters retain separate usage and each charges only its own vehicle",async()=>{
  const {car,sender,connect}=await pair();
  await connect();await command("start");
  const power=[sender.system.power.value,car.system.power.value];
  sender.system.guidanceMeter={remainder:17996};
  car.system.guidanceMeter={remainder:17996};
  await command("next");
  assert.deepEqual([sender.system.power.value,car.system.power.value],[power[0]-1,power[1]]);
  assert.deepEqual([sender.system.guidanceMeter.remainder,car.system.guidanceMeter.remainder],[1,17998]);
  await command("next");
  assert.equal(car.system.power.value,power[1]-1);
});

test("linking and operating require both vehicles, a real console seat and intact plant-dependent equipment",async()=>{
  const {car,sender,base,payload,person,connect}=await pair();
  sender.testUserPermission=user=>user.isGM;
  await assert.rejects(execute({actorUuid:car.uuid,action:"pairGuidance",payload},owner),/own/);
  await assert.rejects(command("pairGuidance",car,{...payload,operatorId:"unknown"}),/driver or a gunner/);
  car.system.crew=[{actorId:person.id,role:"driver"}];
  await assert.rejects(connect(),/Remove/);
  car.system.crew=[];
  await connect();
  await command("pairGuidance",car,{senderId:""});
  assert.equal(car.system.handlingClass,base);
  await connect();await command("start");
  await assert.rejects(execute({actorUuid:car.uuid,action:"speed",payload:{phase:phaseKey(saved),speed:5}},owner),/own/);
  const plant=car.items.find(i=>i.system.kind==="plant");
  plant.system.durability.value=0;
  await assert.rejects(command("speed",car,{speed:5}),/guidance link/);
  const {settleDependents}=await import("../module/services/equipment.mjs");
  await settleDependents(car);
  assert.equal(car.items.find(i=>i.system.kind==="guidanceReceiver").system.durability.value,0);
});

test("a seated operator uses the sending car's counter and a stored transmitter cannot signal",async()=>{
  const {car,person,connect}=await pair();
  await command("setupPersonal",person,{preset:"radioSender"});
  const sender=person.items.at(-1);
  await command("preset",car,{preset:"radioBomb"});
  const bomb=car.items.at(-1);
  await connect();await command("start");
  const send=()=>command("radioSignal",person,{vehicleId:car.id,itemId:bomb.id});
  sender.system.storedIn="pack";
  await assert.rejects(send(),/transmitter/);
  sender.system.storedIn="";
  assert.match(await send(),/radio roll/);
  assert.ok(bomb.system.bombSpent);
});

test("remote equipment meters charge exactly the hourly rates",async()=>{
  const {guidanceTick}=await import("../module/rules/radio-control.mjs");
  for(const rate of [5,2]){
    let paid=0,remainder=0;
    for(let phase=0;phase<18000;phase++){
      const next=guidanceTick(remainder,rate);
      paid+=next.units;remainder=next.remainder;
    }
    assert.deepEqual([paid,remainder],[rate,0]);
  }
});

test("a remotely fired vehicle grenade launcher also takes the hit penalty",async()=>{
  const {car,person,connect,gun}=await pair("grenadeLauncher");
  const itemId=gun.id;
  await connect();await command("start");
  await command("fireGrenadeLauncher",car,{itemId,person:person.id,x:3.25,y:2});
  assert.equal(saved.grenades.at(-1).modifiers.other,-3);
});

test("the GM-controlled link and fractional power meters reject owner edits",async()=>{
  const {vehicleUpdateRefusal}=await import("../module/rules/record-locks.mjs");
  const {car,connect}=await pair();
  await connect();
  for(const path of ["guidance.senderId","guidance.operatorId","guidanceMeter.remainder"]) {
    assert.ok(vehicleUpdateRefusal(car,{["system."+path]:"forged"},owner));
  }
});

test("a mine miss and skipped turn leave the field live",async()=>{
  const {person,counter,send}=await operator(),p=driver("Pilot"),car=vehicle("Layer",p);
  game.actors.push(p,car);const t=token(car,0,400,0);
  await command("build",car);await command("preset",car,{preset:"remoteMine"});
  const layer=car.items.find(i=>i.system.mineTrigger==="remote");
  await command("start");await command("finishPedestrianMove",person);
  await command("attack",car,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const target={fieldId:scene.drawings[0].id,vehicleId:car.id};
  counter.x=7500;
  assert.match(await send(target),/Miss/);
  await nextTurn(person);counter.x=200;
  await assert.rejects(send(target),/full turn/);
  assert.ok(!saved.detonatedMines?.length);
  await nextTurn(person);
  assert.match(await send(target),/radio roll/);
  assert.equal(saved.detonatedMines.length,1);
});

test("an attached charge waits through phase ends and follows its vehicle for the signal",async()=>{
  const {person,counter,send}=await operator(),p=driver("Pilot"),car=vehicle("Target",p);
  game.actors.push(p,car);
  counter.x=240;counter.y=270;
  const target=token(car,240,200,0);
  await command("setupPersonal",person,{preset:"shapedPlastique"});
  const itemId=person.items.at(-1).id;
  await command("setupPersonal",person,{preset:"radioDetonator"});
  await command("start");await command("finishPedestrianMove",person);
  await command("emplaceExplosive",person,{itemId,targetVehicleUuid:car.uuid,side:"rear",trigger:"radio"});
  const chargeId=saved.explosives[0].id;
  await command("next");await command("next");
  assert.equal(saved.explosives[0].id,chargeId);
  await nextTurn(person);
  target.x+=7500;
  const write=game.settings.set;
  game.settings.set=async()=>undefined;
  const before=person.system.lastFired;
  try {await assert.rejects(send({chargeId}),/save/);}
  finally {game.settings.set=write;}
  assert.equal(person.system.lastFired,before);
  assert.match(await send({chargeId}),/Miss/);
  assert.equal(saved.explosives.length,1);
});

test("a passenger may use a handset but not the vehicle's mine controls",async()=>{
  const p=driver("Driver"),person=driver("Passenger"),car=vehicle("Layer",p);
  car.system.crew.push({actorId:person.id,role:"passenger"});
  game.actors.push(p,person,car);const t=token(car,0,400,0);
  await command("setupPersonal",person,{preset:"radioSender"});
  await command("build",car);await command("preset",car,{preset:"remoteMine"});
  const layer=car.items.find(i=>i.system.mineTrigger==="remote");
  await command("start");
  await command("attack",car,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const fieldId=scene.drawings[0].id;
  await assert.rejects(command("detonateMines",car,{fieldId,tokenUuid:t.uuid,person:person.id}),/Passenger/);
  assert.match(await command("radioSignal",person,{vehicleId:car.id,vehicleToken:t.uuid,fieldId}),/radio roll/);
  assert.equal(saved.detonatedMines.length,1);
});

test("a ground receiver retains its placement elevation when the operator descends",async()=>{
  const {person,counter,send}=await operator();
  counter.elevation=1350;
  await command("setupPersonal",person,{preset:"plastique"});
  const itemId=person.items.at(-1).id;
  await command("setupPersonal",person,{preset:"radioDetonator"});
  await command("start");await command("finishPedestrianMove",person);
  await command("emplaceExplosive",person,{itemId,trigger:"radio"});
  const charge=saved.explosives[0];
  assert.equal(charge.elevation,1350);
  await nextTurn(person);counter.elevation=150;
  assert.match(await send({chargeId:charge.id}),/against 8 at 80.*Miss/);
});

test("remote drivers earn shooting credit without boarding the receiver",async()=>{
  const {car,sender,person,source,mark,gun,connect}=await pair();
  await connect();await command("start");
  const record=()=>saved.fight.now.vehicles.find(entry=>entry.key===car.uuid);
  assert.equal(record().out,null);
  assert.equal(record().driver.person,person.uuid);
  assert.deepEqual(record().aboard,[]);
  assert.deepEqual(record().crew,[]);
  assert.equal(saved.fight.now.people.find(entry=>entry.key===person.uuid).ride,sender.uuid);
  await command("attack",car,{person:person.id,tokenUuid:source.uuid,targetUuid:mark.uuid,itemId:gun.id});
  assert.deepEqual(record().gunners,[person.uuid]);
  sender.items.find(i=>i.system.kind==="guidanceSender").system.durability.value=0;
  await command("next");
  assert.equal(record().out.reason,"helpless");
});

async function unlinkedReceiver(preset){
  const operatorSetup=await operator(),p=driver("Pilot"),base=vehicle("Base",p),car=vehicle("Copy",p);
  game.actors.push(p,base);
  const t=token(car,240,200,0);t.actorLink=false;
  car.id=base.id;
  await command("build",car);await command("preset",car,{preset});
  const item=car.items.at(-1);
  await command("start");await command("finishPedestrianMove",operatorSetup.person);
  assert.ok(saved.participants.includes(car.uuid)&&!saved.participants.includes(base.uuid));
  return {...operatorSetup,car,t,p,item,payload:{vehicleId:car.id,vehicleToken:t.uuid,itemId:item.id}};
}

test("an elevated unlinked bomb uses its own actor, authority and absolute height",async()=>{
  const {send,car,t,counter,payload,item}=await unlinkedReceiver("radioBomb");
  t.elevation=750;counter.elevation=150;
  await assert.rejects(send({...payload,vehicleToken:"missing"}),/receiver counter/);
  const owns=car.testUserPermission;
  car.testUserPermission=()=>false;
  await assert.rejects(send(payload),/owned/);
  car.testUserPermission=owns;
  assert.match(await send(payload),/against 6 at 40.*1 BP/);
  assert.ok(item.system.bombSpent);
});

test("an unlinked mine layer is matched by the selected counter, not the base actor",async()=>{
  const {send,car,t,p,payload,item}=await unlinkedReceiver("remoteMine");
  await command("attack",car,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const fieldId=scene.drawings[0].id;
  assert.match(await send({...payload,fieldId}),/radio roll/);
  assert.equal(saved.detonatedMines.length,1);
});
