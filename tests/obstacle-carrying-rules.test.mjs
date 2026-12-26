// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle carrying: the pure rules and the carrier's limits.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {carryingObstacle,obstacleCarryable,obstacleInReach,obstacleHandlingRefusal,shapesCenteredAt,shapesEquivalent,sameSettings,placedConfigMatches,obstacleRegionData,carriedRegionLoss,carriedAllowance,carryingWeaponRefusal,simplePolygon,putDownRefusal,CARRYING_WEAPON_REFUSAL,OBSTACLE_CARRY_SPEED} from "../module/rules/obstacle-carrying.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {pedestrianSpeed,pedestrianAllowance} from "../module/rules/pedestrians.mjs";
import {stairSquaresPerTurn} from "../module/rules/pedestrian-stairs.mjs";
import {resetGameplay,driver,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
const obstacle=(extra={})=>({name:"Crate",shapes:[rect(125,100,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}},...extra});

test("Classic p. 23 movable obstacles, reach and the carrying refusals",()=>{
  assert.equal(obstacleCarryable({kind:"obstacle"}),true);
  assert.equal(obstacleCarryable({kind:"obstacle",immovable:true}),false);
  for(const kind of ["debris","rubble","fixedObstacle","water"])assert.equal(obstacleCarryable({kind}),false,kind);
  assert.deepEqual(terrainRegionData({kind:"obstacle",immovable:true}),{kind:"obstacle",immovable:true});
  assert.deepEqual(terrainRegionData({kind:"obstacle",immovable:false}),{kind:"obstacle"});
  assert.throws(()=>terrainRegionData({kind:"obstacle",immovable:"yes"}),/true or false/);
  const square=(x,y,size=0.5)=>[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}];
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1.25,1)),true,"overlapping the adjacent square");
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1.5,1)),false,"touching only the far edge of the adjacent square");
  assert.equal(obstacleInReach({x:1.125,y:1.125},square(1,1,0.25)),true,"under the carrier");
  assert.deepEqual(shapesCenteredAt([rect(0,0,50,30)],{x:112.5,y:112.5}),[rect(88,98,50,30)]);
  assert.deepEqual(shapesCenteredAt([{type:"polygon",points:[0,0,40,0,20,20]}],{x:100,y:100}),[{type:"polygon",points:[80,90,120,90,100,110],gridBased:false,hole:false}]);
  assert.throws(()=>shapesCenteredAt([{type:"ellipse"}],{x:0,y:0}),/cannot be carried/);
  const system={onFoot:true,health:{value:3,max:3},pedestrian:{},carriedObstacle:{id:"scene.crate",name:"Crate"}};
  assert.equal(obstacleHandlingRefusal({system,state:{active:false},action:"pickUp"}),"This character is already carrying an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,carriedObstacle:{}},state:{active:false},action:"putDown"}),"This character is not carrying an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,pedestrian:{prone:true}},state:{active:false},action:"putDown"}),"Stand up before handling an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,onFoot:false},state:{active:false},action:"putDown"}),"Leave the vehicle before handling an obstacle.");
  // The weapon-use condition a carrier is under.
  assert.equal(carryingWeaponRefusal(system),CARRYING_WEAPON_REFUSAL);
  assert.equal(carryingWeaponRefusal({...system,carriedObstacle:{}}),null);
});

test("a carrier moves one square per turn and can't sprint, crawl or climb stairs faster",()=>{
  const p=driver("Runner");p.system.pedestrian={pace:"run",speed:12.5};
  assert.equal(pedestrianSpeed(p.system),12.5);
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  assert.equal(pedestrianSpeed(p.system),OBSTACLE_CARRY_SPEED);
  const state={id:"e",turn:1,phase:1};
  assert.equal([1,2,3,4,5].reduce((sum,phase)=>sum+pedestrianAllowance(p.system,{...state,phase}),0),0.25,"one quarter-inch square per turn");
  p.system.campaign={skills:[{key:"running",level:3}],log:[]};
  assert.equal(stairSquaresPerTurn(p.system),1);
  p.system.carriedObstacle={};
  assert.equal(stairSquaresPerTurn(p.system),4);
});

test("a carrier's pace and forced crawl keep it to one square per turn",async()=>{
  const p=driver("Carrier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);
  Object.assign(token(p,100,100,0),{width:0.25,height:0.25});canvas.scene=scene;
  await command("start");
  p.system.carriedObstacle={id:"scene.crate",name:"Crate"};
  await assert.rejects(command("pedestrianPace",p,{pace:"sprint"}),/can't sprint or crawl/);
  // Irritant gas or an oil fall sets the pace directly, not through choosePace.
  Object.assign(p.system.pedestrian,{pace:"crawl",prone:true});
  const allowance=phase=>pedestrianAllowance(p.system,{...saved,phase});
  assert.equal([1,2,3,4,5].reduce((sum,phase)=>sum+allowance(phase),0)>0.25,true,"each phase alone would allow a square");
  saved.phase=2;
  await command("movePedestrian",p,{dx:1,dy:0});
  saved.phase=4;
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/No quarter-inch step remains/);
  assert.equal(pedestrianAllowance(p.system,{...saved,phase:4}),0);
  assert.equal(carriedAllowance(1,0.25,0),0);assert.equal(carriedAllowance(1,0,0),0.25);assert.equal(carriedAllowance(0.1,0,0),0.1);
});

test("a carried copy keeps only what a put-down recreates, and refuses anything it would lose",()=>{
  const kept=obstacleRegionData(obstacle({color:"#336699",visibility:2,highlightMode:"shapes",locked:true,restriction:{enabled:true,type:"move",priority:7},behaviors:[],sort:3}));
  assert.deepEqual(Object.keys(kept).sort(),["color","flags","highlightMode","locked","name","restriction","shapes","visibility"]);
  assert.deepEqual(kept.restriction,{enabled:true,type:"move",priority:7});
  assert.equal(carriedRegionLoss(obstacle({attachment:{token:null},restriction:{enabled:false},_shapeConstraints:null,behaviors:[],sort:3,_stats:{},_id:"x"})),null);
  assert.match(carriedRegionLoss(obstacle({behaviors:[{type:"executeScript"}]})),/Region behaviors, which would be lost/);
  assert.match(carriedRegionLoss(obstacle({attachment:{token:"t"}})),/a token attachment/);
  assert.match(carriedRegionLoss(obstacle({_shapeConstraints:{}})),/shape constraints/);
  assert.match(carriedRegionLoss(obstacle({somethingNew:1})),/Region settings \("somethingNew"\) that carrying can't keep/);
  assert.match(carriedRegionLoss(obstacle({visibility:7})),/"visibility" setting can't be kept/);
  assert.match(carriedRegionLoss(obstacle({restriction:{enabled:true,rules:{move:true}}})),/movement restriction settings can't be kept/);
  assert.match(carriedRegionLoss({...obstacle(),flags:{core:{note:1},"ballistic-asphalt":{terrain:{kind:"obstacle"}}}}),/other flags/);
  for(const customProperty of [42,false,0,"",[]])assert.match(carriedRegionLoss({...obstacle(),flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",customProperty}}}}),/terrain settings can't be kept/);
  assert.throws(()=>obstacleRegionData(obstacle({flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",immovable:true}}}})),/Only movable obstacle Regions/);
});

test("placed shapes are compared field by field, with a tolerance only for pixels",()=>{
  const want=[{type:"rectangle",x:10,y:20,width:30,height:40,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  // Reordered keys, an omitted inert field, an extra native default and sub-pixel rounding.
  assert.equal(shapesEquivalent([{hole:false,gridBased:false,rotation:0,anchorY:0,height:40,width:30,y:20.4,x:10,type:"rectangle",radius:0}],want),true);
  assert.equal(shapesEquivalent([{...want[0],hole:true}],want),false);
  assert.equal(shapesEquivalent([{...want[0],width:60}],want),false);
  assert.equal(shapesEquivalent([{...want[0],x:300}],want),false);
  assert.equal(shapesEquivalent([{...want[0],x:300,y:5}],want,{anyPosition:true}),true);
  assert.equal(shapesEquivalent([{...want[0],extra:"set"}],want),false);
  // Anchors and rotation aren't pixels: no tolerance, either way.
  for(const anyPosition of [false,true]) {
    assert.equal(shapesEquivalent([{...want[0],anchorX:1}],want,{anyPosition}),false);
    assert.equal(shapesEquivalent([{...want[0],rotation:1}],want,{anyPosition}),false);
  }
  const poly=[{type:"polygon",points:[0,0,40,0,0,40],gridBased:false,hole:false}];
  assert.equal(shapesEquivalent([{type:"polygon",points:[100,100,140,100,100,141],hole:false}],poly,{anyPosition:true}),true);
  assert.equal(shapesEquivalent([{type:"polygon",points:[100,100,160,100,100,140],hole:false}],poly,{anyPosition:true}),false);
});

test("placements can't gain a restriction or spread across floors, even on recovery",()=>{
  const expected={name:"Crate",shapes:[rect(125,100,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}},elevation:{bottom:0,top:10,topInclusive:false},levels:["a"]};
  const region={...structuredClone(expected),levels:["b"]};
  assert.equal(placedConfigMatches(region,expected,{placed:false}),true,"another floor is fine");
  const same=structuredClone(expected);
  assert.equal(placedConfigMatches(same,expected),true,"the unrestricted control matches");
  assert.equal(placedConfigMatches({...same,restriction:{enabled:true}},expected),false,"a copy with no restriction gains none");
  assert.equal(placedConfigMatches({...region,restriction:{enabled:true}},expected,{placed:false}),false);
  assert.equal(placedConfigMatches({...region,elevation:{bottom:0,top:null,topInclusive:false}},expected,{placed:false}),false,"widened elevation");
  assert.equal(placedConfigMatches({...region,elevation:{bottom:5,top:25,topInclusive:false}},expected,{placed:false}),false,"taller span");
  // A carrier without a level places a level-limited copy on none, as placedObstacleData does.
  assert.equal(placedConfigMatches({...region,levels:[]},expected,{placed:false}),true);
  assert.equal(placedConfigMatches({...region,levels:["a","b"]},expected,{placed:false}),false);
  // Level lists as placed: absent stays absent; a list (even empty) becomes at most one level.
  const noLevels={...expected};delete noLevels.levels;
  assert.equal(placedConfigMatches({...region,levels:undefined},noLevels,{placed:false}),true);
  assert.equal(placedConfigMatches(region,noLevels,{placed:false}),false);
  for(const levels of [[],["z"]])assert.equal(placedConfigMatches({...region,levels},{...expected,levels:[]},{placed:false}),true);
  assert.equal(placedConfigMatches({...region,levels:["y","z"]},{...expected,levels:[]},{placed:false}),false);
  // Fractional elevation moved to another floor keeps its span.
  const fractional={...expected,elevation:{bottom:0.1,top:0.3,topInclusive:false}};
  assert.equal(placedConfigMatches({...region,elevation:{bottom:10.1,top:10.3,topInclusive:false}},fractional,{placed:false}),true);
  // Terrain fields the pick-up would refuse are refused at placement too.
  for(const customProperty of [false,0,"",[]]) {
    const added={...same,flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",customProperty}}}};
    assert.equal(placedConfigMatches(added,expected),false);assert.equal(placedConfigMatches(added,expected,{placed:false}),false);
  }
  // Sizes get one pixel even on recovery; only coordinates get two.
  const box=[{type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  assert.equal(shapesEquivalent([{...box[0],x:50,width:12}],box,{anyPosition:true}),false);
  assert.equal(shapesEquivalent([{...box[0],x:50,width:11}],box,{anyPosition:true}),true);
});

test("an exact placement keeps zero bounds and levels, and gains nothing a pick-up refuses",()=>{
  const expected=obstacleRegionData(obstacle({elevation:{bottom:0,top:10,topInclusive:false}}));
  const placed=extra=>({...structuredClone(expected),...extra});
  assert.equal(placedConfigMatches(placed(),expected),true);
  assert.equal(placedConfigMatches(placed({elevation:{top:10}}),expected),false,"a zero bottom isn't an open bound");
  assert.equal(placedConfigMatches(placed({levels:["a","b"]}),expected),false,"a copy without levels gains none");
  assert.equal(placedConfigMatches(placed({elevation:{bottom:0,top:10,topInclusive:false,extra:1}}),expected),false);
  for(const [extra,label] of [[{attachment:{token:"T"}},"attachment"],[{behaviors:[{type:"executeScript"}]},"behaviors"],[{flags:{core:{x:1},"ballistic-asphalt":expected.flags["ballistic-asphalt"]}},"other flags"]])
    for(const exact of [true,false])assert.equal(placedConfigMatches(placed(extra),expected,{placed:exact}),false,`${label}, ${exact?"exact":"recovery"}`);
});

test("scaling refuses a shape that would collapse",()=>{
  assert.throws(()=>shapesCenteredAt([rect(0,0,1,10)],{x:50,y:50},0.4),/too small to place/);
  // A thin neck of a concave outline collapses onto itself when scaled down.
  const hourglass={type:"polygon",points:[0,0,10,0,10,4,6,4,6,6,10,6,10,10,0,10,0,6,4,6,4,4,0,4]};
  assert.doesNotThrow(()=>shapesCenteredAt([hourglass],{x:50,y:50},1));
  assert.throws(()=>shapesCenteredAt([hourglass],{x:50,y:50},0.2),/collapse|too small/);
  assert.equal(simplePolygon([{x:0,y:0},{x:4,y:0},{x:0,y:4},{x:4,y:4}]),false,"a bow-tie crosses itself");
  assert.equal(simplePolygon([{x:0,y:0},{x:4,y:0},{x:4,y:4}]),true);
});

test("a pick-up refuses elevation or levels the copy can't keep",()=>{
  assert.match(carriedRegionLoss(obstacle({elevation:{bottom:0,top:10,topInclusive:false,slope:1}})),/elevation settings can't be kept/);
  assert.match(carriedRegionLoss(obstacle({levels:Array.from({length:65},(_,index)=>`l${index}`)})),/level settings can't be kept/);
  assert.match(carriedRegionLoss(obstacle({levels:["a",7]})),/level settings can't be kept/);
  assert.equal(carriedRegionLoss(obstacle({elevation:{bottom:0,top:null,topInclusive:false},levels:["a","b"]})),null);
});

test("handling is refused while another action is pending, outside the encounter or while recovering",()=>{
  const system={onFoot:true,health:{value:3,max:3},pedestrian:{},carriedObstacle:{}},state={active:true,id:"e",turn:1,phase:3};
  assert.equal(obstacleHandlingRefusal({system,state,participant:false,action:"pickUp"}),"Include this pedestrian in the encounter.");
  assert.equal(obstacleHandlingRefusal({system:{...system,personalOperation:{encounter:"e"}},state,participant:true,action:"pickUp"}),"Finish the pending action before handling an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,pedestrian:{pace:"crawl"}},state,participant:true,action:"pickUp"}),"Finish sprinting or crawling before handling an obstacle.");
  assert.equal(obstacleHandlingRefusal({system:{...system,pedestrian:{pace:"rest",restPhases:0,sprintPhases:4}},state,participant:true,action:"pickUp"}),"Finish resting or standing up before handling an obstacle.");
  assert.equal(obstacleHandlingRefusal({system,state,participant:true,action:"pickUp"}),null);
});

test("invalid terrain, extra shape settings and lossy scaling are refused",()=>{
  const expected=obstacleRegionData(obstacle());
  const invalid={...structuredClone(expected),flags:{"ballistic-asphalt":{terrain:{kind:"obstacle",immovable:null}}}};
  assert.match(carriedRegionLoss(invalid),/obstacle data can't be carried/);
  for(const exact of [true,false])assert.equal(placedConfigMatches(invalid,expected,{placed:exact}),false);
  // An active extra shape setting is lost by the copy; an inert one isn't.
  assert.match(carriedRegionLoss(obstacle({shapes:[{...rect(125,100,50,50),radius:5}]})),/shape settings can't be kept/);
  assert.match(carriedRegionLoss(obstacle({shapes:[{...rect(125,100,50,50),rotation:30}]})),/must be unrotated/);
  assert.equal(carriedRegionLoss(obstacle({shapes:[{...rect(125,100,50,50),radius:0}]})),null);
  // A side scaled under one pixel is refused rather than rounded up.
  for(const factor of [0.5,0.75])assert.throws(()=>shapesCenteredAt([rect(0,0,1,10)],{x:50,y:50},factor),/too small to place/);
  // Rounding that would leave the drop point outside the outline is refused.
  assert.throws(()=>shapesCenteredAt([{type:"polygon",points:[0,0,2,0,6,6]}],{x:100,y:100},0.5),/can't be placed over the carrier's square/);
});

test("polygons scaled under a pixel, drop points on an edge and inherited key names are refused",()=>{
  // A half-pixel-wide polygon would round up to double its tabletop width.
  assert.throws(()=>shapesCenteredAt([{type:"polygon",points:[0,0,1,0,1,40,0,40]}],{x:112.5,y:112.5},0.5),/too small to place/);
  assert.doesNotThrow(()=>shapesCenteredAt([{type:"polygon",points:[0,0,4,0,4,40,0,40]}],{x:112.5,y:112.5},0.5));
  // The drop point must be strictly inside, for rectangles and polygons alike.
  assert.throws(()=>shapesCenteredAt([rect(0,0,1,10)],{x:100,y:100}),/over the carrier's square/);
  assert.deepEqual(shapesCenteredAt([rect(0,0,2,10)],{x:100,y:100}),[rect(99,95,2,10)]);
  assert.throws(()=>shapesCenteredAt([{type:"polygon",points:[0,0,1,0,1,10,0,10]}],{x:100,y:100}),/over the carrier's square/);
  // Allowlist membership ignores inherited property names.
  assert.match(carriedRegionLoss(obstacle({constructor:{}})),/Region settings \("constructor"\) that carrying can't keep/);
  assert.match(carriedRegionLoss({...JSON.parse('{"__proto__":{"x":1}}'),...obstacle()}),/Region settings \("__proto__"\)/);
  const parsed=JSON.parse(`{"__proto__":{"x":1},"name":"Crate"}`);
  assert.match(carriedRegionLoss(Object.assign(parsed,{shapes:[rect(125,100,50,50)],flags:{"ballistic-asphalt":{terrain:{kind:"obstacle"}}}})),/"__proto__"/);
});

test("v14 Region visibility and ownership are verified on placement and recovery",()=>{
  const user="abcDEF1234567890",other="DEFabc1234567890";
  const source=obstacle({hidden:true,visibility:3,ownership:{default:2,[user]:0,[other]:3}});
  const expected=obstacleRegionData(source);
  assert.notEqual(expected.ownership,source.ownership);
  for(const placed of [true,false]) {
    const matches=patch=>placedConfigMatches({...source,...patch},expected,{placed});
    assert.ok(matches({ownership:{[other]:3,[user]:0,default:2}}));
    for(const patch of [{hidden:false},{visibility:4},{ownership:{default:2,[other]:3}},{ownership:{default:2,[user]:3,[other]:3}}])
      assert.equal(matches(patch),false);
    const old=obstacleRegionData(obstacle()),defaults={...old,visibility:4,hidden:false,ownership:{default:0}};
    assert.ok(placedConfigMatches(defaults,old,{placed}));
    assert.ok(placedConfigMatches(old,{...old,ownership:{default:0}},{placed}));
    assert.equal(placedConfigMatches({...old,ownership:null},old,{placed}),false);
    assert.equal(placedConfigMatches({...defaults,ownership:{default:0,[user]:3}},old,{placed}),false);
  }
  for(const ownership of [null,[],{default:4},{default:1.5},{default:"2"},{constructor:1},{"x.y":2},JSON.parse('{"__proto__":3}')]) {
    assert.match(carriedRegionLoss(obstacle({ownership})),/ownership/);
    assert.throws(()=>obstacleRegionData(obstacle({ownership})),/ownership/);
  }
  assert.match(carriedRegionLoss(obstacle({hidden:"false"})),/hidden/);
});

test("polygon size, omitted display settings, nested inherited names and exact one-pixel edges",()=>{
  // A polygon may not grow or shrink beyond a pixel, whatever each point's tolerance.
  const want=[{type:"polygon",points:[10,0,13,0,13,10,10,10],gridBased:false,hole:false}];
  for(const anyPosition of [false,true]) {
    assert.equal(shapesEquivalent([{...want[0],points:[9,0,14,0,14,10,9,10]}],want,{anyPosition}),false,"wider");
    assert.equal(shapesEquivalent([{...want[0],points:[11,0,12,0,12,10,11,10]}],want,{anyPosition}),false,"narrower");
    assert.equal(shapesEquivalent([{...want[0],points:[10,0,14,0,14,10,10,10]}],want,{anyPosition}),true,"within a pixel");
  }
  // A copy that omits locking or visibility can't gain them on placement.
  const expected=obstacleRegionData(obstacle());
  for(const placed of [true,false]) {
    assert.equal(placedConfigMatches({...structuredClone(expected),locked:true},expected,{placed}),false);
    assert.equal(placedConfigMatches({...structuredClone(expected),visibility:2},expected,{placed}),false);
    assert.equal(placedConfigMatches({...structuredClone(expected),locked:false,visibility:0},expected,{placed}),true);
  }
  // Nested allowlists ignore inherited names too.
  assert.equal(shapesEquivalent([{...rect(0,0,10,10),constructor:"x"}],[rect(0,0,10,10)]),false);
  assert.equal(sameSettings({enabled:true,toString:"x"},{enabled:true}),false);
  // An edge of exactly one scaled pixel passes wherever the shape sat.
  for(const x of [0,2])assert.doesNotThrow(()=>shapesCenteredAt([{type:"polygon",points:[x,0,x+3,0,x+3,30,x,30]}],{x:100.5,y:100.5},1/3));
});

test("a self-crossing outline is refused at admission, as it would be at put-down",()=>{
  const crossed={type:"polygon",points:[0,0,40,40,0,40,30,0]};
  assert.throws(()=>obstacleRegionData(obstacle({shapes:[crossed]})),/must not cross or touch themselves/);
  assert.match(carriedRegionLoss(obstacle({shapes:[crossed]})),/obstacle data can't be carried \(Obstacle outlines must not cross/);
  assert.throws(()=>shapesCenteredAt([crossed],{x:20,y:20}),/collapse/);
});

test("the pick-up preflight guarantees the put-down at the same centre, and placement ignores the original position",()=>{
  // A 1×10 px rectangle can't sit strictly around an integer centre: refused
  // there before pick-up. Where the preflight passes, the put-down succeeds.
  const thin=obstacle({shapes:[rect(125,100,1,10)]});
  assert.match(putDownRefusal(thin,{x:100,y:100}),/over the carrier's square/);
  for(const center of [{x:100.5,y:100.5},{x:112.5,y:112.5}]) {
    assert.equal(putDownRefusal(thin,center),null);
    const [placed]=shapesCenteredAt(obstacleRegionData(thin).shapes,center);
    assert.ok(placed.x<center.x&&center.x<placed.x+placed.width&&placed.y<center.y&&center.y<placed.y+placed.height);
  }
  assert.equal(putDownRefusal(obstacle(),{x:100,y:100}),null);
  // Translation invariance: the same polygon from two original positions.
  const at=x=>({type:"polygon",points:[x,0,x+5,0,x+5,50,x,50]});
  // At 0.2 the 5 px side is exactly one pixel: placed the same from either position.
  const place=x=>shapesCenteredAt([at(x)],{x:100.5,y:100.5},0.2);
  assert.deepEqual(place(159),place(0));
  assert.deepEqual(place(0),[{type:"polygon",points:[100,96,101,96,101,106,100,106],gridBased:false,hole:false}]);
  // And refused the same from either position when a side drops under a pixel.
  const thinAt=x=>()=>shapesCenteredAt([{type:"polygon",points:[x,0,x+4,0,x+4,50,x,50]}],{x:100.5,y:100.5},0.2);
  for(const x of [0,159])assert.throws(thinAt(x),/too small to place/);
  // topInclusive must be a boolean when given.
  assert.match(carriedRegionLoss(obstacle({elevation:{bottom:0,top:10,topInclusive:1}})),/topInclusive must be true or false/);
  assert.equal(carriedRegionLoss(obstacle({elevation:{bottom:0,top:10,topInclusive:true}})),null);
});

test("shape equivalence is point for point within a pixel, with one common translation",()=>{
  // The reviewer's triangle: same bounding box, half the area.
  const want=[{type:"polygon",points:[0,0,4,0,2,20],gridBased:false,hole:false}];
  for(const anyPosition of [false,true])assert.equal(shapesEquivalent([{...want[0],points:[0,0,2,0,4,20]}],want,{anyPosition}),false);
  assert.equal(shapesEquivalent([{...want[0],points:[50,50,54,50,52,70]}],want,{anyPosition:true}),true,"moved as a whole");
  assert.equal(shapesEquivalent([{...want[0],points:[50,50,54,50,54,70]}],want,{anyPosition:true}),false,"a point two pixels off the common translation");
  // The tolerance is inclusive: one pixel either way passes, after the first point's translation.
  for(const anyPosition of [false,true])for(const off of [1,-1])assert.equal(shapesEquivalent([{...want[0],points:[0,0,4+off,0,2,20-off]}],want,{anyPosition}),true,`${off} px, ${anyPosition}`);
  assert.equal(shapesEquivalent([{...want[0],points:[50,50,55,50,52,69]}],want,{anyPosition:true}),true);
  assert.equal(shapesEquivalent([{...want[0],points:[0,0,4,0,2,20,1,10]}],want),false,"another point");
  assert.equal(shapesEquivalent([{...want[0],points:[4,0,2,20,0,0]}],want),false,"another order");
  assert.equal(shapesEquivalent([{type:"rectangle",x:0,y:0,width:4,height:20}],want),false,"another type");
  // Only an empty token attachment is inert.
  assert.equal(carriedRegionLoss(obstacle({attachment:{token:null}})),null);
  assert.match(carriedRegionLoss(obstacle({attachment:{token:null,offset:{x:5}}})),/a token attachment/);
});
