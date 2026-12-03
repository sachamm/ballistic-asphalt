// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalCarryLimit,personalReflexPenalty,protectedPersonalInjury} from "../module/rules/personal-armor.mjs";
import {pedestrianSpeed,pedestrianAllowance} from "../module/rules/pedestrians.mjs";
import {damageLayers} from "../module/rules/combat.mjs";
test("heavy armor applies its carrying, reflex and movement penalties independently of armor condition",()=>{
  const system={bodyArmorType:"improved",bodyArmor:{value:6},health:{value:3},pedestrian:{pace:"run"}};
  assert.equal(personalCarryLimit(system),5);assert.equal(personalReflexPenalty(system),1);assert.equal(pedestrianSpeed(system),7.5);
  system.pedestrian.pace="sprint";assert.equal(pedestrianSpeed(system),12.5);system.pedestrian={pace:"crawl",prone:true};assert.equal(pedestrianAllowance(system,{id:"test",turn:1,phase:2}),0.25);
  system.bodyArmor.value=0;assert.equal(personalCarryLimit(system),5);system.bodyArmorType="legacy";assert.equal(personalCarryLimit(system),6);
});
test("ordinary armor does not protect falls; intact impact armor halves before absorbing",()=>{
  assert.deepEqual(protectedPersonalInjury({bodyArmorType:"standard",bodyArmor:{value:3}},5,{physicalImpact:true}),{amount:5,bypassArmor:true});
  const system={bodyArmorType:"impact",bodyArmor:{value:6}};
  assert.deepEqual(protectedPersonalInjury(system,5,{physicalImpact:true}),{amount:2,bypassArmor:false});system.bodyArmor.value=0;
  assert.deepEqual(protectedPersonalInjury(system,5,{physicalImpact:true}),{amount:5,bypassArmor:true});
});
test("improved armor's fire protection is specific to vehicular fire and an actual one-to-three result",()=>{
  const system={bodyArmorType:"improved",bodyArmor:{value:6}};
  assert.equal(protectedPersonalInjury(system,1,{vehicleFire:true,fireRoll:3}).amount,0);assert.equal(protectedPersonalInjury(system,1,{vehicleFire:true,fireRoll:4}).amount,1);
  assert.equal(protectedPersonalInjury(system,1,{fireRoll:1}).amount,1);
});
test("collision layer accounting halves impact armor once and returns the pre-armor personal share for injury",()=>{
  const hit=damageLayers(24,[[{id:"crew",value:9,mortal:true,impactArmor:true}],[{id:"cargo",value:10}]],{collision:true});
  assert.equal(hit.events[0].received,24);assert.equal(hit.events[0].loss,9);assert.equal(hit.events[1].loss,3);
  const harness=damageLayers(24,[[{id:"crew",value:9,mortal:true,impactArmor:true,impactProtection:true}]],{collision:true});assert.equal(harness.events[0].received,12);assert.equal(harness.events[0].loss,6);assert.equal(harness.remaining,0);
});
