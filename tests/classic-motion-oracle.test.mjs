// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {MOTION_ORACLE,MOTION_ROWS} from "./fixtures/classic-2014-motion.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {ramDice} from "../module/rules/collision.mjs";
test("source-derived candidate compares every printed motion/ram row separately from alpha characterization",()=>{
  assert.equal(MOTION_ORACLE.review.status,"printed-rows-approved");assert(MOTION_ORACLE.review.independentChecker);
  assert.equal(MOTION_ROWS.length,61);
  for(const [index,row]of MOTION_ROWS.entries()) {
    const [speed,...values]=row;assert.equal(speed,index*5);
    assert.deepEqual(movementSchedule(speed),values.slice(0,5),`printed motion row ${speed}`);
    assert.deepEqual(ramDice(speed),{count:values[5],modifier:values[6]},`printed ram row ${speed}`);
  }
});
test("quarter-inch motion replaces the explicit half-entry at the intermediate speed",()=>{
  for(let index=0;index<MOTION_ROWS.length-1;index+=2) {
    const lower=MOTION_ROWS[index],upper=MOTION_ROWS[index+1],speed=lower[0]+2.5;
    const expected=lower.slice(1,6).map((value,phase)=>(value+upper[phase+1])/2);
    assert.deepEqual(movementSchedule(speed),expected,`intermediate ${speed}`);
  }
});
test("remaining intermediate speeds retain an explicit interpolation interpretation, not source certification",()=>{
  assert.equal(MOTION_ORACLE.interpretations[0].status,"source-clarification-open");
  for(let index=1;index<MOTION_ROWS.length-1;index+=2) {
    const lower=MOTION_ROWS[index],upper=MOTION_ROWS[index+1],speed=lower[0]+2.5,expected=lower.slice(1,6).map((value,phase)=>(value+upper[phase+1])/2);
    assert.deepEqual(movementSchedule(speed),expected,`interpreted intermediate ${speed}`);
  }
});
test("reverse motion uses the same magnitude clock while direction remains a separate geometric input",()=>{
  for(const [speed,...values]of MOTION_ROWS)assert.deepEqual(movementSchedule(-speed),values.slice(0,5));
  // Powered reverse eligibility, the one-turn stop and cycle pushing are separate
  // procedures; a numerical schedule does not grant those actions.
});
