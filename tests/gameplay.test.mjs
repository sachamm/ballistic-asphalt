// SPDX-License-Identifier: GPL-3.0-only
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { execute, encounter, phaseKey, registerGameplay, designFor } from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PORTABLE_EXTINGUISHER_CASES} from "./fixtures/classic-2014-portable-extinguisher.mjs";

import {phaseStamp} from "../module/rules/hazards.mjs";
import {documents,saved,scene,hooks,gm,owner,observer,Collection,Document,driver,vehicle,token,gun,command,retractableGuards,boardingFixture,phases,roadDrawing,resetGameplay,setSaved,mergePath} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";

test("backpack storage persists timed access and prevents firing or removing packed weapons",async()=>{
  const p=driver("Backpack wearer"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"backpack"});const pack=p.items.at(-1);
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1);rifle.system.ammunition.value=9;
  await command("movePersonalStorage",p,{itemId:rifle.id,packId:pack.id});assert.equal(rifle.system.storedIn,pack.id);
  await assert.rejects(command("removePersonal",p,{itemId:pack.id}),/Empty the backpack/);
  await command("changeBackpack",p,{itemId:pack.id,mode:"worn"});await command("start");
  await assert.rejects(command("personalAttack",p,{itemId:rifle.id,targetUuid:target.uuid}),/Retrieve this weapon/);
  await assert.rejects(command("movePersonalStorage",p,{itemId:rifle.id,packId:""}),/Lay the backpack/);
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await assert.rejects(command("movePersonalStorage",p,{itemId:rifle.id,packId:""}),/firing action/);
  await phases(5);const report=await command("movePersonalStorage",p,{itemId:rifle.id,packId:""});assert.match(report,/die 3; completes in 15 phases/);
  await assert.rejects(command("skillCheck",p,{skill:"paramedic"}),/equipment action/);await phases(14);assert.equal(rifle.system.storedIn,pack.id);await command("next");assert.equal(rifle.system.storedIn,"");assert.equal(rifle.system.ammunition.value,9);assert.deepEqual(p.system.personalOperation,{});
});

test("blade attacks combine explicit hand-weapon and martial profiles and preserve bayonet attachments",async()=>{
  const p=driver("Blade user"),q=driver("Armored target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};q.system.bodyArmor={value:20,max:20};p.system.campaign={skills:[{key:"handgunner",level:2},{key:"martialArts",level:2}]};game.actors.push(p,q);token(p,0,400,0);const target=token(q,25,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"blade"});const blade=p.items.at(-1);await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1);
  await command("attachBayonet",p,{itemId:blade.id,rifleId:rifle.id});assert.equal(blade.system.attachedTo,rifle.id);await assert.rejects(command("removePersonal",p,{itemId:rifle.id}),/Detach the bayonet/);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("setupArmorSpikes",p,{itemId:armor.id});await command("wearPersonalArmor",p,{itemId:armor.id});
  await command("start");await assert.rejects(command("personalAttack",p,{itemId:blade.id,targetUuid:target.uuid}),/adjacent melee/);
  const payload={itemId:blade.id,targetUuid:target.uuid,mode:"blade",modifier:10};const report=await command("meleeAttack",p,payload);assert.match(report,/"skill":3/);assert.match(report,/vs 8/);assert.equal(saved.pending[0].amount,3);assert.equal(rifle.system.ammunition.value,20);
  await command("meleeAttack",p,payload);await assert.rejects(command("meleeAttack",p,payload),/No melee attacks/);await command("next");assert.equal(q.system.bodyArmor.value,14);
});

test("paid armor spikes preserve DP and are charged once; detached blades require capacity",async()=>{
  const p=driver("Armor buyer");p.system.campaign={funds:100,log:[]};game.actors.push(p);await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);armor.system.durability.value=1;
  await command("buyArmorSpikes",p,{itemId:armor.id});assert.equal(fundsBalance(p.system.campaign),0);assert.equal(armor.system.cost,350);assert.equal(armor.system.durability.value,1);await assert.rejects(command("buyArmorSpikes",p,{itemId:armor.id}),/without spikes/);
  await command("setupPersonal",p,{preset:"blade"});const blade=p.items.at(-1);await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1);await command("attachBayonet",p,{itemId:blade.id,rifleId:rifle.id});await command("setupPersonal",p,{preset:"heavyAntiVehicleRifle"});
  await assert.rejects(command("attachBayonet",p,{itemId:blade.id,rifleId:""}),/Make room/);assert.equal(blade.system.attachedTo,rifle.id);
});

test("vest contents use typed slots and can be retrieved after the wear action without spending another firing action",async()=>{
  const p=driver("Vest wearer"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};q.system.bodyArmor={value:20,max:20};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"vest"});const vest=p.items.at(-1);await command("changeVest",p,{itemId:vest.id,mode:"worn"});await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1);
  await command("movePersonalStorage",p,{itemId:pistol.id,packId:vest.id});assert.equal(pistol.system.storedIn,vest.id);assert.deepEqual(p.system.personalOperation??{},{});
  await command("start");await command("movePersonalStorage",p,{itemId:pistol.id,packId:""});assert.notEqual(p.system.lastFired,`${saved.id}:${saved.turn}`);
  await command("personalAttack",p,{itemId:pistol.id,targetUuid:target.uuid,modifier:10});assert.equal(pistol.system.ammunition.value,7);await command("movePersonalStorage",p,{itemId:pistol.id,packId:vest.id});assert.equal(pistol.system.storedIn,vest.id);
  await assert.rejects(command("changeVest",p,{itemId:vest.id,mode:"carried"}),/firing action/);await phases(5);await command("changeVest",p,{itemId:vest.id,mode:"carried"});assert.equal(vest.system.ge,6);await assert.rejects(command("movePersonalStorage",p,{itemId:pistol.id,packId:""}),/Wear the vest/);
});

test("seated crew can retrieve vest contents while their vehicle still has movement to resolve",async()=>{
  const p=driver("Seated vest wearer"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"vest"});const vest=p.items.at(-1);await command("changeVest",p,{itemId:vest.id,mode:"worn"});await command("setupPersonal",p,{preset:"heavyPistol"});const pistol=p.items.at(-1);await command("movePersonalStorage",p,{itemId:pistol.id,packId:vest.id});a.system.speed=20;await command("start");
  await command("movePersonalStorage",p,{itemId:pistol.id,packId:""});assert.equal(pistol.system.storedIn,"");assert.notEqual(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

for(const die of [4,5])test(`armored vest uses its actual ${die} interception roll before body armor`,async()=>{
  const p=driver("Protected vest wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);p.system.bodyArmor={value:3,max:3};
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=die;this.dice=[{results:[{result:die,active:true}]}];}return this;}};
  const report=await command("injurePerson",p,{amount:4});assert.match(report,new RegExp(`armored vest 1d6 ${die}`));assert.equal(vest.system.durability.value,die===4?0:3);assert.equal(p.system.bodyArmor.value,die===4?2:0);assert.equal(p.system.health.value,die===4?3:2);
});

test("armored vest compatibility is checked when either layer is put on",async()=>{
  const p=driver("Layered wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);await command("setupPersonal",p,{preset:"impactArmor"});const armor=p.items.at(-1);
  await assert.rejects(command("wearPersonalArmor",p,{itemId:armor.id}),/Take off the armored vest/);await command("changeVest",p,{itemId:vest.id,mode:"carried"});await command("removePersonal",p,{itemId:vest.id});await command("wearPersonalArmor",p,{itemId:armor.id});
  await assert.rejects(command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"}),/cannot be worn/);assert.equal(p.items.length,1);
});

test("outer kit and armored vest reuse actual crew interception rolls and preserve flame overflow",async()=>{
  const p=driver("Layered crew"),a=vehicle("Car",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);await command("setupPersonal",p,{preset:"portableMedikit",initialMode:"worn"});const kit=p.items.at(-1);await command("setupPersonal",p,{preset:"fireSuit"});await command("wearFireSuit",p,{itemId:p.items.at(-1).id});a.system.armor.front.value=0;await command("start");
  let checks=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){checks++;this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  const report=await command("damage",a,{side:"front",amount:15,flamethrower:true});assert.equal(checks,2);assert.equal(kit.system.durability.value,0);assert.equal(vest.system.durability.value,0);assert.equal(p.system.health.value,-2);assert.equal(a.system.armor.rear.value,18);assert.match(report,/portable kit 1d6 1, 2 damage intercepted/);assert.match(report,/armored vest 1d6 1, 3 damage intercepted/);assert.match(report,/halves flame injury to 5/);
});
test("armored vest protection excludes collision and periodic fire and is not rerolled after a kit stops a whole hit",async()=>{
  const p=driver("Protected field medic");game.actors.push(p);await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);await command("setupPersonal",p,{preset:"portableMedikit",initialMode:"worn"});const kit=p.items.at(-1);p.system.bodyArmor={value:3,max:3};
  let checks=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){checks++;this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  await command("injurePerson",p,{amount:1});assert.equal(checks,1);assert.equal(kit.system.durability.value,1);assert.equal(vest.system.durability.value,3);await command("injurePerson",p,{amount:1,kind:"vehicleFire"});assert.equal(checks,1);assert.equal(p.system.bodyArmor.value,2);await command("injurePerson",p,{amount:1,kind:"impact"});assert.equal(checks,1);assert.equal(p.system.health.value,2);assert.equal(vest.system.durability.value,3);
});

test("night combat persists across encounters and applies clean/painted personal optics to actual aimed attacks",async()=>{
  const p=driver("Night firer"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};q.system.bodyArmor={value:20,max:20};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"nightMask"});const mask=p.items.at(-1);await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");assert.equal(saved.nightCombat,true);const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10});assert.match(report,/"visibility":-1/);
  await command("recordPersonalPaint",p);assert.equal(mask.system.painted,true);await phases(5);const dirty=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10});assert.match(dirty,/"visibility":-5/);
  await phases(5);await command("wearPersonalVision",p,{itemId:mask.id,mode:"carried"});await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),/already fired/);assert.equal(mask.system.painted,true);await phases(5);const removed=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10});assert.match(removed,/"visibility":-3/);
  await command("next");await command("end");await command("cleanPersonalVision",p,{itemId:mask.id,note:"GM test cleaning access"});assert.equal(mask.system.painted,false);assert.equal(p.system.campaign.log.at(-1).kind,"faceEquipmentCleaned");
});

test("overlapping masks/goggles reject and stationary paint contact coats worn face equipment",async()=>{
  const p=driver("Optics wearer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"nightMask"});const combo=p.items.at(-1);await command("wearPersonalVision",p,{itemId:combo.id,mode:"worn"});await command("setupPersonal",p,{preset:"gasMask"});const spare=p.items.at(-1);await assert.rejects(command("wearPersonalVision",p,{itemId:spare.id,mode:"worn"}),/overlapping/);
  roadDrawing({x:0,y:425,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});await command("start");assert.equal(combo.system.painted,true);assert.notEqual(spare.system.painted,true);
  await assert.rejects(command("cleanPersonalVision",p,{itemId:combo.id,note:"No combat cleaning"}),/between encounters/);await assert.rejects(execute({action:"setNightCombat",payload:{enabled:true,phase:phaseKey(saved)}},owner),/GM/);
});

test("personal night optics affect crew-operated vehicle guns but do not grant automatic weapons a benefit",async()=>{
  const p=driver("Night gunner"),q=driver("Target driver"),a=vehicle("Night car",p),b=vehicle("Target car",q);game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;const weapon=await gun(a);
  await command("setupPersonal",p,{preset:"nightGoggles"});await command("wearPersonalVision",p,{itemId:p.items.at(-1).id,mode:"worn"});await command("setNightCombat",null,{enabled:true});await command("start");const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10});assert.match(report,/"visibility":-1/);
  await command("next");await command("end");weapon.system.automatic=true;foundry.utils.randomID=()=>"automatic-night";await command("start");const automatic=await phases(5);assert.match(automatic,/"visibility":-3/);
});
test("moving through paint coats a worn mask while its removal preserves the coating",async()=>{
  const p=driver("Paint walker");p.system.pedestrian={pace:"run"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"gasMask"});const mask=p.items.at(-1);await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});await command("start");
  roadDrawing({x:37.5,y:437.5,rotation:0,shape:{width:25,height:25},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});await command("movePedestrian",p,{dx:1,dy:0});assert.equal(mask.system.painted,true);await command("finishPedestrianMove",p);await command("wearPersonalVision",p,{itemId:mask.id,mode:"carried"});assert.equal(mask.system.painted,true);
});

test("a timed smoke grenade lands only after its five-phase flight and detonates at the subsequent turn end",async()=>{
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);await command("start");await phases(2);
  let landings=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){landings++;this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}};
  await command("throwGrenade",p,{itemId:item.id,x:0.25,y:2.5});assert.equal(item.system.charges.value,0);assert.equal(item.system.ge,0);assert.equal(saved.grenades[0].landsAt,7);assert.equal(saved.grenades[0].detonatesAt,9);assert.equal(landings,0);await assert.rejects(command("end"),/active grenade/);
  await phases(4);assert.equal(landings,0);assert.equal(scene.drawings.length,0);await command("next");assert.equal(landings,1);assert.equal(saved.grenades[0].status,"landed");assert.equal(scene.drawings.length,0);await phases(2);assert.equal(scene.drawings.length,0);await command("next");assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"smoke");assert.equal(scene.drawings[0].shape.width,100);assert.equal(saved.grenades.length,0);assert.equal(saved.grenadeHistory[0].landingDice,12);
});

test("impact-fused paint placement consumes one owned grenade and creates its field without a flight roll",async()=>{
  const p=driver("Paint grenadier");p.system.campaign={funds:100,log:[]};p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("buyPersonal",p,{preset:"paintGrenade",impactFuse:true});const item=p.items.at(-1);assert.equal(item.system.cost,70);assert.equal(fundsBalance(p.system.campaign),30);await command("start");
  const report=await command("throwGrenade",p,{itemId:item.id,x:0.25,y:4.5});assert.match(report,/placed without a landing roll/);assert.equal(saved.grenades.length,0);assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"paint");assert.equal(item.system.charges.value,0);await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:0.25,y:4.5}),/firing action/);
});

test("grenade timer changes retain their old setting until five phases finish and do not activate the grenade",async()=>{
  const p=driver("Timer setter");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"oilGrenade"});const item=p.items.at(-1);await command("start");await command("setGrenadeTimer",p,{itemId:item.id,delay:4});assert.equal(item.system.grenadeDelay,1);assert.equal(item.system.charges.value,1);await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:0.25,y:4.5}),/pending action/);await phases(4);assert.equal(item.system.grenadeDelay,1);await command("next");assert.equal(item.system.grenadeDelay,4);assert.equal(item.system.charges.value,1);assert.deepEqual(p.system.personalOperation,{});assert.equal(saved.grenades.length,0);
});

test("grenade preflight preserves inventory on excess range, ownership and stored-grenade errors",async()=>{
  const p=driver("Stored grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"vest",initialMode:"worn"});const vest=p.items.at(-1);await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);await command("start");await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:8,y:4.5}),/five inches/);assert.equal(item.system.charges.value,1);await command("movePersonalStorage",p,{itemId:item.id,packId:vest.id});await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:0.25,y:4.5}),/retrieved grenade/);assert.equal(item.system.charges.value,1);await assert.rejects(execute({action:"throwGrenade",actorUuid:p.uuid,payload:{phase:phaseKey(saved),itemId:item.id,x:0.25,y:4.5}},observer),/Own/);
});
for(const fuse of ["timer","impact"])test(`${fuse} grenade fuse handles a real wall contact and its distinct bounce`,async()=>{
  const p=driver("Wall grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;scene.walls=new Collection({id:"wall",c:[0,350,100,350],move:1,door:0,ds:0});await command("setupPersonal",p,{preset:"smokeGrenade",impactFuse:fuse==="impact"});const item=p.items.at(-1);await command("start");
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}};
  await command("throwGrenade",p,{itemId:item.id,x:0.375,y:2.5});await phases(fuse==="impact"?5:10);assert.equal(scene.drawings.length,1);assert.equal(saved.grenadeHistory[0].position.y,fuse==="impact"?3.5:4);assert.match(saved.grenadeHistory[0].landingReport,fuse==="impact"?/solid-object impact at a wall$/:/bounce die 3/);
});
test("placed burning-oil grenades remain oil until the following phase and interrupted timer setting preserves its old delay",async()=>{
  const p=driver("Oil grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"oilGrenade",impactFuse:true});const item=p.items.at(-1);await command("start");await command("throwGrenade",p,{itemId:item.id,x:0.5,y:4.5});assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"oil");await command("next");assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"burningOil");await command("end");
  await command("setupPersonal",p,{preset:"smokeGrenade"});const smoke=p.items.at(-1);foundry.utils.randomID=()=>"timer-encounter";await command("start");await command("setGrenadeTimer",p,{itemId:smoke.id,delay:5});await command("end");foundry.utils.randomID=()=>"fresh-timer-encounter";await command("start");assert.equal(smoke.system.grenadeDelay,1);assert.equal(smoke.system.charges.value,1);assert.deepEqual(p.system.personalOperation,{});
});
for(const [preset,bodyDamage,tireDamage,cloud]of [["blastGrenade",3,1,false],["needleGrenade",0,0,false],["thermalGrenade",3,3,false],["smokeFireGrenade",1,1,true]])test(`${preset} queues its distinct blast profile and resolves body/tire damage only at phase end`,async()=>{
  const p=driver("Blast grenadier"),a=vehicle("Nearby car",p);p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p,a);token(p,100,300,0);token(a,100,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset,impactFuse:true});const item=p.items.at(-1);if(["thermalGrenade","smokeFireGrenade"].includes(preset)){await command("setupPersonal",p,{preset:"fireSuit"});await command("wearFireSuit",p,{itemId:p.items.at(-1).id});}await command("start");
  const beforeTire=a.system.tires[0].value;const report=await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});assert.match(report,/1d6 \[3\] = 3/);assert.equal(a.system.armor.front.value,20);assert.equal(p.system.bodyArmor.value,100);assert.equal(a.system.tires[0].value,beforeTire);assert.equal(scene.drawings.length,cloud?1:0);if(cloud)assert.equal(scene.drawings[0].flags["ballistic-asphalt"].hazard.kind,"smoke");
  await command("next");assert.equal(a.system.armor.front.value,20-bodyDamage);assert.equal(a.system.tires[0].value,beforeTire-tireDamage);assert.equal(p.system.bodyArmor.value,97);assert.equal(saved.grenadeHistory[0].blastRoll,3);if(["thermalGrenade","smokeFireGrenade"].includes(preset))assert.equal(a.system.turnState.fireEffects[0].modifier,2);
});
for(const covered of [false,true])test(`grenade blast respects ${covered?"a solid wall":"an exposed pedestrian"} without adding projectile collateral twice`,async()=>{
  const p=driver("Grenadier"),q=driver("Bystander");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};q.system.bodyArmor={value:10,max:10};game.actors.push(p,q);token(p,100,300,0);token(q,0,350,0);canvas.scene=scene;if(covered)scene.walls=new Collection({id:"blast-wall",c:[50,375,50,475],move:1,door:0,ds:0});await command("setupPersonal",p,{preset:"needleGrenade",impactFuse:true});await command("start");
  await command("throwGrenade",p,{itemId:p.items[0].id,x:1.25,y:3.75});assert.equal(saved.pending.filter(hit=>hit.actorUuid===q.uuid).length,covered?0:1);await command("next");assert.equal(q.system.bodyArmor.value,covered?10:7);
});

test("concussion persists without DP loss, blocks movement/medical help and retains its later control stun",async()=>{
  const p=driver("Concussed pedestrian"),q=driver("Casualty");p.system.pedestrian={pace:"stationary"};q.system.health.value=0;game.actors.push(p,q);token(p,0,400,0);token(q,200,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);await command("setupPersonalClip",p,{itemId:weapon.id});const clip=p.items.at(-1);
  const report=await command("applyPersonalExposure",p,{kind:"concussion",cover:"open"});assert.match(report,/1d6 3/);assert.equal(p.system.health.value,3);assert.equal(p.system.personalEffects.unconscious,300);assert.equal(p.system.personalEffects.stunned,900);await command("start");assert.equal(p.system.personalEffects.unconscious,300);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/cannot act/);await assert.rejects(command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id}),/conscious/);await assert.rejects(command("firstAid",q,{person:p.id,inContact:true}),/conscious helper/);await command("next");assert.equal(p.system.personalEffects.unconscious,299);await command("end");
  await command("elapsePersonalEffects",p,{seconds:60});assert.equal(p.system.personalEffects.unconscious,0);assert.equal(p.system.personalEffects.stunned,599);await assert.rejects(command("skillCheck",p,{skill:"driving"}),/cannot operate/);await command("skillCheck",p,{skill:"paramedic"});await command("elapsePersonalEffects",p,{seconds:120});assert.equal(p.system.personalEffects.stunned,0);assert.equal(p.system.health.value,3);
});

test("a stunned seated crew member cannot fire, change speed or begin ignition and regains control when its clock ends",async()=>{
  const p=driver("Stunned pilot"),q=driver("Target pilot"),a=vehicle("Stunned car",p),b=vehicle("Target car",q);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;const weapon=await gun(a);await command("start");
  p.system.personalEffects={stunned:2};await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front"}),/cannot act/);await assert.rejects(command("speed",a,{speed:10}),/cannot act/);assert.equal(weapon.system.ammunition.value,20);a.system.ignition={running:false,operation:{}};await assert.rejects(command("startVehicle",p,{targetUuid:scene.tokens[0].uuid,side:"left"}),/cannot operate/);a.system.ignition.running=true;
  await phases(2);assert.equal(p.system.personalEffects.stunned,0);await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});assert.equal(weapon.system.ammunition.value,19);
});

test("night-optic flash blindness supplies its accuracy penalty for ten phases without changing health",async()=>{
  const p=driver("Flashed firer"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};q.system.bodyArmor={value:30,max:30};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"nightGoggles"});await command("wearPersonalVision",p,{itemId:p.items.at(-1).id,mode:"worn"});await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);await command("setNightCombat",null,{enabled:true});await command("start");await command("applyPersonalExposure",p,{kind:"flash"});assert.equal(p.system.personalEffects.blind,10);
  const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:20});assert.match(report,/"visibility":-11/);await phases(10);assert.equal(p.system.personalEffects.blind,0);assert.equal(p.system.health.value,3);const clear=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:20});assert.match(clear,/"visibility":-1/);
});

test("gas protection avoids effects while an unprotected exposure changes movement and permits stationary impaired fire",async()=>{
  const p=driver("Masked pedestrian"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};q.system.bodyArmor={value:30,max:30};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"gasMask"});const mask=p.items.at(-1);await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);await command("applyPersonalExposure",p,{kind:"irritant"});assert.equal(p.system.personalEffects.gasSevere,0);await command("wearPersonalVision",p,{itemId:mask.id,mode:"carried"});await command("applyPersonalExposure",p,{kind:"irritant"});assert.equal(p.system.personalEffects.gasSevere,300);assert.equal(p.system.pedestrian.prone,true);await command("start");await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:10}),/only crawling/);await assert.rejects(command("standUp",p),/only crawling/);await command("pedestrianPace",p,{pace:"stationary"});const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:20});assert.match(report,/"visibility":-6/);assert.equal(p.system.health.value,3);
});

test("unconsciousness during a reload cancels the saved swap without changing either ammunition record",async()=>{
  const p=driver("Interrupted reloader");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);weapon.system.ammunition.value=2;await command("setupPersonalClip",p,{itemId:weapon.id});const clip=p.items.at(-1);await command("start");await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});await command("applyPersonalExposure",p,{kind:"concussion",cover:"open"});const report=await phases(5);assert.match(report,/reload cancelled/);assert.equal(weapon.system.ammunition.value,2);assert.equal(clip.system.ammunition.value,8);assert.deepEqual(p.system.personalOperation,{});
});

test("backpack pickup checks the saved scene position and timed access cancels after relocation",async()=>{
  const p=driver("Backpack owner");p.system.pedestrian={pace:"stationary"};game.actors.push(p);const foot=token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"backpack"});const pack=p.items.at(-1);await command("changeBackpack",p,{itemId:pack.id,mode:"worn"});await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1);await command("start");
  await command("changeBackpack",p,{itemId:pack.id,mode:"laidDown"});await phases(5);foot.x=200;await assert.rejects(command("changeBackpack",p,{itemId:pack.id,mode:"worn"}),/Stand beside/);foot.x=0;
  await command("movePersonalStorage",p,{itemId:rifle.id,packId:pack.id});foot.x=200;const report=await phases(15);assert.match(report,/backpack access cancelled/);assert.equal(rifle.system.storedIn??"","");assert.deepEqual(p.system.personalOperation,{});
});

beforeEach(resetGameplay);

test("vehicle gunfire against a prone pedestrian uses personal armor and resolves injury at phase end",async()=>{
  const p=driver("Driver"),q=driver("Pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary",prone:true,cover:"rubble"};q.system.bodyArmor.value=2;game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;const weapon=await gun(a);await command("start");
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});assert.match(report,/"location":-3/);assert.match(report,/"other":5/);assert.equal(q.system.health.value,3);assert.equal(q.system.bodyArmor.value,2);
  await command("next");assert.equal(q.system.bodyArmor.value,0);assert.equal(q.system.health.value,2);
});

test("projected spikes can hit an individual pedestrian with their extra direct-fire penalty",async()=>{
  const p=driver("Driver"),q=driver("Pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=1;game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items.at(-1);await command("start");
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});assert.match(report,/"location":-3/);assert.match(report,/"other":6/);assert.equal(weapon.system.ammunition.value,9);assert.equal(scene.drawings.length,0);
  await command("next");assert.equal(q.system.health.value,1);assert.equal(q.system.bodyArmor.value,0);
});

test("successful pedestrian weapon hits do at least one damage and solid cover rejects before expenditure",async()=>{
  const p=driver("Driver"),q=driver("Pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;const weapon=await gun(a);weapon.system.damage="0";await command("start");const payload={itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10};
  await command("personalCover",q,{cover:"safe"});await assert.rejects(command("attack",a,payload),/fully protected/);assert.equal(weapon.system.ammunition.value,20);assert.equal(p.system.lastFired,"");
  await assert.rejects(execute({action:"personalCover",actorUuid:q.uuid,payload:{phase:phaseKey(saved),cover:"open"}},owner),/GM records/);
  await command("personalCover",q,{cover:"open"});await command("attack",a,payload);assert.equal(saved.pending[0].amount,1);await command("next");assert.equal(q.system.health.value,2);
});

for(const cover of ["clear","vehicle","wall"])test(`a verified rocket burst respects ${cover} cover and queues actual nearby personal damage`,async()=>{
  const p=driver("A"),q=driver("B"),r=driver("Nearby pedestrian"),a=vehicle("A",p),b=vehicle("B",q);r.system.pedestrian={pace:"stationary"};game.actors.push(p,q,r,a,b);token(a,0,600,0);const target=token(b,0,200,180),foot=token(r,100,350,0);canvas.scene=scene;await command("preset",a,{preset:"rocket"});const weapon=a.items.at(-1);await command("build",a);await command("start");
  foot.x=cover==="vehicle"?0:100;foot.y=cover==="vehicle"?150:350;
  if(cover==="wall")CONFIG.Canvas.polygonBackends.sight.testCollision=(origin,destination)=>destination.x>80;
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10});assert.equal(r.system.health.value,3);assert.equal(saved.pending.filter(hit=>hit.personalBurst).length,cover==="clear"?1:0);
  if(cover==="clear")assert.match(report,/Nearby pedestrian: burst 1d6 \[3\] = 3/);
  await command("next");assert.equal(b.system.armor.front.value,11);assert.equal(r.system.health.value,cover==="clear"?0:3);
});

test("a directly hit pedestrian takes both the projectile and its additional burst injury",async()=>{
  const p=driver("Driver"),q=driver("Armored pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("preset",a,{preset:"rocket"});const weapon=a.items.at(-1);await command("start");
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});assert.equal(saved.pending.length,2);assert.equal(saved.pending[0].amount,9);assert.equal(saved.pending[1].amount,3);await command("next");assert.equal(q.system.bodyArmor.value,8);assert.equal(q.system.health.value,3);
});

test("automatic gunfire uses a pedestrian's crossed pose rather than only its final square",async()=>{
  const p=driver("Driver"),q=driver("Crossing pedestrian"),a=vehicle("Car",p);game.actors.push(p,q,a);token(a,0,400,0);const foot=token(q,0,0,0);canvas.scene=scene;const weapon=await gun(a);weapon.system.automatic=true;await command("start");
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];}return this;}};
  await command("movePedestrian",q,{dx:1,dy:0});assert(foot.x>25);saved.phase=5;await command("finishPedestrianMove",q);await command("next");assert.equal(weapon.system.ammunition.value,19);assert.equal(q.system.health.value,0);assert.deepEqual(q.system.pedestrian.trace,[]);
});

test("pod burst injuries do not steal the vehicle's single combined control hazard",async()=>{
  const p=driver("A"),q=driver("B"),r=driver("Armored bystander"),a=vehicle("A",p),b=vehicle("B",q);r.system.pedestrian={pace:"stationary"};r.system.bodyArmor={value:100,max:100};game.actors.push(p,q,r,a,b);token(a,0,600,0);const target=token(b,0,200,180),foot=token(r,100,350,0);canvas.scene=scene;await command("preset",a,{preset:"rocketPod"});const weapon=a.items.at(-1);await command("start");foot.x=100;foot.y=350;
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10});assert.equal(saved.pending.filter(hit=>hit.personalBurst).length,6);const direct=saved.pending.filter(hit=>!hit.personalBurst);assert.deepEqual(direct.map(hit=>hit.controlAmount),[0,0,0,0,0,18]);
  await command("next");assert.equal(b.system.armor.front.value,2);assert.equal(b.system.handling,0);assert.equal(r.system.bodyArmor.value,82);
});

test("unidentified custom burst profiles reject manual fire and skip automatic fire without spending",async()=>{
  const p=driver("Driver"),q=driver("Pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("preset",a,{preset:"rocket"});const weapon=a.items.at(-1);weapon.system.cost=201;weapon.system.burstRadius=0;await command("start");
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid}),/verified burst radius/);assert.equal(weapon.system.ammunition.value,1);assert.equal(p.system.lastFired,"");
  weapon.system.automatic=true;saved.phase=5;const report=await command("next");assert.match(report,/automatic fire skipped; configure/);assert.equal(saved.turn,2);assert.equal(weapon.system.ammunition.value,1);
});

test("ownership and GM authority apply before mutation",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);
  await assert.rejects(execute({action:"build",actorUuid:car.uuid},observer),/own/);
  await assert.rejects(execute({action:"start"},owner),/GM/);
  game.user=owner;await assert.rejects(execute({action:"build",actorUuid:car.uuid},owner),/active GM/);
});

test("personal loadout setup and paid purchases enforce bulk, money and ownership",async()=>{
  const p=driver("Personal kit");game.actors.push(p);p.system.campaign={funds:500,log:[]};
  await command("setupPersonal",p,{preset:"smg"});assert.equal(p.items[0].system.ammunition.value,10);assert.equal(fundsBalance(p.system.campaign),500);
  await command("buyPersonal",p,{preset:"rifle"});assert.equal(fundsBalance(p.system.campaign),360);assert.equal(p.system.campaign.log[0].amount,-140);
  await assert.rejects(command("buyPersonal",p,{preset:"heavyAntiVehicleRifle"}),/six-GE/);assert.equal(fundsBalance(p.system.campaign),360);
  await command("removePersonal",p,{itemId:p.items[0].id});assert.equal(p.items.length,1);assert.equal(fundsBalance(p.system.campaign),360);
  await assert.rejects(command("buyPersonal",p,{preset:"bazooka"}),/Insufficient/);
  await assert.rejects(execute({action:"setupPersonal",actorUuid:p.uuid,payload:{preset:"rifle"}},observer),/Own/);
  token(p,0,400,0);canvas.scene=scene;await command("start");await assert.rejects(command("removePersonal",p,{itemId:p.items[0].id}),/between encounters/);
});

test("worn body armor preserves damage through removal and re-equipping without free repair",async()=>{
  const p=driver("Armor wearer");p.system.campaign={funds:300,log:[]};game.actors.push(p);await command("buyPersonal",p,{preset:"bodyArmor"});const armor=p.items[0];assert.equal(fundsBalance(p.system.campaign),50);await command("wearPersonalArmor",p,{itemId:armor.id});assert.equal(p.system.bodyArmor.value,3);
  await command("injurePerson",p,{amount:2});assert.equal(p.system.bodyArmor.value,1);assert.equal(armor.system.durability.value,1);await assert.rejects(command("removePersonal",p,{itemId:armor.id}),/Remove worn armor/);
  await command("wearPersonalArmor",p);assert.equal(p.system.bodyArmor.value,0);assert.equal(armor.system.durability.value,1);await command("wearPersonalArmor",p,{itemId:armor.id});assert.equal(p.system.bodyArmor.value,1);assert.equal(p.system.health.value,3);assert.equal(fundsBalance(p.system.campaign),50);
  await assert.rejects(execute({action:"wearPersonalArmor",actorUuid:p.uuid,payload:{}},observer),/Own/);
});

test("portable medical kit wear changes take ten phases and retain old bulk and condition until completion",async()=>{
  const p=driver("Portable kit wearer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];kit.system.durability.value=1;await command("start");await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});assert.equal(kit.system.wearMode,"carried");assert.equal(kit.system.ge,5);
  await assert.rejects(command("skillCheck",p,{skill:"paramedic"}),/equipment action/);await phases(9);assert.equal(kit.system.ge,5);assert.equal(p.system.personalOperation.kind,"portableKit");await command("next");assert.equal(kit.system.wearMode,"worn");assert.equal(kit.system.ge,3);assert.equal(kit.system.durability.value,1);assert.deepEqual(p.system.personalOperation,{});
});

test("taking a portable kit off requires free carrying capacity and preserves its worn mode on rejection",async()=>{
  const p=driver("Loaded portable kit wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});await command("setupPersonal",p,{preset:"rifle"});await command("setupPersonal",p,{preset:"lightPistol"});await assert.rejects(command("changePortableKit",p,{itemId:kit.id,mode:"carried"}),/Make room/);assert.equal(kit.system.ge,3);assert.equal(kit.system.wearMode,"worn");
});

for(const reason of ["injury","missing","newEncounter"])test(`portable kit wear cancels without changing bulk after ${reason}`,async()=>{
  const p=driver("Interrupted kit wearer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("start");await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});
  if(reason==="injury")await command("injurePerson",p,{amount:2});if(reason==="missing")await p.deleteEmbeddedDocuments("Item",[kit.id]);if(reason==="newEncounter"){await command("end");await command("start");}else await phases(10);
  assert.equal(kit.system.wearMode,"carried");assert.equal(kit.system.ge,5);assert.deepEqual(p.system.personalOperation,{});
});

test("a worn portable kit intercepts an actual one on a weapon hit and stops supplying a medical bonus when destroyed",async()=>{
  const p=driver("Hit kit wearer");p.system.campaign={skills:[{key:"paramedic",level:0}],log:[]};p.system.bodyArmor={value:3,max:3};game.actors.push(p);await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});const skill=await command("skillCheck",p,{skill:"paramedic"});assert.match(skill,/equipment \+1, total 7; success/);
  let checks=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){checks++;this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  const report=await command("injurePerson",p,{amount:3});assert.match(report,/portable kit 1d6 1, 2 damage intercepted/);assert.equal(kit.system.durability.value,0);assert.equal(p.system.bodyArmor.value,2);assert.equal(p.system.health.value,3);
  await command("injurePerson",p,{amount:1});assert.equal(checks,1);assert.equal(p.system.bodyArmor.value,1);const noKit=await command("skillCheck",p,{skill:"paramedic"});assert.match(noKit,/total 6; failure/);
});

test("a portable kit takes incoming flame first and the worn suit then halves the remaining crew share without lost overflow",async()=>{
  const p=driver("Suited kit wearer"),a=vehicle("Car",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});await command("setupPersonal",p,{preset:"fireSuit"});await command("wearFireSuit",p,{itemId:p.items[1].id});a.system.armor.front.value=0;await command("start");
  let checks=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){checks++;this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  const report=await command("damage",a,{side:"front",amount:12,flamethrower:true});assert.equal(checks,1);assert.equal(kit.system.durability.value,0);assert.equal(p.system.health.value,-2);assert.equal(a.system.armor.rear.value,18);assert.match(report,/portable kit 1d6 1, 2 damage intercepted/);assert.match(report,/halves flame injury to 5/);
});

test("portable medical kits do not intercept falling injuries or ordinary fire exposure",async()=>{
  const p=driver("Exposed kit wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"portableMedikit"});const kit=p.items[0];await command("changePortableKit",p,{itemId:kit.id,mode:"worn"});await command("injurePerson",p,{amount:1,physicalImpact:true});assert.equal(p.system.health.value,2);await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(kit.system.durability.value,2);assert.equal(p.system.health.value,1);
});

test("portable kit interception of vehicle gunfire waits for phase-end resolution",async()=>{
  const p=driver("Vehicle firer"),q=driver("Kit wearer"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",q,{preset:"portableMedikit"});const kit=q.items[0];await command("changePortableKit",q,{itemId:kit.id,mode:"worn"});const weapon=await gun(a);await command("start");
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:20});assert.equal(kit.system.durability.value,2);const report=await command("next");assert.equal(kit.system.durability.value,1);assert.equal(q.system.health.value,3);assert.match(report,/portable kit 1d6 1, 1 damage intercepted/);
});

for(const {fireType,die,success}of PORTABLE_EXTINGUISHER_CASES)test(`portable extinguisher uses the ${fireType} fire threshold on an actual ${die}`,async()=>{
  const p=driver("Equipped occupant"),a=vehicle("Burning car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);const target=token(a,400,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0],weapon=await gun(a);await command("start");a.system.burning=true;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=die;this.dice=[{results:[{result:die,active:true}]}];}return this;}};
  const report=await command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid,fireType});assert.match(report,new RegExp(`1d6 ${die}`));assert.equal(item.system.charges.value,19);assert.equal(a.system.burning,!success);assert.equal(a.system.destroyed,false);assert.equal(weapon.system.ammunition.value,20);assert.equal(p.system.health.value,3);
  await assert.rejects(command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid,fireType}),/already used/);await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id}),/already fired/);
});

for(const fireType of [undefined,null,"electric","gasoline","diesel"])test(`portable extinguisher rejects ambiguous or missing fire source ${fireType} without dice or writes`,async()=>{
  const p=driver("Prepared responder"),a=vehicle("Burning car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);const target=token(a,400,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0];await command("start");a.system.burning=true;
  const before=JSON.stringify({person:p.system,vehicle:a.system,item:item.system,state:saved});let rolls=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolls++;return super.evaluate();}};
  await assert.rejects(command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid,fireType}),/fire source/);
  assert.equal(rolls,0);assert.equal(JSON.stringify({person:p.system,vehicle:a.system,item:item.system,state:saved}),before);
});

test("on-foot extinguishing requires unobstructed adjacent reach and does not repair a burning wreck",async()=>{
  const p=driver("Foot responder"),q=driver("Occupant"),a=vehicle("Burning wreck",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);const foot=token(p,200,400,0),target=token(a,400,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0];await command("start");a.system.burning=true;a.system.destroyed=true;saved.participants=saved.participants.filter(uuid=>uuid!==a.uuid);
  await assert.rejects(command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid}),/adjacent/);assert.equal(item.system.charges.value,20);assert.equal(p.system.lastFired,"");foot.x=target.x-25;foot.y=target.y+25;CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;await assert.rejects(command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid}),/wall/);assert.equal(item.system.charges.value,20);CONFIG.Canvas.polygonBackends.sight.testCollision=()=>false;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  await command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid,fireType:"standard"});assert.equal(a.system.burning,false);assert.equal(a.system.destroyed,true);assert.equal(q.system.health.value,3);
});

test("portable extinguisher refills charge the flat twenty-dollar price and never use the ammunition-refill action",async()=>{
  const p=driver("Prepared responder");p.system.campaign={funds:25,log:[]};game.actors.push(p);await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0];item.system.charges.value=19;await command("refillPortableExtinguisher",p,{itemId:item.id});assert.equal(item.system.charges.value,20);assert.equal(fundsBalance(p.system.campaign),5);assert.equal(p.system.campaign.log[0].amount,-20);
  await assert.rejects(command("refillPortableExtinguisher",p,{itemId:item.id}),/already full/);item.system.charges.value=0;await assert.rejects(command("refillPortableExtinguisher",p,{itemId:item.id}),/costs \$20/);await assert.rejects(command("refillPersonal",p,{itemId:item.id}),/reusable personal/);assert.equal(item.system.charges.value,0);assert.equal(fundsBalance(p.system.campaign),5);
  await assert.rejects(execute({action:"refillPortableExtinguisher",actorUuid:p.uuid,payload:{itemId:item.id}},observer),/Own/);
});

for(const working of [true,false])test(`a ${working?"working":"destroyed"} carried medical kit determines the actual rescue modifier without healing DP`,async()=>{
  const p=driver("Equipped paramedic"),q=driver("Casualty");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};p.system.campaign={skills:[{key:"paramedic",level:0}],skillPoints:[],log:[]};game.actors.push(p,q);token(p,0,400,0);token(q,25,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"medikit"});const kit=p.items[0];if(!working)kit.system.durability.value=0;
  await assert.rejects(command("setupPersonal",p,{preset:"lightPistol"}),/six-GE/);await command("start");await command("injurePerson",q,{amount:3});const report=await command("firstAid",q,{person:p.id,inContact:true});assert.equal(q.system.health.value,0);assert.equal(q.system.medical.stable,working);assert.equal(q.system.medical.dead,!working);assert.equal(kit.system.durability.value,working?3:0);if(working){assert.match(report,/equipment \+2, total 8/);assert.equal(p.system.campaign.skillPoints[0].points,2);}
});

test("a carried medical kit uses a heavy-armor wearer's whole five-GE allowance and applies to ordinary Paramedic checks",async()=>{
  const p=driver("Heavy-armored paramedic");p.system.campaign={skills:[{key:"paramedic",level:0}],log:[]};game.actors.push(p);await command("setupPersonal",p,{preset:"medikit"});await command("setupPersonal",p,{preset:"improvedArmor"});await command("wearPersonalArmor",p,{itemId:p.items[1].id});const report=await command("skillCheck",p,{skill:"paramedic"});assert.match(report,/equipment \+2, total 8; success/);await assert.rejects(command("setupPersonal",p,{preset:"miniTools"}),/5-GE/);
});

for(const equipment of ["miniTools","brokenMini","tools"])test(`${equipment} supplies the carried mechanic's actual service modifier`,async()=>{
  const p=driver("Field mechanic"),a=vehicle("Service car",p);p.system.mechanic=1;game.actors.push(p,a);const weapon=await gun(a);weapon.system.durability.value=2;a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};await command("setupPersonal",p,{preset:equipment==="brokenMini"?"miniTools":equipment});const kit=p.items[0];if(equipment==="brokenMini")kit.system.durability.value=0;if(equipment==="tools")kit.system.durability.value=1;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=10;this.dice=[{results:[{result:5,active:true},{result:5,active:true}]}];}return this;}};
  await command("service",a,{operation:"repair",target:weapon.id,person:p.id,tools:"improvised"});const entry=a.system.service.log[0];assert.equal(entry.total,equipment==="brokenMini"?8:equipment==="tools"?10:9);assert.equal(entry.tools,equipment==="brokenMini"?"improvised":equipment==="tools"?"basic":"mini");assert.equal(weapon.system.durability.value,equipment==="brokenMini"?2:3);assert.equal(a.system.service.minutes,60);
});

test("fire suit exposure persists through removal and allows the sourced injury on the fortieth exposed turn",async()=>{
  const p=driver("Suit wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"fireSuit"});const suit=p.items[0];await command("wearFireSuit",p,{itemId:suit.id});
  for(let i=0;i<30;i++)await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(p.system.health.value,3);assert.equal(suit.system.thermalExposure.turns,30);
  await assert.rejects(command("removePersonal",p,{itemId:suit.id}),/Take off/);await command("wearFireSuit",p);await command("wearFireSuit",p,{itemId:suit.id});
  for(let i=0;i<9;i++)await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(p.system.health.value,3);const report=await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(p.system.health.value,2);assert.equal(suit.system.thermalExposure.turns,40);assert.match(report,/exposure 40 turns, 1 injury/);
});

test("fire suit exposure counts at most once per encounter turn and survives a new encounter",async()=>{
  const p=driver("Exposed suit wearer");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,100,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"fireSuit"});const suit=p.items[0];suit.system.thermalExposure.turns=38;await command("wearFireSuit",p,{itemId:suit.id});await command("start");
  await command("injurePerson",p,{amount:1,kind:"environmentalFire"});await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(suit.system.thermalExposure.turns,39);assert.equal(p.system.health.value,3);
  await command("end");foundry.utils.randomID=()=>"fresh-fire-suit-encounter";await command("start");await command("injurePerson",p,{amount:1,kind:"environmentalFire"});assert.equal(suit.system.thermalExposure.turns,40);assert.equal(p.system.health.value,2);
});

test("direct flame weapon hits are halved by a worn suit at phase end without counting environmental turns",async()=>{
  const p=driver("Driver"),q=driver("Suit wearer"),a=vehicle("Flame vehicle",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",q,{preset:"fireSuit"});const suit=q.items[0];await command("wearFireSuit",q,{itemId:suit.id});await command("preset",a,{preset:"flame"});const weapon=a.items[0];await command("start");await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:20});assert.equal(saved.pending[0].flamethrower,true);assert.equal(q.system.health.value,3);
  const report=await command("next");assert.equal(q.system.health.value,2);assert.equal(suit.system.thermalExposure.turns,0);assert.match(report,/halves flame injury to 1/);
});

test("flame penetration and interior overflow halve a suited crew member's share exactly once",async()=>{
  const p=driver("Suited occupant"),a=vehicle("Car",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:"fireSuit"});await command("wearFireSuit",p,{itemId:p.items[0].id});a.system.armor.front.value=0;await command("start");await command("damage",a,{side:"front",amount:12,flamethrower:true});assert.equal(p.system.health.value,-3);assert.equal(a.system.armor.rear.value,17);
});

test("a worn suit does not reduce ordinary weapon injuries",async()=>{
  const p=driver("Suit wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"fireSuit"});const suit=p.items[0];await command("wearFireSuit",p,{itemId:suit.id});await command("injurePerson",p,{amount:2});assert.equal(p.system.health.value,1);assert.equal(suit.system.thermalExposure.turns,0);
});

test("replacing legacy recorded armor preserves its condition as a stored record",async()=>{
  const p=driver("Legacy armor wearer");p.system.bodyArmor={value:2,max:3};game.actors.push(p);await command("setupPersonal",p,{preset:"impactArmor"});const armor=p.items[0];await command("wearPersonalArmor",p,{itemId:armor.id});assert.equal(p.items.length,2);const legacy=p.items[1];assert.equal(legacy.name,"Previously recorded body armor");assert.deepEqual(legacy.system.durability,{value:2,max:3});
  await command("wearPersonalArmor",p,{itemId:legacy.id});assert.equal(p.items.length,2);assert.equal(p.system.bodyArmor.value,2);assert.equal(p.system.bodyArmorType,"legacy");
});

test("heavy personal armor cannot be worn with six GE or accept added gear beyond five",async()=>{
  const p=driver("Loaded armor wearer");game.actors.push(p);await command("setupPersonal",p,{preset:"heavyAntiVehicleRifle"});const weapon=p.items[0];await command("setupPersonal",p,{preset:"smg"});const smg=p.items[1];await command("setupPersonal",p,{preset:"improvedArmor"});const armor=p.items[2];await assert.rejects(command("wearPersonalArmor",p,{itemId:armor.id}),/five-GE/);assert.equal(p.system.bodyArmor.value,0);
  await command("removePersonal",p,{itemId:smg.id});await command("wearPersonalArmor",p,{itemId:armor.id});await assert.rejects(command("setupPersonal",p,{preset:"rifle"}),/5-GE/);await command("setupPersonalClip",p,{itemId:weapon.id,clipType:"standard"});assert.equal(p.items.at(-1).system.ge,0.5);
});

test("ordinary personal armor bypasses GM fall damage and impact armor halves and absorbs it until depleted",async()=>{
  const p=driver("Falling character");game.actors.push(p);await command("setupPersonal",p,{preset:"bodyArmor"});await command("wearPersonalArmor",p,{itemId:p.items[0].id});await command("injurePerson",p,{amount:1,physicalImpact:true});assert.equal(p.system.health.value,2);assert.equal(p.system.bodyArmor.value,3);
  await command("setupPersonal",p,{preset:"impactArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});await command("injurePerson",p,{amount:13,physicalImpact:true});assert.equal(p.system.bodyArmor.value,0);assert.equal(armor.system.durability.value,0);assert.equal(p.system.health.value,2);await command("injurePerson",p,{amount:1,physicalImpact:true});assert.equal(p.system.health.value,1);
});

for(const impact of [false,true])test(`vehicle collision penetration respects ${impact?"impact":"ordinary"} personal armor exactly once`,async()=>{
  const p=driver("Protected occupant"),a=vehicle("Unarmored side",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:impact?"impactArmor":"bodyArmor"});await command("wearPersonalArmor",p,{itemId:p.items[0].id});a.system.armor.left.value=0;await command("start");
  const report=await command("damage",a,{side:"left",amount:12,collision:true});assert.equal(p.system.health.value,impact?3:-3);assert.equal(p.system.bodyArmor.value,3);assert.equal(p.items[0].system.durability.value,3);if(impact)assert.match(report,/impact-adjusted injury 3/);
});

test("heavy personal armor subtracts one from the actual driver reflex roll",async()=>{
  const p=driver("Bulky driver"),a=vehicle("Car",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:"improvedArmor"});await command("wearPersonalArmor",p,{itemId:p.items[0].id});
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice=[{results:[{result:6,active:true}]}];}return this;}};
  await command("start");assert.equal(a.system.reflex,1);await assert.rejects(command("wearPersonalArmor",p),/between encounters/);
});

for(const protection of [true,false])test(`improved personal armor ${protection?"protects from":"fails its check against"} an actual burning-vehicle exposure`,async()=>{
  const p=driver("Armored driver"),a=vehicle("Burning car",p);game.actors.push(p,a);await command("setupPersonal",p,{preset:"improvedArmor"});await command("wearPersonalArmor",p,{itemId:p.items[0].id});await command("build",a);await command("start");a.system.burning=true;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=protection?3:4;this.dice=[{results:[{result:this.total,active:true}]}];}return this;}};
  saved.phase=5;const report=await command("next");assert.match(report,new RegExp(`armor fire protection 1d6 ${protection?3:4}`));assert.equal(p.system.bodyArmor.value,protection?6:5);assert.equal(p.items[0].system.durability.value,protection?6:5);assert.equal(p.system.health.value,3);
});

test("trained melee makes its sourced number of adjacent strikes without point-blank or personal-fire skill bonuses",async()=>{
  const p=driver("Martial character"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};p.system.campaign={skills:[{key:"martialArts",level:2}],log:[]};q.system.bodyArmor.value=10;game.actors.push(p,q);const foot=token(p,0,400,0),target=token(q,25,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"lightPistol"});await command("start");target.x=foot.x+25;target.y=foot.y;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice=[{results:[{result:6,active:true}]}];}return this;}};
  const payload={targetUuid:target.uuid};const report=await command("meleeAttack",p,payload);assert.match(report,/"range":0/);assert.match(report,/"skill":1/);assert.equal(saved.pending[0].amount,2);await command("meleeAttack",p,payload);assert.equal(saved.pending.length,2);
  await assert.rejects(command("meleeAttack",p,payload),/No melee attacks/);await assert.rejects(command("personalAttack",p,{itemId:p.items[0].id,targetUuid:target.uuid}),/already fired/);await command("next");assert.equal(q.system.bodyArmor.value,6);
});

test("an untrained fist may hit without causing injury and cannot follow an ordinary firearm shot",async()=>{
  const p=driver("Untrained striker"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);const foot=token(p,0,400,0),target=token(q,25,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"lightPistol"});await command("start");target.x=foot.x+25;target.y=foot.y;
  const report=await command("meleeAttack",p,{targetUuid:target.uuid});assert.match(report,/damage die 3; 0 damage/);assert.equal(saved.pending.length,0);await assert.rejects(command("meleeAttack",p,{targetUuid:target.uuid}),/No melee attacks/);
  await phases(5);await command("personalAttack",p,{itemId:p.items[0].id,targetUuid:target.uuid,modifier:20});await assert.rejects(command("meleeAttack",p,{targetUuid:target.uuid}),/already used/);
});

test("turn-wide movement prevents melee even after choosing to remain stationary",async()=>{
  const p=driver("Moving striker"),q=driver("Target");p.system.pedestrian={pace:"run",speed:12.5};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);token(p,0,400,0);const target=token(q,100,400,0);canvas.scene=scene;await command("start");
  for(let i=0;i<3;i++){await command("movePedestrian",p,{dx:1,dy:0});await command("next");}assert.equal(p.system.pedestrian.turnMoved,0.75);assert.equal(p.system.pedestrian.turnBudget,1.25);await command("pedestrianPace",p,{pace:"stationary"});
  await assert.rejects(command("meleeAttack",p,{targetUuid:target.uuid}),/more than half/);await phases(2);await command("meleeAttack",p,{targetUuid:target.uuid});
});

test("using a carried handgun against adjacent vehicle armor disables its shooting function even on zero damage",async()=>{
  const p=driver("Improvised striker"),q=driver("Driver"),a=vehicle("Adjacent car",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);const foot=token(p,0,400,0),car=token(a,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"lightPistol"});const weapon=p.items[0];await command("start");foot.x=car.x-25;foot.y=car.y+25;
  await assert.rejects(command("meleeAttack",p,{targetUuid:car.uuid}),/object is required/);assert.equal(p.system.lastFired,"");
  const report=await command("meleeAttack",p,{targetUuid:car.uuid,mode:"carriedWeapon",itemId:weapon.id});assert.match(report,/0 damage queued/);assert.equal(weapon.system.durability.value,0);assert.equal(weapon.system.ammunition.value,8);assert.equal(a.system.armor.left.value,20);
  await phases(5);await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:car.uuid}),/destroyed/);
});

test("paid spare clips and ammunition debit only their actual purchase costs",async()=>{
  const p=driver("Supplied character");game.actors.push(p);p.system.campaign={funds:100,log:[]};await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items[0];
  await command("buyPersonalClip",p,{itemId:weapon.id,clipType:"standard"});const clip=p.items[1];assert.equal(fundsBalance(p.system.campaign),42);assert.equal(clip.system.ammunition.value,8);
  weapon.system.ammunition.value=3;await command("refillPersonal",p,{itemId:weapon.id});assert.equal(fundsBalance(p.system.campaign),37);assert.equal(weapon.system.ammunition.value,8);
  clip.system.ammunition.value=2;await command("refillPersonal",p,{itemId:clip.id});assert.equal(fundsBalance(p.system.campaign),31);assert.equal(clip.system.ammunition.value,8);
  await assert.rejects(command("buyPersonalClip",p,{itemId:weapon.id,clipType:"extended"}),/Insufficient/);assert.equal(p.items.length,2);
});

for(const [profile,powerCost] of [["laserRifle",15],["gaussRifle",5],["gaussPistol",3]])test(`${profile} spends its exact share of a carried power pack`,async()=>{
  const p=driver("Energy firer"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:profile});const weapon=p.items[0];await command("setupPersonal",p,{preset:"powerPack"});const pack=p.items[1];await command("start");
  const initialAmmo=weapon.system.ammunition.value;await command("personalAttack",p,{itemId:weapon.id,powerPackId:pack.id,targetUuid:target.uuid,modifier:20});assert.equal(pack.system.power.value,300-powerCost);assert.equal(weapon.system.ammunition.value,initialAmmo-(profile==="laserRifle"?0:1));if(profile==="laserRifle")assert.equal(weapon.system.personalPower.value,2);await command("next");assert.equal(q.system.bodyArmor.value,profile==="gaussPistol"?19:17);
});

test("a personal beam's internal shots deplete independently of pack charge",async()=>{
  const p=driver("Beam firer"),q=driver("Armored target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"laserRifle"});const weapon=p.items[0];await command("start");const payload={itemId:weapon.id,targetUuid:target.uuid,modifier:20};
  await command("personalAttack",p,payload);assert.equal(weapon.system.personalPower.value,1);await phases(5);await command("personalAttack",p,payload);assert.equal(weapon.system.personalPower.value,0);await phases(5);await assert.rejects(command("personalAttack",p,payload),/Insufficient personal weapon power/);assert.equal(saved.pending.length,0);
  await command("end");await assert.rejects(command("refillPersonal",p,{itemId:weapon.id}),/reusable personal/);await assert.rejects(command("setupPersonalClip",p,{itemId:weapon.id}),/does not use/);
  await assert.rejects(command("recordPersonalCharge",p,{itemId:weapon.id}),/GM records/);await assert.rejects(execute({action:"recordPersonalCharge",actorUuid:p.uuid,payload:{itemId:weapon.id,note:"Unapproved charge"}},owner),/GM records/);
  await command("recordPersonalCharge",p,{itemId:weapon.id,note:"GM test fixture charger and elapsed downtime"});assert.equal(weapon.system.personalPower.value,2);assert.equal(p.system.campaign.log[0].kind,"personalRecharge");
});

test("magnetic weapons require both actual rounds and a working pack before expenditure",async()=>{
  const p=driver("Magnetic firer"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"gaussRifle"});const weapon=p.items[0];await command("setupPersonal",p,{preset:"powerPack"});const pack=p.items[1];await command("start");const payload={itemId:weapon.id,targetUuid:target.uuid,modifier:20};
  await assert.rejects(command("personalAttack",p,payload),/requires a carried power pack/);assert.equal(weapon.system.ammunition.value,20);
  pack.system.power.value=4;await assert.rejects(command("personalAttack",p,{...payload,powerPackId:pack.id}),/Insufficient personal/);assert.equal(weapon.system.ammunition.value,20);
  pack.system.power.value=300;weapon.system.ammunition.value=0;await assert.rejects(command("personalAttack",p,{...payload,powerPackId:pack.id}),/empty/);assert.equal(pack.system.power.value,300);assert.equal(p.system.lastFired,"");
});

test("smoke blocks personal beams before spending either internal or pack power",async()=>{
  const p=driver("Beam firer"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"laserRifle"});const weapon=p.items[0];await command("setupPersonal",p,{preset:"powerPack"});const pack=p.items[1];await command("start");roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  for(const powerPackId of ["",pack.id])await assert.rejects(command("personalAttack",p,{itemId:weapon.id,powerPackId,targetUuid:target.uuid,modifier:20}),/cloud blocks/);
  assert.equal(weapon.system.personalPower.value,2);assert.equal(pack.system.power.value,300);assert.equal(p.system.lastFired,"");
});

test("personal beams use reflective vehicle armor and magnetic weapons retain their half-damage profile",async()=>{
  const p=driver("Personal firer"),q=driver("Driver"),b=vehicle("Reflective car",q);p.system.pedestrian={pace:"stationary"};b.system.design.armorType="reflective";game.actors.push(p,q,b);token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;await command("setupPersonal",p,{preset:"laserRifle"});const beam=p.items[0];await command("setupPersonal",p,{preset:"gaussRifle"});const magnetic=p.items[1];await command("start");await command("personalAttack",p,{itemId:beam.id,targetUuid:target.uuid,modifier:20});assert.equal(saved.pending[0].laser,true);await phases(5);assert.equal(b.system.armor.front.value,19);
  await command("end");await command("removePersonal",p,{itemId:beam.id});await command("setupPersonal",p,{preset:"powerPack"});const pack=p.items.at(-1);foundry.utils.randomID=()=>"second-personal-encounter";await command("start");await command("personalAttack",p,{itemId:magnetic.id,powerPackId:pack.id,targetUuid:target.uuid,modifier:20});assert.equal(saved.pending[0].amount,1);assert.equal(saved.pending[0].laser,false);await command("next");assert.equal(b.system.armor.front.value,18);
});

test("timed personal clip swaps preserve both ammunition records and installed bulk",async()=>{
  const p=driver("Reloading character");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items[0];await command("setupPersonalClip",p,{itemId:weapon.id,clipType:"extended"});const clip=p.items[1];weapon.system.ammunition.value=2;await command("start");
  await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});assert.equal(weapon.system.ammunition.value,2);assert.equal(clip.system.ammunition.value,16);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:10}),/equipment action/);await assert.rejects(command("skillCheck",p,{skill:"running"}),/equipment action/);await assert.rejects(command("personalAttack",p,{itemId:weapon.id}),/equipment action/);
  await phases(4);assert(p.system.personalOperation.encounter);assert.equal(weapon.system.ammunition.value,2);
  await command("next");assert.deepEqual(p.system.personalOperation,{});assert.deepEqual(weapon.system.ammunition,{value:16,max:16});assert.equal(weapon.system.ge,1.5);assert.equal(weapon.system.clipType,"extended");assert.deepEqual(clip.system.ammunition,{value:2,max:8});assert.equal(clip.system.ge,0.5);
  await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});await phases(5);assert.equal(weapon.system.ge,1);assert.equal(weapon.system.ammunition.value,2);assert.equal(clip.system.ammunition.value,16);assert.equal(clip.system.ge,1);
});

for(const assisted of [false,true])test(`anti-armor tube reload ${assisted?"with":"without"} a helper consumes a shell after the sourced interval`,async()=>{
  const p=driver("Launcher user"),q=driver("Helper");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);const foot=token(p,0,400,0),helper=token(q,25,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"bazooka"});const weapon=p.items[0];await command("setupPersonalClip",p,{itemId:weapon.id});const shell=p.items[1];weapon.system.ammunition.value=0;await command("start");helper.x=foot.x+25;helper.y=foot.y;
  await command("reloadPersonal",p,{itemId:weapon.id,clipId:shell.id,...(assisted?{person:q.id}:{})});if(assisted)assert(q.system.personalOperation.encounter);
  await phases((assisted?5:10)-1);assert.equal(weapon.system.ammunition.value,0);assert(p.items.get(shell.id));await command("next");assert.equal(weapon.system.ammunition.value,1);assert.equal(p.items.get(shell.id),undefined);assert.deepEqual(p.system.personalOperation,{});if(assisted)assert.deepEqual(q.system.personalOperation,{});
});

for(const reason of ["injury","spare","newEncounter"])test(`interrupted personal reload preserves ammunition after ${reason}`,async()=>{
  const p=driver("Interrupted reloader");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items[0];await command("setupPersonalClip",p,{itemId:weapon.id});const clip=p.items[1];weapon.system.ammunition.value=2;await command("start");await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});
  if(reason==="injury")await command("injurePerson",p,{amount:2});
  if(reason==="spare")clip.system.durability.value=0;
  if(reason==="newEncounter"){await command("end");await command("start");}else await phases(5);
  assert.equal(weapon.system.ammunition.value,2);assert.equal(clip.system.ammunition.value,8);assert.deepEqual(p.system.personalOperation,{});
});

test("reloading a seated driver's personal weapon blocks steering and speed changes without making them an outside pedestrian",async()=>{
  const p=driver("Seated reloader"),a=vehicle("Car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);token(a,400,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items[0];await command("setupPersonalClip",p,{itemId:weapon.id});const clip=p.items[1];weapon.system.ammunition.value=0;await command("start");await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});
  await assert.rejects(command("speed",a,{speed:5}),/personal equipment/);assert(!saved.participants.includes(p.uuid));await phases(5);assert.equal(weapon.system.ammunition.value,8);assert.equal(p.system.onFoot,false);assert.equal(p.system.seatedVehicle,a.uuid);
});

test("personal gunfire uses personal skill, queues injury and prevents further movement or firing",async()=>{
  const p=driver("Personal firer"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=2;game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"rifle"});const weapon=p.items[0];await command("start");
  const report=await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10});assert.match(report,/"skill":-2/);assert.match(report,/"computer":0/);assert.equal(q.system.health.value,3);assert.equal(weapon.system.ammunition.value,19);
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),/already fired/);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:10}),/next turn/);
  await command("next");assert.equal(q.system.bodyArmor.value,0);assert.equal(q.system.health.value,2);
});

test("dual-barrel personal fire spends two shells and records four points of damage",async()=>{
  const p=driver("Shotgun user"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=10;game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"doubleShotgun"});const weapon=p.items[0];await command("start");
  weapon.system.ammunition.value=1;await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,barrels:2}),/enough shells/);assert.equal(p.system.lastFired,"");
  weapon.system.ammunition.value=10;await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,barrels:2,modifier:10});assert.equal(weapon.system.ammunition.value,8);assert.equal(saved.pending[0].amount,4);await command("next");assert.equal(q.system.bodyArmor.value,6);
});

for(const condition of ["sprint","crawl","standing","boarding","range","wall","cover"])test(`personal fire rejects ${condition} without spending ammunition`,async()=>{
  const p=driver("Firer"),q=driver("Target");p.system.pedestrian=q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);const source=token(p,0,400,0),target=token(q,0,0,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"lightPistol"});const weapon=p.items[0];await command("start");
  if(condition==="sprint")p.system.pedestrian.pace="sprint";
  if(condition==="crawl")Object.assign(p.system.pedestrian,{pace:"crawl",prone:true});
  if(condition==="standing")p.system.pedestrian.standingUntil=10;
  if(condition==="boarding")p.system.boarding={encounter:saved.id};
  if(condition==="range")source.y=3000;
  if(condition==="wall")CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;
  if(condition==="cover")q.system.pedestrian.cover="safe";
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),/cannot fire|Finish|maximum range|wall|protected/);assert.equal(weapon.system.ammunition.value,8);assert.equal(p.system.lastFired,"");
});

for(const [part,close,expected] of [["body",false,0],["body",true,1],["tire",false,3]])test(`personal rifle versus ${part}, point blank ${close} applies ${expected} damage`,async()=>{
  const p=driver("Firer"),q=driver("Driver"),b=vehicle("Target car",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);const source=token(p,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("setupPersonal",p,{preset:"rifle"});const weapon=p.items[0];await command("start");if(close)source.y=100;
  await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:part,modifier:10});assert.equal(saved.pending[0]?.amount??0,expected);await command("next");assert.equal(part==="tire"?b.system.tires[0].value:b.system.armor.front.value,(part==="tire"?9:20)-expected);
});

test("seated personal fire uses side arcs and shares the vehicle crew firing action",async()=>{
  const p=driver("Seated firer"),q=driver("Foot target"),a=vehicle("Occupied car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=10;game.actors.push(p,q,a);token(a,400,400,0);const target=token(q,0,400,0);canvas.scene=scene;await command("setupPersonal",p,{preset:"rifle"});const weapon=p.items[0],mounted=await gun(a);await command("start");
  await assert.rejects(command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,firingSide:"right"}),/side arc/);assert.equal(weapon.system.ammunition.value,20);
  await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,firingSide:"left",modifier:10});await assert.rejects(command("attack",a,{itemId:mounted.id,person:p.id,targetUuid:target.uuid}),/already fired/);await command("next");assert.equal(q.system.bodyArmor.value,7);
});

test("personal injury records the zero-DP clock and distinguishes overkill death",async()=>{
  const p=driver("Casualty");game.actors.push(p);setSaved({...saved,active:true,id:"medical",turn:2,phase:3});p.system.bodyArmor.value=2;
  await command("injurePerson",p,{amount:5});assert.equal(p.system.health.value,0);assert.equal(p.system.bodyArmor.value,0);assert.deepEqual(p.system.medical.injury,{encounter:"medical",at:7});
  const onset=structuredClone(p.system.medical.injury);await command("injurePerson",p,{amount:0});assert.deepEqual(p.system.medical.injury,onset);
  await command("injurePerson",p,{amount:1});assert.equal(p.system.health.value,-1);assert.equal(p.system.medical.dead,true);
  await assert.rejects(command("recoverPerson",p,{days:28}),/between encounters/);
  await command("end");await assert.rejects(command("recoverPerson",p,{days:28}),/dead/);
});

test("fatal first aid preserves zero health, records one chance and awards actual successful use",async()=>{
  const p=driver("Casualty"),q=driver("Medic");q.system.campaign={skills:[{key:"paramedic",level:1}],skillPoints:[],log:[]};game.actors.push(p,q);
  setSaved({...saved,active:true,id:"medical",turn:1,phase:1});await command("injurePerson",p,{amount:3});
  await assert.rejects(command("firstAid",p,{person:q.id}),/reached/);
  await command("firstAid",p,{person:q.id,inContact:true});assert.equal(p.system.health.value,0);assert.equal(p.system.medical.stable,true);assert.equal(p.system.medical.attempted,true);assert.deepEqual(q.system.campaign.skillPoints,[{key:"paramedic",points:2}]);
  await assert.rejects(command("firstAid",p,{person:q.id,inContact:true}),/already stabilized/);assert.equal(q.system.campaign.skillPoints[0].points,2);
  await command("end");await command("recoverPerson",p,{days:13});assert.equal(p.system.health.value,0);
  await command("recoverPerson",p,{days:1});assert.equal(p.system.health.value,1);await command("firstAid",p,{person:q.id,inContact:true});assert.equal(p.system.health.value,1);assert.equal(p.system.medical.responsive,true);assert.equal(q.system.campaign.skillPoints[0].points,4);
  await command("endResponsiveness",p);assert.equal(p.system.medical.responsive,false);assert.equal(p.system.health.value,1);
});

test("a failed zero-DP rescue marks death and forbids another attempt or natural healing",async()=>{
  const p=driver("Casualty"),q=driver("Medic");game.actors.push(p,q);setSaved({...saved,active:true,id:"medical"});
  await command("injurePerson",p,{amount:3});await command("firstAid",p,{person:q.id,inContact:true});assert.equal(p.system.medical.dead,true);assert.equal(p.system.health.value,0);
  await assert.rejects(command("firstAid",p,{person:q.id,inContact:true}),/dead/);assert.equal(q.system.campaign,undefined);
  await command("end");await assert.rejects(command("recoverPerson",p,{days:14}),/dead/);
});

test("the rescue clock expires after twenty turns without being restarted by phase or encounter resets",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);await command("start");await command("injurePerson",p,{amount:3});
  saved.turn=21;saved.phase=1;await command("next");assert.equal(p.system.medical.dead,true);assert.equal(p.system.health.value,0);
  await command("end");await command("start");assert.equal(p.system.medical.dead,true);
});

test("medical actions require GM adjudication and older zero-DP casualties receive no invented clock",async()=>{
  const p=driver("Casualty"),q=driver("Medic");game.actors.push(p,q);p.system.health.value=0;
  for(const action of ["injurePerson","firstAid","recoverPerson","adjudicateMedical"])await assert.rejects(execute({action,actorUuid:p.uuid,payload:{amount:1,person:q.id,days:14,outcome:"stable",note:"fixture"}},owner),/GM/);
  await assert.rejects(command("firstAid",p,{person:q.id,inContact:true}),/GM adjudication/);
  await assert.rejects(command("adjudicateMedical",p,{outcome:"stable"}),/reason/);
  await command("adjudicateMedical",p,{outcome:"stable",note:"Prior treatment confirmed by GM"});assert.equal(p.system.medical.stable,true);
});

test("penetrating crew damage preserves overkill while passing the same surplus onward",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);a.system.armor.front.value=0;
  await command("damage",a,{side:"front",amount:4});assert.equal(p.system.health.value,-1);assert.equal(p.system.medical.dead,true);assert.equal(a.system.armor.rear.value,19);
});
test("building persists derived limits, armor, power, tires and a single power unit",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);
  await command("build",car);await command("build",car);
  assert.equal(car.items.filter(item=>item.system.kind==="plant").length,1);
  assert.equal(car.system.power.value,250);assert.equal(car.system.tires.length,4);
  assert.equal(car.system.topSpeed,designFor(car).topSpeed);
  const roundtrip=JSON.parse(JSON.stringify(car.toObject()));assert.equal(roundtrip.system.armor.front.value,20);
});

test("an on-foot-only encounter resizes occupied squares, moves diagonally and persists phase budgets",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");
  assert.deepEqual(saved.participants,[p.uuid]);assert.equal(t.width,0.25);assert.equal(t.height,0.25);const start={x:t.x,y:t.y};
  await command("movePedestrian",p,{dx:1,dy:-1});assert.equal(t.x,start.x+25);assert.equal(t.y,start.y-25);assert.equal(p.system.pedestrian.spent,0.25);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/No quarter/);
  await command("next");assert.equal(p.system.pedestrian.spent,0);assert.equal(p.system.pedestrian.phase,`${saved.id}:1:2`);
  await assert.rejects(execute({action:"movePedestrian",actorUuid:p.uuid,payload:{phase:phaseKey(saved),dx:1,dy:0}},observer),/Own/);
  await assert.rejects(execute({action:"movePedestrian",actorUuid:p.uuid,payload:{phase:"old",dx:1,dy:0}},owner),/phase has changed/);
  const roundtrip=JSON.parse(JSON.stringify(p.toObject()));assert.equal(roundtrip.system.pedestrian.encounter,saved.id);
});

test("pedestrians may decline movement and must finish before equal-speed cars",async()=>{
  const p=driver("Walker"),q=driver("Driver"),a=vehicle("Car",q);p.system.pedestrian={pace:"run",speed:20};p.system.campaign={skills:[{key:"running",level:3}]};game.actors.push(p,q,a);token(p,500,500,0);token(a,0,400,0);canvas.scene=scene;a.system.speed=20;await command("start");
  await assert.rejects(command("move",a,{kind:"straight",distance:1}),/movement to resolve first/);
  await assert.rejects(command("next"),/movement to resolve/);
  await command("finishPedestrianMove",p);await command("move",a,{kind:"straight",distance:1});await command("next");assert.equal(saved.phase,2);
});

test("faster vehicle movement precedes pedestrians and a pedestrian cannot walk through a counter",async()=>{
  const p=driver("Walker"),q=driver("Driver"),a=vehicle("Car",q);game.actors.push(p,q,a);token(p,0,250,0);token(a,0,400,0);canvas.scene=scene;a.system.speed=30;await command("start");
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/faster movement/);
  await command("skipMovement",a);await command("movePedestrian",p,{dx:1,dy:0});await command("next");
  const foot=p.getActiveTokens()[0],car=a.getActiveTokens()[0];foot.x=car.x;foot.y=car.y-25;
  await assert.rejects(command("movePedestrian",p,{dx:0,dy:1}),/enters/);
});

test("prone, crawling and standing use saved five-phase timing without granting free movement",async()=>{
  const p=driver("Walker");game.actors.push(p);token(p,100,400,0);canvas.scene=scene;await command("start");
  await command("dropProne",p);await command("pedestrianPace",p,{pace:"crawl"});await assert.rejects(command("movePedestrian",p,{dx:0,dy:-1}),/No quarter/);
  await command("next");await command("movePedestrian",p,{dx:0,dy:-1});await command("standUp",p);assert.equal(p.system.pedestrian.standingUntil,6);
  for(let i=0;i<4;i++)await command("next");assert.equal(p.system.pedestrian.prone,true);
  await assert.rejects(command("skillCheck",p,{skill:"running"}),/Finish resting or standing/);
  await command("next");assert.equal(p.system.pedestrian.prone,false);assert.equal(p.system.pedestrian.pace,"stationary");
  await command("pedestrianPace",p,{pace:"run",speed:12.5});await command("movePedestrian",p,{dx:0,dy:-1});
});

test("a new encounter keeps unpaid sprint rest and an on-foot crew member cannot operate a vehicle",async()=>{
  const p=driver("Walker"),a=vehicle("Car",p);game.actors.push(p,a);token(p,500,500,0);token(a,0,400,0);canvas.scene=scene;p.system.pedestrian={pace:"rest",sprintPhases:10,restPhases:2};await command("start");
  assert.equal(a.system.reflex,0);await assert.rejects(command("speed",a,{speed:5}),/on foot/);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:12.5}),/required rest/);
  await assert.rejects(command("skillCheck",p,{skill:"running"}),/Finish resting/);
  await command("end");await command("start");assert.equal(p.system.pedestrian.sprintPhases,10);assert.equal(p.system.pedestrian.restPhases,2);
  for(let i=0;i<3;i++)await command("next");await command("pedestrianPace",p,{pace:"run",speed:12.5});assert.equal(p.system.pedestrian.sprintPhases,0);
});

test("pedestrians check successive oil squares, fall prone and need a seven to stand on oil",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");
  roadDrawing({x:t.x+25,y:t.y,rotation:0,shape:{width:75,height:25},flags:{"ballistic-asphalt":{hazard:{kind:"oil"}}}});
  let result=await command("movePedestrian",p,{dx:1,dy:0});assert.match(result,/target 5; remained/);assert.equal(p.system.pedestrian.oilSteps,1);
  await command("next");result=await command("movePedestrian",p,{dx:1,dy:0});assert.match(result,/target 7; fell/);assert.equal(p.system.pedestrian.prone,true);assert.equal(p.system.pedestrian.pace,"crawl");
  await command("standUp",p);for(let i=0;i<5;i++)result=await command("next");assert.match(result,/standing on oil.*target 7; still prone/);assert.equal(p.system.pedestrian.prone,true);
  await command("pedestrianPace",p,{pace:"crawl"});await command("movePedestrian",p,{dx:0,dy:-1});assert.equal(p.system.pedestrian.oilSteps,0);
  await command("standUp",p);for(let i=0;i<5;i++)await command("next");assert.equal(p.system.pedestrian.prone,false);
});

for(const trigger of [2,4])test(`spike square contact with a two-die ${trigger} ${trigger===2?"injures":"spares"} a pedestrian`,async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");p.system.bodyArmor.value=1;
  roadDrawing({x:t.x+25,y:t.y,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"spikes"}}}});
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=trigger;this.dice=[{results:[{result:trigger/2,active:true},{result:trigger/2,active:true}]}];}if(this.formula==="1d6-4"){this.total=2;this.dice=[{results:[{result:6,active:true}]}];}return this;}};
  const report=await command("movePedestrian",p,{dx:1,dy:0});assert.match(report,/spikes: 2d6/);assert.equal(p.system.health.value,trigger===2?2:3);assert.equal(p.system.bodyArmor.value,trigger===2?0:1);assert.equal(scene.drawings.length,1);
});

test("pedestrian weight does not roll for or consume a vehicle mine field",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");
  roadDrawing({x:t.x+25,y:t.y,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"improvedMine"}}}});
  const rolls=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);rolls.push(formula);}};
  await command("movePedestrian",p,{dx:1,dy:0});assert.deepEqual(rolls,[]);assert.equal(p.system.health.value,3);assert.equal(scene.drawings.length,1);
});

test("burning oil injures stationary pedestrians only at turn end and body armor absorbs it",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");p.system.bodyArmor.value=2;
  roadDrawing({x:t.x,y:t.y,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil"}}}});
  for(let i=0;i<4;i++)await command("next");assert.equal(p.system.bodyArmor.value,2);
  await command("next");assert.equal(p.system.bodyArmor.value,1);assert.equal(p.system.health.value,3);
  for(let i=0;i<10;i++)await command("next");assert.equal(p.system.bodyArmor.value,0);assert.equal(p.system.health.value,2);
});

test("incapacitation cancels a pedestrian's pending stand instead of later raising an unconscious character",async()=>{
  const p=driver("Walker");game.actors.push(p);token(p,100,400,0);canvas.scene=scene;await command("start");await command("dropProne",p);await command("standUp",p);
  await command("injurePerson",p,{amount:2});assert.equal(p.system.health.value,1);assert.equal(p.system.pedestrian.standingUntil,null);assert.equal(p.system.pedestrian.pace,"rest");
  for(let i=0;i<5;i++)await command("next");assert.equal(p.system.pedestrian.prone,true);
});

test("crew represented outside a vehicle neither take its interior/fire damage nor remotely steer it",async()=>{
  const p=driver("Outside driver"),a=vehicle("Car",p);p.system.pedestrian={pace:"stationary"};game.actors.push(p,a);token(p,500,500,0);token(a,0,400,0);canvas.scene=scene;await command("start");
  a.system.armor.front.value=0;await command("damage",a,{side:"front",amount:4});assert.equal(p.system.health.value,3);assert.equal(a.system.armor.rear.value,16);
  a.system.speed=30;await assert.rejects(command("move",a,{kind:"bend",angle:15,distance:1}),/driverless/);
  a.system.speed=0;a.system.burning=true;saved.phase=5;await command("next");assert.equal(p.system.health.value,3);
  await command("end");await command("start");await assert.rejects(command("speed",a,{speed:5}),/on foot/);
});

test("doors, harnessed entry and exit save their full deadlines and actual occupant position",async()=>{
  const {p,a,foot,seat,payload}=await boardingFixture();
  await assert.rejects(command("board",p,{...payload,harness:true}),/Open the door/);
  await command("door",p,{...payload,open:true});await phases(4);assert.equal(a.system.doors?.left,undefined);await phases(1);assert.equal(a.system.doors.left,true);
  await command("board",p,{...payload,harness:true});assert.equal(p.toObject().system.boarding.at,30);
  await assert.rejects(command("pedestrianPace",p,{pace:"run",speed:12.5}),/pending door or boarding/);
  await phases(24);assert.notEqual(p.system.onFoot,false);assert.notEqual(foot.hidden,true);
  await phases(1);assert.equal(p.system.onFoot,false);assert.equal(p.system.seatedVehicle,a.uuid);assert.equal(foot.hidden,true);assert.equal(seat.system.seatHarness,true);assert.deepEqual(p.system.boarding,{});
  await command("disembark",p,payload);await phases(14);assert.equal(p.system.onFoot,false);
  await phases(1);assert.equal(p.system.onFoot,true);assert.equal(p.system.seatedVehicle,"");assert.equal(foot.hidden,false);assert.equal(seat.system.seatHarness,false);assert.equal(p.system.pedestrian.pace,"stationary");
});

test("unharnessed seats use one second and a closed door prevents disembarking",async()=>{
  const {p,a,seat,payload}=await boardingFixture();await command("door",p,{...payload,open:true});await phases(5);
  await command("board",p,{...payload,harness:false});await phases(5);assert.equal(p.system.onFoot,false);assert.equal(seat.system.seatHarness,false);
  await command("door",p,{...payload,open:false});await phases(4);assert.equal(a.system.doors.left,true);await phases(1);assert.equal(a.system.doors.left,false);
  await assert.rejects(command("disembark",p,payload),/Open the door/);
  await command("door",p,{...payload,open:true});await phases(5);await command("disembark",p,payload);await phases(5);assert.equal(p.system.onFoot,true);
});

test("legacy seated crew remain occupants when opening a door and unfinished actions cancel on restart",async()=>{
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);const car=token(a,400,400,0);canvas.scene=scene;await command("build",a);await command("start");
  await command("door",p,{targetUuid:car.uuid,side:"left",open:true});assert.equal(p.system.onFoot,false);assert.equal(p.system.seatedVehicle,a.uuid);
  await command("end");await command("start");assert.deepEqual(p.system.boarding,{});assert.equal(a.system.doors?.left,undefined);assert.equal(p.system.onFoot,false);
});

test("boarding cancellation preserves outside position and does not finish an unavailable seat",async()=>{
  const {p,a,foot,seat,payload}=await boardingFixture();await command("door",p,{...payload,open:true});await phases(5);await command("board",p,{...payload,harness:true});
  seat.system.durability.value=0;await phases(25);assert.notEqual(p.system.onFoot,false);assert.notEqual(foot.hidden,true);assert.deepEqual(p.system.boarding,{});
  await assert.rejects(execute({action:"door",actorUuid:p.uuid,payload:{...payload,open:false,phase:phaseKey(saved)}},observer),/Own this character/);
  a.system.speed=5;await assert.rejects(command("door",p,{...payload,open:false}),/stationary/);
});

test("starting an off vehicle takes three seconds without preventing ordinary weapon fire",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);const car=token(a,0,400,0),target=token(b,0,0,180);await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);await command("build",a);await command("start");
  const payload={targetUuid:car.uuid,side:"left"};await command("stopVehicle",p,payload);await command("startVehicle",p,payload);
  await assert.rejects(command("speed",a,{speed:5}),/running operational/);
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10});assert.equal(weapon.system.ammunition.value,19);
  await phases(14);assert.equal(a.system.ignition.running,false);await phases(1);assert.equal(a.system.ignition.running,true);assert.deepEqual(a.system.ignition.operation,{});
  await command("speed",a,{speed:5});assert.equal(a.system.speed,5);
});

test("open-door damage bypasses or splits the struck armor without losing its internal surplus",async()=>{
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);await command("build",a);a.system.doors={left:true};
  let report=await command("damage",a,{side:"left",amount:4});assert.equal(a.system.armor.left.value,20);assert.equal(a.system.armor.right.value,16);assert.match(report,/open door: 1d6 \[3\] = 3, 4 direct/);
  report=await command("damage",a,{side:"left",amount:7,burst:true});assert.equal(a.system.armor.left.value,17);assert.equal(a.system.armor.right.value,12);assert.match(report,/area-effect split, 4 direct/);
  await command("damage",a,{side:"left",amount:3,collision:true});assert.equal(a.system.armor.left.value,14);
});

test("plant loss cancels starting and a fresh encounter clears the unfinished start without turning it on",async()=>{
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);const car=token(a,0,400,0);await command("build",a);await command("start");const payload={targetUuid:car.uuid,side:"left"};
  await command("stopVehicle",p,payload);await command("startVehicle",p,payload);a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  const report=await phases(15);assert.match(report,/start cancelled/);assert.equal(a.system.ignition.running,false);
  a.items.find(item=>item.system.kind==="plant").system.durability.value=10;await command("startVehicle",p,payload);await command("end");await command("start");assert.deepEqual(a.system.ignition.operation,{});assert.equal(a.system.ignition.running,false);
});

test("first-build chassis and suspension choices cannot change during later recalculation",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);await command("build",a);
  assert.deepEqual(a.toObject().system.originalConstruction,{chassis:"standard",suspension:"heavy",origin:"first-build",sidecarRecorded:true,sidecar:"",sidecarSuspension:"",sidecarSideRecorded:true,sidecarSide:"",bodyRecorded:true,body:"midsize",wheels:4,reversed:false,shapeRecorded:true,streamlined:false,sloped:false,boostersRecorded:true,platinumCatalysts:false,superconductors:false,cellsRecorded:true,extraCells:false,highOutputRecorded:true,highOutputCells:false,frameRecorded:true,lightFrame:false,driverSideRecorded:true,driverSide:"left"});
  a.system.power.value=12;a.system.armor.front.value=7;
  a.system.design.chassis="heavy";await assert.rejects(command("build",a),/original chassis and suspension/);
  assert.equal(a.system.power.value,12);assert.equal(a.system.armor.front.value,7);assert.equal(a.system.originalConstruction.chassis,"standard");
  a.system.design.chassis="standard";a.system.design.suspension="light";await assert.rejects(command("build",a),/original chassis and suspension/);
  a.system.design.suspension="heavy";await command("build",a);assert.equal(a.system.power.value,12);assert.equal(a.system.armor.front.value,7);
});

test("legacy initialized vehicles record current choices without inventing historical originals or restoring resources",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);a.system.initialized=true;a.system.design.chassis="heavy";a.system.power.value=9;
  await a.createEmbeddedDocuments("Item",[{name:"Old plant",type:"component",system:{kind:"plant",durability:{value:6,max:10}}}]);
  await command("build",a);
  assert.deepEqual(a.system.originalConstruction,{chassis:"heavy",suspension:"heavy",origin:"legacy-current",sidecarRecorded:true,sidecar:"",sidecarSuspension:"",sidecarSideRecorded:true,sidecarSide:"",bodyRecorded:true,body:"midsize",wheels:4,reversed:false,shapeRecorded:true,streamlined:false,sloped:false,boostersRecorded:true,platinumCatalysts:false,superconductors:false,cellsRecorded:true,extraCells:false,highOutputRecorded:true,highOutputCells:false,frameRecorded:true,lightFrame:false,driverSideRecorded:true,driverSide:"left"});assert.equal(a.system.power.value,9);assert.equal(a.items[0].system.durability.value,6);
  a.system.design.chassis="standard";await assert.rejects(command("build",a),/original chassis and suspension/);
});

test("encounter start preflights every original construction before resetting any participant",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);token(b,0,0,180);
  await command("build",a);await command("build",b);a.system.turnState={evidence:"keep until valid start"};b.system.design.suspension="light";
  await assert.rejects(command("start"),/original chassis and suspension/);
  assert.deepEqual(a.system.turnState,{evidence:"keep until valid start"});assert.equal(saved.active,false);
});

test("paid weapon modification spends parts and retrofit costs and records installation",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  assert.equal(a.system.acceleration,10);assert.equal(a.system.topSpeed,122.5);a.system.power.value=17;a.system.armor.front.value=9;a.system.tires[0].value=4;
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  const report=await command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"});
  assert.match(report,/\$1600, including \$100 retrofit/);assert.equal(fundsBalance(a.system.service),400);assert.equal(a.system.service.minutes,30);assert.equal(a.system.service.salvaged.length,0);
  const weapon=a.items.find(item=>item.type==="weapon");assert.equal(weapon.system.ammunition.value,20);assert.equal(a.system.service.log[0].retrofitCost,100);
  assert.equal(a.system.acceleration,5);assert.equal(a.system.topSpeed,117.5);assert.equal(a.system.power.value,17);assert.equal(a.system.armor.front.value,9);assert.equal(a.system.tires[0].value,4);
  assert.deepEqual(a.system.originalWeapons.slots,[]);await command("build",a);assert.deepEqual(a.system.originalWeapons.slots,[]);
});

test("a failed paid installation retains purchased stock and retrying never charges twice",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=0;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  await command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"});
  assert.equal(a.items.filter(item=>item.type==="weapon").length,0);assert.equal(fundsBalance(a.system.service),400);assert.equal(a.system.service.minutes,60);
  const stock=a.system.service.salvaged[0];assert.equal(stock.purchaseCost,1600);assert.equal(stock.system.ammunition.value,20);assert.equal(a.system.service.log[1].success,false);
  p.system.mechanic=3;await command("service",a,{operation:"installPart",target:`stock:${stock.inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(fundsBalance(a.system.service),400);assert.equal(a.system.service.minutes,90);assert.equal(a.system.service.salvaged.length,0);assert.equal(a.items.filter(item=>item.type==="weapon").length,1);
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
  assert.equal(a.system.acceleration,5);assert.equal(a.system.topSpeed,117.5);
});

test("campaign component removal refreshes performance without healing or recreating removed plants",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("preset",a,{preset:"gun"});await command("build",a);
  const weapon=a.items.find(item=>item.type==="weapon"),plant=a.items.find(item=>item.system.kind==="plant");plant.system.durability.value=4;a.system.power.value=11;
  assert.equal(a.system.acceleration,5);await command("service",a,{operation:"salvage",target:weapon.id,person:p.id,tools:"basic"});
  assert.equal(a.system.acceleration,10);assert.equal(a.system.topSpeed,122.5);assert.equal(a.system.power.value,11);assert.equal(plant.system.durability.value,4);
  await command("service",a,{operation:"salvage",target:plant.id,person:p.id,tools:"basic"});assert.equal(a.items.some(item=>item.system.kind==="plant"),false);
});

test("starting an upgraded saved vehicle refreshes stale equipment performance without refilling it",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);await command("build",a);
  await command("preset",a,{preset:"gun"});a.system.power.value=12;a.system.armor.front.value=7;
  assert.equal(a.system.topSpeed,122.5);await command("start");
  assert.equal(a.system.topSpeed,117.5);assert.equal(a.system.acceleration,5);assert.equal(a.system.power.value,12);assert.equal(a.system.armor.front.value,7);
});

for(const depleted of [false,true])test(`${depleted?"fuel depletion":"a destroyed plant"} prevents acceleration but preserves braking and normal coasting`,async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);await command("build",a);await command("start");a.system.speed=40;
  if(depleted)a.system.power.value=0;else a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  await assert.rejects(command("speed",a,{speed:45}),/Acceleration requires/);assert.equal(a.system.speed,40);
  await command("speed",a,{speed:30});assert.equal(a.system.speed,30);
  saved.phase=5;await command("skipMovement",a);await command("next");assert.equal(a.system.speed,25);
});

test("a destroyed plant blocks manual beam fire without spending power or the crew's non-beam action",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);
  await command("preset",a,{preset:"lightLaser"});const beam=a.items[0];await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);await command("build",a);await command("start");
  a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  const payload={itemId:beam.id,targetUuid:target.uuid,person:p.id,side:"front",modifier:10};
  await assert.rejects(command("attack",a,payload),/operational installed power/);assert.equal(a.system.power.value,250);assert.equal(p.system.lastFired,"");assert.equal(beam.system.lastFired,undefined);
  await command("attack",a,{...payload,itemId:weapon.id});assert.equal(weapon.system.ammunition.value,19);assert.equal(a.system.power.value,250);
});

test("unpowered automatic beams skip cleanly while other automatic weapons keep firing",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);token(b,0,0,180);
  await command("preset",a,{preset:"lightLaser"});const beam=a.items[0];await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);
  beam.system.automatic=weapon.system.automatic=true;await command("build",a);await command("start");a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  saved.phase=5;await command("next");assert.equal(saved.turn,2);assert.equal(a.system.power.value,250);assert.equal(beam.system.lastFired,undefined);assert.equal(weapon.system.ammunition.value,19);assert.equal(b.system.armor.front.value,17);
});

test("a mixed link preflights its unpowered beam before spending any other weapon",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);
  await command("preset",a,{preset:"gun"});const weapon=a.items[0];await command("preset",a,{preset:"lightLaser"});const beam=a.items.at(-1);await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[weapon.id,beam.id],aimedWeaponId:weapon.id});await command("build",a);await command("start");
  a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  await a.createEmbeddedDocuments("Item",[{name:"Cargo power unit",type:"component",system:{kind:"plant",location:"cargo",durability:{value:10,max:10}}}]);
  await assert.rejects(command("attack",a,{itemId:link.id,targetUuid:target.uuid,person:p.id,side:"front"}),/operational installed power/);
  assert.equal(weapon.system.ammunition.value,20);assert.equal(a.system.power.value,250);assert.equal(p.system.lastFired,"");assert.equal(saved.pending.length,0);
});

for(const side of ["top","underbody"])test(`${side} penetration includes turret weapons in the vertical damage order`,async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"turret1"});await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);weapon.system.mount="turret";await command("build",a);
  a.system.armor[side].value=0;
  const opposite=side==="top"?"underbody":"top";
  await command("damage",a,{side,amount:5});
  assert.equal(weapon.system.durability.value,0);assert.equal(a.system.armor[opposite].value,18);assert.equal(a.items.find(item=>item.system.kind==="plant").system.durability.value,10);assert.equal(p.system.health.value,3);
});

test("concealed turrets take a crew action and five phases before changing exposure or permitting fire",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);
  await command("preset",a,{preset:"popup1"});const turret=a.items.at(-1);await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);weapon.system.mount="turret";await command("build",a);await command("start");
  const attack={itemId:weapon.id,targetUuid:target.uuid,person:p.id,side:"front",modifier:10};
  await assert.rejects(command("attack",a,attack),/Raise the concealed/);assert.equal(weapon.system.ammunition.value,20);assert.equal(p.system.lastFired,"");
  await command("deployTurret",a,{itemId:turret.id,person:p.id,raised:true});assert.equal(p.system.lastFired,`${saved.id}:1`);
  assert.deepEqual(turret.toObject().system.turretOperation,{encounter:saved.id,at:5,raised:true});
  await assert.rejects(command("deployTurret",a,{itemId:turret.id,person:p.id,raised:true}),/already moving/);
  for(let i=0;i<4;i++)await command("next");assert.equal(turret.system.turretRaised,false);
  await command("next");assert.equal(turret.system.turretRaised,true);assert.deepEqual(turret.system.turretOperation,{});
  await command("attack",a,attack);assert.equal(weapon.system.ammunition.value,19);
  await assert.rejects(command("deployTurret",a,{itemId:turret.id,person:p.id,raised:false}),/already acted/);
  for(let i=0;i<5;i++)await command("next");
  await command("deployTurret",a,{itemId:turret.id,person:p.id,raised:false});
  for(let i=0;i<4;i++)await command("next");assert.equal(turret.system.turretRaised,true);
  await command("next");assert.equal(turret.system.turretRaised,false);
});

test("concealed turret targeting and unusable mounts reject without spending supplies",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);
  const weapon=await gun(a);await command("preset",b,{preset:"popup1"});const turret=b.items.at(-1);await command("start");
  const attack={itemId:weapon.id,targetUuid:target.uuid,person:p.id,targetType:"turret",side:"top",modifier:10};
  await assert.rejects(command("attack",a,attack),/no exposed/);assert.equal(weapon.system.ammunition.value,20);assert.equal(p.system.lastFired,"");
  weapon.system.mount="turret";
  await assert.rejects(command("attack",a,attack),/operational installed mount/);
  await a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.turret1),system:{...PRESETS.turret1.system,location:"cargo"}}]);
  await assert.rejects(command("attack",a,attack),/operational installed mount/);
  const spare=a.items.at(-1);spare.system.location="equipment";spare.system.durability.value=0;
  await assert.rejects(command("attack",a,attack),/operational installed mount/);assert.equal(weapon.system.ammunition.value,20);
  weapon.system.mount="front";turret.system.turretRaised=true;
  await command("attack",a,attack);assert.equal(weapon.system.ammunition.value,19);assert.equal(saved.pending[0].turret,true);
});

test("disabled concealed mounts cancel deployment and new encounters discard unfinished operations",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"popup1"});const turret=a.items.at(-1);
  await command("configureTurret",a,{itemId:turret.id,raised:true});await command("start");
  await assert.rejects(command("configureTurret",a,{itemId:turret.id,raised:false}),/between encounters/);
  await command("deployTurret",a,{itemId:turret.id,person:p.id,raised:false});turret.system.durability.value=0;
  let report;for(let i=0;i<5;i++)report=await command("next");assert.match(report,/deployment cancelled/);assert.equal(turret.system.turretRaised,true);assert.deepEqual(turret.system.turretOperation,{});
  await assert.rejects(command("deployTurret",a,{itemId:turret.id,person:p.id,raised:false}),/disabled/);
  turret.system.durability.value=1;await command("deployTurret",a,{itemId:turret.id,person:p.id,raised:false});
  await command("end");await command("start");assert.equal(turret.system.turretRaised,true);assert.deepEqual(turret.system.turretOperation,{});
});

test("legacy automatic turret weapons skip firing and can be switched off",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"turret2"});await command("preset",a,{preset:"oil"});const weapon=a.items.at(-1);weapon.system.mount="turret";weapon.system.automatic=true;
  await command("start");saved.phase=5;await command("next");assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,25);
  await command("automatic",a,{itemId:weapon.id,person:p.id});assert.equal(weapon.system.automatic,false);
});

test("called turret shots discard overflow above the vehicle interior",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("preset",a,{preset:"turret1"});await command("preset",a,{preset:"gun"});const weapon=a.items.at(-1);weapon.system.mount="turret";await command("build",a);a.system.armor.top.value=0;
  await command("damage",a,{side:"top",turret:true,amount:30});assert.equal(weapon.system.durability.value,0);assert.equal(p.system.health.value,3);assert.equal(a.system.armor.underbody.value,20);assert.equal(a.items.find(item=>item.system.kind==="plant").system.durability.value,10);
});

test("replacing an original weapon in its vacant slot avoids the retrofit premium",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  await command("preset",a,{preset:"gun"});await command("build",a);const weapon=a.items.find(item=>item.type==="weapon");
  await command("removeEquipment",a,{itemId:weapon.id});a.system.service={funds:1500,minutes:0,log:[],salvaged:[]};
  await command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"});
  assert.equal(fundsBalance(a.system.service),0);assert.equal(a.system.service.log[0].retrofitCost,0);assert.equal(a.system.service.log[0].originalMatch,true);
});

test("purchase preflight rejects unsupported parts, inadequate skill, funds and mounting without expenditure",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);game.actors.push(p,a);await command("build",a);a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  const payload={preset:"gun",mount:"front",person:p.id,tools:"basic"};
  await assert.rejects(command("purchaseWeapon",a,{...payload,preset:"extinguisher"}),/weapon preset/);
  await assert.rejects(command("purchaseWeapon",a,payload),/cannot be attempted/);p.system.mechanic=3;
  await assert.rejects(command("purchaseWeapon",a,{...payload,mount:"turret"}),/Turret capacity/);
  a.system.service.funds=100;await assert.rejects(command("purchaseWeapon",a,payload),/\$1600/);
  assert.equal(fundsBalance(a.system.service),100);assert.equal(a.system.service.minutes,0);assert.equal(a.system.service.log.length,0);assert.equal(a.system.service.salvaged.length,0);
  await assert.rejects(execute({action:"purchaseWeapon",actorUuid:a.uuid,payload},observer),/You must own this vehicle/);
});
test("recalculating a built vehicle preserves damage, ammunition and power",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);
  const weapon=await gun(car);await command("build",car);
  await car.update({"system.armor.front.value":7,"system.power.value":12,"system.burning":true});
  car.system.tires[0].value=2;await weapon.update({"system.ammunition.value":1,"system.durability.value":1});
  car.items.find(item=>item.system.kind==="plant").system.durability.value=2;
  await command("build",car);
  assert.equal(car.system.armor.front.value,7);assert.equal(car.system.power.value,12);
  assert.equal(car.system.tires[0].value,2);assert.equal(car.system.burning,true);
  assert.equal(weapon.system.ammunition.value,1);assert.equal(weapon.system.durability.value,1);
  assert.equal(car.items.find(item=>item.system.kind==="plant").system.durability.value,2);
});

test("integral roll frames protect only penetrated impact damage and cannot be retrofitted",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"rollCage"});const frame=a.items[0];await gun(a);const weapon=a.items.find(item=>item.type==="weapon");
  await command("build",a);const plant=a.items.find(item=>item.system.kind==="plant");
  await assert.rejects(command("preset",a,{preset:"rollCage"}),/first build/);
  a.system.armor.front.value=2;
  await command("damage",a,{side:"front",amount:11,collision:true,cause:"ram"});
  assert.equal(a.system.armor.front.value,0);assert.equal(weapon.system.durability.value,0);assert.equal(plant.system.durability.value,7);
  await command("damage",a,{side:"front",amount:9,collision:true,cause:"roll"});assert.equal(plant.system.durability.value,7);
  await command("damage",a,{side:"front",amount:3});assert.equal(plant.system.durability.value,4);
  frame.system.location="cargo";
  await command("damage",a,{side:"front",amount:1,collision:true,cause:"roll"});assert.equal(plant.system.durability.value,3);
});

test("scheduled rolling damage reaches armor but is stopped before protected internals",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("preset",a,{preset:"rollCage"});await command("build",a);await command("start");a.system.speed=10;
  a.system.armor.right.value=1;
  a.system.turnState.crash={kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null};
  await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.armor.right.value,0);assert.equal(a.items.find(item=>item.system.kind==="plant").system.durability.value,10);assert.equal(p.system.health.value,3);
});

test("saved impact-seat assignments protect only the harnessed occupant in impacts",async()=>{
  const p=driver("Driver"),q=driver("Gunner"),a=vehicle("Car",p);game.actors.push(p,q,a);
  a.system.crew.push({actorId:q.id,role:"gunner"});p.system.health={value:10,max:10};q.system.health={value:10,max:10};
  await command("preset",a,{preset:"safetySeat"});const seat=a.items[0];
  await command("configureSeat",a,{itemId:seat.id,person:p.id,harness:true});
  assert.equal(seat.toObject().system.seatHarness,true);
  a.system.armor.front.value=0;
  await command("damage",a,{side:"front",amount:12,collision:true,cause:"ram"});
  assert.equal(p.system.health.value,7);assert.equal(q.system.health.value,4);
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d2")this.total=1;return this;}};
  await command("damage",a,{side:"front",amount:4});assert.equal(p.system.health.value,3);
  await command("configureSeat",a,{itemId:seat.id,person:p.id,harness:false});p.system.health.value=10;q.system.health.value=10;
  await command("damage",a,{side:"front",amount:12,collision:true,cause:"roll"});assert.equal(p.system.health.value,4);assert.equal(q.system.health.value,4);
  await command("configureSeat",a,{itemId:seat.id,person:p.id,harness:true});seat.system.location="cargo";p.system.health.value=10;q.system.health.value=10;
  await command("damage",a,{side:"front",amount:12,collision:true});assert.equal(p.system.health.value,4);
});

test("seat assignment rejects missing crew, duplicates, cycles and mid-encounter changes",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"safetySeat"});const seat=a.items[0];
  await assert.rejects(command("configureSeat",a,{itemId:seat.id,person:"missing",harness:true}),/crew member/);
  await command("configureSeat",a,{itemId:seat.id,person:p.id,harness:true});
  await command("preset",a,{preset:"safetySeat"});
  await assert.rejects(command("configureSeat",a,{itemId:a.items[1].id,person:p.id,harness:true}),/already/);
  a.system.design.body="cycleHeavy";
  await assert.rejects(command("configureSeat",a,{itemId:seat.id,person:p.id,harness:true}),/Cycles/);a.system.design.body="midsize";
  await command("start");await assert.rejects(command("configureSeat",a,{itemId:seat.id,person:p.id,harness:false}),/between encounters/);
  assert.equal(seat.system.seatHarness,true);
});

for(const [weather,expected]of [["dry",2],["heavyRain",1],["ice",-1]]) {
  test(`anti-lock braking preserves rapid-braking tires and reduces adverse ${weather} conditions once`,async()=>{
    const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
    await command("preset",a,{preset:"brakeControl"});await command("build",a);await command("start");a.system.speed=35;a.system.handling=9;
    a.system.conditions={surface:"paved",weather,bank:"flat"};
    await command("speed",a,{speed:0});
    assert.equal(a.system.handling,expected);assert(a.system.tires.every(tire=>tire.value===9));
  });
}

test("anti-lock controllers leave normal hazards unchanged and cargo or disabled gear cannot stop tire wear",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"brakeControl"});const controller=a.items[0];await command("build",a);await command("start");
  a.system.conditions={surface:"gravel",weather:"heavyRain",bank:"flat"};a.system.handling=9;
  await command("hazard",a,{difficulty:1});assert.equal(a.system.handling,5);
  for(const location of ["cargo","equipment"]) {
    controller.system.location=location;if(location==="equipment")controller.system.durability.value=0;
    saved.turn++;a.system.speed=35;a.system.handling=9;
    await command("speed",a,{speed:0});
  }
  assert(a.system.tires.every(tire=>tire.value===5));
});

test("anti-lock braking reduces combined oil and weather by one without reducing base difficulty",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"brakeControl"});await command("build",a);await command("start");a.system.speed=20;a.system.handling=9;
  a.system.conditions={surface:"paved",weather:"heavyRain",bank:"flat"};
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await command("speed",a,{speed:5});assert.equal(a.system.handling,5);
});

test("adaptive suspension handling is reversible off-road and survives recalculation",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"activeSuspension"});await command("build",a);assert.equal(a.system.handlingClass,4);
  await command("conditions",a,{surface:"offroad",weather:"dry",bank:"flat"});assert.equal(a.system.handlingClass,0);
  await command("build",a);assert.equal(a.system.handlingClass,0);
  await command("conditions",a,{surface:"paved",weather:"dry",bank:"flat"});assert.equal(a.system.handlingClass,4);
  await command("conditions",a,{surface:"paved",weather:"dry",bank:"flat"});assert.equal(a.system.handlingClass,4);
  await command("start");a.items.find(item=>item.system.kind==="activeSuspension").system.durability.value=0;
  await command("hazard",a,{difficulty:0});assert.equal(a.system.handlingClass,3);assert.equal(a.system.equipmentHandling,0);
  await command("hazard",a,{difficulty:0});assert.equal(a.system.handlingClass,3);
});

test("adaptive suspension wheel loss uses normal D6 checks while still immobilizing a cycle",async()=>{
  const p=driver("Pilot"),a=vehicle("Cycle",p);game.actors.push(p,a);token(a,0,400,0);
  a.system.design={...a.system.design,body:"cycleHeavy",plant:"cycle4",wheels:2};
  for(const side of ["left","right","top","underbody"])a.system.armor[side]={value:0,max:0,metal:0,metalMax:0};
  await command("preset",a,{preset:"activeSuspension"});await command("build",a);await command("start");a.system.handling=12;
  const before=a.system.handlingClass;await command("wheel",a,{tire:0,present:false});
  assert.equal(a.system.handlingClass,before-2);assert.equal(a.system.handling,6);assert.equal(a.system.turnState.crash,undefined);
  await assert.rejects(command("speed",a,{speed:5}),/Missing wheels/);
});

test("ordinary fire erodes rated components without treating hardware status markers as one DP",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"rollCage"});await command("preset",a,{preset:"activeSuspension"});await command("build",a);await command("start");
  const frame=a.items.find(item=>item.system.kind==="rollCage"),controller=a.items.find(item=>item.system.kind==="activeSuspension"),plant=a.items.find(item=>item.system.kind==="plant");
  a.system.burning=true;saved.phase=5;await command("next");
  assert.equal(plant.system.durability.value,9);assert.equal(frame.system.durability.value,1);assert.equal(controller.system.durability.value,1);assert.equal(a.system.handlingClass,4);
});

test("aerodynamic HC follows commanded speed changes without stacking",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"spoiler"});await command("preset",a,{preset:"airdam"});await command("build",a);await command("start");a.system.speed=60;
  await command("speed",a,{speed:65});assert.equal(a.system.handlingClass,4);assert.equal(a.system.equipmentHandling,1);
  await command("hazard",a,{difficulty:0});assert.equal(a.system.handlingClass,4);
  saved.turn++;await command("speed",a,{speed:60});assert.equal(a.system.handlingClass,3);assert.equal(a.system.equipmentHandling,0);
});

for(const both of [false,true])test(`a ${both?"paired":"single"} aerodynamic aid changes maneuver difficulty at exactly sixty`,async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("preset",a,{preset:"spoiler"});if(both)await command("preset",a,{preset:"airdam"});await command("build",a);a.system.speed=60;await command("start");
  await command("move",a,{tokenUuid:t.uuid,kind:"bend",distance:1,angle:15});
  assert.equal(a.system.handlingClass,3);assert.equal(a.system.handling,both?3:2);
});

test("plastic aerodynamic aids on metal armor retain cumulative damage and lose benefits independently",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"airdam"});await command("preset",a,{preset:"spoiler"});a.system.armor.front.metal=a.system.armor.front.metalMax=10;
  a.system.speed=65;await command("build",a);const front=a.items.find(item=>item.system.kind==="airdam"),rear=a.items.find(item=>item.system.kind==="spoiler");
  await command("damage",a,{side:"front",amount:15});assert.equal(front.system.durability.value,1);assert.equal(front.system.impactDamage,15);
  await command("damage",a,{side:"front",amount:15});assert.equal(front.system.durability.value,0);assert.equal(front.system.impactDamage,30);assert.equal(rear.system.durability.value,1);assert.equal(a.system.handlingClass,4);
  await command("damage",a,{side:"rear",amount:20});assert.equal(rear.system.durability.value,0);assert.equal(a.system.handlingClass,3);
});

test("a penetrating hit also disables a stabilizer behind depleted opposite armor",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"spoiler"});const rear=a.items[0];p.system.health.value=0;a.system.armor.front.value=0;a.system.armor.rear.value=1;
  await command("damage",a,{side:"front",amount:3});assert.equal(a.system.armor.rear.value,0);assert.equal(rear.system.durability.value,0);assert.equal(rear.system.impactDamage,3);
});

test("wheelguard assignment persists construction without restoring damaged armor",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];
  await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:10,metal:0});
  assert.equal(guard.system.guardArmor.value,10);await command("build",a);assert.equal(a.system.handlingClass,2);
  guard.system.guardArmor.value=2;
  await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:8,metal:0});assert.equal(guard.system.guardArmor.value,2);
  await command("build",a);assert.equal(guard.system.guardArmor.value,2);assert.equal(a.system.handlingClass,2);
  await assert.rejects(command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:11,metal:0}),/40 lb/);
  await assert.rejects(command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:0,metal:1}),/Metal wheel guards/);
});

test("intercepted tire shots erode guard armor and pass only penetration to the tire",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];
  await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});await command("build",a);
  const first=await command("damage",a,{tire:0,amount:3,wheelDamage:true});assert.match(first,/intercepted \(3\), absorbed 3/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(a.system.tires[0].value,9);
  await command("damage",a,{tire:0,amount:4,wheelDamage:true});
  assert.equal(guard.system.guardArmor.value,0);assert.equal(guard.system.durability.value,0);assert.equal(a.system.tires[0].value,7);assert.equal(a.system.handlingClass,3);
});

test("bypassed guards and adjudicated wear leave guard armor intact",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});await command("build",a);
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=6;return this;}};
  const result=await command("damage",a,{tire:0,amount:2,wheelDamage:true});assert.match(result,/bypassed \(6\)/);assert.equal(a.system.tires[0].value,7);
  await command("damage",a,{tire:0,amount:1});assert.equal(a.system.tires[0].value,6);assert.equal(guard.system.guardArmor.value,5);
});

test("reflective metal guards use armor penetration while exposed mines bypass them",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  a.system.design.armorType="reflective";a.system.armor.front.metalMax=1;
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:4,metal:1});await command("build",a);
  await command("damage",a,{tire:0,amount:8,wheelDamage:true,laser:true,dice:[6,2]});
  assert.equal(guard.system.guardMetal.value,0);assert.equal(guard.system.guardArmor.value,1);assert.equal(a.system.tires[0].value,9);
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"mine",checked:[]}}}});
  await command("start");a.system.speed=10;await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(guard.system.guardArmor.value,1);assert.equal(a.system.tires[0].value,6);
});

test("retracting a pair consumes a firing action and changes protection only after five phases",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  const {guards,actuator}=await retractableGuards(a);await gun(a);const weapon=a.items.find(item=>item.type==="weapon");await command("build",a);await command("start");
  await command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:false});
  assert.equal(p.system.lastFired,`${saved.id}:1`);assert.equal(actuator.toObject().system.guardOperation.raised,false);
  await assert.rejects(command("automatic",a,{itemId:weapon.id,person:p.id}),/already acted/);
  for(let i=0;i<4;i++)await command("next");
  assert(guards.every(guard=>guard.system.guardRaised));assert.equal(a.system.handlingClass,2);
  await command("next");assert(guards.every(guard=>!guard.system.guardRaised));assert.equal(a.system.handlingClass,3);assert.deepEqual(actuator.system.guardOperation,{});
  await command("damage",a,{tire:0,amount:1,wheelDamage:true});assert.equal(a.system.tires[0].value,8);assert.equal(guards[0].system.guardArmor.value,5);
  await command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:true});
  for(let i=0;i<5;i++)await command("next");assert(guards.every(guard=>guard.system.guardRaised));assert.equal(a.system.handlingClass,2);
});

test("invalid or unavailable retractable pairs reject before consuming the crew action",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  const {guards,actuator}=await retractableGuards(a);await command("build",a);await command("start");
  await assert.rejects(command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:true}),/already in/);assert.equal(p.system.lastFired,"");
  guards[0].system.durability.value=0;
  await assert.rejects(command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:false}),/destroyed wheel guard/);assert.equal(p.system.lastFired,"");
  guards[0].system.durability.value=1;actuator.system.durability.value=0;
  await assert.rejects(command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:false}),/disabled/);assert.equal(p.system.lastFired,"");
});

test("a missing guard cancels pending deployment and a fresh encounter clears stale operations",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);
  const {guards,actuator}=await retractableGuards(a);await command("build",a);await command("start");
  await command("deployGuardPair",a,{itemId:actuator.id,person:p.id,raised:false});await a.deleteEmbeddedDocuments("Item",[guards[0].id]);
  let result;for(let i=0;i<5;i++)result=await command("next");assert.match(result,/cancelled/);assert.equal(guards[1].system.guardRaised,true);assert.deepEqual(actuator.system.guardOperation,{});
  actuator.system.guardOperation={encounter:saved.id,at:999,raised:false};await command("end");await command("start");assert.deepEqual(actuator.system.guardOperation,{});assert.equal(guards[1].system.guardRaised,true);
});

test("removing an actuator restores fixed guards and still honors ownership and service locks",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  const {guards,actuator}=await retractableGuards(a,{raised:false});await command("build",a);assert.equal(a.system.handlingClass,3);
  await assert.rejects(execute({action:"removeEquipment",actorUuid:a.uuid,payload:{itemId:actuator.id}},observer),/own/);
  a.system.service={funds:0,minutes:0,log:[],salvaged:[],replacements:[{itemId:actuator.id}]};
  await assert.rejects(command("removeEquipment",a,{itemId:actuator.id}),/pending replacement/);
  a.system.service.replacements=[];await command("removeEquipment",a,{itemId:actuator.id});
  assert.equal(a.items.get(actuator.id),undefined);assert(guards.every(guard=>guard.system.guardRaised));assert.equal(a.system.handlingClass,2);
});

test("paid guard armor repair restores three points and reactivates the appropriate HC penalty",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});await command("build",a);
  await command("damage",a,{tire:0,amount:5,wheelDamage:true});assert.equal(guard.system.durability.value,0);assert.equal(a.system.handlingClass,3);
  a.system.service={funds:100,minutes:0,log:[],salvaged:[]};
  await command("service",a,{operation:"repair",target:`guard:${guard.id}:plastic`,person:p.id,tools:"basic"});
  assert.equal(guard.system.guardArmor.value,3);assert.equal(guard.system.guardArmor.max,5);assert.equal(guard.system.durability.value,1);assert.equal(a.system.handlingClass,2);
  assert.equal(fundsBalance(a.system.service),0);assert.equal(a.system.service.minutes,30);assert.equal(a.system.service.log[0].cost,100);
});

test("guard repair failures keep damage and funds while recording time",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=0;game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];await command("configureWheelguard",a,{itemId:guard.id,corner:"rear-left",plastic:5,metal:0});guard.system.guardArmor.value=1;
  a.system.service={funds:200,minutes:0,log:[],salvaged:[]};
  await command("service",a,{operation:"repair",target:`guard:${guard.id}:plastic`,person:p.id,tools:"basic"});
  assert.equal(guard.system.guardArmor.value,1);assert.equal(fundsBalance(a.system.service),200);assert.equal(a.system.service.minutes,60);
  assert.equal(a.system.service.log[0].success,false);assert.equal(a.system.service.log[0].cost,0);
  await assert.rejects(command("service",a,{operation:"juryRig",target:`guard:${guard.id}:plastic`,person:p.id,tools:"basic"}),/repair only/);
});

// Sacha, 2026-12-23 (#23): the metal's own finish sets its repair price; reflective plastic beside it does not.
for(const [material,finish,cost,remaining]of [["plastic","plain",166.67,833.33],["reflective","plain",166.67,833.33],["plastic","reflective",333.33,666.67]])test(`guard metal repair charges ${finish} metal's parts price over ${material} plastic`,async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);a.system.design.armorType=material;a.system.design.metalFinish=finish;a.system.armor.front.metalMax=1;
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];await command("configureWheelguard",a,{itemId:guard.id,corner:"rear-left",plastic:0,metal:2});
  guard.system.guardMetal.value=0;guard.system.durability.value=0;a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  await command("service",a,{operation:"repair",target:`guard:${guard.id}:metal`,person:p.id,tools:"basic"});
  assert.equal(guard.system.guardMetal.value,2);assert.equal(guard.system.durability.value,1);assert.equal(a.system.service.log[0].cost,cost);assert.equal(fundsBalance(a.system.service),remaining);
});

test("campaign service saves repairs, failed-attempt time and one-time jury rigs",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  car.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  const weapon=await gun(car);weapon.system.durability.value=1;
  const payload={operation:"repair",target:weapon.id,person:person.id,tools:"basic"};
  await command("service",car,payload);assert.equal(weapon.system.durability.value,2);
  assert.equal(car.system.service.minutes,30);assert.equal(car.system.service.log[0].success,true);
  weapon.system.kind="laser";
  await command("service",car,payload);assert.equal(weapon.system.durability.value,2);
  assert.equal(car.system.service.minutes,60);assert.equal(car.system.service.log[1].success,false);
  weapon.system.kind="projectile";weapon.system.durability.value=0;
  // A complete four-case portable shop on the vehicle supplies the +1.
  await car.createEmbeddedDocuments("Item",Array.from({length:4},()=>structuredClone(PRESETS.portableShopCase)));
  await command("service",car,{...payload,operation:"juryRig",tools:"portable"});
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.juryRigged,true);
  weapon.system.durability.value=0;
  await assert.rejects(command("service",car,{...payload,operation:"juryRig"}),/again/);
  assert.equal(car.system.service.minutes,90);
});

test("salvage transfers a component to saved inventory and enforces campaign authority",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  const weapon=await gun(car);const payload={operation:"salvage",target:weapon.id,person:person.id,tools:"basic"};
  await assert.rejects(execute({action:"service",actorUuid:car.uuid,payload},observer),/You must own this vehicle/);
  await command("service",car,payload);assert.equal(car.items.length,0);
  assert.equal(car.system.service.salvaged[0].name,"Test gun");
  assert.equal(car.system.service.salvaged[0].system.ammunition.value,20);
  assert.equal(car.system.service.salvaged[0]._id,undefined);
  await assert.rejects(command("service",car,payload),/Choose/);
  await command("start");await assert.rejects(command("service",car,payload),/between encounters/);
});

test("magazine selection is free but shots still obey weapon and crew limits",async()=>{
  const p=driver("Pilot"),q=driver("Target pilot"),a=vehicle("Car",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);token(a,0,400,0);const target=token(b,0,0,180);
  await command("magazine",a,{itemId:weapon.id,operation:"add"});
  assert.equal(weapon.system.durability.max,4);assert.equal(weapon.system.magazines[0].ammunition.value,0);
  weapon.system.magazines[0].ammunition.value=3;
  await assert.rejects(command("magazine",a,{itemId:weapon.id,operation:"select",magazineId:"duel"}),/selector/);
  await command("magazine",a,{itemId:weapon.id,operation:"selector"});
  await command("start");
  await command("magazine",a,{itemId:weapon.id,operation:"select",magazineId:"duel"});assert.equal(p.system.lastFired,"");
  await command("attack",a,{itemId:weapon.id,targetUuid:target.uuid,side:"front",person:p.id,modifier:10});
  assert.equal(weapon.system.ammunition.value,20);assert.equal(weapon.system.magazines[0].ammunition.value,2);
  await assert.rejects(command("attack",a,{itemId:weapon.id,targetUuid:target.uuid,side:"front",person:p.id}),/already fired/);
  await assert.rejects(command("magazine",a,{itemId:weapon.id,operation:"add"}),/between encounters/);
});

test("reloading bills only missing rounds in the selected magazine and records time",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  const weapon=await gun(car);weapon.system.ammunition.value=1;
  weapon.system.magazines=[{id:"reserve",ammunition:{value:0,max:20}}];weapon.system.selectedMagazine="reserve";
  car.system.service={funds:500,minutes:0,log:[],salvaged:[]};
  const payload={operation:"reload",target:weapon.id,person:person.id,tools:"basic"};
  await command("service",car,payload);
  assert.equal(weapon.system.ammunition.value,1);assert.equal(weapon.system.magazines[0].ammunition.value,20);
  assert.equal(fundsBalance(car.system.service),0);assert.equal(car.system.service.minutes,30);
  assert.equal(car.system.service.log[0].cost,500);
  assert.equal(car.system.service.log[0].target,"Test gun");assert.equal(car.system.service.log[0].threshold,1);
  await assert.rejects(command("service",car,payload),/full/);
  weapon.system.selectedMagazine="";await assert.rejects(command("service",car,payload),/requires/);
  assert.equal(car.system.service.minutes,30);assert.equal(weapon.system.ammunition.value,1);
});

test("disposable launcher replacement preserves a paid spare across failed installation",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  await command("preset",car,{preset:"rocket"});const weapon=car.items[0];weapon.system.ammunition.value=0;
  car.system.service={funds:200,minutes:0,log:[],salvaged:[]};
  const payload={target:weapon.id,person:person.id,tools:"basic"};
  await assert.rejects(command("service",car,{...payload,operation:"reload"}),/replacement/);
  await command("service",car,{...payload,operation:"replaceDisposable"});
  assert.equal(fundsBalance(car.system.service),0);assert.equal(weapon.system.durability.value,0);
  assert.equal(car.system.service.replacements[0].item.system.ammunition.value,1);
  await command("service",car,{...payload,operation:"replaceDisposable"});
  assert.equal(car.system.service.log.at(-1).success,false);assert.equal(car.system.service.replacements.length,1);
  await car.createEmbeddedDocuments("Item",Array.from({length:4},()=>structuredClone(PRESETS.portableShopCase)));
  await command("service",car,{...payload,operation:"replaceDisposable",tools:"portable"});
  assert.equal(fundsBalance(car.system.service),0);assert.equal(car.system.service.minutes,90);
  assert.equal(weapon.system.ammunition.value,1);assert.equal(weapon.system.durability.value,2);
  assert.equal(car.system.service.replacements.length,0);assert.equal(car.system.service.salvaged.length,1);
});

test("campaign advancement persists restricted spending, money and training time",async()=>{
  const person=driver("Pilot");game.actors.push(person);
  await command("recordCampaign",person,{kind:"general",amount:5,note:"Event award"});
  await command("recordCampaign",person,{kind:"specific",skill:"gunnery",amount:7,note:"Combat use"});
  await command("improveSkill",person,{skill:"gunnery"});
  assert.equal(person.system.gunnery,1);assert.equal(person.system.campaign.general,2);
  assert.equal(person.system.campaign.skillPoints[0].points,0);
  await command("recordCampaign",person,{kind:"general",amount:8,note:"Mission award"});
  await command("recordCampaign",person,{kind:"funds",amount:1000,note:"Training allowance"});
  await command("recordCampaign",person,{kind:"months",amount:3,note:"Downtime completed"});
  await command("improveSkill",person,{skill:"handgunner"});
  assert.equal(person.system.campaign.skills[0].level,0);
  assert.equal(fundsBalance(person.system.campaign),0);assert.equal(person.system.campaign.months,0);
  await assert.rejects(execute({action:"recordCampaign",actorUuid:person.uuid,payload:{kind:"general",amount:10,note:"Self award"}},owner),/GM/);
  await assert.rejects(command("recordCampaign",person,{kind:"specific",skill:"running",amount:1,note:"Run"}),/does not earn/);
  await command("recordCampaign",person,{kind:"months",amount:12,note:"Mechanic apprenticeship"});
  await command("improveSkill",person,{skill:"mechanic"});
  assert.equal(person.system.mechanic,0);assert.equal(fundsBalance(person.system.campaign),6000);
  await command("recordCampaign",person,{kind:"prestige",amount:17,note:"Recorded arena results"});
  await command("campaignTransaction",person,{kind:"arenaPrize",amount:1000});
  assert.equal(fundsBalance(person.system.campaign),7170);
  await command("campaignTransaction",person,{kind:"upkeep",amount:2});
  assert.equal(fundsBalance(person.system.campaign),6870);
  await assert.rejects(execute({action:"campaignTransaction",actorUuid:person.uuid,payload:{kind:"arenaPrize",amount:1000}},owner),/GM/);
});

test("character checks enforce consciousness and campaign improvement is encounter-locked",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);
  person.system.gunnery=2;assert.match(await command("skillCheck",person,{skill:"gunnery"}),/success/);
  person.system.health.value=1;await assert.rejects(command("skillCheck",person,{skill:"gunnery"}),/unconscious/);
  person.system.health.value=3;
  await command("start");await assert.rejects(command("improveSkill",person,{skill:"gunnery"}),/between encounters/);
});

test("starting allocation is atomic, GM-only and unavailable after campaign advancement",async()=>{
  const p=driver("New character");game.actors.push(p);
  const allocations={mechanic:2};
  await assert.rejects(execute({action:"startingSkills",actorUuid:p.uuid,payload:{allocations}},owner),/GM/);
  await assert.rejects(command("startingSkills",p,{allocations:{mechanic:3}}),/40/);
  assert.equal(p.system.mechanic,undefined);
  await command("startingSkills",p,{allocations});
  assert.equal(p.system.mechanic,2);assert.equal(p.system.driving,-1);assert.equal(p.system.gunnery,-1);
  assert.equal(p.system.campaign.general,0);assert.equal(fundsBalance(p.system.campaign),0);assert.equal(p.system.campaign.months,0);
  assert.equal(p.system.campaign.log[0].pointsSpent,30);
  assert.equal(p.system.campaign.skills.find(skill=>skill.key==="running").level,0);
  await assert.rejects(command("startingSkills",p,{allocations}),/new character/);
  const q=driver("Experienced");game.actors.push(q);
  await command("recordCampaign",q,{kind:"general",amount:10,note:"Event"});
  await assert.rejects(command("startingSkills",q,{allocations}),/new character/);
  const car=vehicle("Car",p);game.actors.push(car);await command("start");
  await assert.rejects(command("startingSkills",q,{allocations}),/between encounters/);
});

test("tire service removes before replacement, preserves missing tires and installs matching salvage",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  await command("build",car);car.system.service={funds:200,minutes:0,log:[],salvaged:[]};
  const payload={person:person.id,tools:"basic",target:"tire:0"};
  await assert.rejects(command("service",car,{...payload,operation:"replaceTire"}),/Salvage/);
  await command("service",car,{...payload,operation:"salvageTire"});
  assert.equal(car.system.tires[0].missing,true);assert.equal(car.system.handlingClass,1);
  await command("build",car);assert.equal(car.system.tires[0].missing,true);assert.equal(car.system.handlingClass,1);
  await command("service",car,{...payload,operation:"replaceTire"});
  assert.equal(car.system.tires[0].value,9);assert.equal(car.system.tires[0].missing,false);
  assert.equal(car.system.handlingClass,3);assert.equal(fundsBalance(car.system.service),0);
  const id=car.system.service.salvaged[0].inventoryId;
  await command("service",car,{...payload,target:"tire:1",operation:"salvageTire"});
  await command("service",car,{...payload,target:`stock:${id}`,tire:1,operation:"installPart"});
  assert.equal(car.system.tires[1].value,9);assert.equal(car.system.tires[1].missing,false);
  assert.equal(car.system.service.salvaged.length,1);
});

test("failed salvage installation retains the part and success preserves its condition and ammunition",async()=>{
  const person=driver("Mechanic"),car=vehicle("Car",person);person.system.mechanic=3;game.actors.push(person,car);
  const weapon=await gun(car);weapon.system.ammunition.value=7;weapon.system.durability.value=1;
  const payload={person:person.id,tools:"basic",target:weapon.id};
  await command("service",car,{...payload,operation:"salvage"});const id=car.system.service.salvaged[0].inventoryId;
  person.system.mechanic=0;
  await command("service",car,{...payload,target:`stock:${id}`,operation:"installPart"});
  assert.equal(car.items.length,0);assert.equal(car.system.service.salvaged.length,1);
  person.system.mechanic=3;
  await command("service",car,{...payload,target:`stock:${id}`,operation:"installPart"});
  assert.equal(car.items.length,1);assert.equal(car.items[0].system.durability.value,1);
  assert.equal(car.items[0].system.ammunition.value,7);assert.equal(car.system.service.salvaged.length,0);
  assert.equal(car.system.service.minutes,120);
});

test("direct tire hits distinguish a pair's first loss from its last tire",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);
  car.system.tires=[{corner:"rear-left",label:"Outer",value:9,max:9},{corner:"rear-left",label:"Inner",value:9,max:9}];
  await command("damage",car,{tire:0,amount:9});assert.equal(car.system.handlingClass,3);
  await command("damage",car,{tire:1,amount:9});assert.equal(car.system.handlingClass,1);assert.equal(car.system.handling,-6);
  await command("damage",car,{tire:1,amount:9});assert.equal(car.system.handlingClass,1);
});

test("salvaged components transfer once to another owned vehicle before installation",async()=>{
  const person=driver("Mechanic"),source=vehicle("Wreck",person),destination=vehicle("Replacement car",person);person.system.mechanic=3;game.actors.push(person,source,destination);
  const weapon=await gun(source);weapon.system.ammunition.value=5;
  await command("service",source,{operation:"salvage",target:weapon.id,person:person.id,tools:"basic"});
  const id=source.system.service.salvaged[0].inventoryId;
  const payload={operation:"transferStock",target:`stock:${id}`,destinationUuid:destination.uuid};
  await command("service",source,payload);
  assert.equal(source.system.service.salvaged.length,0);assert.equal(destination.system.service.salvaged.length,1);
  await assert.rejects(command("service",source,payload),/changed/);
  await command("service",destination,{operation:"installPart",target:`stock:${id}`,person:person.id,tools:"basic"});
  assert.equal(destination.items[0].system.ammunition.value,5);assert.equal(destination.system.service.salvaged.length,0);
});

test("both vehicles may declare fire before phase-end damage is applied",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ga=await gun(a),gb=await gun(b),ta=token(a,0,400,0),tb=token(b,0,0,180);
  await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:ga.id,side:"front",person:p.id,modifier:1});
  await command("attack",b,{tokenUuid:tb.uuid,targetUuid:ta.uuid,itemId:gb.id,side:"front",person:q.id,modifier:1});
  assert.equal(saved.pending.length,2);assert.equal(a.system.armor.front.value,20);assert.equal(b.system.armor.front.value,20);
  assert.equal(ga.system.ammunition.value,19);
  await assert.rejects(command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:ga.id,side:"front",person:p.id}),/already fired/);
  const old=phaseKey(saved);await command("next");
  assert.equal(a.system.armor.front.value,17);assert.equal(b.system.armor.front.value,17);assert.equal(saved.pending.length,0);
  await assert.rejects(command("next",null,{phase:old}),/phase has changed/);
});

for(const [key,damage,power] of [["antiArmor",9,0],["lightRocket",3,0],["mediumRocket",6,0],["miniRocket",2,0],["microLauncher",3,0],["mediumLaser",6,2],["heavyLaser",12,3]]) {
  test(`${key} preset installs and resolves ammunition or power and phase-end damage`,async()=>{
    const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
    await command("preset",a,{preset:key});
    if(power){if(key==="heavyLaser")a.system.design.chassis="heavy";await command("build",a);}
    const weapon=a.items[0],ta=token(a,0,400,0),tb=token(b,0,0,180);
    const ammo=weapon.system.ammunition.value;
    assert.deepEqual(weapon.flags["ballistic-asphalt"].source,PRESETS[key].flags["ballistic-asphalt"].source);
    await command("start");
    await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"front",person:p.id,modifier:10});
    assert.equal(weapon.system.ammunition.value,ammo-(power?0:1));
    assert.equal(a.system.power.value,250-power);
    assert.equal(saved.pending[0].amount,damage);
    assert.equal(saved.pending[0].fireModifier??0,key==="mediumLaser"?1:key==="heavyLaser"?2:0);
    if(!power)assert.equal(weapon.system.explosive,true);
    assert.equal(b.system.armor.front.value,20);
    await command("next");
    assert.equal(b.system.armor.front.value,20-damage);
    assert.equal(PRESETS[key].system.ammunition.value,ammo);
  });
}
test("an inaccessible target facing is rejected before spending ammunition",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await assert.rejects(command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"rear",person:p.id}),/hidden/);
  assert.equal(weapon.system.ammunition.value,20);
});

for(const dp of [1,2,3]) {
  test(`a ${dp}-DP rocket pod resolves ${dp*2} separate attacks and a combined hazard`,async()=>{
    const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
    await command("preset",a,{preset:"rocketPod"});
    const weapon=a.items[0];weapon.system.durability.value=dp;
    const ta=token(a,0,400,0),tb=token(b,0,0,180);
    await command("start");const handling=b.system.handling;
    await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"front",person:p.id,modifier:10});
    assert.equal(saved.pending.length,dp*2);
    assert(saved.pending.every(hit=>hit.amount===3&&hit.dice.length===1));
    assert(saved.pending.slice(0,-1).every(hit=>hit.controlAmount===0));
    assert.equal(saved.pending.at(-1).controlAmount,dp*6);
    assert.equal(weapon.system.ammunition.value,0);
    assert.equal(p.system.lastFired,`${saved.id}:1`);
    assert.equal(b.system.armor.front.value,20);
    await command("next");assert.equal(b.system.armor.front.value,20-dp*6);
    // Six points cause D2; twelve/eighteen cause D3, once for the entire pod.
    assert.equal(b.system.handling,handling-(dp===1?2:3));
    await command("end");
    await assert.rejects(command("service",a,{operation:"reload",target:weapon.id,person:p.id,tools:"basic"}),/replace|disposable/i);
  });
}

test("a pod rolls each rocket separately, with misses contributing no damage",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  await command("preset",a,{preset:"rocketPod"});const weapon=a.items[0];
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const BaseRoll=Roll,attacks=[2,12,2,12,2,12];let attackIndex=0;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=attacks[attackIndex++];return this;}};
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"front",person:p.id,modifier:10});
  assert.equal(attackIndex,6);assert.equal(saved.pending.length,3);
  assert.equal(saved.pending.at(-1).controlAmount,9);
  assert.equal(weapon.system.ammunition.value,0);
});

test("pod damage destroys live rockets permanently even after repairing its structure",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  await command("preset",a,{preset:"rocketPod"});const weapon=a.items[0];a.system.armor.front.value=0;
  await command("damage",a,{side:"front",amount:1});
  assert.equal(weapon.system.durability.value,2);assert.equal(weapon.system.rockets,4);
  await command("service",a,{operation:"repair",target:weapon.id,person:p.id,tools:"garage"});
  assert.equal(weapon.system.durability.value,3);assert.equal(weapon.system.rockets,4);
  await command("damage",a,{side:"front",amount:1});
  assert.equal(weapon.system.rockets,2);
});

test("paid pod replacement supplies six new rockets and preserves the spent pod in stock",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);
  await command("preset",a,{preset:"rocketPod"});const weapon=a.items[0];
  weapon.system.ammunition.value=0;weapon.system.rockets=0;
  a.system.service={funds:450,minutes:0,log:[],salvaged:[],replacements:[]};
  const payload={operation:"replaceDisposable",target:weapon.id,person:p.id,tools:"garage"};
  await command("service",a,payload);assert.equal(fundsBalance(a.system.service),0);assert.equal(a.system.service.salvaged[0].system.rockets,0);
  await command("service",a,payload);assert.equal(weapon.system.rockets,6);assert.equal(weapon.system.ammunition.value,1);
  assert.equal(a.system.service.replacements.length,0);
});

test("a fully depleted armor facing can be repaired without restoring other facings",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);a.system.armor.front.value=0;
  a.system.service={funds:100,minutes:0,log:[],salvaged:[]};
  await command("service",a,{operation:"repair",target:"armor:front",person:p.id,tools:"basic"});
  assert.equal(a.system.armor.front.value,3);assert.equal(a.system.armor.rear.value,20);
  assert.equal(fundsBalance(a.system.service),0);assert.equal(a.system.service.log[0].cost,100);
});

for(const [armorType,expectedCost]of [["plastic",100],["fireproof",200],["reflective",200],["reflectiveFireproof",400]]) {
  test(`${armorType} repairs use the repair multiplier, independently of construction price`,async()=>{
    const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);
    a.system.design.armorType=armorType;a.system.armor.front.value=17;
    a.system.service={funds:500,minutes:0,log:[],salvaged:[]};
    await command("service",a,{operation:"repair",target:"armor:front",person:p.id,tools:"garage"});
    assert.equal(a.system.armor.front.value,20);assert.equal(fundsBalance(a.system.service),500-expectedCost);
    assert.equal(a.system.service.log[0].cost,expectedCost);
  });
}

test("repair funding is checked before the roll, and failed repairs spend time without charging parts",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);const weapon=await gun(a);weapon.system.durability.value=1;
  const payload={operation:"repair",target:weapon.id,person:p.id,tools:"basic"};
  await assert.rejects(command("service",a,payload),/Repair parts require/);assert.equal(a.system.service,undefined);
  a.system.service={funds:200,minutes:0,log:[],salvaged:[]};
  await command("service",a,payload);assert.equal(fundsBalance(a.system.service),66.67);assert.equal(a.system.service.log[0].cost,133.33);
  weapon.system.kind="laser";await command("service",a,payload);
  assert.equal(fundsBalance(a.system.service),66.67);assert.equal(a.system.service.minutes,60);
  assert.equal(a.system.service.log[1].cost,0);assert.equal(a.system.service.log[1].success,false);
});

test("power-unit repair pricing uses the designer's original price rather than its zero-cost bookkeeping Item",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  const plant=a.items.find(item=>item.system.kind==="plant");plant.system.durability.value--;
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  await command("service",a,{operation:"repair",target:plant.id,person:p.id,tools:"garage"});
  assert.equal(plant.system.durability.value,plant.system.durability.max);
  assert.equal(fundsBalance(a.system.service),1866.67);assert.equal(a.system.service.log[0].cost,133.33);
});

test("end-turn fire also destroys two live rockets per lost pod DP",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"rocketPod"});const weapon=a.items[0];
  await command("start");saved.phase=5;a.system.burning=true;
  await command("next");assert.equal(weapon.system.durability.value,2);assert.equal(weapon.system.rockets,4);
});

test("end-turn tire burnouts apply handling loss once, before the next turn's recovery",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("build",a);a.system.tires[0].value=1;
  await command("start");saved.phase=5;a.system.burning=true;
  await command("next");assert.equal(a.system.tires[0].value,0);
  // -6 for the lost tire as the turn ends, then 1 back as the next begins (p. 40).
  assert.equal(a.system.handlingClass,1);assert.equal(a.system.handling,-5);
  saved.phase=5;await command("next");assert.equal(a.system.handlingClass,1);
});

test("whole-wheel loss forces a crash at two car corners and prevents steering or braking",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("build",a);token(a,0,400,0);
  await command("start");a.system.speed=60;
  await assert.rejects(execute({action:"wheel",actorUuid:a.uuid,payload:{tire:0}},owner),/GM/);
  await command("wheel",a,{tire:0});assert.equal(a.system.handlingClass,0);
  await command("wheel",a,{tire:1});assert.equal(a.system.handlingClass,-3);
  assert.equal(a.system.handling,-6);assert(a.system.turnState.crash);
  await assert.rejects(command("speed",a,{speed:55}),/Missing wheels/);
  await assert.rejects(command("move",a,{kind:"bend"}),/steering/);
  saved.phase=5;a.system.turnState={phase:phaseKey(saved),spent:2};
  await command("next");assert.equal(a.system.speed,30);
  saved.phase=5;a.system.turnState={phase:phaseKey(saved),spent:1};
  await command("next");assert.equal(a.system.speed,0);
});

test("recording a wheel replacement does not restore its tire or spend invented service costs",async()=>{
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  await command("wheel",a,{tire:0});assert.equal(a.system.tires[0].wheelLost,true);
  await command("build",a);assert.equal(a.system.tires[0].wheelLost,true);assert.equal(a.system.handlingClass,0);
  await assert.rejects(command("service",a,{operation:"replaceTire",target:"tire:0",person:p.id,tools:"basic"}),/wheel replacement/);
  await command("wheel",a,{tire:0,present:true});assert.equal(a.system.tires[0].wheelLost,false);
  assert.equal(a.system.tires[0].value,0);assert.equal(a.system.tires[0].missing,true);assert.equal(a.system.handlingClass,1);
});

for(const body of ["cycleLight","trikeLight"]) {
  test(`${body} loses steering and forces Crash Table 1 after one whole-wheel loss`,async()=>{
    const p=driver("Pilot"),a=vehicle("A",p);a.system.design.body=body;game.actors.push(p,a);
    p.system.campaign={skills:[{key:"cyclist",level:0}]};
    await command("start");a.system.speed=15;await command("wheel",a,{tire:0});
    assert.equal(a.system.handlingClass,0);assert.equal(a.system.turnState.crash.kind,"skid");
    await assert.rejects(command("speed",a,{speed:10}),/Missing wheels/);
    await assert.rejects(command("wheel",a,{tire:0,present:true}),/between encounters/);
  });
}

test("untrained cycle handling applies once across encounter restarts and changes with training",async()=>{
  const p=driver("Pilot"),a=vehicle("Cycle",p);game.actors.push(p,a);a.system.design.body="cycleLight";a.system.handlingClass=2;p.system.driving=8;
  await command("start");assert.equal(a.system.handlingClass,-1);assert.equal(a.system.reflex,0);
  await command("end");await command("start");assert.equal(a.system.handlingClass,-1);
  await command("end");p.system.campaign={skills:[{key:"cyclist",level:2}]};
  await command("start");assert.equal(a.system.handlingClass,2);assert.equal(a.system.reflex,1);assert.equal(a.system.handling,3);
  await assert.rejects(command("speed",a,{speed:-5}),/powered reverse/);
});

test("GM terrain changes apply handling once, survive rebuild, and restore the paved baseline",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("build",a);
  await assert.rejects(execute({action:"conditions",actorUuid:a.uuid,payload:{surface:"offroad"}},owner),/GM/);
  await command("conditions",a,{surface:"offroad",weather:"heavyRain"});assert.equal(a.system.handlingClass,0);
  await command("conditions",a,{surface:"offroad",weather:"heavyRain"});assert.equal(a.system.handlingClass,0);
  await command("build",a);assert.equal(a.system.handlingClass,0);
  await command("conditions",a,{surface:"paved"});assert.equal(a.system.handlingClass,3);
  assert.equal(a.system.conditions.weather,"dry");
});

test("weather is charged once on maneuvers and also on damage hazards",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("conditions",a,{weather:"heavyRain"});await command("start");a.system.speed=10;a.system.handling=6;
  await command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:15,distance:1});
  assert.equal(a.system.handling,3);assert.equal(a.system.turnState.maneuver,3);
  await command("damage",a,{side:"front",amount:1});assert.equal(a.system.handling,0);
});

test("a bank can reduce a bend to zero difficulty without inventing a hazard",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("conditions",a,{bank:"left"});await command("start");a.system.speed=10;
  const handling=a.system.handling;
  await command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:-15,distance:1});
  assert.equal(a.system.handling,handling);assert.equal(a.system.turnState.maneuver,0);
});

test("a bootlegger persists its sideways stage, blocks aimed fire and stops reversed on the next movement phase",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0),weapon=await gun(a);a.system.speed=30;
  await command("start");a.system.handling=10;
  await command("move",a,{kind:"bootlegger",angle:15,distance:1,tokenUuid:t.uuid});
  assert.equal(t.rotation,90);assert.equal(a.system.speed,30);assert.equal(a.system.tires[0].value,8);assert.equal(a.system.turnState.special.kind,"bootlegger");
  assert.equal(JSON.parse(JSON.stringify(a.toObject())).system.turnState.special.notBefore,1);
  await assert.rejects(command("continueSpecial",a),/next phase/);
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id}),/prevents aimed fire/);assert.equal(weapon.system.ammunition.value,20);
  await assert.rejects(command("speed",a,{speed:20}),/Complete the special/);
  await command("next");await assert.rejects(command("continueSpecial",a),/next phase/);
  await command("next");await assert.rejects(command("move",a,{kind:"straight",distance:1}),/Continue the pending/);
  await command("continueSpecial",a);assert.equal(a.system.speed,0);assert.equal(t.rotation,180);assert.equal(a.system.turnState.special,null);assert.equal(a.system.turnState.specialAimBlocked,false);assert.equal(a.system.tires[0].value,8);
});

test("a sideways stop continues over fractional phases, preserves tire wear totals and cannot accelerate out",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);a.system.speed=35;await command("build",a);await command("start");a.system.handling=10;
  await command("move",a,{kind:"tStop",angle:-15,distance:1});assert.equal(a.system.speed,15);assert(a.system.tires.every(tire=>tire.value===8));
  await command("next");await command("next");await command("continueSpecial",a);assert.equal(a.system.speed,5);assert.equal(a.system.turnState.special.lost,30);assert(a.system.tires.every(tire=>tire.value===8));
  for(let i=0;i<3;i++)await command("next");await command("continueSpecial",a);assert.equal(a.system.speed,0);assert.equal(a.system.turnState.special,null);assert(a.system.tires.every(tire=>tire.value===8));
  await command("next");await assert.rejects(command("speed",a,{speed:5}),/already changed/);
});

test("special maneuver validation precedes movement or wear and uses the actual turn-start speed",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);a.system.speed=40;await command("build",a);await command("start");
  await command("speed",a,{speed:30});const original={x:t.x,y:t.y,rotation:t.rotation};
  for(const kind of ["bootlegger","tStop"])await assert.rejects(command("move",a,{kind,angle:15,distance:1}),/starting the turn/);
  assert.deepEqual({x:t.x,y:t.y,rotation:t.rotation},original);assert(a.system.tires.every(tire=>tire.value===9));
});

test("a failed sideways stop adds its deceleration crash modifier and replaces planned movement",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);a.system.speed=35;await command("start");a.system.handling=-6;
  await command("move",a,{kind:"tStop",angle:15,distance:1});assert.equal(a.system.turnState.special,null);assert.equal(a.system.turnState.crash.total,9);assert.equal(a.system.turnState.crash.travelHeading,0);assert.equal(a.system.speed,15);
  await assert.rejects(command("continueSpecial",a),/No special/);
});

test("tire loss prevents successful bootlegger completion even when its initial control check passes",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);a.system.speed=30;a.system.tires[0].value=1;await command("start");a.system.handling=10;
  await command("move",a,{kind:"bootlegger",angle:15,distance:1});assert.equal(a.system.turnState.special,null);assert(a.system.turnState.crash);assert.equal(a.system.speed,30);assert.equal(a.system.tires[0].value,0);
});

test("controlled skids penalize fire immediately, slow next phase, and preserve fractional skid distance",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("start");a.system.speed=37.5;a.system.handling=6;
  await command("move",a,{tokenUuid:t.uuid,kind:"controlledSkid",angle:15,distance:1,skid:0.75});
  assert.equal(a.system.speed,37.5);assert.equal(a.system.turnState.firePenalty,-6);
  assert.equal(a.system.tires[0].value,9);
  await command("next");assert.equal(a.system.speed,32.5);
  await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.turnState.crash.distance,0.5);assert.equal(a.system.turnState.spent,0.25);
  assert.equal(a.system.tires[0].value,9);
  await command("next");await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.turnState.crash,null);assert.equal(a.system.turnState.spent,1);
  assert.equal(a.system.tires[0].value,8);assert.equal(a.system.speed,32.5);
  assert.equal(a.system.turnState.firePenalty,-6);
});

test("one-inch controlled skid prohibits aimed fire before the skid is resolved",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0),weapon=await gun(a);
  await command("start");a.system.speed=30;a.system.handling=6;
  await command("move",a,{tokenUuid:t.uuid,kind:"controlledSkid",angle:15,distance:1,skid:1});
  assert.equal(a.system.turnState.firePenalty,null);
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:weapon.id,person:p.id}),/prevents aimed fire/);
  assert.equal(weapon.system.ammunition.value,20);
  await command("next");assert.equal(a.system.speed,20);
  assert.equal(a.system.tires[0].value,9);
});

test("a failed controlled-skid maneuver uses the actual crash instead of a planned skid",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("start");a.system.speed=90;a.system.handling=-6;
  await command("move",a,{tokenUuid:t.uuid,kind:"controlledSkid",angle:15,distance:1,skid:0.75});
  assert(a.system.turnState.crash);assert.equal(a.system.turnState.crash.controlled,undefined);
  assert.equal(a.system.turnState.deceleration,undefined);
});

test("grounded crash movement contacts road fields and records its movement trace",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  roadDrawing({x:0,y:325,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"spikes",created:1,checked:[]}}}});
  await command("start");a.system.speed=30;
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.tires[0].value,6);assert(a.system.turnState.trace.length>1);
  assert.equal(saved.movementStarted,true);
  await assert.rejects(command("speed",a,{speed:25}),/before movement starts/);
});

test("crash movement cannot pass through another counter without collision resolution",async()=>{
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const t=token(a,0,400,0);token(b,0,250,0);await command("start");a.system.speed=30;
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  await assert.rejects(command("crash",a,{tokenUuid:t.uuid}),/contacts.*collision/);
  assert.equal(t.y,400);assert.equal(a.system.turnState.spent,0);assert.equal(saved.movementStarted,false);
});

test("tire loss during a resolved skid preserves its newly rolled worse crash",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("start");a.system.speed=90;a.system.tires[0].value=1;
  a.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:0,tireDamage:"2",firePenalty:null,followup:0,travelHeading:0,direction:1,controlled:true};
  await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.tires[0].value,0);assert.equal(a.system.turnState.crash.kind,"roll");
  assert.equal(a.system.turnState.crash.started,undefined);assert.equal(a.system.turnState.firePenalty,null);
});

test("a newly rolled severe crash blocks aimed fire before its first movement",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0),weapon=await gun(a);
  await command("start");a.system.speed=90;a.system.handling=-6;
  await command("hazard",a,{difficulty:6});assert.equal(a.system.turnState.firePenalty,null);
  await command("skipMovement",a);
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:weapon.id,person:p.id}),/prevents aimed fire/);
  assert.equal(weapon.system.ammunition.value,20);
});

test("new crashes wait until the next movement phase and allow only the straight remainder",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("start");a.system.speed=90;a.system.handling=-6;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  await command("hazard",a,{difficulty:6});
  await assert.rejects(command("crash",a,{tokenUuid:t.uuid}),/next phase/);
  await assert.rejects(command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:15,distance:1}),/straight/);
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  await command("next");await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.system.turnState.spent,1);
  await assert.rejects(command("crash",a,{tokenUuid:t.uuid}),/next phase/);
});

test("a completed skid leaves the rest of its phase straight even without a follow-up crash",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("start");a.system.speed=90;
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  await command("crash",a,{tokenUuid:t.uuid});
  await assert.rejects(command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:15,distance:1}),/one maneuver/);
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(a.system.turnState.spent,2);
});

test("off-road wear runs at turn beginnings without penetrating a depleted underbody",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await gun(a);
  a.system.speed=32.5;a.system.armor.underbody.value=3;
  await command("conditions",a,{surface:"offroad"});
  const BaseRoll=Roll;let wearRolls=0;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=2;wearRolls++;}return this;}};
  await command("start");assert.equal(wearRolls,2);assert.equal(a.system.armor.underbody.value,1);
  const handling=a.system.handling;
  await command("skipMovement",a);await command("next");assert.equal(a.system.armor.underbody.value,1);
  saved.phase=5;await command("skipMovement",a);await command("next");
  assert.equal(a.system.armor.underbody.value,0);assert.equal(a.items[0].system.durability.value,3);
  assert.equal(a.system.turnState.crash,undefined);assert(a.system.handling>=handling);
});

test("off-road tire wear uses the shared tire-loss workflow and leaves the wheel present",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);a.system.speed=12.5;
  a.system.tires[0].value=1;await command("conditions",a,{surface:"offroad"});
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=4;return this;}};
  await command("start");assert.equal(a.system.tires[0].value,0);
  assert.equal(a.system.tires[0].wheelLost??false,false);assert.equal(a.system.handlingClass,-2);
});

test("starting another encounter discards old crash, movement and firing restrictions",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("build",a);
  a.system.turnState={crash:{kind:"roll",damage:"1d6",started:true},firePenalty:null,paintedUntil:99,speedChangedTurn:"duel:1",trace:[{x:1,y:2}],rollSide:3};
  await command("start");
  assert.equal(a.system.turnState.crash,undefined);
  assert.equal(a.system.turnState.firePenalty,undefined);
  assert.equal(a.system.turnState.paintedUntil,undefined);
  assert.equal(a.system.turnState.trace,undefined);
  await command("speed",a,{speed:5});assert.equal(a.system.speed,5);
});

test("a new wheel-loss crash does not inherit damage from an older crash type",async()=>{
  const p=driver("Pilot"),a=vehicle("Cycle",p);game.actors.push(p,a);a.system.design.body="cycleLight";
  p.system.campaign={skills:[{key:"cyclist",level:0}]};
  await command("start");a.system.speed=15;
  a.system.turnState.crash={kind:"roll",total:0,damage:"1d6",started:true,ignition:true,firePenalty:null};
  await command("wheel",a,{tire:0});
  assert.equal(a.system.turnState.crash.kind,"skid");
  assert.equal(a.system.turnState.crash.damage,undefined);
  assert.equal(a.system.turnState.crash.started,undefined);
  assert.equal(a.system.turnState.crash.ignition,undefined);
});

test("trike side guns can link for the front arc and queue separate attacks",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("Trike",p),b=vehicle("Target",q);a.system.design.body="trikeHeavy";game.actors.push(p,q,a,b);
  await gun(a);await gun(a);const weapons=a.items;
  weapons[0].system.mount="left";weapons[1].system.mount="right";for(const weapon of weapons)weapon.system.link="pair";
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapons[0].id,person:p.id,side:"front",modifier:10});
  assert.equal(saved.pending.length,2);assert(weapons.every(weapon=>weapon.system.ammunition.value===19));
  await command("next");assert.equal(b.system.armor.front.value,14);
});

test("a newly built reversed trike persists front-pair wheel positions",async()=>{
  const p=driver("Pilot"),a=vehicle("Trike",p);game.actors.push(p,a);
  Object.assign(a.system.design,{body:"trikeLight",plant:"cycle2",wheels:3,reversed:true});
  await command("build",a);assert.deepEqual(a.system.tires.map(tire=>tire.corner),["front-left","front-right","rear"]);
});

test("igniting oil persists its delay, becomes smoke after five seconds and then expires",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"burningOil"});const weapon=a.items[0],ta=token(a,0,400,0);canvas.scene=scene;
  await command("start");saved.phase=5;
  await command("attack",a,{tokenUuid:ta.uuid,itemId:weapon.id,person:p.id});
  const drawing=scene.drawings[0];drawing.y+=1000;
  assert.equal(weapon.system.ammunition.value,24);
  assert.equal(drawing.getFlag("ballistic-asphalt","hazard").ignites,5);
  await command("next");assert.equal(drawing.getFlag("ballistic-asphalt","hazard").kind,"burningOil");
  saved.turn=6;saved.phase=5;await command("next");
  assert.equal(drawing.getFlag("ballistic-asphalt","hazard").kind,"smoke");
  saved.turn=66;saved.phase=5;await command("next");assert.equal(scene.drawings.length,0);
});

test("stationary burning-oil exposure repeats every five phases rather than every phase",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  await command("start");await command("next");
  assert.equal(a.system.armor.underbody.value,19);assert.equal(a.system.turnState.fireEffects[0].modifier,3);
  await command("next");assert.equal(a.system.armor.underbody.value,19);
  saved.turn=2;saved.phase=1;await command("next");assert.equal(a.system.armor.underbody.value,18);
});

// The road drawing here saves as Foundry does (dots in keys nest, objects merge), which is where a record keyed by
// uuid was lost and the vehicle burned every phase.
for(const kind of ["burningOil","flameCloud"])test(`a vehicle parked on a ${kind} field is burned once a turn, through the real save path`,async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const field=roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind,checked:[],...(kind==="flameCloud"?{sourceKind:"flameCloud",ignites:0,burnsOut:1000,expiresPhase:2000}:{})}}}});
  // Each burn stamps the field's record and is reported by the field's name (a fire it starts burns at the turn's end, apart).
  const stampOf=()=>field.getFlag("ballistic-asphalt","hazard").contacts?.find?.(entry=>entry.uuid===a.uuid)?.stamp;
  await command("start");
  const burns=[];let before=stampOf();
  for(let i=0;i<11;i++){await command("next");if(stampOf()!==before)burns.push(i);before=stampOf();}
  assert.deepEqual(burns,[0,5,10],"phases burned in, of eleven");
  const saved=field.getFlag("ballistic-asphalt","hazard").contacts;
  assert.equal(Array.isArray(saved),true);assert.deepEqual(saved.map(entry=>entry.uuid),[a.uuid]);
});

test("a contact record a world saved split at the uuid's dots is honoured, then replaced by the list",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("start");
  const [head,...rest]=a.uuid.split("."),nested={[head]:rest.reduceRight((inner,key)=>({[key]:inner}),{kind:"burningOil",stamp:phaseStamp(saved)}),Other:{gone:{kind:"burningOil",stamp:1}}};
  const field=roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[a.uuid],contacts:nested}}}});
  await command("next");
  assert.equal(a.system.armor.underbody.value,20,"already burned this turn, by the old record");
  const now=field.getFlag("ballistic-asphalt","hazard").contacts;
  assert.equal(Array.isArray(now),true);
  assert.deepEqual(now.map(entry=>entry.uuid).sort(),[a.uuid,"Other.gone"].sort(),"no saved entry is dropped in the change");
  for(let i=0;i<5;i++)await command("next");
  assert.equal(a.system.armor.underbody.value,19,"and again a turn later");
});

test("a vehicle that leaves a burning field is taken off its record",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  const field=roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  await command("start");await command("next");
  assert.deepEqual(field.getFlag("ballistic-asphalt","hazard").contacts.map(entry=>entry.uuid),[a.uuid]);
  a.system.speed=30;a.system.handling=20;
  for(let i=0;i<10&&field.getFlag("ballistic-asphalt","hazard").contacts.length;i++){try{await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});}catch{}await command("next");}
  assert.deepEqual(field.getFlag("ballistic-asphalt","hazard").contacts,[]);
  assert.deepEqual(field.getFlag("ballistic-asphalt","hazard").checked,[]);
});

test("an improved mine's saved road marker applies its own damage and is consumed",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"improvedMine",checked:[]}}}});
  await command("start");a.system.speed=10;const report=await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(a.system.armor.underbody.value,11);assert.equal(a.system.tires[0].value,9);assert.equal(scene.drawings.length,0);
  assert.match(report,/reinforced mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.match(report,/underbody 2d6\+3 \[3, 3\] = 9/);assert.match(report,/tire 1: 1d6-3 \[3\] = 0; 0 damage/);assert.match(report,/mine field removed/);
});

test("failed mine checks report the real trigger without inventing damage or another roll",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"mine",checked:[]}}}});
  await command("start");a.system.speed=10;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice[0].results[0].result=6;}return this;}};
  const report=await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.match(report,/trigger 1d6 \[6\] = 6, no effect/);assert.doesNotMatch(report,/underbody 2d6/);assert.equal(a.system.armor.underbody.value,20);assert.equal(scene.drawings.length,1);
});

test("stationary burning oil reports each actual timed exposure",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  await command("start");const report=await command("next");
  assert.match(report,/burning oil: direct contact/);assert.match(report,/underbody 1d6-2 \[3\] = 1/);assert.match(report,/tire 1: 1d6-2 \[3\] = 1; 1 damage/);
  const repeat=await command("next");assert.doesNotMatch(repeat,/burning oil: direct contact/);
});

test("control feedback identifies a worse retained crash rather than the discarded result",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);await command("start");
  a.system.speed=100;a.system.handling=-6;a.system.turnState.crash={kind:"vault",total:99};
  const report=await command("hazard",a,{difficulty:1});
  assert.match(report,/unavoidable control loss; no control die/);assert.match(report,/vault retained over/);assert.equal(a.system.turnState.crash.total,99);
});

test("mines damage nearby tires on other vehicles, with underbody damage only to the trigger",async()=>{
  const p=driver("A"),q=driver("B"),r=driver("C"),a=vehicle("A",p),b=vehicle("B",q),c=vehicle("C",r);game.actors.push(p,q,r,a,b,c);
  const t=token(a,0,400,0);token(b,100,300,0);token(c,300,300,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"mine",checked:[]}}}});
  await command("start");a.system.speed=10;await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(a.system.tires[0].value,6);assert.equal(b.system.tires[0].value,6);assert.equal(c.system.tires[0].value,9);
  assert.equal(a.system.armor.underbody.value,14);assert.equal(b.system.armor.underbody.value,20);
});

test("a mine beneath a counter does not directly trigger without wheel contact",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:20,y:445,rotation:0,shape:{width:10,height:10},flags:{"ballistic-asphalt":{hazard:{kind:"mine",checked:[]}}}});
  await command("start");await command("next");
  assert.equal(a.system.armor.underbody.value,20);assert.equal(scene.drawings.length,1);
  assert.deepEqual(scene.drawings[0].getFlag("ballistic-asphalt","hazard").checked,[]);
});

for(const kind of ["mine","improvedMine","spikes"]) {
  test(`${kind} does not treat a phase tick as crossing a solid hazard`,async()=>{
    const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
    roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind,checked:[]}}}});
    await command("start");await command("next");await command("next");
    assert.equal(a.system.tires[0].value,9);assert.equal(a.system.armor.underbody.value,20);
    assert.equal(scene.drawings.length,1);assert.deepEqual(scene.drawings[0].getFlag("ballistic-asphalt","hazard").checked,[]);
  });
}

test("a dropper can leave its freshly laid mines but must check them on reentry",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"mine"});const mine=a.items.find(item=>item.system.kind==="mine");await command("start");
  await command("attack",a,{tokenUuid:t.uuid,itemId:mine.id,person:p.id});
  const drawing=scene.drawings[0];assert.deepEqual(drawing.getFlag("ballistic-asphalt","hazard").checked,[a.uuid]);
  await command("next");assert.equal(scene.drawings.length,1);
  a.system.speed=10;saved.turn=2;saved.phase=1;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(scene.drawings.length,1);assert.equal(a.system.armor.underbody.value,20);
  assert.deepEqual(drawing.getFlag("ballistic-asphalt","hazard").checked,[]);
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=1;return this;}};
  a.system.speed=-10;saved.turn=4;saved.phase=1;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(scene.drawings.length,0);assert.equal(a.system.armor.underbody.value,14);
});

test("oil adds D2 to hazards without causing a hazard merely from stationary contact",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await command("start");await command("next");assert.equal(a.system.handling,3);
  await command("hazard",a,{difficulty:1});assert.equal(a.system.handling,0);
});

test("dropped counter dimensions and turret direction follow their actual mounts",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const ta=token(a,0,400,0);
  await command("preset",a,{preset:"improvedMine"});const mine=a.items[0];mine.system.mount="turret";
  await command("preset",a,{preset:"turret2"});
  await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,itemId:mine.id,person:p.id,dropMount:"right"});
  const drawing=scene.drawings[0];assert.equal(drawing.shape.width,50);assert.equal(drawing.shape.height,50);
  assert.equal(drawing.x,50);assert.equal(drawing.y,425);
});

test("automatic dropped fire lays behind the counter even for a side-mounted weapon",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);
  await command("preset",a,{preset:"oil"});const oil=a.items[0];oil.system.mount="right";oil.system.automatic=true;
  await command("start");saved.phase=5;await command("next");
  assert.equal(scene.drawings[0].x,0);assert.equal(scene.drawings[0].y,500);
  assert.equal(oil.system.ammunition.value,24);
});

test("projected spikes can hit a ground point without a target token and leave a half-inch field",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const ta=token(a,0,400,0);
  await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:0.25,groundY:2,modifier:10});
  assert.equal(weapon.system.ammunition.value,9);assert.equal(saved.pending.length,0);
  assert.equal(scene.drawings[0].x,0);assert.equal(scene.drawings[0].y,175);
  assert.equal(scene.drawings[0].shape.width,50);assert.equal(scene.drawings[0].shape.height,50);
  assert.equal(scene.drawings[0].getFlag("ballistic-asphalt","hazard").kind,"spikes");
});

test("projected spikes reject armor targets and apply the additional direct-fire penalty to tires",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];
  await command("start");const payload={tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front"};
  await assert.rejects(command("attack",a,payload),/tire, pedestrian or ground/);assert.equal(weapon.system.ammunition.value,10);
  // 6 roll + two stationary bonuses, under 4 inches from the front, -3 tire -1 car from the front -4 projector = 0.
  const result=await command("attack",a,{...payload,targetType:"tire",tire:0});assert.match(result,/total 0 vs 7: miss/);
  assert.equal(saved.pending.length,0);assert.equal(weapon.system.ammunition.value,9);
});

test("invalid ground coordinates and obstructed arcs reject before spending spikes",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const ta=token(a,0,400,0);
  await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await command("start");
  const payload={tokenUuid:ta.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:0.25,groundY:2};
  await assert.rejects(command("attack",a,{...payload,groundX:-1}),/Ground X/);
  await assert.rejects(command("attack",a,{...payload,groundY:8}),/firing arc/);
  assert.equal(weapon.system.ammunition.value,10);assert.equal(scene.drawings.length,0);
  await assert.rejects(command("automatic",a,{itemId:weapon.id,person:p.id}),/Automatic ground distance/);
});

test("automatic projected spikes place a ground field along the current mount line with no crew or sustained bonus",async()=>{
  const p=driver("Pilot"),a=vehicle("Projector car",p);p.system.gunnery=5;p.system.computer=3;game.actors.push(p,a);const source=token(a,0,400,0);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await command("start");await command("automatic",a,{itemId:weapon.id,person:p.id,groundRange:2});assert.equal(weapon.system.automaticGroundRange,2);
  source.x=200;await phases(4);assert.equal(weapon.system.ammunition.value,10);const report=await command("next");assert.equal(weapon.system.ammunition.value,9);assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].x,200);assert.equal(scene.drawings[0].y,175,"two inches from the car's front");assert.equal(scene.drawings[0].shape.width,50);assert.match(report,/"skill":0/);assert.match(report,/"computer":0/);assert.match(report,/"sustained":0/);assert.match(report,/"location":4/);
});

for(const reason of ["wall","offScene"])test(`automatic projected spikes consume a blocked ${reason} shot without a ground field or phase failure`,async()=>{
  const p=driver("Pilot"),a=vehicle("Projector car",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await command("start");await command("automatic",a,{itemId:weapon.id,person:p.id,groundRange:reason==="wall"?2:10});
  if(reason==="wall")CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;
  await phases(4);const report=await command("next");assert.equal(saved.turn,2);assert.equal(weapon.system.ammunition.value,9);assert.equal(scene.drawings.length,0);assert.match(report,/unaimed shot spent/);
});

test("legacy automatic projectors without a ground solution skip without spending and can be switched off",async()=>{
  const p=driver("Pilot"),a=vehicle("Legacy projector",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];weapon.system.automatic=true;await command("start");await phases(4);const report=await command("next");assert.match(report,/configure its fixed ground distance/);assert.equal(weapon.system.ammunition.value,10);assert.equal(saved.turn,2);
  await command("automatic",a,{itemId:weapon.id,person:p.id});assert.equal(weapon.system.automatic,false);
});

test("a missed ground shot consumes one round and its spikes land astray",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const ta=token(a,0,400,0);
  await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:0.25,groundY:2,modifier:-20});
  // Every die is a 3: short, by nine quarter-inch squares over a 2-inch shot, so at the car's own front.
  assert.equal(weapon.system.ammunition.value,9);assert.deepEqual([...scene.drawings].map(drawing=>[drawing.x,drawing.y]),[[0,375]]);
});

test("projected spike hits damage tires at phase end without damaging body armor",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];
  await command("start");await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",targetType:"tire",tire:0,modifier:10});
  assert.equal(b.system.tires[0].value,9);await command("next");
  assert.equal(b.system.tires[0].value,6);assert.equal(b.system.armor.front.value,20);
});

test("a final enemy weapon hit destroys the whole wheel, while a burnout leaves its rim",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ta=token(a,0,400,0),tb=token(b,0,0,180),weapon=await gun(a);b.system.tires[0].value=3;
  await command("start");await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",targetType:"tire",tire:0,modifier:10});
  await command("next");assert.equal(b.system.tires[0].wheelLost,true);assert.equal(b.system.handlingClass,0);
  a.system.tires[0].value=1;a.system.burning=true;saved.phase=5;await command("next");
  assert.equal(a.system.tires[0].value,0);assert.equal(a.system.tires[0].wheelLost??false,false);assert.equal(a.system.handlingClass,1);
});

test("a final mine hit destroys nearby wheels rather than only deflating tires",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);a.system.tires[0].value=3;canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"mine",checked:[]}}}});
  await command("start");a.system.speed=10;await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(a.system.tires[0].wheelLost,true);assert.equal(a.system.handlingClass,0);
});

for(const kind of ["smoke","paint","burningOil"]) {
  test(`infrared fire crosses ${kind}, spends power and queues attenuated damage`,async()=>{
    const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
    await command("preset",a,{preset:"infraredLaser"});
    await command("build",a);
    const weapon=a.items[0],ta=token(a,0,400,0),tb=token(b,0,0,180);
    scene.drawings.push({x:0,y:200,rotation:0,shape:{width:50,height:50},getFlag:()=>({kind})});
    await command("start");
    const payload={tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,side:"front",person:p.id,modifier:10};
    weapon.system.infrared=false;
    await assert.rejects(command("attack",a,payload),/blocks/);
    assert.equal(a.system.power.value,250);assert.equal(weapon.system.lastFired,undefined);
    weapon.system.infrared=true;
    await command("attack",a,payload);
    assert.equal(a.system.power.value,248);assert.equal(saved.pending[0].amount,6);
    assert.equal(b.system.armor.front.value,20);
    await command("next");assert.equal(b.system.armor.front.value,14);
    assert.equal(JSON.parse(JSON.stringify(weapon.toObject())).system.infrared,true);
  });
}
test("crew changes are saved and cannot be made during an encounter",async()=>{
  const p=driver("Pilot"),q=driver("Gunner"),a=vehicle("A",p);game.actors.push(p,q,a);
  await command("crew",a,{person:q.id,role:"gunner"});assert.equal(a.system.crew.length,2);
  await command("start");await assert.rejects(command("removeCrew",a,{person:q.id}),/between encounters/);
});

test("aiming assignments persist and affect only their supported crew station",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);await command("build",a);
  await command("preset",a,{preset:"precisionAimComputer"});const aid=a.items.find(item=>item.system.kind==="aimingComputer");
  await assert.rejects(command("assignAiming",a,{itemId:aid.id,person:"missing"}),/assigned driver/);
  await command("assignAiming",a,{itemId:aid.id,person:p.id});assert.equal(aid.system.aimingPosition,"driver");
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await assert.rejects(command("assignAiming",a,{itemId:aid.id,person:p.id}),/between encounters/);
  const result=await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",modifier:10});
  assert.match(result,/"computer":2/);
  assert.equal(JSON.parse(JSON.stringify(aid.toObject())).system.assignedCrew,p.id);
});

test("assignAiming rejects cargo hardware, cargo or dropped weapons, and clears station-aid weapon fields",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);
  const installedGun=await gun(a);
  await command("preset",a,{preset:"gun"});const cargoGun=a.items.at(-1);cargoGun.system.location="cargo";
  await command("preset",a,{preset:"mine"});const mine=a.items.at(-1);
  await command("preset",a,{preset:"aimComputer"});const station=a.items.at(-1);
  await command("preset",a,{preset:"aimComputer"});const cargoAid=a.items.at(-1);cargoAid.system.location="cargo";
  await command("preset",a,{preset:"singleComputer"});const single=a.items.at(-1);
  await assert.rejects(command("assignAiming",a,{itemId:cargoAid.id,person:p.id}),/installed aiming/);
  await assert.rejects(command("assignAiming",a,{itemId:single.id,person:p.id,weaponId:cargoGun.id}),/installed weapon/);
  await assert.rejects(command("assignAiming",a,{itemId:single.id,person:p.id,weaponId:mine.id}),/Dropped weapons/);
  await command("assignAiming",a,{itemId:station.id,person:p.id,weaponId:installedGun.id});
  assert.equal(station.system.assignedWeapon,"");assert.equal(station.system.aimingWeaponType,"");assert.equal(station.system.aimingMount,"");
});

test("power-plant destruction permanently disables its aiming aid and suppressant",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);await command("build",a);
  await command("preset",a,{preset:"aimComputer"});await command("preset",a,{preset:"improvedExtinguisher"});
  const plant=a.items.find(item=>item.system.kind==="plant"),aid=a.items.find(item=>item.system.kind==="aimingComputer"),ext=a.items.find(item=>item.system.kind==="extinguisher");
  a.system.armor.front.value=0;
  await command("damage",a,{side:"front",amount:plant.system.durability.value});
  assert.equal(plant.system.durability.value,0);assert.equal(aid.system.durability.value,0);assert.equal(ext.system.durability.value,0);
  await plant.update({"system.durability.value":1});await command("start");
  assert.equal(aid.system.durability.value,0);assert.equal(ext.system.durability.value,0);
});

test("a depleted front facing destroys its ram face",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"ramplate"});const ram=a.items[0];
  a.system.armor.front.value=1;await command("damage",a,{side:"front",amount:1});
  assert.equal(ram.system.durability.value,0);
});
test("authenticated command initiator is checked instead of trusting a claimed chat author",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);registerGameplay();
  const flags={status:"pending",command:{action:"build",actorUuid:car.uuid,payload:{}}};
  const message={author:gm,getFlag:(scope,key)=>flags[key],setFlag:async(scope,key,value)=>{mergePath(flags,key,value);},update:async update=>{message.content=update.content;flags.status=update["flags.ballistic-asphalt.status"]??flags.status;}};
  hooks.createChatMessage(message,{},observer.id);
  for(let i=0;i<10&&!["failed","complete"].includes(flags.status);i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(flags.status,"failed");assert.equal(car.items.length,0);assert.match(message.content,/own/);
});
test("gameplay registration runs during init before the current user and world are hydrated",()=>{
  game.user=null;game.world=null;assert.doesNotThrow(()=>registerGameplay());game.user=gm;
});
test("two registered GM clients with stale pending messages do not duplicate equipment setup",async()=>{
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,"navigator"),oldStorage=Object.getOwnPropertyDescriptor(globalThis,"localStorage"),values=new Map();let queued=Promise.resolve();
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{locks:{request(name,task){const run=queued.then(task);queued=run.catch(()=>{});return run;}}}});
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}});
  try {
    const person=driver("Single setup");game.actors.push(person);registerGameplay();const first=hooks.createChatMessage;registerGameplay();const second=hooks.createChatMessage;
    const messages=Array.from({length:2},()=>{const flags={status:"pending",command:{action:"setupPersonal",actorUuid:person.uuid,payload:{preset:"heavyPistol"}}};return {id:"shared-message",getFlag:(scope,key)=>flags[key],setFlag:async(scope,key,value)=>{mergePath(flags,key,value);},update:async update=>{flags.status=update["flags.ballistic-asphalt.status"]??flags.status;}};});
    first(messages[0],{},gm.id);second(messages[1],{},gm.id);for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(person.items.length,1);assert.equal(person.items[0].system.ammunition.value,8);
  }finally {
    if(oldNavigator)Object.defineProperty(globalThis,"navigator",oldNavigator);else delete globalThis.navigator;
    if(oldStorage)Object.defineProperty(globalThis,"localStorage",oldStorage);else delete globalThis.localStorage;
  }
});
test("linked weapons consume one crew action but individual ammunition and hit rolls",async()=>{
  const p=driver("A pilot"),q=driver("B pilot"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ga=await gun(a);await gun(a);for(const weapon of a.items)weapon.system.link="pair";
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:ga.id,side:"front",person:p.id,modifier:1});
  assert.equal(saved.pending.length,2);assert.equal(a.items[0].system.ammunition.value,19);assert.equal(a.items[1].system.ammunition.value,19);
  assert.equal(p.system.lastFired,"duel:1");
});

test("explicit nested links fire each weapon once using one crew action",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  for(let i=0;i<4;i++)await gun(a);const weapons=[...a.items];
  const links=[];
  for(let i=0;i<3;i++){await command("preset",a,{preset:"weaponLink"});links.push(a.items.at(-1));}
  await command("configureLink",a,{itemId:links[0].id,members:weapons.slice(0,2).map(item=>item.id)});
  await command("configureLink",a,{itemId:links[1].id,members:weapons.slice(2).map(item=>item.id)});
  await command("configureLink",a,{itemId:links[2].id,members:[links[0].id,links[1].id,weapons[0].id]});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:links[2].id,person:p.id,side:"front",modifier:10});
  assert(weapons.every(item=>item.system.ammunition.value===19));assert.equal(saved.pending.length,4);assert.equal(p.system.lastFired,"duel:1");
  await assert.rejects(command("configureLink",a,{itemId:links[0].id,members:[]}),/between encounters/);
});

test("one member of a legacy linked group can fire independently",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);for(const item of a.items)item.system.link="pair";
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:first.id,single:true,person:p.id,side:"front",modifier:10});
  assert.equal(a.items[0].system.ammunition.value,19);assert.equal(a.items[1].system.ammunition.value,20);assert.equal(saved.pending.length,1);
});

test("smart-link arc preflight rejects the entire volley before spending ammunition",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);const second=a.items[1];second.system.mount="rear";
  await command("preset",a,{preset:"smartLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await assert.rejects(command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front"}),/firing arc/);
  assert.equal(first.system.ammunition.value,20);assert.equal(second.system.ammunition.value,20);assert.equal(saved.pending.length,0);assert.equal(p.system.lastFired,"");
});

test("invalid damage and grouped weapon records fail complete-volley preflight",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);const second=a.items[1];first.system.link="pair";second.system.link="pair";
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const payload={tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:first.id,person:p.id,side:"front"};
  first.system.damage="invalid";second.system.damage="invalid";
  await assert.rejects(command("attack",a,payload),/Nd6 formula/);
  first.system.damage="1d6";second.system.damage="1d6";second.system.quantity=2;
  await assert.rejects(command("attack",a,payload),/Split grouped weapons/);
  assert.equal(first.system.ammunition.value,20);assert.equal(second.system.ammunition.value,20);assert.equal(saved.pending.length,0);
});

test("a smart link fires matching body and turret weapons at the same valid target",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);const second=a.items[1];second.system.mount="turret";
  await command("preset",a,{preset:"turret1"});
  await command("preset",a,{preset:"smartLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",modifier:10});
  assert.equal(saved.pending.length,2);assert.equal(first.system.ammunition.value,19);assert.equal(second.system.ammunition.value,19);
});

test("linked unlike dropped effects require no target and consume one crew action",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);const ta=token(a,0,400,0);
  await command("preset",a,{preset:"mine"});const mine=a.items.at(-1);
  await command("preset",a,{preset:"smoke"});const smoke=a.items.at(-1);
  await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[mine.id,smoke.id]});
  await command("start");await command("attack",a,{tokenUuid:ta.uuid,itemId:link.id,person:p.id});
  assert.equal(mine.system.ammunition.value,9);assert.equal(smoke.system.ammunition.value,9);assert.equal(scene.drawings.length,2);assert.equal(p.system.lastFired,"duel:1");
});

test("an aimed linked volley keeps the neural bonus on its own weapon",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);const second=a.items[1];first.system.link="pair";second.system.link="pair";
  await command("preset",a,{preset:"neuralAim"});const aid=a.items.at(-1);
  await command("assignAiming",a,{itemId:aid.id,person:p.id,weaponId:first.id});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const result=await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:first.id,person:p.id,side:"front",modifier:10});
  assert.deepEqual([...result.matchAll(/"computer":(\d)/g)].map(match=>match[1]),["3","0"]);assert.equal(saved.pending.length,2);
});

test("mixed links aim the chosen type and fire the other type down its fixed line immediately",async()=>{
  const p=driver("A"),q=driver("B"),r=driver("C"),a=vehicle("A",p),b=vehicle("Aimed target",q),c=vehicle("Line target",r);game.actors.push(p,q,r,a,b,c);
  p.system.gunnery=4;p.system.computer=3;
  const first=await gun(a);await gun(a);const second=a.items[1];second.system.damage="2d6";
  await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id],aimedWeaponId:first.id});
  const ta=token(a,0,400,0),tb=token(b,200,0,180);token(c,0,0,180);await command("start");
  const result=await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",targetType:"tire",tire:0,modifier:10});
  assert.equal(saved.pending.length,2);assert.equal(saved.pending[0].actorUuid,b.uuid);assert.equal(saved.pending[0].tire,0);
  assert.equal(saved.pending[1].actorUuid,c.uuid);assert.equal(saved.pending[1].tire,undefined);
  assert.match(result,/"skill":4,"computer":3/);assert.match(result,/"skill":0,"computer":0/);
  assert.equal(first.system.ammunition.value,19);assert.equal(second.system.ammunition.value,19);
  assert.equal(second.system.automatic,false);assert.equal(second.system.sustained,0);assert.equal(p.system.lastFired,"duel:1");
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(c.system.armor.front.value,14);
});

test("a mixed-link unaimed pod expends its rockets even when no modeled target crossed its line",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("Offset target",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await command("preset",a,{preset:"rocketPod"});const pod=a.items.at(-1);
  await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,pod.id],aimedWeaponId:first.id});
  const ta=token(a,0,400,0),tb=token(b,200,0,180);await command("start");
  const result=await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",modifier:10});
  assert.equal(saved.pending.length,1);assert.equal(pod.system.ammunition.value,0);assert.equal(pod.system.rockets,0);
  assert.match(result,/no vehicle or pedestrian crossed the fixed firing line/);
});

test("fixed-line shots use an intersected movement pose rather than aiming at the target's later position",async()=>{
  const p=driver("A"),q=driver("B"),r=driver("C"),a=vehicle("A",p),b=vehicle("Aimed",q),c=vehicle("Crossed earlier",r);game.actors.push(p,q,r,a,b,c);
  const first=await gun(a);await gun(a);const second=a.items[1];second.system.damage="2d6";
  await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id]});
  const ta=token(a,0,400,0),tb=token(b,200,0,180);token(c,500,400,90);await command("start");
  c.system.turnState.trace=[{x:0.25,y:0.5,rotation:180}];
  await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",modifier:10});
  assert.equal(saved.pending.length,2);assert.equal(saved.pending[1].actorUuid,c.uuid);assert.equal(saved.pending[1].side,"front");
});

test("a mixed link can change which type is aimed, while an unaimed rotating mount rejects the whole volley",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const first=await gun(a);await gun(a);const second=a.items[1];second.system.damage="2d6";second.system.mount="turret";
  await command("preset",a,{preset:"turret1"});await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
  await command("configureLink",a,{itemId:link.id,members:[first.id,second.id],aimedWeaponId:first.id});
  const ta=token(a,0,400,0),tb=token(b,0,0,180);await command("start");
  const payload={tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:link.id,person:p.id,side:"front",modifier:10};
  await assert.rejects(command("attack",a,payload),/rotating mount/);
  assert.equal(first.system.ammunition.value,20);assert.equal(second.system.ammunition.value,20);assert.equal(p.system.lastFired,"");
  await command("attack",a,{...payload,aimedWeaponId:second.id});
  assert.equal(first.system.ammunition.value,19);assert.equal(second.system.ammunition.value,19);assert.equal(saved.pending.length,2);
});

test("all automatic weapons see the turn's movement traces before any participant trace is cleared",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("Crossed",p),b=vehicle("Automatic",q);game.actors.push(p,q,a,b);
  const weapon=await gun(b);weapon.system.automatic=true;token(a,500,400,90);token(b,0,400,0);await command("start");
  a.system.turnState.trace=[{x:0.25,y:0.5,rotation:180}];saved.phase=5;
  await command("next");assert.equal(a.system.armor.front.value,17);assert.equal(weapon.system.ammunition.value,19);
  assert.deepEqual(a.system.turnState.trace,[]);assert.deepEqual(b.system.turnState.trace,[]);
});
test("automatic fire consumes ammunition at turn end without a second crew action",async()=>{
  const p=driver("A pilot"),q=driver("B pilot"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);token(a,0,400,0);token(b,0,0,180);await command("start");
  await command("automatic",a,{itemId:weapon.id,person:p.id});
  for(let phase=1;phase<=5;phase++)await command("next");
  assert.equal(weapon.system.ammunition.value,19);assert.equal(b.system.armor.front.value,17);assert.equal(saved.turn,2);
});
test("a complete deterministic practice duel persists through repeated turns",async()=>{
  const p=driver("A pilot"),q=driver("B pilot"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ga=await gun(a),gb=await gun(b),ta=token(a,0,400,0),tb=token(b,0,0,180);await command("build",a);await command("build",b);await command("start");
  let turns=0;
  while(ga.system.durability.value>0&&gb.system.durability.value>0&&turns<12){
    await command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:ga.id,side:"front",person:p.id});
    await command("attack",b,{tokenUuid:tb.uuid,targetUuid:ta.uuid,itemId:gb.id,side:"front",person:q.id});
    for(let phase=1;phase<=5;phase++)await command("next");turns++;
  }
  assert(turns>5&&turns<12);assert.equal(ga.system.durability.value,0);assert.equal(gb.system.durability.value,0);
  assert.equal(ga.system.ammunition.value,20-turns);await command("end");assert.equal(saved.active,false);
});

test("practice pairs pilots by identity when Foundry reorders bulk creation results",async()=>{
  globalThis.Actor={
    createDocuments:async records=>{
      const people=records.map(record=>driver(record.name));game.actors.push(...people);return people.reverse();
    },
    create:async data=>{
      const car=vehicle(data.name,{id:data.system.crew[0].actorId});
      for(const [side,armor] of Object.entries(data.system.armor))Object.assign(car.system.armor[side],armor);
      car.getTokenDocument=async data=>({toObject:()=>data});game.actors.push(car);return car;
    }
  };
  let activated=false,tokens=[];
  globalThis.Scene={create:async()=>({createEmbeddedDocuments:async(type,records)=>{tokens=records;},activate:async()=>{activated=true;}})};
  await execute({action:"practice"},gm);
  for(const color of ["Amber","Slate"]){
    const car=game.actors.find(actor=>actor.name===`${color} runner`);
    assert.equal(game.actors.get(car.system.crew[0].actorId).name,`${color} pilot`);
  }
  assert.equal(tokens.length,2);assert.equal(activated,true);
});

test("encounter changes refresh vehicle and equipment sheets so resource locks stay current",()=>{
  let registration;game.items=new Collection();game.settings.register=(scope,key,options)=>{if(key==="encounter")registration=options;};
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(car);
  const item=new Document("weapon","Gun",{});car.items.push(item);
  const refreshed=[];
  for(const record of [car,item])record.apps.sheet={rendered:true,render:()=>refreshed.push(record.name)};
  registerGameplay();registration.onChange();assert.deepEqual(refreshed,["Car","Gun"]);
});

test("paid weapon link purchase uses the easy tier, keeps stock on failure and installs with cleared link members",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=1;game.actors.push(p,a);await command("build",a);
  assert.equal(a.system.originalAccessories.recorded,true);assert.equal(a.system.originalAccessories.origin,"first-build");
  a.system.service={funds:100,minutes:0,log:[],salvaged:[]};
  const report=await command("purchaseAccessory",a,{preset:"weaponLink",person:p.id,tools:"basic"});
  assert.match(report,/\$55, including \$5 retrofit/);assert.equal(fundsBalance(a.system.service),45);
  // Mechanic +1 needs 7 for an easy job; the fixture's 2d6 roll of 6 fails and keeps the paid stock.
  assert.equal(a.system.service.log.at(-1).operation,"installPart");assert.equal(a.system.service.log.at(-1).threshold,7);assert.equal(a.system.service.log.at(-1).success,false);
  const stock=a.system.service.salvaged[0];assert.equal(stock.system.kind,"weaponLink");stock.system.linkMembers=["stale-a","stale-b"];stock.system.linkAimedWeapon="stale-a";
  p.system.mechanic=3;await command("service",a,{operation:"installPart",target:`stock:${stock.inventoryId}`,person:p.id,tools:"basic"});
  const link=a.items.find(item=>item.system.kind==="weaponLink");assert.deepEqual(link.system.linkMembers,[]);assert.equal(link.system.linkAimedWeapon,"");
  assert.equal(fundsBalance(a.system.service),45);assert.equal(a.system.service.salvaged.length,0);assert.equal(a.system.service.log.at(-1).threshold,3);
});

test("paid wheelguard purchase targets an existing wheel, retains stock on failure and never charges twice",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=0;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:200,minutes:0,log:[],salvaged:[]};
  await command("purchaseAccessory",a,{preset:"wheelguard",corner:"front-left",person:p.id,tools:"basic"});
  assert.equal(fundsBalance(a.system.service),145);assert.equal(a.system.service.log[0].retrofitCost,5);assert.equal(a.system.service.log[1].success,false);assert.equal(a.system.service.log[1].threshold,11);
  const stock=a.system.service.salvaged[0];assert.equal(stock.system.guardCorner,"front-left");assert.equal(stock.purchaseCost,55);
  assert.equal(a.items.some(item=>item.system.kind==="wheelguard"),false);
  p.system.mechanic=3;await command("service",a,{operation:"installPart",target:`stock:${stock.inventoryId}`,person:p.id,tools:"basic"});
  const guard=a.items.find(item=>item.system.kind==="wheelguard");assert.equal(guard.system.guardCorner,"front-left");assert.equal(guard.system.guardArmor.max,5);
  assert.equal(fundsBalance(a.system.service),145);assert.equal(a.system.service.salvaged.length,0);assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
  await assert.rejects(command("purchaseAccessory",a,{preset:"wheelguard",corner:"front-left",person:p.id,tools:"basic"}),/already has a wheel guard/);
  await assert.rejects(command("purchaseAccessory",a,{preset:"wheelguard",corner:"middle",person:p.id,tools:"basic"}),/wheel position/);
  assert.equal(fundsBalance(a.system.service),145);
});

test("replacing an original wheelguard in its vacant slot avoids the retrofit premium",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  await command("preset",a,{preset:"wheelguard"});const original=a.items.at(-1);
  await command("configureWheelguard",a,{itemId:original.id,corner:"front-right",plastic:5,metal:0});await command("build",a);
  await command("removeEquipment",a,{itemId:original.id});a.system.service={funds:50,minutes:0,log:[],salvaged:[]};
  await command("purchaseAccessory",a,{preset:"wheelguard",corner:"front-right",person:p.id,tools:"basic"});
  assert.equal(fundsBalance(a.system.service),0);assert.equal(a.system.service.log[0].retrofitCost,0);assert.equal(a.system.service.log[0].originalMatch,true);
  assert.equal(a.items.filter(item=>item.system.kind==="wheelguard").length,1);
});

test("accessory purchase preflight rejects weapons, separate services, skill, funds and non-owners without expenditure",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);game.actors.push(p,a);await command("build",a);a.system.service={funds:40,minutes:0,log:[],salvaged:[]};
  const payload={preset:"wheelguard",corner:"front-left",person:p.id,tools:"basic"};
  // Every accessory preset now has an installation difficulty (#23), so these reach the funds check.
  const skill=p.system.mechanic;p.system.mechanic=3;for(const preset of ["smartLink","extinguisher","aimComputer","turret1","safetySeat"])await assert.rejects(command("purchaseAccessory",a,{...payload,preset}),/from the vehicle's service funds/);p.system.mechanic=skill;
  await assert.rejects(command("purchaseAccessory",a,{...payload,preset:"gun"}),/accessory preset/);
  await assert.rejects(command("purchaseAccessory",a,{...payload,preset:"rollCage"}),/roll frame cannot be retrofitted/);
  await assert.rejects(command("purchaseAccessory",a,payload),/cannot be attempted/);p.system.mechanic=3;
  await assert.rejects(command("purchaseAccessory",a,payload),/\$55/);
  assert.equal(fundsBalance(a.system.service),40);assert.equal(a.system.service.minutes,0);assert.equal(a.system.service.log.length,0);assert.equal(a.system.service.salvaged.length,0);
  await assert.rejects(execute({action:"purchaseAccessory",actorUuid:a.uuid,payload},observer),/You must own this vehicle/);
});
