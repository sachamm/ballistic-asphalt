// SPDX-License-Identifier: GPL-3.0-only
// Weapons on a bus (issue #28; Compendium 1990 pp. 59, 64 and 82). The designer does not offer a bus yet, so these
// tests put the bodies in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {BUS_BODIES,busBodyRow} from "../module/rules/oversized.mjs";
import {vehicleArc} from "../module/rules/vehicles.mjs";
import {bodyPlatformCapacity} from "../module/rules/turrets.mjs";

for(const body of Object.keys(BUS_BODIES))BODIES[body]=busBodyRow(body);
after(()=>{for(const body of Object.keys(BUS_BODIES))delete BODIES[body];});
const gun=(mount,spaces=1,extra={})=>({type:"weapon",system:{kind:"projectile",mount,location:"equipment",spaces,weight:0,cost:0,quantity:1,...extra}});
const build=(body,items,extra={})=>construction({body,plant:"truckRegular",tire:"standard",crew:1,items,...extra});
const problems=(body,items,extra)=>build(body,items,extra).errors.join(" ");

test("a long bus mounts weapons on the front and back half of each side",()=>{
  assert.deepEqual(build("bus40",[gun("left"),gun("leftBack"),gun("rightBack"),gun("rear")]).errors,[]);
  // Each place takes a third of the body's spaces: 20 of a 40-foot bus's 60.
  assert.deepEqual(build("bus40",[gun("leftBack",20)]).errors,[]);
  assert.match(problems("bus40",[gun("leftBack",21)]),/one third of body space/);
  // The front half of a side has its own third.
  assert.deepEqual(build("bus40",[gun("left",15),gun("leftBack",15)]).errors,[]);
});

test("a body with six places has no back half to mount on",()=>{
  assert.match(problems("minibus",[gun("leftBack")]),/Only a long vehicle has a back half/);
  assert.match(construction({body:"midsize",items:[gun("rightBack")]}).errors.join(" "),/Only a long vehicle has a back half/);
  assert.doesNotMatch(construction({body:"midsize",items:[gun("right")]}).errors.join(" "),/back half/);
});

test("a dropped weapon stays off the front half of a bus",()=>{
  const mines=mount=>gun(mount,1,{kind:"mine"});
  for(const mount of ["front","left","right","top","underbody"])assert.match(problems("bus30",[mines(mount)]),/front half of a bus/,mount);
  for(const mount of ["rear","leftBack","rightBack","underbodyBack"])assert.deepEqual(build("bus30",[mines(mount)]).errors,[],mount);
  assert.match(problems("minibus",[mines("front")]),/front half of a bus/);
  assert.deepEqual(build("minibus",[mines("left")]).errors,[]);
  // A car is as it was.
  assert.doesNotMatch(construction({body:"midsize",items:[mines("front")]}).errors.join(" "),/front half/);
});

test("a bus takes one turret of up to four spaces, and a rocket platform of up to three",()=>{
  const turret=capacity=>({type:"gear",system:{kind:"turret",capacity,spaces:0,weight:0,cost:0,location:"equipment",quantity:1}});
  for(const body of Object.keys(BUS_BODIES)) {
    assert.deepEqual(build(body,[turret(4),gun("turret",4)]).errors,[],body);
    assert.match(problems(body,[turret(5)]),/Turret capacity exceeded/,body);
    assert.equal(bodyPlatformCapacity(body),3);
  }
  assert.match(problems("bus40",[turret(2),turret(2)]),/one installed turret/);
  assert.equal(bodyPlatformCapacity("van"),3);assert.equal(bodyPlatformCapacity("midsize"),2);
});

test("a weapon on a long bus fires through the arc of its own place",()=>{
  // A 40-foot bus at the origin heading north: 2 2/3 inches long, half an inch wide. North is up the y axis's
  // negative side, as on a scene.
  const bus={x:0,y:0,rotation:0},arc=(point,mount)=>vehicleArc(bus,point,mount,"bus40");
  // Straight off the left side, level with the middle of the back half.
  const besideBack={x:-3,y:2/3},besideFront={x:-3,y:-2/3},ahead={x:0,y:-5},behind={x:0,y:5};
  assert.equal(arc(besideBack,"leftBack"),true);assert.equal(arc(besideFront,"left"),true);
  assert.equal(arc(besideBack,"rightBack"),false);assert.equal(arc(besideBack,"right"),false);
  assert.equal(arc(ahead,"front"),true);assert.equal(arc(ahead,"rear"),false);assert.equal(arc(ahead,"leftBack"),false);
  assert.equal(arc(behind,"rear"),true);assert.equal(arc(behind,"left"),false);
  // A turret fires all round, and a car's arcs are as they were.
  assert.equal(arc(behind,"turret"),true);
  assert.equal(vehicleArc(bus,{x:-3,y:0},"left","midsize"),true);assert.equal(vehicleArc(bus,{x:-3,y:0},"leftBack","midsize"),false);
});
