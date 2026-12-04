// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {portableExtinguisherSuccess} from "../module/rules/portable-extinguishers.mjs";
import {PORTABLE_EXTINGUISHER_CASES} from "./fixtures/classic-2014-portable-extinguisher.mjs";

for(const row of PORTABLE_EXTINGUISHER_CASES)test(`selected portable extinguisher source oracle: ${row.fireType}, die ${row.die}`,()=>{
  assert.equal(portableExtinguisherSuccess(row.fireType,row.die),row.success);
});

test("portable extinguisher source oracle admits only explicit categories and valid d6 results",()=>{
  for(const fireType of [undefined,null,"electric","gasoline","diesel",""])assert.throws(()=>portableExtinguisherSuccess(fireType,1),/fire source/);
  for(const die of [undefined,null,0,7,1.5,NaN,"1"])assert.throws(()=>portableExtinguisherSuccess("standard",die),/Die/);
});
