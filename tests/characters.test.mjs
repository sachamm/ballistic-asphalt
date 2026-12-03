// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {startingSkills,vehicleGunnery,advancementPlan,characterSkill,skillCheck,campaignTransaction} from "../module/rules/characters.mjs";

test("starting allocation pays for every purchased level and preserves the three free skills",()=>{
  const trio=startingSkills({driving:0,gunnery:0,handgunner:0});
  assert.equal(trio.spent,30);assert.equal(trio.levels.running,0);assert.equal(trio.levels.climbing,0);
  assert.equal(trio.levels.areaKnowledge,0);assert.equal(trio.levels.mechanic,-1);
  assert.equal(startingSkills({mechanic:2}).levels.driving,-1);
  assert.equal(startingSkills({running:3}).levels.running,3);
  assert.throws(()=>startingSkills({gunnery:3}),/40/);
  assert.throws(()=>startingSkills({driving:0}),/10/);
  assert.throws(()=>startingSkills({running:-1,driving:2}),/starting level/);
  assert.throws(()=>startingSkills({unknown:0}),/skill/);
});

test("untrained vehicle gunnery uses its specific penalty and adds the wounded penalty",()=>{
  assert.equal(vehicleGunnery({gunnery:-1,health:{value:3}}),-3);
  assert.equal(vehicleGunnery({gunnery:-1,health:{value:2}}),-5);
  assert.equal(vehicleGunnery({gunnery:2,health:{value:2}}),0);
});

test("skill improvements cross cost bands and spend restricted points first",()=>{
  const next=advancementPlan({skill:"gunnery",level:3,general:15,specific:7});
  assert.equal(next.level,4);assert.equal(next.specific,0);assert.equal(next.general,2);assert.equal(next.pointsSpent,20);
  assert.equal(advancementPlan({skill:"gunnery",level:6,general:30}).pointsSpent,30);
  assert.equal(advancementPlan({skill:"gunnery",level:2,general:10}).pointsSpent,10);
  assert.throws(()=>advancementPlan({skill:"gunnery",level:3,general:19}),/20/);
});
test("learning a new skill requires points, money and recorded downtime",()=>{
  const input={skill:"handgunner",level:-1,general:10,funds:1000,months:3};
  const result=advancementPlan(input);assert.equal(result.level,0);assert.equal(result.general,0);assert.equal(result.funds,0);assert.equal(result.months,0);
  assert.throws(()=>advancementPlan({...input,months:2}),/downtime/);
  assert.throws(()=>advancementPlan({...input,funds:999}),/1000/);
});
test("mechanic training uses full-time months and earnings instead of skill points",()=>{
  const result=advancementPlan({skill:"mechanic",level:-1,months:13,funds:25});
  assert.equal(result.level,0);assert.equal(result.months,1);assert.equal(result.funds,6025);assert.equal(result.pointsSpent,0);
  assert.equal(advancementPlan({skill:"mechanic",level:2,months:60}).funds,75000);
  assert.throws(()=>advancementPlan({skill:"mechanic",level:3,months:120}),/ends/);
});
test("free baseline skills, untrained checks and natural-two failure are distinct",()=>{
  assert.equal(characterSkill({},"running"),0);assert.equal(characterSkill({},"handgunner"),-1);
  assert.equal(characterSkill({gunnery:2},"gunnery"),2);
  assert.equal(skillCheck({dice:11}).success,true);assert.equal(skillCheck({dice:10}).success,false);
  assert.equal(skillCheck({dice:2,level:10}).success,false);
});

test("prestige affects arena prizes and personal vehicle/repair bills, not ammunition",()=>{
  assert.equal(campaignTransaction({kind:"arenaPrize",amount:1000,prestige:17}).delta,1170);
  assert.equal(campaignTransaction({kind:"arenaPrize",amount:1000,prestige:9}).delta,1000);
  assert.equal(campaignTransaction({kind:"newVehicle",amount:1000,prestige:15,funds:1000,personalUse:true}).funds,250);
  assert.equal(campaignTransaction({kind:"repairBill",amount:1000,prestige:25,funds:1000,personalUse:true}).funds,500);
  assert.equal(campaignTransaction({kind:"ammunition",amount:1000,prestige:25,funds:1000,personalUse:true}).funds,0);
  assert.equal(campaignTransaction({kind:"upkeep",amount:2,funds:500}).funds,200);
  assert.throws(()=>campaignTransaction({kind:"upkeep",amount:2,funds:299}),/Insufficient/);
});
