// SPDX-License-Identifier: GPL-3.0-only
// Surface Regions set the vehicle's road surface (#13). Expected values follow
// the Classic (2014) road-condition and off-road rules (pp. 15, 23) recorded in
// docs/rules-sources.md; which part of the counter counts is Sacha's house rule of 2026-12-23 (#245).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {surfaceAtPoint,SURFACE_KINDS} from "../module/rules/terrain-scene.mjs";
import {conditionsChange} from "../module/rules/conditions.mjs";
import {conditionsRecord,writeRoadConditions,CONDITIONS_UNCONFIRMED,CONDITIONS_INCONSISTENT,EQUIPMENT_UNREFRESHED} from "../module/services/terrain-regions.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
}
// The car's centre starts at (1.75, 5.5) in and a 1 in straight move ends it at (1.75, 4.5).
async function moving({speed=10,surface="paved",handlingClass=3}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  car.system.conditions={surface,weather:"dry",bank:"flat"};car.system.handlingClass=handlingClass;car.system.handling=handlingClass;
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  return {car,counter,move:(payload={})=>command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved),...payload})};
}
const END=rect(100,380,150,120),START=rect(100,500,150,100);

test("the surface under the counter's centre is read from surface Regions only, and disagreeing Regions are a conflict",()=>{
  const square=(id,kind,x,y)=>({id,name:id,kind,points:[{x,y},{x:x+1,y},{x:x+1,y:y+1},{x,y:y+1}]});
  const regions=[square("lot","gravel",0,0),square("pond","water",0,0),square("field","offroad",0.5,0),square("verge","gravel",0,0.5)];
  assert.deepEqual(SURFACE_KINDS,["paved","shoulder","gravel","offroad"]);
  assert.deepEqual(surfaceAtPoint(regions,{x:0.25,y:0.25}),{surface:"gravel",conflict:false,regions:[{id:"lot",name:"lot",kind:"gravel"}]});
  assert.equal(surfaceAtPoint(regions,{x:0.25,y:0.75}).surface,"gravel");
  assert.deepEqual(surfaceAtPoint(regions,{x:0.75,y:0.25}),{surface:null,conflict:true,regions:[{id:"lot",name:"lot",kind:"gravel"},{id:"field",name:"field",kind:"offroad"}]});
  assert.equal(surfaceAtPoint(regions,{x:1.5,y:0.5}).surface,"offroad");
  assert.deepEqual(surfaceAtPoint(regions,{x:5,y:5}),{surface:null,conflict:false,regions:[]});
});

test("a road-conditions change moves the handling class and status by the off-road difference (p. 23)",()=>{
  const record=(design,handlingClass=3,handling=3,conditions={})=>({design,record:{conditions,handlingClass,handling}});
  const car=record({body:"midsize",suspension:"heavy"});
  assert.deepEqual(conditionsChange(car.design,car.record,{surface:"offroad"}),{conditions:{surface:"offroad",weather:"dry",bank:"flat"},handlingClass:0,handling:0});
  assert.deepEqual(conditionsChange(car.design,{...car.record,conditions:{surface:"offroad",weather:"lightRain"}},{surface:"paved"}),{conditions:{surface:"paved",weather:"lightRain",bank:"flat"},handlingClass:6,handling:6});
  assert.equal(conditionsChange({body:"midsize",suspension:"offroad"},car.record,{surface:"offroad"}).handlingClass,3);
  assert.equal(conditionsChange({body:"cycleLight",suspension:"light"},car.record,{surface:"offroad"}).handlingClass,1);
  assert.equal(conditionsChange(car.design,{...car.record,handling:-5},{surface:"offroad"}).handling,-6);
  assert.equal(conditionsChange(car.design,car.record,{surface:"gravel"}).handlingClass,3);
});

test("ending a move with the centre in an off-road Region records open country and lowers the car's handling class by 3",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const report=await move();
  assert.match(report,/Car, Field: road surface Paved to Open country; handling class 0/);
  assert.deepEqual(car.system.conditions,{surface:"offroad",weather:"dry",bank:"flat"});
  assert.equal(car.system.handlingClass,0);assert.equal(car.system.handling,0);
});

test("ending a move in a paved Region restores the handling class lost off-road",async()=>{
  const {car,move}=await moving({surface:"offroad",handlingClass:0});
  terrainRegion("Highway",{kind:"paved"},[END]);
  const report=await move();
  assert.match(report,/Car, Highway: road surface Open country to Paved; handling class 3/);
  assert.equal(car.system.conditions.surface,"paved");assert.equal(car.system.handlingClass,3);assert.equal(car.system.handling,3);
});

test("a gravel Region records gravel without a handling-class change",async()=>{
  const {car,move}=await moving();
  terrainRegion("Lot",{kind:"gravel"},[END]);
  assert.match(await move(),/Car, Lot: road surface Paved to Gravel; handling class 3/);
  assert.equal(car.system.conditions.surface,"gravel");assert.equal(car.system.handlingClass,3);
});

test("a road shoulder Region records road shoulder without a handling-class change (#583)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Verge",{kind:"shoulder"},[END]);
  assert.match(await move(),/Car, Verge: road surface Paved to Road shoulder; handling class 3/);
  assert.equal(car.system.conditions.surface,"shoulder");assert.equal(car.system.handlingClass,3);
});

test("overlapping surface Regions of different kinds give the worst of them (#245)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);terrainRegion("Lot",{kind:"gravel"},[END]);
  assert.match(await move(),/Car, Field, Lot: road surface Paved to Open country; handling class 0/);
  assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.handlingClass,0);
});

test("leaving a surface Region for uncovered ground takes the scene's unmarked ground, road by default (#245)",async()=>{
  const {car,move}=await moving({surface:"offroad",handlingClass:0});
  terrainRegion("Field",{kind:"offroad"},[START]);
  assert.match(await move(),/Car, unmarked ground \(road\): road surface Open country to Paved; handling class 3/);
  assert.equal(car.system.conditions.surface,"paved");assert.equal(car.system.handlingClass,3);
});

test("scenes without surface Regions leave the GM's road conditions alone",async()=>{
  const {car,move}=await moving({surface:"offroad",handlingClass:0});
  terrainRegion("Pond",{kind:"water",depthFeet:0.5},[rect(2000,2000,100,100)]);
  assert.doesNotMatch(await move(),/surface/);
  assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.handlingClass,0);
});

test("a move stopped by a wall settles the surface where the vehicle is placed (issue #22)",async()=>{
  const {car,move}=await moving();
  // A fixed obstacle: planned moves into rubble are refused since #13.
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,470,30,20)]);terrainRegion("Field",{kind:"offroad"},[END]);
  const report=await move();
  assert.match(report,/Wall \(fixed obstacle\): contact with a fixed obstacle/);
  // The game resolves the crash and places the counter at the wall, so the surface under it is read there.
  assert.match(report,/Car, head-on with Wall: 10 mph impact on the front/);
  assert.doesNotMatch(report,/automation stopped at Wall/);assert.doesNotMatch(report,/collision tools/);
  assert.match(report,/road surface Paved to Open country/);
  assert.equal(car.system.speed,0);
});

test("a maneuver crossing from road onto a field takes the off-road +D1, the straddle +D1 and the off-road handling penalty (#245)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[rect(0,300,400,200)]);
  const report=await move({kind:"bend",angle:15});
  // The bend is already off-road: its control roll uses handling 3 - 3 (off-road
  // car) = 0, less D1 bend, +D1 off-road and +D1 straddling = -3. The recorded
  // surface and handling class still change after the move, without counting the
  // off-road difference twice.
  assert.match(report,/handling -3; .*Car, Field: road surface Paved to Open country; handling class 0/);
  assert.equal(car.system.handling,-3);assert.equal(car.system.handlingClass,0);
});

test("an unconfirmed surface write is reported, not assumed, and the GM action refuses with the same explanation",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const update=car.update;car.update=async function(patch,...rest){return Object.hasOwn(patch,"system.conditions")?undefined:update.call(this,patch,...rest);};
  const report=await move();
  assert.ok(report.includes(`Car, Field: road surface not changed to Open country. ${CONDITIONS_UNCONFIRMED}`));
  assert.equal(car.system.conditions.surface,"paved");assert.equal(car.system.handlingClass,3);
  await assert.rejects(command("conditions",car,{surface:"offroad",weather:"dry",bank:"flat"}),error=>error.message===CONDITIONS_UNCONFIRMED);
});

test("a road-conditions write refuses a stale snapshot before writing",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const snapshot=conditionsRecord(car);car.system.handling=2;
  let writes=0;const update=car.update;car.update=async function(...args){writes++;return update.apply(this,args);};
  assert.deepEqual(await writeRoadConditions(car,{surface:"offroad"},{snapshot}),{saved:false,reason:"changed",change:null});
  assert.equal(writes,0);
  const result=await writeRoadConditions(car,{surface:"offroad"});
  assert.equal(result.saved,true);assert.equal(car.system.handlingClass,0);assert.equal(car.system.handling,-1);
});

test("the GM conditions action still records conditions with the off-road handling change",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  assert.match(await command("conditions",car,{surface:"offroad",weather:"lightRain",bank:"flat"}),/Car: offroad, lightRain, flat; handling class 0\./);
  assert.equal(car.system.handling,0);
});

test("a counter that did not move fails the move and keeps its surface (pre-review, #98)",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  // Foundry can cancel or change a token update; the saved counter stays put.
  counter.update=async function(){return this;};
  await assert.rejects(move(),/Car: the counter did not move .*nothing was spent/);
  assert.equal(car.system.conditions.surface,"paved");assert.equal(car.system.handlingClass,3);
});

test("a rejected surface write is reported and the committed move still finishes (pre-review)",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const update=car.update,warn=console.warn;console.warn=()=>{};
  car.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.conditions"))throw new Error("validation failed");return update.call(this,patch,...rest);};
  let report;try{report=await move();}finally{console.warn=warn;}
  assert.ok(report.includes(`Car, Field: road surface not changed to Open country. ${CONDITIONS_UNCONFIRMED}`));
  assert.equal(counter.y,400);assert.equal(saved.movementStarted,true);
  assert.equal(car.system.conditions.surface,"paved");
});

test("crash movement that ends in an off-road Region records the new surface",async()=>{
  const {car,counter}=await moving({speed:60});
  terrainRegion("Field",{kind:"offroad"},[rect(0,300,400,220)]);
  car.system.turnState.crash={kind:"skid",total:7,distance:0.5,deceleration:5,tireDamage:"0",firePenalty:null,followup:0,travelHeading:0,direction:1};
  const report=await command("crash",car,{tokenUuid:counter.uuid});
  assert.match(report,/Car, Field: road surface Paved to Open country; handling class 0/);
  assert.equal(car.system.conditions.surface,"offroad");
});

test("a write that saved while a design input moved is reported as saved but inconsistent, never as unchanged (pre-review)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const update=car.update;car.update=async function(...args){const result=await update.apply(this,args);this.system.design.suspension="offroad";return result;};
  const result=await writeRoadConditions(car,{surface:"offroad"});
  assert.equal(result.reason,"inconsistent");assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.handlingClass,0);
  car.update=update;car.system.design.suspension="heavy";
  car.update=async function(...args){const result=await update.apply(this,args);this.system.design.suspension="offroad";return result;};
  await assert.rejects(command("conditions",car,{surface:"paved",weather:"dry",bank:"flat"}),error=>error.message===CONDITIONS_INCONSISTENT);
});

test("a move whose surface write saves while the design moves says the surface changed and needs review (pre-review)",async()=>{
  const {car,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const update=car.update;car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.hasOwn(patch,"system.conditions"))this.system.design.suspension="offroad";return result;};
  assert.ok((await move()).includes(`Car, Field: road surface change to Open country needs review. ${CONDITIONS_INCONSISTENT}`));
});

test("a failed equipment refresh after a saved surface is reported and the move still finishes (pre-review)",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const update=car.update,warn=console.warn;console.warn=()=>{};
  // The refresh after the saved surface fails while reading the vehicle's items.
  car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.hasOwn(patch,"system.conditions"))Object.defineProperty(this,"items",{configurable:true,get(){throw new Error("refresh failed");}});return result;};
  let report;try{report=await move();}finally{console.warn=warn;delete car.items;}
  assert.ok(report.includes(`Car, Field: road surface Paved to Open country; equipment handling was not refreshed. ${EQUIPMENT_UNREFRESHED}`));
  assert.equal(counter.y,400);assert.equal(saved.movementStarted,true);assert.equal(car.system.conditions.surface,"offroad");
});

test("a rolling crash whose counter does not turn applies nothing and sets no surface (#35)",async()=>{
  const {car,counter}=await moving({speed:60});
  terrainRegion("Field",{kind:"offroad"},[rect(0,0,1000,1000)]);
  car.system.turnState.crash={kind:"roll",total:12,damage:"1d6",travelHeading:0,direction:1,started:true,firePenalty:null};
  counter.update=async function(){return this;};
  const crash=structuredClone(car.system.turnState.crash);
  await assert.rejects(command("crash",car,{tokenUuid:counter.uuid}),/Car: the counter did not move \(the update was not saved as requested\); nothing else was applied and the roll is still pending\. Resolve it again\./);
  assert.equal(car.system.conditions.surface,"paved");assert.deepEqual(car.system.turnState.crash,crash);
});

test("a partly saved write is inconsistent, and only an untouched record is reported as unchanged (pre-review)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const update=car.update;
  // A hook keeps the old handling class while the surface saves.
  car.update=async function(patch,...rest){const {"system.handlingClass":_,...kept}=patch;return update.call(this,kept,...rest);};
  assert.equal((await writeRoadConditions(car,{surface:"offroad"})).reason,"inconsistent");
  assert.equal(car.system.conditions.surface,"offroad");assert.equal(car.system.handlingClass,3);
  // Handling status changed by someone else during the write.
  car.update=update;car.system.conditions={surface:"paved",weather:"dry",bank:"flat"};car.system.handling=3;
  car.update=async function(...args){const result=await update.apply(this,args);this.system.handling=1;return result;};
  assert.equal((await writeRoadConditions(car,{surface:"offroad"})).reason,"inconsistent");
  // Nothing written: unchanged.
  car.update=async()=>undefined;car.system.conditions={surface:"paved",weather:"dry",bank:"flat"};car.system.handlingClass=3;car.system.handling=3;
  assert.equal((await writeRoadConditions(car,{surface:"offroad"})).reason,"unconfirmed");
});

// An ordinary move's counter must be saved exactly where requested (#98), so
// the tolerance is reached through a special-maneuver stage.
// Since #35 the stage confirms its counter within the Token's whole-pixel rounding (under a pixel), which is tighter than the surface check's 0.01 in.
test("a saved counter within pixel rounding of the planned end still settles; one a pixel or more away stops the stage (pre-review, #35)",async()=>{
  for(const [shift,settles] of [[0.5,true],[1,false],[1.5,false]]) {
    resetGameplay();
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);car.system.speed=30;
    canvas.scene=scene;await command("start");car.system.handling=10;
    await command("move",car,{kind:"bootlegger",angle:15,distance:1,tokenUuid:counter.uuid});
    terrainRegion("Lot",{kind:"gravel"},[rect(-1000,-1000,3000,3000)]);
    await command("next");await command("next");
    const update=counter.update;counter.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);this.x=patch.x+shift;return result;};
    if(settles){const report=await command("continueSpecial",car);assert.equal(car.system.conditions?.surface,"gravel",report);}
    else {await assert.rejects(command("continueSpecial",car),/the counter was saved at .* instead of .*Do not repeat the move: the GM reconciles the counter's position first/);assert.notEqual(car.system.conditions?.surface,"gravel");}
  }
});

test("an ordinary move whose counter is saved off the planned end fails and keeps its surface (#98)",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[rect(0,0,1000,1000)]);
  const update=counter.update;counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+1},...rest);};
  await assert.rejects(move(),/the counter was saved at x 151, y 400, rotation 0 instead of x 150, y 400, rotation 0/);
  assert.equal(car.system.conditions.surface,"paved");
});

test("a completed bootlegger step settles the surface where the vehicle stopped",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);car.system.speed=30;
  canvas.scene=scene;await command("start");car.system.handling=10;
  await command("move",car,{kind:"bootlegger",angle:15,distance:1,tokenUuid:counter.uuid});
  terrainRegion("Lot",{kind:"gravel"},[rect(-1000,-1000,3000,3000)]);
  await command("next");await command("next");
  const report=await command("continueSpecial",car);
  assert.match(report,/reversal complete.*Car, Lot: road surface Paved to Gravel; handling class 3/);
  assert.equal(car.system.conditions.surface,"gravel");assert.equal(car.system.turnState.special,null);
});

test("the read-back is the authority: a write that applied before throwing or returning nothing is saved (pre-review)",async()=>{
  for(const ending of [()=>{throw new Error("late failure");},()=>undefined]) {
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
    const update=car.update,warn=console.warn;console.warn=()=>{};
    car.update=async function(...args){await update.apply(this,args);return ending();};
    let result;try{result=await writeRoadConditions(car,{surface:"offroad"});}finally{console.warn=warn;}
    assert.equal(result.saved,true);assert.equal(car.system.handlingClass,0);
  }
});

test("an unreadable record after the write needs review and the committed move still finishes (pre-review)",async()=>{
  const {car,counter,move}=await moving();
  terrainRegion("Field",{kind:"offroad"},[END]);
  const update=car.update,warn=console.warn;console.warn=()=>{};
  car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.hasOwn(patch,"system.conditions"))this.system.conditions={surface:"lava"};return result;};
  let report;try{report=await move();}finally{console.warn=warn;}
  assert.ok(report.includes(`Car, Field: road surface change to Open country needs review. ${CONDITIONS_INCONSISTENT}`));
  assert.equal(counter.y,400);assert.equal(saved.movementStarted,true);
});

test("an unexpected settlement failure becomes a note, not an error, after crash movement (pre-review)",async()=>{
  const {car,counter}=await moving({speed:60});
  terrainRegion("Field",{kind:"offroad"},[rect(0,300,400,220)]);
  car.system.turnState.crash={kind:"skid",total:7,distance:0.5,deceleration:5,tireDamage:"0",firePenalty:null,followup:0,travelHeading:0,direction:1};
  const warn=console.warn;console.warn=()=>{};
  const update=car.update;car.update=async function(patch,...rest){const result=await update.call(this,patch,...rest);if(Object.hasOwn(patch,"system.turnState"))this.system.conditions={surface:"lava"};return result;};
  let report;try{report=await command("crash",car,{tokenUuid:counter.uuid});}finally{console.warn=warn;}
  assert.match(report,/Car: road surface not settled \(.*\); GM sets it/);
  assert.equal(saved.movementStarted,true);
});
