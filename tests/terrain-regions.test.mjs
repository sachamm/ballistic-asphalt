// SPDX-License-Identifier: GPL-3.0-only
// Scene-Region terrain adapter and movement workflow tests. Expected values
// follow Classic (2014) pp. 22-24 as recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {sceneTerrainRegions,terrainRegionData,terrainMovementPlan,terrainEventResolver,terrainEventCandidates,orderByPosition,precedes,regionElevationIncludes} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions} from "../module/rules/terrain.mjs";
import {configureTerrainRegion,terrainRegionSources,resolveTerrainEvent,surfaceReader} from "../module/services/terrain-regions.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,owner,RegionDocument,mergePath,roadDrawing,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height,extra={})=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false,...extra});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:terrain===undefined?{}:{"ballistic-asphalt":{terrain}}});
  region.getFlag=(scope,key)=>region.source.flags?.[scope]?.[key];
  // Foundry merges object updates unless a ForcedReplacement is supplied.
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
async function moving({speed=10,tires=4}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;
  car.system.tires=Array.from({length:tires},(_,index)=>({label:`Tire ${index+1}`,corner:["front-left","front-right","rear-left","rear-right"][index],value:9,max:9}));
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  return {car,counter,move:(distance=1)=>command("move",car,{kind:"straight",distance,tokenUuid:counter.uuid,phase:phaseKey(saved)})};
}
const plain=step=>{const {pose,...rest}=step;return rest;};
function dice(values) {
  const Base=Roll,queue=[...values];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&queue.length){const result=queue.shift();this.total=result;this.dice=[{results:[{result,active:true}]}];}return this;}};
  return ()=>{globalThis.Roll=Base;};
}

test("terrain flags keep only each kind's rule inputs and reject incomplete data",()=>{
  assert.deepEqual(terrainRegionData({kind:"water",depthFeet:1,extra:"x"}),{kind:"water",depthFeet:1});
  assert.deepEqual(terrainRegionData({kind:"ditch",widthFeet:3}),{kind:"ditch",widthFeet:3,hasRamp:false});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20}),{kind:"fixedObstacle",dp:20});
  assert.deepEqual(terrainRegionData({kind:"debris",dp:4}),{kind:"debris"});
  for(const bad of [null,[],{kind:"lava"},{kind:"water"},{kind:"water",depthFeet:0},{kind:"ditch",widthFeet:-1},{kind:"ditch",widthFeet:2,hasRamp:"yes"},{kind:"fixedObstacle",dp:0.5}])
    assert.throws(()=>terrainRegionData(bad),RangeError);
});

test("Region source shapes convert to tabletop inches and unsupported geometry is reported, not approximated",()=>{
  const {regions,unsupported}=sceneTerrainRegions([
    {id:"a",name:"Junk",shapes:[rect(100,200,50,100)],terrain:{kind:"debris"}},
    {id:"b",name:"Pond",shapes:[{type:"polygon",points:[0,0,300,0,0,300],hole:false}],terrain:{kind:"water",depthFeet:1}},
    {id:"c",name:"Plain",shapes:[rect(0,0,10,10)]},
    {id:"d",name:"Turned",shapes:[rect(0,0,10,10,{rotation:30})],terrain:{kind:"debris"}},
    {id:"e",name:"Round",shapes:[{type:"ellipse",x:0,y:0,radiusX:5,radiusY:5}],terrain:{kind:"obstacle"}},
    {id:"f",name:"Gap",shapes:[rect(0,0,10,10,{hole:true})],terrain:{kind:"debris"}},
    {id:"g",name:"Pair",shapes:[rect(0,0,10,10),rect(20,0,10,10)],terrain:{kind:"debris"}},
    {id:"h",name:"Snapped",shapes:[rect(0,0,10,10,{gridBased:true})],terrain:{kind:"debris"}},
    {id:"i",name:"Shallow",shapes:[rect(0,0,10,10)],terrain:{kind:"water"}},
    {id:"j",name:"Anchored",shapes:[rect(0,0,10,10,{anchorX:0.5})],terrain:{kind:"debris"}},
    {id:"k",name:"Line",shapes:[{type:"polygon",points:[0,0,100,0,200,0]}],terrain:{kind:"debris"}},
    {id:"l",name:"Odd",shapes:[{type:"polygon",points:[0,0,100,0,100]}],terrain:{kind:"debris"}}
  ],100);
  assert.deepEqual(regions.map(region=>region.id),["a","b"]);
  assert.deepEqual(regions[0].points,[{x:1,y:2},{x:1.5,y:2},{x:1.5,y:3},{x:1,y:3}]);
  assert.deepEqual(regions[1],{id:"b",name:"Pond",kind:"water",depthFeet:1,points:[{x:0,y:0},{x:3,y:0},{x:0,y:3}]});
  assert.deepEqual(unsupported.map(entry=>entry.id),["d","e","f","g","h","i","j","k","l"]);
  assert.match(unsupported[7].reason,/enclose an area/);
  assert.match(unsupported[1].reason,/ellipse/);
});

test("grid-based polygons are reported, not read as pixel coordinates",()=>{
  const {regions,unsupported}=sceneTerrainRegions([{id:"g",name:"Grid",terrain:{kind:"debris"},shapes:[{type:"polygon",points:[0,0,1,0,1,1],gridBased:true,hole:false}]}],100);
  assert.equal(regions.length,0);assert.match(unsupported[0].reason,/Grid-based terrain shapes/);
});

test("the movement plan applies Classic debris, obstacle, water and ditch outcomes and leaves the rest to the GM",()=>{
  const region=(id,kind,points,extra={})=>({id,name:id,kind,points,...extra});
  const square=(x,y,size=0.5)=>[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}];
  const path=[{x:0,y:10,rotation:0},{x:0,y:0,rotation:0}];
  const contacts=detectTerrainRegions(path,{length:1,width:0.5},[
    region("junk-1","debris",square(-0.25,7)),region("junk-2","debris",square(-0.25,6)),region("pothole","obstacle",square(-0.25,5)),
    region("creek","water",square(-0.25,4),{depthFeet:1}),region("trench","ditch",square(-0.25,3),{widthFeet:3}),
    region("wall","fixedObstacle",square(-0.25,2),{dp:20}),region("rubble","rubble",square(-0.25,1)),region("road","gravel",square(-1,-1,2))
  ]);
  const {steps,debrisTriggered}=terrainMovementPlan(contacts,{speed:15});
  assert.equal(debrisTriggered,true);
  assert.deepEqual(steps.map(step=>[step.id,step.type,step.difficulty??step.code]),[
    ["junk-1","tires",undefined],["junk-1","hazard",1],
    ["pothole","tires",undefined],["pothole","hazard",3],
    ["creek","hazard",2],["creek","note","water-travel"],
    ["trench","note","ditch-fall-in"],
    ["wall","note","after-stop"],["rubble","note","after-stop"]
  ]);
  // Debris is hit once per phase; a second segment in the same phase skips it.
  assert.deepEqual(terrainMovementPlan(contacts,{speed:15,debrisTriggeredThisPhase:true}).steps.filter(step=>step.kind==="debris"),[]);
  // Faster crossings make the 2-4 ft ditch a hazard; off-road suspension changes the water limits.
  const fast=terrainMovementPlan(contacts,{speed:30}).steps;
  assert.deepEqual(plain(fast.find(step=>step.id==="trench")),{type:"hazard",id:"trench",name:"trench",kind:"ditch",difficulty:3});
  assert.deepEqual(fast.slice(-2).map(step=>step.code),["fixed-obstacle","after-stop"]);
  // A stop before debris leaves the debris unapplied and the phase marker unset.
  const blocked=terrainMovementPlan(detectTerrainRegions(path,{length:1,width:0.5},[region("heap","rubble",square(-0.25,7)),region("junk","debris",square(-0.25,5))]));
  assert.equal(blocked.stop.id,"heap");assert.equal(blocked.stop.pose.y<8,true);
  delete blocked.stop;delete blocked.events;
  assert.deepEqual(blocked,{steps:[{type:"note",id:"heap",name:"heap",kind:"rubble",code:"rubble-blocked"},{type:"note",id:"junk",name:"junk",kind:"debris",code:"after-stop",after:"heap"}],debrisTriggered:false,counted:[]});
  const deep=detectTerrainRegions(path,{length:1,width:0.5},[region("lake","water",square(-0.25,4),{depthFeet:2})]);
  assert.equal(terrainMovementPlan(deep).steps.at(-1).code,"water-stall");
  assert.equal(terrainMovementPlan(deep,{suspension:"offroad"}).steps.at(-1).code,"water-travel");
  // Starting inside debris or an obstacle does not strike it.
  // Sacha's ruling (2026-12-24): falls at 20 to under 25 mph on 2-4 ft, and over 4 ft without a ramp.
  const ditch=(widthFeet,speed,hasRamp=false)=>terrainMovementPlan(detectTerrainRegions(path,{length:1,width:0.5},[region("d","ditch",square(-0.25,3),{widthFeet,hasRamp})]),{speed}).steps[0];
  assert.equal(ditch(3,22.5).code,"ditch-fall-in");assert.equal(ditch(5,60).code,"ditch-fall-in");assert.equal(ditch(5,60).effect.impactSpeed,60);
  assert.deepEqual(plain(ditch(3,42.5)),{type:"hazard",id:"d",name:"d",kind:"ditch",difficulty:3});assert.equal(ditch(5,60,true).code,"ditch-jump-required");
  assert.deepEqual(plain(ditch(1,-30)),{type:"hazard",id:"d",name:"d",kind:"ditch",difficulty:1});
  const puddle=terrainMovementPlan(detectTerrainRegions(path,{length:1,width:0.5},[region("p","water",square(-0.25,4),{depthFeet:0.5})])).steps;
  assert.deepEqual(puddle.map(step=>step.code),["water-travel"]);
  const inside=detectTerrainRegions([{x:0,y:7.25,rotation:0},{x:0,y:7.2,rotation:0}],{length:1,width:0.5},[region("junk","debris",square(-0.25,7)),region("hole","obstacle",square(-0.25,7))]);
  assert.deepEqual(terrainMovementPlan(inside).steps,[]);
  // Leaving and re-entering a Region the vehicle started on has no effect (Sacha's ruling, 2026-12-24).
  const back=detectTerrainRegions([{x:0,y:7.25,rotation:0},{x:0,y:5,rotation:0},{x:0,y:7.25,rotation:0}],{length:1,width:0.5},[region("junk","debris",square(-0.25,7)),region("hole","obstacle",square(-0.25,7.5,0.2))]);
  assert.deepEqual(terrainMovementPlan(back).steps,[]);
  // Other debris entered fresh later in the move is still hit.
  const later=detectTerrainRegions([{x:0,y:7.25,rotation:0},{x:0,y:5,rotation:0},{x:0,y:7.25,rotation:0},{x:0,y:3,rotation:0}],{length:1,width:0.5},[region("junk","debris",square(-0.25,7)),region("scrap","debris",square(-0.25,2.75))]);
  assert.deepEqual(terrainMovementPlan(later).steps.map(step=>[step.id,step.type]),[["scrap","tires"],["scrap","hazard"]]);
});

test("a vehicle moving through a debris Region rolls every tire, takes a D1 hazard and records the phase",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,20)]);
  const restore=dice([6,5,4,1]);
  let report;try{report=await move(1);}finally{restore();}
  assert.match(report,/Car, Scrap \(debris\): tire 1 1d6 \[6\] = 6 - 3: 3 damage, tire 2 1d6 \[5\] = 5 - 3: 2 damage, tire 3 1d6 \[4\] = 4 - 3: 1 damage, tire 4 1d6 \[1\] = 1 - 3: 0 damage/);
  assert.match(report,/Car, Scrap \(debris\): D1 hazard; handling/);
  assert.deepEqual(car.system.tires.map(tire=>tire.value),[6,7,8,9]);
  assert.equal(car.system.turnState.terrainDebrisPhase,phaseKey(saved));
  assert.equal(car.system.handling,2);
});

test("a later segment in the same phase skips debris, but the marker from another phase or encounter does not",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,20)]);
  car.system.turnState={...car.system.turnState,phase:phaseKey(saved),spent:0,terrainDebrisPhase:phaseKey(saved)};
  let report=await move(1);
  assert.doesNotMatch(report,/Scrap/);assert.equal(car.system.handling,3);
  resetGameplay();
  const second=await moving({speed:10});
  terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,20)]);
  second.car.system.turnState={terrainDebrisPhase:"older-encounter:1:1"};
  report=await second.move(1);
  assert.match(report,/Scrap \(debris\): D1 hazard/);
});

test("obstacle Regions apply a D3 hazard and malformed terrain Regions are named in the move result",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,420,30,20)]);
  terrainRegion("Bad pond",{kind:"water"},[rect(0,0,10,10)]);
  terrainRegion("Untagged",undefined,[rect(160,420,30,20)]);
  const report=await move(1);
  assert.match(report,/Car, Pothole \(obstacle\): tire 1 1d6 \[3\] = 3 - 3: 0 damage/);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling 0/);
  assert.match(report,/Bad pond: terrain ignored; Water depth \(feet\) must be a positive number/);
  assert.doesNotMatch(report,/Untagged/);
  assert.equal(car.system.handling,0);
});

test("ditch and fixed-obstacle Regions report GM outcomes without inventing collision results",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Trench",{kind:"ditch",widthFeet:3},[rect(160,420,30,20)]);
  terrainRegion("Tree",{kind:"fixedObstacle",dp:12},[rect(160,400,30,10)]);
  const before=structuredClone(car.system.armor),report=await move(1);
  assert.match(report,/Car, Trench \(ditch\): the vehicle cannot cross; it falls in and hits the far wall at 10 mph; resolve it with the ditch fall control in the GM adjudication panel/);
  assert.match(report,/Car, Tree \(fixed obstacle\): also touched after Trench; not applied/);
  assert.deepEqual(car.system.armor,before);assert.equal(car.system.handling,3);
});

test("a fall reported by movement is resolved by the ditch fall command where the counter stopped",async()=>{
  const {car,counter,move}=await moving({speed:10});
  const trench=terrainRegion("Trench",{kind:"ditch",widthFeet:3},[rect(160,420,30,20)]);
  const front=car.system.armor.front.value;
  assert.match(await move(1),/Trench \(ditch\): the vehicle cannot cross; it falls in/);
  const report=await command("ditchFall",car,{tokenUuid:counter.uuid,regionId:trench.id,phase:phaseKey(saved)});
  assert.match(report,/^Car falls into Trench \(3 ft\) and hits the far wall head-on at 10 mph on the front;/);
  assert.ok(car.system.armor.front.value<=front);assert.equal(car.system.speed,0);
  assert.deepEqual(saved.collisionContacts.map(record=>[record.region,record.status]),[[trench.id,"applied"]]);
});

test("a fixed obstacle reached first is reported and nothing behind it is applied",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,430,30,20)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,405,30,10)]);
  const report=await move(1);
  assert.match(report,/Car, Wall \(fixed obstacle\): contact with a fixed obstacle \(30 DP\); Car, Scrap/);
  assert.match(report,/Car, head-on with Wall: 10 mph impact on the front/);
  assert.match(report,/Car, Scrap \(debris\): also touched after Wall/);
  // The crash into the wall is resolved by the game (issue #22): stopping from 10 mph is a D1 hazard.
  assert.equal(car.system.turnState.terrainDebrisPhase,undefined);assert.equal(car.system.handling,2);
});

test("water and polygon Regions use the vehicle's suspension, and blown tires are not rolled",async()=>{
  const {car,move}=await moving({speed:10});car.system.design.suspension="offroad";car.system.tires[1].value=0;
  terrainRegion("Ford",{kind:"water",depthFeet:2},[{type:"polygon",points:[150,410,200,410,200,440,150,440],hole:false}]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,20)]);
  const report=await move(1);
  assert.match(report,/Car, Ford \(water\): D2 hazard; handling/);
  assert.match(report,/Car, Ford \(water\): 2 ft of water \(limit 3 ft\); maneuvers and braking over D3 are refused in the water; 5 mph comes off at the end of each turn the vehicle ends in the water/);
  assert.match(report,/Scrap \(debris\): tire 1 [^,]*, tire 3 [^,]*, tire 4 /);assert.doesNotMatch(report,/tire 2 1d6/);
});

test("water under one whole half foot of the vehicle's counting depth reports no speed loss",async()=>{
  const {car,move}=await moving({speed:10});car.system.design.suspension="offroad";
  terrainRegion("Ford",{kind:"water",depthFeet:1.75},[{type:"polygon",points:[150,410,200,410,200,440,150,440],hole:false}]);
  const report=await move(1);
  assert.match(report,/Car, Ford \(water\): 1.75 ft of water \(limit 3 ft\); maneuvers and braking over D3 are refused in the water; no speed loss at this depth/);
  assert.doesNotMatch(report,/0 mph comes off/);
});

test("Regions whose elevation range excludes the vehicle are not applied (PR #106 review)",async()=>{
  assert.equal(regionElevationIncludes({bottom:null,top:null},0),true);
  assert.equal(regionElevationIncludes({bottom:100,top:110},0),false);
  assert.equal(regionElevationIncludes({bottom:100,top:110},100),true);
  assert.equal(regionElevationIncludes({bottom:0,top:10},10),false);
  assert.equal(regionElevationIncludes({bottom:0,top:10,topInclusive:true},10),true);
  assert.equal(regionElevationIncludes(undefined,-5),true);
  const {car,move}=await moving({speed:10});
  const high=terrainRegion("Overpass pothole",{kind:"obstacle"},[rect(160,420,30,20)]);
  high.source.elevation={bottom:100,top:110,topInclusive:false};
  const ground=terrainRegion("Ground scrap",{kind:"debris"},[rect(160,420,30,20)]);
  ground.source.elevation={bottom:null,top:null,topInclusive:false};
  const report=await move(1);
  assert.doesNotMatch(report,/Overpass pothole/);
  assert.match(report,/Ground scrap \(debris\): D1 hazard/);
  assert.equal(car.system.handling,2);
});

test("a second entry into a concave Region from outside has no effect, and the move carries on (Sacha's ruling, 2026-12-24)",()=>{
  const path=[{x:0,y:10,rotation:0},{x:0,y:0,rotation:0}],dims={path,length:1,width:0.5};
  // U-shaped water: two arms across the path joined beside it.
  const marsh={id:"marsh",name:"marsh",kind:"water",depthFeet:1,points:[{x:-0.5,y:7},{x:1.2,y:7},{x:1.2,y:4},{x:-0.5,y:4},{x:-0.5,y:4.2},{x:1,y:4.2},{x:1,y:6.8},{x:-0.5,y:6.8}]};
  const junk={id:"junk",name:"junk",kind:"debris",points:[{x:-0.25,y:2},{x:0.25,y:2},{x:0.25,y:2.2},{x:-0.25,y:2.2}]};
  const contacts=detectTerrainRegions(path,{length:1,width:0.5},[marsh,junk]);
  assert.equal(contacts[0].entries,2);
  const plan=terrainMovementPlan(contacts,{speed:20,...dims});
  assert.deepEqual(plan.steps.map(step=>[step.id,step.type,step.difficulty??step.code]),[["marsh","hazard",2],["marsh","note","water-travel"],["junk","tires",undefined],["junk","hazard",1]]);
  assert.equal(plan.debrisTriggered,true);assert.equal(plan.stop,null);
  assert.deepEqual(plan.counted,["marsh","junk"]);
  // The second entry is still found at the true boundary crossing (front at y 4.2, centre at y 4.7).
  assert.equal(contacts[0].entryPoints.length,2);
  assert.ok(Math.abs(contacts[0].entryPoints[1].index-106)<0.02,String(contacts[0].entryPoints[1].index));
});

test("re-entering a Region the vehicle started in has no effect, and later debris and obstacles still count (Sacha's ruling, 2026-12-24)",()=>{
  const path=[{x:0,y:10,rotation:0},{x:0,y:0,rotation:0}],dims={path,length:1,width:0.5};
  const square=(id,kind,y,extra={})=>({id,name:id,kind,...extra,points:[{x:-0.25,y},{x:0.25,y},{x:0.25,y:y+0.2},{x:-0.25,y:y+0.2}]});
  const ditchU={id:"cut",name:"cut",kind:"ditch",widthFeet:1,points:[{x:-0.5,y:10.4},{x:1.2,y:10.4},{x:1.2,y:6},{x:-0.5,y:6},{x:-0.5,y:6.2},{x:1,y:6.2},{x:1,y:10.2},{x:-0.5,y:10.2}]};
  const contacts=detectTerrainRegions(path,{length:1,width:0.5},[ditchU,square("junk","debris",3),square("hole","obstacle",2)]);
  const plan=terrainMovementPlan(contacts,{speed:30,...dims});
  assert.deepEqual(plan.steps.map(step=>[step.id,step.code??step.type]),[["junk","tires"],["junk","hazard"],["hole","tires"],["hole","hazard"]]);
  assert.equal(plan.debrisTriggered,true);assert.equal(plan.stop,null);
});

test("two real movement segments in one phase hit debris only once",async()=>{
  const {car,counter}=await moving({speed:10});
  terrainRegion("First scrap",{kind:"debris"},[rect(160,470,30,10)]);
  terrainRegion("Second scrap",{kind:"debris"},[rect(160,420,30,10)]);
  const half=()=>command("move",car,{kind:"straight",distance:0.5,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  const first=await half(),second=await half();
  assert.match(first,/First scrap \(debris\): D1 hazard/);
  assert.doesNotMatch(second,/scrap/);
  assert.equal(car.system.turnState.terrainDebrisPhase,phaseKey(saved));
  assert.equal(car.system.handling,2);
});

test("Regions outside the token's scene level are left out",()=>{
  const region=terrainRegion("Upper",{kind:"debris"},[rect(0,0,10,10)]);
  const counter={toObject:()=>({elevation:0,level:"defaultLevel0000"})};
  assert.equal(terrainRegionSources(scene,counter).length,1);
  region.includedInLevel=level=>level==="upperLevel000000";
  assert.equal(terrainRegionSources(scene,counter).length,0);
});

test("re-entering a concave water Region after a fixed-obstacle stop is not applied early (PR #106 review; rubble refuses planned moves since #13)",async()=>{
  const {car,move}=await moving({speed:10});
  // U-shaped water: the car starts in the lower arm, leaves it, meets a wall,
  // then reaches the upper arm.
  terrainRegion("Marsh",{kind:"water",depthFeet:1},[{type:"polygon",points:[150,400,230,400,230,620,150,620,150,580,210,580,210,420,150,420],hole:false}]);
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[rect(160,440,30,10)]);
  const report=await move(1);
  assert.doesNotMatch(report,/D2 hazard/);
  // The Marsh was under the car as the move began, so touching it again after the stop has no effect to report.
  assert.doesNotMatch(report,/Marsh/);
  assert.match(report,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/);
  // The crash into the heap is resolved by the game (issue #22): stopping from 10 mph is a D1 hazard.
  assert.equal(car.system.handling,2);
  const plan=terrainMovementPlan([{id:"d",kind:"ditch",region:{name:"d",widthFeet:1},startedInside:true,entered:true,entries:1}],{speed:30});
  assert.deepEqual(plan.steps,[]);
});

const field=(kind,y,height=10)=>roadDrawing({x:150,y,rotation:0,shape:{width:50,height},flags:{"ballistic-asphalt":{hazard:{kind,created:1,checked:[]}}}});

test("road fields beyond a terrain stop are reported, not applied, and mines are not consumed (PR #106 review)",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,430,30,20)]);
  const spikes=field("spikes",405),mines=field("mine",400,15);
  const report=await move(1);
  assert.match(report,/Car, Wall \(fixed obstacle\): contact with a fixed obstacle/);
  assert.match(report,/Car, tire spikes: touched after Wall; not applied/);
  assert.match(report,/Car, mines: touched after Wall; not applied/);
  assert.doesNotMatch(report,/trigger|tire strike|detonated/);
  assert.deepEqual(car.system.tires.map(tire=>tire.value),[9,9,9,9]);
  assert.ok(scene.drawings.includes(mines));
  assert.deepEqual(spikes.flags["ballistic-asphalt"].hazard.checked,[]);
});

test("a road field reached before the terrain stop still applies",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,405,30,10)]);
  field("spikes",440);
  const report=await move(1);
  assert.match(report,/Car, tire spikes: direct contact; trigger 1d6 \[3\] = 3, tire strike/);
  assert.match(report,/Car, Wall \(fixed obstacle\): contact with a fixed obstacle/);
  assert.doesNotMatch(report,/touched after/);
  assert.ok(car.system.tires.some(tire=>tire.value<9));
});

test("after a terrain stop, oil under the saved final pose does not add to earlier terrain hazards",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,460,30,10)]);
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,430,30,20)]);
  field("oil",400,20);
  const report=await move(1);
  assert.match(report,/Car, oil: touched after Wall; not applied/);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling 0/);
  // The crash into the wall adds its own D1 (issue #22).
  assert.equal(car.system.handling,-1);
});

test("oil at an earlier terrain contact still adds D2 when a stop follows (PR #106 review)",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,460,30,10)]);
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,405,30,10)]);
  field("oil",455,20);
  const report=await move(1);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling -2/);
  assert.match(report,/Car, Wall \(fixed obstacle\): contact with a fixed obstacle/);
  // The crash into the wall adds its own D1, and the oil its D2 on that hazard too (issue #22).
  assert.equal(car.system.handling,-5);
});

test("a tire lost to debris before a wall is not modified by oil beyond the wall (PR #106 review)",async()=>{
  const run=async withOil=>{
    resetGameplay();
    const {car,move}=await moving({speed:10});
    // Dual rear-left pair: losing one tire is a D2 hazard without a bare corner.
    car.system.tires=[{label:"Inner",corner:"rear-left",value:1,max:9},{label:"Outer",corner:"rear-left",value:9,max:9},{label:"Front left",corner:"front-left",value:9,max:9},{label:"Front right",corner:"front-right",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
    terrainRegion("Scrap",{kind:"debris"},[rect(160,460,30,10)]);
    terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,430,30,20)]);
    if(withOil)field("oil",400,20);
    const restore=dice([6,1,1,1,1]);
    let report;try{report=await move(1);}finally{restore();}
    assert.match(report,/Car, rear-left: handling/);
    assert.equal(car.system.tires[0].value,0);
    return {report,handling:car.system.handling};
  };
  const dry=await run(false),oiled=await run(true);
  // The crash into the wall adds its own D1 (issue #22).
  assert.equal(dry.handling,-1);
  assert.equal(oiled.handling,dry.handling);
  assert.match(oiled.report,/Car, oil: touched after Wall; not applied/);
});

test("a tire lost to spikes before a wall is not modified by oil beyond the wall",async()=>{
  const run=async withOil=>{
    resetGameplay();
    const {car,move}=await moving({speed:10});
    car.system.tires=[{label:"Inner",corner:"rear-left",value:1,max:9},{label:"Outer",corner:"rear-left",value:9,max:9},{label:"Front left",corner:"front-left",value:9,max:9},{label:"Front right",corner:"front-right",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
    field("spikes",470,10);
    terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,430,30,20)]);
    if(withOil)field("oil",400,20);
    const report=await move(1);
    assert.match(report,/tire spikes: direct contact; trigger 1d6 \[3\] = 3, tire strike/);
    assert.match(report,/Car, rear-left: handling/);
    return car.system.handling;
  };
  assert.equal(await run(true),await run(false));
});

test("a mine struck mid-move detonates at its contact pose, not the final pose (agent-review)",async()=>{
  const run=async withOil=>{
    resetGameplay();
    const {car,move}=await moving({speed:100});
    // Dual front-left pair so a lost tire raises a tire-loss hazard.
    car.system.tires=[{label:"Inner",corner:"front-left",value:1,max:9},{label:"Outer",corner:"front-left",value:9,max:9},{label:"Front right",corner:"front-right",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
    const mine=field("mine",470,10);
    if(withOil)field("oil",300,20);
    const report=await move(2);
    assert.match(report,/Car, mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
    assert.ok(!scene.drawings.includes(mine));
    return {report,handling:car.system.handling,tires:car.system.tires.map(tire=>tire.value)};
  };
  const dry=await run(false),oiled=await run(true);
  // Oil lies only under the final pose, so the mine's control checks ignore it.
  assert.equal(oiled.handling,dry.handling);
  // The 1 in blast check is measured at the contact: the front tires on the
  // mine are hit. Measured at the final pose they would be 1.7 in away.
  assert.equal(dry.tires[1],6);assert.equal(dry.tires[2],6);
});

// Chronological zone processing: one path-ordered loop over terrain and road fields.
const order=(report,...patterns)=>patterns.map(pattern=>{const at=report.search(pattern);assert.ok(at>=0,`missing ${pattern}`);return at;});

test("chronology: a terrain Region reached first resolves before a later road field",async()=>{
  const {move}=await moving({speed:10});
  terrainRegion("Scrap",{kind:"debris"},[rect(160,460,30,10)]);
  field("spikes",420,10);
  const [debris,spikes]=order(await move(1),/Car, Scrap \(debris\): tire 1/,/Car, tire spikes: direct contact/);
  assert.ok(debris<spikes);
});

test("chronology: a road field reached first resolves before a later terrain Region",async()=>{
  const {move}=await moving({speed:10});
  field("spikes",460,10);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,10)]);
  const [spikes,debris]=order(await move(1),/Car, tire spikes: direct contact/,/Car, Scrap \(debris\): tire 1/);
  assert.ok(spikes<debris);
});

test("chronology: a field just before a re-entry boundary resolves, and the re-entry itself has no effect",async()=>{
  const {car,move}=await moving({speed:10});
  // Start in the lower arm of a U-shaped water Region; the front re-enters the
  // upper arm at y 420 px after 0.80 in. Spikes are touched at y 422 px, after
  // 0.78 in: 0.02 in earlier, inside the 0.05 in a rounded-down re-entry would lose.
  terrainRegion("Marsh",{kind:"water",depthFeet:1},[{type:"polygon",points:[150,400,230,400,230,620,150,620,150,580,210,580,210,420,150,420],hole:false}]);
  field("spikes",412,10);
  const report=await move(1);
  assert.match(report,/Car, tire spikes: direct contact/);
  assert.doesNotMatch(report,/Marsh/);
  assert.doesNotMatch(report,/tire spikes: touched after/);
  assert.ok(car.system.tires.every(tire=>tire.value===6));
});

test("chronology: an early terrain stop suppresses every later terrain and road-field event",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[rect(160,460,30,10)]);
  // Spikes within 1/4 in only after 0.45 in, beyond the stop at 0.3 in.
  field("spikes",420,10);
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,400,30,10)]);
  const report=await move(1);
  assert.match(report,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/);
  assert.match(report,/Car, tire spikes: touched after Heap; not applied/);
  assert.match(report,/Car, Pothole \(obstacle\): also touched after Heap; not applied/);
  // The crash into the wall is resolved by the game (issue #22): stopping from 10 mph is a D1 hazard.
  assert.deepEqual(car.system.tires.map(tire=>tire.value),[9,9,9,9]);assert.equal(car.system.handling,2);
});

test("chronology: losing control at one event suppresses later events in the move",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,460,30,10)]);
  field("spikes",380,10);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,340,30,10)]);
  const report=await move(2);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling -6; unavoidable control loss/);
  assert.ok(car.system.turnState.crash);
  assert.match(report,/Car, tire spikes: touched after loss of control at Pothole; not applied/);
  assert.match(report,/Car, Scrap \(debris\): also touched after loss of control at Pothole; not applied/);
  assert.equal(car.system.turnState.terrainDebrisPhase,undefined);
});

test("chronology tie policy: at the same position terrain resolves before road fields, then scene order",async()=>{
  // Both touched at the start of the move (position 0): the wall stops the
  // move first, so the spikes at the same position are not applied.
  let {car,move}=await moving({speed:10});
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,580,30,30)]);
  field("spikes",590,10);
  let report=await move(1);
  const [wall,spikes]=order(report,/Car, Wall \(fixed obstacle\): contact/,/Car, tire spikes: touched after Wall; not applied/);
  assert.ok(wall<spikes);assert.deepEqual(car.system.tires.map(tire=>tire.value),[9,9,9,9]);
  // Two road fields at the same position resolve in scene (Drawing) order.
  for(const kinds of [["paint","spikes"],["spikes","paint"]]) {
    resetGameplay();({move}=await moving({speed:10}));
    for(const kind of kinds)field(kind,590,10);
    report=await move(1);
    const [first,second]=order(report,new RegExp(`Car, ${kinds[0]==="paint"?"paint":"tire spikes"}: direct contact`),new RegExp(`Car, ${kinds[1]==="paint"?"paint":"tire spikes"}: direct contact`));
    assert.ok(first<second);
  }
});

test("chronology: overlapping tire damage resolves in path order, each under its own conditions",async()=>{
  const layout=async({spikesFirst,oil})=>{
    resetGameplay();
    const {car,move}=await moving({speed:10});
    car.system.tires=[{label:"Inner",corner:"rear-left",value:3,max:9},{label:"Outer",corner:"rear-left",value:9,max:9},{label:"Front left",corner:"front-left",value:9,max:9},{label:"Front right",corner:"front-right",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
    if(spikesFirst){field("spikes",460,10);terrainRegion("Scrap",{kind:"debris"},[rect(160,420,30,10)]);}
    else{terrainRegion("Scrap",{kind:"debris"},[rect(160,460,30,10)]);field("spikes",420,10);}
    // Oil only under the counter at the first contact (front at y 470 px).
    if(oil)field("oil",560,10);
    const report=await move(1);
    return {report,handling:car.system.handling,debrisLine:report.match(/Car, Scrap \(debris\): tire[^;]*/)[0]};
  };
  // Spikes first destroy the inner tire (3 damage), so the later debris roll skips it.
  const spikes=await layout({spikesFirst:true,oil:false});
  assert.doesNotMatch(spikes.debrisLine,/tire 1 1d6/);
  // Debris first rolls the inner tire (1d6 - 3 = 0) before the spikes destroy it.
  const debris=await layout({spikesFirst:false,oil:false});
  assert.match(debris.debrisLine,/tire 1 1d6 \[3\] = 3 - 3: 0 damage/);
  // The spikes' tire loss resolves where the spikes were hit: oil there adds D2.
  const oiled=await layout({spikesFirst:true,oil:true});
  assert.equal(spikes.handling-oiled.handling,2);
});

test("chronology: debris the car started on is silent when re-entered; fresh debris beyond a loss of control is still listed (pre-review)",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  // U-shaped debris: the car starts in the lower arm, leaves it and re-enters
  // the upper arm (y 420 px) before losing control at the pothole (y 370 px).
  terrainRegion("Junk",{kind:"debris"},[{type:"polygon",points:[150,400,230,400,230,620,150,620,150,580,210,580,210,420,150,420],hole:false}]);
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,360,30,10)]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,330,30,10)]);
  terrainRegion("Litter",{kind:"debris"},[rect(160,310,30,10)]);
  const report=await move(2);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling -6; unavoidable control loss/);
  assert.doesNotMatch(report,/Junk/);
  assert.match(report,/Car, Scrap \(debris\): also touched after loss of control at Pothole; not applied/);
  assert.match(report,/Car, Litter \(debris\): also touched after loss of control at Pothole; not applied/);
  assert.equal(car.system.turnState.terrainDebrisPhase,undefined);
  // Without the loss of control, the later fresh debris is hit.
  resetGameplay();
  const calm=await moving({speed:100});
  terrainRegion("Junk",{kind:"debris"},[{type:"polygon",points:[150,400,230,400,230,620,150,620,150,580,210,580,210,420,150,420],hole:false}]);
  terrainRegion("Scrap",{kind:"debris"},[rect(160,330,30,10)]);
  const settled=await calm.move(2);
  assert.match(settled,/Car, Scrap \(debris\): D1 hazard/);
  assert.doesNotMatch(settled,/Junk/);
});

test("chronology: debris after a stop is not listed once debris has already hit this phase (pre-review)",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Scrap",{kind:"debris"},[rect(160,470,30,10)]);
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[rect(160,440,30,10)]);
  terrainRegion("Litter",{kind:"debris"},[rect(160,420,30,10)]);
  const report=await move(1);
  assert.match(report,/Car, Scrap \(debris\): D1 hazard/);
  assert.match(report,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/);
  assert.doesNotMatch(report,/Litter/);
  const later=terrainEventResolver({speed:10,debrisTriggeredThisPhase:true});
  const contact={id:"litter",kind:"debris",region:{name:"Litter"},startedInside:false};
  assert.equal(later.next({contact,index:2,pose:{x:0,y:0,rotation:0},first:true},"Heap"),null);
});

test("chronology: a Region re-entered after a loss of control is noted once",()=>{
  const resolver=terrainEventResolver({speed:30});
  const contact={id:"hole",kind:"obstacle",region:{name:"Hole"},startedInside:false};
  const first=resolver.next({contact,index:3,pose:{x:0,y:0,rotation:0},first:true},"loss of control at Oil");
  assert.deepEqual(first.steps,[{type:"note",id:"hole",name:"Hole",kind:"obstacle",code:"after-stop",after:"loss of control at Oil"}]);
  assert.equal(resolver.next({contact,index:5,pose:{x:0,y:0,rotation:0},first:false},"loss of control at Oil"),null);
  assert.equal(resolver.debrisTriggered,false);
  // The Region that caused the stop is not listed as touched after itself.
  const marsh={id:"marsh",kind:"water",region:{name:"Marsh",depthFeet:1},startedInside:false};
  assert.equal(terrainEventResolver({speed:30}).next({contact:marsh,index:9,pose:{x:0,y:0,rotation:0},first:false},"Marsh","marsh"),null);
});

test("chronology: field occupancy is recorded where control was lost, not at the planned end (pre-review)",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  // Paint under the counter from the start up to y 420 px; the planned end
  // (front at y 300 px) is off it, the loss-of-control pose is on it.
  const paint=field("paint",420,180);
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,460,30,10)]);
  const report=await move(2);
  assert.match(report,/Car, Pothole \(obstacle\): D3 hazard; handling -6; unavoidable control loss/);
  assert.deepEqual(paint.flags["ballistic-asphalt"].hazard.checked,[car.uuid]);
});

test("chronology: a field already checked is not an event, so a tied stop does not report it (pre-review)",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,580,30,30)]);
  const spikes=field("spikes",590,10);
  spikes.flags["ballistic-asphalt"].hazard.checked=[car.uuid];
  const report=await move(1);
  assert.match(report,/Car, Wall \(fixed obstacle\): contact/);
  assert.doesNotMatch(report,/tire spikes/);
  assert.deepEqual(spikes.flags["ballistic-asphalt"].hazard.checked,[car.uuid]);
});

test("chronology: a fixed obstacle grazed at the start and left stops the move at its re-entry, not at the start (pre-review; planned moves into rubble are refused since #13)",async()=>{
  const {car,move}=await moving({speed:10});
  // The lower arm overlaps the rear edge by 0.02 in and is clear at the first
  // sample; spikes come next; the upper arm is re-entered at y 420 px.
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[{type:"polygon",points:[150,400,230,400,230,620,150,620,150,598,210,598,210,420,150,420],hole:false}]);
  field("spikes",460,10);
  const report=await move(1);
  const [spikes,heap]=order(report,/Car, tire spikes: direct contact; trigger 1d6 \[3\] = 3, tire strike/,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/);
  assert.ok(spikes<heap);
  assert.ok(car.system.tires.some(tire=>tire.value<9));
});

test("chronology tie policy holds mid-move where a Region and a road field share an edge",async()=>{
  const {car,move}=await moving({speed:10});
  // Both lower edges at y 470 px: reached together after 0.3 in.
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[rect(160,460,30,10)]);
  field("paint",460,10);
  const report=await move(1);
  const [heap,paint]=order(report,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/,/Car, paint: touched after Heap; not applied/);
  assert.ok(heap<paint);
  assert.equal(car.system.turnState.paintedUntil,undefined);
});

test("tied Regions keep scene order whatever their contact order",async()=>{
  for(const names of [["Wall","Heap"],["Heap","Wall"]]) {
    resetGameplay();
    const {move}=await moving({speed:10});
    // Both lower edges at y 470 px; the narrower Region is listed first in contacts.
    for(const name of names)terrainRegion(name,{kind:"fixedObstacle",dp:30},[name==="Wall"?rect(160,460,30,10):rect(170,460,10,10)]);
    const report=await move(1);
    const label={Wall:"Wall \\(fixed obstacle\\)",Heap:"Heap \\(fixed obstacle\\)"};
    assert.match(report,new RegExp(`Car, ${label[names[1]]}: also touched after ${names[0]}; not applied`));
  }
  const contacts=[{id:"b",kind:"debris",region:{name:"b"},entered:true,entries:1,entryPoints:[{index:5.001,pose:{x:0,y:0,rotation:0}}],firstContactIndex:5.001},{id:"a",kind:"debris",region:{name:"a"},entered:true,entries:1,entryPoints:[{index:5.003,pose:{x:0,y:0,rotation:0}}],firstContactIndex:5.003}];
  assert.deepEqual(terrainEventCandidates(contacts,[contacts[1].region,contacts[0].region]).map(candidate=>[candidate.contact.id,candidate.order]),[["a",0],["b",1]]);
});

test("spikes reached by proximity before a terrain stop apply as an adjacent contact when direct contact lies beyond it (Codex review)",async()=>{
  const run=async distance=>{
    resetGameplay();
    const {car,move}=await moving({speed:10});
    // Spikes within 1/4 in after 0.25 in, the wall at 0.30 in, direct contact at 0.50 in.
    field("spikes",440,10);
    if(distance>0.3)terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,460,30,10)]);
    const restore=dice([1]);
    try{return {car,report:await move(distance)};}finally{restore();}
  };
  const {car,report}=await run(1);
  const [spikes,wall]=order(report,/Car, tire spikes: adjacent contact; trigger 1d6 \[1\] = 1, tire strike/,/Car, Wall \(fixed obstacle\): contact/);
  assert.ok(spikes<wall);
  assert.doesNotMatch(report,/tire spikes: (direct contact|touched after)/);
  assert.ok(car.system.tires.some(tire=>tire.value<9));
  // The same result as stopping the move just short of the wall.
  const short=await run(0.3);
  assert.match(short.report,/Car, tire spikes: adjacent contact; trigger 1d6 \[1\] = 1, tire strike/);
  assert.deepEqual(car.system.tires.map(tire=>tire.value),short.car.system.tires.map(tire=>tire.value));
});

test("spikes reached by proximity before a loss of control apply as an adjacent contact, and a reached direct contact stays direct",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  field("spikes",440,10);
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,460,30,10)]);
  const report=await move(2);
  const [pothole,spikes]=order(report,/Car, Pothole \(obstacle\): D3 hazard; handling -6; unavoidable control loss/,/Car, tire spikes: adjacent contact/);
  assert.ok(pothole<spikes);
  assert.doesNotMatch(report,/tire spikes: (direct contact|touched after)/);
  resetGameplay();
  const clear=await moving({speed:10});
  field("spikes",440,10);
  assert.match(await clear.move(1),/Car, tire spikes: direct contact/);
});

test("proximity contacts before a terrain stop resolve in path order and stop at a loss of control (pre-review)",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  car.system.tires.forEach(tire=>{tire.value=3;});
  // Drawing order is the reverse of path order: the first spikes in scene
  // order are within 1/4 in after 0.40 in, the second after 0.25 in. The wall
  // is at 0.45 in, before either direct contact.
  const later=field("spikes",425,10),earlier=field("spikes",440,10);
  terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,445,30,10)]);
  const restore=dice([1]);
  let report;try{report=await move(1);}finally{restore();}
  // The earlier spikes strike, destroy the tires and cost control.
  const [strike,loss,skipped,wall]=order(report,/Car, tire spikes: adjacent contact; trigger 1d6 \[1\] = 1, tire strike/,/unavoidable control loss/,/Car, tire spikes: touched after loss of control at tire spikes; not applied/,/Car, Wall \(fixed obstacle\): also touched after loss of control at tire spikes; not applied/);
  assert.ok(strike<loss&&loss<skipped&&skipped<wall);
  assert.equal(report.match(/adjacent contact/g).length,1);
  assert.doesNotMatch(report,/contact with a fixed obstacle/);
  assert.deepEqual(earlier.flags["ballistic-asphalt"].hazard.checked,[car.uuid]);
  assert.deepEqual(later.flags["ballistic-asphalt"].hazard.checked,[]);
});

test("after a loss of control, deferred proximity contacts stop at the first one that costs control (pre-review)",async()=>{
  const {car,move}=await moving({speed:100});
  car.system.handling=-3;
  car.system.tires.forEach(tire=>{tire.value=3;});
  // Spikes within 1/4 in after 0.25 in and 0.40 in, direct at 0.50 in and
  // 0.65 in; the pothole at 0.45 in costs control first. No terrain stop.
  const later=field("spikes",425,10),earlier=field("spikes",440,10);
  terrainRegion("Pothole",{kind:"obstacle"},[rect(160,445,30,10)]);
  // The pothole's four tire rolls do no damage and its crash takes a direction
  // roll; the first spikes then strike.
  const restore=dice([3,3,3,3,3,1]);
  let report;try{report=await move(2);}finally{restore();}
  const [pothole,strike,skipped]=order(report,/Car, Pothole \(obstacle\): D3 hazard; handling -6; unavoidable control loss/,/Car, tire spikes: adjacent contact; trigger 1d6 \[1\] = 1, tire strike/,/Car, tire spikes: touched after loss of control at Pothole; not applied/);
  assert.ok(pothole<strike&&strike<skipped);
  assert.equal(report.match(/adjacent contact/g).length,1);
  assert.equal(report.match(/tire spikes: touched after/g).length,1);
  assert.deepEqual(later.flags["ballistic-asphalt"].hazard.checked,[]);
});

test("a proximity edge tied with a terrain stop follows the tie rule: terrain first, so the spikes are not reached (agent-review)",async()=>{
  const {car,move}=await moving({speed:10});
  // The wall's lower edge and the spikes' 1/4 in proximity edge are both at y 470 px.
  terrainRegion("Heap",{kind:"fixedObstacle",dp:30},[rect(160,460,30,10)]);
  field("spikes",435,10);
  const restore=dice([1]);
  let report;try{report=await move(1);}finally{restore();}
  const [heap,spikes]=order(report,/Car, Heap \(fixed obstacle\): contact with a fixed obstacle/,/Car, tire spikes: touched after Heap; not applied/);
  assert.ok(heap<spikes);
  assert.doesNotMatch(report,/adjacent contact|tire strike/);
  assert.deepEqual(car.system.tires.map(tire=>tire.value),[9,9,9,9]);
});

test("the shared tie rule orders positions within 0.0002 in by rank, then scene order",()=>{
  const items=[{field:1,index:5.002,order:0},{terrain:1,index:5.0,order:1},{terrain:1,index:5.003,order:0},{field:1,index:4.99,order:3}];
  assert.deepEqual(orderByPosition(items).map(item=>[item.terrain?"t":"f",item.order]),[["f",3],["t",0],["t",1],["f",0]]);
  assert.equal(precedes({field:1,index:5.001,order:0},{terrain:1,index:5.0,order:9}),false);
  assert.equal(precedes({field:1,index:4.995,order:9},{terrain:1,index:5.0,order:0}),true);
  assert.equal(precedes({field:1,index:5.001,order:1},{field:1,index:5.0,order:2}),true);
  assert.equal(precedes({field:1,index:4.999,order:3},{field:1,index:5.0,order:2}),false);
});

test("an event between a proximity contact and a terrain stop resolves after it, in path order (pre-review)",async()=>{
  const layout=async({lose})=>{
    resetGameplay();
    const {car,move}=await moving({speed:lose?100:10});
    if(lose){car.system.handling=-3;car.system.tires.forEach(tire=>{tire.value=3;});}
    // Spikes within 1/4 in after 0.25 in (direct at 0.50 in), debris at 0.30 in, the wall at 0.45 in.
    field("spikes",440,10);
    terrainRegion("Scrap",{kind:"debris"},[rect(160,460,30,10)]);
    terrainRegion("Wall",{kind:"fixedObstacle",dp:30},[rect(160,445,30,10)]);
    const restore=dice([1]);
    try{return {car,report:await move(1)};}finally{restore();}
  };
  const calm=await layout({lose:false});
  const [spikes,debris,wall]=order(calm.report,/Car, tire spikes: adjacent contact; trigger 1d6 \[1\] = 1, tire strike/,/Car, Scrap \(debris\): tire 1/,/Car, Wall \(fixed obstacle\): contact/);
  assert.ok(spikes<debris&&debris<wall);
  // Losing control at the spikes withholds the debris after them.
  const lost=await layout({lose:true});
  const [strike,after]=order(lost.report,/Car, tire spikes: adjacent contact/,/Car, Scrap \(debris\): also touched after loss of control at tire spikes; not applied/);
  assert.ok(strike<after);
  assert.doesNotMatch(lost.report,/Scrap \(debris\): tire 1|D1 hazard/);
  assert.equal(lost.car.system.turnState.terrainDebrisPhase,undefined);
});

test("deep water applies its D2 hazard, stops automation and withholds a later road field",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Pond",{kind:"water",depthFeet:2},[rect(150,460,60,20)]);
  field("paint",420,10);
  const report=await move(1);
  const [hazard,stall,paint]=order(report,/Car, Pond \(water\): D2 hazard/,/Car, Pond \(water\): 2 ft exceeds the 1.5 ft limit; the vehicle drowns out/,/Car, paint: touched after Pond; not applied/);
  assert.ok(hazard<stall&&stall<paint);
  assert.equal(car.system.handling,1);
  assert.equal(car.system.turnState.paintedUntil,undefined);
});

test("terrain effects are applied only through contact-pose callbacks",async()=>{
  const actor={name:"Car",system:{tires:[{corner:"front-left",value:1,max:9}],turnState:{}},async update(){}};
  const pose={x:1,y:2,rotation:30},calls=[];
  const event={id:"j",name:"Junk",kind:"debris",index:3,pose,debrisHit:false,steps:[{type:"tires",id:"j",name:"Junk",kind:"debris",pose},{type:"hazard",id:"j",name:"Junk",kind:"debris",difficulty:1,pose}]};
  const roll=async()=>({total:6,dice:[6]}),rollReport=()=>"1d6 [6] = 6";
  const reports=await resolveTerrainEvent(actor,event,"p",{roll,rollReport,tiresAt:async(tires,at)=>{calls.push(["tires",at,tires[0].value]);return [];},hazardAt:async(difficulty,at)=>{calls.push(["hazard",at,difficulty]);return "ok";}});
  assert.deepEqual(calls,[["tires",pose,0],["hazard",pose,1]]);
  assert.match(reports.at(-1),/D1 hazard; ok/);
  event.steps=[{type:"hazard",id:"j",name:"Junk",kind:"debris",difficulty:1}];
  await assert.rejects(resolveTerrainEvent(actor,event,"p",{roll,rollReport,tiresAt:async()=>[],hazardAt:async()=>""}),/contact position/);
});

test("only a GM can store validated terrain data on a Region",async()=>{
  const region=terrainRegion("Creek",undefined,[rect(0,0,10,10)]);
  await assert.rejects(configureTerrainRegion(region,{kind:"water",depthFeet:1},owner),/GM/);
  await assert.rejects(configureTerrainRegion(region,{kind:"water"},gm),error=>error instanceof RangeError&&error.message==="Terrain was not set: Water depth (feet) must be a positive number.");
  await assert.rejects(configureTerrainRegion({documentName:"Drawing"},{kind:"debris"},gm),/Region/);
  const round=terrainRegion("Round",undefined,[{type:"ellipse",x:0,y:0,radiusX:5,radiusY:5}]);
  await assert.rejects(configureTerrainRegion(round,{kind:"debris"},gm),/Terrain was not set: .*ellipse/);
  assert.equal(round.getFlag("ballistic-asphalt","terrain"),undefined);
  await configureTerrainRegion(region,{kind:"water",depthFeet:1,note:"x"},gm);
  assert.deepEqual(region.getFlag("ballistic-asphalt","terrain"),{kind:"water",depthFeet:1});
  await configureTerrainRegion(region,{kind:"ditch",widthFeet:3},gm);
  assert.deepEqual(region.getFlag("ballistic-asphalt","terrain"),{kind:"ditch",widthFeet:3,hasRamp:false});
  await configureTerrainRegion(region,null,gm);
  assert.equal(region.getFlag("ballistic-asphalt","terrain"),undefined);
});

// Sacha's ruling, 2026-12-24 (Classic pp. 22-24): each obstacle, debris, water or ditch Region counts once per
// phase, across every move the vehicle makes in that phase, including one it was on when the phase began.
// A U-shaped Region (px): arms across the car's path at y `lower` and y `upper`, joined beside it at x 220-230.
const uShape=(upper,lower,arm=10)=>[{type:"polygon",points:[150,upper,230,upper,230,lower+arm,150,lower+arm,150,lower,220,lower,220,upper+arm,150,upper+arm],hole:false}];

test("an obstacle the car was on when the phase began has no effect when a later move that phase enters it again",async()=>{
  const {car,move}=await moving({speed:10});
  // The car (y 500-600) starts on the lower arm (580-590), leaves it in the first half-inch and meets the upper arm (405-415) in the second.
  const hole=terrainRegion("Hole",{kind:"obstacle"},uShape(405,580));
  const first=await move(0.5);
  assert.doesNotMatch(first,/Hole/);
  assert.deepEqual(car.system.turnState.terrainCounted,{phase:phaseKey(saved),ids:[hole.id]});
  const second=await move(0.5);
  assert.doesNotMatch(second,/Hole|D3/);
  assert.ok(car.system.tires.every(tire=>tire.value===9));assert.equal(car.system.handling,3);
});

test("an obstacle entered in one move counts once: entering it again in a later move that phase has no effect",async()=>{
  const {car,move}=await moving({speed:100});
  // Entered at the start of the first move (arm 490-495), left by its end, met again (arm 320-330) in the second.
  const hole=terrainRegion("Hole",{kind:"obstacle"},uShape(320,490,5));
  const first=await move(1.25);
  assert.match(first,/Car, Hole \(obstacle\): D3 hazard/);
  const handling=car.system.handling,tires=car.system.tires.map(tire=>tire.value);
  const second=await move(0.75);
  assert.doesNotMatch(second,/Hole/);
  assert.equal(car.system.handling,handling);assert.deepEqual(car.system.tires.map(tire=>tire.value),tires);
  assert.deepEqual(car.system.turnState.terrainCounted.ids,[hole.id]);
});

test("a different, deeper water Region still resolves after the first was met; the first stays silent",async()=>{
  const {car,move}=await moving({speed:100});
  terrainRegion("Puddle",{kind:"water",depthFeet:0.5},uShape(320,490,5));
  terrainRegion("Pond",{kind:"water",depthFeet:1},[rect(150,340,50,10)]);
  const first=await move(1.25);
  assert.match(first,/Car, Puddle \(water\): 0\.5 ft of water/);
  const second=await move(0.75);
  assert.match(second,/Car, Pond \(water\): D2 hazard/);
  assert.doesNotMatch(second,/Puddle/);
});

test("Regions met in an earlier phase count again in a new phase",async()=>{
  const {car,move}=await moving({speed:10});
  const hole=terrainRegion("Hole",{kind:"obstacle"},[rect(160,470,30,10)]);
  car.system.turnState={...car.system.turnState,terrainCounted:{phase:"older-encounter:1:1",ids:[hole.id]}};
  assert.match(await move(1),/Car, Hole \(obstacle\): D3 hazard/);
  assert.deepEqual(car.system.turnState.terrainCounted,{phase:phaseKey(saved),ids:[hole.id]});
});

test("a record of terrain met this phase that does not save is reported for the GM",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Hole",{kind:"obstacle"},[rect(160,470,30,10)]);
  const update=car.update;car.update=async function(patch,...rest){return Object.hasOwn(patch,"system.turnState.terrainCounted")?undefined:update.call(this,patch,...rest);};
  const report=await move(1);
  assert.match(report,/Car, Hole \(obstacle\): D3 hazard/);
  assert.match(report,/Car: the terrain it has met this phase was not confirmed saved; a later move this phase may count it again, so the GM checks repeat entries/);
});

test("a jump landing's ground is fresh, and what it reaches is added to the phase's record",()=>{
  const resolver=terrainEventResolver({speed:30,countedThisPhase:["hole"]});
  const pose={x:0,y:0,rotation:0};
  // Already met this phase: no effect, even as a first entry.
  assert.equal(resolver.next({contact:{id:"hole",kind:"obstacle",region:{name:"Hole"}},index:1,pose,first:true}),null);
  const pond=resolver.next({contact:{id:"pond",kind:"water",region:{name:"Pond",depthFeet:1}},index:2,pose,first:true});
  assert.equal(pond.steps[0].difficulty,2);assert.deepEqual(pond.counted,["hole","pond"]);
  assert.deepEqual(resolver.counted,["hole","pond"]);
});

// Notes from #284's review (Refs #13).
test("a roll records the Regions under the counter where it began, so a later move that phase does not count them again",async()=>{
  const {car,counter}=await moving({speed:10});
  const hole=terrainRegion("Pothole",{kind:"obstacle"},[rect(0,300,600,400)]);
  car.system.turnState={...car.system.turnState,phase:phaseKey(saved),crash:{kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null}};
  const report=await command("crash",car,{tokenUuid:counter.uuid});
  assert.doesNotMatch(report,/Pothole/);
  assert.deepEqual(car.system.turnState.terrainCounted,{phase:phaseKey(saved),ids:[hole.id]});
});

test("an unconfirmed record of terrain met is still reported when the move's terrain effects then fail",async()=>{
  const {car,move}=await moving({speed:10});
  terrainRegion("Hole",{kind:"obstacle"},[rect(160,470,30,10)]);
  const notices=gmNotices();
  const update=car.update;car.update=async function(patch,...rest){return Object.hasOwn(patch,"system.turnState.terrainCounted")?undefined:update.call(this,patch,...rest);};
  // The obstacle's tire roll fails after the record was written without saving.
  const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){if(this.formula==="1d6")throw new Error("dice tray closed");return super.evaluate();}};
  try{await assert.rejects(move(1),/dice tray closed/);}finally{globalThis.Roll=Base;}
  assert.deepEqual(notices.filter(text=>/not confirmed saved/.test(text)),["Car: the terrain it has met this phase was not confirmed saved; a later move this phase may count it again, so the GM checks repeat entries."]);
});

test("a surface that cannot be read at one hazard falls back to the recorded surface, once, without stopping the move",async()=>{
  const {car,counter}=await moving({speed:10});
  terrainRegion("Lot",{kind:"gravel"},[rect(0,0,600,800)]);
  const notices=gmNotices();
  const reader=surfaceReader(car,counter,{tokenPose:()=>({scale:100,length:1,width:0.5,pose:{x:1.75,y:5.5,rotation:0}})});
  assert.equal(reader({x:1.75,y:5,rotation:0}),"gravel");
  // A position that cannot be read: no surface, so the caller keeps the recorded one; later hazards do too.
  assert.equal(reader({x:NaN,y:5,rotation:0}),null);
  assert.equal(reader({x:1.75,y:5,rotation:0}),null);
  assert.equal(notices.length,1);assert.match(notices[0],/^Car: the surface under a hazard could not be read \(.+\); the recorded surface was used\.$/);
});
