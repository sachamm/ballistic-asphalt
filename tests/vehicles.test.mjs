// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {drivingAbility,vehicleArc,wheelPositions,counterSize} from "../module/rules/vehicles.mjs";
import {initializeActorCounter,normalizeCounter,resizeVehicleCounters} from "../module/services/counters.mjs";
import {construction} from "../module/rules/construction.mjs";

test("cycles and regular trikes use Cyclist while reversed trikes use Driver",()=>{
  const person={health:{value:3},driving:5,campaign:{skills:[{key:"cyclist",level:2}]}};
  assert.deepEqual(drivingAbility({body:"cycleLight"},person),{key:"cyclist",skill:2,penalty:0});
  assert.equal(drivingAbility({body:"trikeLight"},person).skill,2);
  assert.equal(drivingAbility({body:"trikeLight",reversed:true},person).skill,5);
  assert.equal(drivingAbility({body:"cycleLight"},{health:{value:3},driving:5}).penalty,3);
  assert.equal(drivingAbility({body:"midsize"},{health:{value:3},driving:-1}).penalty,2);
  person.health.value=2;assert.equal(drivingAbility({body:"cycleLight"},person).skill,0);
});

test("counter footprints preserve tabletop size across scene grid distances",()=>{
  assert.deepEqual(counterSize("cycleLight"),{width:0.5,height:0.5});
  assert.deepEqual(counterSize("trikeHeavy"),{width:0.5,height:1});
  assert.deepEqual(counterSize("midsize",30),{width:0.25,height:0.5});
  assert.throws(()=>counterSize("midsize",0),/Scene grid/);
});

test("counter creation initializes cycle art and uses the destination scene's scale",()=>{
  let actorUpdate,tokenUpdate;
  const actor={type:"vehicle",system:{design:{body:"cycleLight"}},updateSource:data=>{actorUpdate=data;}};
  initializeActorCounter(actor,{name:"Cycle"});assert.equal(actorUpdate.prototypeToken.height,0.5);assert.match(actorUpdate.img,/cycle.svg$/);
  normalizeCounter({actor,parent:{grid:{distance:30}},updateSource:data=>{tokenUpdate=data;}});
  assert.deepEqual(tokenUpdate,{width:0.25,height:0.25});
});

test("recalculation resizes active counters around their centers while retaining custom art",async()=>{
  let actorUpdate,tokenUpdate;
  const token={x:100,y:200,width:0.5,height:1,texture:{src:"custom.svg"},parent:{grid:{size:100,distance:15}},update:async data=>{tokenUpdate=data;}};
  const actor={system:{design:{body:"cycleLight"}},img:"custom.svg",getActiveTokens:()=>[token],update:async data=>{actorUpdate=data;}};
  await resizeVehicleCounters(actor);
  assert.equal(actorUpdate["prototypeToken.height"],0.5);assert.equal(actorUpdate.img,undefined);
  assert.deepEqual(tokenUpdate,{width:0.5,height:0.5,x:100,y:225});assert.equal(tokenUpdate["texture.src"],undefined);
});

test("pedestrian creation uses the occupied square and aligns it to the destination quarter-inch grid",()=>{
  let actorData,tokenData;const actor={type:"driver",updateSource:data=>{actorData=data;}};
  initializeActorCounter(actor,{name:"Walker"});assert.equal(actorData.prototypeToken.width,0.25);assert.equal(actorData.prototypeToken.height,0.25);assert.match(actorData.img,/pedestrian.svg$/);
  normalizeCounter({actor,x:110,y:245,parent:{grid:{size:100,distance:30}},updateSource:data=>{tokenData=data;}});
  assert.deepEqual(tokenData,{width:0.125,height:0.125,x:112.5,y:250,rotation:0});
});

test("trike side weapons include the front arc but keep their distinct opposite-side limits",()=>{
  const source={x:0,y:0,rotation:0},front={x:0,y:-5},rear={x:0,y:5},left={x:-5,y:0};
  for(const mount of ["front","left","right"])assert(vehicleArc(source,front,mount,"trikeMedium"));
  assert(!vehicleArc(source,rear,"left","trikeMedium"));
  assert(vehicleArc(source,left,"left","trikeMedium"));assert(!vehicleArc(source,left,"right","trikeMedium"));
  assert(!vehicleArc(source,front,"left","midsize"));assert(!vehicleArc(source,left,"left","cycleHeavy"));
  assert(vehicleArc(source,rear,"rear","cycleHeavy"));
});

test("reversed trikes put paired wheels at the front and retain a three-point maximum HC",()=>{
  assert.deepEqual(wheelPositions({reversed:true},3),["front-left","front-right","rear"]);
  assert.deepEqual(wheelPositions({},3),["front","rear-left","rear-right"]);
  const trike=construction({body:"trikeHeavy",plant:"cycle3",radial:true,reversed:true});
  assert.equal(trike.handlingClass,3);
  assert.equal(construction({body:"trikeLight",plant:"cycle2"}).tireWeight,25);
  assert.equal(construction({body:"trikeLight",plant:"cycle2",offroad:true}).tireWeight,27.5);
  const ram={type:"component",system:{kind:"ramplate"}};
  assert(construction({body:"trikeLight",plant:"cycle2",items:[ram]}).errors.some(error=>error.includes("reversed trikes")));
  assert(!construction({body:"trikeLight",plant:"cycle2",reversed:true,items:[ram]}).errors.some(error=>error.includes("reversed trikes")));
});
