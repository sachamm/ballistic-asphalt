// SPDX-License-Identifier: GPL-3.0-only
// Illumination launcher (Compendium, second edition, 1990, p. 77; issue #27). Numbers were read from the page image.
// The fixture's scene is 100 pixels to the inch and its dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {AREA_LIGHT_SOURCE,areaLightShell,areaLightRecord,areaLit,areaLightMountError,flareBurning,flareLit} from "../module/rules/flares.mjs";
import {searchlightVisibility} from "../module/rules/searchlights.mjs";
import {searchlightConditions,grenadeSearchlight,grenadeLightNote,sceneFlares} from "../module/services/searchlights.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the launcher carries its entry's numbers and totals to the page's loaded cost and weight",()=>{
  const preset=PRESETS.illuminationLauncher,data=preset.system;
  assert.deepEqual(AREA_LIGHT_SOURCE,{publication:BOOK,page:77});assert.deepEqual(sourceOf(preset),AREA_LIGHT_SOURCE);
  assert.deepEqual([data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.mount],[2,500,100,1,5,50,5,"0","top"]);
  assert.equal(data.cost+data.ammunition.max*data.ammoCost,750);assert.equal(data.weight+data.ammunition.max*data.ammoWeight,125);
  assert.equal(areaLightShell(data),true);assert.equal(areaLightShell(PRESETS.launcherFlare.system),false);
  assert.equal(weaponDeclarationClass(data),"largeBore");
  assert.deepEqual([...equipmentGateFor("illuminationLauncher").readyActions],["standardFire"]);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>areaLightShell(PRESETS[key].system)),["illuminationLauncher"]);
  const weapons=Object.values(PRESETS).filter(entry=>entry.type==="weapon");
  assert.equal(new Set(weapons.map(entry=>weaponType(entry.system))).size,weapons.length);
  assert.equal(auditEquipmentPresets().ok,true);
});

test("it goes on top, in a turret or not; any other mount is a design fault",()=>{
  assert.deepEqual(["top","turret","front","rear","left","right","underbody",undefined].map(mount=>Boolean(areaLightMountError({areaLight:true,mount}))),[false,false,true,true,true,true,true,true]);
  assert.equal(areaLightMountError({mount:"front"}),"");
  const item=mount=>{const preset=structuredClone(PRESETS.illuminationLauncher);preset.system.mount=mount;return preset;};
  const fault=/illumination launcher is mounted on top/;
  assert.equal(construction({body:"luxury",items:[item("top")]}).errors.some(error=>fault.test(error)),false);
  assert.equal(construction({body:"luxury",items:[item("front")]}).errors.filter(error=>fault.test(error)).length,1);
  const stowed=item("front");stowed.system.location="cargo";
  assert.equal(construction({body:"luxury",items:[stowed]}).errors.some(error=>fault.test(error)),false,"carried as cargo it is not mounted");
});

test("a shell's light covers every point, removes the night entry, and lasts for its own encounter only",()=>{
  const state={id:"enc",turn:1,phase:1},record=areaLightRecord({x:3,y:4},state);
  assert.deepEqual(record,{x:3,y:4,whole:true,encounter:"enc"});
  assert.equal(areaLit([record],state),true);assert.equal(areaLit([record],{id:"enc",turn:400,phase:5}),true,"no end within the encounter");
  assert.equal(areaLit([record],{id:"next",turn:1,phase:1}),false);assert.equal(areaLit([],state),false);assert.equal(areaLit(undefined,state),false);
  assert.equal(flareBurning(record,state),true);assert.equal(flareBurning(record,{id:"next",turn:1,phase:1}),false);
  assert.equal(flareLit([record],{x:3,y:4},state),false,"it is not a 20 inch flare");
  assert.equal(areaLit([{x:0,y:0,radius:20,encounter:"enc",expiresPhase:99}],state),false,"a flare round is not a shell");
  assert.deepEqual([-3,-1,0].map(night=>searchlightVisibility({night,areaLit:true}).night),[0,0,0]);
  assert.equal(searchlightVisibility({night:-3,areaLit:true,blinded:true}).blinded<0,true,"a searchlight still blinds");
  assert.throws(()=>areaLightRecord({x:NaN,y:0},state),/Shell X/);
});

// A launcher car at night with a target car 8 inches ahead of it and another far off.
async function night({dark=true,thrower=false}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Near driver"),r=driver("Far driver"),a=vehicle("Shell car",p),b=vehicle("Near car",q),c=vehicle("Far car",r);
  game.actors.push(p,q,r,a,b,c);
  const t=token(a,1000,3000,0),near=token(b,1000,2200,180),far=token(c,1000,100,180);canvas.scene=scene;
  await command("preset",a,{preset:"illuminationLauncher"});const launcher=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const gun=a.items.at(-1);
  if(thrower)await command("preset",a,{preset:"mineThrower"});
  await command("build",a);
  if(dark)await command("setNightCombat",null,{enabled:true});
  await command("start");
  return {p,a,b,c,t,near,far,launcher,gun};
}
const nightOf=report=>JSON.parse(/modifiers (\{.*?\})/.exec(report)[1]).visibility;

test("in play a shell needs no target, rolls nothing, and removes the night entry for every target on the scene",async()=>{
  const {p,a,near,far,launcher,gun}=await night();
  assert.equal(launcher.system.mount,"top");
  assert.equal(nightOf(await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:near.uuid})),-3);
  await phases(5);
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  const report=String(await command("attack",a,{itemId:launcher.id,person:p.id}));
  globalThis.Roll=BaseRoll;
  assert.match(report,/illumination shell fired; it lights the whole play area for the rest of the encounter\./);
  assert.deepEqual(rolled,[]);assert.equal(saved.pending.length,0);
  assert.equal(launcher.system.ammunition.value,4);
  assert.deepEqual(sceneFlares(scene).map(record=>[record.whole,record.encounter]),[[true,saved.id]]);
  const [marker]=[...scene.drawings];
  assert.deepEqual([marker.shape.type,marker.shape.width,marker.x+marker.shape.width/2,marker.y+marker.shape.height/2],["e",100,1025,3050]);
  for(const target of [near,far])assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:target.actor.uuid,targetToken:target}).night,0);
  assert.equal(searchlightConditions(saved,{night:-3,scene}).night,0,"a ground square");
  assert.equal(searchlightConditions(saved,{night:-3}).night,-3,"no scene, no light");
  assert.equal(searchlightConditions({...saved,firingWeather:"rain"},{night:-3,scene}).night,-2,"the rain's entry stays, as by day");
  const thrown=grenadeSearchlight(saved,{scene,point:{x:10,y:1},night:-3});
  assert.equal(thrown.night,0);assert.match(grenadeLightNote(thrown),/illumination shell: no night penalty/);
  await assert.rejects(command("attack",a,{itemId:launcher.id,person:p.id}),/./,"one shot a turn");
  await phases(5);
  assert.equal(nightOf(await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:near.uuid})),0,"the next turn's shot");
});

test("in play the light outlasts a flare's five turns and its marker stays",async()=>{
  const {p,a,near,launcher}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id});
  await phases(60);
  assert.equal(scene.drawings.length,1);
  assert.equal(searchlightConditions(saved,{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night,0);
  assert.equal(searchlightConditions({...saved,id:"another"},{night:-3,targetActorUuid:near.actor.uuid,targetToken:near}).night,-3,"another encounter is dark again");
});

test("in play a shell fired in daylight is spent and says it changes nothing",async()=>{
  const {p,a,launcher}=await night({dark:false});
  assert.match(String(await command("attack",a,{itemId:launcher.id,person:p.id})),/illumination shell fired; it lights the whole play area for the rest of the encounter \(it is daylight: nothing changes\)\./);
  assert.equal(launcher.system.ammunition.value,4);
});

test("in play neither the illumination launcher nor the mine thrower can be set to automatic fire",async()=>{
  const {p,a,launcher}=await night({thrower:true}),thrower=a.items.find(item=>item.system.thrownField==="mine");
  await assert.rejects(command("automatic",a,{itemId:launcher.id,person:p.id}),/illumination launcher is fired by hand/);
  assert.ok(!launcher.system.automatic);
  await assert.rejects(command("automatic",a,{itemId:thrower.id,person:p.id}),/mine thrower is fired by hand/);
});

test("in play the marker is taken off the scene when the encounter ends; other drawings stay",async()=>{
  const {p,a,launcher}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id});
  scene.drawings.push({id:"sketch",getFlag:()=>undefined});
  assert.equal(scene.drawings.length,2);
  assert.equal(String(await command("end")),"Encounter ended.");
  assert.deepEqual([...scene.drawings].map(drawing=>drawing.id),["sketch"]);
});

test("in play a marker that cannot be removed does not stop the encounter ending, and the GM is told",async()=>{
  const {p,a,launcher}=await night();
  await command("attack",a,{itemId:launcher.id,person:p.id});
  const remove=scene.deleteEmbeddedDocuments;scene.deleteEmbeddedDocuments=async()=>{throw new Error("locked");};
  try {
    assert.match(String(await command("end")),/^Encounter ended\. A light marker could not be removed from the scene; delete it by hand, or the next encounter's first phase end will\.$/);
  } finally {scene.deleteEmbeddedDocuments=remove;}
  assert.equal(saved.active,false);assert.equal(scene.drawings.length,1);
});
