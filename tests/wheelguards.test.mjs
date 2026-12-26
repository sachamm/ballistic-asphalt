// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {wheelguardConstruction,wheelguardProfile,wheelguardIntercept,wheelguardPair,operationalWheelguardPair} from "../module/rules/wheelguards.mjs";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

test("wheelguard profiles distinguish cycles and the single wheel of a trike",()=>{
  for(const [body,reversed,corner,weight,chance,penalty]of [["midsize",false,"front-left",4,4,1],["cycleHeavy",false,"front",2,5,0],["trikeHeavy",false,"front",2,5,0],["trikeHeavy",false,"rear-left",4,4,0],["trikeHeavy",true,"front-left",4,4,1],["trikeHeavy",true,"rear",2,5,0]]) {
    const design={body,reversed},profile=wheelguardProfile(design,corner);
    assert.equal(profile.weightPerPoint,weight);assert.equal(profile.interception,chance);assert.equal(profile.handlingPenalty,penalty);
    assert.equal(wheelguardIntercept(design,corner,chance),true);assert.equal(wheelguardIntercept(design,corner,chance+1),false);
  }
});

test("guard weight limits use installed plastic and metal, not current damage",()=>{
  const design={body:"midsize",wheels:4,armorType:"plastic"},data={guardCorner:"front-left",armorType:"plastic",guardArmor:{value:0,max:5},guardMetal:{value:0,max:1}};
  const mixed=wheelguardConstruction(design,data);assert.equal(mixed.weight,40);assert.equal(mixed.cost,75);
  assert.throws(()=>wheelguardConstruction(design,{...data,guardArmor:{max:6}}),/40 lb/);
  assert.throws(()=>wheelguardConstruction(design,{...data,armorType:"fireproof"}),/match/);
  assert.throws(()=>wheelguardConstruction(design,{...data,guardCorner:"front"}),/existing/);
  const reflective={...design,armorType:"reflective"};
  assert.throws(()=>wheelguardConstruction(reflective,{...data,armorType:"reflective",guardArmor:{max:10},guardMetal:{max:0}},[1.1,1.1]),/40 lb/);
});

test("construction charges each guard and applies one front HC penalty",()=>{
  const left=structuredClone(PRESETS.wheelguard);left.system.guardCorner="front-left";
  const right=structuredClone(left);right.system.guardCorner="front-right";
  const base=construction({}),guards=construction({items:[left,right]});
  assert.equal(guards.cost-base.cost,100);assert.equal(guards.weight-base.weight,40);assert.equal(guards.usedSpaces,base.usedSpaces);assert.equal(guards.handlingClass,base.handlingClass-1);
  assert(construction({items:[left,left]}).errors.some(error=>error.includes("one wheel guard")));
  const cycle=structuredClone(left);cycle.system.guardCorner="front";
  const cycleBase=construction({body:"cycleHeavy",plant:"cycle4"}),protectedCycle=construction({body:"cycleHeavy",plant:"cycle4",items:[cycle]});
  assert.equal(protectedCycle.weight-cycleBase.weight,10);assert.equal(protectedCycle.handlingClass,cycleBase.handlingClass);
});

test("retractable actuators charge per complete axle pair and reject crossed axles",()=>{
  const guards=["front-left","front-right"].map((corner,index)=>({_id:`g${index}`,type:"component",system:{...structuredClone(PRESETS.wheelguard.system),guardCorner:corner,guardConfigured:true}}));
  const actuator={...structuredClone(PRESETS.guardActuator),system:{...PRESETS.guardActuator.system,guardMembers:["g0","g1"]}};
  const base=construction({items:guards}),pair=construction({items:[...guards,actuator]});
  assert.equal(pair.cost-base.cost,250);assert.equal(pair.weight-base.weight,50);assert.equal(pair.usedSpaces-base.usedSpaces,1);assert.equal(pair.valid,true);
  assert.equal(wheelguardPair(guards,["g0","g1"],{body:"midsize"}).length,2);
  guards[1].system.guardCorner="rear-right";
  assert.throws(()=>wheelguardPair(guards,["g0","g1"],{body:"midsize"}),/one axle/);
  assert.throws(()=>wheelguardPair(guards,["g0","g0"],{body:"midsize"}),/two different/);
  guards[1].system.guardCorner="front-right";
  assert.throws(()=>wheelguardPair(guards,["g0","g1"],{body:"trikeHeavy",reversed:false}),/cannot carry/);
  assert.equal(wheelguardPair(guards,["g0","g1"],{body:"trikeHeavy",reversed:true}).length,2);
  assert.equal(operationalWheelguardPair(guards,actuator,{body:"midsize"}).length,2);
  guards[0].system.durability.value=0;
  assert.throws(()=>operationalWheelguardPair(guards,actuator,{body:"midsize"}),/destroyed wheel guard/);
  guards[0].system.durability.value=1;actuator.system.durability.value=0;
  assert.throws(()=>operationalWheelguardPair(guards,actuator,{body:"midsize"}),/Actuator unavailable/);
});
