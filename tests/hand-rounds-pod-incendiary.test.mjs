// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 80-81: antipersonnel rounds for hand weapons and the incendiary six-rocket
// pod with its half-point fire modifier (#27 step 3). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalDamage,personalClip,personalLoadedPrice,installedClipBulk} from "../module/rules/personal-equipment.mjs";
import {ANTIPERSONNEL_HAND_WEAPONS,antipersonnelProfile,baseProfile} from "../module/rules/personal-rounds.mjs";
import {vestSlot} from "../module/rules/personal-storage.mjs";
import {fireEndTurn} from "../module/rules/combat.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
// Every 2d6 totals `attack`; every 1d6 shows `die`.
const fixDice=(attack,die)=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const total=this.formula==="2d6"?attack:this.formula==="1d6"?die:null;if(total!==null){this.total=total;this.dice=[{results:[{result:total,active:true}]}];}return this;}};};
beforeEach(resetGameplay);

test("the five hand weapons the page names are sold with antipersonnel rounds at five times the price of a round",()=>{
  assert.deepEqual([...ANTIPERSONNEL_HAND_WEAPONS].sort(),["heavyPistol","lightPistol","machinePistol","rifle","smg"]);
  for(const key of ANTIPERSONNEL_HAND_WEAPONS) {
    const base=PERSONAL_PRESETS[key],preset=PERSONAL_PRESETS[antipersonnelProfile(key)],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:80},key);
    assert.deepEqual(preset.flags["ballistic-asphalt"].ammunition,{variant:"antipersonnel",weapon:key});
    assert.equal(preset.name,`${base.name}, antipersonnel rounds`);
    assert.deepEqual([data.ammoCost,data.antipersonnel,data.personalProfile],[base.system.ammoCost*5,true,antipersonnelProfile(key)],key);
    const {ammoCost,antipersonnel,personalProfile,...rest}=data,{ammoCost:_a,personalProfile:_p,...plain}=base.system;
    assert.deepEqual(rest,plain,`${key}: nothing else about the weapon changes`);
    assert.equal(personalLoadedPrice(preset),base.system.cost+base.system.ammunition.max*base.system.ammoCost*5,key);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>PERSONAL_PRESETS[key].system.antipersonnel).sort(),ANTIPERSONNEL_HAND_WEAPONS.map(antipersonnelProfile).sort());
});

test("an antipersonnel round doubles what a person on foot takes and is normal against a tire or a vehicle",()=>{
  assert.equal(personalDamage(3,{antipersonnel:true}),6);
  assert.equal(personalDamage(0,{antipersonnel:true}),2,"the least a hit does to a person is 1, doubled");
  assert.equal(personalDamage(3),3);
  assert.equal(personalDamage(3,{target:"tire",antipersonnel:true}),3);
  assert.equal(personalDamage(4,{target:"vehicle",vehicleEffect:"half",antipersonnel:true}),2);
  assert.equal(personalDamage(4,{target:"vehicle",vehicleEffect:"none",antipersonnel:true}),0);
});

test("rules that go by the weapon itself read through the round: holster, clips and their bulk",()=>{
  assert.equal(baseProfile("smgAntipersonnel"),"smg");
  assert.equal(baseProfile("smg"),"smg");
  assert.equal(baseProfile("bazookaAntipersonnel"),"bazookaAntipersonnel","only listed weapons have the round");
  assert.equal(baseProfile(undefined),undefined);
  for(const key of ["lightPistol","heavyPistol","machinePistol"])assert.equal(vestSlot(PERSONAL_PRESETS[antipersonnelProfile(key)]),"pistol",key);
  assert.equal(vestSlot(PERSONAL_PRESETS.smgAntipersonnel),vestSlot(PERSONAL_PRESETS.smg));
  // A clip is $50 plus its rounds; the carbine's ten rounds are $12 each plain and $60 each here.
  const plain=personalClip("smg"),clip=personalClip("smgAntipersonnel"),long=personalClip("smgAntipersonnel","extended");
  assert.deepEqual([plain.system.cost,clip.system.cost,long.system.cost],[170,650,1280]);
  assert.deepEqual([clip.system.ge,long.system.ge,clip.system.personalProfile],[plain.system.ge,2,"smgAntipersonnel"]);
  assert.deepEqual(sourceOf(clip),{publication:BOOK,page:80},"the clip is the round's, so it carries the round's page");
  assert.deepEqual(sourceOf(plain),{publication:"classic-2014",page:45});
  assert.equal(personalClip("lightPistolAntipersonnel").system.ge,0.5);
  assert.equal(installedClipBulk("smgAntipersonnel","extended"),installedClipBulk("smg","extended"));
  assert.equal(installedClipBulk("rifleAntipersonnel","extended"),0.5);
});

test("a pistol with antipersonnel rounds does double damage to a person, takes only its own clips and is refilled at the round's price",async()=>{
  allow();
  const shooter=driver("Shooter"),victim=driver("Victim");shooter.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};victim.system.bodyArmor={value:20,max:20};
  shooter.system.campaign={funds:1000,log:[]};
  game.actors.push(shooter,victim);token(shooter,0,400,0);const target=token(victim,50,400,0);canvas.scene=scene;
  await command("setupPersonal",shooter,{preset:"heavyPistolAntipersonnel"});const hot=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"heavyPistol"});const plain=shooter.items.at(-1);
  await command("buyPersonalClip",shooter,{itemId:hot.id});const clip=shooter.items.at(-1);
  assert.equal(clip.system.cost,50+8*5);assert.equal(clip.system.personalProfile,"heavyPistolAntipersonnel");
  await command("start");fixDice(12,1);
  await command("personalAttack",shooter,{itemId:plain.id,targetUuid:target.uuid});
  await command("next");assert.equal(victim.system.bodyArmor.value,18,"the plain pistol does its 2 points");
  await phases(4);
  await assert.rejects(command("reloadPersonal",shooter,{itemId:plain.id,clipId:clip.id}),/compatible/);
  await command("personalAttack",shooter,{itemId:hot.id,targetUuid:target.uuid});
  await command("next");assert.equal(victim.system.bodyArmor.value,14,"the same pistol with antipersonnel rounds does 4");
  await phases(4);await command("end");
  assert.match(await command("refillPersonal",shooter,{itemId:hot.id}),/1 rounds purchased for \$5/);
});

test("a world that has not allowed the Compendium does not sell the round",async()=>{
  const person=driver("Buyer");person.system.pedestrian={pace:"stationary"};game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"rifleAntipersonnel"}),/does not allow/);
});

test("a rifle with antipersonnel rounds still takes a bayonet",async()=>{
  allow();
  const person=driver("Rifleman");person.system.pedestrian={pace:"stationary"};game.actors.push(person);
  await command("setupPersonal",person,{preset:"rifleAntipersonnel"});const rifle=person.items.at(-1);
  await command("setupPersonal",person,{preset:"blade"});const blade=person.items.at(-1);
  await command("attachBayonet",person,{itemId:blade.id,rifleId:rifle.id});
  assert.equal(blade.system.attachedTo,rifle.id);
});

test("the incendiary pod doubles in price, weighs half again, and each rocket adds a point a die and half a fire point for a turn",()=>{
  const pod=PRESETS.rocketPodIncendiaryWarhead,data=pod.system,base=PRESETS.rocketPod.system;
  assert.deepEqual(sourceOf(pod),{publication:BOOK,page:81});
  assert.deepEqual([base.cost,base.weight,base.damage],[450,150,"1d6"]);
  assert.deepEqual([data.cost,data.weight,data.damage,data.fireproofLess,data.fireModifier,data.burnDuration,data.rockets,data.burst],[900,225,"1d6+1",1,0.5,1,6,true]);
});

test("half points add up: two rockets' hits make one point of fire modifier, one alone makes none",()=>{
  const check=(ignition,ignitionRoll)=>fireEndTurn({burning:false,ignition,ignitionRoll}).burning;
  assert.equal(check(0.5,2),false,"the lowest roll is 2");
  assert.equal(check(1,2),false);
  assert.equal(check(2,2),true,"four rockets");
  assert.equal(check(2.5,2),true);
  assert.equal(check(2.5,3),false,"five rockets are still 2 against the dice");
  assert.equal(check(3,3),true,"all six");
});

test("every rocket of an incendiary pod that hits leaves its half point on the target for this turn and the next",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Pod car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,500,0);const car=token(b,0,200,180);canvas.scene=scene;
  await command("preset",a,{preset:"rocketPodIncendiaryWarhead"});const pod=a.items.at(-1);
  await command("build",a);await command("start");
  await command("attack",a,{itemId:pod.id,person:p.id,targetUuid:car.uuid,modifier:20});await phases(1);
  const effects=b.system.turnState.fireEffects??[];
  assert.equal(effects.length,6);
  assert.deepEqual(effects[0],{modifier:0.5,expires:2});
  assert.equal(effects.reduce((sum,effect)=>sum+effect.modifier,0),3);
});
