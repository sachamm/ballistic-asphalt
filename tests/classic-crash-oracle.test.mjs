// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {CRASH_ONE,CRASH_TWO,CRASH_TOTAL_CASES} from "./fixtures/classic-2014-crash.mjs";
import {crashResult} from "../module/rules/handling.mjs";
test("source crash table one covers every printed band and selected low/high totals",()=>{
  for(let total=-10;total<=30;total++) {
    const expected=CRASH_ONE.find(row=>row.upper===null||total<=row.upper),result=crashResult({table:1,dice:6,speed:40,difficulty:3,modifier:total-6});
    assert.equal(result.total,total);
    for(const [key,value]of Object.entries(expected))if(key!=="upper")assert.equal(result[key],value,`total ${total}, ${key}`);
  }
});
test("source crash table two retains the printed minor fishtail before a table-one followup",()=>{
  for(const row of CRASH_TWO)for(let total=row.lower;total<=(row.upper??30);total++) {
    const result=crashResult({table:2,dice:6,speed:40,difficulty:3,modifier:total-6});
    assert.equal(result.total,total);assert.equal(result.kind,"fishtail");assert.equal(result.followup,row.followup);assert.equal(result.firePenalty,row.firePenalty);
    // Characterized geometry convention only: 15 degrees per rear-corner square.
    // Correct classification must select the minor convention for totals 9–10.
    assert.equal(result.angle,row.rearSquares*15,`table two total ${total}`);
  }
});
test("source crash modifier arithmetic keeps effective difficulty and signed skill contributions",()=>{
  for(const [dice,speed,difficulty,skill,modifier,total]of CRASH_TOTAL_CASES)for(const table of [1,2])assert.equal(crashResult({table,dice,speed,difficulty,skill,modifier}).total,total);
});
