// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {reflexBonus,reflexResult} from "../module/rules/handling.mjs";
import {REFLEX_CASES} from "./fixtures/classic-2014-reflex.mjs";
test("source selected reflex dice and skill adjustments yield the stated handling bonus",()=>{
  for(const [die,skill,total,bonus]of REFLEX_CASES){assert.deepEqual(reflexResult(die,skill),{die,modifier:skill,total,handlingBonus:bonus});assert.equal(reflexBonus(die,skill),bonus,`die ${die}, skill ${skill}`);}
});
