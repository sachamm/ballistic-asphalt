// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): four vehicle weapons and two gear items entered from their numbers (#27 step 2). The
// expected numbers were read from each entry (pp. 19-20, 22, 23, 67, 72); the loaded cost and weight columns of the
// pp. 200-202 table are a second reading of the same row.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,searchEquipment,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor,auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {allowedPublications,militaryOf,presetListLabel,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-from-hell-1992";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [page, to hit, damage, DP, cost, weight, spaces, shots, cost per shot, weight per shot, loaded cost, loaded weight]
const WEAPONS={
  lightGun:[19,7,"1d6-1",2,850,100,1,20,20,2.5,1250,150],
  heavyGun:[19,7,"2d6-2",4,1500,250,1,20,50,5,2500,350],
  heavyRecoilless:[22,7,"7d6",9,9000,1000,8,10,150,15,10500,1150],
  superRocket:[23,9,"9d6",2,15000,150,1,1,0,0,15000,150]
};
// key: [page, cost, weight, spaces]
const GEAR={compactTelevision:[67,700,0,0],deluxeGalley:[72,2000,500,8]};

test("each weapon carries its entry's numbers and totals to the table's loaded cost and weight",()=>{
  for(const [key,[page,toHit,damage,dp,cost,weight,spaces,shots,perShot,shotWeight,loadedCost,loadedWeight]] of Object.entries(WEAPONS)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([preset.type,data.kind,data.toHit,data.damage,data.durability,data.cost,data.weight,data.spaces,data.ammunition,data.ammoCost,data.ammoWeight],
      ["weapon","projectile",toHit,damage,{value:dp,max:dp},cost,weight,spaces,{value:shots,max:shots},perShot,shotWeight],key);
    assert.equal(data.cost+data.ammunition.max*data.ammoCost,loadedCost,key);
    assert.equal(data.weight+data.ammunition.max*data.ammoWeight,loadedWeight,key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
  }
  // The same weapons loaded with another round are separate entries (tests/catalogue-rounds.test.mjs);
  // heavyRotary, autoGrenadeLauncher, commLaser, heavyMine, sand and hot smoke have their own behavioral suites.
  // Magazines of the book's rocket: tests/rocket-magazines.test.mjs.
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].type==="weapon"&&!PRESETS[key].system.rocketMagazine&&sourceOf(PRESETS[key]).publication===BOOK&&!PRESETS[key].flags["ballistic-asphalt"].ammunition).sort(),[...Object.keys(WEAPONS),"autoGrenadeLauncher","chaffDischarger","commLaser","dualHeavyMine","fakeDischarger","foamDischarger","heavyMine","heavyMineProximityFuse","heavyRotary","heavySmokeHotSmoke","hotSmokeDischarger","oilGunSand","paintGunSand","remoteHeavyMine","sandDischarger","smokeHotSmoke","smokeStreamerHotSmoke"].sort());
  assert.equal(militaryOf(PRESETS.lightGun),false);
  assert.equal(militaryOf(PRESETS.heavyGun),false);
  assert.equal(militaryOf(PRESETS.heavyRotary),false);
  assert.equal(militaryOf(PRESETS.heavyRecoilless),true);
  assert.equal(militaryOf(PRESETS.heavyRecoillessShapedCharge),true);
  assert.equal(militaryOf(PRESETS.superRocket),true);
  assert.equal(militaryOf(PRESETS.superRocketArmorPiercing),true);
  assert.equal(militaryOf(PRESETS.autoGrenadeLauncher),true);
  assert.equal(presetListLabel(PRESETS.heavyRecoilless),"Heavy recoilless rifle · Military · Catalog from Hell p. 22");
  assert.equal(presetListLabel(PRESETS.heavyRecoillessShapedCharge),"Heavy recoilless rifle, shaped-charge shells · Military · Catalog from Hell p. 29");
  assert.equal(presetListLabel(PRESETS.superRocket),"Super rocket · Military · Catalog from Hell p. 23");
  assert.equal(auditEquipmentPresets().ok,true);
});

test("effects follow the entries: area effect for the guns, a 2-inch burst for the launcher and the rocket",()=>{
  const pick=(key,...fields)=>fields.map(field=>PRESETS[key].system[field]);
  assert.deepEqual(pick("lightGun","areaEffect","burst","explosive"),[true,undefined,undefined]);
  assert.deepEqual(pick("heavyGun","areaEffect","burst","explosive"),[true,undefined,undefined]);
  assert.deepEqual(pick("heavyRecoilless","burst","burstRadius","explosive","disposable"),[true,2,undefined,undefined]);
  assert.deepEqual(pick("superRocket","burst","burstRadius","explosive","disposable","repairClass"),[true,2,true,true,"rocket"]);
  assert.deepEqual(burstSpecification(PRESETS.heavyRecoilless.system),{radius:2,reference:{publication:BOOK,page:201,fields:["burstRadius"]}});
  assert.deepEqual(burstSpecification(PRESETS.superRocket.system),{radius:2,reference:{publication:BOOK,page:202,fields:["burstRadius"]}});
  assert.deepEqual(["lightGun","heavyGun","heavyRecoilless","superRocket"].map(key=>weaponDeclarationClass(PRESETS[key].system)),["smallBore","smallBore","largeBore","rocket"]);
  // The rounds this book's own pages sell for them are entered; the Compendium's other rounds are not.
  const rounds=key=>Object.entries(AMMUNITION_VARIANTS).filter(([,variant])=>variant.weapons.includes(key)).map(([name])=>name).sort();
  assert.deepEqual(Object.keys(WEAPONS).map(rounds),[["antipersonnel","explosiveRounds","highDensity","incendiary","tracer","training"],["antipersonnel","explosiveRounds","highDensity","incendiary","tracer","training"],["shapedCharge","squashHead","training"],["armorPiercing","foamRocket","incendiaryWarhead","training"]]);
});

test("the two gear items are carried parts with a price, weight and size and no effect",()=>{
  const empty=construction({body:"van"});
  for(const [key,[page,cost,weight,spaces]] of Object.entries(GEAR)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([preset.type,data.kind,data.cost,data.weight,data.spaces,data.durability],["component","carriedGear",cost,weight,spaces,{value:1,max:1}],key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],["carried"],key);
    const built=construction({body:"van",items:[preset]});
    assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.usedSpaces-empty.usedSpaces,built.handlingClass,built.acceleration],[cost,weight,spaces,empty.handlingClass,empty.acceleration],key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].type==="component"&&PRESETS[key].system.kind==="carriedGear"&&sourceOf(PRESETS[key]).publication===BOOK).sort(),Object.keys(GEAR).sort());
});

test("construction counts each weapon loaded, and the eight-space launcher fills one facing of a van",()=>{
  const empty=construction({body:"van"});
  for(const [key,[,,,,,,spaces,,,,loadedCost,loadedWeight]] of Object.entries(WEAPONS)) {
    const built=construction({body:"van",items:[PRESETS[key]]});
    assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.usedSpaces-empty.usedSpaces],[loadedCost,loadedWeight,spaces],key);
  }
  const facing="Weapon space on a facing exceeds one third of body space.";
  assert.equal(construction({body:"van",chassis:"extraHeavy",wheels:6,plant:"car6",items:[PRESETS.heavyRecoilless]}).errors.includes(facing),false);
  assert.equal(construction({body:"luxury",items:[PRESETS.heavyRecoilless]}).errors.includes(facing),true);
});

test("a world lists and installs them only when it allows the catalogue",async()=>{
  const keys=[...Object.keys(WEAPONS),...Object.keys(GEAR)].sort();
  assert.equal(searchEquipment("").some(entry=>keys.includes(entry.value)),false);
  assert.equal(searchEquipment("","",{allowed:allowedPublications({"compendium-2e-1990":true})}).some(entry=>keys.includes(entry.value)),false,"another book's setting does not list them");
  assert.deepEqual(searchEquipment("","",{allowed:allowedPublications({[BOOK]:true})}).map(entry=>entry.value).filter(key=>keys.includes(key)).sort(),keys);
  const person=driver("Owner"),car=vehicle("Car",person);game.actors.push(person,car);
  await assert.rejects(command("preset",car,{preset:"lightGun"}),/Catalog from Hell \(1992\), which this world does not allow/);
  allow();
  await command("preset",car,{preset:"lightGun"});
  assert.deepEqual(car.items.at(-1).flags["ballistic-asphalt"].source,{publication:BOOK,page:19});
});

test("the light gun fires like any gun: to hit 7, one die less 1, one round spent",async()=>{
  allow();
  const gunner=driver("Gunner"),other=driver("Other"),car=vehicle("Car",gunner),mark=vehicle("Target",other);
  game.actors.push(gunner,other,car,mark);token(car,0,400,0);const target=token(mark,0,200,0);canvas.scene=scene;
  await command("preset",car,{preset:"lightGun"});const weapon=car.items.at(-1);
  await command("start");
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}if(this.formula==="1d6-1"){this.total=4;this.dice=[{results:[{result:5,active:true}]}];}return this;}};
  const report=await command("attack",car,{itemId:weapon.id,person:gunner.id,targetUuid:target.uuid,side:"rear"});
  assert.match(report,/vs 7/);assert.equal(weapon.system.ammunition.value,19);
  const before=mark.system.armor.rear.value;
  await command("next");assert.equal(mark.system.armor.rear.value,before-4);
});
