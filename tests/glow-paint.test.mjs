// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 80: glow paint for the paint dispenser (#27 step 3).
// Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect,fieldLoad} from "../module/rules/hazards.mjs";
import {glowNight,searchlightVisibility} from "../module/rules/searchlights.mjs";
import {searchlightConditions} from "../module/services/searchlights.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command,roadDrawing,gun} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the dispenser loaded with glow paint costs four times as much a shot and weighs the same",()=>{
  const preset=PRESETS.paintGlowPaint,data=preset.system,base=PRESETS.paint.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:80});
  assert.deepEqual([base.ammoCost,base.ammoWeight],[10,2]);
  assert.deepEqual([data.kind,data.fieldLoad,data.ammoCost,data.ammoWeight,data.cost,data.weight,data.ammunition.max],["paint","glow",40,2,base.cost,base.weight,base.ammunition.max]);
});

test("glow paint cuts the night entry to -1, and to nothing for a firer with night optics",()=>{
  assert.deepEqual([glowNight(-3),glowNight(-1),glowNight(0)],[-1,0,0]);
  assert.equal(searchlightVisibility({night:-3,glowing:true}).night,-1);
  assert.equal(searchlightVisibility({night:-1,glowing:true}).night,0);
  assert.equal(searchlightVisibility({night:-3}).night,-3);
  assert.equal(searchlightVisibility({night:-3,glowing:true,tracked:true}).night,0,"a searchlight on the target still removes it all");
  assert.equal(searchlightVisibility({night:0,glowing:true}).night,0,"nothing to gain in daylight");
});

test("a glow paint cloud coats like paint and also marks the vehicle; plain paint does not mark it",()=>{
  assert.equal(fieldLoad("paint","glow"),"glow");assert.equal(fieldLoad("smoke","glow"),"");
  const glow=zoneEffect("paint",{load:"glow"}),plain=zoneEffect("paint");
  assert.deepEqual([glow.painted,glow.glowing,plain.painted,plain.glowing],[true,true,true,false]);
  const {glowing:_g,...rest}=glow,{glowing:_p,...same}=plain;assert.deepEqual(rest,same);
});

// A gun car fires at night on a car that has just driven through a paint cloud.
async function nightShot(load) {
  const p=driver("Gunner"),q=driver("Runner"),a=vehicle("Gun car",p),b=vehicle("Runner car",q);
  game.actors.push(p,q,a,b);token(a,0,900,0);const u=token(b,0,400,0);canvas.scene=scene;
  await gun(a);const weapon=a.items.at(-1);
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"paint",checked:[],...(load?{load}:{})}}}});
  await command("setNightCombat",null,{enabled:true});await command("start");
  b.system.speed=10;const moved=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});b.system.speed=0;
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:u.uuid});
  return {a,b,moved,total:Number(/total (-?\d+) vs/.exec(report)[1]),state:saved};
}

test("at night a car coated in glow paint is fired on at -1 where a plainly painted one is fired on at -3",async()=>{
  const plain=await nightShot("");
  assert.match(plain.moved,/paint coating recorded/);assert.equal(plain.b.system.turnState.glowing,undefined);
  assert.equal(searchlightConditions(plain.state,{night:-3,targetActorUuid:plain.b.uuid}).night,-3);
  resetGameplay();
  const glow=await nightShot("glow");
  assert.match(glow.moved,/glow paint coating recorded/);assert.equal(glow.b.system.turnState.glowing,true);
  assert.equal(glow.b.system.turnState.paintedUntil,plain.b.system.turnState.paintedUntil,"it still coats as paint does");
  assert.equal(glow.total-plain.total,2);
  assert.deepEqual([searchlightConditions(glow.state,{night:-3,targetActorUuid:glow.b.uuid}).night,searchlightConditions(glow.state,{night:-1,targetActorUuid:glow.b.uuid}).night],[-1,0]);
  assert.equal(searchlightConditions(glow.state,{night:-3,targetActorUuid:glow.a.uuid}).night,-3,"only the coated car is easier to see");
  assert.equal(searchlightConditions({...glow.state,nightCombat:false},{night:0,targetActorUuid:glow.b.uuid}).night,0);
  // The mark lasts the encounter: the next one starts without it.
  await command("end");await command("start");
  assert.equal(glow.b.system.turnState.glowing,undefined);
});

test("the dispenser puts its glow load on the cloud it drops",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"paintGlowPaint"});const item=a.items.at(-1);
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const flag=scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard");
  assert.deepEqual([flag.kind,flag.load],["paint","glow"]);
});
