// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {grenadeBlastDamage,GRENADE_BLASTS} from "../module/rules/grenade-payloads.mjs";
test("specific grenade payload profiles preserve distinct pedestrian, vehicle and tire effects",()=>{
  assert.equal(GRENADE_BLASTS.fragmentation.personRadius,2);assert.equal(GRENADE_BLASTS.fragmentation.vehicleRadius,0.5);
  assert.equal(grenadeBlastDamage("fragmentation",5,"vehicle"),5);assert.equal(grenadeBlastDamage("fragmentation",5,"tire"),2);
  assert.equal(grenadeBlastDamage("needles",5,"person"),5);assert.equal(grenadeBlastDamage("needles",5,"vehicle"),0);assert.equal(grenadeBlastDamage("needles",5,"tire"),0);
  assert.equal(grenadeBlastDamage("thermal",5,"tire"),5);assert.equal(grenadeBlastDamage("smokeFire",5,"person"),5);assert.equal(grenadeBlastDamage("smokeFire",5,"vehicle"),2);
});
