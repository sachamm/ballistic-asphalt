// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {fireSuitExposure} from "../module/rules/fire-suits.mjs";
test("fire suits prevent thirty turns, then allow one point per ten additional exposed turns",()=>{
  assert.deepEqual(fireSuitExposure(0),{turns:1,damage:0});assert.deepEqual(fireSuitExposure(29),{turns:30,damage:0});
  assert.deepEqual(fireSuitExposure(30),{turns:31,damage:0});assert.deepEqual(fireSuitExposure(39),{turns:40,damage:1});assert.deepEqual(fireSuitExposure(40),{turns:41,damage:0});assert.deepEqual(fireSuitExposure(49),{turns:50,damage:1});
});
