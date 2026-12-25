// SPDX-License-Identifier: GPL-3.0-only
// Issue #278, Sacha's house rule (2026-12-24): a pedestrian moves at half speed in water over 1½ ft deep, can't enter
// water over 3 ft deep, and spends a full turn climbing out of a ditch 2 ft wide or more. The readings tested here
// are the coordinator's (destination square decides; exact limits; already in deep water; leaving a ditch).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {pedestrianTerrainAt,waterStepEffect,ditchesLeft,NO_HALF_STEP_LEFT} from "../module/rules/pedestrian-water.mjs";
import {halvedPedestrianSpeed,pedestrianAllowance,pedestrianActionRefusal} from "../module/rules/pedestrians.mjs";
import {obstacleHandlingRefusal} from "../module/rules/obstacle-carrying.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {pedestrianControlsContext} from "../module/sheets/pedestrian-availability.mjs";
import {pedestrianTerrainHere} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,token,command,scene,saved,RegionDocument,boardingFixture,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  region.getFlag=(scope,key)=>region.source.flags?.[scope]?.[key];
  scene.regions.push(region);return region;
}
// 100 px per inch: the walker's square is 25 px. A Region starting at its right edge touches it without holding it.
async function walker({pedestrian={}}={}) {
  const p=driver("Walker");p.system.pedestrian={pace:"run",...pedestrian};game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;
  await command("start");
  return {p,t,x0:t.x,y0:t.y,step:(dx,dy=0)=>command("movePedestrian",p,{dx,dy})};
}
const ahead=(t,terrain,name="Pond",{from=25,width=200}={})=>terrainRegion(name,terrain,[rect(t.x+from,t.y-100,width,300)]);
const toPhase=async phase=>{while(saved.phase!==phase)await command("next");};
// Declines any movement left in each phase on the way: the phase gate counts the ordinary allowance, since a step
// out onto dry ground isn't slowed.
const finishTo=async(p,phase)=>{do{await command("finishPedestrianMove",p);await command("next");}while(saved.phase!==phase);};
const phasesWithSquares=allowances=>allowances.map((value,index)=>value>0?index+1:null).filter(Boolean);
const schedule=(p,halved)=>[1,2,3,4,5].map(phase=>pedestrianAllowance(p.system,{...saved,phase},{halved}));

const square=(x,y)=>({x,y});
const region=(kind,extra,x0=1)=>({kind,name:`${kind}-${x0}`,id:`${kind}-${x0}`,points:[{x:x0,y:0},{x:x0+1,y:0},{x:x0+1,y:1},{x:x0,y:1}],...extra});

test("the square's interior decides: an edge touch is nothing, the deepest water applies, narrow ditches do nothing",()=>{
  const shallow=region("water",{depthFeet:1}),deep=region("water",{depthFeet:4}),ditch=region("ditch",{widthFeet:2}),narrow=region("ditch",{widthFeet:1.5},1);
  assert.deepEqual(pedestrianTerrainAt([deep],square(0.875,0.5)),{depthFeet:0,water:[],ditches:[]},"touching the edge");
  const here=pedestrianTerrainAt([shallow,deep,ditch,narrow,region("debris",{})],square(1.5,0.5));
  assert.equal(here.depthFeet,4);
  assert.deepEqual(here.ditches.map(entry=>entry.widthFeet),[2]);
});

test("exactly 1½ ft isn't slowed, exactly 3 ft can be entered, over 3 ft can't be entered but can be left at half speed",()=>{
  const at=depthFeet=>({depthFeet,water:depthFeet?[{name:"Pond",depthFeet}]:[],ditches:[]});
  assert.deepEqual(waterStepEffect(at(0),at(1.5)),{refusal:null,halved:false,water:[]});
  assert.equal(waterStepEffect(at(0),at(2)).halved,true);
  assert.equal(waterStepEffect(at(0),at(3)).refusal,null);
  assert.match(waterStepEffect(at(3),at(3.5)).refusal,/can't enter water over 3 ft deep \(house rule\)\. Water: Pond \(3\.5 ft\)\./);
  // Already in water over 3 ft: every step is at half speed, deeper, shallower or out onto dry ground.
  for(const to of [5,2,0])assert.deepEqual([waterStepEffect(at(4),at(to)).refusal,waterStepEffect(at(4),at(to)).halved],[null,true]);
  assert.equal(waterStepEffect(at(2),at(0)).halved,false,"leaving shallower water by its destination is ordinary");
  assert.deepEqual(ditchesLeft({ditches:[{id:"a"},{id:"b"}]},{ditches:[{id:"b"}]}),[{id:"a"}]);
});

test("half speed rounds down to the chart's 2.5 mph steps, never below 2.5 mph",()=>{
  assert.deepEqual([25,17.5,12.5,10,7.5,5,2.5,0].map(halvedPedestrianSpeed),[12.5,7.5,5,5,2.5,2.5,2.5,0]);
});

test("the phases each pace moves in at half speed",async()=>{
  // Running at 12.5 mph moves every phase; at half speed (5 mph), phases 1 and 3.
  let {p}=await walker();
  assert.deepEqual(phasesWithSquares(schedule(p,false)),[1,2,3,4,5]);
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[1,3]);
  // Sprinting at 17.5 mph: half is 7.5 mph, phases 1, 3 and 5.
  resetGameplay();({p}=await walker({pedestrian:{pace:"sprint"}}));
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[1,3,5]);
  // Crawling: two squares (phases 2 and 4) become one, in phase 2.
  resetGameplay();({p}=await walker({pedestrian:{pace:"crawl",prone:true}}));
  assert.deepEqual(phasesWithSquares(schedule(p,false)),[2,4]);
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[2]);
  // Irritant crawling at 7.5 mph: half is 2.5 mph, phase 1.
  resetGameplay();({p}=await walker({pedestrian:{pace:"crawl",prone:true}}));p.system.personalEffects={...p.system.personalEffects,gasSevere:300};
  assert.deepEqual(phasesWithSquares(schedule(p,false)),[1,3,5]);
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[1]);
  // A carrier already moves one square a turn, in phase 1 (2.5 mph); half speed leaves that square.
  resetGameplay();({p}=await walker());p.system.carriedObstacle={id:"crate",name:"Crate"};
  assert.deepEqual(phasesWithSquares(schedule(p,false)),[1]);
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[1]);
  // The slowest run (2.5 mph, one square in phase 1) keeps its square.
  resetGameplay();({p}=await walker({pedestrian:{pace:"run",speed:2.5}}));
  assert.deepEqual(phasesWithSquares(schedule(p,true)),[1]);
});

test("steps into water over 1½ ft deep follow the half-speed schedule and say so",async()=>{
  const {p,t,x0,step}=await walker();
  ahead(t,{kind:"water",depthFeet:2});
  assert.match(await step(1),/half speed in water over 1½ ft deep \(house rule\): Pond \(2 ft\)/);
  await finishTo(p,2);
  await assert.rejects(step(1),error=>{assert.equal(error.message,`${NO_HALF_STEP_LEFT} Water: Pond (2 ft).`);return true;});
  await finishTo(p,3);await step(1);
  assert.equal(t.x,x0+50);
});

test("water exactly 1½ ft deep doesn't slow a pedestrian",async()=>{
  const {t,x0,step}=await walker();
  ahead(t,{kind:"water",depthFeet:1.5});
  await step(1);await toPhase(2);await step(1);
  assert.equal(t.x,x0+50);
});

test("water over 3 ft can't be entered; exactly 3 ft can",async()=>{
  let {t,x0,step}=await walker();
  ahead(t,{kind:"water",depthFeet:3.5});
  await assert.rejects(step(1),/can't enter water over 3 ft deep \(house rule\)\. Water: Pond \(3\.5 ft\)\./);
  assert.equal(t.x,x0);
  resetGameplay();({t,x0,step}=await walker());
  ahead(t,{kind:"water",depthFeet:3});
  await step(1);assert.equal(t.x,x0+25);
});

test("a pedestrian already in water over 3 ft moves at half speed, including out of it",async()=>{
  const {t,x0,step}=await walker();
  // The water holds the walker's square and ends at its right edge.
  terrainRegion("Lake",{kind:"water",depthFeet:4},[rect(t.x-100,t.y-100,125,300)]);
  assert.match(await step(1),/half speed in water over 1½ ft deep \(house rule\): Lake \(4 ft\)/);
  assert.equal(t.x,x0+25,"out onto dry ground");
});

test("leaving a ditch 2 ft wide or more takes a climb of five phases without moving first",async()=>{
  const {t,x0,step}=await walker();
  // The ditch holds the next two squares.
  ahead(t,{kind:"ditch",widthFeet:3},"Culvert",{width:50});
  // Entering and moving along inside are ordinary.
  await step(1);await toPhase(2);await step(1);
  assert.equal(t.x,x0+50);
  await toPhase(3);
  await assert.rejects(step(1),/Climbing out of a ditch 2 ft wide or more takes a full turn \(house rule\).*Ditch: Culvert \(3 ft\)\./);
});

test("the climb blocks movement for five phases, then the next step from that square leaves the ditch",async()=>{
  const {p,t,x0,step}=await walker();
  ahead(t,{kind:"ditch",widthFeet:3},"Culvert",{width:50});
  await step(1);
  // The phase of a step doesn't count toward the five.
  await assert.rejects(command("climbDitch",p),/moved this phase; start climbing out of the ditch in a phase without moving/);
  await finishTo(p,2);
  assert.match(await command("climbDitch",p),/climbing out of Culvert; can step out in five phases/);
  await assert.rejects(command("climbDitch",p),/climbing out of a ditch and can step out in 5 phases/);
  for(const action of ["standUp","dropProne"])await assert.rejects(command(action,p),/climbing out of a ditch/);
  await assert.rejects(command("pedestrianPace",p,{pace:"sprint"}),/climbing out of a ditch/);
  await toPhase(3);
  await assert.rejects(step(-1),/climbing out of a ditch and can step out in 4 phases/);
  // Five phases later, in the next turn's phase 2.
  await command("next");await command("next");await command("next");await command("next");
  assert.deepEqual([saved.turn,saved.phase],[2,2]);
  assert.match(await command("climbDitch",p).catch(error=>error.message),/already climbed out/);
  assert.match(await step(-1),/climbed out of Culvert/);
  assert.equal(t.x,x0);
});

test("moving along the ditch after a climb needs a new climb to leave",async()=>{
  const {p,t,x0,step}=await walker();
  ahead(t,{kind:"ditch",widthFeet:2},"Trench",{width:50});
  await step(1);await finishTo(p,2);await command("climbDitch",p);
  for(let i=0;i<5;i++)await command("next");
  await step(1);assert.equal(t.x,x0+50);
  await finishTo(p,3);
  await assert.rejects(step(1),/takes a full turn/);
});

test("a climb waits for the end of resting or standing up",async()=>{
  const {p,t}=await walker({pedestrian:{prone:true,pace:"stationary"}});
  terrainRegion("Culvert",{kind:"ditch",widthFeet:3},[rect(t.x-100,t.y-100,200,300)]);
  await command("standUp",p);
  await assert.rejects(command("climbDitch",p),/Finish standing up before climbing out of a ditch/);
});

test("the half-speed report names only the water over 1½ ft",()=>{
  const to={depthFeet:2,water:[{name:"Puddle",depthFeet:1},{name:"Pond",depthFeet:2}],ditches:[]};
  assert.deepEqual(waterStepEffect({depthFeet:0,water:[],ditches:[]},to).water.map(region=>region.name),["Pond"]);
});

test("a step into rubble that is also deep water uses the rubble rate, not half speed again",async()=>{
  const {p,t,x0,step}=await walker();
  ahead(t,{kind:"water",depthFeet:2});ahead(t,{kind:"rubble"},"Collapsed store");
  const report=await step(1);
  assert.match(report,/through rubble/);assert.doesNotMatch(report,/half speed/);
  assert.equal(t.x,x0+25);assert.equal(pedestrianAllowance(p.system,saved),0);
  // Water over 3 ft still can't be entered, rubble or not.
  resetGameplay();const deep=await walker();
  ahead(deep.t,{kind:"water",depthFeet:4});ahead(deep.t,{kind:"rubble"},"Collapsed store");
  await assert.rejects(deep.step(1),/can't enter water over 3 ft deep/);
});

test("a finished stand-up doesn't keep blocking a climb",async()=>{
  const {p,t,x0,step}=await walker({pedestrian:{prone:true,pace:"stationary"}});
  ahead(t,{kind:"ditch",widthFeet:3},"Culvert",{width:50});
  await command("standUp",p);
  for(let i=0;i<5;i++)await command("next");
  await command("pedestrianPace",p,{pace:"run",speed:12.5});
  await step(1);assert.equal(t.x,x0+25);
  await finishTo(p,saved.phase%5+1);
  // A stale standing-up stamp from the past, as a snapshot might still hold, doesn't count either.
  p.system.pedestrian.standingUntil=phaseStamp(saved)-1;
  assert.match(await command("climbDitch",p),/climbing out of Culvert/);
});

test("a climb and an obstacle pick-up or put-down refuse each other",async()=>{
  const {p,t}=await walker();
  terrainRegion("Culvert",{kind:"ditch",widthFeet:3},[rect(t.x-100,t.y-100,200,300)]);
  await command("climbDitch",p);
  assert.equal(obstacleHandlingRefusal({system:p.system,state:saved,participant:true,action:"pickUp"}),"Finish climbing out of the ditch before handling an obstacle.");
  const handling={...p.system,pedestrian:{...p.system.pedestrian,ditchClimb:null},personalOperation:{kind:"obstacleCarry",action:"pickUp",encounter:saved.id}};
  assert.equal(pedestrianActionRefusal(handling,"climbDitch",saved,{participant:true}),"Finish the pending personal equipment action first.");
});

test("arriving in a ditch from a vehicle counts as moving that phase, and boarding ends a climb",async()=>{
  const {p,a,foot,payload}=await boardingFixture();
  await command("door",p,{...payload,open:true});await phases(5);
  p.system.pedestrian.ditchClimb={encounter:saved.id,until:phaseStamp(saved)+5,x:0,y:0};
  await command("board",p,{...payload,harness:false});await phases(5);
  assert.equal(p.system.onFoot,false);assert.equal(p.system.pedestrian.ditchClimb,null);
  terrainRegion("Culvert",{kind:"ditch",widthFeet:3},[rect(foot.x-2000,foot.y-2000,4000,4000)]);
  a.system.speed=10;await command("jumpFromVehicle",p,payload);
  assert.equal(p.system.onFoot,true);
  await assert.rejects(command("climbDitch",p),/moved this phase/);
});

test("ditches under 2 ft, and climbing from dry ground, do nothing",async()=>{
  const {p,t,x0,step}=await walker();
  ahead(t,{kind:"ditch",widthFeet:1.5},"Gutter",{width:25});
  await assert.rejects(command("climbDitch",p),/no ditch 2 ft wide or more/);
  await step(1);await toPhase(2);await step(1);
  assert.equal(t.x,x0+50);
});

test("the sheet names the water or ditch under the pedestrian and explains the climb",async()=>{
  const {p,t,step}=await walker();
  ahead(t,{kind:"ditch",widthFeet:3},"Culvert",{width:50});
  const context=()=>pedestrianControlsContext({sheetId:"s",person:p,state:saved,paces:[],terrainHere:pedestrianTerrainHere(t)});
  assert.equal(context().pedestrianTerrain,"");
  assert.equal(context().pedestrianHelp.climb.text,"There is no ditch 2 ft wide or more under this pedestrian to climb out of.");
  await step(1);
  assert.match(context().pedestrianTerrain,/^In Culvert \(3 ft wide\): climbing out takes a full turn/);
  assert.match(context().pedestrianHelp.climb.text,/moved this phase/);
  await finishTo(p,2);
  assert.equal(context().pedestrianHelp.climb.text,"");
  await command("climbDitch",p);
  assert.equal(context().pedestrianTerrain,"This pedestrian is climbing out of a ditch and can step out in 5 phases.");
  assert.equal(context().pedestrianHelp.step.text,"This pedestrian is climbing out of a ditch and can step out in 5 phases.");
  // Deep water: the note says every step is at half speed, and the step help reads the halved allowance.
  resetGameplay();const deep=await walker();
  terrainRegion("Lake",{kind:"water",depthFeet:4},[rect(deep.t.x-100,deep.t.y-100,200,300)]);
  const deepContext=()=>pedestrianControlsContext({sheetId:"s",person:deep.p,state:saved,paces:[],terrainHere:pedestrianTerrainHere(deep.t)});
  assert.match(deepContext().pedestrianTerrain,/^In water over 3 ft deep \(Lake \(4 ft\)\): every step is at half speed/);
  await finishTo(deep.p,2);
  assert.equal(deepContext().pedestrianHelp.step.text,NO_HALF_STEP_LEFT);
});
