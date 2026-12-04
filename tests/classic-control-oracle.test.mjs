// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {CONTROL_ROWS} from "./fixtures/classic-2014-control.mjs";
import {controlTarget,controlRequirement,controlCheck,crashModifier} from "../module/rules/handling.mjs";
test("source-derived candidate checks every printed control cell and speed modifier at both band edges",()=>{
  assert.equal(CONTROL_ROWS.length,30);
  for(const [index,[low,high,modifier,targets]]of CONTROL_ROWS.entries()) {
    assert.equal(low,index*10+5);assert.equal(high,low+5);assert.equal(targets.length,14);
    for(const speed of [low,high])for(const sign of [-1,1]) {
      assert.equal(crashModifier(speed*sign),modifier);
      targets.forEach((target,column)=>assert.equal(controlTarget(speed*sign,7-column),target,`speed ${speed*sign}, handling ${7-column}`));
    }
  }
});
test("source control outcomes accept no die for safe/automatic loss and check every actual die for numeric cells",()=>{
  for(const [low,high,,targets]of CONTROL_ROWS)for(const speed of [low,high])for(const [column,target]of targets.entries()) {
    const handling=7-column;
    for(const roll of target===0||target===7?[undefined]:[1,2,3,4,5,6]) {
      const result=controlCheck({speed,handling:handling+1,difficulty:1,roll});
      assert.deepEqual(controlRequirement({speed,handling:handling+1,difficulty:1}),{handling,target,crashModifier:crashModifier(speed)});
      assert.equal(result.handling,handling);assert.equal(result.target,target);assert.equal(result.success,target===0||target<7&&roll>=target);
    }
  }
});
