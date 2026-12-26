// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,saved,resetGameplay,owner,observer} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {settleDependents} from "../module/services/equipment.mjs";
import {finishIgnition} from "../module/services/boarding.mjs";
import {ignitionRows} from "../module/sheets/remote-ignition.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {remoteRange} from "../module/rules/remote-ignition.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});

async function setup({start=true,seated=false}={}) {
  const pilot=driver("Pilot"),person=seated?pilot:driver("Walker"),car=vehicle("Roadster",pilot);
  game.actors.push(pilot,car);
  if(!seated){game.actors.push(person);person.system.pedestrian={pace:"stationary"};}
  const target=token(car,1600,400,0),source=seated?target:token(person,100,400,0);
  canvas.scene=scene;
  await command("setupPersonal",person,{preset:"ignitionTransmitter"});
  const transmitter=person.items.at(-1);
  await command("preset",car,{preset:"ignitionReceiver"});
  const receiver=car.items.at(-1);
  await command("build",car);
  const plant=car.items.find(item=>item.system.kind==="plant");
  const pair=receiverUuid=>command("pairIgnition",person,{itemId:transmitter.id,receiverUuid});
  const send=(signal,extra={})=>command("sendIgnition",person,{itemId:transmitter.id,targetUuid:target.uuid,command:signal,...extra});
  if(start) {
    await pair(receiver.uuid);
    await command("start");
  }
  return {person,pilot,transmitter,receiver,plant,car,target,source,pair,send};
}

test("a half-GE transmitter pairs with one installed receiver and can be disconnected",async()=>{
  const {person,transmitter,receiver,pair}=await setup({start:false});
  assert.equal(transmitter.system.cost+receiver.system.cost,500);
  assert.equal(receiver.system.cost,100);
  assert.equal(personalLoad(person.items.contents),0.5);
  assert.deepEqual(equipmentGateFor("ignitionReceiver").readyActions,["remoteIgnition"]);
  assert.deepEqual(ignitionRows(person,game.actors,observer),[]);
  await pair(receiver.uuid);
  const [row]=ignitionRows(person,game.actors,owner);
  assert.equal(row.ready,true);
  assert.equal(row.choices[0].selected,true);
  assert.match(row.target,/Roadster/);
  await pair("");
  assert.equal(transmitter.system.ignitionReceiver,"");
  await assert.rejects(pair(transmitter.uuid),/receiver/);
  transmitter.update=async()=>undefined;
  await assert.rejects(pair(receiver.uuid),/confirmed/);
});

test("a damaged or unavailable receiver stays selected until explicitly disconnected",async()=>{
  const {person,receiver,transmitter}=await setup({start:false});
  transmitter.system.ignitionReceiver=receiver.uuid;
  const row=()=>ignitionRows(person,game.actors,owner)[0];
  transmitter.system.dropped=true;
  assert.equal(row().ready,false);
  transmitter.system.dropped=false;
  receiver.system.durability.value=0;
  assert.equal(row().ready,false);
  assert.match(row().target,/damaged/);
  assert.equal(row().choices.find(entry=>entry.selected).uuid,receiver.uuid);
  receiver.system.location="cargo";
  assert.equal(row().choices.find(entry=>entry.selected).uuid,receiver.uuid);
});

test("the sheet offers an unlinked vehicle's own receiver separately",async()=>{
  const {car,target,person,receiver}=await setup({start:false});
  car.isToken=true;car.token=target;target.actorLink=false;target.name="Spare";
  const [row]=ignitionRows(person,[],owner,[target]);
  assert.equal(row.choices[0].uuid,receiver.uuid);
  assert.match(row.choices[0].label,/Spare/);
});

test("the signal limit includes exactly 15 inches, using elevation in feet",()=>{
  assert.equal(remoteRange({x:0,y:0},{x:9,y:12}),15);
  assert.equal(remoteRange({x:0,y:0},{x:9,y:0,feet:180}),15);
  assert.throws(()=>remoteRange({x:0,y:0},{x:15.001,y:0}),/15 inches/);
});

test("a walker in range stops and restarts the motor with the normal delay",async()=>{
  const {person,car,send}=await setup();
  await send("stop");
  assert.equal(car.system.ignition.running,false);
  assert.equal(person.system.lastFired,saved.id+":1");
  await assert.rejects(send("start"),/already used/);
  saved.turn=2;
  await send("start");
  assert.deepEqual(car.system.ignition.operation,{encounter:saved.id,at:20});
  assert.equal(await finishIgnition(car,{...saved,turn:4,phase:5}),"");
  assert.equal(car.system.ignition.running,false);
  await finishIgnition(car,{...saved,turn:5});
  assert.equal(car.system.ignition.running,true);
});

test("a seated sender uses the occupied vehicle's counter and cannot substitute the target",async()=>{
  const {person,receiver,pair,send,target}=await setup({start:false});
  const carrier=vehicle("Carrier",person);
  game.actors.push(carrier);
  const source=token(carrier,0,400,0);
  person.system.onFoot=false;
  person.system.seatedVehicle=carrier.uuid;
  await command("build",carrier);
  await pair(receiver.uuid);
  await command("start");
  await assert.rejects(send("horn",{carrierTokenUuid:target.uuid}),/counter carrying/);
  await assert.rejects(send("horn",{carrierTokenUuid:source.uuid}),/15 inches/);
  source.x=400;
  assert.match(await send("horn",{carrierTokenUuid:source.uuid}),/horn sounds/);
});

test("a seated operator can open the side doors without discarding other door state",async()=>{
  const {person,car,send}=await setup({seated:true});
  car.system.doors={left:false,right:false,shell:"closed"};
  await send("open");
  assert.deepEqual(car.system.doors,{left:true,right:true,shell:"closed"});
  assert.equal(person.system.lastFired,saved.id+":1");
});

test("horn and light signals each spend one turn's firing action",async()=>{
  const {send,person}=await setup();
  assert.match(await send("horn"),/horn sounds/);
  await assert.rejects(send("flash"),/already used/);
  saved.turn++;
  assert.match(await send("flash"),/lights flash/);
  assert.equal(person.system.lastFired,saved.id+":2");
});

test("a wrong vehicle cannot be operated by substituting a receiver or a claimed range",async()=>{
  const {person,transmitter,pair,send}=await setup({start:false});
  const pilot=driver("Other"),other=vehicle("Other car",pilot);
  game.actors.push(pilot,other);
  const target=token(other,600,400,0);
  await command("preset",other,{preset:"ignitionReceiver"});
  const second=other.items.at(-1);
  await command("build",other);
  const first=ignitionRows(person,game.actors,owner)[0].choices[0];
  await pair(first.uuid);
  await command("start");
  await assert.rejects(pair(second.uuid),/between encounters/);
  await assert.rejects(send("stop",{targetUuid:target.uuid,receiverUuid:second.uuid,distance:0}),/matches/);
  assert.equal(transmitter.system.ignitionReceiver,first.uuid);
  assert.equal(person.system.lastFired,"");
});

test("a signal waits for phase movement and uses the target's final position",async()=>{
  const {person,car,target,send}=await setup();
  car.system.speed=50;
  await assert.rejects(send("stop"),/Roadster still has movement to resolve/);
  assert.equal(person.system.lastFired,"");
  assert.notEqual(car.system.ignition?.running,false);
  target.x+=100;
  await command("skipMovement",car);
  await assert.rejects(send("stop"),/15 inches/);
  assert.equal(person.system.lastFired,"");
  assert.notEqual(car.system.ignition?.running,false);
});

test("new movement during the action reservation refunds the sender",async()=>{
  const {person,car,send}=await setup();
  const update=person.update;
  person.update=async function(...args){car.system.speed=50;return update.apply(this,args);};
  await assert.rejects(send("stop"),/movement to resolve/);
  assert.equal(person.system.lastFired,"");
  assert.notEqual(car.system.ignition?.running,false);
});

test("remote stop cancels a pending start and leaves a moving vehicle to coast",async()=>{
  const {car,send}=await setup();
  car.system.ignition={running:false,operation:{encounter:saved.id,at:15}};
  await send("stop");
  assert.deepEqual(car.system.ignition,{running:false,operation:{}});
  saved.turn=2;
  car.system.ignition.running=true;car.system.speed=25;
  await command("skipMovement",car);
  await send("stop");
  assert.equal(car.system.speed,25);
  assert.equal(car.system.ignition.running,false);
});

test("a dead plant takes its fitted receiver with it",async()=>{
  const {plant,receiver,transmitter,car,send}=await setup();
  plant.system.durability.value=0;
  await settleDependents(car);
  assert.equal(receiver.system.durability.value,0);
  assert.equal(transmitter.system.durability.value,1);
  plant.system.durability.value=1;
  await assert.rejects(send("horn"),/receiver/);
});

for(const [reason,change,pattern,signal="horn"] of [
  ["outside 15 inches",f=>f.target.x+=25,/15 inches/],
  ["elevation beyond range",f=>f.target.elevation=45,/15 inches/],
  ["no pairing",f=>f.transmitter.system.ignitionReceiver="",/matches/],
  ["a stowed receiver",f=>f.receiver.system.location="cargo",/receiver/],
  ["a damaged transmitter",f=>f.transmitter.system.durability.value=0,/working remote/],
  ["a destroyed vehicle",f=>f.car.system.destroyed=true,/working power/],
  ["an unavailable operator",f=>f.person.system.personalEffects={stunned:1},/cannot operate/],
  ["a busy operator",f=>f.person.system.personalOperation={encounter:saved.id},/pending action/],
  ["a moving vehicle's doors",async f=>{f.car.system.speed=10;await command("skipMovement",f.car);},/Stop moving/,"open"],
  ["a cycle's doors",f=>f.car.system.design.body="cycleHeavy",/no ordinary/,"open"],
  ["no charge",f=>{f.car.system.ignition={running:false};f.car.system.power.value=0;},/fuel or charge/,"start"],
  ["a forged command",()=>{},/command/,"accelerate"]
])test("remote command refused without spending an action ("+reason+")",async()=>{
  const f=await setup();
  await change(f);
  await assert.rejects(f.send(signal,{distance:0}),pattern);
  assert.equal(f.person.system.lastFired,"");
});

test("the GM checks the requesting user's ownership of both records and the vehicle counter",async()=>{
  const {person,car,target,transmitter}=await setup();
  const signal=user=>execute({action:"sendIgnition",actorUuid:person.uuid,payload:{
    itemId:transmitter.id,command:"stop",targetUuid:target.uuid,phase:phaseKey(saved)}},user);
  await assert.rejects(signal(observer),/own/i);
  target.testUserPermission=()=>false;
  await assert.rejects(signal(owner),/owned/);
  target.testUserPermission=()=>true;
  car.testUserPermission=()=>false;
  await assert.rejects(signal(owner),/owned vehicle/);
  assert.equal(person.system.lastFired,"");
});

test("a stale phase or cancelled action save cannot change the vehicle",async()=>{
  const {person,car,send}=await setup();
  await assert.rejects(send("open",{phase:"old"}),/current encounter/);
  person.update=async()=>undefined;
  await assert.rejects(send("open"),/No signal/);
  assert.ok(!car.system.doors?.left);
});

test("movement while recording the action is checked again before switching the vehicle",async()=>{
  const {person,target,car,send}=await setup();
  const update=person.update;
  person.update=async function(...args){target.x+=100;return update.apply(this,args);};
  await assert.rejects(send("open"),/15 inches/);
  assert.equal(person.system.lastFired,"");
  assert.ok(!car.system.doors?.left);
});

test("a refused vehicle write refunds the operator and reports a failed refund separately",async()=>{
  const {person,car,send}=await setup();
  car.update=async()=>undefined;
  await assert.rejects(send("open"),/vehicle change could not be saved/);
  assert.equal(person.system.lastFired,"");
  const update=person.update;
  person.update=async function(patch){if(patch["system.lastFired"])return update.call(this,patch);};
  await assert.rejects(send("open"),error=>error.partial===true&&/GM/.test(error.message));
  assert.equal(person.system.lastFired,saved.id+":1");
});
