// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLIMBING_TASKS,climbingTask} from "../module/rules/characters.mjs";
import {resetGameplay,driver,command} from "./support/gameplay-fixture.mjs";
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
  assert.match(await command("skillCheck",p,{skill:"climbing"}),/^Climber, Climbing: 2d6 7, additional modifier 0, total 7; success\.$/);
  assert.match(await command("skillCheck",p,{skill:"climbing",climbingTask:""}),/^Climber, Climbing: /);
});

test("the sheet offers the climbing tasks and sends one only with a Climbing check",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/<select data-input="climbingTask"><option value="">No graded task<\/option>\{\{#each climbingTasks\}\}/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/task=skill==="climbing"\?this\._input\("climbingTask"\):""/);
  assert.match(sheet,/climbingTasks:document\.type==="driver"\?Object\.entries\(CLIMBING_TASKS\)/);
});
