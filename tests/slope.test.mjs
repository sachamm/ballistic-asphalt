// SPDX-License-Identifier: GPL-3.0-only
// Steep roads that change speed (issue #28; Dueltrack 1986 p. 35): a climbing vehicle loses 5 mph at the end of
// each turn and a descending one gains 5 mph.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {slopeAtPoint,slopeForHeading,slopeMph,slopeSpeed,SLOPE_SOURCE} from "../module/rules/slope.mjs";
import {terrainFormData,terrainFormValues,describeTerrain,terrainRegionFormView} from "../module/sheets/terrain-region-form.mjs";
import {configureTerrainRegion} from "../module/services/terrain-regions.mjs";
import {resetGameplay,driver,vehicle,token,command,phases,scene,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const DUELTRACK="dueltrack-1986";
const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:terrain?{"ballistic-asphalt":{terrain}}:{}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
// The car's counter covers x 150-200 px, y 500-600 px; facing 0 it travels up the map. It reaches the last phase
// of the turn stopped, then takes the speed under test, so the turn ends with no movement owed.
async function endTurnAt(speed,{rotation=0,airborne=false}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=0;
  // A seated driver and a running, powered plant, so the car does not coast down at the end of the turn.
  pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;car.system.power={value:100,max:100};car.system.ignition={running:true,operation:{}};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{quantity:1,kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const counter=token(car,150,500,rotation);canvas.scene=scene;await command("start");
  await phases(4);car.system.speed=speed;
  if(airborne)car.system.turnState.airborne={kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:1,takeoff:{turn:1,phase:4},expectedLanding:{turn:2,phase:2},id:"set",counter:counter.uuid};
  const report=await command("next");
  return {car,report};
}

test("the source is Dueltrack page 35 and the printed change is 5 mph",()=>{
  assert.deepEqual(SLOPE_SOURCE,{publication:DUELTRACK,page:35});
  assert.equal(slopeMph(undefined),5);assert.equal(slopeMph(15),15);
  assert.throws(()=>slopeMph(0),/Slope speed change/);assert.throws(()=>slopeMph(7),/multiple of 5/);assert.throws(()=>slopeMph(35),/Slope speed change/);
});

test("a slope tag keeps its downhill direction and its speed change",()=>{
  assert.deepEqual(terrainRegionData({kind:"slope",direction:90,steep:true}),{kind:"slope",direction:90,mph:5});
  assert.deepEqual(terrainRegionData({kind:"slope",direction:360,mph:15}),{kind:"slope",direction:0,mph:15});
  assert.throws(()=>terrainRegionData({kind:"slope"}),/Downhill direction/);
  assert.throws(()=>terrainRegionData({kind:"slope",direction:400}),/Downhill direction/);
  assert.throws(()=>terrainRegionData({kind:"slope",direction:90,mph:12}),/multiple of 5/);
});

test("travel within 45 degrees of downhill descends, of uphill climbs, and anything else crosses",()=>{
  const slope={direction:90};
  assert.deepEqual([90,45,135,60].map(heading=>slopeForHeading(slope,heading)),["down","down","down","down"]);
  assert.deepEqual([270,225,315,-90].map(heading=>slopeForHeading(slope,heading)),["up","up","up","up"]);
  assert.deepEqual([0,180,44,136,224].map(heading=>slopeForHeading(slope,heading)),["across","across","across","across","across"]);
});

test("a climb takes the speed change off and a descent adds it",()=>{
  const slope={direction:0,mph:5};
  assert.deepEqual(slopeSpeed(40,slope,180),{speed:35,grade:"up",change:-5});
  assert.deepEqual(slopeSpeed(40,slope,0),{speed:45,grade:"down",change:5});
  assert.deepEqual(slopeSpeed(40,slope,90),{speed:40,grade:"across",change:0});
  // A climb stops a slow vehicle; it never sends it backward.
  assert.deepEqual(slopeSpeed(2.5,slope,180),{speed:0,grade:"up",change:-2.5});
  assert.deepEqual(slopeSpeed(0,slope,180),{speed:0,grade:"stopped",change:0});
  // A vehicle reversing travels opposite its facing: facing uphill in reverse, it is descending.
  assert.deepEqual(slopeSpeed(-10,slope,180),{speed:-15,grade:"down",change:5});
  assert.deepEqual(slopeSpeed(-10,slope,0),{speed:-5,grade:"up",change:-5});
  assert.deepEqual(slopeSpeed(30,{direction:0,mph:15},180),{speed:15,grade:"up",change:-15});
});

test("the slope is the one under the counter's centre; slopes that disagree are left to the GM",()=>{
  const box=(id,direction,mph,x,y,size=2)=>({id,name:id,kind:"slope",direction,mph,points:[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}]});
  const pose={x:1,y:1,rotation:0};
  assert.equal(slopeAtPoint([box("far",0,5,5,5)],pose),null);
  assert.equal(slopeAtPoint([{...box("bank",0,5,0,0),kind:"banked"}],pose),null);
  assert.deepEqual(slopeAtPoint([box("hill",90,5,0,0)],pose),{conflict:false,regions:[{id:"hill",name:"hill"}],direction:90,mph:5});
  // Two Regions with the same settings count once.
  assert.deepEqual(slopeAtPoint([box("a",90,5,0,0),box("b",90,5,0,0)],pose).mph,5);
  assert.deepEqual(slopeAtPoint([box("a",90,5,0,0),box("b",270,5,0,0)],pose),{conflict:true,regions:[{id:"a",name:"a"},{id:"b",name:"b"}]});
  assert.equal(slopeAtPoint([box("a",90,5,0,0),box("b",90,10,0,0)],pose).conflict,true);
});

test("the terrain form reads and shows a steep road",()=>{
  assert.deepEqual(terrainFormData({kind:"slope",downhill:"180",slopeMph:""}),{kind:"slope",direction:180});
  assert.deepEqual(terrainFormData({kind:"slope",downhill:"180",slopeMph:"10",direction:"45"}),{kind:"slope",direction:180,mph:10});
  const values=terrainFormValues({kind:"slope",direction:180,mph:10});
  assert.equal(values.downhill,180);assert.equal(values.slopeMph,10);assert.equal(values.direction,"");
  // A banked turn's direction stays in its own input.
  assert.equal(terrainFormValues({kind:"banked",direction:90,steep:false}).downhill,"");
  assert.equal(describeTerrain({kind:"slope",direction:180,mph:5}),"Steep road (changes speed), downhill toward 180 degrees, 5 mph a turn");
  const view=terrainRegionFormView({source:{shapes:[rect(0,0,100,100)]},isGM:true,values:{kind:"slope",downhill:"180",slopeMph:""}});
  assert.equal(view.show.slope,true);assert.equal(view.show.banked,false);assert.equal(view.problem,"");
  assert.match(terrainRegionFormView({source:{shapes:[rect(0,0,100,100)]},isGM:true,values:{kind:"slope",downhill:"",slopeMph:""}}).problem,/Downhill direction/);
});

test("a steep road is saved only in a world that allows Dueltrack",async()=>{
  const region=terrainRegion("Climb",null,[rect(0,300,600,400)]);
  await assert.rejects(configureTerrainRegion(region,{kind:"slope",direction:180},{isGM:true}),/Dueltrack.*does not allow/);
  assert.equal(region.source.flags?.["ballistic-asphalt"]?.terrain,undefined);
  allow(DUELTRACK);
  await configureTerrainRegion(region,{kind:"slope",direction:180},{isGM:true});
  assert.deepEqual(region.source.flags["ballistic-asphalt"].terrain,{kind:"slope",direction:180,mph:5});
});

test("a vehicle climbing a steep road loses 5 mph at the end of the turn",async()=>{
  allow(DUELTRACK);
  // Downhill runs down the map; the car faces up it, so it is climbing.
  terrainRegion("Climb",{kind:"slope",direction:180,mph:5},[rect(0,300,600,400)]);
  const {car,report}=await endTurnAt(10);
  assert.equal(car.system.speed,5);
  assert.match(report,/Car: climbing the steep road Climb, loses 5 mph, to 5 mph\./);
});

test("a vehicle descending gains the speed change marked on the Region",async()=>{
  allow(DUELTRACK);
  terrainRegion("Descent",{kind:"slope",direction:0,mph:10},[rect(0,300,600,400)]);
  const {car,report}=await endTurnAt(10);
  assert.equal(car.system.speed,20);
  assert.match(report,/Car: descending the steep road Descent, gains 10 mph, to 20 mph\./);
});

test("a vehicle crossing the slope keeps its speed",async()=>{
  allow(DUELTRACK);
  terrainRegion("Climb",{kind:"slope",direction:90,mph:5},[rect(0,300,600,400)]);
  const crossing=await endTurnAt(10);
  assert.equal(crossing.car.system.speed,10);assert.doesNotMatch(crossing.report,/steep road/);
});

test("a stopped vehicle on a steep road stays stopped",async()=>{
  allow(DUELTRACK);
  terrainRegion("Descent",{kind:"slope",direction:0,mph:5},[rect(0,300,600,400)]);
  const {car,report}=await endTurnAt(0);
  assert.equal(car.system.speed,0);assert.doesNotMatch(report,/steep road/);
});

test("a vehicle off the steep road keeps its speed",async()=>{
  allow(DUELTRACK);
  terrainRegion("Descent",{kind:"slope",direction:0,mph:5},[rect(0,0,600,400)]);
  const {car,report}=await endTurnAt(10);
  assert.equal(car.system.speed,10);assert.doesNotMatch(report,/steep road/);
});

test("a vehicle in flight is not slowed or sped up by the road below",async()=>{
  allow(DUELTRACK);
  terrainRegion("Descent",{kind:"slope",direction:0,mph:5},[rect(0,300,600,400)]);
  const {car,report}=await endTurnAt(10,{airborne:true});
  assert.equal(car.system.speed,10);assert.doesNotMatch(report,/steep road/);
});

test("steep roads that disagree, or a world without Dueltrack, change nothing and say why",async()=>{
  terrainRegion("Descent",{kind:"slope",direction:0,mph:5},[rect(0,300,600,400)]);
  const hidden=await endTurnAt(10);
  assert.equal(hidden.car.system.speed,10);
  assert.match(hidden.report,/the steep road Descent does not change speed, because this world does not allow its publication\./);
  resetGameplay();allow(DUELTRACK);
  terrainRegion("Descent",{kind:"slope",direction:0,mph:5},[rect(0,300,600,400)]);
  terrainRegion("Climb",{kind:"slope",direction:180,mph:5},[rect(0,300,600,400)]);
  const both=await endTurnAt(10);
  assert.equal(both.car.system.speed,10);
  assert.match(both.report,/the steep roads Descent, Climb disagree, so the GM settles the speed change\./);
});
