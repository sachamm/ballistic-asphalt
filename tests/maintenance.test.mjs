// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {maintenanceAttempt,serviceDifficulty,restoreDurability,repairPartsCost} from "../module/rules/maintenance.mjs";

test("repair skill, tools and time follow the dedicated repair chart",()=>{
  assert.equal(maintenanceAttempt({difficulty:"trivial",dice:2}).success,true);
  assert.throws(()=>maintenanceAttempt({difficulty:"medium",dice:12}),/cannot be attempted/);
  assert.equal(maintenanceAttempt({skill:1,difficulty:"veryHard",tools:"garage",dice:12}).success,true);
  assert.equal(maintenanceAttempt({skill:1,difficulty:"veryHard",tools:"portable",dice:12}).success,false);
  assert.equal(maintenanceAttempt({skill:3,difficulty:"hard",dice:7}).minutes,30);
  assert.equal(maintenanceAttempt({skill:2,difficulty:"hard",dice:9,tools:"mini"}).success,false);
  assert.equal(maintenanceAttempt({skill:2,difficulty:"hard",dice:9,wounded:true}).success,false);
});

test("self-repair parts use the difference between remaining repair bills without rounding drift",()=>{
  const first=repairPartsCost({value:1,max:3,originalCost:1000});assert.equal(first.cost,133.33);
  const last=repairPartsCost({value:2,max:3,originalCost:1000});assert.equal(last.cost,66.67);
  assert.equal(first.cost+last.cost,200);
  assert.deepEqual(repairPartsCost({value:0,max:5,armor:true}),{restored:3,cost:100});
  assert.equal(repairPartsCost({value:3,max:5,armor:true}).cost,66.67);
  assert.equal(repairPartsCost({value:0,max:5,armor:true,armorMultiplier:2}).cost,200);
  assert.throws(()=>repairPartsCost({value:1,max:3}),/price/);
});

test("restoration distinguishes armor, damaged components and one-time jury-rigging",()=>{
  assert.equal(restoreDurability({value:4,max:9,armor:true,success:true}).value,7);
  assert.equal(restoreDurability({value:0,max:9,armor:true,success:true}).value,3);
  assert.equal(restoreDurability({value:8,max:9,armor:true,success:true}).value,9);
  assert.equal(restoreDurability({value:2,max:4,success:false}).value,2);
  assert.throws(()=>restoreDurability({value:0,max:4,success:true}),/destroyed/);
  assert.deepEqual(restoreDurability({value:0,max:4,action:"juryRig",success:true}),{value:1,juryRigged:true});
  assert.throws(()=>restoreDurability({value:0,max:4,juryRigged:true,action:"juryRig",success:true}),/again/);
});

test("service classification rejects impossible repairs and distinguishes salvage",()=>{
  assert.equal(serviceDifficulty({action:"repair",type:"weapon"}),"medium");
  assert.equal(serviceDifficulty({action:"repair",type:"weapon",kind:"laser"}),"hard");
  assert.equal(serviceDifficulty({action:"juryRig",repairClass:"rocket"}),"veryHard");
  assert.equal(serviceDifficulty({action:"salvage",kind:"plant"}),"medium");
  assert.equal(serviceDifficulty({action:"salvage",kind:"magazine"}),"trivial");
  assert.throws(()=>serviceDifficulty({action:"repair",repairClass:"computer"}),/cannot/);
  assert.throws(()=>serviceDifficulty({action:"repair",repairClass:"tire"}),/cannot/);
});
