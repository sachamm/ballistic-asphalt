// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {tireCondition,tireLossEvents} from "../module/rules/tires.mjs";
import {recoverHandling} from "../module/rules/handling.mjs";

test("one lost tire in a pair is a D2 hazard without the last-tire handling loss",()=>{
  const before=[{corner:"rear-left",value:9},{corner:"rear-left",value:9}],after=[{corner:"rear-left",value:0},{corner:"rear-left",value:9}];
  const result=tireLossEvents(before,after);assert.equal(result.classChange,0);assert.equal(result.handlingLost,false);assert.equal(result.hazards[0].difficulty,2);
  const last=tireLossEvents(after,after.map(tire=>({...tire,value:0})));
  assert.equal(last.classChange,-2);assert.equal(last.handlingLost,true);assert.equal(last.hazards[0].difficulty,6);
});

test("whole wheels have a distinct penalty even after their tires were already lost",()=>{
  const before=[{corner:"front-left",value:0}],after=[{corner:"front-left",value:0,wheelLost:true,missing:true}];
  assert.equal(tireCondition(after).penalty,3);
  const result=tireLossEvents(before,after);assert.equal(result.classChange,-1);assert.equal(result.handlingLost,true);assert.equal(result.hazards[0].difficulty,6);
  assert.equal(result.forcedCrash,false);
});

test("wheel-loss crash thresholds depend on the vehicle family and paired wheels",()=>{
  const car=[{corner:"front-left",value:0,wheelLost:true},{corner:"front-right",value:0,wheelLost:true}];
  assert.equal(tireCondition(car).immobilized,true);
  assert.equal(tireCondition(car.slice(0,1)).immobilized,false);
  assert.equal(tireCondition(car.slice(0,1),{family:"cycle"}).immobilized,true);
  assert.equal(tireCondition(car.slice(0,1),{family:"trike"}).immobilized,true);
  const pair=[{corner:"rear-left",value:0,wheelLost:true},{corner:"rear-left",value:9}];
  assert.equal(tireCondition(pair).penalty,0);assert.deepEqual(tireCondition(pair).lostWheels,[]);
});
test("tire-only losses are counted by position and do not repeat on already bare rims",()=>{
  const before=[{corner:"front-left",value:0},{corner:"front-right",value:9}],after=before.map(tire=>({...tire,value:0}));
  assert.equal(tireCondition(after).penalty,4);assert.equal(tireLossEvents(before,after).classChange,-2);
  assert.equal(tireLossEvents(after,after).hazards.length,0);
  assert.throws(()=>tireLossEvents(before,[]),/positions/);
  assert.equal(recoverHandling({handling:-6,handlingClass:-7}),-6);
});

test("active suspension changes wheel loss to a D6 hazard with a two-point class penalty",()=>{
  const before=[{corner:"front",value:9}],after=[{corner:"front",value:0,wheelLost:true,missing:true}],options={family:"cycle",activeSuspension:true};
  const event=tireLossEvents(before,after,options);
  assert.equal(event.classChange,-2);assert.equal(event.handlingLost,false);assert.equal(event.forcedCrash,false);assert.equal(event.hazards[0].difficulty,6);
  assert.equal(tireCondition(after,options).immobilized,true);
  const bare=[{corner:"front",value:0}];
  assert.equal(tireLossEvents(bare,after,options).classChange,0);
  const tireOnly=tireLossEvents(before,bare,options);assert.equal(tireOnly.handlingLost,true);assert.equal(tireOnly.classChange,-2);
});
