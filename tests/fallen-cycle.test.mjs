// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 45: a fallen cycle is picked up and restarted in about 30 seconds (Sacha's ruling, 2026-12-25).
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {cycleBalance,cycleDown,pickUpRefusal,markFallenRefusal,fallenRecord,PICK_UP_PHASES} from "../module/rules/fallen-cycle.mjs";
import {phaseKey,execute} from "../module/services/gameplay.mjs";
import {vehicleSpeedBlocker} from "../module/rules/movement-readiness.mjs";
import {edgeLandingSummary,cycleFallMarkOffered} from "../module/sheets/edge-status.mjs";

beforeEach(resetGameplay);

const balance=changes=>cycleBalance({family:"cycle",sidecar:false,destroyed:false,offGround:false,speed:0,turnState:{},riders:[],...changes});
test("a stopped cycle falls only when its last rider jumped or everyone on it is out",()=>{
  assert.equal(balance({}),null);// parked
  assert.equal(balance({riders:[true]}),null);
  assert.equal(balance({riders:[false,true]}),null);
  assert.equal(balance({riders:[false]}),"falls");
  assert.equal(balance({turnState:{riderJumped:true}}),"falls");
  assert.equal(balance({turnState:{riderJumped:true},riders:[true]}),"settled");
  assert.equal(balance({turnState:{riderJumped:true},speed:10}),null);
  for(const no of [{family:"car"},{family:"trike"},{sidecar:true},{destroyed:true},{offGround:true},{turnState:{rolledTo:{side:"roof",drivable:false}}},{turnState:{upsideDown:true}},{turnState:{fallenCycle:{id:"a",at:1}}},{turnState:{fallenCycle:{upright:true}}}])assert.equal(balance({riders:[false],...no}),null,JSON.stringify(no));
  assert.equal(balance({turnState:{fallenCycle:{upright:true}},speed:5}),"settled");
});

test("a cycle that rolled or can't be ridden is not picked up",()=>{
  const plant={type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:5,max:5}}},down={fallenCycle:{id:"a",at:1}};
  const refusal=(vehicle={},rest={})=>pickUpRefusal({family:"cycle",vehicle:{turnState:down,...vehicle},items:[plant],wheelsOut:false,...rest});
  assert.equal(refusal(),null);
  assert.match(refusal({},{family:"trike"}),/Only a cycle/);
  assert.match(refusal({destroyed:true}),/destroyed/);
  assert.match(refusal({turnState:{rolledTo:{side:"wheels",drivable:false}}}),/cycle never can/);
  assert.match(refusal({turnState:{...down,upsideDown:true}}),/upside down/);
  assert.match(refusal({turnState:{}}),/hasn't fallen/);
  assert.match(refusal({},{wheelsOut:true}),/lost a wheel/);
  assert.match(refusal({},{items:[]}),/power plant/);
});

// A cycle at 5 mph whose rider is about to be lost, and a passer-by who isn't in its crew.
async function ride({speed=5}={}) {
  const p=driver("Rider"),q=driver("Helper"),a=vehicle("Bike",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);
  Object.assign(a.system.design,{body:"cycleMedium",wheels:2});a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);a.system.power={value:100,max:100};
  const bike=token(a,400,400,0),foot=token(q,375,425,0);bike.width=bike.height=0.5;canvas.scene=scene;await command("start");
  foot.x=375;foot.y=400;a.system.speed=speed;
  const payload={targetUuid:bike.uuid,side:"left"};
  return {p,q,a,bike,foot,payload,lift:(person=q)=>command("pickUpCycle",person,payload)};
}
async function fallen() {
  const f=await ride({speed:0});f.p.system.health.value=1;assert.match(await phases(1),/falls over; it can be picked up/);return f;
}

test("a jumped rider's cycle falls once it stops, not before",async()=>{
  const f=await ride();f.a.system.speed=5;
  await command("jumpFromVehicle",f.p,{...f.payload,side:"right"});assert.equal(f.a.system.turnState.riderJumped,true);
  f.a.system.turnState.phase="";await command("skipMovement",f.a);assert.doesNotMatch(await phases(1),/falls over/);assert.equal(cycleDown(f.a.system.turnState),false);
  f.a.system.speed=0;assert.match(await phases(1),/falls over/);
  assert.equal(cycleDown(f.a.system.turnState),true);assert.equal(f.a.system.turnState.riderJumped,null);assert.equal(f.a.system.ignition.running,false);
  assert.doesNotMatch(await phases(1),/falls over/);
});

test("a rider who gets off a stopped cycle leaves it standing",async()=>{
  const f=await ride({speed:0});await command("disembark",f.p,{...f.payload,side:"right"});await phases(8);
  assert.equal(f.p.system.onFoot,true);assert.equal(cycleDown(f.a.system.turnState),false);
});

test("a fallen cycle can't be ridden, and its state is shown",async()=>{
  const f=await fallen();f.p.system.health.value=3;
  await assert.rejects(command("speed",f.a,{speed:5}),/has fallen over/);
  await assert.rejects(command("startVehicle",f.p,f.payload),/has fallen over/);
  f.a.system.crew.push({actorId:f.q.id,role:"passenger"});
  for(const action of ["board","changeDriver"])await assert.rejects(command(action,f.q,{...f.payload,harness:false}),/has fallen over/);
  assert.match(vehicleSpeedBlocker({vehicle:f.a.system,items:f.a.items.contents,driver:f.p,vehicleUuid:f.a.uuid,state:saved}).reason,/has fallen over/);
  assert.match(edgeLandingSummary(f.a.system.turnState),/has fallen over/);
});

test("anyone beside it picks it up and restarts it in 30 seconds; a helpless rider is moved off",async()=>{
  const f=await fallen();assert.match(await f.lift(),/picking up Bike; 150 phases/);assert.equal(PICK_UP_PHASES,150);
  await phases(149);assert.equal(cycleDown(f.a.system.turnState),true);assert.notEqual(f.p.system.onFoot,true);
  const report=await phases(1);assert.match(report,/Helper: has picked up Bike and restarted it/);assert.match(report,/Rider: outside/);
  assert.equal(cycleDown(f.a.system.turnState),false);assert.equal(f.a.system.ignition.running,true);assert.equal(f.p.system.onFoot,true);assert.deepEqual(f.q.system.boarding,{});
  assert.doesNotMatch(await phases(2),/falls over/);
});

test("the rider picks it up, gets on and rides away",async()=>{
  const f=await ride();await command("jumpFromVehicle",f.p,{...f.payload,side:"right"});f.a.system.speed=0;await phases(5);
  await command("pickUpCycle",f.p,{...f.payload,side:"right"});await phases(150);assert.equal(cycleDown(f.a.system.turnState),false);
  await command("board",f.p,{...f.payload,side:"right",harness:false});await phases(5);assert.equal(f.p.system.onFoot,false);
  while(saved.phase!==1)await phases(1);
  assert.match(await command("speed",f.a,{speed:5}),/speed 5 mph/);
});

test("without fuel it comes up but doesn't start",async()=>{
  const f=await fallen();await f.lift();f.a.system.power.value=0;
  assert.match(await phases(150),/no fuel to start/);assert.equal(cycleDown(f.a.system.turnState),false);assert.equal(f.a.system.ignition.running,false);
});

for(const [name,change,reason] of [
  ["the helper is knocked out",f=>{f.q.system.health.value=1;},/cancelled/],
  ["the helper is stunned",f=>{f.q.system.personalEffects={stunned:50};},/can't act/],
  ["the helper is knocked prone",f=>{f.q.system.pedestrian.prone=true;},/cancelled/],
  ["the helper is moved away",f=>{f.foot.x=100;},/cancelled/],
  ["a tire is shot out",f=>{f.a.system.tires[0].value=0;f.a.system.tires[0].wheelLost=true;},/lost a wheel/],
  ["the plant is destroyed",f=>{f.a.items.contents.find(item=>item.system.kind==="plant").system.durability.value=0;},/power plant/],
  ["the cycle is pushed along",f=>{f.a.system.speed=10;f.a.system.turnState.spent=9;},/cancelled/]
])test(`the pick-up ends when ${name}`,async()=>{
  const f=await fallen();await f.lift();await phases(10);change(f);
  assert.match(await phases(1),reason);assert.equal(cycleDown(f.a.system.turnState),true);assert.deepEqual(f.q.system.boarding,{});
});

for(const [name,change,reason] of [
  ["a cycle that stands",f=>{f.a.system.turnState.fallenCycle=null;},/hasn't fallen/],
  ["a cycle that rolled",f=>{f.a.system.turnState.rolledTo={side:"wheels",drivable:false};},/can't be driven after its roll/],
  ["an able rider still on it",f=>{f.p.system.health.value=3;},/Rider is still on the cycle/],
  ["a prone helper",f=>{f.q.system.pedestrian.prone=true;},/Stand up/],
  ["a helper too far away",f=>{f.foot.x=100;},/adjacent square/],
  ["a helper who fired this turn",f=>{f.q.system.lastFired=`${saved.id}:${saved.turn}`;},/firing action/]
])test(`picking up is refused: ${name}`,async()=>{
  const f=await fallen();change(f);await assert.rejects(f.lift(),reason);assert.equal(f.q.system.boarding?.encounter,undefined);
});

test("a helper can stop early; the cycle stays down and the time is lost",async()=>{
  const f=await fallen();await assert.rejects(command("stopPickUp",f.q),/isn't picking up/);
  await f.lift();await phases(50);assert.match(await command("stopPickUp",f.q),/stays down/);
  assert.deepEqual(f.q.system.boarding,{});assert.equal(cycleDown(f.a.system.turnState),true);
  assert.match(await f.lift(),/150 phases/);
});

test("a finished pick-up whose record wasn't cleared does nothing more",async()=>{
  const f=await fallen();await f.lift();const record=structuredClone(f.q.system.boarding);await phases(150);
  f.q.system.boarding=record;f.a.system.ignition.running=false;
  assert.match(await phases(1),/hasn't fallen over/);assert.deepEqual(f.q.system.boarding,{});assert.equal(f.a.system.ignition.running,false);
});

test("a cycle the GM stands up stays up with a helpless rider on it, until it is ridden again",async()=>{
  const f=await fallen();await command("edgeLandingClear",f.a);assert.equal(cycleDown(f.a.system.turnState),false);
  assert.doesNotMatch(await phases(3),/falls over/);
  f.p.system.health.value=3;await phases(1);assert.equal(f.a.system.turnState.fallenCycle,null);
  f.p.system.health.value=1;assert.match(await phases(1),/falls over/);
});

for(const [name,mark] of [["a roll",{rolledTo:{side:"left side",drivable:false}}],["an upside-down landing",{upsideDown:true}]])
  test(`a cycle the GM rights after ${name} stays up, its rider jumped or helpless`,async()=>{
    const f=await ride({speed:0});f.p.system.health.value=1;Object.assign(f.a.system.turnState,structuredClone(mark),{riderJumped:true});
    assert.doesNotMatch(await phases(1),/falls over/);await command("edgeLandingClear",f.a);
    assert.equal(f.a.system.turnState.riderJumped,null);assert.doesNotMatch(await phases(3),/falls over/);assert.equal(cycleDown(f.a.system.turnState),false);
  });

test("a rider who comes round during the work, and is getting off, ends up off it once",async()=>{
  const f=await fallen();await f.lift();await phases(147);f.p.system.health.value=3;
  await command("disembark",f.p,{...f.payload,side:"right"});
  assert.match(await phases(3),/has picked up Bike/);assert.equal(f.p.system.onFoot,true);
  await phases(5);assert.deepEqual(f.p.system.boarding,{});assert.equal(cycleDown(f.a.system.turnState),false);
});

test("a cycle still down starts the next encounter down",async()=>{
  const f=await fallen();await command("end");await command("start");assert.equal(cycleDown(f.a.system.turnState),true);
});

test("a fall that isn't saved is reported and tried again",async()=>{
  const f=await ride({speed:0});f.p.system.health.value=1;const update=f.a.update.bind(f.a);
  f.a.update=async changes=>{if("system.turnState.fallenCycle" in changes)return f.a;return update(changes);};
  assert.match(await phases(1),/fall was not saved/);delete f.a.update;
  assert.match(await phases(1),/falls over/);assert.equal(cycleDown(f.a.system.turnState),true);
});

// ---- The GM marks a cycle as fallen (Sacha's ruling, 2026-12-25). The refusals are the coordinator's readings. ----
test("the GM's mark is for a stopped cycle that isn't already down, rolled, upside down, destroyed or in the air",()=>{
  const refusal=(vehicle={},rest={})=>markFallenRefusal({family:"cycle",vehicle:{speed:0,turnState:{},...vehicle},...rest});
  assert.equal(refusal(),null);
  assert.equal(refusal({turnState:{fallenCycle:{upright:true}}}),null,"one the GM stood up can be put down again");
  assert.equal(refusal({turnState:{rolledTo:{side:"wheels",drivable:true}}}),null);
  assert.equal(refusal({},{family:"car"}),"Only a cycle can be marked as fallen.");
  assert.equal(refusal({},{family:"trike"}),"Only a cycle can be marked as fallen.");
  assert.equal(refusal({speed:5}),"Stop this cycle before marking it as fallen.");
  assert.equal(refusal({speed:-5}),"Stop this cycle before marking it as fallen.");
  assert.equal(refusal({turnState:{fallenCycle:{id:"a",at:1}}}),"This cycle is already marked as fallen.");
  assert.match(refusal({turnState:{rolledTo:{side:"left side",drivable:false}}}),/lies on its left side after a roll/);
  assert.match(refusal({turnState:{upsideDown:true}}),/landed upside down/);
  assert.equal(refusal({destroyed:true}),"This cycle is destroyed.");
  assert.match(refusal({},{offGround:true}),/off the ground/);
  assert.match(refusal({turnState:{crash:{kind:"roll",direction:1}}}),/crash is still being resolved/);
  // The sheet offers the control whenever only speed or flight is in the way.
  assert.equal(cycleFallMarkOffered("cycle",{speed:30,turnState:{}}),true);
  assert.equal(cycleFallMarkOffered("cycle",{speed:0,turnState:{fallenCycle:{id:"a",at:1}}}),false);
  assert.equal(cycleFallMarkOffered("car",{speed:0,turnState:{}}),false);
  assert.deepEqual(fallenRecord({active:false},"a"),{id:"a",at:0});assert.deepEqual(fallenRecord({active:true,turn:2,phase:3},"a"),{id:"a",at:7});
});

test("only the GM marks a cycle as fallen; it saves a fall's state, does no damage and stops the engine",async()=>{
  const f=await ride({speed:0}),before=JSON.stringify([f.a.system.armor,f.a.system.tires,f.p.system.health]);
  // An owning player is refused, as is anyone else.
  await assert.rejects(execute({action:"cycleFallMark",actorUuid:f.a.uuid,payload:{phase:phaseKey(saved)}},{id:"owner",isGM:false}),{message:"Only the GM can perform this action."});
  assert.equal(cycleDown(f.a.system.turnState),false);
  assert.equal(await command("cycleFallMark",f.a),"Bike: marked as fallen by the GM; its engine is stopped, and it can be picked up and restarted.");
  const record=f.a.system.turnState.fallenCycle;
  assert.deepEqual(Object.keys(record).sort(),["at","id"]);assert.equal(typeof record.id,"string");
  assert.equal(f.a.system.ignition.running,false);assert.deepEqual(f.a.system.ignition.operation,{});
  assert.equal(JSON.stringify([f.a.system.armor,f.a.system.tires,f.p.system.health]),before,"no damage");
  await assert.rejects(command("cycleFallMark",f.a),{message:"This cycle is already marked as fallen."});
  assert.equal(f.a.system.turnState.fallenCycle.id,record.id);
  // The same refusals and status as a fall.
  await assert.rejects(command("speed",f.a,{speed:5}),/has fallen over/);
  await assert.rejects(command("startVehicle",f.p,f.payload),/has fallen over/);
  assert.match(edgeLandingSummary(f.a.system.turnState),/has fallen over/);
});

test("a conscious rider on a cycle the GM marks stays on it, blocks the pick-up, and can get off; then it is picked up",async()=>{
  const f=await ride({speed:0});await command("cycleFallMark",f.a);
  assert.doesNotMatch(await phases(2),/falls over/);assert.notEqual(f.p.system.onFoot,true);
  await assert.rejects(f.lift(),{message:"Rider is still on the cycle and must get off it first."});
  await command("disembark",f.p,{...f.payload,side:"right"});await phases(8);
  assert.equal(f.p.system.onFoot,true);assert.equal(cycleDown(f.a.system.turnState),true);
  assert.match(await f.lift(),/picking up Bike; 150 phases/);
  await phases(149);assert.equal(cycleDown(f.a.system.turnState),true);
  assert.match(await phases(1),/Helper: has picked up Bike and restarted it/);
  assert.equal(cycleDown(f.a.system.turnState),false);assert.equal(f.a.system.ignition.running,true);
});

test("the GM's mark survives a save and reload and a new encounter, and the GM's clear control lifts it",async()=>{
  const f=await ride({speed:0});await command("disembark",f.p,{...f.payload,side:"right"});await phases(8);
  await command("cycleFallMark",f.a);const id=f.a.system.turnState.fallenCycle.id;
  // Reloaded from what was saved.
  f.a.system=JSON.parse(JSON.stringify(f.a.system));assert.equal(cycleDown(f.a.system.turnState),true);assert.equal(f.a.system.turnState.fallenCycle.id,id);
  await command("end");await command("start");assert.equal(f.a.system.turnState.fallenCycle.id,id);
  await assert.rejects(command("cycleFallMark",f.a),{message:"This cycle is already marked as fallen."});
  await command("edgeLandingClear",f.a);assert.equal(cycleDown(f.a.system.turnState),false);
  // Stood up by the GM, it can be marked again.
  await command("cycleFallMark",f.a);assert.equal(cycleDown(f.a.system.turnState),true);
});

test("the GM can mark a cycle outside an encounter, and one with a sidecar; a moving, rolled or other vehicle is refused",async()=>{
  let f=await ride({speed:0});await command("end");
  assert.match(await command("cycleFallMark",f.a),/marked as fallen by the GM/);assert.equal(f.a.system.turnState.fallenCycle.at,0);
  await command("start");assert.equal(cycleDown(f.a.system.turnState),true);
  resetGameplay();f=await ride({speed:0});
  f.a.system.design.sidecar="light";f.a.system.sidecar={...(f.a.system.sidecar??{}),attached:true};
  f.p.system.health.value=1;assert.doesNotMatch(await phases(1),/falls over/,"a sidecar keeps it up by itself");
  await command("cycleFallMark",f.a);assert.equal(cycleDown(f.a.system.turnState),true);
  await phases(2);assert.equal(cycleDown(f.a.system.turnState),true,"and the mark stays");
  resetGameplay();f=await ride({speed:10});
  await assert.rejects(command("cycleFallMark",f.a),{message:"Stop this cycle before marking it as fallen."});
  f.a.system.speed=0;f.a.system.turnState.rolledTo={side:"roof",drivable:false};
  await assert.rejects(command("cycleFallMark",f.a),/lies on its roof after a roll/);
  f.a.system.turnState.rolledTo=null;f.a.system.turnState.upsideDown=true;
  await assert.rejects(command("cycleFallMark",f.a),/landed upside down/);
  f.a.system.turnState.upsideDown=null;f.a.system.design.body="compact";
  await assert.rejects(command("cycleFallMark",f.a),{message:"Only a cycle can be marked as fallen."});
  await assert.rejects(command("cycleFallMark",f.p),{message:"This action requires a vehicle."});
  assert.equal(cycleDown(f.a.system.turnState),false);
});

test("a GM mark that isn't saved is refused with the reason",async()=>{
  const f=await ride({speed:0}),update=f.a.update.bind(f.a);
  f.a.update=async changes=>{if("system.turnState.fallenCycle" in changes)return f.a;return update(changes);};
  await assert.rejects(command("cycleFallMark",f.a),{message:"The fall was not saved: the cycle's record did not read back as fallen; try again."});
  f.a.update=async changes=>{if("system.turnState.fallenCycle" in changes)throw new Error("database offline");return update(changes);};
  await assert.rejects(command("cycleFallMark",f.a),/^Error: The fall was not saved \(.*database offline.*\); try again\.$/);
  delete f.a.update;assert.equal(cycleDown(f.a.system.turnState),false);
  await command("cycleFallMark",f.a);assert.equal(cycleDown(f.a.system.turnState),true);
});
