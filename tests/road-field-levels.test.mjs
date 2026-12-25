// SPDX-License-Identifier: GPL-3.0-only
// Issue #204: a dropped road field affects only counters on its own scene level;
// a field recording no level reaches every level. Through the real commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fieldReachesLevel,fieldLevelData} from "../module/rules/field-levels.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const GROUND="defaultLevel0000",UPPER="upperLevel000000";
const nextTurn=()=>{saved.turn+=1;saved.phase=1;};
const forceTrigger=()=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice[0].results[0].result=1;}return this;}};};
// A layer car on the ground level whose rear drop puts a half-inch counter at x 0-50, y 500-550 px.
async function laid(preset) {
  scene.levels.set(UPPER,{});
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});
  const layer=a.items.find(item=>item.system.mineTrigger||["mine","improvedMine","oil","burningOil","spikes","smoke","paint"].includes(item.system.kind));
  await command("start");
  await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  return {p,a,t,drawing:scene.drawings[0]};
}
const crosser=(name,level)=>{const q=driver(`${name} driver`),b=vehicle(name,q);game.actors.push(q,b);const u=token(b,0,600,0);u.level=level;saved.participants.push(b.uuid);b.system.speed=10;return {b,u};};

test("the rule: a field reaches only its own levels; one with none reaches every level",()=>{
  assert.equal(fieldReachesLevel([GROUND],GROUND),true);
  assert.equal(fieldReachesLevel([GROUND],UPPER),false);
  assert.equal(fieldReachesLevel(new Set([GROUND]),GROUND),true);
  assert.equal(fieldReachesLevel([GROUND],null),false);
  for(const legacy of [undefined,null,[],new Set()])assert.equal(fieldReachesLevel(legacy,UPPER),true);
  assert.deepEqual(fieldLevelData(GROUND),{levels:[GROUND]});assert.deepEqual(fieldLevelData(null),{});
});

test("every dropped road field records the laying counter's level",async()=>{
  for(const preset of ["mine","improvedMine","remoteMine","dualImprovedMine","spikes","oil","burningOil","smoke","tearGasSmoke","paint"]) {
    resetGameplay();
    const {drawing}=await laid(preset);
    assert.ok(drawing,`${preset} placed a field`);
    assert.deepEqual([...drawing.levels],[GROUND],preset);
  }
});

test("contact mines on one level are not set off by a counter crossing on another",async()=>{
  const {t,drawing}=await laid("mine");t.y=0;
  const {b,u}=crosser("Upper car",UPPER);nextTurn();forceTrigger();
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(report,/mines/);
  assert.equal(scene.drawings.length,1);assert.equal(drawing.getFlag("ballistic-asphalt","hazard").checked.includes(b.uuid),false);
  assert.equal(b.system.armor.underbody.value,20);
});

test("a contact blast reaches only vehicles and pedestrians on the field's level",async()=>{
  const {t}=await laid("mine");t.y=0;
  const {b,u}=crosser("Crosser",GROUND);
  // Beside the mine counter: one car and one pedestrian on each level.
  const r=driver("Upper bystander"),c=vehicle("Upper bystander car",r);game.actors.push(r,c);token(c,60,450,0).level=UPPER;saved.participants.push(c.uuid);
  const s=driver("Ground bystander"),d=vehicle("Ground bystander car",s);game.actors.push(s,d);token(d,60,450,0);saved.participants.push(d.uuid);
  for(const [name,level] of [["Upper walker",UPPER],["Ground walker",GROUND]]){const w=driver(name);w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,60,520,0).level=level;saved.participants.push(w.uuid);}
  nextTurn();forceTrigger();
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/mines: direct contact; trigger 1d6 \[1\] = 1, detonated/);
  assert.match(report,/Crosser: 6 damage to underbody/);
  assert.match(report,/Ground bystander car, tire/);assert.doesNotMatch(report,/Upper bystander car/);
  assert.match(report,/Ground walker: burst/);assert.doesNotMatch(report,/Upper walker/);
});

test("a remote detonation hits only counters on the field's level",async()=>{
  const {p,a,drawing}=await laid("remoteMine");
  const q=driver("Upper victim"),b=vehicle("Upper victim car",q);game.actors.push(q,b);token(b,0,450,0).level=UPPER;saved.participants.push(b.uuid);
  const r=driver("Ground victim"),c=vehicle("Ground victim car",r);game.actors.push(r,c);token(c,0,450,0);saved.participants.push(c.uuid);
  const w=driver("Upper walker");w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,60,500,0).level=UPPER;saved.participants.push(w.uuid);
  nextTurn();
  const report=await command("detonateMines",a,{fieldId:drawing.id,person:p.id});
  assert.match(report,/Ground victim car: underbody/);
  assert.doesNotMatch(report,/Upper victim car/);assert.doesNotMatch(report,/Upper walker/);
  assert.equal(saved.pending.some(hit=>hit.actorUuid===b.uuid||hit.actorUuid===w.uuid),false);
});

test("oil on one level does not reach a counter on another",async()=>{
  scene.levels.set(UPPER,{});
  const q=driver("Driver"),b=vehicle("Oil car",q);game.actors.push(q,b);const u=token(b,0,600,0);u.level=UPPER;canvas.scene=scene;
  await command("start");b.system.speed=10;
  roadDrawing({x:0,y:500,rotation:0,levels:[GROUND],shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(report,/oil/);
});

test("a field saved before levels were recorded still affects every level",async()=>{
  const {t,drawing}=await laid("mine");t.y=0;
  // As saved before #204: no levels on the drawing.
  drawing.levels=[];
  const {b,u}=crosser("Upper car",UPPER);nextTurn();forceTrigger();
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/mines: direct contact; trigger 1d6 \[1\] = 1, detonated/);
});

test("smoke on another level does not block a searchlight between two counters",async()=>{
  // Issue #229: the beam is traced in 3D, so the upper level needs a floor above the counters' heights.
  scene.levels.set(UPPER,{elevation:{bottom:30}});
  const p=driver("Spotter"),q=driver("Target driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);
  await command("preset",a,{preset:"searchlight"});const lamp=a.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");
  const smoke=roadDrawing({x:0,y:200,rotation:0,levels:[UPPER],shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  assert.doesNotMatch(await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/"visibility":-\d/);
  smoke.levels=[GROUND];saved.turn+=1;
  assert.match(await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/"visibility":-\d/);
});

test("a vehicle on another level does not cover a pedestrian from a legacy field's remote burst",async()=>{
  const {p,a,drawing}=await laid("remoteMine");drawing.levels=[];
  // An upper-level car stands between the mine and a ground-level walker.
  const q=driver("Upper car driver"),b=vehicle("Upper car",q);game.actors.push(q,b);const cover=token(b,0,0,90);cover.level=UPPER;cover.x=100;cover.y=500;
  const w=driver("Ground walker");w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,105,500,0);saved.participants.push(w.uuid);
  nextTurn();
  assert.match(await command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/Ground walker: burst/);
});
