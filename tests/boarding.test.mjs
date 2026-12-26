// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {boardingDuration,besideDoor,openDoorDamage} from "../module/rules/boarding.mjs";
test("boarding timers distinguish door, ordinary and harnessed seat actions",()=>{
  assert.equal(boardingDuration("door"),5);assert.equal(boardingDuration("enter"),5);assert.equal(boardingDuration("exit"),5);
  assert.equal(boardingDuration("enter",{seat:true,harness:true}),25);assert.equal(boardingDuration("exit",{seat:true,harness:true}),15);
  assert.equal(boardingDuration("enter",{seat:true,harness:false}),5);assert.equal(boardingDuration("start"),15);
});
test("door adjacency follows the vehicle's side even after rotation",()=>{
  assert(besideDoor({x:-0.375,y:0},{x:0,y:0,rotation:0},"left"));
  assert(!besideDoor({x:0.375,y:0},{x:0,y:0,rotation:0},"left"));
  assert(!besideDoor({x:-0.375,y:1},{x:0,y:0,rotation:0},"left"));
  assert(besideDoor({x:0,y:-0.375},{x:0,y:0,rotation:90},"left"));
});
test("open doors split area effects and bypass armor on an actual one-through-three roll",()=>{
  assert.deepEqual(openDoorDamage(7,{open:true,area:true}),{armor:3,direct:4});
  assert.deepEqual(openDoorDamage(7,{open:true,dice:3}),{armor:0,direct:7});
  assert.deepEqual(openDoorDamage(7,{open:true,dice:4}),{armor:7,direct:0});
  assert.deepEqual(openDoorDamage(7),{armor:7,direct:0});
});
test("jumping from a moving vehicle uses ram dice for ten mph less at damage modifier one",async()=>{
  const {vehicleJumpImpact,vehicleJumpInjury}=await import("../module/rules/boarding.mjs");
  assert.deepEqual(vehicleJumpImpact(40),{collisionSpeed:30,dice:{count:1,modifier:0},modifier:1,formula:"1d6"});
  assert.equal(vehicleJumpImpact(60).formula,"5d6");
  assert.equal(vehicleJumpImpact(15).formula,"1d6-4");
  assert.equal(vehicleJumpImpact(-25).collisionSpeed,15,"reverse speed uses its magnitude");
  const slow=vehicleJumpImpact(10);assert.equal(slow.formula,"");assert.equal(vehicleJumpInjury(slow),0);
  assert.equal(vehicleJumpInjury(vehicleJumpImpact(15),-2),0,"modified rolls never heal");
  assert.equal(vehicleJumpInjury(vehicleJumpImpact(60),11),11);
  assert.throws(()=>vehicleJumpImpact(0),/ordinary exit/);
  assert.throws(()=>vehicleJumpImpact(40,{surface:"offroad"}),/GM records/);
  assert.throws(()=>vehicleJumpInjury(vehicleJumpImpact(40),2.5),/integer/);
});
