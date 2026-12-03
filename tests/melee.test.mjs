// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {martialArts,meleeAdjacent,meleeDamage} from "../module/rules/melee.mjs";
test("martial skill repeats additional attack, accuracy and damage steps",()=>{
  assert.deepEqual(martialArts(-1),{attacks:1,toHit:0,damage:0});assert.deepEqual(martialArts(0),{attacks:2,toHit:0,damage:0});
  assert.deepEqual(martialArts(2),{attacks:2,toHit:1,damage:1});assert.deepEqual(martialArts(5),{attacks:3,toHit:2,damage:2});assert.deepEqual(martialArts(6),{attacks:4,toHit:2,damage:2});
});
test("melee reaches adjacent diagonal occupied squares and vehicle sides but not distant or interior positions",()=>{
  assert.equal(meleeAdjacent({x:0,y:0},{x:0.25,y:0.25}),true);assert.equal(meleeAdjacent({x:0,y:0},{x:0.5,y:0}),false);
  assert.equal(meleeAdjacent({x:0.375,y:0},{x:0,y:0,rotation:0},{length:1,width:0.5}),true);
  assert.equal(meleeAdjacent({x:0.5,y:0},{x:0,y:0,rotation:0},{length:1,width:0.5}),false);
  assert.equal(meleeAdjacent({x:0.1,y:0},{x:0,y:0,rotation:0},{length:1,width:0.5}),false);
});
test("fists may fail to injure, held objects retain weapon minimums and vehicle strikes need a six",()=>{
  assert.equal(meleeDamage(5),0);assert.equal(meleeDamage(6),1);assert.equal(meleeDamage(6,{bonus:2}),3);
  assert.equal(meleeDamage(1,{object:true}),1);assert.equal(meleeDamage(6,{object:true,bonus:1}),3);
  assert.equal(meleeDamage(5,{vehicle:true,object:true,bonus:2}),0);assert.equal(meleeDamage(6,{vehicle:true,object:true,bonus:2}),1);
});
