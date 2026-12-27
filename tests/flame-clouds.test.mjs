// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 31, 79 and 85: flame clouds (#27 step 7). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {FLAME_CLOUD,FLAME_MIST,FLAME_CLOUD_DAMAGE,FLAME_CLOUD_HAZARD,FLAME_CLOUD_FUSE,FLAME_CLOUD_BURN,FLAME_CLOUD_FIRE,FLAME_CLOUD_SOURCE,throughWheelArmor,weakestFacing} from "../module/rules/flame-clouds.mjs";
import {hazardTiming,hazardState,zoneEffect,ZONE_KINDS} from "../module/rules/hazards.mjs";
import {DROPPED_KINDS,HEAVY_FIELD_KINDS,droppedFieldSize,droppedFieldKind} from "../module/rules/equipment.mjs";
import {cloudStreamer,smokeLineKind,smokeLineLength} from "../module/rules/smoke-rockets.mjs";
import {isDischarger} from "../module/rules/dischargers.mjs";
import {flameHit} from "../module/rules/fire-insulation.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const ID="ballistic-asphalt",BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const sourceOf=preset=>preset.flags[ID].source;
beforeEach(resetGameplay);

test("the four flame cloud weapons carry the page's numbers",()=>{
  // key: page, DP, cost, weight, spaces, shots, a shot, a shot's weight, loaded cost, loaded weight.
  const rows={flameCloud:[79,2,500,50,2,10,60,5,1100,100],heavyFlameCloud:[79,2,1000,100,3,10,240,20,3400,300],flameStreamer:[79,1,200,100,2,2,300,25,800,150],flameCloudDischarger:[85,1,150,5,0,1,0,0,150,5]};
  for(const [key,[page,dp,cost,weight,spaces,shots,perShot,shotWeight,loaded,loadedWeight]] of Object.entries(rows)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage],[dp,cost,weight,spaces,shots,perShot,shotWeight,"0"],key);
    assert.deepEqual([data.cost+shots*data.ammoCost,data.weight+shots*data.ammoWeight],[loaded,loadedWeight],key);
    assert.equal(weaponDeclarationClass(data),"droppedGas",key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.kind===FLAME_CLOUD||PRESETS[key].system.lineKind===FLAME_CLOUD).sort(),Object.keys(rows).sort());
  assert.deepEqual(FLAME_CLOUD_SOURCE,{publication:BOOK,page:79});
  assert.ok(DROPPED_KINDS.includes(FLAME_CLOUD));assert.ok(HEAVY_FIELD_KINDS.includes(FLAME_CLOUD));
  assert.equal(droppedFieldKind(PRESETS.flameCloud.system),FLAME_CLOUD);
  // Half an inch by one inch; the heavy-duty one an inch by two; the streamer five counters end to end.
  assert.deepEqual(droppedFieldSize(PRESETS.flameCloud.system),{length:1,width:0.5});
  assert.deepEqual(droppedFieldSize(PRESETS.heavyFlameCloud.system),{length:2,width:1});
  const streamer=PRESETS.flameStreamer.system;
  assert.deepEqual([cloudStreamer(streamer),smokeLineKind(streamer),smokeLineLength(streamer)],[true,FLAME_CLOUD,5]);
  assert.deepEqual([isDischarger(PRESETS.flameCloudDischarger.system),PRESETS.flameCloudDischarger.system.disposable,PRESETS.flameCloudDischarger.system.explosive],[true,true,undefined]);
});

test("a flame cloud lights a phase after it is laid, burns two turns and leaves smoke",()=>{
  assert.deepEqual([FLAME_CLOUD_FUSE,FLAME_CLOUD_BURN,FLAME_CLOUD_DAMAGE,FLAME_CLOUD_HAZARD],[1,10,"1d6-1",2]);
  assert.deepEqual(FLAME_CLOUD_FIRE,{modifier:3,duration:1});
  const laid={turn:2,phase:3},timing=hazardTiming(FLAME_CLOUD,laid);
  assert.deepEqual(timing,{sourceKind:FLAME_CLOUD,ignites:8,burnsOut:18,expiresPhase:318});
  const at=(turn,phase)=>hazardState({kind:FLAME_CLOUD,...timing},{turn,phase})?.kind;
  assert.deepEqual([at(2,3),at(2,4),at(2,5),at(4,3),at(4,4),at(10,1)],[FLAME_MIST,FLAME_CLOUD,FLAME_CLOUD,FLAME_CLOUD,"smoke","smoke"]);
  assert.equal(at(64,4),undefined,"the smoke it leaves clears after a minute");
  for(const kind of [FLAME_CLOUD,FLAME_MIST])assert.ok(ZONE_KINDS.includes(kind));
  // Alight: D2 to drive into, 1d6-1 to every facing and tire, the fire table's row. Not alight: nothing but a cloud.
  const burning=zoneEffect(FLAME_CLOUD),mist=zoneEffect(FLAME_MIST);
  assert.deepEqual([burning.hazard,burning.engulf,burning.fireModifier,burning.burnDuration,burning.tireDamage,burning.underbodyDamage,burning.painted,burning.road],[2,"1d6-1",3,1,"0","0",false,0]);
  assert.deepEqual([mist.hazard,mist.engulf,mist.fireModifier,mist.tireDamage,mist.underbodyDamage,mist.painted],[0,undefined,0,"0","0",false],"it does not stick as paint does");
  assert.equal(flameHit({flameCloud:true}),true,"fire insulation halves it");
});

test("a tire's flame damage meets its shroud, then its hub, then the tire",()=>{
  assert.deepEqual(throughWheelArmor(5,[]),{layers:[],tire:5});
  assert.deepEqual(throughWheelArmor(5,[{plastic:2,metal:1},{plastic:1,metal:0}]),{layers:[{plastic:0,metal:0},{plastic:0,metal:0}],tire:1});
  assert.deepEqual(throughWheelArmor(2,[{plastic:3,metal:1},{plastic:4}]),{layers:[{plastic:1,metal:1},{plastic:4,metal:0}],tire:0});
  assert.deepEqual(throughWheelArmor(0,[{plastic:3}]),{layers:[{plastic:3,metal:0}],tire:0});
  const armor={front:{value:5,metal:0},rear:{value:2,metal:2},left:{value:3,metal:0},right:{value:9,metal:0}};
  assert.equal(weakestFacing(armor,["front","rear","left","right"]),"left");
  assert.equal(weakestFacing({},["front","rear"]),"front");
});

async function dropped(preset) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const item=a.items.at(-1);
  await command("start");
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const drawing=scene.drawings.at(-1);
  return {report,item,drawing,box:[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height],flag:()=>drawing.getFlag(ID,"hazard")};
}

test("in play a dispenser lays a cloud that is not yet alight, then burning, then smoke",async()=>{
  const plain=await dropped("flameCloud");
  assert.match(plain.report,/placed flame cloud field/);
  assert.deepEqual(plain.box,[0,500,50,100]);
  assert.deepEqual([plain.flag().kind,plain.flag().sourceKind,plain.flag().ignites,plain.flag().burnsOut],[FLAME_MIST,FLAME_CLOUD,1,11]);
  assert.equal(plain.item.system.ammunition.value,9);
  await command("next");
  assert.equal(plain.flag().kind,FLAME_CLOUD,"alight one phase later");
  for(let i=0;i<9;i++)await command("next");
  assert.equal(plain.flag().kind,FLAME_CLOUD,"still burning in its tenth phase");
  await command("next");
  assert.equal(plain.flag().kind,"smoke");
  resetGameplay();
  const heavy=await dropped("heavyFlameCloud");
  assert.deepEqual(heavy.box,[-25,500,100,200]);
});

// A burning cloud across the road ahead of a car moving up the scene; every die shows `one`.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const d6=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);this.total=d6?Number(d6[1])*one+Number(d6[2]??0):Number(this.formula)||1;this.dice=d6?[{results:Array.from({length:Number(d6[1])},()=>({result:one,active:true}))}]:[];return this;}};};
const cloud=(kind=FLAME_CLOUD,extra={})=>roadDrawing({x:0,y:250,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind,sourceKind:FLAME_CLOUD,ignites:0,burnsOut:1000,expiresPhase:2000,checked:[],...extra}}}});
async function car() {
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("start");
  a.system.speed=30;a.system.handling=9;
  return {a,t,person};
}
const armorOf=a=>Object.fromEntries(Object.entries(a.system.armor).map(([side,face])=>[side,face.value]));

test("in play driving into a burning cloud is a D2 hazard and burns every facing and tire",async()=>{
  const {a}=await car();cloud();dice(4);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/flame cloud: direct contact/);
  assert.match(report,/tire 1: flame 1d6-1[^;]*; 3 damage/);
  assert.deepEqual(armorOf(a),{front:17,rear:17,left:17,right:17,top:17,underbody:17});
  assert.equal(a.system.tires[0].value,6);
  assert.equal(a.system.handling,7,"D2 for driving in, and no more for the damage");
});

test("in play a roll of 1 does nothing, and a cloud not yet alight is only a cloud",async()=>{
  let {a}=await car();cloud();dice(1);
  await command("move",a,{kind:"straight",distance:1});
  assert.deepEqual(armorOf(a),{front:20,rear:20,left:20,right:20,top:20,underbody:20});
  assert.equal(a.system.tires[0].value,9);
  resetGameplay();
  ({a}=await car());cloud(FLAME_MIST,{ignites:5000,burnsOut:6000,expiresPhase:7000});dice(6);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/flame cloud \(not yet alight\): direct contact/);
  assert.deepEqual(armorOf(a),{front:20,rear:20,left:20,right:20,top:20,underbody:20});
  assert.deepEqual([a.system.tires[0].value,a.system.handling,a.system.turnState.paintedUntil],[9,9,undefined]);
});

test("in play a wheel's shroud and hub take the flame before the tire, with no roll to decide it",async()=>{
  const {a}=await car();allow();
  await a.createEmbeddedDocuments("Item",[
    {name:"Shroud",type:"component",system:{kind:"wheelguard",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardRaised:true,guardArmor:{value:2,max:2},guardMetal:{value:0,max:0},durability:{value:1,max:1}}},
    {name:"Hub",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardArmor:{value:2,max:2},durability:{value:1,max:1}}}]);
  const [shroud,hub]=a.items.slice(-2);
  cloud();dice(6);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 4 stopped by its shroud and hub; 1 damage/);
  assert.deepEqual([shroud.system.guardArmor.value,shroud.system.durability.value,hub.system.guardArmor.value,hub.system.durability.value,a.system.tires[0].value],[0,0,0,0,8]);
});

test("in play a metal hub takes the flame before the tire, as a metal shroud does",async()=>{
  const {a}=await car();allow();
  await a.createEmbeddedDocuments("Item",[{name:"Hub",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardArmor:{value:0,max:0},guardMetal:{value:2,max:2},durability:{value:1,max:1}}}]);
  const hub=a.items.at(-1);
  cloud();dice(6);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 2 stopped by its hub; 3 damage/);
  assert.deepEqual([hub.system.guardArmor.value,hub.system.guardMetal.value,hub.system.durability.value,a.system.tires[0].value],[0,0,0,6]);
});

test("in play a breached facing lets the flame inside as one weapon hit, and the cloud burns again after a turn in it",async()=>{
  const {a}=await car();
  await a.createEmbeddedDocuments("Item",[{name:"Front gun",type:"weapon",system:{kind:"projectile",mount:"front",location:"equipment",spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:5,max:5},toHit:7,damage:"1d6"}}]);
  const front=a.items.at(-1);a.system.armor.front.value=0;
  const field=cloud();dice(3);a.system.handling=20;
  await command("move",a,{kind:"straight",distance:0.5});
  assert.equal(front.system.durability.value,1,"2 points reach the first part behind the open front");
  assert.deepEqual([a.system.armor.rear.value,a.system.armor.top.value],[18,18]);
  // The same occupancy is not burned twice in a turn; five phases later it is.
  await command("move",a,{kind:"straight",distance:0.25});
  assert.equal(a.system.armor.rear.value,18);
  assert.equal(Array.isArray(field.getFlag(ID,"hazard").contacts),true,"a list: a uuid as an object key would be split at its dots");
  field.getFlag(ID,"hazard").contacts.find(entry=>entry.uuid===a.uuid).stamp-=5;
  await command("move",a,{kind:"straight",distance:0.25});
  assert.equal(a.system.armor.rear.value,16);
});

test("in play the flame streamer lays five counters from its side, and the discharger one cloud",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,1000,1000,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"flameStreamer"});const item=a.items.at(-1);item.system.mount="right";
  await command("start");
  const report=String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id,targetType:"ground",groundX:20,groundY:10.5}));
  assert.match(report,/flame cloud line of 5 counters from its side placed/);
  assert.deepEqual([...scene.drawings].map(drawing=>drawing.getFlag(ID,"hazard").kind),Array(5).fill(FLAME_MIST));
  assert.deepEqual([...scene.drawings].map(drawing=>drawing.getFlag(ID,"hazard").sourceKind),Array(5).fill(FLAME_CLOUD));
  assert.equal(item.system.ammunition.value,1);
  await command("next");
  assert.deepEqual([...scene.drawings].map(drawing=>drawing.getFlag(ID,"hazard").kind),Array(5).fill(FLAME_CLOUD));
  resetGameplay();
  const once=await dropped("flameCloudDischarger");
  assert.match(once.report,/placed flame cloud field/);
  assert.deepEqual([once.flag().kind,once.item.system.ammunition.value],[FLAME_MIST,0]);
});

test("in play the cloud's fire modifier goes on the weakest facing that is burned, once",async()=>{
  const {a}=await car();a.system.armor.left.value=5;a.system.handling=20;
  // The tire's roll, then front, rear, left, right, top, underbody: the weakest facing (left) rolls 1 and takes nothing.
  const rolls=[3,4,4,1,4,4,4];let next=0;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const flame=this.formula==="1d6-1",one=flame?rolls[next++]??4:1;this.total=flame?one-1:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="2d6"?12:one;this.dice=/d/.test(this.formula)?[{results:[{result:one,active:true}]}]:[];return this;}};
  cloud();
  await command("move",a,{kind:"straight",distance:1});
  assert.deepEqual(armorOf(a),{front:17,rear:17,left:5,right:17,top:17,underbody:17});
  const effects=a.system.turnState.fireEffects??[];
  assert.equal(effects.length,1,"one fire modifier for the burning, though its weakest facing took nothing");
  assert.equal(effects[0].modifier,3);
});

test("in play a shroud that stops all the flame is the only cover named",async()=>{
  const {a}=await car();
  await a.createEmbeddedDocuments("Item",[
    {name:"Shroud",type:"component",system:{kind:"wheelguard",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardRaised:true,guardArmor:{value:6,max:6},guardMetal:{value:0,max:0},durability:{value:1,max:1}}},
    {name:"Hub",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardArmor:{value:2,max:2},durability:{value:1,max:1}}}]);
  cloud();dice(4);a.system.handling=20;
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 3 stopped by its shroud; 0 damage/);
  assert.deepEqual([a.items.at(-2).system.guardArmor.value,a.items.at(-1).system.guardArmor.value,a.system.tires[0].value],[3,2,9]);
});

test("in play a decoy shroud is lost to the flame and stops none of it (Compendium 1990 p. 86)",async()=>{
  const {a}=await car();allow();
  await a.createEmbeddedDocuments("Item",[
    {name:"Decoy",type:"component",system:{kind:"wheelguard",guardFake:true,location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardRaised:true,guardArmor:{value:1,max:1},guardMetal:{value:0,max:0},durability:{value:1,max:1}}},
    {name:"Hub",type:"component",system:{kind:"wheelHub",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardArmor:{value:2,max:2},durability:{value:1,max:1}}}]);
  const [decoy,hub]=a.items.slice(-2),before=a.system.tires[0].value;
  cloud();dice(6);
  const report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 2 stopped by its hub, its decoy shroud destroyed; 3 damage/);
  assert.deepEqual([decoy.system.guardArmor.value,decoy.system.durability.value,hub.system.guardArmor.value,before-a.system.tires[0].value],[0,0,0,3]);
});

test("in play a decoy hub behind a real shroud burns only when flame gets past the shroud",async()=>{
  const fit=async points=>{const {a}=await car();allow();
    await a.createEmbeddedDocuments("Item",[
      {name:"Shroud",type:"component",system:{kind:"wheelguard",location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardRaised:true,guardArmor:{value:points,max:points},guardMetal:{value:0,max:0},durability:{value:1,max:1}}},
      {name:"Decoy hub",type:"component",system:{kind:"wheelHub",guardFake:true,location:"equipment",guardCorner:"front-left",armorType:"plastic",guardConfigured:true,guardArmor:{value:1,max:1},durability:{value:1,max:1}}}]);
    cloud();dice(4);a.system.handling=20;return a;};
  let a=await fit(6);
  let report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 3 stopped by its shroud; 0 damage/);
  assert.deepEqual([a.items.at(-2).system.guardArmor.value,a.items.at(-1).system.guardArmor.value],[3,1]);
  resetGameplay();
  a=await fit(2);
  report=String(await command("move",a,{kind:"straight",distance:1}));
  assert.match(report,/tire 1: flame 1d6-1[^;]*, 2 stopped by its shroud, its decoy hub destroyed; 1 damage/);
  assert.deepEqual([a.items.at(-2).system.guardArmor.value,a.items.at(-1).system.guardArmor.value,a.items.at(-1).system.durability.value],[0,0,0]);
});
