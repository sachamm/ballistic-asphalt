// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 14, evening-out: a D0 alignment onto the grid lines after a
// maneuver that leaves the counter parallel to them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {parallelToGrid,gridOffsets,evenOutPose} from "../module/rules/evening-out.mjs";
import {evenOutRefusal} from "../module/services/evening-out.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing} from "./support/gameplay-fixture.mjs";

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
