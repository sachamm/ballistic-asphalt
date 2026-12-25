// SPDX-License-Identifier: GPL-3.0-only
// Scene edges and the single-corner rule (#209, Sacha's decisions of 2026-12-23).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,gmNotices,Collection} from "./support/gameplay-fixture.mjs";
import {edgeFromWall,edgeWallRefusal,classifyEdgeDrop,traceEdgeSupport,supportPoints,EDGE_HEIGHT_REFUSAL,EDGE_DIRECTION_REFUSAL,EDGE_BLOCKING_REFUSAL} from "../module/rules/edges.mjs";
import {edgeFieldsetHTML,checkEdgeWallUpdate,checkEdgeWallCreate,addEdgeWallFields} from "../module/sheets/edge-wall-config.mjs";
import {edgeCornerSummary} from "../module/sheets/edge-status.mjs";

let walls=0;
beforeEach(()=>{resetGameplay();walls=0;scene.walls=new Collection();});

// A Wall document double: its saved data, as Foundry's toObject gives it.
function edgeWall(c,{dir=2,height=1,levels=[],move=0,sight=0,light=0,sound=0}={}) {
  const source={_id:`w${++walls}`,c,dir,levels,move,sight,light,sound,flags:{"ballistic-asphalt":{edge:height}}};
  const wall={id:source._id,toObject:()=>structuredClone(source)};scene.walls.push(wall);return wall;
}
const CARS=["front-left","front-right","rear-left","rear-right"];
// A 1" by 0.5" counter centred at (0.25", 8.5") facing north (100 px per inch).
async function rig({body="midsize",corners=CARS,speed=40,handling=3,reversed=false}={}) {
  const pilot=driver("Pilot"),car=vehicle("Ledge",pilot);
  car.system.design={...car.system.design,body,wheels:corners.length,reversed};
  car.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,car);const counter=token(car,0,800,0);canvas.scene=scene;await command("start");
  Object.assign(car.system,{speed,handling});
  return {car,counter};
}
// Ends the turn: each phase's remaining movement is waived by the GM.
async function endTurn(car){const turn=saved.turn;while(saved.turn===turn){await command("skipMovement",car).catch(()=>{});await command("next");}}
// A pending crash from a lost hazard would turn the next move into its resolution.
const settle=car=>{car.system.turnState.crash=null;};
const north=(counter,distance=1)=>({tokenUuid:counter.uuid,kind:"straight",distance});
// The drop is north of a wall from A to B running east: right of A to B (dir 2).
const shortLedge=()=>edgeWall([-100,750,20,750]);   // under the front-left corner only
const longLedge=()=>edgeWall([-100,750,200,750]);   // under the whole front

test("an edge Wall's drop side is the side its direction arrow points to",()=>{
  const right=edgeFromWall({id:"a",c:[0,100,100,100],dir:2,move:0,sight:0,light:0,sound:0,flag:1},100);
  assert.deepEqual([right.a,right.b,right.height],[{x:0,y:1},{x:1,y:1},1]);
  assert.ok(Math.abs(right.normal.x)<1e-12&&Math.abs(right.normal.y+1)<1e-12);
  const left=edgeFromWall({id:"b",c:[0,100,100,100],dir:1,move:0,sight:0,light:0,sound:0,flag:1},100);
  assert.ok(Math.abs(left.normal.y-1)<1e-12);
  assert.equal(edgeFromWall({id:"c",c:[0,0,1,1],dir:0,move:20,sight:20,light:20,sound:20,flag:null},100),null);
});

test("an edge needs a height above 0 and up to 100 inches, a one-way direction and no restrictions",()=>{
  const ok={flag:1.5,dir:1,move:0,sight:0,light:0,sound:0};
  assert.equal(edgeWallRefusal(ok),null);
  assert.equal(edgeWallRefusal({...ok,flag:null,dir:0,move:20}),null);
  for(const flag of [0.3,4.25,100])assert.equal(edgeWallRefusal({...ok,flag}),null);
  for(const flag of [0,-1,100.25,Number.NaN,"1"])assert.equal(edgeWallRefusal({...ok,flag}),EDGE_HEIGHT_REFUSAL);
  assert.equal(edgeWallRefusal({...ok,dir:0}),EDGE_DIRECTION_REFUSAL);
  for(const key of ["move","sight","light","sound"])assert.equal(edgeWallRefusal({...ok,[key]:20}),EDGE_BLOCKING_REFUSAL);
  assert.throws(()=>edgeFromWall({id:"x",c:[0,0,100,0],...ok,dir:0},100),{message:EDGE_DIRECTION_REFUSAL});
});

test("the corners over an edge make a single corner, a side, an end or a full drop",()=>{
  assert.deepEqual(classifyEdgeDrop({off:[]}),{kind:"none"});
  assert.deepEqual(classifyEdgeDrop({off:["rear-right"]}),{kind:"singleCorner",corner:"rear-right"});
  assert.deepEqual(classifyEdgeDrop({off:["front-right","front-left"]}),{kind:"front"});
  assert.deepEqual(classifyEdgeDrop({off:["rear-left","rear-right"]}),{kind:"rear"});
  assert.deepEqual(classifyEdgeDrop({off:["front-left","rear-left"]}),{kind:"side",side:"left"});
  assert.deepEqual(classifyEdgeDrop({off:["front-right","rear-right"]}),{kind:"side",side:"right"});
  assert.deepEqual(classifyEdgeDrop({off:["front-left","rear-right"]}),{kind:"unclear",corners:["front-left","rear-right"]});
  assert.deepEqual(classifyEdgeDrop({off:["front-left","front-right","rear-left"]}).kind,"unclear");
  assert.deepEqual(classifyEdgeDrop({off:CARS}),{kind:"full"});
  // Cycles tumble end first; trikes are treated like cars (Sacha, 2026-12-23).
  assert.deepEqual(classifyEdgeDrop({family:"cycle",off:["front"]}),{kind:"front"});
  assert.deepEqual(classifyEdgeDrop({family:"cycle",off:["rear"]}),{kind:"rear"});
  assert.deepEqual(classifyEdgeDrop({family:"cycle",off:["front","rear"]}),{kind:"full"});
  assert.deepEqual(classifyEdgeDrop({family:"trike",off:["front"]}),{kind:"singleCorner",corner:"front"});
  assert.deepEqual(classifyEdgeDrop({family:"trike",off:["front","rear-right"]}),{kind:"side",side:"right"});
  assert.deepEqual(classifyEdgeDrop({family:"trike",off:["rear-left","rear-right"]}),{kind:"rear"});
  assert.deepEqual(classifyEdgeDrop({family:"trike",reversed:true,off:["rear"]}),{kind:"singleCorner",corner:"rear"});
  assert.deepEqual(classifyEdgeDrop({family:"trike",reversed:true,off:["front-left","front-right"]}),{kind:"front"});
  assert.deepEqual(supportPoints({x:0,y:0,rotation:0},1,0.5,{family:"trike"}),{front:{x:0,y:-0.5},"rear-left":{x:-0.25,y:0.5},"rear-right":{x:0.25,y:0.5}});
});

test("tracing a path records each corner that crosses an edge and stops where the vehicle goes over",()=>{
  const edge=edgeFromWall({id:"e",c:[-100,750,20,750],dir:2,move:0,sight:0,light:0,sound:0,flag:1},100);
  const path=y=>[{x:0.25,y:8.5,rotation:0},{x:0.25,y,rotation:0}];
  const over=traceEdgeSupport({poses:path(7.5),length:1,width:0.5,edges:[edge]});
  assert.deepEqual(over,{off:{"front-left":"e"},dropped:[{corner:"front-left",edge:"e",alone:true}],returned:[],drop:null});
  // Back the same way: the corner returns over the edge it crossed.
  const back=traceEdgeSupport({poses:[{x:0.25,y:7.5,rotation:0},{x:0.25,y:8.5,rotation:0}],length:1,width:0.5,edges:[edge],off:{"front-left":"e"}});
  assert.deepEqual(back,{off:{},dropped:[],returned:["front-left"],drop:null});
  // A step on the ground side of the edge, or past its end, crosses nothing.
  assert.deepEqual(traceEdgeSupport({poses:[{x:0.25,y:8.5,rotation:0},{x:0.25,y:8.1,rotation:0}],length:1,width:0.5,edges:[edge]}).off,{});
  const long=edgeFromWall({id:"l",c:[-100,750,200,750],dir:2,move:0,sight:0,light:0,sound:0,flag:2},100);
  const trace=traceEdgeSupport({poses:[{x:0.25,y:8.5,rotation:0},{x:0.25,y:8,rotation:0},{x:0.25,y:7.4,rotation:0},{x:0.25,y:6,rotation:0}],length:1,width:0.5,edges:[long]});
  assert.deepEqual(trace.drop,{kind:"front",index:2,edges:["l"]});
});

test("one corner over an edge: HC -2, handling -6 and one D6 hazard; handling stays at -6 until the corner is back",async()=>{
  const {car,counter}=await rig();const wall=shortLedge(),hc=car.system.handlingClass;
  const report=await command("move",car,north(counter));
  assert.match(report,new RegExp(`front-left corner over edge Wall w1; HC ${hc-2}; handling -\\d+;`));
  assert.match(report,/HC -?\d+; handling -\d+; handling stays at -6 or below while the front-left corner is over the edge; D6 hazard: /);
  assert.deepEqual(car.system.turnState.edgeCorner,{corner:"front-left",edge:wall.id,scene:"scene"});
  assert.equal(car.system.handlingClass,hc-2);assert.ok(car.system.handling<=-6);
  assert.match(edgeCornerSummary(car.system.turnState.edgeCorner),/front-left corner is over an edge \(Wall w1\)/);
  // Moving on with the corner still over: no second hazard, nothing changes.
  settle(car);await command("next");
  // Half an inch on: the rear-left corner stays short of the edge.
  const again=await command("move",car,north(counter,0.5));
  assert.doesNotMatch(again,/hazard|corner|went over/);
  assert.deepEqual(car.system.turnState.edgeCorner,{corner:"front-left",edge:wall.id,scene:"scene"});
  // The turn ends: handling recovers but no further than -6.
  await endTurn(car);
  assert.equal(car.system.handling,-6);
  assert.equal(car.system.handlingClass,hc-2);
});

test("backing the corner over the edge clears the record and gives HC its 2 back",async()=>{
  const {car,counter}=await rig();shortLedge();const hc=car.system.handlingClass;
  await command("move",car,north(counter));
  settle(car);await command("next");Object.assign(car.system,{speed:-40});
  const report=await command("move",car,north(counter));
  assert.match(report,new RegExp(`front-left corner back over ground; HC ${hc}; handling`));
  assert.equal(car.system.turnState.edgeCorner,null);
  assert.equal(car.system.handlingClass,hc);
});

test("a corner whose tires are gone goes over with the HC penalty only",async()=>{
  const {car,counter}=await rig();shortLedge();
  car.system.tires[0]={...car.system.tires[0],value:0};
  const before=car.system.handling,report=await command("move",car,north(counter));
  assert.match(report,/front-left corner over edge Wall w1 \(its tires were already gone, so no handling loss or hazard\)/);
  assert.doesNotMatch(report,/hazard: /);
  assert.equal(car.system.handling,before);
});

test("both front corners over is a front-first end drop: the fall is recorded from the edge's height",async()=>{
  const {car,counter}=await rig();longLedge();const hc=car.system.handlingClass;
  const report=await command("move",car,north(counter));
  assert.match(report,/went over the edge front end first \(Wall w1, 1"\); falls 1" \(1d6 on impact\), landing in turn 2, phase 1; the GM resolves the impact from turn 2, phase 1 and places the counter where it went over/);
  assert.deepEqual(car.system.turnState.falling.drop,{kind:"front"});
  assert.equal(car.system.turnState.edgeCorner,undefined);
  assert.equal(car.system.handlingClass,hc);
});

test("an edge at the 100-inch limit records its fall",async()=>{
  const {car,counter}=await rig();edgeWall([0,750,50,750],{height:100});
  assert.match(await command("move",car,north(counter)),/falls 100" \(39d6 on impact\)/);
  assert.equal(car.system.turnState.falling.heightInches,100);
});

test("a cycle's front wheel over an edge is an end drop; a trike's single wheel is the single-corner rule",async()=>{
  const cycle=await rig({body:"cycleMedium",corners:["front","rear"]});edgeWall([0,750,50,750],{height:2});
  assert.match(await command("move",cycle.car,north(cycle.counter)),/went over the edge front end first \(Wall w1, 2"\); falls 2"/);
  assert.deepEqual(cycle.car.system.turnState.falling.drop,{kind:"front"});
  resetGameplay();scene.walls=new Collection();walls=0;
  const trike=await rig({body:"trikeMedium",corners:["front","rear-left","rear-right"]});edgeWall([0,750,50,750]);
  const hc=trike.car.system.handlingClass,report=await command("move",trike.car,north(trike.counter));
  assert.match(report,new RegExp(`front corner over edge Wall w1; HC ${hc-2}`));
  assert.equal(trike.car.system.turnState.edgeCorner.corner,"front");
});

test("edges on another level are ignored; an unusable edge Wall is reported to the GM",async()=>{
  const {car,counter}=await rig();
  edgeWall([-100,750,200,750],{levels:["upperLevel"]});
  edgeWall([500,500,600,500],{dir:0});
  const notices=gmNotices();
  const report=await command("move",car,north(counter));
  assert.match(report,/edge Wall w2 is not usable \(the GM has the reason\); GM checks it/);
  assert.doesNotMatch(report,/went over/);
  assert.ok(notices.some(text=>text.includes("w2")&&text.includes("one-way direction")));
});

test("the GM clears a stale edge-corner record; others cannot",async()=>{
  const {car,counter}=await rig();shortLedge();
  await command("move",car,north(counter));
  car.testUserPermission=()=>true;
  await assert.rejects(execute({action:"edgeCornerClear",actorUuid:car.uuid,payload:{phase:phaseKey(saved)}},owner),/Only the GM/);
  const restored=car.system.handlingClass+2;
  assert.match(await command("edgeCornerClear",car),new RegExp(`front-left corner is no longer recorded over an edge; HC ${restored}`));
  assert.equal(car.system.handlingClass,restored);
  assert.equal(car.system.turnState.edgeCorner,null);
  await assert.rejects(command("edgeCornerClear",car),/No corner is recorded/);
});

test("the Wall form gains an edge height field, and saves that would leave an unusable edge are refused",()=>{
  assert.match(edgeFieldsetHTML(1.5),/name="flags\.ballistic-asphalt\.edge" min="0" max="100" step="any" value="1\.5"/);
  assert.match(edgeFieldsetHTML(null),/value="" placeholder="not an edge"/);
  const merge=(target,changes)=>{const out=structuredClone(target);for(const [key,value] of Object.entries(changes)){if(value&&typeof value==="object"&&!Array.isArray(value))out[key]=merge(out[key]??{},value);else out[key]=value;}return out;};
  globalThis.foundry.utils.mergeObject=(target,changes)=>merge(target,changes);
  const warnings=[];globalThis.ui.notifications.warn=text=>warnings.push(text);
  const plain={toObject:()=>({dir:0,move:20,sight:20,light:20,sound:20,flags:{}})};
  assert.equal(checkEdgeWallUpdate(plain,{flags:{"ballistic-asphalt":{edge:1}}}),false);
  assert.equal(checkEdgeWallUpdate(plain,{dir:2,move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}}),true);
  assert.equal(checkEdgeWallUpdate(plain,{dir:2,move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:101}}}),false);
  assert.equal(checkEdgeWallCreate(plain,{move:10}),true);
  assert.deepEqual(warnings,[EDGE_DIRECTION_REFUSAL,EDGE_HEIGHT_REFUSAL]);
  // The render hook adds the fieldset once, for the GM.
  const inserted=[];const body={insertAdjacentHTML:(where,html)=>inserted.push(html)};
  const form={tagName:"FORM",querySelector:selector=>selector===".standard-form"?body:inserted.length?{}:null};
  globalThis.HTMLElement=class{};Object.setPrototypeOf(form,HTMLElement.prototype);
  addEdgeWallFields({document:{flags:{"ballistic-asphalt":{edge:2}}}},form);addEdgeWallFields({document:{flags:{}}},form);
  assert.equal(inserted.length,1);assert.match(inserted[0],/value="2"/);
});

test("a new encounter keeps a corner recorded over an edge, with handling at -6",async()=>{
  const {car,counter}=await rig();shortLedge();
  await command("move",car,north(counter));settle(car);
  const hc=car.system.handlingClass,record=structuredClone(car.system.turnState.edgeCorner);
  await command("end");await command("start");
  assert.deepEqual(car.system.turnState.edgeCorner,record);
  assert.equal(car.system.handling,-6);
  assert.equal(car.system.handlingClass,hc);
});

test("a corner that goes over in the same step another comes back is a fresh drop",()=>{
  // Two edges: the rear-left corner returns over one as the front-right goes over the other.
  const make=(id,c)=>edgeFromWall({id,c,dir:2,move:0,sight:0,light:0,sound:0,flag:1},100);
  const front=make("f",[40,750,100,750]),rear=make("r",[-100,850,10,850]);
  const flipped=traceEdgeSupport({poses:[{x:0.25,y:8.5,rotation:0},{x:0.25,y:7.4,rotation:0}],length:1,width:0.5,edges:[{...front,id:"f"},{...rear,normal:{x:0,y:1},id:"r"}],off:{"rear-left":"r"}});
  assert.deepEqual(flipped.returned,["rear-left"]);
  assert.deepEqual(flipped.dropped,[{corner:"front-right",edge:"f",alone:true}]);
  assert.deepEqual(flipped.off,{"front-right":"f"});
});

test("a recorded corner and a second corner over make an end drop; the corner record is cleared with its HC back",async()=>{
  const {car,counter}=await rig();shortLedge();const hc=car.system.handlingClass;
  await command("move",car,north(counter));settle(car);await command("next");
  edgeWall([30,700,200,700]);
  const report=await command("move",car,north(counter));
  assert.match(report,new RegExp(`went over the edge front end first \\(Wall w1, 1"; Wall w2, 1"\\); the front-left corner record is cleared, HC ${hc}; falls 1"`));
  assert.equal(car.system.turnState.edgeCorner,null);
  assert.deepEqual(car.system.turnState.falling.drop,{kind:"front"});
});

test("edges of different heights, or a vehicle already falling, leave the drop to the GM",async()=>{
  const {car,counter}=await rig();edgeWall([-100,750,20,750]);edgeWall([20,750,200,750],{height:2});
  assert.match(await command("move",car,north(counter)),/front end first \(Wall w1, 1"; Wall w2, 2"\); its edges have different heights: the GM resolves the drop and places the counter/);
  assert.equal(car.system.turnState.falling,undefined);
});

test("the GM clears an edge-corner record outside an encounter, and an unsupported one without touching HC",async()=>{
  const {car,counter}=await rig();shortLedge();
  await command("move",car,north(counter));settle(car);
  await command("end");
  const restored=car.system.handlingClass+2;
  assert.match(await execute({action:"edgeCornerClear",actorUuid:car.uuid,payload:{}},(await import("./support/gameplay-fixture.mjs")).gm),new RegExp(`HC ${restored}`));
  car.system.turnState.edgeCorner={corner:7};
  const hc=car.system.handlingClass;
  assert.match(await execute({action:"edgeCornerClear",actorUuid:car.uuid,payload:{}},(await import("./support/gameplay-fixture.mjs")).gm),/unsupported edge-corner record is removed; HC is left at/);
  assert.equal(car.system.handlingClass,hc);assert.equal(car.system.turnState.edgeCorner,null);
});
