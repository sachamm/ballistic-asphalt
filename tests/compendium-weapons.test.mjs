// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990): the weapons entered for #27 step 2. The
// expected numbers were read from each weapon's own entry (pp. 76 and 78, and
// the p. 48 hand weapon list). The loaded cost and weight columns of the
// pp. 34-35 and p. 48 lists are a second, independent reading of the same row.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {eligibleTripodPresets,tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {personalClip,personalLoadedPrice,NO_SPARE_LOAD} from "../module/rules/personal-equipment.mjs";
import {allowedPublications,publicationSettingKey,sourceLabel,sourceOf,withdrawalOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [page, to hit, damage, DP, cost, weight, spaces, shots, cost per shot, weight per shot, loaded cost, loaded weight]
const VEHICLE={
  scatterGun:[76,6,"2",2,950,90,1,10,5,1,1000,100],
  dartGun:[76,6,"1d6+1",2,700,100,1,20,10,2.5,900,150],
  // The bag launchers (p. 77) and the oil launcher's two rounds (pp. 80-81); their rule is in tests/field-guns.test.mjs.
  oilGun:[77,5,"0",3,1000,250,3,10,25,5,1250,300],
  paintGun:[77,5,"0",3,1000,250,3,10,25,5,1250,300],
  oilGunFlaming:[80,5,"0",3,1000,250,3,10,90,5,1900,300],
  oilGunIce:[81,5,"0",3,1000,250,3,10,40,5,1400,300],
  paintGunGlow:[80,5,"0",3,1000,250,3,10,100,5,2000,300],
  // The mine thrower (p. 77) takes its damage and its mines' cost and weight from the mine it throws: Classic's two mines.
  // Its rule is in tests/mine-thrower.test.mjs.
  mineThrower:[77,5,"2d6",3,2250,275,3,5,50,5,2500,300],
  mineThrowerImproved:[77,5,"2d6+3",3,2250,275,3,5,100,10,2750,325],
  heavyCannon:[76,7,"4d6",5,4500,500,4,10,100,10,5500,600],
  // Its mounts are in tests/tank-gun.test.mjs.
  tankGun:[77,7,"8d6",10,10000,1200,10,10,100,20,11000,1400],
  variablePod:[77,9,"1d6",5,2000,200,3,30,35,7.5,3050,425],
  needleGun:[76,6,"3d6",3,10000,300,2,10,50,10,10500,400],
  xrayLaser:[78,7,"4d6",3,15000,750,3,0,0,0,15000,750],
  heavyXrayLaser:[78,7,"5d6",3,20000,1500,5,0,0,0,20000,1500],
  // The twin laser and its infrared version; their rule is in tests/twin-laser.test.mjs.
  twinLaser:[78,6,"2d6+6",3,10000,750,2,0,0,0,10000,750],
  infraredTwinLaser:[78,6,"2d6+6",3,20000,750,2,0,0,0,20000,750],
  heavyFlame:[78,6,"2d6",3,1250,650,3,10,50,10,1750,750],
  lightFlame:[78,6,"1d6-2",1,350,250,1,10,15,3,500,280],
  // The two guided missiles (p. 77): one shot each, nothing more to load. Their flight is in tests/guided-missiles.test.mjs.
  radarMissile:[77,7,"3d6",1,3000,100,1,1,0,0,3000,100],
  // The plant-shorting rocket (p. 77); its rule is in tests/plant-shorting-rocket.test.mjs.
  plantShortRocket:[77,9,"1d6-1",1,500,40,1,1,0,0,500,40],
  wireMissile:[77,6,"3d6",2,2000,100,1,1,0,0,2000,100]
};

test("each vehicle weapon carries its entry's numbers and totals to the list's loaded cost and weight",()=>{
  for(const [key,[page,toHit,damage,dp,cost,weight,spaces,shots,perShot,shotWeight,loadedCost,loadedWeight]] of Object.entries(VEHICLE)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.toHit,data.damage,data.durability.max,data.durability.value,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammunition.value,data.ammoCost,data.ammoWeight],
      [toHit,damage,dp,dp,cost,weight,spaces,shots,shots,perShot,shotWeight],key);
    assert.equal(data.cost+data.ammunition.max*data.ammoCost,loadedCost,key);
    assert.equal(data.weight+data.ammunition.max*data.ammoWeight,loadedWeight,key);
  }
  // Ammunition variants are checked in tests/ammunition-variants.test.mjs, heavy-duty dispensers in tests/heavy-droppers.test.mjs,
  // ice dispensers in tests/ice-droppers.test.mjs, cloud streamers in tests/cloud-streamers.test.mjs,
  // dischargers in tests/dischargers.test.mjs, the targeting beam in tests/laser-guidance.test.mjs, pulse lasers in tests/pulse-lasers.test.mjs,
  // flame clouds in tests/flame-clouds.test.mjs, proximity-fused mine layers in tests/proximity-fuses.test.mjs.
  // The illumination launcher, which has no to-hit number, is in tests/illumination-launcher.test.mjs. The spike plates are in tests/spike-plate.test.mjs.
  assert.equal(Object.values(PRESETS).filter(preset=>preset.type==="weapon"&&sourceOf(preset).publication===BOOK&&!preset.flags["ballistic-asphalt"].ammunition&&!preset.system.heavyField&&preset.system.kind!=="ice"&&!preset.system.lineKind&&!preset.system.discharger&&!preset.system.targetingLaser&&!preset.system.pulse&&!preset.system.rocketMagazine&&!preset.system.proximityFuse&&!preset.system.areaLight&&!["plate","fakePlate"].includes(preset.system.fieldLoad)&&!["flameCloud","chaff"].includes(preset.system.kind)).length,Object.keys(VEHICLE).length,"no other new weapon claims this publication");
});

test("effects, power, fire values and ranges follow pp. 31, 34-35 and 78",()=>{
  const pick=(key,...fields)=>fields.map(field=>PRESETS[key].system[field]);
  assert.deepEqual(pick("scatterGun","kind","areaEffect","burst"),["projectile",true,undefined]);
  assert.deepEqual(pick("heavyCannon","kind","burst","burstRadius","explosive"),["projectile",true,2,undefined]);
  assert.deepEqual(burstSpecification(PRESETS.heavyCannon.system),{radius:2,reference:{publication:BOOK,page:34,fields:["burstRadius"]}});
  assert.equal(burstSpecification(PRESETS.scatterGun.system).radius,0);
  // X-ray beams draw 4 and 5 power units and have no row in the p. 31 fire table.
  assert.deepEqual(pick("xrayLaser","kind","energyCost","areaEffect","fireModifier","infrared"),["laser",4,true,undefined,undefined]);
  assert.deepEqual(pick("heavyXrayLaser","kind","energyCost","areaEffect","fireModifier","infrared"),["laser",5,true,undefined,undefined]);
  assert.equal(Object.keys(PRESETS).some(key=>/^infrared.*xray/i.test(key)),false,"no infrared X-ray beam (p. 78)");
  assert.deepEqual(pick("heavyFlame","kind","fireModifier","burnDuration","maxRange","areaEffect","explosive"),["flame",5,3,15,true,true]);
  assert.deepEqual(pick("lightFlame","kind","fireModifier","burnDuration","maxRange","areaEffect","explosive"),["flame",2,3,5,true,true]);
  assert.deepEqual(pick("flame","fireModifier","burnDuration","maxRange"),[4,3,10],"Classic's own flamethrower is unchanged");
});

test("each is declared under its heading, fires as a direct weapon and is priced by construction",()=>{
  const classes={scatterGun:"smallBore",dartGun:"smallBore",needleGun:"smallBore",mineThrower:"largeBore",mineThrowerImproved:"largeBore",oilGun:"largeBore",paintGun:"largeBore",paintGunGlow:"largeBore",oilGunFlaming:"largeBore",oilGunIce:"largeBore",heavyCannon:"largeBore",tankGun:"largeBore",xrayLaser:"laser",heavyXrayLaser:"laser",twinLaser:"laser",infraredTwinLaser:"laser",heavyFlame:"flamethrower",lightFlame:"flamethrower",radarMissile:"rocket",wireMissile:"rocket",plantShortRocket:"rocket",variablePod:"rocket"};
  const empty=construction({body:"luxury"});
  for(const [key,[,,,,cost,weight,spaces,shots,perShot,shotWeight]] of Object.entries(VEHICLE)) {
    assert.equal(weaponDeclarationClass(PRESETS[key].system),classes[key],key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
    const built=construction({body:"luxury",items:[PRESETS[key]]});
    assert.equal(built.cost-empty.cost,cost+shots*perShot,key);
    assert.equal(built.weight-empty.weight,weight+shots*shotWeight,key);
    assert.equal(built.usedSpaces-empty.usedSpaces,spaces,key);
  }
});

test("the lists show them only in a world that allows the Compendium, marked with it",()=>{
  const keys=Object.keys(VEHICLE).filter(key=>!withdrawalOf(PRESETS[key])).sort();
  assert.equal(searchEquipment().some(entry=>keys.includes(entry.value)),false);
  const shown=searchEquipment("","weapon",{allowed:allowedPublications({[BOOK]:true})}).filter(entry=>keys.includes(entry.value));
  assert.deepEqual(shown.map(entry=>entry.value).sort(),keys);
  for(const entry of shown)assert.match(entry.label,/ · Compendium 1990 p\. \d+$/);
  assert.equal(sourceLabel(sourceOf(PRESETS.scatterGun)),"Compendium, second edition (1990), p. 76");
});

test("a one-space weapon can go on a tripod and keeps its own label; larger ones cannot",()=>{
  const eligible=eligibleTripodPresets();
  assert.equal(eligible.includes("scatterGun")&&eligible.includes("lightFlame"),true);
  for(const key of ["heavyCannon","xrayLaser","heavyXrayLaser","heavyFlame"])assert.equal(eligible.includes(key),false,key);
  const tripod=tripodWeapon("lightFlame");
  assert.deepEqual(tripod.flags["ballistic-asphalt"].source,{publication:BOOK,page:78});
  assert.deepEqual([tripod.system.maxRange,tripod.system.fireModifier,tripod.system.burnDuration],[5,2,3]);
  assert.deepEqual(tripodWeapon("gun").flags["ballistic-asphalt"].source,{publication:"classic-2014",page:46});
});

// key: [GE, damage, to hit, cost, shots, cost per shot, loaded cost]
const PERSONAL={portableRocketLauncher:[6,"2d6",9,800,4,50,1000],portableMicroLauncher:[5,"1d6",8,900,8,30,1140]};
// key: [GE, damage, to hit, cost] from the p. 48 list; each has one shot and no cost per shot.
const TUBES={beamTube:[3,"3d6",6,2000],lightBeamTube:[2,"2d6",6,1500]};

test("the two portable launchers carry the p. 48 row and total to its loaded cost",()=>{
  for(const [key,[ge,damage,toHit,cost,shots,perShot,loaded]] of Object.entries(PERSONAL)) {
    const preset=PERSONAL_PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:48},key);
    assert.deepEqual([data.ge,data.damage,data.toHit,data.cost,data.ammunition.max,data.ammunition.value,data.ammoCost,data.vehicleEffect,data.kind,data.personalProfile],
      [ge,damage,toHit,cost,shots,shots,perShot,"full","personalWeapon",key],key);
    assert.equal(personalLoadedPrice(preset),loaded,key);
    assert.equal(Boolean(data.disposable),false,key);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>PERSONAL_PRESETS[key].type==="weapon"&&sourceOf(PERSONAL_PRESETS[key]).publication===BOOK&&!PERSONAL_PRESETS[key].flags["ballistic-asphalt"].ammunition).sort(),[...Object.keys(PERSONAL),...Object.keys(TUBES),"antiAircraftMissile","compendiumSword","gyroslugger1","gyroslugger2","portableFlamethrower","speargun","underRifleGrenadeLauncher","underRifleGyroslugger"].sort());// speargun: tests/speargun-swim-fins.test.mjs. Gyrosluggers & under-rifle launchers: tests/gyroslugger-under-rifle.test.mjs. Anti-aircraft missile & PFT: tests/anti-aircraft-pft.test.mjs. compendiumSword: tests/compendium-skills.test.mjs.
  assert.deepEqual([...NO_SPARE_LOAD].sort(),Object.keys(PERSONAL).sort());
});

test("a portable launcher is equipped loaded, refilled by the rocket, and has no spare load",async()=>{
  const person=driver("Rocketeer");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"portableMicroLauncher"}),/which this world does not allow/);
  allow();
  await command("setupPersonal",person,{preset:"portableMicroLauncher"});
  const launcher=person.items.at(-1);
  assert.equal(launcher.system.ammunition.value,8);
  assert.throws(()=>personalClip("portableMicroLauncher"),/No spare load is listed/);
  await assert.rejects(command("setupPersonalClip",person,{itemId:launcher.id}),/No spare load is listed/);
  assert.equal(person.items.length,1);
  launcher.system.ammunition.value=5;
  person.system.campaign={fundsBase:200,ledger:{},ledgerVersion:1,general:0,prestige:0,months:0,skillPoints:[],skills:[],log:[]};
  const report=await command("refillPersonal",person,{itemId:launcher.id});
  assert.match(report,/\$90/);
  assert.equal(launcher.system.ammunition.value,8);
});

// The cars are about 12 inches apart (range modifier -3). A +20 modifier makes every roll good enough, so only the
// maximum range decides.
test("at 12 inches the heavy flame projector hits and the light one, past its 5 inches, cannot",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Flame car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,1250,0);const target=token(b,0,0,180);canvas.scene=scene;
  allow();
  await command("preset",a,{preset:"heavyFlame"});const heavy=a.items.at(-1);
  await command("preset",a,{preset:"lightFlame"});const light=a.items.at(-1);
  await command("start");
  const shot=item=>command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  const short=await shot(light);
  assert.match(short,/"range":-3/);
  assert.match(short,/: miss;/);
  assert.equal(light.system.ammunition.value,9);
  await phases(5);
  const long=await shot(heavy);
  assert.match(long,/"range":-3/);
  assert.match(long,/: hit;/);
  assert.equal(heavy.system.ammunition.value,9);
});

test("a tripod around a Compendium weapon needs the publication allowed",async()=>{
  const person=driver("Tripod gunner");game.actors.push(person);
  await assert.rejects(command("setupTripod",person,{preset:"lightFlame"}),/Light flamethrower comes from Compendium, second edition \(1990\), which this world does not allow/);
  assert.equal(person.items.length,0);
  allow();
  await command("setupTripod",person,{preset:"lightFlame"});
  assert.deepEqual(person.items.at(-1).flags["ballistic-asphalt"].source,{publication:BOOK,page:78});
});

test("the scatter gun does a flat 2 points and an X-ray beam draws 4 power units",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  allow();
  await command("preset",a,{preset:"scatterGun"});const scatter=a.items.at(-1);
  await command("preset",a,{preset:"xrayLaser"});const beam=a.items.at(-1);
  await command("build",a);
  await command("start");
  const shot=item=>command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  assert.match(await shot(scatter),/: hit; .*\b2 damage queued/);
  assert.equal(scatter.system.ammunition.value,9);
  await phases(5);
  const power=a.system.power.value;
  assert.match(await shot(beam),/: hit;/);
  assert.equal(a.system.power.value,power-4);
});

test("a fake weapon is an inert accessory and cannot receive an attack or automatic order",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Decoy car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await assert.rejects(command("preset",a,{preset:"fakeWeapon"}),/which this world does not allow/);
  allow();
  await command("preset",a,{preset:"fakeWeapon"});
  const fake=a.items.at(-1);
  assert.equal(fake.type,"component");
  assert.deepEqual([...equipmentGateFor("fakeWeapon").readyActions],["passive"]);
  assert.equal(fake.system.portClass,"smallBore");
  const turretFake={...fake.system,mount:"turret"};
  assert.ok(construction({body:"luxury",items:[turretFake]}).errors.some(text=>text.includes("needs that turret")));
  assert.deepEqual(construction({body:"luxury",items:[turretFake,PRESETS.turret2]}).errors,[]);
  await command("build",a);
  await command("start");
  for(const action of ["attack","automatic"])await assert.rejects(command(action,a,{itemId:fake.id,person:p.id,targetUuid:target.uuid,side:"front"}),/Choose a weapon/);
  assert.equal(p.system.lastFired,"");
  assert.deepEqual(saved.pending,[]);
});

async function podCar() {
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Rocket car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  allow();
  await command("preset",a,{preset:"variablePod"});const pod=a.items.at(-1);
  await command("build",a);
  await command("start");
  const fire=(extra={})=>command("attack",a,{itemId:pod.id,person:p.id,targetUuid:target.uuid,side:"front",single:true,...extra});
  return {pod,p,fire};
}

test("a six-rocket salvo spends six rounds and one action, including its misses",async()=>{
  const {pod,p,fire}=await podCar();
  const report=await fire({salvo:6,modifier:3});
  assert.deepEqual([...report.matchAll(/total (-?\d+) vs 9/g)].map(match=>Number(match[1])),[10,9,8,7,6,5]);
  assert.match(report,/salvo -5, total 5 vs 9: miss/);
  assert.deepEqual(saved.pending.map(hit=>hit.amount),[3,3]);
  assert.equal(pod.system.ammunition.value,24);
  assert.equal(p.system.lastFired,`${saved.id}:1`);
  await assert.rejects(fire(),/already fired/);
  await phases(5);
  await fire();
  assert.equal(pod.system.ammunition.value,23,"defaults to one and can fire again");
});

test("a variable pod validates the whole declaration in one feed before rolling",async()=>{
  const {pod,p,fire}=await podCar();
  pod.system.magazines=[{id:"spare",ammunition:{value:2,max:30}}];
  pod.system.selectedMagazine="spare";
  const Base=Roll;
  globalThis.Roll=class extends Base {async evaluate(){assert.fail("rolled before admission");}};
  try {
    for(const salvo of [0,-1,1.5,7,"2",null])await assert.rejects(fire({salvo}),/Rockets must be/);
    await assert.rejects(fire({salvo:3}),/Too few rounds/);
    assert.equal(p.system.lastFired,"");
    assert.equal(pod.system.magazines[0].ammunition.value,2);
  } finally {globalThis.Roll=Base;}
  await fire({salvo:2});
  assert.equal(pod.system.magazines[0].ammunition.value,0);
  assert.equal(pod.system.ammunition.value,30);
});

test("the two one-shot beam tubes carry the p. 48 row",()=>{
  for(const [key,[ge,damage,toHit,cost]] of Object.entries(TUBES)) {
    const preset=PERSONAL_PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:48},key);
    assert.deepEqual([data.ge,data.damage,data.toHit,data.cost,data.vehicleEffect,data.personalBeam,data.disposable,data.personalPower,data.powerPerShot,data.ammunition.max,data.ammoCost],
      [ge,damage,toHit,cost,"full",true,true,{value:1,max:1},undefined,0,0],key);
    assert.equal(personalLoadedPrice(preset),cost,key);
    assert.throws(()=>personalClip(key),/does not use ammunition clips/);
  }
});

test("a beam tube fires once, ignores a power pack and cannot be recharged or refilled",async()=>{
  const p=driver("Tube firer"),q=driver("Armored target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;
  game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await assert.rejects(command("setupPersonal",p,{preset:"lightBeamTube"}),/which this world does not allow/);
  allow();
  await command("setupPersonal",p,{preset:"lightBeamTube"});const tube=p.items.at(-1);
  await command("setupPersonal",p,{preset:"powerPack"});const pack=p.items.at(-1);
  await command("start");
  const shot={itemId:tube.id,powerPackId:pack.id,targetUuid:target.uuid,modifier:20};
  assert.match(await command("personalAttack",p,shot),/: hit;/);
  assert.equal(tube.system.personalPower.value,0);
  assert.equal(pack.system.power.value,300,"the pack is not drawn on");
  await phases(5);
  await assert.rejects(command("personalAttack",p,shot),/Insufficient personal weapon power/);
  assert.equal(tube.system.personalPower.value,0);
  await command("end");
  await assert.rejects(command("recordPersonalCharge",p,{itemId:tube.id,note:"Recharged at the truck stop"}),/cannot be recharged/);
  await assert.rejects(command("refillPersonal",p,{itemId:tube.id}),/reusable personal weapon/);
  assert.equal(tube.system.personalPower.value,0);
});
