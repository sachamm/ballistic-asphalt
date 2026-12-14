// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {medicalEquipmentBonus,medicalKitBonusForItem,mechanicToolChoice,mechanicToolCondition} from "../module/rules/personal-tools.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
test("a full medical kit fills the current carrying allowance and grants one non-stacking bonus",()=>{
  assert.equal(personalLoad([PERSONAL_PRESETS.medikit]),6);assert.equal(personalLoad([PERSONAL_PRESETS.medikit],5),5);
  assert.equal(medicalEquipmentBonus([PERSONAL_PRESETS.medikit,PERSONAL_PRESETS.medikit]),2);
  assert.equal(medicalKitBonusForItem(PERSONAL_PRESETS.medikit),2);
  assert.equal(medicalKitBonusForItem(PERSONAL_PRESETS.portableMedikit),1);
  const stored=structuredClone(PERSONAL_PRESETS.portableMedikit);stored.system.storedIn="pack";assert.equal(medicalKitBonusForItem(stored),0);
  const broken=structuredClone(PERSONAL_PRESETS.medikit);broken.system.durability.value=0;assert.equal(medicalEquipmentBonus([broken]),0);assert.equal(medicalKitBonusForItem(broken),0);
});
test("owned working mechanic tools improve improvised access without replacing a better GM-confirmed workshop",()=>{
  assert.equal(mechanicToolChoice([PERSONAL_PRESETS.miniTools],"improvised"),"mini");assert.equal(mechanicToolChoice([PERSONAL_PRESETS.tools],"mini"),"basic");
  assert.equal(mechanicToolChoice([PERSONAL_PRESETS.tools],"garage"),"garage");
  const damaged=structuredClone(PERSONAL_PRESETS.tools);
  assert.equal(mechanicToolCondition(damaged),"intact");
  damaged.system.durability.value=1;assert.equal(mechanicToolCondition(damaged),"caseDamaged");assert.equal(mechanicToolChoice([damaged],"improvised"),"basic");
  damaged.system.durability.value=0;assert.equal(mechanicToolCondition(damaged),"destroyed");assert.equal(mechanicToolChoice([damaged],"improvised"),"improvised");
  const compact=structuredClone(PERSONAL_PRESETS.miniTools);
  assert.equal(mechanicToolCondition(compact),"intact");
  compact.system.durability.value=0;assert.equal(mechanicToolCondition(compact),"destroyed");
  assert.throws(()=>mechanicToolCondition(PERSONAL_PRESETS.medikit),/mechanic tool kit/);
});
