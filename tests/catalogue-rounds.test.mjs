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
import {explosiveRound,metalLossThreshold} from "../module/rules/explosive-rounds.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-from-hell-1992",COMPENDIUM="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [weapon, round, page, damage, weapon price, weapon weight, price of a round, weight of a round]
const ROWS={
  lightGunAntipersonnel:["lightGun","antipersonnel",27,"1d6-1",850,100,100,2.5],
  heavyGunAntipersonnel:["heavyGun","antipersonnel",27,"2d6-2",1500,250,250,5],
  heavyRotaryAntipersonnel:["heavyRotary","antipersonnel",27,"4d6",7000,650,375,15],
  // Explosive rounds (p. 28): twice the price and weight of a shot. Sacha, 2026-12-25: these guns get them.
  lightGunExplosiveRounds:["lightGun","explosiveRounds",28,"1d6-1",850,100,40,5],
  heavyGunExplosiveRounds:["heavyGun","explosiveRounds",28,"2d6-2",1500,250,100,10],
  heavyRotaryExplosiveRounds:["heavyRotary","explosiveRounds",28,"4d6",7000,650,150,30],
  lightGunHighDensity:["lightGun","highDensity",29,"1d6",850,100,40,5],
  heavyGunHighDensity:["heavyGun","highDensity",29,"2d6",1500,250,100,10],
  heavyRotaryHighDensity:["heavyRotary","highDensity",29,"4d6+4",7000,650,150,30],
  lightGunTracer:["lightGun","tracer",30,"1d6-2",850,100,20,2.5],
  heavyGunTracer:["heavyGun","tracer",30,"2d6-4",1500,250,50,5],
  heavyRotaryTracer:["heavyRotary","tracer",30,"4d6-4",7000,650,75,15],
  heavyRecoillessShapedCharge:["heavyRecoilless","shapedCharge",29,"7d6+7",9000,1000,225,15],
  // Squash-head (p. 29) and incendiary (p. 30): the catalogue's price factors, which match the Compendium's, with
  // the Compendium's rule (Sacha, 2026-12-25).
  heavyRecoillessSquashHead:["heavyRecoilless","squashHead",29,"7d6",9000,1000,225,15],
  lightGunIncendiary:["lightGun","incendiary",30,"1d6-1",850,100,30,2.5],
  heavyGunIncendiary:["heavyGun","incendiary",30,"2d6-2",1500,250,75,5],
  heavyRotaryIncendiary:["heavyRotary","incendiary",30,"4d6",7000,650,112.5,15],
  superRocketArmorPiercing:["superRocket","armorPiercing",30,"9d6+9",22500,150,0,0],
  lightGunTraining:["lightGun","training",30,"0",850,100,1,2.5],
  heavyGunTraining:["heavyGun","training",30,"0",1500,250,1,5],
  heavyRotaryTraining:["heavyRotary","training",30,"0",7000,650,1,15],
  heavyRecoillessTraining:["heavyRecoilless","training",30,"0",9000,1000,1,15],
  superRocketTraining:["superRocket","training",30,"0",7500,150,0,0],
  // p. 32: twice the rocket's price, half again its weight, a point a die.
  superRocketIncendiaryWarhead:["superRocket","incendiaryWarhead",32,"9d6+9",30000,225,0,0],
  // pp. 15, 34-35, 38: heavy spider mines, antipersonnel & chemical mines, incendiary spikes, hot smoke rockets.
  heavyMineWideTriggerMines:["heavyMine","wideTriggerMines",15,"2d6+1",1500,250,300,20],
  mineAntipersonnelMines:["mine","antipersonnelMines",34,"1d6",500,150,25,3],
  mineSmokeMines:["mine","smokeMines",35,"0",500,150,45,5],
  minePaintMines:["mine","paintMines",35,"0",500,150,45,5],
  mineTearGasMines:["mine","tearGasMines",35,"0",500,150,125,5],
  mineHotSmokeMines:["mine","hotSmokeMines",35,"0",500,150,55,5],
  spikesIncendiarySpikes:["spikes","incendiarySpikes",35,"1d6-1",100,25,50,5],
  miniRocketHotSmokeRocket:["miniRocket","hotSmokeRocket",38,"0",75,20,0,0],
  lightRocketHotSmokeRocket:["lightRocket","hotSmokeRocket",38,"0",112.5,25,0,0],
  mediumRocketHotSmokeRocket:["mediumRocket","hotSmokeRocket",38,"0",210,50,0,0],
  rocketHotSmokeRocket:["rocket","hotSmokeRocket",38,"0",300,100,0,0],
  rocketPodHotSmokeRocket:["rocketPod","hotSmokeRocket",38,"0",675,150,0,0],
  microLauncherHotSmokeRocket:["microLauncher","hotSmokeRocket",38,"0",750,100,30,2.5],
  launcherHotSmokeRocket:["launcher","hotSmokeRocket",38,"0",1000,200,52.5,5],
  // pp. 31-32: foam rockets at 1/2x rocket cost, same weight.
  miniRocketFoamRocket:["miniRocket","foamRocket",31,"0",25,20,0,0],
  lightRocketFoamRocket:["lightRocket","foamRocket",31,"0",37.5,25,0,0],
  mediumRocketFoamRocket:["mediumRocket","foamRocket",31,"0",70,50,0,0],
  rocketFoamRocket:["rocket","foamRocket",31,"0",100,100,0,0],
  rocketPodFoamRocket:["rocketPod","foamRocket",31,"0",225,150,0,0],
  microLauncherFoamRocket:["microLauncher","foamRocket",31,"0",750,100,10,2.5],
  launcherFoamRocket:["launcher","foamRocket",31,"0",1000,200,17.5,5],
  variablePodFoamRocket:["variablePod","foamRocket",31,"0",2000,200,17.5,7.5],
  superRocketFoamRocket:["superRocket","foamRocket",31,"0",7500,150,0,0],
  wireMissileFoamRocket:["wireMissile","foamRocket",31,"0",1000,100,0,0],
  radarMissileFoamRocket:["radarMissile","foamRocket",31,"0",1500,100,0,0]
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
    assert.deepEqual([...equipmentGateFor(key).readyActions],[["mine","heavyMine","spikes"].includes(data.kind)?"dropHazard":"standardFire"],key);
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
  // The Compendium's version of each: the shell costs metal a point on a die of 4 or more and sends nothing on; the
  // incendiary round loses 1 point against fireproof armor only, with fire modifier 2 for one turn.
  assert.deepEqual([system("heavyRecoillessSquashHead").metalLossFrom,system("heavyRecoillessSquashHead").burst,burstSpecification(system("heavyRecoillessSquashHead")).radius],[4,true,2]);
  assert.deepEqual(["lightGunIncendiary","heavyGunIncendiary"].map(key=>[system(key).fireModifier,system(key).burnDuration,system(key).fireproofLess]),[[2,1,1],[2,1,1]]);
  assert.deepEqual(["lightGunExplosiveRounds","heavyGunExplosiveRounds"].map(key=>[explosiveRound(system(key)),metalLossThreshold(system(key)),Boolean(system(key).burst)]),[[true,5,false],[true,5,false]]);
  const changed=["damage","cost","weight","ammoCost","ammoWeight","burst","burstRadius","antipersonnel","tracer","training","metalLossFrom","fireModifier","burnDuration","fireproofLess","halfBurst","fieldLoad","smokeLine","foamSize"];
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
  // The nine-die rocket's incendiary warhead (p. 32): fire modifier 6 and burn duration 4 as printed, and the
  // point a die that fireproof armor does not take.
  const warhead=PRESETS.superRocketIncendiaryWarhead.system;
  assert.deepEqual([warhead.fireModifier,warhead.burnDuration,warhead.fireproofLess],[6,4,9]);
  assert.deepEqual([warhead.burst,warhead.burstRadius,warhead.explosive,warhead.disposable],[true,2,true,true]);
  assert.deepEqual([PRESETS.rocketIncendiaryWarhead.system.fireModifier,PRESETS.rocketIncendiaryWarhead.system.burnDuration],[4,3],"the Compendium's rockets keep their own numbers");
});

test("a light gun's high-density round rolls a full die, and its antipersonnel round doubles on a person on foot",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),w=driver("Walker"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:40,max:40};
  game.actors.push(p,q,w,a,b);
  // Keep the target car within the 1"x0.5" car's ±26.565° front diagonal arc (issue #839).
  token(a,0,500,0);const car=token(b,120,200,180),walker=token(w,0,200,0);canvas.scene=scene;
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

// Sacha, 2026-12-25: where this book words the incendiary round and squash-head shell differently, the Compendium's
// version governs.
test("in play the light gun's incendiary round loses its point to fireproof armor only, never to metal",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"lightGun"});const plain=a.items.at(-1);
  await command("preset",a,{preset:"lightGunIncendiary"});const hot=a.items.at(-1);
  await command("build",a);await command("start");
  b.system.armor.front.value=30;
  const shoot=async item=>{
    const before={...b.system.armor.front};
    await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});await phases(5);
    return [(before.metal??0)-(b.system.armor.front.metal??0),before.value-b.system.armor.front.value];
  };
  const normal=await shoot(plain);
  assert.deepEqual(normal,[0,2],"one die less one");
  assert.deepEqual(await shoot(hot),normal,"plastic armor takes the full damage");
  b.system.armor.front.metal=1;b.system.armor.front.metalMax=1;
  // The metal stops 1 point of the 2 and keeps its point (one die showing 3).
  assert.deepEqual(await shoot(hot),[0,1],"metal armor treats it as a plain round");
  assert.deepEqual(await shoot(plain),[0,1]);
  b.system.armor.front.metal=0;b.system.armor.front.metalMax=0;b.system.design.armorType="fireproof";
  assert.deepEqual(await shoot(hot),[0,1],"fireproof armor takes 1 point less");
  assert.deepEqual(await shoot(plain),[0,2]);
});

test("in play the seven-die launcher's squash-head shell costs metal a point on a 4 and sends nothing extra through",async t=>{
  allow();
  // Every die in this test comes up 4.
  const Fixed=globalThis.Roll;t.after(()=>{globalThis.Roll=Fixed;});
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();const match=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);if(match){const values=Array(Number(match[1])).fill(4);this.total=values.reduce((x,y)=>x+y,0)+Number(match[2]??0);this.dice=[{results:values.map(result=>({result,active:true}))}];}return this;}};
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"heavyRecoillessSquashHead"});const squash=a.items.at(-1);
  await command("preset",a,{preset:"heavyRecoilless"});const plain=a.items.at(-1);
  // Two of these launchers fit no car, so the vehicle is left unbuilt: the shots are what is tested.
  await command("start");
  const shoot=async item=>{
    b.system.armor.front.metal=20;b.system.armor.front.metalMax=20;b.system.armor.front.value=60;
    await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});await phases(5);
    return [20-b.system.armor.front.metal,60-b.system.armor.front.value];
  };
  assert.deepEqual(await shoot(plain),[0,8],"7d6 = 28: metal stops 20 and keeps its points, plastic takes 8");
  assert.deepEqual(await shoot(squash),[7,8],"each of the seven 4s costs the metal a point; the plastic still takes only 8");
});
