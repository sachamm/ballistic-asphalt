// SPDX-License-Identifier: GPL-3.0-only
// A long counter maneuvers as its front inch does, and a person on foot aims at one half of its side
// (Compendium 1990 pp. 18, 59, 64; issue #28).
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {movementPreview,byFrontInch,counterPoint} from "../module/rules/geometry.mjs";
import {specialPreview} from "../module/rules/special-movement.mjs";
import {longAim,LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {resetGameplay,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

// Buses are not offered yet: the table gets one for this file only.
import {BODIES} from "../module/rules/construction.mjs";
import {busBodyRow} from "../module/rules/oversized.mjs";
BODIES.bus40=busBodyRow("bus40");
after(()=>{delete BODIES.bus40;});

const near=(a,b)=>Math.abs(a-b)<1e-9;
const same=(a,b)=>assert.ok(near(a.x,b.x)&&near(a.y,b.y)&&near(a.rotation,b.rotation),`${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const start={x:0,y:0,rotation:0};
// The one-inch counter lying over the front inch of a long counter.
const frontInch=(pose,length)=>({...pose,...counterPoint(pose,(length-1)/2)});

test("a long counter moving straight goes where a car does",()=>{
  for(const length of [2,8/3])same(movementPreview(start,{distance:1.5,length}),{x:0,y:-1.5,rotation:0});
  same(movementPreview(start,{distance:1,reverse:true,length:2}),{x:0,y:1,rotation:0});
});

test("a long counter bends about the back corner of its front inch, not of the whole counter",()=>{
  // A car: an inch ahead, then a quarter turn about its right back corner.
  same(movementPreview(start,{kind:"bend",angle:90}),{x:0.75,y:-0.75,rotation:90});
  // A two-inch counter: its front inch does the same and the back inch trails behind it.
  same(movementPreview(start,{kind:"bend",angle:90,length:2}),{x:0.25,y:-1.25,rotation:90});
  for(const length of [2,8/3])for(const reverse of [false,true])for(const [kind,angle] of [["bend",15],["bend",-45],["swerve",30],["drift",0],["pivot",60],["controlledSkid",-15]]) {
    const move={kind,angle,distance:1,drift:-0.25,reverse},car=movementPreview(frontInch(start,length),move);
    same(frontInch(movementPreview(start,{...move,length}),length),car);
  }
});

test("a counter a hair over an inch is still a car",()=>{
  // Every length gets an answer: none falls between the two tests of "long".
  for(const extra of [0,5e-10,1.5e-9,2e-9,3e-9,1e-6]) {
    const moved=movementPreview(start,{kind:"bend",angle:90,length:1+extra}),turned=specialPreview(start,{kind:"tStop",direction:1,length:1+extra});
    assert.ok(Math.abs(moved.x-0.75)<1e-5&&Math.abs(moved.y+0.75)<1e-5&&moved.rotation===90,JSON.stringify(moved));
    assert.equal(turned.rotation,90);
  }
});

test("a car's own movement is unchanged",()=>{
  same(byFrontInch(start,1,pose=>({...pose,x:5})),{x:5,y:0,rotation:0});
  same(movementPreview({x:2,y:3,rotation:90},{kind:"bend",angle:-90,length:1}),{x:2.75,y:2.25,rotation:0});
});

test("a long counter turns sideways as its front inch does",()=>{
  for(const kind of ["bootlegger","tStop"])for(const direction of [-1,1])for(const length of [2,8/3]) {
    const car=specialPreview(frontInch(start,length),{kind,direction});
    same(frontInch(specialPreview(start,{kind,direction,length}),length),car);
    // The second step, taken while sideways, is the front inch's too.
    const sideways={x:3,y:2,rotation:90*direction},slide={kind,direction,continuing:true,travelHeading:0,distance:1.5};
    same(frontInch(specialPreview(sideways,{...slide,length}),length),specialPreview(frontInch(sideways,length),slide));
    // A T-stop's slide carries the whole counter along its line of travel without turning it.
    if(kind==="tStop")same(specialPreview(sideways,{...slide,length}),{x:3,y:0.5,rotation:sideways.rotation});
  }
});

const size={length:8/3,width:0.5},bus={x:0,y:0,rotation:0};
test("a person beside the back half of a long vehicle strikes that half",()=>{
  // Close in beside the back half, only that half's arc holds the firer.
  assert.deepEqual(longAim(bus,{x:-0.5,y:1},size),{side:"leftBack",visible:true,modifier:0});
  assert.deepEqual(longAim(bus,{x:-0.5,y:-1},size),{side:"left",visible:true,modifier:0});
  // Four inches out, both halves' arcs hold the firer and either may be named at no penalty.
  for(const side of ["left","leftBack"])assert.deepEqual(longAim(bus,{x:-4,y:0.7},size,side),{side,visible:true,modifier:0});
  assert.deepEqual(longAim(bus,{x:0,y:6},size),{side:"rear",visible:true,modifier:0});
});

test("a named half seen from outside its arc takes -2, and a hidden one is not seen",()=>{
  // Far ahead and a little to the left: the left back half shows, at a poor angle.
  assert.deepEqual(longAim(bus,{x:-1,y:-10},size,"leftBack"),{side:"leftBack",visible:true,modifier:-2});
  assert.deepEqual(longAim(bus,{x:-4,y:0.7},size,"rightBack"),{side:"rightBack",visible:false,modifier:0});
  assert.throws(()=>longAim(bus,{x:-4,y:0},size,"top"),/Invalid target facing/);
});

async function shooter(rifle=true) {
  resetGameplay();
  const person=driver("Coach driver"),coach=vehicle("Coach",person),p=driver("Rifleman");
  Object.assign(coach.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  coach.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:10,max:10,metal:0,metalMax:0}]));
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(person,coach,p);
  const target=token(coach,1000,1000,0);target.height=8/3;
  if(rifle)await command("setupPersonal",p,{preset:"heavyAntiVehicleRifle"});
  return {coach,p,target,rifle:p.items.at(-1)};
}
const armorLeft=coach=>Object.fromEntries(LONG_FACINGS.map(place=>[place,coach.system.armor[place].value]));

test("an anti-vehicle rifle shot at the back half of a bus's side strikes that half's armor",async()=>{
  const {coach,p,target,rifle}=await shooter();
  // The counter's centre is at (1025, 1133): the rifleman stands four inches to its left, level with the back half.
  token(p,600,1150,0);canvas.scene=target.parent;await command("start");
  await assert.rejects(command("personalAttack",p,{itemId:rifle.id,targetUuid:target.uuid,modifier:30,side:"rightBack"}),/hidden/);
  await assert.rejects(command("personalAttack",p,{itemId:rifle.id,targetUuid:target.uuid,modifier:30,side:"top"}),/Invalid target facing/);
  const before=armorLeft(coach);
  const report=await command("personalAttack",p,{itemId:rifle.id,targetUuid:target.uuid,modifier:30,side:"leftBack"});
  // Both halves' arcs hold the rifleman, so naming the back half costs nothing beyond the 30 given.
  assert.match(report,/hit; .*"other":30/);await phases(1);
  const after=armorLeft(coach);
  // With no half named, the shot goes to the first place whose arc holds the rifleman: the front half of that side.
  await phases(4);coach.system.speed=0;
  await command("personalAttack",p,{itemId:rifle.id,targetUuid:target.uuid,modifier:30});await phases(1);
  assert.ok(armorLeft(coach).left<before.left,"the left front half lost armor");
  assert.ok(after.leftBack<before.leftBack,"the left back half lost armor");
  for(const place of LONG_FACINGS)if(place!=="leftBack")assert.equal(after[place],before[place],place);
});

test("a tripod gun far ahead of a bus takes -2 for a side half seen from outside its arc",async()=>{
  const {p,target}=await shooter(false);
  // Six inches ahead of the counter's centre and an inch to its left, facing back at it.
  token(p,900,483,180);canvas.scene=target.parent;
  await command("setupTripod",p,{preset:"gun"});const tripod=p.items.at(-1);await command("changeTripod",p,{itemId:tripod.id,mode:"laidDown"});await command("start");
  const fire=side=>command("fireTripod",p,{itemId:tripod.id,targetUuid:target.uuid,modifier:30,side});
  await assert.rejects(fire("right"),/hidden/);
  assert.match(await fire("leftBack"),/"other":28/);
});
