// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37, missed shots. Expected totals are worked out by hand from the p. 27 modifiers.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,roadDrawing,resetGameplay,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {saveEncounter} from "../module/services/encounter-store.mjs";
import {nextOnLine,MISSED_SHOT_MODIFIER} from "../module/rules/missed-shots.mjs";

beforeEach(resetGameplay);

// The gunner's car at the bottom faces up; one inch is 100 pixels. The target is 4 inches off and the second car 8,
// so its near edge is 7.5 inches off.
async function range({building=true,setup=()=>{}}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),r=driver("Second pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q),c=vehicle("Second",r);
  game.actors.push(p,q,r,a,b,c);const weapon=await gun(a);
  const source=token(a,400,1200,0),target=token(b,400,800,0),second=token(c,400,400,0);canvas.scene=scene;
  const f={p,q,r,a,b,c,weapon,source,target,second};await setup(f);
  if(building)await command("setBuildingScenario",null,{enabled:true});
  await command("start");
  f.payload={itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear",carryMiss:true};
  return f;
}
// Scripted dice, in order; a die not in the script is an error.
function dice(...totals) {
  const formulas=[];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){assert.ok(totals.length,`unexpected ${this.formula}`);this.total=totals.shift();formulas.push(this.formula);this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  return {formulas,left:()=>totals.length};
}

test("the next counter on the line is the nearest one past the target, and only if the line crosses it",()=>{
  const ray={x:0,y:0,rotation:90},at=(id,x,y=0)=>({id,pose:{x,y,rotation:90},length:1,width:0.5});
  assert.equal(MISSED_SHOT_MODIFIER,-2);
  const next=nextOnLine({ray,beyond:4,counters:[at("far",12),at("near",8),at("before",2)]});
  assert.equal(next.id,"near");assert.equal(next.range,7.5);assert.ok(Math.abs(next.point.x-7.5)<1e-9&&Math.abs(next.point.y)<1e-9);
  assert.equal(nextOnLine({ray,beyond:4,counters:[at("aside",8,0.3)]}),null);
  assert.equal(nextOnLine({ray,beyond:4,counters:[at("edge",8,0.2)]}).id,"edge");
  assert.equal(nextOnLine({ray,beyond:0,counters:[]}),null);
});

test("a miss carries on to the next car, on its own range and -2, with ordinary damage and one shot spent",async()=>{
  const f=await range(),rolled=dice(2,11,5);
  const report=await command("attack",f.a,f.payload);
  // 7.5 inches: -1 for range, +1 each for a stationary firer and target, -1 for a car from the rear, -2 for the miss: 11-2 = 9.
  assert.deepEqual(rolled.formulas,["2d6","2d6","1d6"]);
  assert.match(report,/Target: 2d6 2, .*: miss;.*0 damage/);assert.match(report,/The miss carries on to Second: 2d6 11, total 9 vs 7: hit;.*"missedShot":-2.*5 damage queued for phase end\./);
  assert.equal(saved.pending.length,1);
  const [hit]=saved.pending;assert.equal(hit.actorUuid,f.c.uuid);assert.equal(hit.amount,5);assert.equal(hit.side,"rear");assert.equal(hit.tire,undefined);
  assert.equal(f.weapon.system.ammunition.value,19);assert.equal(f.weapon.system.lastTarget,f.target.uuid,"sustained fire stays with the aimed target");
});

test("the second roll needs its own total: one short misses, and a miss there ends the shot",async()=>{
  // 9-2 = 7 hits a 7; 8-2 = 6 doesn't.
  let f=await range();dice(2,9,1);await command("attack",f.a,f.payload);assert.equal(saved.pending.length,1);
  resetGameplay();f=await range();const rolled=dice(2,8);
  const report=await command("attack",f.a,f.payload);
  assert.match(report,/carries on to Second: 2d6 8, total 6 vs 7: miss.*0 damage/);assert.equal(saved.pending.length,0);assert.equal(rolled.left(),0);
});

test("a hit goes no further",async()=>{
  const f=await range(),rolled=dice(12,3);const report=await command("attack",f.a,f.payload);
  assert.deepEqual(rolled.formulas,["2d6","1d6"]);assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[f.b.uuid]);assert.doesNotMatch(report,/The miss/);
});

test("without the shooter's choice a miss is gone, and without the building scenario the choice is refused before any die",async()=>{
  let f=await range();dice(2);let report=await command("attack",f.a,{...f.payload,carryMiss:undefined});
  assert.doesNotMatch(report,/The miss/);assert.equal(saved.pending.length,0);
  resetGameplay();f=await range({building:false});const rolled=dice();
  await assert.rejects(command("attack",f.a,f.payload),/only carry on in a building scenario/);
  assert.deepEqual(rolled.formulas,[]);assert.equal(f.weapon.system.ammunition.value,20);
});

test("only the GM sets the building scenario; it survives the encounter's start and can be cleared",async()=>{
  await range();assert.equal(saved.buildingScenario,true);
  await assert.rejects(execute({action:"setBuildingScenario",payload:{phase:phaseKey(encounter()),enabled:false}},owner),/Only the GM/);
  await assert.rejects(command("setBuildingScenario",null,{enabled:"yes"}),/Choose whether/);
  await command("setBuildingScenario",null,{enabled:false});assert.equal(saved.buildingScenario,false);
});

test("a pedestrian on the line can be hit, at the pedestrian's own modifier",async()=>{
  let walker;const f=await range({setup:f=>{f.second.x=1200;walker=driver("Walker");walker.system.onFoot=true;walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,400,500,0);}});
  dice(2,12,2);const report=await command("attack",f.a,f.payload);
  assert.match(report,/carries on to Walker/);assert.match(report,/"location":-3/);
  assert.equal(saved.pending.length,1);assert.equal(saved.pending[0].actorUuid,walker.uuid);
});

for(const [name,setup,reason] of [
  ["nobody is on the line",f=>{f.second.x=700;},/nobody else is in the line of fire/],
  ["the next car is out of range",f=>{f.weapon.system.maxRange=6;},/Second is beyond the weapon's range/],
  ["the next car is higher up",f=>{f.second.elevation=10;},/nobody else is in the line of fire/],
  ["a wall stands between the two cars",()=>{CONFIG.Canvas.polygonBackends.sight.testCollision=(origin,destination)=>Math.abs(origin.y-destination.y)>500;},/can't reach Second: A wall blocks/]
])test(`a miss goes no further when ${name}`,async()=>{
  const f=await range({setup});const rolled=dice(2),report=await command("attack",f.a,f.payload);
  assert.match(report,/The miss goes no further/);assert.match(report,reason);assert.equal(rolled.left(),0);assert.equal(saved.pending.length,0);assert.equal(f.weapon.system.ammunition.value,19);
});

test("a miss passes under a raised vehicle between the two cars, and one on the ground is the next target",async()=>{
  for(const [elevation,struck] of [[10,/carries on to Second/],[0,/carries on to Between/]]) {
    resetGameplay();const f=await range({setup:f=>{const pilot=driver("Between pilot"),between=vehicle("Between",pilot);game.actors.push(pilot,between);token(between,400,600,0).elevation=elevation;}});
    dice(2,12,1);assert.match(await command("attack",f.a,f.payload),struck);assert.equal(saved.pending.length,1);
  }
});

test("a second counter of the aimed car ends the miss without refusing the shot",async()=>{
  const f=await range({setup:f=>{token(f.b,400,600,0);}});dice(2);
  assert.match(await command("attack",f.a,f.payload),/The miss goes no further: it can't reach Second: Target blocks the firing line\./);assert.equal(f.weapon.system.ammunition.value,19);
});

test("a cloud past the target stops a beam's miss",async()=>{
  const f=await range({setup:async f=>{Object.assign(f.weapon.system,{kind:"laser",energyCost:1});await f.a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
    roadDrawing({x:350,y:650,rotation:0,shape:{type:"r",width:150,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});}});
  dice(2);assert.match(await command("attack",f.a,f.payload),/can't reach Second: A smoke, paint or gas cloud blocks/);
});

test("a variable pod miss keeps its original salvo penalty on the next target",async()=>{
  const f=await range({setup:f=>Object.assign(f.weapon.system,{variablePod:true,toHit:9})});
  const rolled=dice(12,2,2,4,12,12,5);
  const report=await command("attack",f.a,{...f.payload,salvo:3});
  assert.match(report,/carries on to Second: 2d6 12, salvo -1, total 9 vs 9: hit; 2d6 12, salvo -2, total 8 vs 9: miss/);
  assert.equal(rolled.left(),0);
  assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.amount]),[[f.b.uuid,4],[f.c.uuid,5]]);
  assert.equal(f.weapon.system.ammunition.value,17);
});

test("each missed pod rocket carries on by itself, and each target takes one control hazard for its own damage",async()=>{
  const f=await range({setup:f=>{Object.assign(f.weapon.system,{rocketPod:true,rockets:3});}});
  // Three rockets: hit, miss, miss. Then the two misses: hit, hit.
  const rolled=dice(12,2,2,4,12,12,5,6);await command("attack",f.a,f.payload);assert.equal(rolled.left(),0);
  assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.amount,hit.controlAmount]),[[f.b.uuid,4,4],[f.c.uuid,5,0],[f.c.uuid,6,11]]);
});

test("sustained fire on the second car earns nothing when it is only hit by a miss",async()=>{
  const f=await range({setup:f=>Object.assign(f.weapon.system,{sustained:1})});
  saved.turn=2;Object.assign(f.weapon.system,{lastTarget:f.second.uuid,lastFired:"duel:1",sustained:1});
  dice(2,12,1);const report=await command("attack",f.a,f.payload);
  assert.match(report.split("The miss")[1],/"sustained":0/);
});

test("the second car moving off the line while the dice roll stops the shot, with nothing spent",async()=>{
  const f=await range();let rolls=0;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(!rolls++)f.second.x=900;this.total=2;this.dice=[{results:[{result:2,active:true}]}];return this;}};
  await assert.rejects(command("attack",f.a,f.payload),/changed while the action was prepared/);
  assert.equal(f.weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
});

// A pedestrian 4 inches from a car, with a second car 4 inches past it, and a hand or tripod weapon.
async function afoot(kind,{building=true,setup=()=>{},preset}={}) {
  const p=driver("Walker"),q=driver("Target pilot"),r=driver("Second pilot"),b=vehicle("Target",q),c=vehicle("Second",r);
  p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,r,b,c);
  const source=token(p,400,1200,0),target=token(b,400,800,0),second=token(c,400,400,0);canvas.scene=scene;
  if(kind==="hand")await command("setupPersonal",p,{preset:"antiVehicleRifle"});
  else{await command("setupTripod",p,{preset:preset??"gun"});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});}
  const weapon=p.items.at(-1),f={p,q,r,b,c,source,target,second,weapon};await setup(f);
  if(building)await command("setBuildingScenario",null,{enabled:true});await command("start");
  const rounds=weapon.system.ammunition.value;
  return {...f,spent:()=>rounds-weapon.system.ammunition.value,fire:(extra={})=>command(kind==="hand"?"personalAttack":"fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"body",carryMiss:true,...extra})};
}
const parts=report=>[...report.matchAll(/modifiers (\{[^}]*\})/g)].map(match=>JSON.parse(match[1]));

for(const kind of ["hand","tripod"]) {
  test(`a ${kind} weapon's miss carries on to the next car, at its own range and -2`,async()=>{
    const f=await afoot(kind,{setup:f=>{f.second.y=300;}});const rolled=dice(2,12,5);const report=await f.fire({modifier:1});
    assert.match(report,/carries on to Second/);const [first,next]=parts(report);
    assert.equal(first.missedShot,undefined);assert.equal(next.missedShot,-2);assert.deepEqual([first.range,next.range],[-1,-2]);
    assert.equal(rolled.left(),0);assert.equal(f.spent(),1);assert.equal(f.weapon.system.lastTarget,f.target.uuid);
    assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[f.c.uuid]);assert.equal(saved.pending[0].amount,5);
  });
  test(`a ${kind} weapon's hit goes no further, and neither does a miss nobody let carry on`,async()=>{
    const f=await afoot(kind);dice(12,5);assert.doesNotMatch(await f.fire(),/The miss/);assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[f.b.uuid]);
    resetGameplay();const g=await afoot(kind);dice(2);assert.doesNotMatch(await g.fire({carryMiss:undefined}),/The miss/);assert.equal(saved.pending.length,0);
  });
  test(`a ${kind} weapon refuses the choice without a building scenario, before any die`,async()=>{
    const f=await afoot(kind,{building:false});dice();await assert.rejects(f.fire(),/building scenario/);assert.equal(f.spent(),0);
  });
  test(`a ${kind} weapon's miss stops at a wall between the cars, and says so`,async()=>{
    const f=await afoot(kind,{setup:()=>{CONFIG.Canvas.polygonBackends.sight.testCollision=(origin,destination)=>Math.abs(origin.y-destination.y)>500;}});
    dice(2);assert.match(await f.fire(),/goes no further: it can't reach Second: A wall blocks/);assert.equal(saved.pending.length,0);assert.equal(f.spent(),1);
  });
  for(const [change,apply,reason] of [
    ["the second car moves",f=>{f.second.x=1200;},/nothing was spent/],
    ["the firer moves",f=>{f.source.x+=50;},/nothing was spent/],
    ["the GM ends the building scenario",()=>{saved.buildingScenario=false;},/building scenario/],
    ["the phase ends",()=>{saved.phase++;},/nothing was spent/]
  ])test(`a ${kind} weapon spends nothing when ${change} while the dice roll`,async()=>{
    const f=await afoot(kind);globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(!this.constructor.done){this.constructor.done=true;apply(f);}this.total=2;this.dice=[{results:[{result:2,active:true}]}];return this;}};
    await assert.rejects(f.fire(),reason);assert.equal(f.spent(),0);assert.equal(f.p.system.lastFired??"","");assert.equal(saved.pending.length,0);
  });
}

test("a hand weapon's miss goes no further than its twenty inches",async()=>{
  const f=await afoot("hand",{setup:f=>{f.source.y=2600;}});dice(2);
  assert.match(await f.fire(),/Second is beyond the weapon's range/);
});

test("a passenger's miss from inside a car carries on, never to the passenger's own car",async()=>{
  const d=driver("Driver"),rider=driver("Passenger"),q=driver("Target pilot"),r=driver("Second pilot"),a=vehicle("Own car",d),b=vehicle("Target",q),c=vehicle("Second",r);
  rider.system.onFoot=false;rider.system.seatedVehicle=a.uuid;a.system.crew.push({actorId:rider.id,role:"passenger"});game.actors.push(d,rider,q,r,a,b,c);
  token(a,1200,400,0);const target=token(b,800,400,0);token(c,400,400,0);canvas.scene=scene;
  await command("setupPersonal",rider,{preset:"antiVehicleRifle"});await command("setBuildingScenario",null,{enabled:true});await command("start");
  dice(2,12,5);const report=await command("personalAttack",rider,{itemId:rider.items[0].id,targetUuid:target.uuid,firingSide:"left",side:"right",carryMiss:true});
  assert.match(report,/carries on to Second/);assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[c.uuid]);
});

test("a tripod pod's missed rockets carry on, and its hits don't",async()=>{
  const f=await afoot("tripod",{setup:f=>{Object.assign(f.weapon.system,{rocketPod:true,rockets:2,durability:{value:1,max:1}});}});
  dice(12,2,5,12,4);const report=await f.fire();assert.match(report,/carries on to Second/);
  assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.amount]),[[f.b.uuid,5],[f.c.uuid,4]]);
});

test("projected spikes from a tripod don't carry on",async()=>{
  const f=await afoot("tripod",{preset:"spikeProjector"});dice(2);
  assert.doesNotMatch(await f.fire({targetType:"tire"}),/The miss/);
});

for(const kind of ["hand","tripod"])test(`a hit another player queues while a ${kind} weapon's dice roll is kept`,async()=>{
  const f=await afoot(kind);let queued=false;const totals=[2,12,5];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){
    if(!queued){queued=true;const other=encounter();other.pending.push({actorUuid:f.b.uuid,weapon:true,side:"front",amount:1,dice:[1]});await saveEncounter(other);}
    this.total=totals.shift();this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  await f.fire();assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.amount]).sort(),[[f.b.uuid,1],[f.c.uuid,5]].sort());
});

test("a vertical miss uses one die instead of rolling to hit the next level car",async()=>{
  for(const [height,die,expected] of [[10,1,/1 story higher/],[10,4,/2 stories higher/],[10,6,/clear of the building/],[-10,3,/overshoot 3 in/]]){
    resetGameplay();
    const f=await range({setup:f=>{f.target.elevation=height;}}),rolled=dice(2,die);
    assert.match(await command("attack",f.a,f.payload),expected);
    assert.equal(rolled.left(),0);assert.equal(saved.pending.length,0);
  }
});
