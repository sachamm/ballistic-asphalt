// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 81: flare rounds for the twin-die rocket launcher (#27 step 3).
// The fixture's scene is 100 pixels to the inch and its dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {FLARE_RADIUS,FLARE_REACH,FLARE_PHASES,flareRecord,flareBurning,flareLit,flareNight,flareCenter} from "../module/rules/flares.mjs";
import {searchlightVisibility} from "../module/rules/searchlights.mjs";
import {searchlightConditions,grenadeSearchlight,sceneFlares} from "../module/services/searchlights.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the flare round carries the page's numbers and is sold for the twin-die launcher only",()=>{
  const preset=PRESETS.launcherFlare,data=preset.system,base=PRESETS.launcher.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:81});
  assert.deepEqual([data.toHit,data.damage,data.ammoCost,data.ammoWeight,data.fireModifier,data.burnDuration,data.burst,data.burstRadius,data.flare],[10,"1d6-2",20,5,2,0,false,undefined,true]);
  assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition,data.durability],[base.cost,base.weight,base.spaces,base.ammunition,base.durability]);
  assert.deepEqual(AMMUNITION_VARIANTS.flare.weapons,["launcher"]);
  assert.equal(Object.values(PRESETS).filter(entry=>entry.system.flare).length,1);
  assert.deepEqual([...equipmentGateFor("launcherFlare").readyActions],["standardFire"]);
  const weapons=Object.values(PRESETS).filter(entry=>entry.type==="weapon");
  assert.equal(new Set(weapons.map(entry=>weaponType(entry.system))).size,weapons.length);
  assert.equal(auditEquipmentPresets().ok,true);
  assert.equal(searchEquipment("flare").length,0);
  assert.equal(searchEquipment("flare","weapon",{allowed:allowedPublications({[BOOK]:true})}).length,1);
});

test("a flare lights 20 inches around its center for five turns and holds the night entry at -1",()=>{
  assert.deepEqual([FLARE_RADIUS,FLARE_REACH,FLARE_PHASES],[20,15,25]);
  const state={turn:3,phase:2},record=flareRecord({x:30,y:40},state);
  assert.deepEqual(record,{x:30,y:40,radius:20,encounter:state.id??null,expiresPhase:phaseStamp(state)+25});
  assert.equal(flareBurning(record,state),true);
  assert.equal(flareBurning(record,{turn:8,phase:1}),true,"the last phase of its fifth turn");
  assert.equal(flareBurning(record,{turn:8,phase:2}),false);
  assert.equal(flareBurning({x:1,y:1},state),false,"a damaged record lights nothing");
  assert.equal(flareLit([record],{x:30,y:60},state),true,"on the circle's edge");
  assert.equal(flareLit([record],{x:30,y:60.1},state),false);
  assert.equal(flareLit([record],{x:30,y:40},{turn:8,phase:2}),false,"a burnt-out flare lights nothing");
  assert.equal(flareLit([],{x:30,y:40},state),false);
  assert.deepEqual([-3,-2,-1,0].map(flareNight),[-1,-1,-1,0]);
  assert.equal(flareCenter({x:0,y:0},{x:9,y:12}),15);
  assert.throws(()=>flareCenter({x:0,y:0},{x:9,y:12.1}),/within 15 inches of the firer/);
});

test("a flare's light never worsens an entry and gives way to a searchlight",()=>{
  assert.equal(searchlightVisibility({night:-3,flareLit:true}).night,-1);
  assert.equal(searchlightVisibility({night:-1,flareLit:true}).night,-1,"night optics gain nothing more");
  assert.equal(searchlightVisibility({night:-1,flareLit:true,glowing:true}).night,0,"glow paint under a flare keeps its own entry");
  assert.equal(searchlightVisibility({night:-3,flareLit:true,tracked:true}).night,0);
  assert.equal(searchlightVisibility({night:-3}).night,-3);
  assert.equal(searchlightVisibility({night:0,flareLit:true}).night,0);
});

// A launcher car at night, a target car 8 inches ahead of it, and a second target far off to the side.
async function night() {
  allow();
  const p=driver("Gunner"),q=driver("Near driver"),r=driver("Far driver"),a=vehicle("Flare car",p),b=vehicle("Near car",q),c=vehicle("Far car",r);
  game.actors.push(p,q,r,a,b,c);
  const t=token(a,1000,3000,0),near=token(b,1000,2200,180),far=token(c,1000,100,180);canvas.scene=scene;
  await command("preset",a,{preset:"launcherFlare"});const launcher=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const gun=a.items.at(-1);
  await command("build",a);
  await command("setNightCombat",null,{enabled:true});await command("start");
  return {p,a,b,c,t,near,far,launcher,gun,center:{x:(t.x+25)/100,y:(t.y+50)/100}};
}
const nightOf=report=>JSON.parse(/modifiers (\{.*?\})/.exec(report)[1]).visibility;

test("fired at a ground point, a flare rolls nothing and lights the cars within 20 inches of that point",async()=>{
  const {p,a,near,far,launcher,gun,center}=await night();
  const before=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:near.uuid});
  assert.equal(nightOf(before),-3);
  await phases(5);
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  // Centered 8 inches ahead, on the near car; the far car is 21 inches from the center.
  const report=await command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y-8});
  globalThis.Roll=BaseRoll;
  assert.match(report,/flare fired for light at \(10\.25, 22\.5\); it lights 20 inches around that point for five turns\./);
  assert.deepEqual(rolled,[]);assert.equal(saved.pending.length,0);
  assert.equal(launcher.system.ammunition.value,9);
  assert.equal(scene.drawings.length,1);
  const [marker]=[...scene.drawings];
  assert.deepEqual([marker.shape.type,marker.shape.width,marker.shape.height,marker.x+marker.shape.width/2,marker.y+marker.shape.height/2],["e",4000,4000,1025,2250]);
  assert.deepEqual(sceneFlares(scene).map(record=>[record.x,record.y,record.radius]),[[10.25,22.5,20]]);
  // The gunner has fired this turn; the conditions are read as the next shot would read them.
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night,-1);
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:far.actor.uuid,targetToken:far}).night,-3,"outside the circle");
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid}).night,-3,"no counter, no light");
  assert.equal(grenadeSearchlight(saved,{scene,point:{x:10,y:22},night:-3}).night,-1,"a grenade aimed at a lit point");
  assert.equal(grenadeSearchlight(saved,{scene,point:{x:10,y:1},night:-3}).night,-3);
  await phases(5);
  const lit=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:near.uuid});
  assert.equal(nightOf(lit),-1,"the next turn's shot at the lit car");
});

test("the flare burns for five turns and its marker goes with it",async()=>{
  const {p,a,near,launcher,center}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y-8});
  const lit=()=>searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night;
  await phases(24);
  assert.equal(lit(),-1);assert.equal(scene.drawings.length,1,"still burning in the last phase");
  await phases(1);
  assert.equal(lit(),-3);assert.equal(scene.drawings.length,0);
});

test("a center beyond 15 inches is refused before anything is spent, and daylight needs no flare",async()=>{
  const {p,a,near,launcher,center}=await night();
  await assert.rejects(command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y-15.5}),/within 15 inches of the firer/);
  assert.equal(launcher.system.ammunition.value,10);assert.equal(scene.drawings.length,0);
  // Behind the car is as good as ahead: no arc applies to the light.
  const behind=await command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y+15});
  assert.match(behind,/flare fired for light/);
  assert.equal(searchlightConditions({...saved,nightCombat:false},{night:0,targetActorUuid:near.actor.uuid,targetToken:near}).night,0);
});

test("fired at a target, the flare is a weak shot: to hit 10, one die less two, fire modifier 2",async()=>{
  const {p,a,b,near,launcher}=await night();
  const total=()=>Object.values(b.system.armor).reduce((sum,face)=>sum+face.value,0),before=total();
  const report=await command("attack",a,{itemId:launcher.id,person:p.id,targetUuid:near.uuid,modifier:20});
  assert.match(report,/vs 10: hit/);assert.doesNotMatch(report,/flare fired for light/);
  assert.equal(scene.drawings.length,0,"a direct shot lights nothing");
  assert.equal(saved.pending[0].fireModifier,2);assert.equal(saved.pending[0].burnDuration,0);assert.equal(saved.pending[0].burst,false);
  await phases(5);
  assert.equal(before-total(),1,"3 less 2");
});

test("a flare's marker is taken off the scene when its encounter ends",async()=>{
  const {p,a,launcher,center}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y-8});
  assert.equal(scene.drawings.length,1);
  assert.equal(String(await command("end")),"Encounter ended.");
  assert.equal(scene.drawings.length,0);
});

test("a flare's marker that could not be removed at the end lights nothing in the next encounter, and is cleared there",async()=>{
  const {p,a,near,launcher,center}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id,targetType:"ground",groundX:center.x,groundY:center.y-8});
  const lit=()=>searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night;
  assert.equal(lit(),-1);
  const first=saved.id;
  // The removal at the encounter's end fails, so the marker is left behind.
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("locked");};
  try{assert.match(String(await command("end")),/A light marker could not be removed/);}finally{scene.deleteEmbeddedDocuments=remove;}
  const randomID=foundry.utils.randomID;foundry.utils.randomID=()=>"rematch";
  try{await command("start");}finally{foundry.utils.randomID=randomID;}
  assert.notEqual(saved.id,first);
  assert.equal(scene.drawings.length,1,"the marker is still on the scene");
  assert.equal(lit(),-3,"an earlier encounter's flare is out");
  assert.equal(grenadeSearchlight(saved,{scene,point:{x:10,y:22},night:-3}).night,-3);
  await phases(1);
  assert.equal(scene.drawings.length,0);
});

test("a flare record without its encounter lights nothing",()=>{
  const state={id:"one",turn:1,phase:1},record=flareRecord({x:1,y:1},state);
  assert.equal(record.encounter,"one");
  assert.equal(flareBurning(record,state),true);
  assert.equal(flareBurning(record,{...state,id:"two"}),false);
  const {encounter,...bare}=record;
  assert.equal(flareBurning(bare,state),false);
});
