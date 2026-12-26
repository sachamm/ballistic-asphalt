// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 89-90 and 46: the infrared sight, the two radar sets and infrared goggles
// (#27 step 10). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {IR_SIGHT_SOURCE,RADAR_SOURCE,SENSORS,SENSOR_KINDS,RADAR_RELIEF,workingSensors,vehicleSensors,sensedNight,radarSight,sensorTripPower} from "../module/rules/vehicle-sensors.mjs";
import {personalVision,visionConflict,visionFeatures} from "../module/rules/personal-vision.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const part=(key,extra={})=>({type:"component",system:{...structuredClone(PRESETS[key].system),location:"equipment",...extra}});
const plant=(value=8)=>({type:"component",system:{kind:"plant",location:"equipment",durability:{value,max:8}}});
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);

test("the infrared sight and the two radar sets as printed",()=>{
  assert.deepEqual([IR_SIGHT_SOURCE,RADAR_SOURCE],[{publication:BOOK,page:89},{publication:BOOK,page:90}]);
  const figures=key=>{const {kind,cost,weight,spaces}=PRESETS[key].system;return [kind,cost,weight,spaces,PRESETS[key].flags["ballistic-asphalt"].source.page];};
  assert.deepEqual(figures("irSight"),["irSight",4000,100,1,89]);
  assert.deepEqual(figures("radar"),["radar",2500,0,0,90]);
  assert.deepEqual(figures("longRadar"),["longRadar",10000,100,1,90]);
  assert.deepEqual(SENSOR_KINDS.map(kind=>[kind,SENSORS[kind].drain,SENSORS[kind].miles]),[["irSight",20,undefined],["radar",10,3],["longRadar",15,15]]);
  assert.equal(RADAR_RELIEF,1);
  for(const key of ["irSight","radar","longRadar"])assert.deepEqual(equipmentGateFor(key).readyActions,key==="irSight"?["passive"]:["passive","scanRadar"],key);
});

test("a sensor works while it is fitted, whole and powered",()=>{
  const items=[plant(),part("irSight"),part("radar")];
  assert.deepEqual(workingSensors(items),["irSight","radar"]);
  assert.deepEqual(vehicleSensors(items),{infrared:true,radar:true});
  assert.deepEqual(vehicleSensors([plant(),part("longRadar")]),{infrared:false,radar:true});
  assert.deepEqual(vehicleSensors([plant(0),part("irSight"),part("radar")]),{infrared:false,radar:false},"a dead power unit");
  assert.deepEqual(vehicleSensors([plant(),part("irSight",{location:"cargo"}),part("radar",{durability:{value:0,max:1}})]),{infrared:false,radar:false});
  assert.deepEqual(vehicleSensors([part("irSight")]),{infrared:false,radar:false},"no power unit");
});

test("the infrared sight takes away the night entry; radar takes one off bad sight and adds nothing in clear daylight",()=>{
  assert.deepEqual([sensedNight(-3,{infrared:true}),sensedNight(-3,{infrared:false}),sensedNight(-1,{infrared:true}),sensedNight(0,{infrared:true})],[0,-3,0,0]);
  assert.deepEqual([radarSight(-3,{radar:true}),radarSight(-2,{radar:true}),radarSight(-1,{radar:true}),radarSight(0,{radar:true}),radarSight(-3,{radar:false})],[-2,-1,0,0,-3]);
  assert.equal(radarSight(-3,undefined),-3);
});

test("a sensor left on for a trip draws power by the hour, rounded up",()=>{
  const items=[plant(),part("irSight"),part("radar")];
  assert.equal(sensorTripPower(items,["irSight"],1),20);
  assert.equal(sensorTripPower(items,["irSight","radar"],2),60);
  assert.equal(sensorTripPower(items,["radar"],0.25),3);
  assert.equal(sensorTripPower(items,[],5),0);
  assert.throws(()=>sensorTripPower(items,["longRadar"],1),/no working long-range radar/);
  assert.throws(()=>sensorTripPower(items,["sonar"],1),/sensors that stay on/);
  assert.throws(()=>sensorTripPower(items,["radar","radar"],1),/sensors that stay on/);
});

test("infrared goggles take away the wearer's night entry and go over the eyes like any goggles",()=>{
  const preset=PERSONAL_PRESETS.irGoggles;
  assert.deepEqual([preset.system.cost,preset.system.ge,preset.system.personalVision,preset.flags["ballistic-asphalt"].source],[750,1,"infrared",{publication:BOOK,page:46}]);
  assert.deepEqual(visionFeatures("infrared"),{mask:false,goggles:false,infrared:true,tinted:false});
  const worn=(id,profile,extra={})=>({id,system:{personal:true,personalVision:profile,wearMode:"worn",durability:{value:1,max:1},...extra}});
  const person=items=>({items,system:{bodyArmor:{value:0}}});
  assert.equal(personalVision(person([worn("a","infrared")]),{night:true}).night,0);
  assert.equal(personalVision(person([worn("a","infrared",{painted:true})]),{night:true}).night,-3,"painted over");
  assert.equal(personalVision(person([worn("a","goggles")]),{night:true}).night,-1);
  assert.equal(personalVision(person([worn("a","infrared")]),{night:false}).night,0);
  assert.equal(visionConflict(person([worn("a","goggles")]),worn("b","infrared")),true);
  assert.equal(visionConflict(person([worn("a","combined")]),worn("b","infrared")),true);
  assert.equal(visionConflict(person([worn("a","mask")]),worn("b","infrared")),false);
  assert.equal(visionConflict(person([worn("a","infrared")]),worn("b","goggles")),true);
});

async function range({night=true,weather="clear",fit=[]}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,0);canvas.scene=scene;
  for(const preset of fit)await command("preset",a,{preset});
  await command("build",a);
  await command("setFiringWeather",null,{weather});await command("setNightCombat",null,{enabled:night});await command("start");
  return {p,a,b,weapon,fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"})};
}

test("in play the sight and the radar change the entry for bad sight on the vehicle's shots",async()=>{
  for(const [fit,night,weather,expected] of [[[],true,"clear",-3],[["irSight"],true,"clear",0],[["radar"],true,"clear",-2],[["longRadar"],true,"clear",-2],[["irSight"],true,"heavyRain",-3],
    [["irSight","radar"],true,"heavyRain",-2],[["irSight"],true,"rain",-2],[["radar"],false,"rain",-1],[["radar"],false,"clear",0],[["irSight","radar"],true,"clear",0]]) {
    resetGameplay();const f=await range({fit,night,weather});
    assert.equal(modifiers(await f.fire()).visibility,expected,`${fit.join("+")||"none"}, night ${night}, ${weather}`);
  }
});

test("in play a sensor stops with the power unit",async()=>{
  const f=await range({fit:["irSight"]});
  f.a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  assert.equal(modifiers(await f.fire()).visibility,-3);
});

test("in play a trip with a sensor on uses more charge, and only a working sensor can be left on",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("preset",a,{preset:"irSight"});await command("preset",a,{preset:"radar"});
  await command("build",a);
  const full=a.system.power.max,top=a.system.topSpeed;
  // 100 miles at half the top speed: half a full charge to drive it, and 30 units an hour for the two sensors.
  const plain=Math.ceil(full/2),hours=100/(top/2),extra=Math.ceil(30*hours-1e-9);
  await command("service",a,{operation:"trip",miles:100,speed:top/2,sensors:["irSight","radar"]});
  assert.equal(a.system.power.value,full-plain-extra);
  assert.ok(a.system.service.log.at(-1).target.includes(`(${extra} for infrared sight, radar)`));
  // Too far with the sensors on: the range given counts them. A bad speed or a bad list is reported as such.
  const now=a.system.power.value,far=Math.floor(now/(full*0.5/100+30/(top/2))+1e-9);
  await assert.rejects(command("service",a,{operation:"trip",miles:far+5,speed:top/2,sensors:["irSight","radar"]}),error=>error.message.includes(`about ${far} miles at ${top/2} mph with those sensors on`));
  await assert.rejects(command("service",a,{operation:"trip",miles:10,speed:0,sensors:["radar"]}),/Speed/);
  await assert.rejects(command("service",a,{operation:"trip",miles:10,speed:top,sensors:{radar:true}}),/sensors that stay on/);
  assert.equal(a.system.power.value,now);
  await assert.rejects(command("service",a,{operation:"trip",miles:1,speed:top,sensors:["longRadar"]}),/no working long-range radar/);
  const left=a.system.power.value;
  await command("service",a,{operation:"trip",miles:1,speed:top});
  assert.equal(a.system.power.value,left-Math.ceil(full/100),"no sensor on, no extra use");
  void saved;
});

test("in play radar helps the grenade launcher as it does an aimed shot",async()=>{
  allow();
  const {encounter}=await import("../module/services/gameplay.mjs");
  const p=driver("Gunner"),car=vehicle("Car",p);game.actors.push(p,car);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);
  const launcher=car.items.find(item=>item.system.kind==="grenadeLauncher");
  token(car,0,500,0);canvas.scene=scene;
  await command("preset",car,{preset:"radar"});
  await command("loadGrenadeLauncher",car,{itemId:launcher.id,rounds:["fragmentation"]});await command("build",car);
  await command("setNightCombat",null,{enabled:true});await command("start");
  await command("fireGrenadeLauncher",car,{itemId:launcher.id,x:0.25,y:2});
  assert.equal(encounter().grenades.at(-1).modifiers.visibility,-2);
});
