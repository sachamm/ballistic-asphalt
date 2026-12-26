// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 81 and 85-86, with Sacha's ruling of 2026-12-25: a fireproof cooler or
// safe takes an incendiary round as fireproof armor does, one point less. The fixture's die always shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {damageLayers} from "../module/rules/combat.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("a box loses the round's points before its own damage points, and passes on only what it could not take",()=>{
  const box=(value,less)=>[[{id:"item:box",value,...(less?{fireproofLess:less}:{})}]];
  assert.deepEqual(damageLayers(5,box(20,1)),{changes:[{id:"item:box",value:16}],events:[{id:"item:box",loss:4}],remaining:0});
  assert.deepEqual(damageLayers(5,box(20,0)).changes,[{id:"item:box",value:15}]);
  assert.deepEqual(damageLayers(1,box(20,2)),{changes:[{id:"item:box",value:20}],events:[{id:"item:box",loss:0}],remaining:0},"never below nothing");
  assert.deepEqual(damageLayers(8,box(3,2)).remaining,3,"6 reach the box, 3 go on");
});

async function shootBox(round,{armorType="plastic",front=0}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:round});const gun=a.items.at(-1);
  await command("preset",b,{preset:"largeSafe"});const safe=b.items.at(-1);safe.system.location="cargo";
  await command("build",a);await command("start");
  b.system.design.armorType=armorType;b.system.armor.front.value=front;
  const report=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  const queued=Number(/(\d+) damage queued/.exec(report)[1]);
  await phases(5);
  return {queued,safe:30-safe.system.durability.value,b};
}

// The shot goes in through the front: the driver (3 DP) is reached first, and what is left reaches the safe.
test("an incendiary shell does a point less to a safe than a plain shell; a plain shell does full damage",async()=>{
  const plain=await shootBox("cannon");
  assert.deepEqual([plain.queued,plain.safe],[9,6]);
  resetGameplay();
  const hot=await shootBox("cannonIncendiary");
  assert.deepEqual([hot.queued,hot.safe],[9,5]);
});

test("the point is lost once: at fireproof armor if any is left on that side, otherwise at the box",async()=>{
  const atArmor=await shootBox("cannonIncendiary",{armorType:"fireproof",front:1});
  assert.deepEqual([atArmor.queued,atArmor.safe,atArmor.b.system.armor.front.value],[9,4,0],"8 reach the armor, 7 go in, 3 to the driver, 4 to the safe");
  resetGameplay();
  const gone=await shootBox("cannonIncendiary",{armorType:"fireproof",front:0});
  assert.deepEqual([gone.queued,gone.safe],[9,5],"no armor left on that side: the box takes the point off");
  resetGameplay();
  const plastic=await shootBox("cannonIncendiary",{front:1});
  assert.deepEqual([plastic.queued,plastic.safe,plastic.b.system.armor.front.value],[9,4,0],"plastic armor takes full damage; the box takes the point off");
});
