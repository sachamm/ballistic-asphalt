// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: five turns to push the driver out of a stopped vehicle and put someone else in the seat.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

async function stopped({cycle=false,role="gunner"}={}) {
  const p=driver("Driver"),q=driver("Mate"),a=vehicle("Car",p),b=vehicle("Target",driver("Other"));game.actors.push(p,q,a,b);
  if(cycle){Object.assign(a.system.design,{body:"cycleHeavy",wheels:2,sidecar:"light"});a.system.sidecar={attached:true,passengerId:q.id};a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));}
  else a.system.crew.push({actorId:q.id,role});
  const weapon=await gun(a);await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);a.system.power={value:100,max:100};
  const car=token(a,400,1200,0),aim=token(b,400,800,180);canvas.scene=scene;await command("start");
  p.system.health.value=1;a.system.reflex=2;
  return {p,q,a,car,aim,weapon,change:(person=q)=>command("changeDriver",person,{targetUuid:car.uuid,side:"left"})};
}
const roles=a=>Object.fromEntries(a.system.crew.map(member=>[member.actorId,member.role]));

test("the change takes five turns, puts the driver out and swaps the seats",async()=>{
  const f=await stopped();assert.match(await f.change(),/taking the driver's seat; 25 phases/);
  await phases(24);assert.equal(roles(f.a)[f.p.id],"driver");
  await assert.rejects(command("speed",f.a,{speed:5}),/cannot act/);
  assert.match(await phases(1),/Mate: now drives Car; Driver: outside/);
  assert.equal(saved.turn,6);assert.equal(saved.phase,1);
  assert.deepEqual(roles(f.a),{[f.p.id]:"gunner",[f.q.id]:"driver"});
  assert.equal(f.p.system.onFoot,true);assert.equal(f.p.system.seatedVehicle,"");assert.ok(scene.tokens.contents.some(counter=>counter.actor===f.p||counter.actorId===f.p.id));
  assert.equal(f.a.system.reflex,0);assert.deepEqual(f.q.system.boarding,{});
  assert.match(await command("speed",f.a,{speed:5}),/speed 5 mph/);
  await command("move",f.a,{tokenUuid:f.car.uuid,kind:"straight",distance:0.5});
  await command("attack",f.a,{itemId:f.weapon.id,tokenUuid:f.car.uuid,targetUuid:f.aim.uuid,person:f.q.id,side:"front",modifier:5});
  assert.equal(f.q.system.lastFired,`${saved.id}:6`);
});

test("a sidecar passenger becomes the cycle's driver",async()=>{
  const f=await stopped({cycle:true});await f.change();await phases(25);
  assert.deepEqual(roles(f.a),{[f.q.id]:"driver"});assert.equal(f.a.system.sidecar.passengerId,f.p.id);assert.equal(f.p.system.onFoot,true);
});

test("a driver who already left needs no putting out",async()=>{
  const f=await stopped();f.p.system.seatedVehicle="Actor.elsewhere";const before=scene.tokens.contents.length;
  await f.change();await phases(25);assert.equal(roles(f.a)[f.q.id],"driver");assert.equal(scene.tokens.contents.length,before);assert.equal(f.p.system.seatedVehicle,"Actor.elsewhere");
});

for(const [name,change,reason] of [
  ["the driver recovers",f=>{f.p.system.health.value=3;},/the driver can drive again/],
  ["the vehicle moves",f=>{f.a.system.speed=10;f.a.system.turnState.spent=9;},/cancelled/],
  ["the new driver is knocked out",f=>{f.q.system.health.value=1;},/cancelled/]
])test(`the change is cancelled when ${name}`,async()=>{
  const f=await stopped();await f.change();await phases(24);await change(f);
  const text=await phases(1);assert.match(text,reason);
  assert.equal(roles(f.a)[f.p.id],"driver");assert.notEqual(f.p.system.onFoot,true);assert.deepEqual(f.q.system.boarding,{});
});

test("a driver who recovers early ends the change at once, even if lost again later",async()=>{
  const f=await stopped();await f.change();await phases(3);f.p.system.health.value=3;
  assert.match(await phases(1),/the driver can drive again/);assert.deepEqual(f.q.system.boarding,{});
  f.p.system.health.value=1;await phases(22);assert.equal(roles(f.a)[f.p.id],"driver");assert.notEqual(f.p.system.onFoot,true);
});

test("a driver's seat that someone else fills ends the change at once",async()=>{
  const f=await stopped();await f.change();f.a.system.crew.find(member=>member.role==="driver").actorId="someone";
  assert.match(await phases(1),/the driver's seat changed/);assert.deepEqual(f.q.system.boarding,{});
});

test("a substitute who takes the seat loses the +D2 and keeps no substitute record",async()=>{
  const f=await stopped();f.a.system.speed=10;f.a.system.turnState.spent=1;await command("takeControl",f.a,{person:f.q.id});assert.equal(f.a.system.turnState.substitute.person,f.q.id);
  f.a.system.speed=0;await f.change();await phases(25);
  assert.equal(f.a.system.turnState.substitute,null);assert.equal(roles(f.a)[f.q.id],"driver");
});

test("a failed seat save keeps the driver outside, and the change can start again",async()=>{
  const f=await stopped();await f.change();await phases(24);
  const update=f.a.update.bind(f.a);f.a.update=async changes=>{if("system.crew" in changes)throw new Error("refused");return update(changes);};
  assert.match(await phases(1),/cancelled \(The new driver could not be confirmed saved/);
  assert.equal(roles(f.a)[f.p.id],"driver");assert.equal(f.p.system.onFoot,true);
  delete f.a.update;await f.change();await phases(25);assert.equal(roles(f.a)[f.q.id],"driver");
});

for(const [name,change,reason] of [
  ["a moving vehicle",f=>{f.a.system.speed=10;},/stationary vehicle/],
  ["an able driver",f=>{f.p.system.health.value=3;},/driver can still drive/],
  ["someone who fired this turn",f=>{f.q.system.lastFired=`${saved.id}:1`;},/already used this turn's firing action/],
  ["someone with no place aboard",f=>{f.a.system.crew=f.a.system.crew.filter(member=>member.actorId!==f.q.id);},/Reserve this person's crew/]
])test(`taking the seat is refused: ${name}`,async()=>{
  const f=await stopped();change(f);await assert.rejects(f.change(),reason);assert.equal(f.q.system.boarding?.encounter,undefined);
});

test("a driver trapped by rubble cannot be put out by starting or finishing a seat change",async()=>{
  const f=await stopped();
  saved.collapseTraps={[f.a.uuid]:30};
  await assert.rejects(f.change(),/Rubble still traps the driver/);
  delete saved.collapseTraps;
  await f.change();
  saved.collapseTraps={[f.a.uuid]:30};
  assert.match(await phases(1),/rubble traps the driver/);
  assert.equal(roles(f.a)[f.p.id],"driver");
  assert.equal(f.p.system.onFoot,false);
});
