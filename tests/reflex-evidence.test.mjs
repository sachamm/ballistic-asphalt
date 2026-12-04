// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {reflexEvidence} from "../module/sheets/reflex-evidence.mjs";
test("legacy handling bonuses are shown without manufacturing historical reflex totals",()=>{
  const system={reflex:1,turnState:{}},before=structuredClone(system);assert.equal(reflexEvidence(system),"Reflex roll not recorded; existing handling bonus 1.");assert.deepEqual(system,before);
});
test("recorded dice, no-roll and unsupported details have distinct readable evidence",()=>{
  const check={version:1,status:"rolled",formula:"1d6",dice:[4],die:4,modifier:1,total:5,handlingBonus:1},system={reflex:1,turnState:{reflexCheck:check}};
  assert.equal(reflexEvidence(system),"Last reflex roll: 1d6 [4], modifier 1, total 5; handling bonus 1.");
  assert.match(reflexEvidence({turnState:{reflexCheck:{version:1,status:"not-rolled",reason:"driver-unavailable"}}}),/^No reflex roll:/);
  for(const invalid of [{...check,version:2},{...check,dice:[]},{...check,die:0},{...check,total:Infinity},{...check,modifier:"<script>"},{...check,total:99},{...check,handlingBonus:42},{...check,skillModifier:2,personalPenalty:0},{...check,skillModifier:1}])assert.match(reflexEvidence({turnState:{reflexCheck:invalid}}),/cannot be read/);
});
