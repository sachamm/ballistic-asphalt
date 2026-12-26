// SPDX-License-Identifier: GPL-3.0-only
// Magnetic needle gun (Compendium, second edition, 1990, p. 76; issue #27). Numbers were read from the page image.
// The fixture's die always shows 3; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {NEEDLE_GUN_SOURCE,NEEDLE_GUN_DRAW,shotDraw,powerCredit,powerNeeded,powerShort,weaponPower,powerDrain,powerDrainUpdate,drawRefusal} from "../module/rules/shot-draw.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {loadableRounds,catalogueKey} from "../module/rules/mixed-loads.mjs";
import {ITEM_STAT_FIELDS,LIVE_VEHICLE_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey,sourceOf,presetAllowed,allowedPublications} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const plant=(value=1)=>({type:"component",system:{kind:"plant",location:"equipment",durability:{value,max:1}}});

test("the page's numbers: to hit 6, 3 dice, 3 DP, $10,000, 300 lb, 2 spaces, 10 rounds at $50 and 10 lb",()=>{
  const preset=PRESETS.needleGun,data=preset.system;
  assert.deepEqual(NEEDLE_GUN_SOURCE,{publication:BOOK,page:76});
  assert.deepEqual(sourceOf(preset),NEEDLE_GUN_SOURCE);
  assert.deepEqual([preset.type,data.kind,data.toHit,data.damage,data.durability,data.cost,data.weight,data.spaces,data.ammunition,data.ammoCost,data.ammoWeight,data.areaEffect,data.burst??false],
    ["weapon","projectile",6,"3d6",{value:3,max:3},10000,300,2,{value:10,max:10},50,10,true,false]);
  // The page's loaded totals.
  assert.deepEqual([data.cost+10*data.ammoCost,data.weight+10*data.ammoWeight],[10500,400]);
  assert.deepEqual([data.shotDraw,NEEDLE_GUN_DRAW,data.energyCost??0],[0.5,0.5,0]);
  assert.equal(presetAllowed(preset,allowedPublications({})),false,"sold only where the Compendium is allowed");
  assert.equal(ITEM_STAT_FIELDS.includes("shotDraw"),true);
  // It is the only weapon that draws power with a round, and a weapon type of its own with one kind of round.
  assert.deepEqual(Object.keys(PRESETS).filter(key=>shotDraw(PRESETS[key].system)>0),["needleGun"]);
  assert.equal(catalogueKey(data),"needleGun");
  assert.deepEqual(loadableRounds(data),[]);
  assert.notEqual(weaponType(data),weaponType({...data,shotDraw:0}));
});

test("a whole unit leaves the store for the first half, and the other half is kept for the next draw",()=>{
  assert.deepEqual([shotDraw({}),shotDraw({shotDraw:0.5}),shotDraw({shotDraw:-1}),shotDraw({shotDraw:"1"}),shotDraw({kind:"laser",shotDraw:0.5})],[0,0.5,0,0,0]);
  assert.deepEqual([powerCredit({}),powerCredit({powerCredit:0.5}),powerCredit({powerCredit:3})],[0,0.5,0]);
  assert.deepEqual(powerDrain({power:{value:10}},0.5),{value:9,credit:0.5});
  assert.deepEqual(powerDrain({power:{value:9},powerCredit:0.5},0.5),{value:9,credit:0});
  // A beam's whole units leave the half in hand alone.
  assert.deepEqual(powerDrain({power:{value:10},powerCredit:0.5},2),{value:8,credit:0.5});
  // A beam and a needle gun together, and three needle guns together.
  assert.deepEqual(powerDrain({power:{value:10}},2.5),{value:7,credit:0.5});
  assert.deepEqual(powerDrain({power:{value:10},powerCredit:0.5},2.5),{value:8,credit:0});
  assert.deepEqual(powerDrain({power:{value:10}},1.5),{value:8,credit:0.5});
  assert.deepEqual(powerDrainUpdate({power:{value:10}},0),{});
  assert.deepEqual(powerDrainUpdate({power:{value:10}},0.5),{"system.power.value":9,"system.powerCredit":0.5});
  assert.deepEqual([powerNeeded({power:{value:3}},0.5),powerNeeded({power:{value:3},powerCredit:0.5},0.5),powerNeeded({power:{value:3},powerCredit:0.5},2),powerNeeded({power:{value:3},powerCredit:0.5},1)],[1,0,2,1]);
  // The half in hand is one more shot with an empty store; a beam still needs its whole units.
  assert.deepEqual([powerShort({power:{value:0},powerCredit:0.5},0.5),powerShort({power:{value:0}},0.5),powerShort({power:{value:2},powerCredit:0.5},2),powerShort({power:{value:2}},2.5),powerShort({power:{value:2},powerCredit:0.5},2.5),powerShort({power:{value:0}},0)],[false,true,false,true,false,false]);
  assert.deepEqual([weaponPower(PRESETS.needleGun.system),weaponPower(PRESETS.laser.system),weaponPower(PRESETS.gun.system)],[0.5,2,0]);
  assert.equal(LIVE_VEHICLE_FIELDS.includes("powerCredit"),true,"a player cannot type the half unit back");
});

test("a drawing weapon needs a working supply with at least its draw left",()=>{
  const data=PRESETS.needleGun.system;
  assert.equal(drawRefusal([],{power:{value:0}},PRESETS.gun.system),null,"other weapons draw nothing");
  assert.equal(drawRefusal([plant()],{power:{value:1}},data),null);
  assert.match(drawRefusal([plant(0)],{power:{value:9}},data)[0],/no working supply/);
  assert.match(drawRefusal([],{power:{value:9}},data)[0],/no working supply/);
  assert.match(drawRefusal([plant()],{power:{value:0}},data)[0],/half a power unit a shot; the vehicle has too little power left/);
  // The half in hand is one more shot even with an empty store; none after it.
  assert.equal(drawRefusal([plant()],{power:{value:0},powerCredit:0.5},data),null);
  assert.match(drawRefusal([plant()],{power:{value:0}},data)[0],/too little power/);
  // A volley's other draws count.
  assert.match(drawRefusal([plant()],{power:{value:2}},data,2)[0],/too little power/);
});

async function duel() {
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Needle car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("preset",a,{preset:"needleGun"});const needle=a.items.at(-1);
  await command("build",a);
  await command("start");
  return {p,a,b,needle,target,shot:(item=needle)=>command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20})};
}

test("in play every shot spends a round and half a power unit",async()=>{
  const f=await duel(),power=f.a.system.power.value;
  assert.match(await f.shot(),/: hit; .*\b9 damage queued/);
  assert.deepEqual([f.needle.system.ammunition.value,f.a.system.power.value,f.a.system.powerCredit],[9,power-1,0.5]);
  await phases(5);
  await f.shot();
  assert.deepEqual([f.needle.system.ammunition.value,f.a.system.power.value,f.a.system.powerCredit],[8,power-1,0]);
  await phases(5);
  await f.shot();
  assert.deepEqual([f.needle.system.ammunition.value,f.a.system.power.value,f.a.system.powerCredit],[7,power-2,0.5]);
});

test("in play it cannot fire without power or without a working supply, and spends nothing when refused",async()=>{
  const f=await duel();
  f.a.system.power.value=0;
  await assert.rejects(f.shot(),/too little power left/);
  assert.deepEqual([f.needle.system.ammunition.value,f.a.system.power.value,f.a.system.powerCredit??0],[10,0,0]);
  // The last unit is two shots.
  f.a.system.power.value=1;
  await f.shot();await phases(5);
  assert.deepEqual([f.a.system.power.value,f.a.system.powerCredit],[0,0.5]);
  await f.shot();await phases(5);
  assert.deepEqual([f.needle.system.ammunition.value,f.a.system.power.value,f.a.system.powerCredit],[8,0,0]);
  await assert.rejects(f.shot(),/too little power left/);
  f.a.system.power.value=50;
  const unit=f.a.items.find(item=>item.system.kind==="plant");
  assert.ok(unit,"the built car has a power unit");
  unit.system.durability.value=0;
  await assert.rejects(f.shot(),/no working supply/);
  assert.equal(f.needle.system.ammunition.value,8);
});

test("in play an empty needle gun does not fire however much power there is",async()=>{
  const f=await duel(),power=f.a.system.power.value;
  f.needle.system.ammunition.value=0;
  await assert.rejects(f.shot(),/empty|ammunition|magazine/i);
  assert.deepEqual([f.a.system.power.value,f.a.system.powerCredit??0],[power,0]);
});

test("a recharge fills the store and leaves no half unit in hand",async()=>{
  const f=await duel();
  await f.shot();
  assert.equal(f.a.system.powerCredit,0.5);
  await phases(1);
  await command("end");
  f.a.system.service={funds:5000,minutes:0,log:[],salvaged:[]};
  await command("service",f.a,{operation:"recharge"});
  assert.deepEqual([f.a.system.power.value,f.a.system.powerCredit],[f.a.system.power.max,0]);
});

test("an area sweep spends one round and half a power unit, and is refused without power",async()=>{
  allow();
  const p=driver("Gunner"),w1=driver("Walker A"),w2=driver("Walker B"),a=vehicle("Needle car",p);
  for(const walker of [w1,w2]){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:40,max:40};}
  game.actors.push(p,w1,w2,a);
  token(a,0,500,0);const t1=token(w1,0,200,0),t2=token(w2,40,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"needleGun"});const needle=a.items.at(-1);
  await command("build",a);await command("start");
  const sweep=()=>command("areaSweep",a,{itemId:needle.id,person:p.id,targetUuids:[t1.uuid,t2.uuid],modifier:20});
  const power=a.system.power.value;
  await sweep();
  assert.deepEqual([needle.system.ammunition.value,a.system.power.value,a.system.powerCredit],[9,power-1,0.5]);
  await phases(5);
  await sweep();
  assert.deepEqual([needle.system.ammunition.value,a.system.power.value,a.system.powerCredit],[8,power-1,0]);
  await phases(5);
  a.system.power.value=0;
  await assert.rejects(sweep(),/too little power left/);
  assert.equal(needle.system.ammunition.value,8);
});
