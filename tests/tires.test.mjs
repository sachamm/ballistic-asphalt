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
test("tire-only losses are counted by position and do not repeat on already bare rims",()=>{
  const before=[{corner:"front-left",value:0},{corner:"front-right",value:9}],after=before.map(tire=>({...tire,value:0}));
  assert.equal(tireCondition(after).penalty,4);assert.equal(tireLossEvents(before,after).classChange,-2);
  assert.equal(tireLossEvents(after,after).hazards.length,0);
  assert.throws(()=>tireLossEvents(before,[]),/positions/);
  assert.equal(recoverHandling({handling:-6,handlingClass:-7}),-6);
});
