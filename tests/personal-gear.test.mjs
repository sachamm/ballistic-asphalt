// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {portableKitBulk} from "../module/rules/personal-gear.mjs";
import {medicalEquipmentBonus} from "../module/rules/personal-tools.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("portable kit bulk distinguishes carried and worn modes and medical bonuses do not stack",()=>{
  assert.equal(portableKitBulk("worn"),3);assert.equal(portableKitBulk("carried"),5);
  assert.equal(medicalEquipmentBonus([PERSONAL_PRESETS.portableMedikit]),1);assert.equal(medicalEquipmentBonus([PERSONAL_PRESETS.portableMedikit,PERSONAL_PRESETS.medikit]),2);
});
