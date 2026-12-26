// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 25, 27-28: pedestrians in the line of fire, weather, and oil or gravel under the firer.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,gun,command,roadDrawing,resetGameplay,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {firstBlocking,sightInWeather,firingWeather,firingSurfaceModifier} from "../module/rules/shot-conditions.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

beforeEach(resetGameplay);
const modifiers=report=>JSON.parse(report.match(/modifiers (\{[^}]*\})/)[1]);
const walker=(name,x,y)=>{const p=driver(name);p.system.onFoot=true;p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:20,max:20};game.actors.push(p);return {actor:p,token:token(p,x,y,0)};};
// The gunner's car faces up at a car 4 inches away; one inch is 100 pixels.
async function range({setup=()=>{}}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),source=token(a,400,1200,0),target=token(b,400,800,0);canvas.scene=scene;
  const f={p,q,a,b,weapon,source,target};await setup(f);await command("start");
  return {...f,fire:(extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear",...extra})};
}

test("bad sight counts once, as the worse of night and weather",()=>{
  assert.deepEqual([[0,"clear"],[0,"rain"],[0,"heavyRain"],[-3,"rain"],[-3,"heavyRain"],[-1,"rain"]].map(entry=>sightInWeather(...entry)),[0,-2,-3,-3,-3,-2]);
  assert.equal(firingWeather(undefined),"clear");assert.throws(()=>firingWeather("snow"),/weather for firing/);
});

test("oil or gravel under the firer costs one, once, and nothing in the air",()=>{
  assert.deepEqual([{},{oil:true},{gravel:true},{gravel:true,oil:true},{oil:true,airborne:true}].map(firingSurfaceModifier),[0,-1,-1,-1,0]);
});

test("a pedestrian blocks between the two counters, not within either",()=>{
  const ray={x:0,y:10,rotation:0},car=y=>({pose:{x:0,y,rotation:0},length:1,width:0.5}),foot=(y,x=0)=>({pose:{x,y,rotation:0},length:0.25,width:0.25,pedestrian:true});
  const blocks=counter=>firstBlocking({ray,range:5,counters:[counter],source:car(10),target:car(5)})===counter;
  assert.ok(blocks(foot(8)));assert.ok(blocks(foot(9.375)),"touching the firer's front");assert.ok(blocks(foot(5.625)),"touching the target");
  assert.ok(!blocks(foot(8,0.2)),"beside the line");assert.ok(!blocks(foot(5.3)),"on the target's counter");assert.ok(!blocks(foot(4)),"behind the target");
  assert.ok(!blocks(foot(9.8)),"on the firer's counter");assert.ok(!blocks(foot(10)),"at the firer's own center");
  assert.ok(blocks({...car(8),pedestrian:false}));
});

test("a participating pedestrian in the way stops a vehicle's shot before anything is spent",async()=>{
  let foot;const f=await range({setup:()=>{foot=walker("Bystander",400,1100);}});
  // Halfway, or half in front of the gun, the car still shows past them (Classic p. 25: any part of the target).
  assert.match(await f.fire(),/→ Target/);f.weapon.system.lastFired="";f.p.system.lastFired="";saved.pending=[];
  f.weapon.system.ammunition.value=20;foot.token.x=412.5;foot.token.y=1170;
  await assert.rejects(f.fire(),/Bystander blocks the firing line/);assert.equal(f.weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
  foot.token.x+=100;assert.match(await f.fire(),/→ Target/);
});

test("someone not on foot in the encounter blocks nothing",async()=>{
  const f=await range({setup:()=>{walker("Seated",400,1000).actor.system.onFoot=false;}});
  assert.match(await f.fire(),/→ Target/);
});

for(const [name,setup,fire] of [
  ["hand weapon",p=>command("setupPersonal",p,{preset:"antiVehicleRifle"}),"personalAttack"],
  ["tripod weapon",async p=>{await command("setupTripod",p,{preset:"gun"});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});},"fireTripod"]
])test(`a pedestrian also blocks a ${name}, and rain makes it harder`,async()=>{
  const p=driver("Walker"),q=driver("Target driver"),b=vehicle("Target",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;const foot=walker("Bystander",0,300);
  await setup(p);const weapon=p.items.at(-1);await command("setFiringWeather",null,{weather:"rain"});await command("start");
  const shoot=()=>command(fire,p,{itemId:weapon.id,targetUuid:target.uuid,modifier:0}),rounds=weapon.system.ammunition.value;
  await assert.rejects(shoot(),/Bystander blocks the firing line/);assert.equal(weapon.system.ammunition.value,rounds);
  foot.token.x+=100;assert.equal(modifiers(await shoot()).visibility,-2);
});

test("a sweep's targets don't shield one another, but someone else in front does",async()=>{
  const p=driver("Sweeper"),car=vehicle("Car",p);game.actors.push(p,car);await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun)]);
  token(car,0,500,0);const targets=[walker("Near",0,230),walker("Far",0,200)],other=walker("Other",0,350);canvas.scene=scene;await command("start");
  const weapon=car.items.at(-1),sweep=()=>command("areaSweep",car,{itemId:weapon.id,targetUuids:targets.map(entry=>entry.token.uuid),modifier:4});
  await assert.rejects(sweep(),/Other blocks the firing line/);
  other.token.x+=100;assert.match(await sweep(),/area sweep/);
});

test("only the GM sets the weather for firing; it survives the start and applies with night only as the worse one",async()=>{
  await assert.rejects(execute({action:"setFiringWeather",payload:{phase:phaseKey(encounter()),weather:"rain"}},owner),/Only the GM/);
  await assert.rejects(command("setFiringWeather",null,{weather:"fog"}),/weather for firing/);
  for(const [weather,night,expected] of [["clear",false,0],["rain",false,-2],["heavyRain",false,-3],["rain",true,-3],["heavyRain",true,-3]]) {
    resetGameplay();const f=await range({setup:async()=>{await command("setFiringWeather",null,{weather});await command("setNightCombat",null,{enabled:night});}});
    assert.equal(saved.firingWeather,weather);assert.equal(modifiers(await f.fire()).visibility,expected,`${weather}, night ${night}`);
  }
});

test("a searchlight lifts the night's penalty but not the rain's",async()=>{
  const f=await range({setup:async f=>{await f.a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.searchlight)]);await command("setNightCombat",null,{enabled:true});await command("setFiringWeather",null,{weather:"rain"});}});
  const lamp=f.a.items.at(-1);Object.assign(lamp.system,{searchlight:{...(lamp.system.searchlight??{})}});
  const spotter=driver("Spotter");game.actors.push(spotter);f.a.system.crew.push({actorId:spotter.id,name:"Spotter",role:"gunner"});
  assert.match(await command("operateSearchlight",f.a,{itemId:lamp.id,mode:"track",person:spotter.id,targetUuid:f.target.uuid,modifier:10}),/track/i);
  assert.equal(modifiers(await f.fire()).visibility,-2);
});

test("a car on gravel or in oil fires at -1; dry road and open country cost nothing",async()=>{
  const oil=()=>roadDrawing({x:375,y:1175,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"oil",created:1,checked:[]}}}});
  for(const [setup,expected] of [[()=>{},undefined],[f=>{f.a.system.conditions={surface:"gravel",weather:"dry",bank:"flat"};},-1],[f=>{f.a.system.conditions={surface:"offroad",weather:"dry",bank:"flat"};},undefined],[oil,-1]]) {
    resetGameplay();const f=await range({setup});assert.equal(modifiers(await f.fire()).surface,expected);
  }
});

test("a launcher and a hand weapon fired from a car on gravel are at -1 too, and rain reaches a grenade",async()=>{
  for(const [surface,expected] of [["paved",undefined],["gravel",-1]]) {
    resetGameplay();
    const p=driver("Gunner"),car=vehicle("Launcher car",p);game.actors.push(p,car);await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);const launcher=car.items.at(-1);
    token(car,0,500,0);canvas.scene=scene;car.system.conditions={surface,weather:"dry",bank:"flat"};
    await command("setFiringWeather",null,{weather:"rain"});await command("loadGrenadeLauncher",car,{itemId:launcher.id,rounds:["smoke:impact"]});await command("start");
    await command("fireGrenadeLauncher",car,{itemId:launcher.id,x:0.25,y:2});
    assert.equal(saved.grenades[0].modifiers.surface,expected);assert.equal(saved.grenades[0].modifiers.visibility,-2);
    resetGameplay();
    const d=driver("Driver"),rider=driver("Passenger"),a=vehicle("Car",d);rider.system.onFoot=false;rider.system.seatedVehicle=a.uuid;a.system.crew.push({actorId:rider.id,role:"passenger"});
    game.actors.push(d,rider,a);token(a,400,400,0);const target=walker("Foot target",0,400);a.system.conditions={surface,weather:"dry",bank:"flat"};canvas.scene=scene;
    await command("setupPersonal",rider,{preset:"rifle"});await command("start");
    assert.equal(modifiers(await command("personalAttack",rider,{itemId:rider.items[0].id,targetUuid:target.token.uuid,firingSide:"left"})).surface,expected);
  }
});
