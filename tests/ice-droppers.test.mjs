// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 79: the two ice dispensers and the ice patch they lay (#27 step 4); the
// ice road condition is on p. 9 and racing slicks on ice on p. 54. Numbers were read from the page images.
// The fixture's scene is 100 pixels to the inch; its car is 1/2 inch wide and 1 inch long.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {DROPPED_KINDS,droppedFieldSize,weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {zoneEffect,ZONE_KINDS} from "../module/rules/hazards.mjs";
import {slickFieldHazard} from "../module/rules/racing-slicks.mjs";
import {ICE_HAZARD,ICE_DIFFICULTY,meltedIce} from "../module/rules/ice.mjs";
import {eligibleTripodPresets} from "../module/rules/personal-tripods.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [DP, price, weight, spaces, shots, price of a shot, weight of a shot, loaded price, loaded weight, heavy]
const ICE={iceDropper:[3,750,50,2,25,20,2,1250,100,undefined],heavyIceDropper:[4,1000,100,3,10,100,10,2000,200,true]};

test("each ice dispenser carries the page's row and totals to its loaded price and weight",()=>{
  for(const [key,[dp,cost,weight,spaces,shots,perShot,shotWeight,loaded,loadedWeight,heavy]] of Object.entries(ICE)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:79},key);
    assert.deepEqual([data.kind,data.heavyField,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.mount],["ice",heavy,dp,cost,weight,spaces,shots,perShot,shotWeight,"0","rear"],key);
    assert.deepEqual([data.cost+shots*perShot,data.weight+shots*shotWeight],[loaded,loadedWeight],key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],[...equipmentGateFor("oil").readyActions],key);
    assert.equal(weaponDeclarationClass(data),"droppedLiquid",key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.kind==="ice"&&!PRESETS[key].system.discharger).sort(),Object.keys(ICE).sort());
  assert.notEqual(weaponType(PRESETS.iceDropper.system),weaponType(PRESETS.heavyIceDropper.system));
  assert.equal(auditEquipmentPresets().ok,true);
  assert.ok(DROPPED_KINDS.includes("ice"));assert.ok(ZONE_KINDS.includes("ice"));
  assert.equal(eligibleTripodPresets().some(key=>PRESETS[key].system.kind==="ice"),false);
});

test("the patch is 1 by 1/2 inch, the heavy-duty one 2 by 1",()=>{
  assert.deepEqual(droppedFieldSize(PRESETS.iceDropper.system),{length:1,width:0.5});
  assert.deepEqual(droppedFieldSize(PRESETS.heavyIceDropper.system),{length:2,width:1});
});

test("driving onto ice is a D2 hazard and does no damage; D3 on racing slicks",()=>{
  const effect=zoneEffect("ice");
  assert.deepEqual([effect.hazard,effect.road,effect.tireDamage,effect.underbodyDamage,effect.consumed,effect.burst,effect.painted,effect.fireModifier],[2,0,"0","0",false,false,false,0]);
  assert.deepEqual([ICE_HAZARD,ICE_DIFFICULTY],[2,4]);
  assert.deepEqual([slickFieldHazard(false,"ice",effect.hazard),slickFieldHazard(true,"ice",effect.hazard)],[2,3]);
});

test("burning oil melts the ice it overlaps; plain oil, smoke and a field that only touches it do not",()=>{
  const zone=(kind,x,y)=>({kind,pose:{x,y,rotation:0},length:1,width:0.5});
  const ice=zone("ice",0,0);
  assert.deepEqual(meltedIce([ice,zone("burningOil",0.25,0.5)]),[ice]);
  assert.deepEqual(meltedIce([ice,zone("oil",0,0),zone("smoke",0,0)]),[]);
  assert.deepEqual(meltedIce([ice,zone("burningOil",0.5,0)]),[],"side by side");
  assert.deepEqual(meltedIce([ice,zone("burningOil",5,5)]),[]);
  assert.deepEqual(meltedIce([zone("burningOil",0,0)]),[]);
});

async function dropped(preset) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const item=a.items.at(-1);
  await command("start");
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const drawing=scene.drawings.at(-1);
  return {report,item,box:[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height],flag:drawing.getFlag(ID,"hazard")};
}

test("in play each dispenser lays a lasting ice patch behind the car and spends a shot",async()=>{
  const plain=await dropped("iceDropper");
  assert.match(plain.report,/placed ice field/);
  assert.deepEqual(plain.box,[0,500,50,100]);
  assert.deepEqual([plain.flag.kind,plain.flag.expiresPhase,plain.flag.expires],["ice",undefined,undefined]);
  assert.equal(plain.item.system.ammunition.value,24);
  resetGameplay();
  const heavy=await dropped("heavyIceDropper");
  assert.deepEqual(heavy.box,[-25,500,100,200]);assert.equal(heavy.flag.kind,"ice");
  assert.equal(heavy.item.system.ammunition.value,9);
});

const patch=(x,y,kind="ice",extra={})=>roadDrawing({x,y,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind,checked:[],...extra}}}});
async function car({slick=false,speed=30}={}) {
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("start");
  a.system.design.slick=slick;a.system.speed=speed;a.system.handling=9;
  return {a,t};
}

test("in play a car that drives onto an ice patch takes its D2 hazard once, D3 on slicks",async()=>{
  const after={};
  for(const slick of [false,true]) {
    resetGameplay();
    const {a}=await car({slick});
    const ice=patch(0,250);
    const report=await command("move",a,{kind:"straight",distance:1});
    assert.match(String(report),/ice: direct contact/);
    after[slick]=a.system.handling;
    assert.ok(ice.getFlag(ID,"hazard").checked.includes(a.uuid),"the patch stays, with the car recorded on it");
    assert.equal(scene.drawings.length,1);
  }
  assert.deepEqual(after,{false:7,true:6});
});

test("in play a bend made on ice is D4 harder, and no harder again on slicks",async()=>{
  const after={};
  for(const [name,slick,icy] of [["clear",false,false],["ice",false,true],["slickIce",true,true]]) {
    resetGameplay();
    const {a}=await car({slick});
    if(icy)patch(0,400,"ice",{checked:[a.uuid]});
    await command("move",a,{kind:"bend",angle:15,distance:1});
    after[name]=a.system.handling;
  }
  // A 15 degree bend is D1: 9 - 1 on a clear road, 9 - (1 + 4) on ice.
  assert.deepEqual(after,{clear:8,ice:4,slickIce:4});
});

test("in play a straight move across ice the car already stands on costs nothing",async()=>{
  const {a}=await car();
  patch(0,400,"ice",{checked:[a.uuid]});
  await command("move",a,{kind:"straight",distance:1});
  assert.equal(a.system.handling,9);
});

test("in play a braking hazard met on ice is D4 harder",async()=>{
  const after={};
  for(const icy of [false,true]) {
    resetGameplay();
    const {a}=await car({speed:35});
    if(icy)patch(0,400,"ice",{checked:[a.uuid]});
    await command("speed",a,{speed:0});
    after[icy]=a.system.handling;
  }
  assert.equal(after.false-after.true,4);
});

test("in play burning oil melts the ice under it when the phase ends; ice clear of it stays",async()=>{
  const {a}=await car({speed:0});
  const under=patch(300,300),clear=patch(600,300),other=patch(300,300,"ice");
  other.levels=["upper"];
  const fire=patch(300,350,"burningOil");fire.levels=["ground"];
  const report=await command("next");
  assert.match(String(report),/An ice patch melted under burning oil/);
  assert.equal(scene.drawings.includes(under),false);
  assert.ok(scene.drawings.includes(clear));assert.ok(scene.drawings.includes(other),"ice on another level is out of reach");
  assert.ok(scene.drawings.includes(fire));
  assert.equal(a.system.handling,9);
});

test("in play a fire in its last burning phase still melts the ice laid on it",async()=>{
  await car({speed:0});
  const ice=patch(300,300),fire=patch(300,350,"burningOil",{sourceKind:"burningOil",ignites:0,burnsOut:1});
  await command("next");
  assert.equal(fire.getFlag(ID,"hazard").kind,"smoke","the fire went out as the phase ended");
  assert.equal(scene.drawings.includes(ice),false);
});
