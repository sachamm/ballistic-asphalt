// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalLoad,personalClip} from "../module/rules/personal-equipment.mjs";
import {attachedRifle,bladeAvailable,bladeTargetAllowed,bladeSkillModifier,bladeDamage} from "../module/rules/personal-blades.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("attached bayonets add no GE and inherit packed-rifle availability",()=>{
  const rifle={id:"rifle",...structuredClone(PERSONAL_PRESETS.rifle)},blade={id:"blade",...structuredClone(PERSONAL_PRESETS.blade)};
  assert.equal(personalLoad([rifle,blade]),3);blade.system.attachedTo=rifle.id;assert.equal(personalLoad([rifle,blade]),2);assert.equal(bladeAvailable(blade,[rifle,blade]),true);
  rifle.system.storedIn="pack";assert.equal(bladeAvailable(blade,[rifle,blade]),false);
  blade.system.attachedTo="missing";assert.throws(()=>personalLoad([blade]),/invalid bayonet/);
  assert.throws(()=>personalClip("blade"),/does not use ammunition/);
});
test("bayonet attachment rejects duplicate bayonets, grouped stacks, and separately stored blades",()=>{
  const rifle={id:"rifle",...structuredClone(PERSONAL_PRESETS.rifle)};
  const first={id:"blade1",...structuredClone(PERSONAL_PRESETS.blade)},second={id:"blade2",...structuredClone(PERSONAL_PRESETS.blade)};
  first.system.attachedTo=rifle.id;second.system.attachedTo=rifle.id;
  assert.throws(()=>attachedRifle(first,[rifle,first,second]),/invalid bayonet/);
  assert.throws(()=>personalLoad([rifle,first,second]),/invalid bayonet/);
  second.system.attachedTo="";
  first.system.quantity=2;assert.throws(()=>attachedRifle(first,[rifle,first]),/invalid bayonet/);
  first.system.quantity=1;rifle.system.quantity=2;assert.throws(()=>attachedRifle(first,[rifle,first]),/invalid bayonet/);
  rifle.system.quantity=1;first.system.storedIn="pack";assert.throws(()=>attachedRifle(first,[rifle,first]),/invalid bayonet/);
});
test("blade attacks target pedestrians only, combine Handgunner and Martial Arts, and enforce minimum damage",()=>{
  assert.equal(bladeTargetAllowed("pedestrian"),true);
  assert.equal(bladeTargetAllowed("vehicle"),false);
  assert.throws(()=>bladeTargetAllowed("building"),/blade target/);
  assert.deepEqual(bladeSkillModifier({health:{value:3},campaign:{skills:[]}}),{martialToHit:0,handgunner:-2,woundPenalty:0,total:-2});
  assert.deepEqual(bladeSkillModifier({health:{value:2},campaign:{skills:[{key:"handgunner",level:1},{key:"martialArts",level:4}]}}),{martialToHit:2,handgunner:1,woundPenalty:-2,total:1});
  assert.deepEqual(bladeSkillModifier({health:{value:2},campaign:{skills:[{key:"handgunner",level:1},{key:"martialArts",level:4}]}},{includeWound:false}),{martialToHit:2,handgunner:1,woundPenalty:0,total:3});
  assert.equal(bladeDamage(1),1);
  assert.equal(bladeDamage(3),1);
  assert.equal(bladeDamage(6),4);
  assert.equal(bladeDamage(4,{martialDamage:1,armorSpikes:true}),4);
});
