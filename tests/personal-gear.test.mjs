// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {portableKitBulk,portableKitChange,validatePortableKits,PORTABLE_KIT_CHANGE_PHASES} from "../module/rules/personal-gear.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {medicalEquipmentBonus} from "../module/rules/personal-tools.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("portable kit bulk distinguishes carried and worn modes and medical bonuses do not stack",()=>{
  assert.equal(portableKitBulk("worn"),3);assert.equal(portableKitBulk("carried"),5);
  assert.equal(medicalEquipmentBonus([PERSONAL_PRESETS.portableMedikit]),1);assert.equal(medicalEquipmentBonus([PERSONAL_PRESETS.portableMedikit,PERSONAL_PRESETS.medikit]),2);
});
test("portable kit mode changes enforce single worn kit, durability on donning, and authoritative bulk",()=>{
  const kit={id:"kit1",...structuredClone(PERSONAL_PRESETS.portableMedikit)};
  const wornPlan=portableKitChange([kit],kit.id,"worn");
  assert.equal(wornPlan.ge,3);assert.equal(wornPlan.phases,PORTABLE_KIT_CHANGE_PHASES);assert.equal(personalLoad(wornPlan.proposed),3);
  const staleWorn={id:"kit1",...structuredClone(PERSONAL_PRESETS.portableMedikit),system:{...structuredClone(PERSONAL_PRESETS.portableMedikit.system),wearMode:"worn",ge:5}};
  assert.equal(personalLoad([staleWorn]),3);
  const destroyed={id:"kit2",...structuredClone(PERSONAL_PRESETS.portableMedikit)};destroyed.system.durability.value=0;
  assert.throws(()=>portableKitChange([destroyed],destroyed.id,"worn"),/available individual portable medical kit/);
  destroyed.system.wearMode="worn";destroyed.system.ge=3;
  assert.equal(portableKitChange([destroyed],destroyed.id,"carried").ge,5);
  const second={id:"kit3",...structuredClone(PERSONAL_PRESETS.portableMedikit)};
  assert.throws(()=>portableKitChange([destroyed,second],second.id,"worn"),/one worn portable medical kit/);
  second.system.wearMode="worn";assert.throws(()=>validatePortableKits([destroyed,second]),/one worn portable medical kit/);
  const stacked={id:"kit4",...structuredClone(PERSONAL_PRESETS.portableMedikit)};stacked.system.quantity=2;
  assert.throws(()=>personalLoad([stacked]),/individual equipment records/);
});
