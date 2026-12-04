// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {tireCondition,tireLossEvents} from "../module/rules/tires.mjs";
import {TIRE_STATES,TIRE_PENALTY_CASES,TIRE_TRANSITION_CASES} from "./fixtures/classic-2014-tire-loss.mjs";
const state=name=>TIRE_STATES[name].map(([corner,value,wheelLost])=>({corner,value,wheelLost,missing:wheelLost}));
for(const c of TIRE_PENALTY_CASES)test(`source paired-corner penalty: ${c.state}, active ${c.active}`,()=>{
  const tires=state(c.state),before=structuredClone(tires);
  assert.equal(tireCondition(tires,{activeSuspension:c.active}).penalty,c.penalty);assert.deepEqual(tires,before);
});
for(const c of TIRE_TRANSITION_CASES)test(`source selected wheel/tire transition: ${c.id}`,()=>{
  const before=state(c.before),after=state(c.after),original={before:structuredClone(before),after:structuredClone(after)},r=tireLossEvents(before,after,{activeSuspension:c.active});
  assert.equal(r.classChange,c.classChange);assert.equal(r.handlingLost,c.handlingLost);assert.deepEqual(r.hazards.map(h=>h.difficulty),c.difficulties);assert.deepEqual({before,after},original);
});
