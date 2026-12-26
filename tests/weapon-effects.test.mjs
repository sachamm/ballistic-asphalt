// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
test("matching burst profiles retain their independently verified radii and provenance",()=>{
  for(const [key,radius]of [["miniRocket",0.5],["lightRocket",1],["microLauncher",1],["rocket",2],["variablePod",2],["cannon",2]]) {
    const data=structuredClone(PRESETS[key].system);delete data.burstRadius;data.durability.value=1;data.ammunition.value=0;
    assert.equal(burstSpecification(data).radius,radius);assert.equal(burstSpecification(data).reference.page,34);
  }
  const custom={...PRESETS.rocket.system,cost:201,burstRadius:0};assert.equal(burstSpecification(custom).radius,0);
  assert.deepEqual(burstSpecification({...custom,burstRadius:3}),{radius:3,reference:null});
  assert.deepEqual(burstSpecification(PRESETS.gun.system),{radius:0,reference:null});
});
