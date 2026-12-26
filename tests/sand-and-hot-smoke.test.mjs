// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): sand ammo (p. 38) and hot smoke (pp. 19, 38). Issue #27 Pack V2.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {beamThroughCloud} from "../module/rules/combat.mjs";
import {groundFieldOf,groundFieldSize,coatFor,underFieldKind} from "../module/rules/field-guns.mjs";
import {trimFieldBySand,isHotSmokeField,hotSmokeBlocksIr,SAND_KIND,HOT_SMOKE_LOAD} from "../module/rules/sand-and-hot-smoke.mjs";
import {loadableRounds,roundName} from "../module/rules/mixed-loads.mjs";
import {zoneEffect} from "../module/rules/hazards.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {personalVision} from "../module/rules/personal-vision.mjs";
import {sensedNight} from "../module/rules/vehicle-sensors.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing,phases,saved} from "./support/gameplay-fixture.mjs";

const HELL="catalog-from-hell-1992",COMP="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>[publicationSettingKey(HELL),publicationSettingKey(COMP)].includes(key)?true:get(scope,key);};
const hazard=data=>({[ID]:{hazard:{checked:[],...data}}});
beforeEach(resetGameplay);

test("sand ammo presets carry p. 38 stats, stay distinguishable per launcher, and mix only with their launcher's rounds",()=>{
  for(const [key,baseKey,expectedRounds] of [
    ["oilGunSand","oilGun",["oilGunSand","plain","oilGunFlaming","oilGunIce"]],
    ["paintGunSand","paintGun",["paintGunSand","plain","paintGunGlow"]]
  ]) {
    const p=PRESETS[key],d=p.system;
    assert.deepEqual(sourceOf(p),{publication:HELL,page:38},key);
    assert.deepEqual([d.ammoCost,d.ammoWeight,d.groundField,groundFieldOf(d),groundFieldSize(d.groundField)],[10,5,"sand","sand",0.5],key);
    assert.equal(d.cost+10*d.ammoCost,1100,key);
    assert.equal(d.weight+10*d.ammoWeight,300,key);
    assert.deepEqual(loadableRounds(d).map(roundName),expectedRounds,key);
    assert.ok(loadableRounds(PRESETS[baseKey].system).includes(key),baseKey);
  }
  assert.notEqual(weaponType(PRESETS.oilGunSand.system),weaponType(PRESETS.paintGunSand.system),"oil gun and paint gun sand loads stay distinct");
  assert.equal(coatFor("sand","front",1),null);
  assert.equal(underFieldKind("sand"),"");
});

test("in play a sand bag lays a 1/2 by 1/2 inch sand counter on ground, has no effect on a vehicle, negates covered oil/ice and extinguishes burning oil",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("Shooter",p),b=vehicle("Target",q);
  game.actors.push(p,q,a,b);
  const [gun]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.oilGunSand)]);
  const src=token(a,400,1200,0),tgt=token(b,400,800,180);canvas.scene=scene;
  await command("start");

  // Direct hit on vehicle: no coating, no field under vehicle, no damage.
  const carReport=String(await command("attack",a,{itemId:gun.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front",modifier:20}));
  assert.match(carReport,/sand has no effect on a vehicle/);
  assert.equal(scene.drawings.length,0);
  await phases(5);
  assert.equal(b.system.turnState.paintedUntil??0,0);

  // Place a 0.5"x0.5" burning oil patch at (4.0, 9.0) centered at (4.25, 9.25) -> pixels x=400, y=900, 50x50.
  const burn=roadDrawing({x:400,y:900,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"burningOil",sourceKind:"burningOil",ignites:0,burnsOut:25,expiresPhase:325})});
  // Fire sand directly onto (4.25, 9.25): lays 0.5"x0.5" sand and completely extinguishes the burning oil.
  const gndReport=String(await command("attack",a,{itemId:gun.id,tokenUuid:src.uuid,person:p.id,targetType:"ground",groundX:4.25,groundY:9.25,modifier:20}));
  assert.match(gndReport,/0\.5 by 0\.5 inch sand field placed/);
  const sandDraw=scene.drawings.at(-1);
  assert.deepEqual([sandDraw.shape.width,sandDraw.shape.height,sandDraw.getFlag(ID,"hazard").kind],[50,50,SAND_KIND]);
  const afterBurn=burn.getFlag(ID,"hazard");
  assert.deepEqual(afterBurn.dry,[],"burning oil wholly covered by sand is extinguished");
  assert.ok(afterBurn.expiresPhase<=5,"extinguished burning oil expires immediately instead of becoming smoke");

  // Pure partial-cover geometry check: covering half of a 1"x1" oil patch leaves half the cells active.
  const oilZone={pose:{x:5,y:5,rotation:0},length:1,width:1};
  const halfSand={pose:{x:5,y:4.75,rotation:0},length:0.5,width:1};
  const trimmed=trimFieldBySand(oilZone,[halfSand]);
  assert.equal(trimmed.changed,true);
  assert.equal(trimmed.dry.length,32,"half of the 8x8 cells remain uncovered");

  // In play: an ice patch wholly covered by sand causes no D2 hazard when driven across.
  resetGameplay();allow();
  const p2=driver("Pilot"),c=vehicle("Sedan",p2);game.actors.push(p2,c);
  const tc=token(c,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"ice"})});
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"sand"})});
  await command("start");c.system.speed=10;
  const moveIce=String(await command("move",c,{tokenUuid:tc.uuid,kind:"straight",distance:1}));
  assert.doesNotMatch(moveIce,/ice/,"sand counter negates covered ice");

  // Partial cover: driving across the uncovered half of a 1"x1" oil patch still triggers oil.
  resetGameplay();allow();
  const p3=driver("Pilot3"),c3=vehicle("Sedan3",p3);game.actors.push(p3,c3);
  const tc3=token(c3,0,400,0);canvas.scene=scene;
  // Oil from x=0..100, y=250..350; sand covers only x=50..100, y=250..350 (right half). Car is at x=0..50 (left half).
  roadDrawing({x:0,y:250,rotation:0,shape:{width:100,height:100},flags:hazard({kind:"oil"})});
  roadDrawing({x:50,y:250,rotation:0,shape:{width:50,height:100},flags:hazard({kind:"sand"})});
  await command("start");c3.system.speed=10;
  const moveOil=String(await command("move",c3,{tokenUuid:tc3.uuid,kind:"straight",distance:1}));
  assert.match(moveOil,/oil/,"uncovered half of oil patch still affects vehicles");
});

test("hot smoke presets cost 1.5x shot price at same weight across dispensers, streamers and rockets",()=>{
  assert.deepEqual([PRESETS.smokeHotSmoke.system.ammoCost,PRESETS.smokeHotSmoke.system.ammoWeight,PRESETS.smokeHotSmoke.system.fieldLoad],[15,5,HOT_SMOKE_LOAD]);
  assert.deepEqual([PRESETS.heavySmokeHotSmoke.system.ammoCost,PRESETS.heavySmokeHotSmoke.system.ammoWeight,PRESETS.heavySmokeHotSmoke.system.fieldLoad],[60,20,HOT_SMOKE_LOAD]);
  assert.deepEqual([PRESETS.smokeStreamerHotSmoke.system.ammoCost,PRESETS.smokeStreamerHotSmoke.system.ammoWeight,PRESETS.smokeStreamerHotSmoke.system.fieldLoad],[75,25,HOT_SMOKE_LOAD]);
  assert.deepEqual([PRESETS.rocketHotSmokeRocket.system.cost,PRESETS.rocketHotSmokeRocket.system.weight,PRESETS.rocketHotSmokeRocket.system.smokeLine,PRESETS.rocketHotSmokeRocket.system.fieldLoad],[300,100,6,HOT_SMOKE_LOAD]);
  assert.deepEqual([PRESETS.launcherHotSmokeRocket.system.ammoCost,PRESETS.launcherHotSmokeRocket.system.ammoWeight,PRESETS.launcherHotSmokeRocket.system.smokeLine],[52.5,5,4]);
  assert.deepEqual([PRESETS.mineHotSmokeMines.system.ammoCost,PRESETS.mineHotSmokeMines.system.ammoWeight,PRESETS.mineHotSmokeMines.system.fieldLoad],[55,5,HOT_SMOKE_LOAD]);
  assert.deepEqual(zoneEffect("mine",{roll:1,load:HOT_SMOKE_LOAD}).cloud,{kind:"smoke",load:HOT_SMOKE_LOAD});

  // Pure rules: hot smoke blocks IR lasers and IR vision.
  assert.equal(isHotSmokeField({kind:"smoke",load:"hotSmoke"}),true);
  assert.equal(isHotSmokeField({kind:"smoke"}),false);
  assert.equal(hotSmokeBlocksIr(0.25),true);
  assert.equal(hotSmokeBlocksIr(0),false);
  assert.equal(beamThroughCloud({distance:0.5,infrared:true,damage:10,dice:2}).blocked,false,"ordinary smoke does not block IR lasers");
  assert.deepEqual(beamThroughCloud({distance:0.5,infrared:true,hotSmokeDistance:0.5,damage:10,dice:2}),{blocked:true,reduction:10,damage:0},"hot smoke blocks IR lasers");
  assert.equal(sensedNight(-3,{infrared:true}),0);
  assert.equal(sensedNight(-3,{infrared:true},{irBlocked:true}),-3,"hot smoke blocks vehicle IR sight");
  const fakeGoggles={system:{},items:[{system:{personal:true,personalVision:"infrared",wearMode:"worn",durability:{value:1,max:1}}}]};
  assert.equal(personalVision(fakeGoggles,{night:true}).night,0);
  assert.equal(personalVision(fakeGoggles,{night:true,irBlocked:true}).night,-3,"hot smoke blocks IR goggles");
});

test("in play hot smoke rockets and dispensers lay hot smoke clouds that block infrared lasers and infrared sights at night",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target"),a=vehicle("Shooter",p),b=vehicle("Target",q);
  game.actors.push(p,q,a,b);
  a.system.design={body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car6",tire:"standard",armorType:"plastic",wheels:6,budget:0};
  await command("preset",a,{preset:"infraredLaser"});const irLaser=a.items.at(-1);
  await command("preset",a,{preset:"gun"});const mg=a.items.at(-1);
  await command("preset",a,{preset:"irSight"});
  await command("preset",a,{preset:"mediumRocketHotSmokeRocket"});const hotRocket=a.items.at(-1);
  await command("build",a);
  const src=token(a,400,1200,0),tgt=token(b,400,600,180);canvas.scene=scene;
  await command("setNightCombat",null,{enabled:true});await command("start");

  // Before hot smoke: IR sight negates night penalty (-3 -> 0) and IR laser fires freely.
  const clearShot=String(await command("attack",a,{itemId:mg.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(clearShot,/"visibility":0/,"IR sight removes night penalty on clear line");
  await phases(5);

  // Fire hot smoke rocket ahead between shooter and target: lays 4 hot smoke counters.
  const lineReport=String(await command("attack",a,{itemId:hotRocket.id,tokenUuid:src.uuid,person:p.id,targetType:"ground",groundX:4.25,groundY:7}));
  assert.match(lineReport,/hot smoke line of 4 counters/);
  assert.equal(scene.drawings.length,4);
  assert.ok([...scene.drawings].every(d=>isHotSmokeField(d.getFlag(ID,"hazard"))));
  await phases(5);

  // Through hot smoke: IR laser is blocked!
  await assert.rejects(command("attack",a,{itemId:irLaser.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}),/Hot smoke blocks this infrared laser/);

  // Through hot smoke at night: IR sight is blocked (night -3 applies IN ADDITION to cloud penalty -8 for 4" of smoke = -11).
  const blockedShot=String(await command("attack",a,{itemId:mg.id,tokenUuid:src.uuid,targetUuid:tgt.uuid,person:p.id,side:"front"}));
  assert.match(blockedShot,/"visibility":-11/,"hot smoke blocks IR sight (-3 night) plus -8 smoke steps");

  // Hot smoke mines (pp. 35, 38) release a 1"x1" hot smoke cloud on contact that blocks IR lasers.
  resetGameplay();allow();
  const p2=driver("Gunner2"),q2=driver("Target2"),a2=vehicle("Shooter2",p2),b2=vehicle("Target2",q2);
  game.actors.push(p2,q2,a2,b2);
  a2.system.design={body:"van",chassis:"extraHeavy",suspension:"heavy",plant:"car6",tire:"standard",armorType:"plastic",wheels:6,budget:0};
  await command("preset",a2,{preset:"infraredLaser"});const ir2=a2.items.at(-1);
  await command("build",a2);
  const s2=token(a2,400,1200,0),t2=token(b2,400,900,0);canvas.scene=scene;
  roadDrawing({x:400,y:850,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:HOT_SMOKE_LOAD})});
  b2.system.speed=10;
  await command("start");
  const trip=String(await command("move",b2,{tokenUuid:t2.uuid,kind:"straight",distance:1}));
  assert.match(trip,/1 by 1 inch hot smoke cloud placed/);
  const hotCloud=[...scene.drawings].find(d=>isHotSmokeField(d.getFlag(ID,"hazard")));
  assert.ok(hotCloud,"detonated hot smoke mine leaves a hot smoke cloud");
  assert.deepEqual([hotCloud.shape.width,hotCloud.shape.height],[100,100]);
  await assert.rejects(command("attack",a2,{itemId:ir2.id,tokenUuid:s2.uuid,targetUuid:t2.uuid,person:p2.id,side:"rear"}),/Hot smoke blocks this infrared laser/);
});

test("sand restricted to ground level does not negate a legacy multi-level oil field on an upper level",async()=>{
  allow();
  const GROUND="defaultLevel0000",UPPER="upperLevel000000";
  scene.levels.set(UPPER,{});
  const p=driver("UpperDriver"),c=vehicle("UpperCar",p);
  const pg=driver("GroundDriver"),cg=vehicle("GroundCar",pg);
  game.actors.push(p,c,pg,cg);
  const tc=token(c,0,400,0);tc.level=UPPER;
  const tg=token(cg,100,400,0);tg.level=GROUND;
  canvas.scene=scene;
  // Legacy oil drawing (no recorded levels -> spans all levels) overlapped by ground-level-only sand.
  roadDrawing({x:0,y:300,rotation:0,shape:{width:150,height:50},flags:hazard({kind:"oil"})});
  roadDrawing({x:0,y:300,rotation:0,shape:{width:150,height:50},levels:[GROUND],flags:hazard({kind:"sand"})});
  c.system.speed=10;cg.system.speed=10;await command("start");
  const moveUpper=String(await command("move",c,{tokenUuid:tc.uuid,kind:"straight",distance:1}));
  assert.match(moveUpper,/oil/,"ground-only sand does not negate legacy oil for an upper-level vehicle");
  const moveGround=String(await command("move",cg,{tokenUuid:tg.uuid,kind:"straight",distance:1}));
  assert.doesNotMatch(moveGround,/oil/,"ground-only sand still negates legacy oil for a ground-level vehicle");
});

test("hot smoke blocks infrared goggles on personal grenade launcher shots at night",async()=>{
  allow();
  const p=driver("Grenadier");
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(p);
  await p.createEmbeddedDocuments("Item",[
    {name:"Personal grenade launcher",type:"weapon",system:{personal:true,kind:"personalGrenadeLauncher",toHit:7,damage:"0",cost:100,weight:5,ge:3,ammunition:{value:1,max:4},grenadeRounds:["smoke"],durability:{value:1,max:1}}},
    {name:"IR goggles",type:"equipment",system:{personal:true,personalVision:"infrared",wearMode:"worn",cost:100,weight:1,ge:1,durability:{value:1,max:1}}}
  ]);
  const launcher=p.items.find(i=>i.system.kind==="personalGrenadeLauncher");
  const tp=token(p,400,1200,0);tp.width=0.25;tp.height=0.25;canvas.scene=scene;
  // 1" hot smoke cloud between firer at (4.125, 12.125) and ground target at (4.125, 7).
  roadDrawing({x:362.5,y:900,rotation:0,shape:{width:100,height:100},flags:hazard({kind:"smoke",load:HOT_SMOKE_LOAD})});
  await command("setNightCombat",null,{enabled:true});await command("start");
  await command("firePersonalGrenadeLauncher",p,{itemId:launcher.id,tokenUuid:tp.uuid,x:4.125,y:7});
  assert.equal(saved.grenades.at(-1).modifiers.visibility,-5,"hot smoke blocks IR goggles (-3 night) plus -2 for 1 inch of smoke");
});
