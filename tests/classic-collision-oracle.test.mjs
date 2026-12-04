// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {MASS_BANDS,MASS_EXTENSION_CASES,COLLISION_MODIFIERS,TEMPORARY_SPEED_QUARTERS} from "./fixtures/classic-2014-collision.mjs";
import {damageModifier,temporarySpeed,collisionResult} from "../module/rules/collision.mjs";

test("source mass bands agree at each printed edge and explicit extension example",()=>{
  for(const [low,high,modifier]of MASS_BANDS)for(const weight of [low,high])assert.equal(damageModifier(weight),modifier,`weight ${weight}`);
  for(const [weight,modifier]of MASS_EXTENSION_CASES)assert.equal(damageModifier(weight),modifier,`extended weight ${weight}`);
});

test("source temporary speeds use every printed factor and round positive fractions upward to five mph",()=>{
  assert.equal(COLLISION_MODIFIERS.length,22);assert.equal(TEMPORARY_SPEED_QUARTERS.length,22);
  TEMPORARY_SPEED_QUARTERS.forEach((row,own)=>{
    assert.equal(row.length,22);
    row.forEach((quarters,other)=>{
      assert.ok([0,1,2,3,4].includes(quarters));
      for(const speed of [0,1,5,17.5,20,45,100,300])assert.equal(temporarySpeed(speed,COLLISION_MODIFIERS[own],COLLISION_MODIFIERS[other]),Math.ceil(speed*quarters/20)*5,`speed ${speed}, own DM ${COLLISION_MODIFIERS[own]}, opposing DM ${COLLISION_MODIFIERS[other]}`);
    });
  });
});

test("collision table corrections retain row orientation in final speed composition",()=>{
  assert.equal(temporarySpeed(40,1,7),10);
  assert.equal(temporarySpeed(40,7,1),30);
  assert.equal(temporarySpeed(40,3,5),10);
  assert.equal(temporarySpeed(40,5,3),30);
  const common={speedA:40,speedB:20,weightA:5000,weightB:28001,damageRoll:0};
  const head=collisionResult({...common,type:"head-on"});
  assert.equal(head.speedA,0);assert.equal(head.speedB,5);
  const rear=collisionResult({...common,type:"rear-end"});
  assert.equal(rear.speedA,25);assert.equal(rear.speedB,25);
  const side=collisionResult({...common,type:"t-bone"});
  assert.equal(side.speedA,10);assert.equal(side.speedB,20);
});

test("temporary speed rejects unprinted modifiers instead of inventing collision outcomes",()=>{
  for(const modifier of [0,1/5,0.5,1.5,21,100])for(const args of [[40,modifier,1],[40,1,modifier]])assert.throws(()=>temporarySpeed(...args),/printed vehicle damage modifier/);
  assert.throws(()=>collisionResult({type:"head-on",speedA:40,speedB:20,weightA:84001,weightB:5000}),/printed vehicle damage modifier/);
  // The independent sideswipe speed-preservation rule needs no temporary factor.
  const swipe=collisionResult({type:"sideswipe",speedA:40,speedB:20,weightA:84001,weightB:5000});
  assert.equal(swipe.speedA,40);assert.equal(swipe.speedB,20);
});
