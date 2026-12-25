// SPDX-License-Identifier: GPL-3.0-only
// Height in attacks (Classic pp. 37, 58): -1 per ten feet to a higher target,
// and the elevation limit that only universal turrets and hand weapons escape.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {aimHeight,heightModifier} from "../module/rules/turrets.mjs";
import {resetGameplay,driver,vehicle,token,command,phases,saved,scene,gun} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

test("a higher target costs -1 for every full ten feet; level or lower fire costs nothing",()=>{
  assert.deepEqual([-40,-10,0,9.5,10,19,20,35].map(heightModifier),[0,0,0,0,-1,-1,-2,-3]);
  for(const bad of [NaN,Infinity,"10",undefined])assert.throws(()=>heightModifier(bad),/number of feet/);
});

test("the elevation limit is measured from the firer: farther away than the target is high",()=>{
  // Two inches are thirty feet.
  assert.match(aimHeight({targetFeet:30,rangeInches:2,mount:"front"}).refusal,/elevation limit/);
  assert.deepEqual(aimHeight({targetFeet:30,rangeInches:2.1,mount:"front"}),{modifier:-3,refusal:""});
  assert.deepEqual(aimHeight({firerFeet:20,targetFeet:40,rangeInches:0.5,mount:"front"}),{modifier:-2,refusal:""});
  assert.match(aimHeight({firerFeet:20,targetFeet:50,rangeInches:2,mount:"turret"}).refusal,/elevation limit/);
  assert.equal(aimHeight({targetFeet:90,rangeInches:0,mount:"turret",universalTurret:true}).refusal,"");
  assert.equal(aimHeight({targetFeet:90,rangeInches:0,handWeapon:true}).refusal,"");
  assert.deepEqual(aimHeight({firerFeet:90,targetFeet:0,rangeInches:0,mount:"front"}),{modifier:0,refusal:""});
});

const heightOf=report=>Number(/"height":(-?\d+)/.exec(report)?.[1]??0);

// The firing car's counter is centred four inches (sixty feet) from the target's.
async function range({elevation=0,firerElevation=0,turret="",presets=[]}={}) {
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Firer",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  if(turret)await command("preset",a,{preset:turret});
  await gun(a);const weapon=a.items.at(-1);if(turret)weapon.system.mount="turret";
  for(const preset of presets)await command("preset",a,{preset});
  const source=token(a,0,400,0),target=token(b,0,0,180);source.elevation=firerElevation;target.elevation=elevation;canvas.scene=scene;
  return {p,q,a,b,weapon,source,target,fire:(extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0,...extra})};
}

test("a mounted weapon takes the height penalty upward and none downward",async()=>{
  const up=await range({elevation:35});await command("start");
  assert.equal(heightOf(await up.fire()),-3);
  resetGameplay();
  const down=await range({firerElevation:35});await command("start");
  assert.doesNotMatch(await down.fire(),/"height"/);
});

test("an ordinary mount or turret is refused a target as high as it is far, before anything is spent",async()=>{
  for(const turret of ["","turret1"]) {
    resetGameplay();
    const {p,weapon,fire}=await range({elevation:60,turret});await command("start");
    const rounds=weapon.system.ammunition.value;
    await assert.rejects(fire(),/elevation limit/);
    assert.equal(weapon.system.ammunition.value,rounds);assert.equal(p.system.lastFired,"");assert.equal(saved.pending.length,0);
  }
});

test("a universal turret reaches the same target at the height penalty",async()=>{
  const {weapon,fire}=await range({elevation:60,turret:"universalTurret1"});await command("start");
  const rounds=weapon.system.ammunition.value,report=await fire();
  assert.equal(heightOf(report),-6);assert.equal(weapon.system.ammunition.value,rounds-1);
});

test("a body weapon on a car with a universal turret keeps the ordinary limit",async()=>{
  const {weapon,fire}=await range({elevation:60,turret:"universalTurret1"});weapon.system.mount="front";await command("start");
  await assert.rejects(fire(),/elevation limit/);
});

test("an automatic weapon spends its shot on a target too steep to reach",async()=>{
  const {weapon}=await range({elevation:60});await command("start");weapon.system.automatic=true;
  const rounds=weapon.system.ammunition.value,report=await phases(5);
  assert.match(report,/unaimed shot spent;[^.]*elevation limit/);
  assert.equal(weapon.system.ammunition.value,rounds-1);
});

test("a hand weapon has no elevation limit but takes the height penalty",async()=>{
  const p=driver("Walker"),q=driver("Target driver"),b=vehicle("Target",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);target.elevation=70;canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);await command("start");
  assert.equal(heightOf(await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:0})),-7);
});

test("a tripod's vehicular weapon keeps the elevation limit",async()=>{
  const p=driver("Tripod gunner"),q=driver("Target driver"),b=vehicle("Target",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);target.elevation=70;canvas.scene=scene;
  await command("setupTripod",p,{preset:"gun"});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});await command("start");
  const tripod=p.items.at(-1),fire=()=>command("fireTripod",p,{itemId:tripod.id,targetUuid:target.uuid,modifier:10}),rounds=tripod.system.ammunition.value;
  await assert.rejects(fire(),/elevation limit/);assert.equal(tripod.system.ammunition.value,rounds);
  target.elevation=20;
  assert.equal(heightOf(await fire()),-2);
});

test("an area sweep applies height to each pedestrian and refuses one out of reach",async()=>{
  const rolls=async elevation=>{
    resetGameplay();
    const p=driver("Sweeper"),low=driver("Low"),high=driver("High"),car=vehicle("Car",p);
    for(const person of [low,high]){person.system.pedestrian={pace:"stationary"};person.system.bodyArmor={value:20,max:20};}
    game.actors.push(p,low,high,car);await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun)]);const weapon=car.items.at(-1);
    token(car,0,500,0);const targets=[token(low,0,200,0),token(high,30,200,0)];targets[1].elevation=elevation;canvas.scene=scene;await command("start");
    return command("areaSweep",car,{itemId:weapon.id,targetUuids:targets.map(target=>target.uuid),modifier:4});
  };
  // Dice are all 3s: 6, +4, -3 pedestrian and +2 stationary make 9 against 7; -3 for height misses.
  assert.match(await rolls(0),/2\/2 hits/);
  assert.match(await rolls(30),/1\/2 hits/);
  await assert.rejects(rolls(90),/elevation limit/);
});

test("a searchlight takes the height penalty and has no elevation limit",async()=>{
  const {p,a,target}=await range({elevation:60,presets:["searchlight"]});const lamp=a.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");
  assert.equal(heightOf(await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid})),-6);
});
