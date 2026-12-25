// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 80-81: ammunition variants that change only a weapon's numbers (#27 step 3).
// The expected rows were read from the pp. 34-35 weapon list, which prints each loaded variant's damage, cost per
// shot, weight per shot and loaded totals. The entries are built from the factors in the pp. 80-81 text, so the two
// readings check each other.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS,ammunitionVariantKey,damageWithDieBonus,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {equipmentGateFor,auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {construction} from "../module/rules/construction.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [page, damage, cost per shot, weight per shot, loaded cost, loaded weight] from the pp. 34-35 list.
const LISTED={
  gunHighDensity:[80,"1d6+1",50,5,2000,250],
  rotaryHighDensity:[80,"2d6+2",70,10,3400,550],
  cannonHighDensity:[80,"3d6+3",150,20,8000,700],
  recoillessShapedCharge:[80,"2d6+2",52.5,5,2025,350],
  antiArmorShapedCharge:[80,"3d6+3",75,10,2750,700],
  antiArmorSabot:[80,"3d6+6",100,15,3000,750],
  flameHighTemperature:[81,"1d6+2",100,7.5,1500,525],
  heavyFlameHighTemperature:[81,"2d6+4",200,15,3250,800],
  lightFlameHighTemperature:[81,"1d6",60,4.5,950,295]
};
// The list gives armor-piercing rockets as factors only (p. 34: +1 a die, cost per shot x1.5; p. 80: normal weight).
// key: [damage, weapon cost, weight, cost per shot, weight per shot]
const ARMOR_PIERCING={
  rocketArmorPiercing:["3d6+3",300,100,0,0],
  mediumRocketArmorPiercing:["2d6+2",210,50,0,0],
  lightRocketArmorPiercing:["1d6+1",112.5,25,0,0],
  miniRocketArmorPiercing:["1d6",75,20,0,0],
  rocketPodArmorPiercing:["1d6+1",675,150,0,0],
  microLauncherArmorPiercing:["1d6+1",750,100,30,2.5],
  launcherArmorPiercing:["2d6+2",1000,200,52.5,5]
};
const variants=Object.entries(PRESETS).filter(([,preset])=>preset.flags["ballistic-asphalt"].ammunition);

test("a bonus for each die is added to the formula's modifier",()=>{
  assert.equal(damageWithDieBonus("1d6",1),"1d6+1");
  assert.equal(damageWithDieBonus("3d6",2),"3d6+6");
  assert.equal(damageWithDieBonus("1d6-1",1),"1d6");
  assert.equal(damageWithDieBonus("1d6-2",1),"1d6-1");
  assert.equal(damageWithDieBonus("2d6+3",1),"2d6+5");
  assert.equal(damageWithDieBonus("2",1),"2","a flat number has no dice");
  assert.equal(damageWithDieBonus("0",2),"0");
  assert.equal(damageWithDieBonus("1d6-2"),"1d6-2","no bonus leaves the formula alone");
});

test("each loaded variant matches its row in the pp. 34-35 list",()=>{
  for(const [key,[page,damage,perShot,shotWeight,loadedCost,loadedWeight]] of Object.entries(LISTED)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.damage,data.ammoCost,data.ammoWeight],[damage,perShot,shotWeight],key);
    assert.equal(data.cost+data.ammunition.max*data.ammoCost,loadedCost,key);
    assert.equal(data.weight+data.ammunition.max*data.ammoWeight,loadedWeight,key);
  }
});

test("armor-piercing rockets cost half again, weigh the same and add one point a die",()=>{
  for(const [key,[damage,cost,weight,perShot,shotWeight]] of Object.entries(ARMOR_PIERCING)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:80},key);
    assert.deepEqual([data.damage,data.cost,data.weight,data.ammoCost,data.ammoWeight],[damage,cost,weight,perShot,shotWeight],key);
  }
  assert.equal(PRESETS.rocketPodArmorPiercing.system.rockets,6);
});

test("exactly these weapon and variant pairs exist, and nothing else about the weapon changes",()=>{
  assert.deepEqual(variants.map(([key])=>key).sort(),[...Object.keys(LISTED),...Object.keys(ARMOR_PIERCING)].sort());
  const changed=["damage","cost","weight","ammoCost","ammoWeight","burst","burstRadius","fireModifier","burnDuration"];
  for(const [key,preset] of variants) {
    const {variant,weapon}=preset.flags["ballistic-asphalt"].ammunition,base=PRESETS[weapon],spec=AMMUNITION_VARIANTS[variant];
    assert.equal(key,ammunitionVariantKey(weapon,variant));
    assert.equal(spec.weapons.includes(weapon),true,key);
    assert.equal(preset.name,`${base.name}, ${spec.label}`);
    const rest=data=>Object.fromEntries(Object.entries(data).filter(([field])=>!changed.includes(field)));
    assert.deepEqual(rest(preset.system),rest(base.system),key);
    assert.equal(preset.system.damage,damageWithDieBonus(base.system.damage,spec.perDie),key);
  }
  assert.equal(new Set(Object.values(PRESETS).filter(preset=>preset.type==="weapon").map(preset=>weaponType(preset.system))).size,Object.values(PRESETS).filter(preset=>preset.type==="weapon").length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
});

test("burst and fire values follow pp. 31 and 80-81",()=>{
  // Shaped-charge, sabot and armor-piercing rounds lose the burst; high-density rounds keep the weapon's own.
  for(const [key,preset] of variants) {
    const {variant,weapon}=preset.flags["ballistic-asphalt"].ammunition,burst=burstSpecification(preset.system);
    if(AMMUNITION_VARIANTS[variant].noBurst)assert.deepEqual([preset.system.burst,burst.radius],[false,0],key);
    else assert.deepEqual(burst,burstSpecification(PRESETS[weapon].system),key);
  }
  assert.equal(burstSpecification(PRESETS.cannonHighDensity.system).radius,2);
  const fire=key=>[PRESETS[key].system.fireModifier,PRESETS[key].system.burnDuration];
  assert.deepEqual(fire("flameHighTemperature"),[5,1]);
  assert.deepEqual(fire("heavyFlameHighTemperature"),[6,1]);
  assert.deepEqual(fire("lightFlameHighTemperature"),[3,1]);
  assert.deepEqual(fire("flame"),[4,3],"the plain projector is unchanged");
  for(const [key,preset] of variants)assert.equal(preset.system.maxRange,PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system.maxRange,key);
});

test("the Classic weapons themselves are untouched and variants are hidden until the Compendium is allowed",()=>{
  assert.deepEqual([PRESETS.gun.system.damage,PRESETS.gun.system.ammoCost,PRESETS.gun.system.ammoWeight],["1d6",25,2.5]);
  assert.deepEqual([PRESETS.antiArmor.system.damage,PRESETS.antiArmor.system.burst,PRESETS.antiArmor.system.burstRadius],["3d6",true,2]);
  assert.deepEqual(sourceOf(PRESETS.gun),{publication:"classic-2014",page:55});
  const keys=variants.map(([key])=>key);
  assert.equal(searchEquipment().some(entry=>keys.includes(entry.value)),false);
  const shown=searchEquipment("high-density","weapon",{allowed:allowedPublications({[BOOK]:true})});
  assert.deepEqual(shown.map(entry=>entry.value).sort(),["cannonHighDensity","gunHighDensity","rotaryHighDensity"]);
  assert.equal(shown[0].label.endsWith(" · Compendium 1990"),true);
  for(const key of keys)assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
});

test("construction prices the loaded variant, and the high-density gun rolls 1d6+1",async()=>{
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[PRESETS.gunHighDensity]});
  assert.equal(built.cost-empty.cost,2000);
  assert.equal(built.weight-empty.weight,250);
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await assert.rejects(command("preset",a,{preset:"gunHighDensity"}),/which this world does not allow/);
  allow();
  await command("preset",a,{preset:"gunHighDensity"});const gun=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const plain=a.items.at(-1);
  await command("build",a);await command("start");
  // The fixture rolls the same die each time, so the two guns differ by exactly the bonus.
  const queued=async item=>Number(/(\d+) damage queued/.exec(await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20}))[1]);
  const dense=await queued(gun);
  await phases(5);
  assert.equal(dense,await queued(plain)+1);
  assert.equal(gun.system.ammunition.value,19);
});

test("reloading a high-density gun bills the variant's price for each missing round",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  allow();
  await command("preset",car,{preset:"gunHighDensity"});const gun=car.items.at(-1);
  gun.system.ammunition.value=14;
  car.system.service={fundsBase:1000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  await command("service",car,{operation:"reload",target:gun.id,person:person.id,tools:"basic"});
  assert.equal(gun.system.ammunition.value,20);
  assert.equal(car.system.service.log[0].cost,6*50);
});
