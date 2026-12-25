// SPDX-License-Identifier: GPL-3.0-only
// Issue #13: drowning out (Classic p. 24). Sacha, 2026-12-23: a drowned state on the power unit, not damage; no
// power while drowned; 1d6 hours rolled on leaving the deep water and saved with the dry-out world time; cleared by
// the world clock (updateWorldTime, active GM) or by the GM at any time; back in deep water resets it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {DRY,drownedState,drownedRecord,dryingRecord,dryingDue,drownedText,plantDrowned} from "../module/rules/drowning.mjs";
import {installedWorking} from "../module/rules/equipment.mjs";
import {phaseKey,registerGameplay,resolveGmQuery,usesGmQuery} from "../module/services/gameplay.mjs";
import {dryOutPlants,settleDrowningOutside} from "../module/services/drowning.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,gm,hooks,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(()=>{resetGameplay();game.time={worldTime:1000};});

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  scene.regions.push(region);return region;
}
// The car's counter covers y 5.0-6.0 in (100 px to the inch); it moves towards smaller y.
const AROUND=rect(0,300,400,400),AHEAD=rect(0,300,400,180);
async function builtCar(speed=20) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("build",car);car.system.handling=10;await command("start");
  return {car,counter};
}
const plantOf=car=>car.items.find(item=>item.system.kind==="plant");
async function endTurn(car) {
  let report="";
  for(let phase=1;phase<=5;phase++){await command("skipMovement",car);report=await command("next");}
  return report;
}

test("the drowned record: wet in the water, drying with a dry-out time after it, and nothing else counts",()=>{
  assert.equal(drownedState(undefined),null);assert.equal(drownedState({drowned:{...DRY}}),null);
  assert.deepEqual(drownedState({drowned:drownedRecord("e:1")}),{wet:true,stamp:"e:1"});
  const drying=dryingRecord({worldTime:1000,hours:4,stamp:"e:2"});
  assert.deepEqual(drying,{wet:false,hours:4,dryAt:1000+4*3600,stamp:"e:2"});
  assert.equal(dryingRecord({worldTime:0,hours:2,secondsPerHour:100,stamp:"x"}).dryAt,200);
  assert.throws(()=>dryingRecord({worldTime:0,hours:7,stamp:"x"}),RangeError);
  assert.throws(()=>dryingRecord({worldTime:Number.NaN,hours:1,stamp:"x"}),RangeError);
  assert.equal(dryingDue({drowned:drying},drying.dryAt-1),false);assert.equal(dryingDue({drowned:drying},drying.dryAt),true);
  assert.equal(dryingDue({drowned:drownedRecord("e")},1e12),false,"a unit still in the water never dries");
  assert.match(drownedText({drowned:drownedRecord("e")}),/^drowned \(in deep water/);
  assert.match(drownedText({drowned:drying},1000+3600),/4 h rolled, 3 h left/);
  assert.equal(drownedText({drowned:{...DRY}}),"");
});

test("a drowned power unit is undamaged but is not a working unit for any power check",()=>{
  const plant={system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10},drowned:drownedRecord("e")}};
  assert.equal(plantDrowned(plant),true);
  assert.equal(installedWorking([plant],"plant"),false);
  assert.equal(installedWorking([{...plant,system:{...plant.system,drowned:{...DRY}}}],"plant"),true);
  assert.equal(plantDrowned({system:{kind:"radio",drowned:drownedRecord("e")}}),false,"only power units drown");
});

test("ending a turn in water past the depth limit drowns the power unit without damaging it, and acceleration is refused",async()=>{
  const {car}=await builtCar(20);
  terrainRegion("River",{kind:"water",depthFeet:2},[AROUND]);
  const report=await endTurn(car);
  assert.match(report,/Car, River: 2 ft of water is past its depth limit; it drowns out, so no water speed loss is applied/);
  assert.match(report,/Car: the power unit is drowned \(not damaged\); no power until it dries out/);
  const plant=plantOf(car);
  assert.equal(plant.system.drowned.wet,true);assert.deepEqual(plant.system.durability,{value:10,max:10});
  assert.equal(car.system.speed,20,"drowned after this turn's speed step");
  await assert.rejects(command("speed",car,{speed:25}),/Acceleration requires a running operational power unit/);
  // A second turn in the water neither repeats the report nor changes the record.
  const again=await endTurn(car);
  assert.doesNotMatch(again,/power unit is drowned/);assert.equal(plantOf(car).system.drowned.wet,true);
  assert.equal(car.system.speed,15,"a drowned unit gives no drive, so the vehicle loses 5 mph a turn as with the engine out");
});

test("a move stopped by deep water drowns the power unit at once",async()=>{
  const {car,counter}=await builtCar(20);
  terrainRegion("Lake",{kind:"water",depthFeet:2},[AHEAD]);
  const report=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/Lake \(water\): 2 ft exceeds the 1.5 ft limit; the vehicle drowns out/);
  assert.match(report,/the power unit is drowned \(not damaged\)/);
  assert.equal(plantOf(car).system.drowned.wet,true);
  // The stop leaves the counter in the water, so the turn's end keeps it drowned and rolls no drying time.
  const end=await endTurn(car);
  assert.doesNotMatch(end,/dries out/);assert.equal(plantOf(car).system.drowned.wet,true);
});

test("leaving the deep water rolls 1d6 hours and saves them with the dry-out world time in one write, once",async()=>{
  const {car}=await builtCar(20);
  const river=terrainRegion("River",{kind:"water",depthFeet:2},[AROUND]);
  await endTurn(car);
  scene.regions.splice(scene.regions.indexOf(river),1);
  game.time.worldTime=5000;
  const plant=plantOf(car),writes=[],update=plant.update.bind(plant);
  plant.update=async change=>{writes.push(structuredClone(change));return update(change);};
  const report=await endTurn(car);
  // The fixture's 1d6 rolls 3.
  assert.match(report,/Car: out of the deep water; the power unit dries out in 3 hours \(1d6\) of world time/);
  assert.deepEqual(writes,[{"system.drowned":{wet:false,hours:3,dryAt:5000+3*3600,stamp:`${saved.id}:2`}}]);
  assert.equal(plantDrowned(plant),true,"still drowned while it dries");
  await assert.rejects(command("speed",car,{speed:25}),/Acceleration requires/);
  await endTurn(car);
  assert.equal(writes.length,1,"a later turn out of the water rolls nothing more");
});

test("the world clock reaching the dry-out time clears the state on the active GM only",async()=>{
  const {car}=await builtCar(20);
  plantOf(car).system.drowned=dryingRecord({worldTime:0,hours:2,stamp:"e:1"});
  globalThis.ChatMessage={created:[],create:async data=>{ChatMessage.created.push(data);return data;}};
  registerGameplay();
  game.user=owner;game.time.worldTime=7200;hooks.updateWorldTime(7200);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plantDrowned(plantOf(car)),true,"only the active GM clears it");
  game.user=gm;game.time.worldTime=7199;hooks.updateWorldTime(7199);
  for(let i=0;i<20;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plantDrowned(plantOf(car)),true,"not before its time");
  game.time.worldTime=7200;hooks.updateWorldTime(7200);
  for(let i=0;i<20;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plantDrowned(plantOf(car)),false);
  assert.match(ChatMessage.created.at(-1).content,/Car: the power unit has dried out and works again\./);
  assert.match(await command("speed",car,{speed:25}),/Car: speed 25 mph/);
});

test("without a world clock that moves, the unit stays drowned until the GM clears it",async()=>{
  const {car}=await builtCar(20);
  plantOf(car).system.drowned=dryingRecord({worldTime:0,hours:1,stamp:"e:1"});
  assert.deepEqual(await dryOutPlants(10),[]);assert.equal(plantDrowned(plantOf(car)),true);
  delete game.time;plantOf(car).system.drowned=drownedRecord("e:1");
  assert.match(await endTurn(car),/left the deep water, but the world clock is unavailable; the power unit stays drowned until the GM clears it/);
  assert.equal(plantOf(car).system.drowned.wet,true);
});

test("back in deep water before drying out, the state resets and a new roll is made on leaving",async()=>{
  const {car}=await builtCar(20);
  plantOf(car).system.drowned=dryingRecord({worldTime:0,hours:5,stamp:"e:1"});
  const river=terrainRegion("River",{kind:"water",depthFeet:2},[AROUND]);
  assert.match(await endTurn(car),/back in deep water before drying out; the power unit is drowned again and its drying time is discarded/);
  assert.deepEqual({wet:plantOf(car).system.drowned.wet,dryAt:plantOf(car).system.drowned.dryAt},{wet:true,dryAt:null});
  scene.regions.splice(scene.regions.indexOf(river),1);
  game.time.worldTime=90000;
  assert.match(await endTurn(car),/dries out in 3 hours/);
  assert.equal(plantOf(car).system.drowned.dryAt,90000+3*3600);
});

test("the GM clears a drowned unit by hand at any time, through the GM query; a player cannot",async()=>{
  const {car}=await builtCar(20);
  plantOf(car).system.drowned=drownedRecord("e:1");
  assert.equal(usesGmQuery("clearDrowned"),true);
  await assert.rejects(resolveGmQuery({action:"clearDrowned",actorUuid:car.uuid,payload:{}},{user:owner}),/Only the GM/);
  assert.equal(plantDrowned(plantOf(car)),true);
  assert.match(await resolveGmQuery({action:"clearDrowned",actorUuid:car.uuid,payload:{}},{user:gm}),/the GM cleared the drowned power unit; it works again/);
  assert.equal(plantDrowned(plantOf(car)),false);assert.deepEqual(plantOf(car).system.durability,{value:10,max:10});
  await assert.rejects(resolveGmQuery({action:"clearDrowned",actorUuid:car.uuid,payload:{}},{user:gm}),/not drowned/);
});

// Between encounters: the active GM settles a drowned unit when its vehicle's counter is moved.
const settle=async()=>{for(let i=0;i<30;i++)await new Promise(resolve=>setImmediate(resolve));};
async function parkedCar() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0);canvas.scene=scene;await command("build",car);
  globalThis.ChatMessage={created:[],create:async data=>{ChatMessage.created.push(data);return data;}};
  registerGameplay();
  const plant=plantOf(car),writes=[],update=plant.update.bind(plant);
  plant.update=async change=>{writes.push(structuredClone(change));return update(change);};
  // Move the counter (as a user or the GM would) and tell this client, as Foundry does.
  const move=async x=>{await counter.update({x});hooks.updateToken(counter,{x},{});};
  return {car,counter,plant,writes,move};
}
const chat=()=>ChatMessage.created.map(message=>message.content).join("\n");

test("outside an encounter, moving a drowned car out of deep water rolls its drying time once, on the active GM",async()=>{
  const {plant,writes,move,counter}=await parkedCar();
  plant.system.drowned=drownedRecord("e:1");
  terrainRegion("River",{kind:"water",depthFeet:2},[rect(0,300,400,400)]);
  game.time.worldTime=5000;
  // A player's client sees the move too, and does nothing.
  game.user=owner;await move(600);await settle();
  assert.equal(writes.length,0);assert.equal(plant.system.drowned.wet,true);
  // The GM's client sees the same move twice before its queue runs: one roll.
  game.user=gm;hooks.updateToken(counter,{x:600},{});hooks.updateToken(counter,{x:600},{});await settle();
  assert.deepEqual(writes,[{"system.drowned":{wet:false,hours:3,dryAt:5000+3*3600,stamp:`moved:${counter.uuid}:5000`}}]);
  assert.match(chat(),/Car: out of the deep water; the power unit dries out in 3 hours \(1d6\) of world time/);
  // Further moves on dry ground roll nothing more; a change that is not a move is ignored.
  await move(700);hooks.updateToken(counter,{name:"Renamed"},{});await settle();
  assert.equal(writes.length,1);
});

test("outside an encounter, a drying car moved back into deep water is drowned again, and a new roll is made on leaving",async()=>{
  const {plant,writes,move}=await parkedCar();
  plant.system.drowned=dryingRecord({worldTime:0,hours:5,stamp:"e:1"});
  terrainRegion("River",{kind:"water",depthFeet:2},[rect(600,300,400,400)]);
  await move(650);await settle();
  assert.deepEqual({wet:plant.system.drowned.wet,dryAt:plant.system.drowned.dryAt},{wet:true,dryAt:null});
  assert.match(chat(),/back in deep water before drying out; the power unit is drowned again and its drying time is discarded/);
  // Moving within the water changes nothing; leaving it rolls again.
  await move(700);await settle();assert.equal(writes.length,1);
  game.time.worldTime=9000;await move(100);await settle();
  assert.equal(writes.length,2);assert.equal(plant.system.drowned.dryAt,9000+3*3600);
  // Back in and out again with the world clock unchanged: each crossing still counts, though the steps share a stamp.
  await move(650);await settle();assert.equal(plant.system.drowned.wet,true);
  await move(100);await settle();
  assert.equal(writes.length,4);assert.equal(plant.system.drowned.dryAt,9000+3*3600);
  // Shallow water is not deep water.
  terrainRegion("Ford",{kind:"water",depthFeet:1},[rect(0,300,400,400)]);
  await move(150);await settle();assert.equal(writes.length,4);
});

test("outside an encounter, a car that is not drowned is never drowned by being moved into deep water",async()=>{
  const {plant,writes,move}=await parkedCar();
  terrainRegion("River",{kind:"water",depthFeet:2},[rect(600,300,400,400)]);
  await move(650);await settle();
  assert.equal(writes.length,0);assert.equal(drownedState(plant.system),null);
});

test("a car in an active encounter is left to its end of turn, which rolls once even after the counter was moved out",async()=>{
  const {car,counter}=await builtCar(0);
  globalThis.ChatMessage={created:[],create:async data=>{ChatMessage.created.push(data);return data;}};
  registerGameplay();
  const plant=plantOf(car),writes=[],update=plant.update.bind(plant);
  plant.update=async change=>{writes.push(structuredClone(change));return update(change);};
  plant.system.drowned=drownedRecord("e:1");
  await counter.update({x:900});hooks.updateToken(counter,{x:900},{});await settle();
  assert.equal(writes.length,0,"the move hook leaves an encounter's vehicle alone");
  assert.match(await endTurn(car),/dries out in 3 hours/);assert.equal(writes.length,1);
  // After the encounter's roll, a later move between encounters rolls nothing more.
  await command("end");
  await counter.update({x:950});hooks.updateToken(counter,{x:950},{});await settle();
  assert.equal(writes.length,1);
});

test("a car with several linked counters keeps today's handling: the GM clears it by hand",async()=>{
  const {car,plant,writes,move}=await parkedCar();
  token(car,1500,500,0);
  plant.system.drowned=drownedRecord("e:1");
  await move(600);await settle();
  assert.equal(writes.length,0);assert.equal(plant.system.drowned.wet,true);
  assert.match(chat(),/Car: moved out of an encounter with several linked counters, so its drowned power unit is not settled from the map; the GM clears it by hand/);
});

test("the several-counters note is posted once per drowned state, and not while every counter is in deep water",async()=>{
  const {car,plant,writes,move}=await parkedCar();
  token(car,1500,500,0);
  plant.system.drowned=drownedRecord("notes:1");
  const river=terrainRegion("River",{kind:"water",depthFeet:2},[rect(0,0,2000,1000)]);
  await move(600);await settle();
  assert.doesNotMatch(chat(),/several linked counters/,"both counters still in deep water: nothing for the GM to clear");
  scene.regions.splice(scene.regions.indexOf(river),1);
  await move(650);await settle();await move(700);await settle();
  assert.equal((chat().match(/several linked counters/g)??[]).length,1);
  // Drowned afresh (a new step), the note applies again; a drying unit gets none.
  plant.system.drowned=drownedRecord("notes:2");await move(750);await settle();
  assert.equal((chat().match(/several linked counters/g)??[]).length,2);
  plant.system.drowned=dryingRecord({worldTime:999999,hours:2,stamp:"notes:3"});await move(800);await settle();
  assert.equal((chat().match(/several linked counters/g)??[]).length,2);
  assert.equal(writes.length,0);
});

test("a drying unit whose time has already passed is dried out when moved, not drowned again",async()=>{
  const {plant,move}=await parkedCar();
  plant.system.drowned=dryingRecord({worldTime:0,hours:1,stamp:"late:1"});
  game.time.worldTime=3600;
  terrainRegion("River",{kind:"water",depthFeet:2},[rect(600,300,400,400)]);
  await move(650);await settle();
  assert.equal(drownedState(plant.system),null);
  assert.match(chat(),/Car: the power unit has dried out and works again\./);
  assert.doesNotMatch(chat(),/drowned again/);
});

test("water that can't be read settles nothing, so a drowned unit is not taken as out of the water",async()=>{
  const {car,counter,plant}=await parkedCar();
  plant.system.drowned=drownedRecord("null:1");
  const roll=async()=>({total:3});
  assert.deepEqual(await settleDrowningOutside(car,{counters:()=>[counter],water:()=>null,stamp:"s",roll}),[]);
  assert.equal(plant.system.drowned.wet,true);
  // With several counters, unreadable water posts no note and does not use up the one a real exit gets.
  const other={id:"other"},deep=[{id:"r",name:"River",depthFeet:2}];
  assert.deepEqual(await settleDrowningOutside(car,{counters:()=>[counter,other],water:token=>token===other?deep:null,stamp:"s",roll}),[]);
  assert.match((await settleDrowningOutside(car,{counters:()=>[counter,other],water:token=>token===other?deep:[],stamp:"s",roll})).join(),/several linked counters/);
});
