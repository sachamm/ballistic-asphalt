// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLIMBING_TASKS,climbingTask} from "../module/rules/characters.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {terrainFormData,terrainFormValues,describeTerrain,terrainRegionFormView} from "../module/sheets/terrain-region-form.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,owner,RegionDocument} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {driverTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

// Every 2d6 roll in the test totals `total`.
function rollTotal(total) {
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?total:0;this.dice=[];return this;}};
}
function climber(name="Climber",system={}) {
  const p=driver(name);p.system.pedestrian={pace:"stationary"};Object.assign(p.system,system);game.actors.push(p);return p;
}

test("Classic p. 40 climbing tasks carry the stated difficulty modifiers",()=>{
  assert.deepEqual(Object.fromEntries(Object.entries(CLIMBING_TASKS).map(([key,task])=>[key,task.modifier])),{tree:-1,fence:-2,building3:-3,building4:-4,building5:-5});
  assert.equal(climbingTask("fence").modifier,-2);
  assert.throws(()=>climbingTask("cliff"),/climbing task/);
  assert.throws(()=>climbingTask(""),/climbing task/);
});

test("a graded Climbing check adds the task modifier to base Climbing",async()=>{
  const p=climber();
  rollTotal(8);
  assert.equal(await command("skillCheck",p,{skill:"climbing",climbingTask:"tree"}),"Climber, Climbing (Tree, -1): 2d6 8, additional modifier 0, total 7; success.");
  assert.equal(await command("skillCheck",p,{skill:"climbing",climbingTask:"fence"}),"Climber, Climbing (Fence, -2): 2d6 8, additional modifier 0, total 6; failure.");
  rollTotal(10);
  assert.match(await command("skillCheck",p,{skill:"climbing",climbingTask:"building5",modifier:2}),/Climbing \(Building, GM grade, -5\): 2d6 10, additional modifier 2, total 7; success\./);
  assert.match(await command("skillCheck",p,{skill:"climbing",climbingTask:"building4"}),/total 6; failure\./);
});

test("improved Climbing, wounds and the natural-two rule still apply to a graded climb",async()=>{
  const skilled=climber("Skilled",{campaign:{general:0,funds:0,months:0,skillPoints:[],skills:[{key:"climbing",level:2}],log:[]}});
  rollTotal(6);
  assert.match(await command("skillCheck",skilled,{skill:"climbing",climbingTask:"building3"}),/total 5; failure/);
  rollTotal(7);
  assert.match(await command("skillCheck",skilled,{skill:"climbing",climbingTask:"fence"}),/total 7; success/);
  const wounded=climber("Wounded");wounded.system.health.value=2;
  rollTotal(9);
  assert.match(await command("skillCheck",wounded,{skill:"climbing",climbingTask:"tree"}),/total 6; failure/);
  rollTotal(2);
  assert.match(await command("skillCheck",climber("Expert",{campaign:{general:0,funds:0,months:0,skillPoints:[],skills:[{key:"climbing",level:9}],log:[]}}),{skill:"climbing",climbingTask:"tree"}),/total 10; failure/);
});

test("climbing tasks are refused on other skills and unknown tasks are refused before rolling",async()=>{
  const p=climber();let rolled=0;
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolled++;this.total=7;this.dice=[];return this;}};
  await assert.rejects(command("skillCheck",p,{skill:"running",climbingTask:"tree"}),/A climbing task applies only to Climbing checks\./);
  await assert.rejects(command("skillCheck",p,{skill:"climbing",climbingTask:"cliff"}),/climbing task/);
  await assert.rejects(command("skillCheck",p,{skill:"climbing",climbingTask:0}),/climbing task/);
  await assert.rejects(command("skillCheck",p,{skill:"running",climbingTask:false}),/only to Climbing/);
  assert.equal(rolled,0);
  assert.match(await command("skillCheck",p,{skill:"climbing",climbingTask:"none"}),/^Climber, Climbing: 2d6 7, additional modifier 0, total 7; success\.$/);
});

test("only the GM's sheet offers the climb grades, and sends one only with a Climbing check",()=>{
  const template=driverTemplates();
  assert.match(template,/\{\{#if gm\}\}<label>Climb grade \(Climbing checks only\)<select data-input="climbingTask"><option value="">From the map<\/option><option value="none">No grade<\/option>\{\{#each climbingTasks\}\}/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/task=skill==="climbing"&&game\.user\.isGM\?this\._input\("climbingTask"\):""/);
  assert.match(sheet,/climbingTasks:document\.type==="driver"\?Object\.entries\(CLIMBING_TASKS\)/);
});

// Sacha, 2026-12-25: the map holds the grade.
const mark=(name,terrain,x,y,size=50)=>{const region=new RegionDocument();region.name=name;Object.assign(region.source,{name,shapes:[{type:"rectangle",x,y,width:size,height:size,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});scene.regions.push(region);return region;};
function onScene(p,x=100,y=100){const foot=token(p,x,y,0);foot.width=foot.height=0.25;canvas.scene=scene;return foot;}
const asPlayer=(p,payload={})=>execute({action:"skillCheck",actorUuid:p.uuid,payload:{skill:"climbing",...payload}},owner);

test("a check takes the grade of what the climber is in or beside",async()=>{
  const p=climber(),foot=onScene(p);rollTotal(9);
  mark("Old oak",{kind:"climb",climb:"tree"},125,100);mark("Tower",{kind:"fixedObstacle",dp:40,climb:"building4"},300,100);
  assert.equal(await asPlayer(p),"Climber, Climbing (Tree, -1, Old oak): 2d6 9, additional modifier 0, total 8; success.");
  foot.x=310;assert.match(await asPlayer(p),/Climbing \(Building, GM grade, -4, Tower\).*total 5; failure/);
});

test("with no grade there a player is refused before rolling, and the GM can give one",async()=>{
  const p=climber();let rolled=0;globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolled++;this.total=9;this.dice=[];return this;}};
  await assert.rejects(asPlayer(p),/no counter on the scene.*The GM sets one on the map/);
  const foot=onScene(p);mark("Old wall",{kind:"fixedObstacle",dp:40},125,100);
  await assert.rejects(asPlayer(p),/nothing with a climb grade here\. The GM sets one on the map/);
  for(const climbingTask of ["tree","none"])await assert.rejects(asPlayer(p,{climbingTask}),/Only the GM can give another/);
  await assert.rejects(command("skillCheck",p,{skill:"climbing"}),/choose a grade for this roll/);assert.equal(rolled,0);
  assert.match(await command("skillCheck",p,{skill:"climbing",climbingTask:"fence"}),/\(Fence, -2\)/);
  mark("Oak",{kind:"climb",climb:"tree"},125,100);mark("Fence",{kind:"climb",climb:"fence"},75,100,25);
  await assert.rejects(asPlayer(p),/different grades \(Oak, Fence\)/);
  mark("Gate",{kind:"climb",climb:"fence"},100,100,25);foot.x=125;assert.match(await asPlayer(p),/Tree, -1, Oak/,"the one the climber is in comes before one beside it");
});

test("a grade is saved on a fixed obstacle or alone, and older Regions read as before",()=>{
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20}),{kind:"fixedObstacle",dp:20});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20,climb:"building5"}),{kind:"fixedObstacle",dp:20,climb:"building5"});
  assert.throws(()=>terrainRegionData({kind:"climb"}),/climb grade/);assert.throws(()=>terrainRegionData({kind:"climb",climb:"cliff"}),/climb grade/);
  assert.throws(()=>terrainRegionData({kind:"fixedObstacle",dp:80,wall:"low",climb:"fence"}),/arena wall takes no climb grade/);
  assert.deepEqual(terrainFormData({kind:"climb",climbGrade:"tree",climb:"fence"}),{kind:"climb",climb:"tree"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"20",climb:"fence",climbGrade:"tree"}),{kind:"fixedObstacle",dp:20,climb:"fence"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"20",climb:""}),{kind:"fixedObstacle",dp:20});
  for(const saved of [{kind:"climb",climb:"tree"},{kind:"fixedObstacle",dp:20,climb:"fence"}])assert.deepEqual(terrainFormData(terrainFormValues(saved)),saved);
  assert.equal(describeTerrain({kind:"climb",climb:"tree"}),"Something to climb, Tree, -1");
  assert.equal(describeTerrain({kind:"fixedObstacle",dp:20,climb:"fence"}),"Fixed obstacle, 20 DP, DM 1, climb grade Fence, -2");
  const view=terrainRegionFormView({source:{shapes:[],flags:{}},isGM:true,values:{kind:"climb",climbGrade:"tree"}});
  assert.equal(view.show.climb,true);assert.equal(view.values.climbGradeOptions.find(option=>option.selected).value,"tree");
});

test("something to climb has no effect on a vehicle driving over it",async()=>{
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);const counter=token(car,0,400,0);canvas.scene=scene;
  mark("Oak",{kind:"climb",climb:"tree"},0,300,100);await command("start");car.system.speed=50;
  assert.doesNotMatch(await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid}),/Oak/);
});
