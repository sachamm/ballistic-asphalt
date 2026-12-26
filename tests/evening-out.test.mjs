// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 14, evening-out: a D0 alignment onto the grid lines after a
// maneuver that leaves the counter parallel to them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {parallelToGrid,gridOffsets,evenOutPose} from "../module/rules/evening-out.mjs";
import {evenOutRefusal,poseSnapshot,tokenStamp,watchCounterEdits} from "../module/services/evening-out.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing,owner,RegionDocument,gmNotices} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {conditionsChange} from "../module/rules/conditions.mjs";

beforeEach(resetGameplay);

test("only counters parallel to the grid lines can be evened out",()=>{
  for(const rotation of [0,90,180,270,360,-90])assert.equal(parallelToGrid(rotation),true,`${rotation}`);
  for(const rotation of [15,45,75,105])assert.equal(parallelToGrid(rotation),false,`${rotation}`);
  assert.throws(()=>gridOffsets({pose:{x:4,y:4,rotation:15},length:1,width:0.5}),/not parallel/);
});

test("the owner picks the grid line on each side; the move is under one square",()=>{
  // Facing east: the one-inch length runs along X. Near edges at x 3.8, y 4.85.
  const shape={pose:{x:4.3,y:5.1,rotation:90},length:1,width:0.5};
  const offsets=gridOffsets(shape);
  assert.equal(offsets.x.aligned,false);assert.ok(Math.abs(offsets.x.down+0.05)<1e-9&&Math.abs(offsets.x.up-0.2)<1e-9);
  const near=(pose,x,y)=>assert.ok(Math.abs(pose.x-x)<1e-9&&Math.abs(pose.y-y)<1e-9,JSON.stringify(pose));
  near(evenOutPose(shape,{dx:1,dy:-1}),4.5,5);
  near(evenOutPose(shape,{dx:-1,dy:1}),4.25,5.25);
  assert.equal(evenOutPose(shape,{dx:1,dy:-1}).rotation,90);
  assert.throws(()=>evenOutPose(shape,{dx:0,dy:1}),/Choose a direction along X/);
});

test("an axis already on the grid takes no direction, and an aligned counter has nothing to do",()=>{
  const shape={pose:{x:4.25,y:5.1,rotation:0},length:1,width:0.5};
  assert.throws(()=>evenOutPose(shape,{dx:1,dy:1}),/already on the grid lines along X/);
  assert.ok(Math.abs(evenOutPose(shape,{dx:0,dy:1}).y-5.25)<1e-9);
  assert.throws(()=>evenOutPose({...shape,pose:{...shape.pose,y:5}},{dx:0,dy:0}),/already exactly on the grid/);
  assert.throws(()=>evenOutPose({pose:{x:4,y:4,rotation:0},length:1,width:0.4},{dx:1,dy:1}),/whole quarter-inch squares/);
  assert.throws(()=>evenOutPose(shape,{dx:2,dy:1}),/X direction/);
});

test("evening-out follows this phase's maneuver, once, without a crash or special pending",()=>{
  const phase="duel:1:1";
  assert.match(evenOutRefusal({},phase),/follows a maneuver/);
  assert.match(evenOutRefusal({maneuverPhase:"duel:1:0"},phase),/follows a maneuver/);
  assert.equal(evenOutRefusal({maneuverPhase:phase},phase),null);
  assert.match(evenOutRefusal({maneuverPhase:phase,evenedOut:phase},phase),/already evened out/);
  assert.match(evenOutRefusal({maneuverPhase:phase,crash:{kind:"skid"}},phase),/pending crash/);
  assert.match(evenOutRefusal({maneuverPhase:phase,special:{kind:"tStop"}},phase),/special maneuver/);
});

// 100 px per inch. The car's near (left) edge starts 0.1 inch right of a grid line.
async function drifted() {
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  return {p,a,t};
}

test("after a drift the owner evens the car out onto the grid lines at D0",async()=>{
  const {a,t}=await drifted();
  assert.equal(t.x,435);assert.equal(t.y,300);
  const handling=a.system.handling,speed=a.system.speed;
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  assert.match(report,/evened out onto the grid lines \(0\.100 inch, D0/);
  assert.equal(t.x,425);assert.equal(t.y,300);assert.equal(t.rotation,0);
  assert.equal(a.system.handling,handling);assert.equal(a.system.speed,speed);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:0,dy:0}),/already evened out this phase/);
});

test("evening-out is refused without a maneuver this phase and in a later phase",async()=>{
  const p=driver("Pilot"),a=vehicle("Straight",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/follows a maneuver made this phase/);
  resetGameplay();
  const {a:b,t:u}=await drifted();
  await command("next");
  await assert.rejects(command("evenOut",b,{tokenUuid:u.uuid,dx:-1,dy:0}),/follows a maneuver made this phase/);
  assert.equal(u.x,435);
});

test("evening-out may not bring the counter into new contact",async()=>{
  const {a,t}=await drifted();
  // An oil slick whose edge lies just right of the car's right edge (x 485).
  roadDrawing({x:490,y:300,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0}),/contact with oil/);
  assert.equal(t.x,435);
  // Moving the other way stays clear of it.
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("a counter turned off the grid cannot be evened out",async()=>{
  const p=driver("Pilot"),a=vehicle("Bender",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  await command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:15,distance:1});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/parallel to the grid lines/);
});

test("only the counter that made the maneuver can even out",async()=>{
  const {a,t}=await drifted();
  const twin=token(a,610,400,0);
  await assert.rejects(command("evenOut",a,{tokenUuid:twin.uuid,dx:-1,dy:0}),/Only the counter that made this phase's maneuver/);
  assert.equal(twin.x,610);
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

// The counter's saved snapshot and change stamp, as a maneuver records them.
const poseOf=t=>({...poseSnapshot(t),stamp:tokenStamp(t)});

// 99 px per inch: quarter-inch lines fall on half pixels, and saved token
// positions are whole pixels.
async function fractional({x=130,y=396}={}) {
  scene.grid.size=99;
  // y 396 px is a grid line (16 x 24.75 px).
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,x,y,0);canvas.scene=scene;
  await command("start");
  a.system.turnState={...a.system.turnState,phase:phaseKey(saved),maneuverPhase:phaseKey(saved),maneuverToken:t.uuid,maneuverPose:poseOf(t)};
  return {a,t};
}

test("contact is checked at the whole-pixel position the token is saved at",async()=>{
  const {a,t}=await fractional();
  // Moving right puts the left edge on 148.5 px, saved as 149, so the
  // 49.5 px car's right edge ends at 198.5 px instead of 198.
  const q=driver("Walker");game.actors.push(q);const other=token(q,198,396,0);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0}),/contact with/);
  assert.equal(t.x,130);
  other.x=199;
  await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,149);
});

test("counters on another scene level do not block evening-out",async()=>{
  const {a,t}=await drifted();
  const p=driver("Upstairs"),b=vehicle("Parked above",p);game.actors.push(p,b);
  const above=token(b,380,300,0);above.level="upperLevel";
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  assert.equal(t.x,425);
});

test("players are not told what hidden thing blocks evening-out",async()=>{
  const {a,t}=await drifted();
  roadDrawing({x:490,y:300,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await assert.rejects(execute({action:"evenOut",actorUuid:a.uuid,payload:{phase:phaseKey(saved),tokenUuid:t.uuid,dx:1,dy:0}},owner),error=>{
    assert.match(error.message,/anything it is not already touching/);assert.doesNotMatch(error.message,/oil/);return true;
  });
  assert.equal(t.x,435);
});

test("an axis already on the grid keeps its saved pixel position",async()=>{
  // x 148 px is within half a pixel of the 148.5 px line; y 400 px is off the grid.
  const {a,t}=await fractional({x:148,y:400});
  // The car's right edge is at 197.5 px; a walker stands from 198 px.
  const q=driver("Walker");game.actors.push(q);token(q,198,396,0);
  await command("evenOut",a,{tokenUuid:t.uuid,dx:0,dy:-1});
  assert.equal(t.x,148);assert.equal(t.y,396);
});

test("contact anywhere in the swept area refuses evening-out",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,410,410,0);canvas.scene=scene;
  await command("start");a.system.turnState={...a.system.turnState,phase:phaseKey(saved),maneuverPhase:phaseKey(saved),maneuverToken:t.uuid,maneuverPose:poseOf(t)};
  // Up and right: the car's left edge goes 4.1 to 4.25 in and its top 4.1 to 4.0 in.
  // A speck of oil at (4.2, 4.06) is outside both rectangles but inside the sweep.
  roadDrawing({x:419.5,y:405.5,rotation:0,shape:{width:1,height:1},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:-1}),/contact with oil/);
  assert.equal(t.x,410);
});

test("a maneuver whose counter move fails does not allow evening-out",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  const update=t.update;t.update=async()=>{throw new Error("token write refused");};
  await assert.rejects(command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1}),/token write refused/);
  t.update=update;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/follows a maneuver made this phase/);
});

test("counter sizes must be whole squares regardless of the pixel tolerance",()=>{
  assert.throws(()=>gridOffsets({pose:{x:4,y:4,rotation:0},length:1,width:0.504},0.5/99+1e-6),/whole quarter-inch squares/);
});

test("a maneuver whose counter update is cancelled does not allow evening-out",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  // A pre-update hook cancelling the move resolves without changing the token.
  const update=t.update;t.update=async()=>undefined;
  await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1}).catch(()=>{});
  t.update=update;assert.equal(t.x,410);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/follows a maneuver made this phase/);
});

test("a failed eligibility write does not interrupt the move's road effects",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  // Oil on the drift's path.
  const oil=roadDrawing({x:400,y:300,rotation:0,shape:{width:100,height:60},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  const update=a.update.bind(a);
  a.update=async(changes,...rest)=>{if(Object.keys(changes).some(key=>key.endsWith("maneuverPhase")))throw new Error("eligibility write refused");return update(changes,...rest);};
  const gm=gmNotices(),report=await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  a.update=update;
  assert.match(report,/oil: direct contact/);
  // The write's reason goes to the GM's notice only (issue #190).
  assert.match(report,/evening-out is not available after this maneuver \(its record was not saved; the GM has the reason\)/);
  assert.doesNotMatch(report,/eligibility write refused/);assert.ok(gm.some(text=>/evening-out record was not saved \(eligibility write refused\)/.test(text)),gm.join("\n"));
  assert.deepEqual(oil.getFlag("ballistic-asphalt","hazard").checked,[a.uuid]);
  assert.equal(saved.movementStarted,true);
});

test("evening-out comes straight out of the maneuver: turning away and back does not restore it",async()=>{
  const {a,t}=await drifted();
  await t.update({rotation:15});await t.update({rotation:0});
  assert.equal(t.rotation,0);assert.equal(t.x,435);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/comes straight out of the maneuver/);
  assert.equal(t.x,435);
});


test("ending edge to edge with another counter is allowed and spends no movement",async()=>{
  const {a,t}=await drifted();
  // The car spans x 435-485 px; moving right ends its edge on 500 px, where a walker stands.
  const q=driver("Walker");game.actors.push(q);token(q,500,300,0);
  const spent=a.system.turnState.spent;
  await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,450);assert.equal(a.system.turnState.spent,spent,"movement is not spent");
});

test("evening-out is refused after the counter changes level",async()=>{
  const {a,t}=await drifted();
  t.level="upperLevel";
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/changed level or size, or been edited since/);
  assert.equal(t.x,435);
});


test("the maneuver's landing level is the one it landed on, not one set during road effects",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  // Oil on the drift's path; recording its contact moves the counter to another level.
  const oil=roadDrawing({x:400,y:300,rotation:0,shape:{width:100,height:60},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  const setFlag=oil.setFlag.bind(oil);
  oil.setFlag=async(...args)=>{const result=await setFlag(...args);t.level="upperLevel";return result;};
  await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  assert.equal(a.system.turnState.maneuverPose.level,"defaultLevel0000");
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/changed level or size, or been edited since/);
  assert.equal(t.x,435);
});


// A fixed-obstacle terrain Region, in scene pixels.
function terrainRegion(name,{x,y,width,height},{level=null,terrain={kind:"fixedObstacle",dp:20}}={}) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});
  document.fixtureLevel=level;
  scene.regions.push(document);return document;
}

test("a terrain Region in the swept area refuses evening-out; one already touched does not",async()=>{
  const {a,t}=await drifted();
  // Between the car's left edge (435) and the grid line it would move to (425).
  terrainRegion("Stump",{x:427,y:320,width:5,height:20});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/contact with Stump/);
  assert.equal(t.x,435);
  resetGameplay();
  const {a:b,t:u}=await drifted();
  // A Region the car already overlaps does not block it.
  terrainRegion("Hedge",{x:440,y:320,width:20,height:20});
  await command("evenOut",b,{tokenUuid:u.uuid,dx:-1,dy:0});
  assert.equal(u.x,425);
});

test("a terrain Region on another scene level does not block evening-out",async(context)=>{
  // The native check admits only the stock Region methods, so the fixture's
  // level test is replaced on the prototype for this test.
  const original=RegionDocument.prototype.includedInLevel;
  RegionDocument.prototype.includedInLevel=function(level){return this.fixtureLevel==null||this.fixtureLevel===level;};
  context.after(()=>{RegionDocument.prototype.includedInLevel=original;});
  const {a,t}=await drifted();
  terrainRegion("Upper stump",{x:427,y:320,width:5,height:20},{level:"upperLevel"});
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  assert.equal(t.x,425);
});



test("a wall or scene bound that would shorten the move refuses it before anything is spent",async()=>{
  const {a,t}=await drifted();
  // The native movement check reports the endpoint as constrained.
  t.object.constraint=[[{x:435,y:300},{x:430,y:300}],true];
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/native movement constraint/);
  assert.equal(t.x,435);assert.equal(a.system.turnState.evenedOut,undefined);
  delete t.object.constraint;
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("ending edge to edge with a road field is not contact",async()=>{
  const {a,t}=await drifted();
  // The car moves from 435-485 to 450-500 px; the oil starts at 500.
  roadDrawing({x:500,y:300,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}});
  await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,450);
});

// Sacha's ruling, 2026-12-24: the shift may put the car on a different road
// surface, which is then settled for the whole counter as after an ordinary
// move (#245). `surface` is the recorded surface the car comes out of the
// maneuver with; the surface Regions are added afterwards.
async function driftedOn(surface,{straddling=false}={}) {
  const out=await drifted(),{a}=out;
  a.system.conditions={surface,weather:"dry",bank:"flat"};a.system.handlingClass=3;a.system.handling=2;a.system.straddling=straddling;
  return out;
}
const expectedHandling=(a,surface)=>conditionsChange(a.system.design,a.system,{surface});

test("evening-out onto a gravel shoulder records gravel and the straddle it starts, with no control roll",async()=>{
  const {a,t}=await driftedOn("paved");
  // The car spans x 435-485 px; moving right to 450-500 puts its right side on the gravel.
  terrainRegion("Shoulder",{x:490,y:0,width:300,height:1000},{terrain:{kind:"gravel"}});
  const expected=expectedHandling(a,"gravel"),speed=a.system.speed;
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,450);
  assert.match(report,/evened out onto the grid lines \(0\.150 inch, D0; no control roll, speed unchanged\)/);
  assert.match(report,new RegExp(`Drifter, Shoulder, unmarked ground \\(road\\): road surface Paved to Gravel; handling class ${expected.handlingClass}`));
  assert.match(report,/Drifter straddles Paved and Gravel: its maneuvers take \+D1 while it does/);
  assert.equal(a.system.conditions.surface,"gravel");assert.equal(a.system.straddling,true);
  assert.equal(a.system.handlingClass,expected.handlingClass);assert.equal(a.system.handling,expected.handling);
  assert.equal(a.system.speed,speed);
  assert.doesNotMatch(report.replace("no control roll",""),/control|hazard|crash/i);assert.equal(a.system.turnState.crash,undefined);
});

test("evening-out off a gravel shoulder returns the car to paved road and ends its straddle",async()=>{
  const {a,t}=await driftedOn("gravel",{straddling:true});
  // The car's left side (435-440 px) is on the shoulder; moving right to 450-500 clears it.
  terrainRegion("Shoulder",{x:0,y:0,width:440,height:1000},{terrain:{kind:"gravel"}});
  const expected=expectedHandling(a,"paved");
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,450);
  assert.match(report,/Drifter, unmarked ground \(road\): road surface Gravel to Paved/);
  assert.doesNotMatch(report,/straddles/);
  assert.equal(a.system.conditions.surface,"paved");assert.equal(a.system.straddling,false);
  assert.equal(a.system.handlingClass,expected.handlingClass);
});

test("evening-out wholly within the shoulder ends a straddle without changing the surface",async()=>{
  const {a,t}=await driftedOn("gravel",{straddling:true});
  // Paved road up to 440 px under the car's left side; moving right to 450-500 leaves it all on gravel.
  terrainRegion("Road",{x:0,y:0,width:440,height:1000},{terrain:{kind:"paved"}});
  terrainRegion("Shoulder",{x:440,y:0,width:400,height:1000},{terrain:{kind:"gravel"}});
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.doesNotMatch(report,/road surface|straddles/);
  assert.equal(a.system.conditions.surface,"gravel");assert.equal(a.system.straddling,false);assert.equal(a.system.handlingClass,3);
});

test("unmarked ground takes the scene's setting after evening-out, in both settings",async()=>{
  for(const [setting,from,to,name] of [["offroad","paved","offroad","Paved to Open country"],["road","offroad","paved","Open country to Paved"]]) {
    resetGameplay();
    const {a,t}=await driftedOn(from);
    scene.flags={"ballistic-asphalt":{unmarkedGround:setting}};
    const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
    assert.equal(t.x,425);
    assert.match(report,new RegExp(`Drifter, unmarked ground \\(${setting==="offroad"?"off-road":"road"}\\): road surface ${name}`));
    assert.equal(a.system.conditions.surface,to);assert.ok(!a.system.straddling);
  }
});

test("a surface write that does not save is reported, the shift stands, and a retry cannot settle it again",async()=>{
  const {a,t}=await driftedOn("paved");
  terrainRegion("Shoulder",{x:490,y:0,width:300,height:1000},{terrain:{kind:"gravel"}});
  const update=a.update;let surfaceWrites=0;
  a.update=async function(patch,...rest){if(Object.hasOwn(patch,"system.conditions")){surfaceWrites++;return undefined;}return update.call(this,patch,...rest);};
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});
  assert.equal(t.x,450);assert.equal(a.system.turnState.evenedOut,phaseKey(saved));
  assert.match(report,/Drifter, Shoulder, unmarked ground \(road\): road surface not changed to Gravel/);
  assert.doesNotMatch(report,/straddles/);
  assert.equal(a.system.conditions.surface,"paved");assert.ok(!a.system.straddling);assert.equal(surfaceWrites,1);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:0,dy:0}),/already evened out this phase/);
  assert.equal(surfaceWrites,1);
});

test("a surface settlement that throws is reported, and the saved shift still stands (#272 review)",async()=>{
  const {a,t}=await driftedOn("paved");
  terrainRegion("Shoulder",{x:490,y:0,width:300,height:1000},{terrain:{kind:"gravel"}});
  // Once the counter has moved, reading the scene's setting throws, and so does the GM notice for it.
  const flags=scene.flags;let thrown=0;
  Object.defineProperty(scene,"flags",{configurable:true,get(){if(t.x===450){thrown++;throw new Error("scene unreadable");}return flags;},set(value){Object.defineProperty(scene,"flags",{configurable:true,writable:true,value});}});
  const warn=ui.notifications.warn;ui.notifications.warn=()=>{throw new Error("notice failed");};
  let report;
  try{report=await command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0});}
  finally{ui.notifications.warn=warn;Object.defineProperty(scene,"flags",{configurable:true,writable:true,value:flags});}
  assert.ok(thrown>0);
  assert.equal(t.x,450);assert.equal(a.system.turnState.evenedOut,phaseKey(saved));
  assert.match(report,/evened out onto the grid lines \(0\.150 inch, D0; no control roll, speed unchanged\)\. Drifter: road surface not settled \(the GM has the reason\); GM sets it\./);
  assert.equal(a.system.conditions.surface,"paved");
});

test("a redirected counter update settles no surface, even onto a surface Region (#272 review)",async()=>{
  const {a,t}=await driftedOn("paved");
  terrainRegion("Shoulder",{x:490,y:0,width:300,height:1000},{terrain:{kind:"gravel"}});
  const update=t.update;t.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+20},...rest);};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0}),/The counter's update was changed: it was saved at \(4\.950, 3\.500\)/);
  assert.equal(t.x,470);
  assert.equal(a.system.conditions.surface,"paved");assert.ok(!a.system.straddling);assert.equal(a.system.handlingClass,3);
});

test("a shift that starts a straddle without changing the worst surface records only the straddle (#272 review)",async()=>{
  const {a,t}=await driftedOn("gravel");
  // Paved road under the car (435-485 px) with a gravel patch mid-counter, away from every wheel,
  // so the worst surface is gravel but all four wheels are on paved road. Moving left to 425-475
  // puts the left wheels on the gravel shoulder (up to 430 px): still gravel, now straddling.
  terrainRegion("Road",{x:430,y:0,width:500,height:1000},{terrain:{kind:"paved"}});
  terrainRegion("Patch",{x:455,y:340,width:10,height:20},{terrain:{kind:"gravel"}});
  terrainRegion("Shoulder",{x:0,y:0,width:430,height:1000},{terrain:{kind:"gravel"}});
  const report=await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  assert.equal(t.x,425);
  assert.doesNotMatch(report,/road surface/);
  assert.match(report,/Drifter straddles Gravel and Paved: its maneuvers take \+D1 while it does/);
  assert.equal(a.system.conditions.surface,"gravel");assert.equal(a.system.straddling,true);assert.equal(a.system.handlingClass,3);
});

test("a gravel shoulder no longer blocks the shift, but debris, oil and a counter on it still do",async()=>{
  const blockers=[
    ["debris",()=>terrainRegion("Wreckage",{x:490,y:320,width:20,height:20},{terrain:{kind:"debris"}}),/contact with Wreckage/],
    ["oil",()=>roadDrawing({x:490,y:300,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"oil",checked:[]}}}}),/contact with oil/],
    ["a counter",()=>{const q=driver("Walker");game.actors.push(q);token(q,490,300,0);},/contact with Walker/],
  ];
  for(const [label,place,refusal] of blockers) {
    resetGameplay();
    const {a,t}=await driftedOn("paved");
    terrainRegion("Shoulder",{x:490,y:0,width:300,height:1000},{terrain:{kind:"gravel"}});
    place();
    await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0}),refusal,label);
    assert.equal(t.x,435,label);assert.equal(a.system.conditions.surface,"paved",label);
    assert.equal(a.system.turnState.evenedOut,undefined,label);
  }
});

test("a redirected counter update is reported for GM review and spends evening-out",async()=>{
  const {a,t}=await drifted();
  const update=t.update.bind(t);
  t.update=async(changes,...rest)=>update({...changes,x:400},...rest);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/update was changed: it was saved at \(4\.250, 3\.500\), not the checked evened-out position.*spent/);
  assert.equal(t.x,400);assert.equal(a.system.turnState.evenedOut,phaseKey(saved));
  t.update=update;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:1,dy:0}),/already evened out this phase/);
});

test("an update that also changes the counter's level is reported for GM review",async()=>{
  const {a,t}=await drifted();
  const update=t.update.bind(t);
  t.update=async(changes,...rest)=>{const result=await update(changes,...rest);t.level="upperLevel";return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/on another scene level, not the checked evened-out position/);
});

test("a refused counter update leaves the phase's evening-out spent",async()=>{
  const {a,t}=await drifted();
  const update=t.update;t.update=async()=>undefined;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/counter was not moved \(its update was refused\); this phase's evening-out is spent/);
  t.update=update;assert.equal(t.x,435);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/already evened out this phase/);
});

test("the use is spent before the move: a failed record moves nothing, and moving back cannot regain it",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);
  a.update=async(changes,...rest)=>{if(Object.keys(changes).some(key=>key.endsWith("evenedOut")))throw new Error("record refused");return update(changes,...rest);};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/record was not saved \(record refused\); the counter was not moved/);
  a.update=update;assert.equal(t.x,435);
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
  // Put back where the maneuver left it, the counter still cannot even out again.
  t.x=435;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/already evened out this phase/);
  assert.equal(t.x,435);
});

test("the checks are repeated after the record write; a refusal then refunds the use",async()=>{
  const {a,t}=await drifted();
  const q=driver("Walker");game.actors.push(q);const walker=token(q,900,300,0);
  const update=a.update.bind(a);let once=true;
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(once){once=false;walker.x=380;}return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/contact with Walker .*The counter was not moved; this phase's evening-out use was refunded, and the counter can still even out\./);
  assert.equal(t.x,435);assert.equal(a.system.turnState.evenedOut,null);
  walker.x=900;a.update=update;
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("a counter moved during the record write is not moved, and the use is refunded",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);let once=true;
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(once){once=false;t.x=900;}return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/has moved, turned, changed level or size, or been edited since\. The counter was not moved; this phase's evening-out use was refunded, but the counter can no longer even out this phase \(Evening-out comes straight out/);
  a.update=update;assert.equal(t.x,900);
});

test("a refund that cannot be saved leaves the use spent",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);let calls=0;
  a.update=async(changes,...rest)=>{calls++;if(calls===2)throw new Error("refund refused");const result=await update(changes,...rest);if(calls===1)t.x=900;return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/evening-out is spent \(its refund was not saved\)/);
  a.update=update;
});

test("a counter turned to another parallel facing since the maneuver cannot even out",async()=>{
  const {a,t}=await drifted();
  t.rotation=90;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/comes straight out of the maneuver/);
  assert.equal(t.x,435);assert.equal(t.rotation,90);
});

test("moving the counter away and back after the maneuver does not restore evening-out",async()=>{
  const {a,t}=await drifted();
  // A drag away and back: two ordinary token updates that end at the landing pose.
  await t.update({x:600});await t.update({x:435});
  assert.equal(t.x,435);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/moved, turned, changed level or size, or been edited since/);
  assert.equal(t.x,435);
});

// Found live (#186): Foundry's Token documents have no _stats, so the stamp can't come from the document.
test("the fixture's counters carry no modification time, as in Foundry, and can still even out",async()=>{
  const {a,t}=await drifted();
  assert.equal(t._stats,undefined);
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("after the GM's page reloads, evening-out is refused with that reason (fails closed)",async()=>{
  const {a,t}=await drifted();
  const randomID=foundry.utils.randomID;foundry.utils.randomID=()=>"reloadedpage";watchCounterEdits();foundry.utils.randomID=randomID;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/page was reloaded or another GM took over/);
  assert.equal(t.x,435);
  // A record saved before stamps named a session.
  a.system.turnState.maneuverPose.stamp=5;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/page was reloaded or another GM took over/);
});

test("a counter update that throws leaves the use spent and asks the GM to check",async()=>{
  const {a,t}=await drifted();
  const update=t.update;t.update=async()=>{throw new Error("socket lost");};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/counter update failed \(socket lost\); this phase's evening-out is spent, and the GM checks where the counter stands/);
  t.update=update;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/already evened out this phase/);
});

test("a spend that is saved and then throws is refunded, and the counter is not moved",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);let once=true;
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(once&&Object.keys(changes).some(key=>key.endsWith("evenedOut"))){once=false;throw new Error("socket lost after save");}return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/record reported an error \(socket lost after save\); it was refunded and the counter was not moved/);
  a.update=update;assert.equal(t.x,435);assert.equal(a.system.turnState.evenedOut,null);
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("a spend that is saved and then throws, with a refund that fails, is reported as uncertain",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);let calls=0;
  a.update=async(changes,...rest)=>{calls++;if(calls===1){await update(changes,...rest);throw new Error("socket lost after save");}throw new Error("refund refused");};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/could not be given back\. The outcome is uncertain; the GM checks/);
  a.update=update;assert.equal(t.x,435);
});

test("a counter update that is saved and then throws counts as evened out",async()=>{
  const {a,t}=await drifted();
  const update=t.update.bind(t);
  t.update=async(...args)=>{await update(...args);throw new Error("late error");};
  const gm=gmNotices(),report=await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  t.update=update;
  assert.match(report,/evened out onto the grid lines .*The counter update reported an error \(the GM has the reason\) but was saved\./);
  assert.doesNotMatch(report,/late error/);assert.ok(gm.some(text=>/late error/.test(text)),gm.join("\n"));
  assert.equal(t.x,425);
});

test("a landing whose counter can't be tracked says evening-out is unavailable",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  const update=t.update.bind(t);
  t.update=async(...args)=>{const result=await update(...args);t.uuid="";return result;};
  const report=await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  t.update=update;
  assert.match(report,/evening-out is not available after this maneuver \(changes to the counter are not being tracked\)/);
  assert.equal(a.system.turnState.maneuverPhase,undefined);
});

test("an update that resizes the counter about an unchanged centre is reported for GM review",async()=>{
  const {a,t}=await drifted();
  const update=t.update.bind(t);
  // A hook widens the counter by 10 px and shifts it 5 px left: same centre.
  t.update=async(changes,...rest)=>{const result=await update(changes,...rest);t.width=0.6;t.x-=5;return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/saved at \([\d.]+, [\d.]+\) at another size, not the checked evened-out position/);
  assert.equal(a.system.turnState.evenedOut,phaseKey(saved));
});

test("an eligibility record that does not read back whole (its level lost) is reported, and evening-out is refused",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");a.system.speed=50;
  const update=a.update.bind(a);
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(Object.keys(changes).some(key=>key.endsWith("maneuverPose")))delete a.system.turnState.maneuverPose.level;return result;};
  const report=await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  a.update=update;
  assert.match(report,/evening-out is not available after this maneuver \(its record did not read back as written\)/);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/changed level or size, or been edited since/);
});
