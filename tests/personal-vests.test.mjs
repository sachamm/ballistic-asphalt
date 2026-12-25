// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalLoad,personalClip} from "../module/rules/personal-equipment.mjs";
import {storageMove} from "../module/rules/personal-storage.mjs";
import {mechanicToolChoice} from "../module/rules/personal-tools.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalInterception,armoredVestCompatible} from "../module/rules/personal-vests.mjs";
const item=(key,id,storedIn="")=>{const entry={id,...structuredClone(PERSONAL_PRESETS[key])};entry.system.storedIn=storedIn;return entry;};
test("worn vests use fixed three GE, separate typed slots, and do not expose stored tools",()=>{
  const vest=item("vest","vest");vest.system.wearMode="worn";
  const pistol=item("heavyPistol","pistol","vest"),tools=item("miniTools","tools","vest"),knife=item("blade","knife","vest");
  const clip={id:"clip",...personalClip("heavyAntiVehicleRifle","extended")};clip.system.storedIn="vest";clip.system.quantity=2;
  assert.equal(personalLoad([vest,pistol,tools,knife,clip]),3);assert.equal(mechanicToolChoice([tools],"improvised"),"improvised");
  clip.system.quantity=3;assert.throws(()=>personalLoad([vest,pistol,clip]),/room for 2 magazine/);clip.system.quantity=2;
  const second=item("lightPistol","second","vest");assert.throws(()=>personalLoad([vest,pistol,second]),/room for 1 pistol/);
  const rifle=item("rifle","rifle","vest");assert.throws(()=>personalLoad([vest,rifle]),/invalid backpack or vest/);
  vest.system.wearMode="carried";assert.equal(personalLoad([vest,pistol]),6);assert.throws(()=>storageMove([vest,pistol],pistol.id,""),/Wear the vest/);
});
test("armored vest interception follows the actual die and the remaining hit after an outer kit",()=>{
  assert.deepEqual(personalInterception({amount:7,kitDP:2,kitDie:1,vestDP:3,vestDie:4}),{kit:2,jacket:0,vest:3,total:5});
  assert.deepEqual(personalInterception({amount:1,kitDP:2,kitDie:1,vestDP:3,vestDie:1}),{kit:1,jacket:0,vest:0,total:1});
  assert.equal(personalInterception({amount:7,vestDP:3,vestDie:5}).total,0);
  assert.equal(armoredVestCompatible({bodyArmorType:"standard"}),true);
  for(const bodyArmorType of ["improved","impact","blendedImproved"])assert.equal(armoredVestCompatible({bodyArmorType}),false);
});
