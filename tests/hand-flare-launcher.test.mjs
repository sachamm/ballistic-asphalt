// SPDX-License-Identifier: GPL-3.0-only
// 2038 Catalog Update (1988), p. 33: the hand flare launcher (#27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {FLARE_RADIUS,FLARE_REACH,flareCoordinate} from "../module/rules/flares.mjs";
import {WEAPON_ACTIONS} from "../module/rules/weapon-use.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {handFlareLauncher} from "../module/services/personal-flare.mjs";
import {sceneFlares,searchlightConditions} from "../module/services/searchlights.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-2038-1988";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
// The fixture's dice always show 3.
beforeEach(resetGameplay);

test("the launcher carries the page's numbers",()=>{
  const preset=PERSONAL_PRESETS.flareLauncher,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:33});
  assert.deepEqual([preset.type,data.kind,data.personal,data.ge,data.cost,data.ammunition,data.ammoCost,data.toHit,data.damage,data.vehicleEffect,data.fireModifier,data.burnDuration,data.flare],
    ["weapon","personalWeapon",true,1,300,{value:5,max:5},10,10,"1d6-2","full",2,0,true]);
  // $350 loaded.
  assert.equal(data.cost+data.ammunition.max*data.ammoCost,350);
  assert.deepEqual([FLARE_RADIUS,FLARE_REACH],[20,15]);
  assert.equal(handFlareLauncher(preset),true);assert.equal(handFlareLauncher(PERSONAL_PRESETS.lightPistol),false);
  assert.ok(WEAPON_ACTIONS.includes("personalFlare"));
});

// A walker at night with the launcher, a car 8 inches ahead and one far off.
async function night({pistol=false}={}) {
  allow();
  const walker=driver("Walker"),q=driver("Near driver"),r=driver("Far driver"),b=vehicle("Near car",q),c=vehicle("Far car",r);
  walker.system.pedestrian={pace:"stationary"};
  game.actors.push(walker,q,r,b,c);
  const foot=token(walker,1000,3000,0),near=token(b,1000,2200,180),far=token(c,1000,100,180);canvas.scene=scene;
  await command("setupPersonal",walker,{preset:"flareLauncher"});const launcher=walker.items.at(-1);
  if(pistol)await command("setupPersonal",walker,{preset:"lightPistol"});
  await command("setNightCombat",null,{enabled:true});await command("start");
  return {walker,foot,near,far,b,launcher,other:pistol?walker.items.at(-1):null};
}

test("a world sells it only when it allows the catalogue",async()=>{
  const person=driver("Buyer");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"flareLauncher"}),/2038 Catalog Update \(1988\), which this world does not allow/);
});

test("fired for light it rolls nothing, spends a flare and the firing action, and lights 20 inches around the point",async()=>{
  const {walker,foot,near,far,launcher}=await night();
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  const x=foot.x/100+0.25,y=foot.y/100-8;
  let report;
  try{report=await command("personalFlare",walker,{itemId:launcher.id,x,y});}finally{globalThis.Roll=BaseRoll;}
  assert.match(report,/flare fired for light at .*; it lights 20 inches around that point for five turns\./);
  assert.deepEqual(rolled,[]);assert.equal(saved.pending.length,0);
  assert.equal(launcher.system.ammunition.value,4);
  assert.equal(walker.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.equal(scene.drawings.length,1);
  assert.deepEqual(sceneFlares(scene).map(record=>[record.x,record.y,record.radius]),[[x,y,20]]);
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night,-1);
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:far.actor.uuid,targetToken:far}).night,-3,"outside the circle");
  // One firing action a turn, for light or at a target.
  await assert.rejects(command("personalFlare",walker,{itemId:launcher.id,x,y}),/already fired this turn/);
  await assert.rejects(command("personalAttack",walker,{itemId:launcher.id,targetUuid:near.uuid,modifier:10}),/already fired this turn/);
});

test("the point must be within 15 inches, the weapon a loaded flare launcher in hand, and the firer its owner",async()=>{
  const {walker,foot,launcher,other}=await night({pistol:true});
  const x=foot.x/100,y=foot.y/100;
  await assert.rejects(command("personalFlare",walker,{itemId:launcher.id,x,y:y-15.5}),/within 15 inches of the firer/);
  await assert.rejects(command("personalFlare",walker,{itemId:launcher.id,x:"near",y}),/Flare X/);
  // An empty or unreadable sheet field is refused, never read as 0.
  assert.deepEqual([flareCoordinate(""),flareCoordinate("  "),flareCoordinate(undefined),flareCoordinate(null),flareCoordinate("10,5")].map(Number.isNaN),[true,true,true,true,true]);
  assert.deepEqual([flareCoordinate("0"),flareCoordinate(" 12.5 "),flareCoordinate(-3)],[0,12.5,-3]);
  await assert.rejects(command("personalFlare",walker,{itemId:launcher.id,x:flareCoordinate(""),y}),/Flare X/);
  assert.equal(other.system.personalProfile,"lightPistol");
  await assert.rejects(command("personalFlare",walker,{itemId:other.id,x,y}),/hand flare launcher/);
  await assert.rejects(command("personalFlare",walker,{itemId:"missing",x,y}),/hand flare launcher/);
  assert.equal(launcher.system.ammunition.value,5);assert.equal(scene.drawings.length,0);
  launcher.system.ammunition.value=0;
  await assert.rejects(command("personalFlare",walker,{itemId:launcher.id,x,y}),/empty/);
});

test("fired at a car it hits on 10 for one die less 2, full damage, and carries its fire modifier",async()=>{
  const {walker,near,b,launcher}=await night();
  const report=await command("personalAttack",walker,{itemId:launcher.id,targetUuid:near.uuid,modifier:10});
  assert.match(report,/vs 10: hit/);
  // A die of 3 less 2, in full against a vehicle.
  const hit=saved.pending[0];
  assert.deepEqual([hit.amount,hit.fireModifier,hit.burnDuration],[1,2,0]);
  const front=b.system.armor.front.value;
  await command("next");
  assert.equal(b.system.armor.front.value,front-1);
  assert.equal(launcher.system.ammunition.value,4);
});
