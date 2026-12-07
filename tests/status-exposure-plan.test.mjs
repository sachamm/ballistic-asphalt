// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {planConcussionExposure,planFlashExposure} from "../module/rules/status-exposure-plan.mjs";

const fixture=JSON.parse(await readFile(new URL("./fixtures/status-exposure-plan.json",import.meta.url),"utf8"));
const planners={concussion:planConcussionExposure,flash:planFlashExposure};
const expectedResult=value=>({...value,...(value.effects?{effects:Object.fromEntries(fixture.clockOrder.map((key,index)=>[key,value.effects[index]]))}:{})});

for(const entry of fixture.cases)test(`status proposal: ${entry.name}`,()=>{
  const original=structuredClone(entry.input),input=Object.freeze(structuredClone(entry.input));
  const result=planners[entry.method](input);
  assert.deepEqual(result,expectedResult(entry.expected));
  assert.deepEqual(input,original,"Planner must not change normalized inputs");
});

for(const entry of fixture.invalid)test(`status proposal rejects: ${entry.name}`,()=>{
  assert.throws(()=>planners[entry.method](entry.input),RangeError);
});

test("status proposals reject nonfinite distances rather than inventing reach",()=>{
  for(const distance of [NaN,Infinity,-Infinity])for(const planner of Object.values(planners)){
    assert.throws(()=>planner({domain:"onFoot",distance}),RangeError);
  }
});

test("status proposals require a whole zero-or-one transition offset",()=>{
  for(const phaseOffset of [0.5,NaN,Infinity])for(const planner of Object.values(planners)){
    assert.throws(()=>planner({domain:"onFoot",distance:3,phaseOffset}),RangeError);
  }
});

test("planned positive clocks are independent objects across repeated calls",()=>{
  const input=Object.freeze({domain:"onFoot",distance:1.5,cover:"open",roll:6});
  const first=planConcussionExposure(input);
  first.effects.stunned=0;
  const second=planConcussionExposure(input);
  assert.equal(second.effects.stunned,50);
  assert.notEqual(first,second);
  assert.notEqual(first.effects,second.effects);
});

test("planned zero clocks do not share mutable state",()=>{
  const first=planFlashExposure({domain:"onFoot",distance:3});
  first.effects.blind=99;
  const second=planFlashExposure({domain:"onFoot",distance:3});
  assert.equal(second.effects.blind,0);
  assert.notEqual(first.effects,second.effects);
});

test("missing and null classifications stay unresolved rather than implying exposure",()=>{
  for(const planner of Object.values(planners))assert.deepEqual(planner({domain:null}),{status:"unresolved",reason:"target-domain"});
  assert.deepEqual(planConcussionExposure({domain:"onFoot",distance:1.5,cover:null,roll:1}),{status:"unresolved",reason:"cover"});
  assert.deepEqual(planConcussionExposure({domain:"onFoot",distance:0.5,cover:"open",injuryExposure:null,roll:1}),{status:"unresolved",reason:"injury-exposure"});
  assert.deepEqual(planConcussionExposure({domain:"onFoot",distance:1.5,cover:"open",roll:null}),{status:"needs-roll",incomingDamage:0,formula:"1d6"});
  assert.deepEqual(planFlashExposure({domain:"onFoot",distance:1,night:true,goggles:false,lineOfSight:null,smokeOrPaint:"clear"}),{status:"unresolved",reason:"visibility"});
});

test("known-domain malformed inputs reject even before zero-effect shortcuts",()=>{
  for(const input of [{distance:3,roll:0},{distance:3,cover:"automatic"},{distance:3,injuryExposure:"probably"},{cover:"automatic"},{distance:3,phaseOffset:null}]){
    assert.throws(()=>planConcussionExposure({domain:"onFoot",...input}),RangeError);
  }
  for(const input of [{distance:3,night:"false"},{distance:1,night:false,goggles:"false"},{distance:3,lineOfSight:"automatic"},{night:"false"},{distance:3,phaseOffset:null}]){
    assert.throws(()=>planFlashExposure({domain:"onFoot",...input}),RangeError);
  }
});

test("out-of-domain proposals leave opaque mechanics uninterpreted",()=>{
  for(const planner of Object.values(planners)){
    assert.deepEqual(planner({domain:"rider",distance:"unknown",cover:"automatic",roll:0}),{status:"unsupported",reason:"target-domain"});
    assert.deepEqual(planner({domain:"unknown",distance:"unknown",night:"false"}),{status:"unresolved",reason:"target-domain"});
  }
});
