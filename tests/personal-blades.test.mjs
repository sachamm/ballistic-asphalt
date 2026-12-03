// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalLoad,personalClip} from "../module/rules/personal-equipment.mjs";
import {bladeAvailable} from "../module/rules/personal-blades.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
test("attached bayonets add no GE and inherit packed-rifle availability",()=>{
  const rifle={id:"rifle",...structuredClone(PERSONAL_PRESETS.rifle)},blade={id:"blade",...structuredClone(PERSONAL_PRESETS.blade)};
  assert.equal(personalLoad([rifle,blade]),3);blade.system.attachedTo=rifle.id;assert.equal(personalLoad([rifle,blade]),2);assert.equal(bladeAvailable(blade,[rifle,blade]),true);
  rifle.system.storedIn="pack";assert.equal(bladeAvailable(blade,[rifle,blade]),false);
  blade.system.attachedTo="missing";assert.throws(()=>personalLoad([blade]),/invalid bayonet/);
  assert.throws(()=>personalClip("blade"),/does not use ammunition/);
});
