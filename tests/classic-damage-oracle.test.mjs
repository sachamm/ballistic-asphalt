// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {penetrateArmor,interiorDamage,DamageDecisionRequired} from "../module/rules/combat.mjs";
import {ARMOR_CASES,REFLECTION_STAGE_CASES,INTERNAL_CASES,EXTERIOR_BARRIER_CASE,CAGE_STAGE_CASES} from "./fixtures/classic-2014-damage.mjs";
function checkArmor(input,expected) {
  const result=penetrateArmor(input);
  assert.deepEqual([result.plastic,result.metal,result.remaining,result.plasticLoss,result.metalLoss],expected,JSON.stringify(input));
  assert.equal(result.absorbed+result.remaining,input.amount);
}
test("source selected armor absorption and metal erosion use the original dice and collision caps",()=>{for(const [input,expected]of ARMOR_CASES)checkArmor(input,expected);});
test("source layered reflection acts on surviving reflective nonmetal after plain outer metal",()=>{for(const [input,expected]of REFLECTION_STAGE_CASES)checkArmor(input,expected);});
for(const {id,amount,layout,options,expected}of INTERNAL_CASES)test(`source selected damage routing: ${id}`,()=>{
  const result=interiorDamage(amount,layout,options);assert.deepEqual(result.changes,expected.changes);assert.equal(result.remaining,expected.remaining);
});
test("source collision exterior barrier requires adjudication before approving inward damage",()=>{
  const c=EXTERIOR_BARRIER_CASE,before=structuredClone(c.layout);
  assert.throws(()=>interiorDamage(c.amount,c.layout,c.options),error=>error instanceof DamageDecisionRequired&&error.code==="collision-exterior-excess"&&error.details.excess===1);
  assert.deepEqual(c.layout,before);assert.equal(c.layout.locations[0][0].value,c.protectedValue);
});
for(const {cause,expected}of CAGE_STAGE_CASES)test(`source cage protection follows exposed weapons for ${cause}`,()=>{
  const result=interiorDamage(9,{near:[{id:"outside",value:3}],locations:[[{id:"plant",value:8}]],far:[]},{collision:true,interiorProtection:{cage:true,cause}});
  assert.deepEqual(result.changes,expected);assert.equal(result.remaining,0);
});
