// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {CRASH_ONE,CRASH_TWO,CRASH_TOTAL_CASES} from "./fixtures/classic-2014-crash.mjs";
import {crashResult,isPlainSkid} from "../module/rules/handling.mjs";
import {SKID_DIRECTION_ORACLE,PLAIN_SKID_CASES} from "./fixtures/classic-2014-skid-direction.mjs";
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
    // P15 turning-key angles; complete pose/pivot/grid geometry remains separate.
    // Correct classification must select the minor angle for totals 9–10.
    assert.equal(result.angle,row.rearSquares*15,`table two total ${total}`);
  }
});
test("source crash modifier arithmetic keeps effective difficulty and signed skill contributions",()=>{
  for(const [dice,speed,difficulty,skill,modifier,total]of CRASH_TOTAL_CASES)for(const table of [1,2])assert.equal(crashResult({table,dice,speed,difficulty,skill,modifier}).total,total);
});

test("source plain-skid cases isolate the no-direction-selector domain",()=>{
  assert.equal(SKID_DIRECTION_ORACLE.review.status,"bounded-plain-skid-selector-approved");
  for(const sample of PLAIN_SKID_CASES){const crash=crashResult({table:1,dice:sample.dice[0]+sample.dice[1],speed:90,difficulty:1,skill:0});assert.equal(crash.total,sample.total);assert.equal(crash.distance,sample.distance);assert.equal(isPlainSkid(crash),true);}
  // This boundary preserves existing policy, without certifying other directions.
  for(const crash of [{kind:"skid",fishtail:15},{kind:"fishtail"},{kind:"spin"},{kind:"roll"},{kind:"vault"}])assert.equal(isPlainSkid(crash),false);
});
