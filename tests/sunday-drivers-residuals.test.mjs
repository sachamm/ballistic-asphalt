// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  SUNDAY_DRIVERS_PUBLICATION,CARRIED_HAZARD_GE,CARRIED_HAZARD_WEIGHT,CARRIED_HAZARD_SPOT_INCHES,
  carriedHazardFieldKind,carriedHazardDropCheck,
  COMMUNICATIONS_CENTER_SPEC,RV_30_SPEC,rv30Offered,
  chainCollision,lampPostCollision,lampPostWeaponHit,
  parkTreeCollision,parkTreeCanopyEffect,parkGrassManeuverPenalty,
  walkwayDamage,walkwayCollapseDamage,partitionDamage
} from "../module/rules/sunday-drivers.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {STOCK_DESIGNS,evaluateStockDesign} from "../module/data/stock-designs.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,scene} from "./support/gameplay-fixture.mjs";

const allowSundayDrivers=on=>{
  const orig=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey(SUNDAY_DRIVERS_PUBLICATION)?on:orig(scope,key);
};

const queueRolls=totals=>{
  const queue=[...totals];
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const total=queue.length?queue.shift():4;
      this.total=total;
      this.dice=[{results:[{result:total,active:true}]}];
      return this;
    }
  };
};

beforeEach(()=>{resetGameplay();});

// --- p. 11: Pedestrian-carried mines and spikes ---

test("carried mines and spikes presets carry exact GE, weight, prices and drop scatter rules",()=>{
  assert.equal(CARRIED_HAZARD_GE,2);
  assert.equal(CARRIED_HAZARD_WEIGHT,5);
  assert.equal(CARRIED_HAZARD_SPOT_INCHES,6);
  assert.equal(PERSONAL_PRESETS.carriedMines.system.cost,50);
  assert.equal(PERSONAL_PRESETS.carriedMines.system.ge,2);
  assert.equal(PERSONAL_PRESETS.carriedMines.system.weight,5);
  assert.equal(PERSONAL_PRESETS.carriedSpikes.system.cost,20);
  assert.equal(PERSONAL_PRESETS.carriedSpikes.system.ge,2);
  assert.equal(carriedHazardFieldKind(PERSONAL_PRESETS.carriedMines),"mine");
  assert.equal(carriedHazardFieldKind(PERSONAL_PRESETS.carriedSpikes),"spikes");

  assert.equal(carriedHazardDropCheck({mode:"standing"}).scattered,false);
  assert.equal(carriedHazardDropCheck({mode:"running",roll:1}).scattered,true);
  assert.equal(carriedHazardDropCheck({mode:"running",roll:2}).scattered,false);
  assert.equal(carriedHazardDropCheck({mode:"window",roll:3}).scattered,true);
  assert.equal(carriedHazardDropCheck({mode:"window",roll:4}).scattered,false);
});

test("dropCarriedHazard places road counters on foot, handles running/window scatter and gates on publication",async()=>{
  const ped=driver("Saboteur"),ped2=driver("Runner"),ped3=driver("Lookout");
  game.actors.push(ped,ped2,ped3);
  canvas.scene=scene;
  const tPed=token(ped,200,200,0),tPed2=token(ped2,300,300,0),tPed3=token(ped3,400,400,0);

  // Hidden by default between encounters.
  await assert.rejects(execute({action:"setupPersonal",actorUuid:ped.uuid,payload:{preset:"carriedMines"}},gm),/Sunday Drivers/);

  allowSundayDrivers(true);
  await execute({action:"setupPersonal",actorUuid:ped.uuid,payload:{preset:"carriedMines"}},gm);
  await execute({action:"setupPersonal",actorUuid:ped2.uuid,payload:{preset:"carriedSpikes"}},gm);
  await execute({action:"setupPersonal",actorUuid:ped3.uuid,payload:{preset:"carriedSpikes"}},gm);
  const box=ped.items.at(-1),sbox=ped2.items.at(-1),wbox=ped3.items.at(-1);
  await command("start",ped,{participants:[ped.uuid,ped2.uuid,ped3.uuid]});
  for(const p of [ped,ped2,ped3])await command("finishPedestrianMove",p);

  // Standing drop places a real mine drawing cleanly.
  const text=await command("dropCarriedHazard",ped,{itemId:box.id,tokenUuid:tPed.uuid});
  assert.match(text,/mine counter placed/);
  assert.match(text,/spotted within 6"/);
  assert.equal(box.system.charges.value,0);
  assert.equal(box.system.dropped,true);
  assert.equal(scene.drawings.contents.length,1);
  assert.equal(scene.drawings.contents[0].flags["ballistic-asphalt"].hazard.kind,"mine");

  // Running drop rolling 1 scatters uselessly and places no counter.
  queueRolls([1]);
  const scatter=await command("dropCarriedHazard",ped2,{itemId:sbox.id,tokenUuid:tPed2.uuid,running:true});
  assert.match(scatter,/scattered badly and rendered useless/);
  assert.equal(scene.drawings.contents.length,1);

  // Window throw from an elevated floor lands on the ground/street level (not the thrower's upper floor).
  scene.levels=new Map([["ground",{elevation:{bottom:0,top:15}}],["floor2",{elevation:{bottom:15,top:30}}]]);
  tPed3.level="floor2";
  await assert.rejects(command("dropCarriedHazard",ped3,{itemId:wbox.id,tokenUuid:tPed3.uuid,window:true,x:6.5,y:4.25}),/within 1"/);
  queueRolls([4]);
  const placed=await command("dropCarriedHazard",ped3,{itemId:wbox.id,tokenUuid:tPed3.uuid,window:true,x:4.75,y:4.25});
  assert.match(placed,/spike counter placed/);
  assert.equal(scene.drawings.contents.length,2);
  assert.equal(scene.drawings.contents[1].flags["ballistic-asphalt"].hazard.kind,"spikes");
  assert.deepEqual(scene.drawings.contents[1].levels,["ground"]);
});

// --- p. 22: 30-ft RV & Communications Center ---

test("30-ft RV shares bus30 specs gated with BUSES_OFFERED and includes scrambling Communications Center",()=>{
  assert.equal(rv30Offered(),true);
  assert.equal(RV_30_SPEC.bodyKey,"bus30");
  assert.equal(RV_30_SPEC.lengthFeet,30);
  assert.equal(RV_30_SPEC.spaces,45);
  assert.equal(RV_30_SPEC.maxLoad,16000);
  assert.equal(RV_30_SPEC.extraHeavyMaxLoad,19200);
  assert.equal(RV_30_SPEC.armorLocations,10);
  assert.equal(RV_30_SPEC.armorCost,35);
  assert.equal(RV_30_SPEC.armorWeight,17);

  assert.equal(COMMUNICATIONS_CENTER_SPEC.cost,2000);
  assert.equal(COMMUNICATIONS_CENTER_SPEC.weight,0);
  assert.equal(COMMUNICATIONS_CENTER_SPEC.spaces,0);
  assert.equal(COMMUNICATIONS_CENTER_SPEC.rangeMiles,25);
  assert.equal(COMMUNICATIONS_CENTER_SPEC.autoScrambleOutgoing,true);
  assert.equal(PRESETS.communicationsCenter.system.cost,2000);
  assert.equal(PRESETS.communicationsCenter.system.weight,0);
  assert.equal(PRESETS.communicationsCenter.system.spaces,0);

  const rv=evaluateStockDesign(STOCK_DESIGNS.overlandTourer);
  assert.equal(rv.valid,true);
  assert.equal(rv.spaces,45);
});

// --- pp. 3-5: Street scenery pure rules ---

test("street scenery pure rules match Sunday Drivers pp. 3-5 exact numbers",()=>{
  // Chain across street: D3, 1 pt/5 mph, breaks at 7 single or 14 cumulative, -10 mph on break
  const cSlow=chainCollision({speed:30}); // 6 pts < 7 -> stops
  assert.equal(cSlow.damage,6);assert.equal(cSlow.broken,false);assert.equal(cSlow.finalSpeed,0);assert.equal(cSlow.hazard,3);
  const cBreak=chainCollision({speed:35}); // 7 pts >= 7 -> breaks, -10 mph -> 25
  assert.equal(cBreak.damage,7);assert.equal(cBreak.broken,true);assert.equal(cBreak.finalSpeed,25);
  const cCumul=chainCollision({speed:20,priorDamage:10}); // 4 + 10 = 14 -> breaks
  assert.equal(cCumul.broken,true);assert.equal(cCumul.finalSpeed,10);
  // Post snap (3-6 pts) leaves chain intact on ground; lamp post adds D3 -> D6
  const cPost=chainCollision({speed:20,target:"post",postIsLampPost:true});
  assert.equal(cPost.damage,4);assert.equal(cPost.broken,false);assert.equal(cPost.postSnapped,true);
  assert.equal(cPost.chainIntactOnGround,true);assert.equal(cPost.finalSpeed,10);assert.equal(cPost.hazard,6);

  // Lamp post: D3, 1 pt/5 mph, yields at 3 single hit (15+ mph), -10 mph; -6 to hit non-hand weapon
  assert.deepEqual(lampPostCollision({speed:10}),{damage:2,vehicleDamage:2,knockedDown:false,hazard:3,finalSpeed:0,continues:false});
  assert.deepEqual(lampPostCollision({speed:15}),{damage:3,vehicleDamage:3,knockedDown:true,hazard:3,finalSpeed:5,continues:true});
  assert.deepEqual(lampPostWeaponHit({handWeapon:false,hit:true}),{toHitModifier:-6,destroyed:true});
  assert.deepEqual(lampPostWeaponHit({handWeapon:true,hit:true}),{toHitModifier:-6,destroyed:false});

  // Park tree & grass: D4, 20 DP cumulative, canopy smoke between ground and upper floors, grass +D1 / curb+grass +D2
  assert.equal(parkTreeCollision({damageGiven:12,priorDamage:0}).broken,false);
  assert.equal(parkTreeCollision({damageGiven:8,priorDamage:12}).broken,true);
  assert.equal(parkTreeCollision({damageGiven:8,priorDamage:12}).hazard,4);
  assert.equal(parkTreeCanopyEffect({fromFloor:0,toFloor:0}).actsAsSmoke,false);
  assert.equal(parkTreeCanopyEffect({fromFloor:0,toFloor:2}).actsAsSmoke,true);
  assert.equal(parkTreeCanopyEffect({fromFloor:3,toFloor:0}).actsAsSmoke,true);
  assert.equal(parkTreeCanopyEffect({fromFloor:2,toFloor:3}).actsAsSmoke,false);
  assert.equal(parkGrassManeuverPenalty({crossedCurb:false}),1);
  assert.equal(parkGrassManeuverPenalty({crossedCurb:true}),2);

  // Overhead walkway: 10 DP, collapse 1d6 center / 1d6-4 side / 1d6 under (ignores body armor), leaves rubble
  assert.equal(walkwayDamage({damage:6,priorDamage:0}).collapsed,false);
  const wFall=walkwayDamage({damage:4,priorDamage:6});
  assert.equal(wFall.collapsed,true);assert.equal(wFall.leavesRubble,true);
  assert.deepEqual(walkwayCollapseDamage({position:"center",roll:5}),{position:"center",damage:5,ignoresBodyArmor:false});
  assert.deepEqual(walkwayCollapseDamage({position:"side",roll:5}),{position:"side",damage:1,ignoresBodyArmor:false});
  assert.deepEqual(walkwayCollapseDamage({position:"side",roll:3}),{position:"side",damage:0,ignoresBodyArmor:false});
  assert.deepEqual(walkwayCollapseDamage({position:"under",roll:4}),{position:"under",damage:4,ignoresBodyArmor:true});

  // Building partitions: 3 pts or grenade breaches, never counts toward collapse
  assert.equal(partitionDamage({damage:2}).breached,false);
  assert.equal(partitionDamage({damage:3}).breached,true);
  assert.equal(partitionDamage({damage:0,grenade:true}).breached,true);
  assert.equal(partitionDamage({damage:5}).countsTowardCollapse,false);
});

test("resolveStreetScenery GM service persists cumulative scenery damage, vehicle speed and walkway collapse injuries",async()=>{
  const d=driver("Driver"),car=vehicle("Sedan",d);
  const pedCenter=driver("On Center"),pedUnder=driver("Under Walk");
  pedCenter.system.bodyArmor={value:3,max:3};
  pedUnder.system.bodyArmor={value:3,max:3};
  game.actors.push(d,car,pedCenter,pedUnder);
  await command("build",car);
  car.system.speed=30;
  token(car,100,100,0);
  await command("start",car,{participants:[car.uuid,pedCenter.uuid,pedUnder.uuid]});

  await assert.rejects(execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"chain"}},owner),/Only the GM/);
  await assert.rejects(execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"chain"}},gm),/Sunday Drivers/);

  allowSundayDrivers(true);
  // Chain holds on 30 mph (6 pts), stops car.
  queueRolls([2,2,2,2]);
  const c1=await execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"chain",sceneryId:"main-chain"}},gm);
  assert.match(c1,/chain holds \(6 pts, 6\/14 cumulative\)/);
  assert.equal(car.system.speed,0);

  // Second hit at 40 mph (8 pts -> 14 cumulative) breaks chain, car slows to 30 mph.
  car.system.speed=40;
  queueRolls([2,2,2,2]);
  const c2=await execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"chain",sceneryId:"main-chain"}},gm);
  assert.match(c2,/chain broken/);
  assert.equal(car.system.speed,30);

  // Already-broken chain short-circuits without altering speed or reapplying hazard.
  const c3=await execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"chain",sceneryId:"main-chain"}},gm);
  assert.match(c3,/already cleared/);
  assert.equal(car.system.speed,30);

  // Lamp-post collision where the D3 hazard triggers a crash that drops speed to 0 must NOT overwrite speed back to 5 mph.
  car.system.speed=15;
  car.system.handling=-6;
  queueRolls([6,6,6,6]); // control fail -> crash table severe roll/stop
  await execute({action:"resolveStreetScenery",actorUuid:car.uuid,payload:{sceneryKind:"lampPost",sceneryId:"post-crash"}},gm);
  assert.ok(Math.abs(car.system.speed)<=5,"crash speed loss is preserved rather than overwritten upward");

  // Bad walkway victim position is rejected BEFORE persisting collapse.
  await execute({action:"resolveStreetScenery",actorUuid:null,payload:{sceneryKind:"walkway",sceneryId:"skybridge",damage:6}},gm);
  await assert.rejects(execute({action:"resolveStreetScenery",actorUuid:null,payload:{sceneryKind:"walkway",sceneryId:"skybridge",damage:4,victims:[{actorUuid:pedCenter.uuid,position:"bogus"}]}},gm),/walkway victim position/);

  // Overhead walkway collapse: 6 pts + valid 4 pts -> collapses; pedCenter's body armor absorbs 2, pedUnder ignores body armor!
  queueRolls([2,2]);
  const wText=await execute({action:"resolveStreetScenery",actorUuid:null,payload:{sceneryKind:"walkway",sceneryId:"skybridge",damage:4,victims:[{actorUuid:pedCenter.uuid,position:"center"},{actorUuid:pedUnder.uuid,position:"under"}]}},gm);
  assert.match(wText,/collapsed.*leaving rubble/);
  assert.equal(pedCenter.system.bodyArmor.value,1);
  assert.equal(pedCenter.system.health.value,3);
  assert.equal(pedUnder.system.bodyArmor.value,3);
  assert.equal(pedUnder.system.health.value,1);

  // Partition breach by grenade
  const pText=await execute({action:"resolveStreetScenery",actorUuid:null,payload:{sceneryKind:"partition",sceneryId:"wall-a",grenade:true}},gm);
  assert.match(pText,/breached \(does not count toward building collapse\)/);
});
