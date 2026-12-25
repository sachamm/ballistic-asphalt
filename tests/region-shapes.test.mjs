// SPDX-License-Identifier: GPL-3.0-only
// Issue #13: terrain Regions of any Foundry v14 shape are read through Foundry's own outline (the client
// RegionDocument's polygonTree) when the saved-data conversion does not read them exactly. A Region that makes
// more than one area, or has a hole, is still reported. Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {sceneTerrainRegions,terrainTagAdmission} from "../module/rules/terrain-scene.mjs";
import {configureTerrainRegion,regionOutline,terrainRegionSources} from "../module/services/terrain-regions.mjs";
import {terrainRegionFormView} from "../module/sheets/terrain-region-form.mjs";
import {obstacleRegionData} from "../module/rules/obstacle-carrying.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

// A stand-in for Foundry's PolygonTree: iterating it yields its nodes, outer areas and holes, depth first.
const node=(points,isHole=false)=>({points,isHole});
const tree=(...nodes)=>({*[Symbol.iterator](){yield* nodes;}});
// An octagon of radius r (pixels) around (x, y), as Foundry would outline a small circle or ellipse.
const octagon=(x,y,rx,ry)=>Array.from({length:8},(_,i)=>[x+rx*Math.cos(i*Math.PI/4),y+ry*Math.sin(i*Math.PI/4)]).flat();
const rect=(x,y,width,height,extra={})=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false,...extra});
const ellipse=(x,y,radiusX,radiusY)=>({type:"ellipse",x,y,radiusX,radiusY,rotation:0,gridBased:false,hole:false});

function terrainRegion(name,terrain,shapes,polygonTree) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:terrain===undefined?{}:{"ballistic-asphalt":{terrain}}});
  region.getFlag=(scope,key)=>region.source.flags?.[scope]?.[key];
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  if(polygonTree)region.polygonTree=polygonTree;
  scene.regions.push(region);return region;
}
async function moving() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=10;
  car.system.tires=["front-left","front-right","rear-left","rear-right"].map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9}));
  const counter=token(car,150,500,0);canvas.scene=scene;await command("start");
  return {car,move:()=>command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)})};
}

test("Foundry's outline is one area without holes, or a reason; none without a polygon tree or with wall restriction",()=>{
  const square=[0,0,10,0,10,10,0,10];
  assert.deepEqual(regionOutline({polygonTree:tree(node(square))}),{points:square});
  assert.deepEqual(regionOutline({polygonTree:tree(node(square),node([20,0,30,0,30,10]))}),{problem:"Terrain regions must be one area without holes; this one makes 2 separate areas."});
  assert.deepEqual(regionOutline({polygonTree:tree(node(square),node([2,2,4,2,4,4],true))}),{problem:"Terrain regions must be one area without holes; this one makes 1 separate area with 1 hole."});
  assert.deepEqual(regionOutline({polygonTree:tree()}),{problem:"The Region has no area."});
  assert.equal(regionOutline({}),null);
  assert.deepEqual(regionOutline({restriction:{enabled:true},polygonTree:tree(node(square))}),{problem:"Regions restricted by walls are read only from one plain rectangle or polygon, because the walls clip their outline."});
  // A restricted plain rectangle is still read from its saved data; a restricted ellipse is reported with the reason.
  const restricted={problem:"Regions restricted by walls are read only from one plain rectangle or polygon, because the walls clip their outline."};
  assert.equal(sceneTerrainRegions([{id:"r",shapes:[rect(0,0,10,10)],terrain:{kind:"debris"},outline:restricted}],1).regions.length,1);
  assert.equal(sceneTerrainRegions([{id:"e",shapes:[ellipse(5,5,5,5)],terrain:{kind:"debris"},outline:restricted}],1).unsupported[0].reason,restricted.problem);
  assert.equal(regionOutline({get polygonTree(){throw new Error("no canvas");}}),null);
});

test("shapes the saved data can't give exactly are read from the outline; plain ones are read as before",()=>{
  const outline={points:[0,0,100,0,100,50,0,50]};
  const {regions,unsupported}=sceneTerrainRegions([
    {id:"turned",name:"Turned",shapes:[rect(0,0,10,10,{rotation:30})],terrain:{kind:"debris"},outline},
    {id:"oval",name:"Oval",shapes:[ellipse(50,25,50,25)],terrain:{kind:"debris"},outline},
    {id:"pair",name:"Pair",shapes:[rect(0,0,50,50),rect(50,0,50,50)],terrain:{kind:"debris"},outline},
    // A plain rectangle keeps its own saved geometry even when an outline is given.
    {id:"plain",name:"Plain",shapes:[rect(0,0,200,100)],terrain:{kind:"debris"},outline},
    {id:"split",name:"Split",shapes:[rect(0,0,10,10),rect(50,0,10,10)],terrain:{kind:"debris"},outline:{problem:"Terrain regions must be one area without holes; this one makes 2 separate areas."}},
    {id:"bare",name:"Bare",shapes:[ellipse(50,25,50,25)],terrain:{kind:"debris"}},
    {id:"thin",name:"Thin",shapes:[ellipse(50,25,50,25)],terrain:{kind:"debris"},outline:{points:[0,0,10,0,20,0]}}
  ],100);
  assert.deepEqual(regions.map(region=>region.id),["turned","oval","pair","plain"]);
  for(const region of regions.slice(0,3))assert.deepEqual(region.points,[{x:0,y:0},{x:1,y:0},{x:1,y:0.5},{x:0,y:0.5}]);
  assert.deepEqual(regions[3].points,[{x:0,y:0},{x:2,y:0},{x:2,y:1},{x:0,y:1}]);
  assert.deepEqual(unsupported.map(entry=>[entry.id,entry.reason]),[
    ["split","Terrain regions must be one area without holes; this one makes 2 separate areas."],
    ["bare",`Region shape type "ellipse" is not supported for terrain; use a rectangle or polygon.`],
    ["thin","The Region's outline must enclose an area."]
  ]);
});

test("a vehicle crossing an elliptical debris Region is hit, as Foundry outlines it",async()=>{
  const {car,move}=await moving();
  // The car's counter runs x 1.5-2 in and moves from y 5-6 in to y 4-5 in.
  terrainRegion("Scrap heap",{kind:"debris"},[ellipse(175,440,15,10)],tree(node(octagon(175,440,15,10))));
  assert.match(await move(),/Car, Scrap heap \(debris\): tire 1 1d6/);
  assert.equal(car.system.turnState.terrainDebrisPhase,phaseKey(saved));
});

test("without Foundry's outline, or with two separate areas, the Region is still named as ignored",async()=>{
  const {move}=await moving();
  terrainRegion("Oval pond",{kind:"water",depthFeet:1},[ellipse(175,440,15,10)]);
  terrainRegion("Split heap",{kind:"debris"},[rect(160,430,10,10),rect(180,430,10,10)],tree(node([160,430,170,430,170,440,160,440]),node([180,430,190,430,190,440,180,440])));
  const report=await move();
  assert.match(report,/Oval pond: terrain ignored; Region shape type "ellipse" is not supported/);
  assert.match(report,/Split heap: terrain ignored; Terrain regions must be one area without holes; this one makes 2 separate areas/);
  assert.doesNotMatch(report,/\(debris\): tire/);
});

test("the GM form and the terrain tag admit exactly the Regions movement reads",async()=>{
  const outlined=terrainRegion("Oval",undefined,[ellipse(50,50,20,10)],tree(node(octagon(50,50,20,10))));
  const bare=terrainRegion("Bare oval",undefined,[ellipse(50,50,20,10)]);
  assert.equal(terrainTagAdmission({shapes:[ellipse(50,50,20,10)],outline:regionOutline(outlined)},{kind:"debris"}).problem,null);
  await configureTerrainRegion(outlined,{kind:"debris"},gm);
  assert.deepEqual(outlined.source.flags["ballistic-asphalt"].terrain,{kind:"debris"});
  assert.equal(terrainRegionSources(scene).find(source=>source.id===outlined.id).outline.points.length,16);
  await assert.rejects(configureTerrainRegion(bare,{kind:"debris"},gm),{name:"RangeError",message:/Terrain was not set: Region shape type "ellipse" is not supported/});
  const view=terrainRegionFormView({source:{...outlined.source,outline:regionOutline(outlined)},isGM:true});
  assert.equal(JSON.stringify(view).includes("Movement ignores"),false);
});

test("an obstacle Foundry outlines but its saved data can't give is struck, not carried",()=>{
  const source={shapes:[ellipse(50,50,20,10)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}};
  assert.throws(()=>obstacleRegionData(source),{name:"RangeError",message:/^Only an obstacle drawn as one plain rectangle or polygon can be carried: Region shape type "ellipse"/});
  // An immovable or non-obstacle Region, or bad terrain data, is refused for that reason, not its shape.
  assert.throws(()=>obstacleRegionData({...source,flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",immovable:true}}}}),{message:"Only movable obstacle Regions can be carried."});
  assert.throws(()=>obstacleRegionData({...source,flags:{"ballistic-asphalt":{terrain:{kind:"debris"}}}}),{message:"Only movable obstacle Regions can be carried."});
  assert.throws(()=>obstacleRegionData({...source,flags:{}}),{message:"Only movable obstacle Regions can be carried."});
  assert.throws(()=>obstacleRegionData({shapes:[rect(0,0,10,10)],flags:{"ballistic-asphalt":{terrain:{kind:"nonsense"}}}}),error=>error instanceof RangeError&&!/plain rectangle/.test(error.message));
});

test("a single shape marked as a hole, or an outline node with too few points, is reported",()=>{
  assert.deepEqual(regionOutline({polygonTree:tree()}),{problem:"The Region has no area."},"Foundry outlines a lone hole as nothing");
  assert.deepEqual(regionOutline({polygonTree:tree(node([0,0,10,0]))}),{problem:"The Region has no area."});
  const hole=[rect(0,0,10,10,{hole:true})];
  assert.equal(sceneTerrainRegions([{id:"h",shapes:hole,terrain:{kind:"debris"}}],1).unsupported[0].reason,"Terrain regions cannot use hole shapes.");
  assert.equal(sceneTerrainRegions([{id:"h",shapes:hole,terrain:{kind:"debris"},outline:{problem:"The Region has no area."}}],1).unsupported[0].reason,"The Region has no area.");
});

test("only Regions with a terrain tag have their outline worked out",()=>{
  let reads=0;
  const counted=nodes=>({*[Symbol.iterator](){reads++;yield* nodes;}});
  terrainRegion("Plain",undefined,[ellipse(50,50,20,10)],counted([node(octagon(50,50,20,10))]));
  terrainRegion("Tagged",{kind:"debris"},[ellipse(50,50,20,10)],counted([node(octagon(50,50,20,10))]));
  const sources=terrainRegionSources(scene);
  assert.equal(reads,1);
  assert.equal(sources.find(source=>source.name==="Plain").outline,undefined);
  assert.equal(sources.find(source=>source.name==="Tagged").outline.points.length,16);
});
