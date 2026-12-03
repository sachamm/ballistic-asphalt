// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalDamage,personalGunnery,personalLoad,personalClip} from "../module/rules/personal-equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("personal damage preserves minimum injury, full tire effects and explicit vehicle profiles",()=>{
  assert.equal(personalDamage(0),1);assert.equal(personalDamage(3,{target:"tire"}),3);
  assert.equal(personalDamage(3,{target:"vehicle"}),0);assert.equal(personalDamage(3,{target:"vehicle",pointBlankStationary:true}),1);
  assert.equal(personalDamage(5,{target:"vehicle",vehicleEffect:"half"}),2);assert.equal(personalDamage(5,{target:"vehicle",vehicleEffect:"full"}),5);
});
test("personal spare pricing and bulk distinguish extended clips, automatic carbines and shells",()=>{
  const standard=personalClip("heavyPistol"),extended=personalClip("heavyPistol","extended"),smg=personalClip("smg","extended"),shell=personalClip("bazooka");
  assert.equal(standard.system.cost,58);assert.equal(standard.system.ge,0.5);assert.equal(standard.system.ammunition.max,8);
  assert.equal(extended.system.cost,96);assert.equal(extended.system.ge,1);assert.equal(extended.system.ammunition.max,16);
  assert.equal(smg.system.cost,320);assert.equal(smg.system.ge,2);assert.equal(shell.system.cost,50);assert.equal(shell.system.ge,1);
  assert.throws(()=>personalClip("shotgun","extended"),/no extended/);assert.throws(()=>personalClip("lightAntiTank"),/disposable/);
});
test("personal gunnery uses its own untrained and wounded penalties",()=>{
  assert.equal(personalGunnery({health:{value:3}}),-2);assert.equal(personalGunnery({health:{value:2}}),-4);
  assert.equal(personalGunnery({health:{value:3},campaign:{skills:[{key:"handgunner",level:2}]}}),2);
  assert.equal(personalLoad([PERSONAL_PRESETS.smg,PERSONAL_PRESETS.heavyAntiVehicleRifle]),6);
});
