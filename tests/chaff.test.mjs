// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 79-80: the chaff dispensers (#27 step 10). Numbers were read from the page
// images. The fixture's dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,roadDrawing} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {CHAFF_SOURCE,CHAFF_KIND,CHAFF_STEP,CHAFF_HAZARD,CHAFF_PHASES,chaffModifier} from "../module/rules/chaff.mjs";
import {hazardTiming,hazardState,zoneEffect,ZONE_KINDS} from "../module/rules/hazards.mjs";
import {DROPPED_KINDS,HEAVY_FIELD_KINDS,droppedFieldSize} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const ID="ballistic-asphalt",BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);
// A chaff cloud `deep` inches deep across the line between the two counters below, 15 inches up the scene.
const chaff=(deep,kind=CHAFF_KIND)=>roadDrawing({x:200,y:1500,rotation:0,shape:{width:500,height:deep*100},flags:{[ID]:{hazard:{kind,expiresPhase:2000,checked:[]}}}});

test("the two dispensers carry the page's numbers",()=>{
  assert.deepEqual(CHAFF_SOURCE,{publication:BOOK,page:79});
  // key: page, DP, cost, weight, spaces, shots, a shot, a shot's weight, loaded cost, loaded weight.
  const rows={chaff:[79,2,300,25,1,10,10,2,400,45],heavyChaff:[80,2,600,50,2,10,40,8,1000,130]};
  for(const [key,[page,dp,cost,weight,spaces,shots,perShot,shotWeight,loaded,loadedWeight]] of Object.entries(rows)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(preset.flags[ID].source,{publication:BOOK,page},key);
    assert.deepEqual([data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.kind],[dp,cost,weight,spaces,shots,perShot,shotWeight,"0",CHAFF_KIND],key);
    assert.deepEqual([data.cost+shots*data.ammoCost,data.weight+shots*data.ammoWeight],[loaded,loadedWeight],key);
    assert.equal(weaponDeclarationClass(data),"droppedSolid",key);
  }
  assert.deepEqual(droppedFieldSize(PRESETS.chaff.system),{length:1,width:0.5});
  assert.deepEqual(droppedFieldSize(PRESETS.heavyChaff.system),{length:2,width:1});
  assert.ok(DROPPED_KINDS.includes(CHAFF_KIND)&&HEAVY_FIELD_KINDS.includes(CHAFF_KIND)&&ZONE_KINDS.includes(CHAFF_KIND));
});

test("chaff takes one off radar-directed fire for each half inch, lasts one second and is a D1 hazard",()=>{
  assert.deepEqual([CHAFF_STEP,CHAFF_HAZARD,CHAFF_PHASES],[0.5,1,5]);
  assert.deepEqual([0,0.49,0.5,0.99,1,1.5,2].map(chaffModifier),[0,0,-1,-1,-2,-3,-4]);
  assert.ok(Object.is(chaffModifier(0),0),"no minus zero");
  assert.throws(()=>chaffModifier(-1));
  const state={turn:2,phase:3};
  const timing=hazardTiming(CHAFF_KIND,state),laid=hazardTiming("smoke",state).expiresPhase-300;
  assert.equal(timing.expiresPhase,laid+CHAFF_PHASES);
  assert.ok(hazardState({kind:CHAFF_KIND,...timing},state));
  assert.equal(hazardState({kind:CHAFF_KIND,...timing},{turn:3,phase:3}),null,"gone a second later");
  const effect=zoneEffect(CHAFF_KIND,{});
  assert.deepEqual([effect.hazard,effect.road,effect.tireDamage,effect.underbodyDamage,effect.painted],[CHAFF_HAZARD,0,"0","0",false]);
});

test("in play a dispenser lays a chaff cloud that is gone a second later",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"chaff"});const item=a.items.contents.find(i=>i.system.kind===CHAFF_KIND);
  await command("start");
  const report=String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id}));
  assert.match(report,/placed chaff field/);
  const drawing=scene.drawings.at(-1);
  assert.deepEqual([drawing.x,drawing.y,drawing.shape.width,drawing.shape.height],[0,500,50,100]);
  assert.equal(drawing.getFlag(ID,"hazard").kind,CHAFF_KIND);
  assert.equal(item.system.ammunition.value,9);
  const drawings=scene.drawings.length;
  await phases(4);
  assert.equal(scene.drawings.length,drawings,"still there in its fifth phase");
  await phases(1);
  assert.ok(!scene.drawings.contents?.includes(drawing)&&!scene.drawings.includes?.(drawing),"gone after one second");
});

test("in play driving through chaff is a D1 hazard and does no damage",async()=>{
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  await command("start");
  a.system.speed=30;a.system.handling=9;
  roadDrawing({x:0,y:250,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind:CHAFF_KIND,expiresPhase:2000,checked:[]}}}});
  const tires=a.system.tires.map(tire=>tire.value),armor=JSON.stringify(a.system.armor);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/chaff: direct contact/);
  assert.equal(a.system.handling,8);
  assert.deepEqual(a.system.tires.map(tire=>tire.value),tires);assert.equal(JSON.stringify(a.system.armor),armor);
});

// A firing vehicle facing up the scene and a target `inches` ahead of it.
async function missileField(preset,inches) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,3000-inches*100,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);weapon.system.mount="front";
  await command("build",a);await command("build",b);
  await command("start");
  return {p,a,b,weapon,fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"})};
}
async function arrival() {let report="";for(let i=0;i<12&&encounter().missiles.length;i++)report=String(await phases(1));return report;}

test("in play a radar-guided missile loses one for each half inch of chaff it flies through",async()=>{
  const f=await missileField("radarMissile",25);chaff(1);
  await f.fire();
  const report=await arrival();
  assert.match(report,/reaches Target/);
  assert.equal(modifiers(report).chaff,-2);
  assert.match(report,/total 4 vs 7: miss/);
});

test("in play less than half an inch of chaff does nothing, and two clouds add up",async()=>{
  let f=await missileField("radarMissile",25);chaff(0.4);
  await f.fire();
  let report=await arrival();
  assert.equal(modifiers(report).chaff,undefined);assert.match(report,/total 6 vs 7: miss/);
  resetGameplay();
  f=await missileField("radarMissile",25);chaff(0.25);roadDrawing({x:200,y:1000,rotation:0,shape:{width:500,height:25},flags:{[ID]:{hazard:{kind:CHAFF_KIND,expiresPhase:2000,checked:[]}}}});
  await f.fire();
  report=await arrival();
  assert.equal(modifiers(report).chaff,-1,"a quarter inch and a quarter inch are one half inch");
});

test("in play chaff does nothing to a wire-guided missile or a gun aimed by eye, and smoke is not chaff",async()=>{
  let f=await missileField("wireMissile",25);chaff(1);
  await f.fire();
  assert.equal(modifiers(await arrival()).chaff,undefined);
  resetGameplay();
  f=await missileField("radarMissile",25);chaff(1,"smoke");
  await f.fire();
  assert.equal(modifiers(await arrival()).chaff,undefined);
  resetGameplay();
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),source=token(a,400,3000,0),target=token(b,400,2000,0);canvas.scene=scene;
  await command("start");roadDrawing({x:200,y:2700,rotation:0,shape:{width:500,height:100},flags:{[ID]:{hazard:{kind:CHAFF_KIND,expiresPhase:2000,checked:[]}}}});
  const report=String(await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"}));
  assert.equal(modifiers(report).chaff,undefined);
  assert.equal(modifiers(report).visibility,0,"chaff does not block sight");
});

// A watching vehicle with a connected gun and a sensor, and another vehicle that comes inside its critical range.
async function watch(sensor) {
  allow();
  const p=driver("Watcher"),q=driver("Intruder"),a=vehicle("Guard",p),b=vehicle("Runner",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);token(a,400,3000,0);const target=token(b,400,1000,0);canvas.scene=scene;
  await command("preset",a,{preset:sensor});
  await command("connectAtad",a,{itemId:weapon.id,connected:true,range:6});
  await command("build",a);await command("build",b);
  await command("start");
  roadDrawing({x:200,y:2700,rotation:0,shape:{width:500,height:100},flags:{[ID]:{hazard:{kind:CHAFF_KIND,expiresPhase:2000,checked:[]}}}});
  target.y=2500;
  return String(await phases(1));
}

test("in play a radar sensor's automatic fire loses the chaff on its line, and a laser sensor's does not",async()=>{
  let report=await watch("atadRadar");
  assert.match(report,/Automatic targeting: Guard, Test gun → Runner/);
  assert.equal(modifiers(report).chaff,-2);
  resetGameplay();
  report=await watch("atadLaser");
  assert.match(report,/Automatic targeting: Guard, Test gun → Runner/);
  assert.equal(modifiers(report).chaff,undefined);
});
