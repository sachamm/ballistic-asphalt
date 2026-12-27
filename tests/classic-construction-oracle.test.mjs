// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {BODIES,TIRES,construction,performance} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {ARMOR} from "../module/rules/armor-types.mjs";
import {CAR_BODY_ROWS,CAR_POWER_ROWS,CAR_TIRE_ROWS,CAR_ARMOR_FACTORS,BASE_CAR,CHASSIS_CASES,SUSPENSION_CASES,TIRE_OPTION_CASES,PERFORMANCE_CASES,LOADED_CASES,CARGO_SPARE_CASE} from "./fixtures/classic-2014-construction.mjs";
test("source car body, electric unit, ordinary tire and nonmetal armor numbers match every selected printed row",()=>{
  for(const [expected,actual,count]of [[CAR_BODY_ROWS,BODIES,9],[CAR_POWER_ROWS,PLANTS,6],[CAR_TIRE_ROWS,TIRES,4],[CAR_ARMOR_FACTORS,ARMOR,4]]) {
    assert.equal(Object.keys(expected).length,count);
    for(const [id,row]of Object.entries(expected))assert.deepEqual(actual[id],row,id);
  }
});
test("source chassis load/cost and suspension cost/class use original body relationships",()=>{
  for(const [chassis,cost,maxLoad]of CHASSIS_CASES) {
    const result=construction({...BASE_CAR,chassis});assert.equal(result.cost,cost);assert.equal(result.maxLoad,maxLoad);assert.equal(result.weight,2770);assert.equal(result.usedSpaces,7);
  }
  for(const [body,suspension,cost,handlingClass]of SUSPENSION_CASES) {
    const result=construction({...BASE_CAR,body,suspension});assert.equal(result.cost,cost,`${body}/${suspension}`);assert.equal(result.handlingClass,handlingClass,`${body}/${suspension}`);
  }
});
test("source tire modification order preserves explicit steel/radial/offroad/fireproof totals",()=>{
  for(const [input,tireCost,tireWeight,tireDP,handlingClass]of TIRE_OPTION_CASES) {
    const result=construction({...BASE_CAR,...input});
    assert.deepEqual([result.tireCost,result.tireWeight,result.tireDP,result.handlingClass],[tireCost,tireWeight,tireDP,handlingClass]);
  }
});
test("source acceleration thresholds and downward speed rounding match exact-rational boundary cases",()=>{
  for(const [power,weight,acceleration,topSpeed]of PERFORMANCE_CASES) {
    const result=performance(power,weight);assert.equal(result.acceleration,acceleration,`${power}/${weight}`);
    if(topSpeed!==null)assert.equal(result.topSpeed,topSpeed,`${power}/${weight}`);
  }
});
for(const {id,input,expected}of LOADED_CASES)test(`source-derived loaded design: ${id}`,()=>{
  const result=construction({...BASE_CAR,...input});
  for(const [field,value]of Object.entries(expected))assert.equal(result[field],value,`${id}: ${field}; errors ${result.errors}`);
});
test("a cargo spare's extra magazine occupies cargo rather than an installed interior space",()=>{
  const result=construction(CARGO_SPARE_CASE.input);
  for(const [field,value]of Object.entries(CARGO_SPARE_CASE.expected))assert.equal(result[field],value,`${field}; errors ${result.errors}`);
});
test("pickup handling threshold is strictly above5500 pounds",()=>{
  for(const [weight,handlingClass]of [[2230,1],[2231,0]]) {
    const result=construction({...BASE_CAR,body:"pickup",items:[{type:"component",system:{kind:"cargo",location:"cargo",weight,spaces:1,cost:0}}]});
    assert.equal(result.weight,weight+3270);assert.equal(result.handlingClass,handlingClass);
  }
});
