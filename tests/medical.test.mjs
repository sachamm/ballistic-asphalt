// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {injury,medicalStatus,firstAid,firstAidEligibility,recovery} from "../module/rules/medical.mjs";

test("personal armor precedes injury and excess damage preserves negative health",()=>{
  assert.deepEqual(injury({health:3,armor:2,amount:5}),{health:0,armor:0,absorbed:2,loss:3});
  assert.equal(injury({health:3,armor:2,amount:6}).health,-1);
  assert.deepEqual(injury({health:1,armor:2,amount:2,bypassArmor:true}),{health:-1,armor:2,absorbed:0,loss:2});
  assert.equal(medicalStatus(-1),"Dead");assert.match(medicalStatus(0),/Fatal/);assert.match(medicalStatus(0,{stable:true}),/Stabilized/);
});
test("a zero-DP rescue has one attempt and an inclusive twenty-turn deadline",()=>{
  const data={health:0,medical:{injury:{encounter:"test",at:7}},encounter:"test",at:107,dice:7,level:0};
  assert.equal(firstAid(data).stable,true);assert.equal(firstAid(data).points,2);
  assert.throws(()=>firstAid({...data,at:108}),/deadline/);
  assert.throws(()=>firstAid({...data,medical:{...data.medical,attempted:true}}),/one fatal/);
  assert.throws(()=>firstAid({...data,encounter:"another"}),/GM adjudication/);
  assert.throws(()=>firstAid({...data,medical:{}}),/GM adjudication/);
  assert.throws(()=>firstAidEligibility({...data,at:6}),/Injury phase/);
  assert.equal(firstAid({...data,dice:2,level:10}).dead,true);
  assert.equal(firstAid({...data,dice:8,wounded:true}).dead,true);
  assert.throws(()=>firstAid({...data,health:-1}),/dead/);
});
test("revival of a one-DP casualty grants responsiveness without healing",()=>{
  const result=firstAid({health:1,medical:{},encounter:"test",at:5,dice:11,level:-1});
  assert.equal(result.responsive,true);assert.equal(result.stable,false);assert.equal(result.points,2);
  assert.throws(()=>firstAid({health:1,medical:{responsive:true},encounter:"test",at:5,dice:7,level:0}),/already briefly/);
});
test("natural recovery carries partial fortnights, caps health and cannot replace stabilization",()=>{
  assert.deepEqual(recovery({health:1,days:13}),{health:1,carriedDays:13});
  assert.deepEqual(recovery({health:1,days:1,carriedDays:13}),{health:2,carriedDays:0});
  assert.deepEqual(recovery({health:0,medical:{stable:true},days:42}),{health:3,carriedDays:0});
  assert.throws(()=>recovery({health:0,days:14}),/Stabilize/);
  assert.throws(()=>recovery({health:0,medical:{dead:true},days:14}),/dead/);
  assert.throws(()=>recovery({health:-1,days:14}),/dead/);
});
