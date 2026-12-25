// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: taking over a moving vehicle whose driver is out.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {takeControlView} from "../module/rules/substitute-driver.mjs";
import {vehicleSpeedBlocker,vehicleManeuverBlocker} from "../module/rules/movement-readiness.mjs";

beforeEach(resetGameplay);

// A vehicle at 10 mph (it moves in phase 1 only) whose driver is out from phase 2, with one other person aboard.
async function ride({role="passenger",cycle=false,speed=10,skill=0}={}) {
  const p=driver("Driver"),q=driver("Mate"),a=vehicle("Car",p),target=vehicle("Target",driver("Other"));game.actors.push(p,q,a,target);
  q.system.driving=skill;const cyclist=level=>({skills:level<0?[]:[{key:"cyclist",level}]});p.system.campaign=cyclist(0);q.system.campaign=cyclist(skill);
  if(cycle){Object.assign(a.system.design,{body:"cycleHeavy",wheels:2,sidecar:"light"});a.system.sidecar={attached:true,passengerId:q.id};a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));}
  else a.system.crew.push({actorId:q.id,role});
  const weapon=await gun(a);
  // A working power plant: without one the vehicle would slow in any case.
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);a.system.power={value:100,max:100};
  const counter=token(a,400,1200,0),aim=token(target,400,800,180);canvas.scene=scene;await command("start");await phases(1);
  a.system.speed=speed;p.system.health.value=1;
  return {p,q,a,weapon,counter,aim,
    take:(person=q)=>command("takeControl",a,{person:person.id}),
    move:(kind="straight",extra={})=>command("move",a,{tokenUuid:counter.uuid,kind,distance:1,...extra}),
    fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:counter.uuid,targetUuid:aim.uuid,person:q.id,side:"front",modifier:5}),
    view:(options={})=>takeControlView(a.system,id=>game.actors.get(id),{uuid:a.uuid,...options}),
    readiness:()=>({vehicle:a.system,items:a.items.contents,driver:q,vehicleUuid:a.uuid,state:saved})};
}
const steered=a=>a.system.turnState.controlsUsed?.turn;

test("a front-seat passenger steers at +D2, and only once they have control",async()=>{
  const f=await ride();await phases(4);f.a.system.speed=10;
  assert.deepEqual(f.view().people.map(person=>person.name),["Mate"]);
  await assert.rejects(f.move("bend",{angle:15}),/driverless vehicle continues straight/);
  assert.match(await f.take(),/Mate takes control of Car: every maneuver at \+D2/);
  assert.equal(f.view().holder,"Mate");
  await f.move("bend",{angle:15});
  // A 15-degree bend is D1.
  assert.equal(f.a.system.turnState.maneuver,3);assert.equal(steered(f.a),`${saved.id}:2`);
});

test("steering stops all weapon fire that turn, and firing stops steering",async()=>{
  const f=await ride();await phases(4);f.a.system.speed=10;await f.take();
  await f.move("bend",{angle:15});
  await assert.rejects(f.fire(),/used the vehicle's controls this turn/);
  await assert.rejects(command("personalAttack",f.q,{}),/used the vehicle's controls this turn/);
  await phases(5);f.a.system.speed=10;f.counter.rotation=0;f.a.system.turnState.crash=null;
  await f.move();await f.fire();
  await phases(1);assert.match(vehicleSpeedBlocker(f.readiness()).reason,/used weapons this turn/);
  await assert.rejects(command("speed",f.a,{speed:5}),/used weapons this turn/);
});

test("a turn of firing lets the vehicle slow; a turn without it holds the speed",async()=>{
  const f=await ride();await f.take();await phases(4);assert.equal(f.a.system.speed,10);
  await f.move();await f.fire();
  assert.match(vehicleManeuverBlocker({...f.readiness(),vehicle:{...f.a.system,speed:20,turnState:{...f.a.system.turnState,phase:""}}}).reason,/used weapons this turn/);
  await phases(5);assert.equal(f.a.system.speed,5);
});

test("a passenger can fire vehicle weapons only as the substitute",async()=>{
  const f=await ride();await assert.rejects(f.fire(),/Passengers cannot fire vehicle weapons/);
  await f.take();await f.fire();assert.equal(f.q.system.lastFired,`${saved.id}:1`);
});

test("a front-seat substitute changes speed, braking at +D2, but can't start a stopped vehicle",async()=>{
  const f=await ride({speed:40});await f.take();
  f.a.system.turnState.spent=9;
  const report=await command("speed",f.a,{speed:20});
  assert.match(report,/speed 20 mph/);assert.match(report,/substitute driver, \+D2/);assert.equal(steered(f.a),`${saved.id}:1`);
  f.a.system.speed=0;delete f.a.system.turnState.speedChangedTurn;
  await assert.rejects(command("speed",f.a,{speed:5}),/a new driver must take the driver's seat/);
});

test("a sidecar passenger steers without +D2, brakes or accelerator, and the cycle slows",async()=>{
  const f=await ride({cycle:true});
  assert.match(await f.take(),/steering only/);assert.equal(f.a.system.turnState.substitute.seat,"sidecar");
  await assert.rejects(command("speed",f.a,{speed:5}),/can't reach the brakes/);
  await phases(4);assert.equal(f.a.system.speed,5);f.a.system.speed=10;
  await f.move("bend",{angle:15});assert.equal(f.a.system.turnState.maneuver,1);
  await assert.rejects(f.fire(),/used the vehicle's controls this turn/);
});

test("a sidecar passenger who took over can fire the cycle's own weapon",async()=>{
  const f=await ride({cycle:true});await assert.rejects(f.fire(),/only fire sidecar-mounted weapons/);
  await f.take();await f.fire();assert.equal(f.q.system.lastFired,`${saved.id}:1`);
});

for(const [name,change,reason] of [
  ["an able driver",f=>{f.p.system.health.value=3;},/driver can still drive/],
  ["a stopped vehicle",f=>{f.a.system.speed=0;},/new driver must take the driver's seat/],
  ["a destroyed vehicle still moving",f=>{f.a.system.destroyed=true;},/destroyed/],
  ["someone unconscious",f=>{f.q.system.health.value=1;},/cannot act/],
  ["a tripod gunner",f=>{f.a.system.crew[1].role="tripodGunner";},/Only a gunner or passenger/],
  ["a cycle's second rider",f=>{Object.assign(f.a.system.design,{body:"cycleHeavy"});},/Only a sidecar passenger/],
  ["a second front-seat claim",async f=>{await f.take();const r=driver("Third");game.actors.push(r);f.a.system.crew.push({actorId:r.id,role:"gunner"});f.who=r;},/only two seats in front/]
])test(`taking control is refused: ${name}`,async()=>{
  const f=await ride();await change(f);const {execute,encounter,phaseKey}=await import("../module/services/gameplay.mjs"),{owner}=await import("./support/gameplay-fixture.mjs");
  const before=structuredClone(f.a.system.turnState.substitute??null);
  await assert.rejects(execute({action:"takeControl",actorUuid:f.a.uuid,payload:{phase:phaseKey(encounter()),person:(f.who??f.q).id}},owner),reason);
  assert.deepEqual(f.a.system.turnState.substitute??null,before);
});

test("the driver takes the controls back when able again, with the unskilled penalty restored",async()=>{
  const f=await ride({skill:-1});const handling=f.a.system.handlingClass;
  await f.take();assert.equal(f.a.system.handlingClass,handling-2);
  await phases(1);assert.equal(f.a.system.turnState.substitute.person,f.q.id);
  f.p.system.health.value=3;assert.match(await phases(1),/Driver has the controls of Car again/);
  assert.equal(f.a.system.handlingClass,handling);assert.equal(f.a.system.turnState.substitute,null);assert.equal(f.view(),null);
});

test("the driver's reflex bonus is lost while a substitute drives",async()=>{
  const recovered=async(reflex,out)=>{
    resetGameplay();const f=await ride();f.a.system.reflex=reflex;if(out)await f.take();else f.p.system.health.value=3;
    f.a.system.handling=f.a.system.handlingClass;await phases(4);return f.a.system.handling;
  };
  assert.equal(await recovered(3,true),await recovered(0,true));
  assert.ok(await recovered(3,false)>await recovered(0,false),"the bonus counts for the driver");
});

test("a substitute who steered still can't fire that turn after the driver recovers",async()=>{
  const f=await ride({role:"gunner"});await phases(4);f.a.system.speed=10;await f.take();await f.move("bend",{angle:15});
  f.p.system.health.value=3;await phases(1);assert.equal(f.a.system.turnState.substitute,null);
  await assert.rejects(f.fire(),/used the vehicle's controls this turn/);await assert.rejects(command("personalAttack",f.q,{}),/used the vehicle's controls this turn/);
  await phases(4);f.a.system.speed=0;f.counter.rotation=0;f.a.system.turnState.crash=null;f.a.system.turnState.firePenalty=0;await f.fire();assert.equal(f.q.system.lastFired,`${saved.id}:3`);
});

test("the GM can correct who took over from the front seat, a player can't",async()=>{
  const f=await ride(),r=driver("Third");game.actors.push(r);f.a.system.crew.push({actorId:r.id,role:"gunner"});await f.take();
  assert.deepEqual(f.view().people,[]);assert.deepEqual(f.view({gm:true}).people.map(person=>person.name),["Third"]);
  await f.take(r);assert.equal(f.a.system.turnState.substitute.person,r.id);assert.equal(f.view().holder,"Third");
});

test("a sidecar that comes off leaves nobody at the controls, on the sheet and in play",async()=>{
  const f=await ride({cycle:true});await f.take();assert.equal(f.view().holder,"Mate");
  f.a.system.sidecar.attached=false;
  assert.deepEqual(f.view(),{holder:"",sidecar:false,people:[]});
  const readiness={...f.readiness(),driver:f.p,vehicle:{...f.a.system,speed:20,turnState:{...f.a.system.turnState}}};
  assert.match(vehicleManeuverBlocker({...readiness,state:{...saved,phase:1}}).reason,/driverless vehicle continues straight/);
  await phases(4);await assert.rejects(f.move("bend",{angle:15}),/Resolve the pending crash|driverless vehicle continues straight/);
});

test("an unskilled substitute's penalty goes with their sidecar, though the driver stays out",async()=>{
  const f=await ride({cycle:true,skill:-1});const handling=f.a.system.handlingClass;
  await f.take();assert.equal(f.a.system.handlingClass,handling-3);assert.equal(f.a.system.turnState.driverPenalty,3);
  f.a.system.sidecar.attached=false;await phases(1);
  assert.equal(f.a.system.turnState.substitute,null);assert.equal(f.a.system.turnState.driverPenalty,0);
});

test("nobody unable to act is offered the controls",async()=>{
  const f=await ride();assert.equal(f.view().people.length,1);
  f.q.system.health.value=1;assert.deepEqual(f.view().people,[]);
  f.q.system.health.value=3;f.q.system.seatedVehicle="Actor.other";assert.deepEqual(f.view().people,[]);
});
