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
import {penetrateArmor,fireproofLessFor,onFootDamage,sustainedLimit,nextSustained,attackModifiers} from "../module/rules/combat.mjs";
import {areaSweepDamage} from "../module/rules/area-sweeps.mjs";
import {tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [page, damage, cost per shot, weight per shot, loaded cost, loaded weight] from the pp. 34-35 list.
const LISTED={
  gunHighDensity:[80,"1d6+1",50,5,2000,250],
  rotaryHighDensity:[80,"2d6+2",70,10,3400,550],
  // Explosive rounds (p. 80; the list on p. 34 prints these loaded totals); their burst is in tests/explosive-rounds.test.mjs.
  gunExplosiveRounds:[80,"1d6",50,5,2000,250],
  rotaryExplosiveRounds:[80,"2d6",70,10,3400,550],
  cannonHighDensity:[80,"3d6+3",150,20,8000,700],
  recoillessShapedCharge:[80,"2d6+2",52.5,5,2025,350],
  antiArmorShapedCharge:[80,"3d6+3",75,10,2750,700],
  antiArmorSabot:[80,"3d6+6",100,15,3000,750],
  tankGunShapedCharge:[80,"8d6+8",150,20,11500,1400],
  tankGunSabot:[80,"8d6+16",200,30,12000,1500],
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
// Loads for the dropped weapons change the field they lay and have their own tests (tests/dropped-loads.test.mjs).
// Training paint rounds have their own tests too (tests/training-rounds.test.mjs), and so have the 1992 catalogue's
// rounds for its own weapons (tests/catalogue-rounds.test.mjs) smoke rockets (tests/smoke-rockets.test.mjs) and flare rounds (tests/flare-rounds.test.mjs).
const variants=Object.entries(PRESETS).filter(([,preset])=>preset.flags["ballistic-asphalt"].ammunition&&!preset.system.fieldLoad&&!preset.system.training&&!preset.system.smokeLine&&!preset.system.flare&&preset.flags["ballistic-asphalt"].source.publication===BOOK);

// Incendiary loads, read from the p. 81 text.
// key: [damage, weapon cost, weight, cost per shot, weight per shot, fire modifier, burn duration, less to fireproof]
const INCENDIARY={
  // Rounds: half again the price, same weight, normal damage, 1 less to fireproof armor, fire modifier 2 for 1 turn.
  gunIncendiary:["1d6",1000,150,37.5,2.5,2,1,1],
  rotaryIncendiary:["2d6",2000,350,52.5,5,2,1,1],
  cannonIncendiary:["3d6",6500,500,112.5,10,2,1,1],
  // Single rockets: twice the price, half again the weight, +1 a die that fireproof armor does not take.
  miniRocketIncendiaryWarhead:["1d6",100,30,0,0,1,0,1],
  lightRocketIncendiaryWarhead:["1d6+1",150,37.5,0,0,2,1,1],
  mediumRocketIncendiaryWarhead:["2d6+2",280,75,0,0,3,2,2],
  rocketIncendiaryWarhead:["3d6+3",400,150,0,0,4,3,3],
  // The pod changes as a single rocket does; each of its six rockets adds half a fire point for one turn.
  rocketPodIncendiaryWarhead:["1d6+1",900,225,0,0,0.5,1,1],
  // Launcher rounds have their own printed rows: 1d+1 at $35 and 6 lb; 2d+2 at $60 and 11 lb.
  microLauncherIncendiaryWarhead:["1d6+1",750,100,35,6,2,1,1],
  launcherIncendiaryWarhead:["2d6+2",1000,200,60,11,3,2,2]
};

// Squash-head shells (p. 81): same damage and weight, half again the price, metal armor lost on a die of 4 or more.
// key: [damage, cost per shot, weight per shot]
const SQUASH_HEAD={
  recoillessSquashHead:["2d6",52.5,5],
  antiArmorSquashHead:["3d6",75,10],
  heavyCannonSquashHead:["4d6",150,10],
  tankGunSquashHead:["8d6",150,20]
};

// Antipersonnel rounds (p. 80): five times the price of a round, same weight and damage.
// key: [damage, cost per shot, weight per shot]
const ANTIPERSONNEL={
  gunAntipersonnel:["1d6",125,2.5],
  rotaryAntipersonnel:["2d6",175,5]
};

// Tracer rounds (p. 81): same price and weight, 1 less on every die.
// key: [damage, cost per shot, weight per shot]
const TRACER={
  gunTracer:["1d6-1",25,2.5],
  rotaryTracer:["2d6-2",35,5],
  cannonTracer:["3d6-3",75,10]
};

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
  assert.deepEqual(variants.map(([key])=>key).sort(),[...Object.keys(LISTED),...Object.keys(ARMOR_PIERCING),...Object.keys(INCENDIARY),...Object.keys(SQUASH_HEAD),...Object.keys(ANTIPERSONNEL),...Object.keys(TRACER)].sort());
  const changed=["damage","cost","weight","ammoCost","ammoWeight","burst","burstRadius","fireModifier","burnDuration","fireproofLess","metalLossFrom","antipersonnel","tracer","halfBurst"];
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
  assert.equal(shown[0].label.endsWith(" · Compendium 1990 p. 80"),true);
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

test("incendiary loads carry the p. 81 numbers",()=>{
  for(const [key,[damage,cost,weight,perShot,shotWeight,fireModifier,burnDuration,less]] of Object.entries(INCENDIARY)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:81},key);
    assert.deepEqual([data.damage,data.cost,data.weight,data.ammoCost,data.ammoWeight,data.fireModifier,data.burnDuration,data.fireproofLess],[damage,cost,weight,perShot,shotWeight,fireModifier,burnDuration,less],key);
  }
  // The book's loaded magazine for the twin-die launcher: $650 and 125 lb for ten rounds and the magazine.
  const launcher=PRESETS.launcherIncendiaryWarhead.system;
  assert.deepEqual([launcher.ammunition.max*launcher.ammoCost+50,launcher.ammunition.max*launcher.ammoWeight+15],[650,125]);
  assert.equal(PRESETS.rocketPodIncendiaryWarhead.system.rockets,6);
  assert.equal(Object.values(PRESETS).some(preset=>preset.system.fireproofLess&&!preset.system.rocketMagazine&&!preset.flags["ballistic-asphalt"].ammunition),false);
  const tripod=tripodWeapon("gunIncendiary").system;
  assert.deepEqual([tripod.fireproofLess,tripod.fireModifier,tripod.burnDuration],[1,2,1],"a tripod keeps the round's numbers");
});

test("fireproof armor takes the points off an incendiary hit; other armor and what lies behind do not",()=>{
  assert.equal(fireproofLessFor({fireproofLess:2},"fireproof"),2);
  assert.equal(fireproofLessFor({fireproofLess:2},"reflectiveFireproof"),2);
  assert.equal(fireproofLessFor({fireproofLess:2},"plastic"),0);
  assert.equal(fireproofLessFor({fireproofLess:2},"reflective"),0);
  assert.equal(fireproofLessFor({},"fireproof"),0);
  const through=input=>{const {plastic,metal,remaining}=penetrateArmor(input);return [plastic,metal,remaining];};
  assert.deepEqual(through({amount:5,plastic:10,fireproofLess:1}),[6,0,0],"5 points, 1 less: the armor loses 4");
  assert.deepEqual(through({amount:5,plastic:10}),[5,0,0]);
  assert.deepEqual(through({amount:8,plastic:3,fireproofLess:2}),[0,0,3],"6 reach the armor, 3 go through");
  assert.deepEqual(through({amount:1,plastic:3,fireproofLess:2}),[3,0,0],"never below nothing");
  assert.deepEqual(through({amount:5,plastic:0,fireproofLess:2}),[0,0,5],"no armor left: normal damage inside");
  assert.deepEqual(through({amount:5,plastic:4,metal:3,dice:[5],fireproofLess:1}),[3,3,0],"metal takes its normal share first");
  assert.throws(()=>penetrateArmor({amount:5,plastic:4,fireproofLess:-1}),/Damage\/armor/);
});

test("an incendiary gun strips one point less from a fireproof car and still sets its fire modifier past the armor only",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"gunIncendiary"});const hot=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const plain=a.items.at(-1);
  await command("build",a);await command("start");
  const shoot=async item=>{
    const before=b.system.armor.front.value;
    const queued=Number(/(\d+) damage queued/.exec(await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20}))[1]);
    await phases(5);
    return {queued,lost:before-b.system.armor.front.value};
  };
  const normal=await shoot(plain);
  assert.equal(normal.lost,normal.queued);
  const plastic=await shoot(hot);
  assert.deepEqual(plastic,normal,"plastic armor takes an incendiary round's full damage");
  assert.deepEqual(b.system.turnState.fireEffects.at(-1).modifier,2);
  b.system.design.armorType="fireproof";b.system.turnState.fireEffects=[];
  const fireproof=await shoot(hot);
  assert.deepEqual([fireproof.queued,fireproof.lost],[normal.queued,normal.queued-1]);
  assert.equal(b.system.turnState.fireEffects.length,0,"nothing got past the fireproof armor, so no fire modifier");
  assert.deepEqual(await shoot(plain),normal,"a plain round is not reduced by fireproof armor");
  // With one point of armor left the round gets through, and the fire modifier applies.
  b.system.armor.front.value=1;b.system.turnState.fireEffects=[];
  const past=await shoot(hot);
  assert.equal(past.lost,1);
  assert.equal(b.system.turnState.fireEffects.at(-1).modifier,2);
});

test("squash-head shells carry the p. 81 numbers and keep the weapon's burst",()=>{
  for(const [key,[damage,perShot,shotWeight]] of Object.entries(SQUASH_HEAD)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:81},key);
    assert.deepEqual([data.damage,data.ammoCost,data.ammoWeight,data.metalLossFrom],[damage,perShot,shotWeight,4],key);
    assert.deepEqual([data.cost,data.weight,data.burst],[base.cost,base.weight,true],key);
  }
  assert.equal(tripodWeapon("recoillessSquashHead").system.metalLossFrom,4,"a tripod keeps the shell's number");
  assert.equal(Object.values(PRESETS).some(preset=>preset.system.metalLossFrom&&preset.flags["ballistic-asphalt"].ammunition?.variant!=="squashHead"),false);
});

test("metal armor loses a point for each die at or above the shell's number",()=>{
  const lost=input=>penetrateArmor({amount:12,metal:5,...input}).metalLoss;
  assert.equal(lost({dice:[4,4,5,6]}),1,"a plain round: only the 6");
  assert.equal(lost({dice:[4,4,5,6],burst:true}),2,"a burst weapon: 5 and 6");
  assert.equal(lost({dice:[3,4,4,5,6],burst:true,metalLossFrom:4}),4,"squash-head: 4, 5 and 6, never the 3");
  assert.equal(penetrateArmor({amount:12,metal:2,dice:[4,5,6],burst:true,metalLossFrom:4}).metalLoss,2,"never more than the metal there is");
  assert.equal(penetrateArmor({amount:9,metal:3,plastic:10,dice:[4,4],burst:true,metalLossFrom:4}).plastic,4,"metal still stops 3, so plastic takes 6");
  assert.throws(()=>penetrateArmor({amount:5,metal:2,metalLossFrom:7}),/threshold/);
});

test("a squash-head shell strips metal on a rolled 4 where the plain shell does not",async t=>{
  allow();
  // Every die in this test comes up 4.
  const Fixed=globalThis.Roll;t.after(()=>{globalThis.Roll=Fixed;});
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();const match=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);if(match){const values=Array(Number(match[1])).fill(4);this.total=values.reduce((a,b)=>a+b,0)+Number(match[2]??0);this.dice=[{results:values.map(result=>({result,active:true}))}];}return this;}};
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"recoillessSquashHead"});const squash=a.items.at(-1);
  await command("preset",a,{preset:"recoilless"});const plain=a.items.at(-1);
  await command("build",a);await command("start");
  b.system.armor.front.metal=5;b.system.armor.front.metalMax=5;
  const shoot=async item=>{
    const before={...b.system.armor.front};
    await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
    await phases(5);
    return [before.metal-b.system.armor.front.metal,before.value-b.system.armor.front.value];
  };
  assert.deepEqual(await shoot(plain),[0,3],"2d6 = 8: metal stops 5 and keeps its points, plastic takes 3");
  assert.deepEqual(await shoot(squash),[2,3],"the same 8, and both 4s cost the metal a point");
});

test("antipersonnel rounds carry the p. 80 numbers",()=>{
  for(const [key,[damage,perShot,shotWeight]] of Object.entries(ANTIPERSONNEL)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:80},key);
    assert.deepEqual([data.damage,data.ammoCost,data.ammoWeight,data.antipersonnel],[damage,perShot,shotWeight,true],key);
    assert.deepEqual([data.cost,data.weight,data.areaEffect],[base.cost,base.weight,true],key);
  }
  assert.equal(tripodWeapon("gunAntipersonnel").system.antipersonnel,true,"a tripod keeps the round");
  assert.equal(Object.values(PRESETS).some(preset=>preset.system.antipersonnel&&preset.flags["ballistic-asphalt"].ammunition?.variant!=="antipersonnel"),false);
});

test("antipersonnel damage doubles on a person on foot and is not halved in a sweep",()=>{
  assert.equal(onFootDamage(3,{antipersonnel:true}),6);
  assert.equal(onFootDamage(3,{}),3);
  assert.equal(onFootDamage(3,undefined),3);
  assert.equal(areaSweepDamage(3),2,"a sweep halves, rounding up");
  assert.equal(areaSweepDamage(3,{antipersonnel:true}),3,"full damage to everyone in the area");
  assert.equal(areaSweepDamage(0,{antipersonnel:true}),0);
});

test("an antipersonnel gun does double damage to a person on foot, full damage in a sweep and normal damage to a car",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),w1=driver("Walker A"),w2=driver("Walker B"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  for(const walker of [w1,w2]){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:40,max:40};}
  game.actors.push(p,q,w1,w2,a,b);
  // Keep the target car within the 1"x0.5" car's ±26.565° front diagonal arc (issue #839).
  token(a,0,500,0);const car=token(b,120,200,180),t1=token(w1,0,200,0),t2=token(w2,40,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"gunAntipersonnel"});const hot=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const plain=a.items.at(-1);
  await command("build",a);await command("start");
  const armor=()=>[w1.system.bodyArmor.value,w2.system.bodyArmor.value];
  const after=async act=>{const before=armor();await act();await phases(5);return armor().map((value,index)=>before[index]-value);};
  const aimed=item=>()=>command("attack",a,{itemId:item.id,person:p.id,targetUuid:t1.uuid,targetType:"pedestrian",modifier:20});
  const sweep=item=>()=>command("areaSweep",a,{itemId:item.id,person:p.id,targetUuids:[t1.uuid,t2.uuid],modifier:20});
  // The fixture's die is always 3.
  assert.deepEqual(await after(aimed(plain)),[3,0]);
  assert.deepEqual(await after(aimed(hot)),[6,0],"double on a person on foot");
  assert.deepEqual(await after(sweep(plain)),[2,2],"a plain sweep halves, rounding up");
  assert.deepEqual(await after(sweep(hot)),[3,3],"an antipersonnel sweep does full damage to each");
  const total=()=>Object.values(b.system.armor).reduce((sum,face)=>sum+face.value,0),beforeCar=total();
  await command("attack",a,{itemId:hot.id,person:p.id,targetUuid:car.uuid,modifier:20});await phases(5);
  assert.equal(beforeCar-total(),3,"normal damage to a vehicle");
});

test("tracer rounds carry the p. 81 numbers",()=>{
  for(const [key,[damage,perShot,shotWeight]] of Object.entries(TRACER)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:81},key);
    assert.deepEqual([data.damage,data.ammoCost,data.ammoWeight,data.tracer],[damage,perShot,shotWeight,true],key);
    assert.deepEqual([data.cost,data.weight],[base.cost,base.weight],key);
  }
  assert.equal(tripodWeapon("gunTracer").system.tracer,true,"a tripod keeps the round");
  assert.equal(Object.values(PRESETS).some(preset=>preset.system.tracer&&preset.flags["ballistic-asphalt"].ammunition?.variant!=="tracer"),false);
});

test("sustained fire reaches +3 on the third turn only with tracer rounds",()=>{
  const plain={},tracer={tracer:true};
  assert.deepEqual([sustainedLimit(plain),sustainedLimit(tracer),sustainedLimit(undefined)],[2,3,2]);
  // Stored after each turn's shot, for the next turn: second turn +1, third turn +2 or +3, and it stays there.
  assert.deepEqual([0,1,2].map(current=>nextSustained(current,plain)),[1,2,2]);
  assert.deepEqual([0,1,3].map(current=>nextSustained(current,tracer)),[1,3,3]);
  const bonus=input=>attackModifiers({range:5,...input}).sustained;
  assert.equal(bonus({sustained:3}),2,"a plain weapon never gets more than +2");
  assert.equal(bonus({sustained:3,sustainedMax:3}),3);
  assert.throws(()=>attackModifiers({range:5,sustainedMax:4}),/Sustained fire limit/);
});

test("a tracer gun earns +1 then +3 on the same target and rolls one less a die",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"gunTracer"});const hot=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const plain=a.items.at(-1);
  await command("build",a);await command("start");
  const fire=async item=>{const report=await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});await phases(5);return {used:Number(/"sustained":(\d)/.exec(report)[1]),stored:item.system.sustained,damage:Number(/(\d+) damage queued/.exec(report)[1])};};
  assert.deepEqual(await fire(hot),{used:0,stored:1,damage:2},"the fixture's 3, less 1");
  assert.deepEqual(await fire(hot),{used:1,stored:3,damage:2});
  assert.deepEqual(await fire(hot),{used:3,stored:3,damage:2},"the third turn's shot is rolled at +3");
  assert.deepEqual(await fire(plain),{used:0,stored:1,damage:3});
});
