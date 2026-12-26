// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 80-81: loads for the spike, mine and igniting-oil layers (#27 step 3).
// Numbers were read from the page images. The fixture's die always shows 3 unless a test forces it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {zoneEffect,zoneProximity,fieldLoad,hazardTiming,FIELD_LOADS,phaseStamp} from "../module/rules/hazards.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const forceDie=value=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=value;this.dice[0].results[0].result=value;}return this;}};};
const hazard=data=>({"ballistic-asphalt":{hazard:{checked:[],...data}}});
// A car at the fixture's usual spot with a half-inch field straight ahead of it.
async function ahead(data,{tire="resistant"}={}) {
  const p=driver("Pilot"),a=vehicle("A",p);a.system.design.tire=tire;game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
  await command("start");a.system.speed=10;
  return {a,t,go:()=>command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1})};
}
beforeEach(resetGameplay);

// key: [base weapon, load, shown damage, price of a round, weight of a round, page]
const LOADS={
  spikesExplosiveSpikes:["spikes","explosive","1d6+1",50,5,80],
  mineDummyMines:["mine","dummy","0",10,5,80],
  // Tested in tests/beacon-mines.test.mjs.
  mineBeaconMines:["mine","beacon","0",200,5,80],
  // The layer with remote control: its beacon mines are laid switched off (tests/beacon-mines.test.mjs).
  remoteMineBeaconMines:["remoteMine","beacon","0",200,5,80],
  // Tested in tests/napalm-mines.test.mjs; listed here so the catalogue checks cover them.
  mineNapalmMines:["mine","napalm","1d6",60,5,81],
  improvedMineNapalmMines:["improvedMine","napalm","2d6",150,10,81],
  improvedMineWideTriggerMines:["improvedMine","wideTrigger","2d6",150,10,81],
  improvedMineFlatChargeMines:["improvedMine","flatCharge","1d6-2",100,10,81],
  burningOilHighTemperature:["burningOil","highTemperature","1d6",140,3,81],
  // Tested in tests/glow-paint.test.mjs; listed here so the catalogue checks cover it.
  paintGlowPaint:["paint","glow","0",40,2,80]
};

test("each load is the layer itself with the page's price and weight for a round",()=>{
  for(const [key,[weapon,load,damage,perShot,shotWeight,page]] of Object.entries(LOADS)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[weapon].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.kind,data.fieldLoad,data.damage,data.ammoCost,data.ammoWeight],[base.kind,load,damage,perShot,shotWeight],key);
    assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max,data.durability.max],[base.cost,base.weight,base.spaces,base.ammunition.max,base.durability.max],key);
    assert.notEqual(weaponType(data),weaponType(base),key);
    assert.ok(FIELD_LOADS[base.kind].includes(load),key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.fieldLoad&&sourceOf(PRESETS[key]).publication===BOOK&&!["plate","fakePlate"].includes(PRESETS[key].system.fieldLoad)&&!PRESETS[key].system.heavyField&&!PRESETS[key].system.discharger&&!PRESETS[key].system.groundField&&!PRESETS[key].system.thrownField).sort(),Object.keys(LOADS).sort(),"the heavy-duty dispensers' loads are in tests/heavy-droppers.test.mjs, the bag launcher's in tests/field-guns.test.mjs, the mine thrower's in tests/mine-thrower.test.mjs");
  // The page's loaded magazine of explosive spikes: $550 and 65 lb with the $50, 15 lb magazine.
  const spikes=PRESETS.spikesExplosiveSpikes.system;
  assert.deepEqual([spikes.ammunition.max*spikes.ammoCost+50,spikes.ammunition.max*spikes.ammoWeight+15],[550,65]);
  // High-temperature fuel: four times the price, half again the weight, fire modifier one higher, burn duration 1.
  const oil=PRESETS.burningOilHighTemperature.system,plain=PRESETS.burningOil.system;
  assert.deepEqual([plain.ammoCost,plain.ammoWeight,plain.fireModifier,plain.burnDuration],[35,2,3,2]);
  assert.deepEqual([oil.fireModifier,oil.burnDuration],[4,1]);
  assert.equal(Object.isFrozen(AMMUNITION_VARIANTS),true);
});

test("a load is only what its layer can hold; anything else is the plain round",()=>{
  assert.equal(fieldLoad("spikes","explosive"),"explosive");
  assert.equal(fieldLoad("mine","explosive"),"");
  assert.equal(fieldLoad("improvedMine","dummy"),"");
  assert.equal(fieldLoad("oil","highTemperature"),"","a slick that has not lit yet is plain oil");
  assert.equal(fieldLoad("spikes",undefined),"");
  assert.deepEqual(zoneEffect("mine",{roll:1,load:"flatCharge"}),zoneEffect("mine",{roll:1}));
  assert.deepEqual(zoneEffect("spikes",{roll:1,load:""}),zoneEffect("spikes",{roll:1}));
});

test("explosive spikes: 1d+1 to tires, 1d-1 to solid ones, never halved, and gone once set off",()=>{
  const hit=zoneEffect("spikes",{roll:4,load:"explosive"}),solid=zoneEffect("spikes",{roll:4,load:"explosive",solid:true}),miss=zoneEffect("spikes",{roll:5,load:"explosive"});
  assert.deepEqual([hit.tireDamage,hit.tireHalf,hit.underbodyDamage,hit.consumed,hit.burst],["1d6+1",false,"0",true,false]);
  assert.deepEqual([solid.tireDamage,solid.tireHalf,solid.consumed],["1d6-1",false,true]);
  assert.deepEqual([miss.tireDamage,miss.consumed],["0",false]);
  assert.equal(zoneEffect("spikes",{roll:3,adjacent:true,load:"explosive"}).consumed,false,"beside the counter they go off on 1 or 2, as plain spikes strike");
  const plain=zoneEffect("spikes",{roll:4,solid:true});
  assert.deepEqual([plain.tireDamage,plain.tireHalf,plain.consumed,plain.burst],["1d6",true,false,false]);
});

test("mine loads: dummies do nothing, wide-trigger mines hit like a plain mine from half an inch, flat charges favor the tires",()=>{
  const dummy=zoneEffect("mine",{roll:1,load:"dummy"});
  assert.deepEqual([dummy.tireDamage,dummy.underbodyDamage,dummy.consumed,dummy.burst],["0","0",false,false]);
  const wide=zoneEffect("improvedMine",{roll:4,load:"wideTrigger"}),plainMine=zoneEffect("mine",{roll:4});
  assert.deepEqual([wide.tireDamage,wide.underbodyDamage,wide.consumed,wide.burst],[plainMine.tireDamage,plainMine.underbodyDamage,true,true]);
  assert.deepEqual([wide.tireDamage,wide.underbodyDamage],["1d6","2d6"]);
  assert.deepEqual([zoneProximity("improvedMine","wideTrigger"),zoneProximity("improvedMine",""),zoneProximity("improvedMine","flatCharge"),zoneProximity("mine","wideTrigger"),zoneProximity("spikes","explosive"),zoneProximity("oil","")],[0.5,0.25,0.25,0.25,0.25,0]);
  assert.equal(zoneEffect("improvedMine",{roll:3,adjacent:true,load:"wideTrigger"}).consumed,false);
  assert.equal(zoneEffect("improvedMine",{roll:2,adjacent:true,load:"wideTrigger"}).consumed,true);
  const flat=zoneEffect("improvedMine",{roll:4,load:"flatCharge"}),quiet=zoneEffect("improvedMine",{roll:5,load:"flatCharge"});
  assert.deepEqual([flat.tireDamage,flat.underbodyDamage,flat.consumed,flat.burst],["1d6+3","1d6-2",true,true]);
  assert.deepEqual([quiet.tireDamage,quiet.underbodyDamage,quiet.consumed],["0","0",false]);
  const reinforced=zoneEffect("improvedMine",{roll:4});
  assert.deepEqual([reinforced.tireDamage,reinforced.underbodyDamage,reinforced.burst],["1d6-3","2d6+3",true]);
});

test("high-temperature fuel burns hotter for two turns, where the plain slick burns for five",()=>{
  const hot=zoneEffect("burningOil",{load:"highTemperature"}),plain=zoneEffect("burningOil");
  assert.deepEqual([plain.tireDamage,plain.underbodyDamage,plain.fireModifier,plain.burnDuration,plain.road,plain.hazard],["1d6-2","1d6-2",3,2,2,1]);
  assert.deepEqual([hot.tireDamage,hot.underbodyDamage,hot.fireModifier,hot.burnDuration,hot.road,hot.hazard],["1d6","1d6",4,1,2,1]);
  const state={turn:3,phase:2},stamp=phaseStamp(state);
  assert.deepEqual(hazardTiming("burningOil",state),{sourceKind:"burningOil",ignites:stamp+1,burnsOut:stamp+26,expiresPhase:stamp+326});
  assert.deepEqual(hazardTiming("burningOil",state,"highTemperature"),{sourceKind:"burningOil",ignites:stamp+1,burnsOut:stamp+11,expiresPhase:stamp+311});
  assert.deepEqual(hazardTiming("smoke",state,"highTemperature"),hazardTiming("smoke",state));
});

test("a car that sets off explosive spikes takes 1d+1 on every tire and the counter is removed",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"explosive"}),report=await go();
  assert.match(report,/tire spikes: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.deepEqual(a.system.tires.map(tire=>tire.value),a.system.tires.map(()=>5),"each tire of 9 takes 3+1");
  assert.equal(a.system.armor.underbody.value,20);
  assert.match(report,/spike field removed/);assert.equal(scene.drawings.length,0);
  assert.equal(saved.pending.length,0,"no burst is queued");
});

test("solid tires take 1d-1 from explosive spikes, not half; plain spikes stay where they are",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"explosive"},{tire:"solid"});
  const before=a.system.tires.map(tire=>tire.value);await go();
  assert.deepEqual(a.system.tires.map((tire,index)=>before[index]-tire.value),before.map(()=>2));
  resetGameplay();
  const plain=await ahead({kind:"spikes"}),start=plain.a.system.tires.map(tire=>tire.value),report=await plain.go();
  assert.match(report,/tire strike/);assert.deepEqual(plain.a.system.tires.map((tire,index)=>start[index]-tire.value),start.map(()=>3));
  assert.equal(scene.drawings.length,1);
});

test("explosive spikes that are not set off stay on the road",async()=>{
  const {a,go}=await ahead({kind:"spikes",load:"explosive"});forceDie(5);
  const report=await go();
  assert.match(report,/trigger 1d6 \[5\] = 5, no effect/);assert.equal(a.system.tires[0].value,9);assert.equal(scene.drawings.length,1);
});

test("dummy mines never go off, whatever the trigger die shows",async()=>{
  const {a,go}=await ahead({kind:"mine",load:"dummy"});forceDie(1);
  const report=await go();
  assert.match(report,/mines: direct contact; trigger 1d6 \[1\] = 1, no effect/);
  assert.equal(a.system.armor.underbody.value,20);assert.equal(a.system.tires[0].value,9);assert.equal(scene.drawings.length,1);
});

test("a flat-charge mine does 1d+3 to the tires near it and 1d-2 to the underbody",async()=>{
  const {a,go}=await ahead({kind:"improvedMine",load:"flatCharge"}),report=await go();
  assert.match(report,/improved mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.match(report,/underbody 1d6-2 \[3\] = 1/);assert.match(report,/tire 1: 1d6\+3 \[3\] = 6/);
  assert.equal(a.system.armor.underbody.value,19);assert.equal(a.system.tires[0].value,3);assert.equal(scene.drawings.length,0);
});

test("a wide-trigger mine does a plain mine's damage",async()=>{
  const {a,go}=await ahead({kind:"improvedMine",load:"wideTrigger"}),report=await go();
  assert.match(report,/underbody 2d6 \[3, 3\] = 6/);assert.match(report,/tire 1: 1d6 \[3\] = 3/);
  assert.equal(a.system.armor.underbody.value,14);assert.equal(scene.drawings.length,0);
});

test("the layers put their load on the field they drop, and a plain layer puts none",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);
  for(const preset of ["spikesExplosiveSpikes","improvedMineFlatChargeMines","burningOilHighTemperature","spikes"])await command("preset",a,{preset});
  const [spikes,mines,oil,plain]=a.items.slice(-4);
  await command("start");
  const drop=async item=>{await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});saved.turn+=1;return scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard");};
  assert.equal((await drop(spikes)).load,"explosive");
  assert.equal((await drop(mines)).load,"flatCharge");
  const slick=await drop(oil);
  assert.deepEqual([slick.load,slick.sourceKind,slick.burnsOut-slick.ignites],["highTemperature","burningOil",10]);
  assert.equal("load" in await drop(plain),false);
});

test("a world that has not allowed the Compendium does not sell the loads",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("build",a);
  for(const preset of Object.keys(LOADS))await assert.rejects(command("preset",a,{preset}),/does not allow/,preset);
});

test("a tire passing a third of an inch from the counter sets off wide-trigger mines but not plain ones",async()=>{
  // The fixture car has one tire, front left, running along x = 0; the counter ends 35 px (0.35") to its left.
  let car;
  const beside=async data=>{
    const p=driver("Pilot"),a=vehicle("A",p);car=a;game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
    roadDrawing({x:-85,y:300,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
    await command("start");a.system.speed=10;forceDie(2);
    return command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  };
  assert.doesNotMatch(await beside({kind:"improvedMine"}),/improved mines/);assert.equal(scene.drawings.length,1);
  resetGameplay();
  assert.doesNotMatch(await beside({kind:"improvedMine",load:"flatCharge"}),/improved mines/);assert.equal(scene.drawings.length,1);
  resetGameplay();
  assert.match(await beside({kind:"improvedMine",load:"wideTrigger"}),/improved mines: adjacent contact; trigger 1d6 \[2\] = 2, detonated/);assert.equal(scene.drawings.length,0);
  assert.deepEqual([car.system.tires[0].value,car.system.armor.underbody.value],[7,14],"1d (forced to 2) on the tire and 2d on the underbody");
});

test("a car standing in a high-temperature slick takes 1d and a fire modifier of 4 that lasts one more turn",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:hazard({kind:"burningOil",load:"highTemperature"})});
  await command("start");await command("next");
  assert.equal(a.system.armor.underbody.value,17);
  assert.deepEqual(a.system.turnState.fireEffects[0],{modifier:4,expires:2});
});

test("dummy mines set off by remote control do nothing and throw no burst",async()=>{
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});const layer=a.items.at(-1);layer.system.fieldLoad="dummy";
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const drawing=scene.drawings[0];assert.equal(drawing.getFlag("ballistic-asphalt","hazard").load,"dummy");
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,0,450,0);saved.participants.push(b.uuid);
  saved.turn+=1;saved.phase=1;
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/set off the mines field by remote control/);
  assert.equal(saved.pending.length,0);
  for(let i=0;i<5;i++)await command("next");
  assert.equal(b.system.armor.underbody.value,20);assert.equal(b.system.tires[0].value,9);
});

test("the loaded layers are dropped weapons like their plain ones and stay hidden until the Compendium is allowed",async()=>{
  const {searchEquipment}=await import("../module/data/equipment.mjs"),{equipmentGateFor}=await import("../module/rules/equipment-gating.mjs"),{allowedPublications}=await import("../module/rules/publications.mjs");
  const keys=Object.keys(LOADS);
  assert.equal(searchEquipment().some(entry=>keys.includes(entry.value)),false);
  const shown=searchEquipment("","weapon",{allowed:allowedPublications({[BOOK]:true})}).map(entry=>entry.value);
  for(const [key,[weapon]] of Object.entries(LOADS)) {
    assert.ok(shown.includes(key),key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],[...equipmentGateFor(weapon).readyActions],key);
    assert.equal(PRESETS[key].name.startsWith(`${PRESETS[weapon].name}, `),true,key);
  }
});
