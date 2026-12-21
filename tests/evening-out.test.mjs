// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 14, evening-out: a D0 alignment onto the grid lines after a
// maneuver that leaves the counter parallel to them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {parallelToGrid,gridOffsets,evenOutPose} from "../module/rules/evening-out.mjs";
import {evenOutRefusal} from "../module/services/evening-out.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing,owner,RegionDocument} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";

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

// The counter's saved centre pose in tabletop inches.
const poseOf=t=>{const scale=scene.grid.size*15/scene.grid.distance;return {x:(t.x+t.width*scene.grid.size/2)/scale,y:(t.y+t.height*scene.grid.size/2)/scale,rotation:t.rotation,level:t.level};};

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
  const report=await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  a.update=update;
  assert.match(report,/oil: direct contact/);
  assert.match(report,/evening-out is not available after this maneuver \(eligibility write refused\)/);
  assert.deepEqual(oil.getFlag("ballistic-asphalt","hazard").checked,[a.uuid]);
  assert.equal(saved.movementStarted,true);
});

test("evening-out comes straight out of the maneuver: not after the counter turns or moves",async()=>{
  const {a,t}=await drifted();
  // Turned off the grid by the maneuver, then back by hand.
  t.rotation=15;t.rotation=0;t.x=436;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/comes straight out of the maneuver/);
  t.x=435;
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});assert.equal(t.x,425);
});

test("a refused counter update leaves the phase's evening-out spent",async()=>{
  const {a,t}=await drifted();
  const update=t.update;t.update=async()=>undefined;
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/counter was not moved/);
  t.update=update;assert.equal(t.x,435);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/already evened out this phase/);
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
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/changed level since/);
  assert.equal(t.x,435);
});

test("a counter moved during the record write is not moved again",async()=>{
  const {a,t}=await drifted();
  const update=a.update.bind(a);
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(Object.keys(changes).some(key=>key.endsWith("evenedOut")))t.x=900;return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/moved while evening out was being recorded/);
  a.update=update;assert.equal(t.x,900);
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
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/changed level since/);
  assert.equal(t.x,435);
});

test("a counter that enters the swept area during the record write stops evening-out",async()=>{
  const {a,t}=await drifted();
  // The car spans x 435-485 px and moves left to 425. A walker starts well clear.
  const q=driver("Walker");game.actors.push(q);const walker=token(q,900,300,0);
  const update=a.update.bind(a);
  a.update=async(changes,...rest)=>{const result=await update(changes,...rest);if(Object.keys(changes).some(key=>key.endsWith("evenedOut")))walker.x=380;return result;};
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/would now bring the counter into contact with Walker .*it was not moved, and this phase's evening-out is spent/);
  a.update=update;assert.equal(t.x,435);
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/already evened out this phase/);
});

// A fixed-obstacle terrain Region, in scene pixels.
function terrainRegion(name,{x,y,width,height},{level=true}={}) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20}}}});
  document.includedInLevel=()=>level;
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

test("a terrain Region on another scene level does not block evening-out",async()=>{
  const {a,t}=await drifted();
  terrainRegion("Upper stump",{x:427,y:320,width:5,height:20},{level:false});
  await command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0});
  assert.equal(t.x,425);
});
