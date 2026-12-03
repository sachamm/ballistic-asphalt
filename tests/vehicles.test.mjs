// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {drivingAbility,vehicleArc,wheelPositions} from "../module/rules/vehicles.mjs";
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
