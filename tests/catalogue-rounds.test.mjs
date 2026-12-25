// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): the rounds it sells for its own weapons (#27 step 3). Each weapon's entry names the
// rounds it takes (pp. 19, 22, 23) and the book prints each round's rule again (pp. 27, 29, 30); the weapon table
// (pp. 201-202) gives the loaded rows as a second reading. The fixture's die always shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS,ammunitionVariantKey,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-from-hell-1992",COMPENDIUM="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [weapon, round, page, damage, weapon price, weapon weight, price of a round, weight of a round]
const ROWS={
  lightGunAntipersonnel:["lightGun","antipersonnel",27,"1d6-1",850,100,100,2.5],
  heavyGunAntipersonnel:["heavyGun","antipersonnel",27,"2d6-2",1500,250,250,5],
  lightGunHighDensity:["lightGun","highDensity",29,"1d6",850,100,40,5],
  heavyGunHighDensity:["heavyGun","highDensity",29,"2d6",1500,250,100,10],
  lightGunTracer:["lightGun","tracer",30,"1d6-2",850,100,20,2.5],
  heavyGunTracer:["heavyGun","tracer",30,"2d6-4",1500,250,50,5],
  heavyRecoillessShapedCharge:["heavyRecoilless","shapedCharge",29,"7d6+7",9000,1000,225,15],
  superRocketArmorPiercing:["superRocket","armorPiercing",30,"9d6+9",22500,150,0,0],
  lightGunTraining:["lightGun","training",30,"0",850,100,1,2.5],
  heavyGunTraining:["heavyGun","training",30,"0",1500,250,1,5],
  heavyRecoillessTraining:["heavyRecoilless","training",30,"0",9000,1000,1,15],
  superRocketTraining:["superRocket","training",30,"0",7500,150,0,0]
};
const entries=Object.entries(PRESETS).filter(([,preset])=>preset.flags["ballistic-asphalt"].ammunition&&sourceOf(preset).publication===BOOK);

test("each of the catalogue's weapons is sold with the rounds its entry names, at the round's printed factors",()=>{
  assert.deepEqual(entries.map(([key])=>key).sort(),Object.keys(ROWS).sort());
  for(const [key,[weapon,round,page,damage,cost,weight,perShot,shotWeight]] of Object.entries(ROWS)) {
    const preset=PRESETS[key],data=preset.system;
    assert.equal(key,ammunitionVariantKey(weapon,round));
    assert.deepEqual(preset.flags["ballistic-asphalt"].ammunition,{variant:round,weapon},key);
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.damage,data.cost,data.weight,data.ammoCost,data.ammoWeight],[damage,cost,weight,perShot,shotWeight],key);
    assert.equal(preset.name,`${PRESETS[weapon].name}, ${AMMUNITION_VARIANTS[round].label}`);
    assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
  }
});

test("the rounds keep their rules: marks, burst and everything else about the weapon",()=>{
  const system=key=>PRESETS[key].system;
  assert.deepEqual(["lightGunAntipersonnel","heavyGunAntipersonnel"].map(key=>system(key).antipersonnel),[true,true]);
  assert.deepEqual(["lightGunTracer","heavyGunTracer"].map(key=>system(key).tracer),[true,true]);
  assert.deepEqual(["lightGunTraining","heavyGunTraining","heavyRecoillessTraining","superRocketTraining"].map(key=>system(key).training),[true,true,true,true]);
  // Shaped-charge shells, armor-piercing rockets and training rounds have no burst; the others keep the weapon's.
  for(const key of ["heavyRecoillessShapedCharge","superRocketArmorPiercing","heavyRecoillessTraining","superRocketTraining"]) {
    assert.deepEqual([system(key).burst,system(key).burstRadius,burstSpecification(system(key)).radius],[false,undefined,0],key);
    assert.equal(PRESETS[key].flags["ballistic-asphalt"].supplementalSources,undefined,key);
  }
  const changed=["damage","cost","weight","ammoCost","ammoWeight","burst","burstRadius","antipersonnel","tracer","training"];
  const rest=data=>Object.fromEntries(Object.entries(data).filter(([field])=>!changed.includes(field)));
  for(const [key,preset] of entries)assert.deepEqual(rest(preset.system),rest(PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system),key);
  assert.equal(system("superRocketArmorPiercing").explosive,true,"the rocket stays volatile");
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
});

test("the entries need only the catalogue allowed, and the Compendium's own entries are unchanged",()=>{
  const keys=Object.keys(ROWS);
  const shown=choices=>searchEquipment("","weapon",{allowed:allowedPublications(choices)}).map(entry=>entry.value).filter(key=>keys.includes(key));
  assert.deepEqual(shown({}),[]);
  assert.deepEqual(shown({[COMPENDIUM]:true}),[],"the Compendium alone does not sell them");
  assert.deepEqual(shown({[BOOK]:true}).sort(),[...keys].sort());
  assert.deepEqual(sourceOf(PRESETS.gunHighDensity),{publication:COMPENDIUM,page:80});
  assert.deepEqual(sourceOf(PRESETS.gunTraining),{publication:COMPENDIUM,page:90});
  // The incendiary round and squash-head shell follow other rules in this book and are not sold for its weapons.
  for(const key of ["lightGunIncendiary","heavyGunIncendiary","heavyRecoillessSquashHead","superRocketIncendiaryWarhead"])assert.equal(PRESETS[key],undefined,key);
});

test("a light gun's high-density round rolls a full die, and its antipersonnel round doubles on a person on foot",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),w=driver("Walker"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:40,max:40};
  game.actors.push(p,q,w,a,b);
  token(a,0,500,0);const car=token(b,300,200,180),walker=token(w,0,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"lightGun"});const plain=a.items.at(-1);
  await command("preset",a,{preset:"lightGunHighDensity"});const dense=a.items.at(-1);
  await command("preset",a,{preset:"lightGunAntipersonnel"});const hot=a.items.at(-1);
  await command("build",a);await command("start");
  const total=()=>Object.values(b.system.armor).reduce((sum,face)=>sum+face.value,0);
  const onCar=async item=>{const before=total();await command("attack",a,{itemId:item.id,person:p.id,targetUuid:car.uuid,modifier:20});await phases(5);return before-total();};
  assert.equal(await onCar(plain),2,"one die less one");
  assert.equal(await onCar(dense),3,"one point more for its die");
  const before=w.system.bodyArmor.value;
  await command("attack",a,{itemId:hot.id,person:p.id,targetUuid:walker.uuid,targetType:"pedestrian",modifier:20});await phases(5);
  assert.equal(before-w.system.bodyArmor.value,4,"twice the 2 a plain round does");
  assert.equal(saved.pending.length,0);
});
