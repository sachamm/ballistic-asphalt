// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {roadConditions,conditionDifficulty,terrainHandling,terrainCrashModifier,offroadWearChecks,offroadWearEffect} from "../module/rules/conditions.mjs";
import {crashResult} from "../module/rules/handling.mjs";

test("road conditions distinguish maneuvers from hazards and never penalize straight travel",()=>{
  assert.deepEqual(roadConditions(),{surface:"paved",weather:"dry",bank:"flat"});
  assert.equal(conditionDifficulty({surface:"offroad"},{kind:"bend",angle:15}),1);
  assert.equal(conditionDifficulty({surface:"offroad"}),0);
  assert.equal(conditionDifficulty({surface:"gravel",weather:"heavyRain"}),3);
  assert.equal(conditionDifficulty({weather:"lightSnow"}),2);
  assert.equal(conditionDifficulty({weather:"heavySnow"}),3);
  assert.equal(conditionDifficulty({weather:"ice"}),4);
  assert.equal(conditionDifficulty({surface:"offroad",weather:"ice"},{kind:"straight"}),0);
  assert.throws(()=>roadConditions({weather:"invented"}),/weather/);
});

test("banking favors inward bends and outward drifts, with a distinct steep-curve modifier",()=>{
  assert.equal(conditionDifficulty({bank:"left"},{kind:"bend",angle:-30}),-1);
  assert.equal(conditionDifficulty({bank:"left"},{kind:"swerve",angle:30}),1);
  assert.equal(conditionDifficulty({bank:"left"},{kind:"drift",drift:-0.25}),1);
  assert.equal(conditionDifficulty({bank:"left"},{kind:"drift",drift:0.25}),-1);
  assert.equal(conditionDifficulty({bank:"steepRight"},{kind:"bend",angle:15}),-2);
  assert.equal(conditionDifficulty({bank:"steepRight"},{kind:"drift",drift:0.25}),2);
  assert.equal(conditionDifficulty({bank:"steepLeft"}),0);
});

test("off-road handling separates body, suspension and tire effects",()=>{
  for(const [body,penalty]of [["midsize",-3],["cycleLight",-2],["trikeHeavy",-1]])assert.equal(terrainHandling({body},{surface:"offroad"}),penalty);
  assert.equal(terrainHandling({body:"midsize",suspension:"offroad"},{surface:"offroad"}),0);
  assert.equal(terrainHandling({body:"midsize",radial:true},{surface:"offroad"}),-4);
  assert.equal(terrainHandling({body:"midsize",offroad:true},{surface:"offroad"}),-2);
  assert.equal(terrainHandling({body:"midsize",offroad:true},{}),0);
  assert.equal(terrainHandling({body:"trikeLight",reversed:true,suspension:"heavy",radial:true},{surface:"offroad"}),-1);
  const base={dice:10,speed:60,difficulty:3};
  assert.equal(crashResult({...base,modifier:terrainCrashModifier({surface:"offroad"})}).total,crashResult(base).total-3);
});

test("off-road wear frequency uses strict speed boundaries and distinct equipment exemptions",()=>{
  const design={body:"midsize",tire:"resistant"},road={surface:"offroad"};
  assert.deepEqual([0,10,12.5,30,32.5,50,52.5].map(speed=>offroadWearChecks(design,road,speed)),[0,0,1,1,2,2,3]);
  assert.equal(offroadWearChecks(design,{},100),0);
  assert.equal(offroadWearChecks({...design,offroad:true},road,100),0);
  assert.equal(offroadWearChecks({...design,body:"cycleLight"},road,100),0);
  assert.equal(offroadWearEffect(design,2),"underbody");assert.equal(offroadWearEffect(design,3),"underbody");
  assert.equal(offroadWearEffect(design,4),"tire");assert.equal(offroadWearEffect(design,5),"tire");
  assert.equal(offroadWearEffect(design,6),null);
  assert.equal(offroadWearEffect({...design,suspension:"offroad"},2),null);
  assert.equal(offroadWearEffect({...design,suspension:"offroad"},4),"tire");
  assert.equal(offroadWearEffect({...design,tire:"solid"},2),"underbody");
  assert.equal(offroadWearEffect({...design,tire:"solid"},4),null);
  assert.equal(offroadWearEffect({...design,offroad:true},2),null);
});
