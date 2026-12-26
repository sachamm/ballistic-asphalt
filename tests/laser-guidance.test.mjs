// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 78 and 83: the targeting beam, guidance tuning and guided rockets (#27 step 6).
// Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {GUIDANCE_SOURCE,GUIDANCE_LASER_COST,GUIDED_ROCKET_COST,GUIDED_HIT,guidingLaser,guidedRocket,canGuide,canBeGuided,guidancePrice,guidancePriceField,guidedAttack} from "../module/rules/laser-guidance.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {GUIDANCE_AFTER_BUILD} from "../module/services/equipment.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,owner,gm} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the targeting beam: to hit 6, no damage, 1 DP, $1,000, 50 lb, no space, no power",()=>{
  const preset=PRESETS.targetingLaser,data=preset.system;
  assert.deepEqual(preset.flags["ballistic-asphalt"].source,{publication:BOOK,page:78});
  assert.deepEqual([data.kind,data.toHit,data.damage,data.durability.max,data.cost,data.weight,data.spaces,data.energyCost,data.targetingLaser],["laser",6,"0",1,1000,50,0,0,true]);
  const bare=construction({body:"midsize"}),fitted=construction({body:"midsize",items:[{...preset,system:{...data,location:"equipment",mount:"front"}}]});
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[1000,50,0]);
});

test("tuning a laser is $500; a guided rocket is $200 more, on each round of a launcher",()=>{
  assert.deepEqual([GUIDANCE_LASER_COST,GUIDED_ROCKET_COST,GUIDED_HIT],[500,200,4]);
  assert.deepEqual(GUIDANCE_SOURCE,{publication:BOOK,page:83});
  assert.deepEqual(guidancePrice(PRESETS.targetingLaser),{field:"cost",amount:500});
  assert.deepEqual(guidancePrice(PRESETS.laser),{field:"cost",amount:500});
  assert.deepEqual(guidancePrice(PRESETS.mediumRocket),{field:"cost",amount:200});
  assert.deepEqual(guidancePrice(PRESETS.rocketPod),{field:"cost",amount:1200},"six rockets in the pod");
  assert.deepEqual(guidancePrice(PRESETS.launcher),{field:"ammoCost",amount:200});
  assert.deepEqual(guidancePrice(PRESETS.microLauncher),{field:"ammoCost",amount:200});
  assert.throws(()=>guidancePrice(PRESETS.gun),/fits a vehicle laser or a rocket weapon/);
  assert.deepEqual([PRESETS.laser,PRESETS.mediumRocket,PRESETS.launcher].map(guidancePriceField),["cost","cost","ammoCost"]);
  assert.deepEqual([canGuide(PRESETS.laser),canGuide(PRESETS.gun),canBeGuided(PRESETS.launcher),canBeGuided(PRESETS.laser),canBeGuided(PRESETS.gun)],[true,false,true,false,false]);
  assert.deepEqual([guidingLaser({kind:"laser",guidanceLink:true}),guidingLaser({kind:"laser"}),guidingLaser({kind:"projectile",guidanceLink:true}),guidedRocket({laserGuided:true}),guidedRocket({})],[true,false,false,true,false]);
  for(const field of ["targetingLaser","guidanceLink","laserGuided","guidanceCost"])assert.ok(ITEM_STAT_FIELDS.includes(field));
});

test("a guided rocket hits on an unmodified 4 or more with the beam on the target, and never without it",()=>{
  assert.deepEqual([2,3,4,5,12].map(dice=>guidedAttack({beam:true,dice}).hit),[false,false,true,true,true]);
  assert.deepEqual(guidedAttack({beam:true,dice:7}),{dice:7,modifiers:{},total:7,required:4,guided:true,beam:true,hit:true});
  assert.deepEqual(guidedAttack({beam:false}),{dice:null,modifiers:{},total:null,required:4,guided:true,beam:false,hit:false});
  assert.equal(guidedAttack({beam:true,dice:12,inArc:false}).hit,false);
  assert.equal(guidedAttack({beam:true,dice:12,range:11,maxRange:10}).hit,false);
  assert.throws(()=>guidedAttack({beam:true,dice:1}),/Guidance roll/);
});

// 2d6 shows each value of `twos` in turn (the last one repeats); every other die shows 3.
const dice=(...twos)=>{let next=0;globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?twos[Math.min(next++,twos.length-1)]:/^\d+$/.test(this.formula)?Number(this.formula):3;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};
const added=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};

test("in play guidance is fitted between encounters and priced on the item; after the first build only by the GM",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;allow();
  const beam=await added(a,"targetingLaser"),single=await added(a,"mediumRocket"),tube=await added(a,"launcher"),pod=await added(a,"rocketPod"),plain=await added(a,"gun");
  const as=(user,item,guided)=>execute({action:"configureLaserGuidance",actorUuid:a.uuid,payload:{itemId:item.id,guided}},user);
  assert.match(await as(owner,beam,true),/tuned to guide rockets \(\$500\)/);
  assert.deepEqual([beam.system.guidanceLink,beam.system.cost,beam.system.guidanceCost],[true,1500,500]);
  assert.match(await as(owner,single,true),/laser-guided \(\$200\)/);
  assert.deepEqual([single.system.laserGuided,single.system.cost],[true,340]);
  assert.match(await as(owner,tube,true),/laser-guided \(\$200 a round\)/);
  assert.deepEqual([tube.system.laserGuided,tube.system.cost,tube.system.ammoCost],[true,1000,235]);
  await as(owner,pod,true);
  assert.deepEqual([pod.system.cost,pod.system.guidanceCost],[1650,1200]);
  assert.match(await as(owner,tube,true),/already fitted/);
  assert.equal(tube.system.ammoCost,235,"fitting twice charges once");
  await assert.rejects(as(owner,plain,true),/Choose an installed laser or rocket weapon/);
  await assert.rejects(as(owner,beam,"yes"),/Say whether/);
  // Taking it off returns exactly what fitting added.
  assert.match(await as(owner,tube,false),/laser guidance removed/);
  assert.deepEqual([tube.system.laserGuided,tube.system.ammoCost,tube.system.guidanceCost],[false,35,0]);
  await as(owner,pod,false);assert.equal(pod.system.cost,450);
  tube.system.mount="rear";pod.system.mount="left";plain.system.mount="right";
  await command("build",a);
  await assert.rejects(as(owner,tube,true),error=>error.message===GUIDANCE_AFTER_BUILD);
  assert.match(await as(gm,tube,true),/laser-guided/);
  await command("start");
  await assert.rejects(as(gm,tube,false),/between encounters/);
});

test("in play guidance needs a world that allows the book",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"laser"});
  await assert.rejects(command("configureLaserGuidance",a,{itemId:a.items.at(-1).id,guided:true}),/Compendium|publication|allow/i);
});

// A car with a tuned targeting beam and two guided rockets on one link, 4 inches from the front of its target.
async function volley({tuned=true,linkBeam=true,aimBeam=true}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);allow();
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  const beam=await added(a,"targetingLaser"),first=await added(a,"mediumRocket"),second=await added(a,"mediumRocket"),link=await added(a,"weaponLink");
  if(tuned)await command("configureLaserGuidance",a,{itemId:beam.id,guided:true});
  for(const rocket of [first,second])await command("configureLaserGuidance",a,{itemId:rocket.id,guided:true});
  // The rockets come first in the link: the beam is still rolled before them.
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id,...(linkBeam?[beam.id]:[])]});
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  const fire=async(itemId=link.id)=>String(await command("attack",a,{itemId,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0,...(aimBeam&&linkBeam&&itemId===link.id?{aimedWeaponId:beam.id}:{})}));
  return {a,b,beam,first,second,link,fire};
}

test("in play the beam hits, then each guided rocket hits on 4 or more with no modifiers",async()=>{
  const f=await volley();dice(8,4,3);
  const report=await f.fire();
  assert.match(report,/Targeting laser[^\n]*the target is lit; no damage/);
  assert.match(report,/guided, 2d6 4 vs 4 with no modifiers: hit/);
  assert.match(report,/guided, 2d6 3 vs 4 with no modifiers: miss/);
  assert.equal((report.match(/modifiers \{/g)??[]).length,1,"only the laser's aim lists modifiers");
  await turn();
  assert.equal(f.b.system.armor.front.value,17,"one rocket's damage (its 2d6 also shows 3) and nothing from the beam");
  assert.deepEqual([f.first.system.ammunition.value,f.second.system.ammunition.value],[0,0]);
});

test("in play the rockets cannot hit when the beam misses, is not tuned, or is not fired with them",async()=>{
  let f=await volley();dice(2,12);
  let report=await f.fire();
  assert.equal((report.match(/guided, no guiding beam on the target: miss/g)??[]).length,2);
  await turn();assert.equal(f.b.system.armor.front.value,20);
  assert.deepEqual([f.first.system.ammunition.value,f.second.system.ammunition.value],[0,0],"the rockets are spent");
  resetGameplay();
  f=await volley({tuned:false});dice(12);
  report=await f.fire();
  assert.match(report,/the target is lit; no damage/);
  assert.equal((report.match(/no guiding beam on the target: miss/g)??[]).length,2);
  resetGameplay();
  // The beam is in the link but a rocket is the weapon aimed: the beam fires along its own line and guides nothing.
  f=await volley({aimBeam:false});dice(12);
  report=await f.fire();
  assert.equal((report.match(/no guiding beam on the target: miss/g)??[]).length,2);
  resetGameplay();
  f=await volley({linkBeam:false});dice(12);
  report=await f.fire();
  assert.equal((report.match(/no guiding beam on the target: miss/g)??[]).length,2);
  resetGameplay();
  f=await volley();dice(12);
  report=await f.fire(f.first.id);
  assert.match(report,/no guiding beam on the target: miss/);
  await turn();assert.equal(f.b.system.armor.front.value,20);
});
