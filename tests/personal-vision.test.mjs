// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalVision,visionConflict} from "../module/rules/personal-vision.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("night optics reduce the night penalty, paint removes that benefit and protection does not stack",()=>{
  const combo={id:"combo",...structuredClone(PERSONAL_PRESETS.nightMask)};combo.system.wearMode="worn";
  const person={system:{bodyArmor:{value:0}},items:[combo]};
  assert.deepEqual(personalVision(person,{night:true}),{night:-1,paint:0,gasProtected:true});
  combo.system.painted=true;assert.deepEqual(personalVision(person,{night:true}),{night:-3,paint:-2,gasProtected:true});
  assert.deepEqual(personalVision(person,{night:true,automatic:true}),{night:-3,paint:0,gasProtected:false});
  assert.equal(visionConflict(person,PERSONAL_PRESETS.gasMask),true);combo.system.wearMode="carried";
  assert.deepEqual(personalVision(person,{night:true}),{night:-3,paint:0,gasProtected:false});
  person.system.bodyArmorType="improved";person.system.bodyArmor.value=1;assert.equal(personalVision(person).gasProtected,true);
  person.system.bodyArmorType="impact";assert.equal(personalVision(person).gasProtected,false);
});
