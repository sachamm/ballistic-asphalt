// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {BRAKING_ROWS} from "./fixtures/classic-2014-braking.mjs";
import {braking,changeSpeed} from "../module/rules/movement.mjs";
test("source deceleration difficulties and tire expressions match all printed amounts and normal braking",()=>{
  for(const [difference,difficulty,tireDamage]of BRAKING_ROWS) {
    assert.deepEqual(braking(difference),{difficulty,tireDamage});
    for(const sign of [-1,1])assert.deepEqual(changeSpeed({speed:60*sign,target:(60-difference)*sign,acceleration:5,topSpeed:300,previousDirection:sign}),{speed:(60-difference)*sign,changed:true,difficulty,tireDamage});
  }
  assert.throws(()=>braking(50),/Deceleration/);
});
