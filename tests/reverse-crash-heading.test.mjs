// SPDX-License-Identifier: GPL-3.0-only
// Classic Crash Table 1 (p. 17): a vehicle that loses control carries on in
// the direction it was travelling. These cases check that reversing vehicles
// record a crash heading opposite their facing on every non-collision path.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing,gun} from "./support/gameplay-fixture.mjs";
import {CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";

beforeEach(resetGameplay);

async function car(rotation,speed) {
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,400,400,rotation);canvas.scene=scene;
  await command("start");a.system.speed=speed;a.system.handling=-6;
  return {a,t};
}

for(const [speed,heading] of [[30,90],[-30,270]]) {
  test(`a hazard before any move this turn crashes along the travel at ${speed} mph`,async()=>{
    const {a}=await car(90,speed);
    await command("hazard",a,{difficulty:6});
    assert.ok(a.system.turnState.crash,"the driver lost control");
    assert.equal(a.system.turnState.crash.travelHeading,heading);
  });
}

test("a hazard after a reverse move crashes opposite the recorded facing",async()=>{
  const {a,t}=await car(0,-30);a.system.handling=3;
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.equal(a.system.turnState.heading,0);
  a.system.handling=-6;
  await command("hazard",a,{difficulty:6});
  assert.equal(a.system.turnState.crash.travelHeading,180);
});

test("a burning-oil hazard met while reversing crashes the vehicle backwards",async()=>{
  const {a,t}=await car(0,-30);
  roadDrawing({x:t.x,y:t.y+100,rotation:0,shape:{width:100,height:200},flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.ok(a.system.turnState.crash,"the burning-oil hazard caused a crash");
  assert.equal(a.system.turnState.crash.travelHeading,180);
});

test("a reversing maneuver that loses control crashes opposite the facing",async()=>{
  const {a,t}=await car(0,-30);a.system.handling=-6;
  await command("move",a,{tokenUuid:t.uuid,kind:"bend",angle:15,distance:1});
  assert.ok(a.system.turnState.crash,"the bend caused a crash");
  // The crash follows the direction of travel before the maneuver.
  assert.equal(a.system.turnState.crash.travelHeading,180);
});

test("a reversing jump landing that loses control crashes opposite the facing",async()=>{
  const {a}=await car(90,-40);a.system.design.tire="solid";
  const report=await command("jumpLanding",a,{angle:30,slope:"level"});
  assert.match(report,/landing hazard D2/);
  assert.equal(a.system.turnState.crash.travelHeading,270);
});

test("a hit on a reversing vehicle queues its travel direction for the hazard",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Gun car",p),b=vehicle("Backing car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,90);canvas.scene=scene;const weapon=await gun(a);await command("start");b.system.speed=-50;await command("skipMovement",b);
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  assert.equal(saved.pending.at(-1).actorUuid,b.uuid);
  assert.equal(saved.pending.at(-1).travelHeading,270,"the target backs west while facing east");
  // Phase-end resolution uses the heading queued with the hit, even if the
  // target's record changes before then.
  b.system.handling=-6;b.system.speed=50;saved.pending.at(-1).amount=12;
  await command("next");
  assert.ok(b.system.turnState.crash,"the hit cost the target control");
  assert.equal(b.system.turnState.crash.travelHeading,270);
});

test("a hazard after a fishtail reads the counter's new facing",async()=>{
  const {a,t}=await car(0,-50);
  // An earlier move this turn recorded a north facing.
  a.system.turnState.heading=0;
  a.system.turnState.crash={kind:"fishtail",total:6,angle:30,followup:false,firePenalty:-6,travelHeading:180,direction:-1,remaining:0};
  await command("crash",a,{tokenUuid:t.uuid});
  assert.notEqual(t.rotation,0,"the fishtail turned the counter");
  assert.equal(a.system.turnState.crash,null);
  a.system.handling=-6;
  await command("hazard",a,{difficulty:6});
  assert.equal(a.system.turnState.crash.travelHeading,(t.rotation+180)%360);
});

test("a crash that replaces an ongoing skid keeps the skid's direction of travel",async()=>{
  const {a}=await car(90,30);
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:0,followup:0,travelHeading:0,direction:1};
  await command("hazard",a,{difficulty:6});
  assert.notEqual(a.system.turnState.crash.total,0,"a worse crash replaced the skid");
  assert.equal(a.system.turnState.crash.travelHeading,0,"still sliding north, not east along the facing");
});

test("a second replacement in the same phase still keeps the ongoing slide's direction",async()=>{
  const {a}=await car(90,30);
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:0,followup:0,travelHeading:0,direction:1};
  await command("hazard",a,{difficulty:6});
  assert.equal(a.system.turnState.crash.travelHeading,0);
  // Let a second hazard's crash replace the first one.
  a.system.turnState.crash.total=0;
  await command("hazard",a,{difficulty:6});
  assert.notEqual(a.system.turnState.crash.total,0);
  assert.equal(a.system.turnState.crash.travelHeading,0);
});

test("a worse crash replaces one recorded earlier this phase with its own heading",async()=>{
  const {a}=await car(90,-30);
  // Recorded during this phase's move (say by a road hazard); it has not moved the vehicle yet.
  a.system.turnState.crash={kind:"skid",total:0,notBefore:phaseStamp(saved)+1,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:0,followup:0,travelHeading:45,direction:1};
  await command("hazard",a,{difficulty:6});
  assert.notEqual(a.system.turnState.crash.total,0,"a worse crash replaced it");
  assert.equal(a.system.turnState.crash.travelHeading,270);
});

test("a reversing vehicle's skid and the rest of its move both go backwards",async()=>{
  // At 50 mph the vehicle moves one inch every phase.
  const {a,t}=await car(0,-50);
  a.system.turnState.crash={kind:"skid",total:7,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:null,followup:0,travelHeading:180,direction:1};
  const before=t.y;
  await command("crash",a,{tokenUuid:t.uuid});
  // A quarter-inch skid south, then three quarters of ordinary reverse travel.
  assert.equal(t.y-before,100);assert.equal(t.rotation,0);
});

test("a sidecar jettison with no heading reads the cycle's facing instead of north",async()=>{
  const rider=driver("Rider"),cycle=vehicle("Sidecar bike",rider);
  cycle.system.design={...cycle.system.design,body:"cycleHeavy",plant:"cycle3",wheels:2,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:"plastic"};
  for(const face of ["left","right","top","underbody"])cycle.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  for(const face of ["front","rear"])cycle.system.armor[face]={value:10,max:10,metal:0,metalMax:0};
  await cycle.createEmbeddedDocuments("Item",[structuredClone(CYCLE_ACCESSORIES.jettisonJoining)]);
  await command("build",cycle);game.actors.push(rider,cycle);token(cycle,400,400,90);canvas.scene=scene;
  await command("start");cycle.system.speed=60;cycle.system.handling=-6;
  await command("skipMovement",cycle);
  await command("jettisonSidecar",cycle,{});
  assert.ok(cycle.system.turnState.crash,"the D2 jettison hazard caused a crash");
  assert.equal(cycle.system.turnState.crash.travelHeading,90);
});

// A reversing car facing north slides east (90°), then backs south.
async function slidingCar(oil,{followup=0,total=7}={}) {
  const {a,t}=await car(0,-50);
  a.system.turnState.crash={kind:"skid",total,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:null,followup,travelHeading:90,direction:1};
  roadDrawing({...oil,rotation:0,flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
  const report=await command("crash",a,{tokenUuid:t.uuid});
  return {a,t,report};
}

test("a road hazard met on a crash's final slide crashes along the slide",async()=>{
  // The counter's right edge reaches x 460 only while sliding east.
  const {a,report}=await slidingCar({x:460,y:300,shape:{width:100,height:150}});
  assert.match(report,/burning oil/);
  assert.ok(a.system.turnState.crash,"the burning-oil hazard caused a new crash");
  assert.equal(a.system.turnState.crash.travelHeading,90);
});

test("a road hazard met after a skid's slide uses ordinary reverse travel",async()=>{
  // Only the reverse leg after the slide reaches y 520.
  const {a,report}=await slidingCar({x:400,y:520,shape:{width:100,height:100}});
  assert.match(report,/burning oil/);
  assert.ok(a.system.turnState.crash,"the burning-oil hazard caused a new crash");
  assert.equal(a.system.turnState.crash.travelHeading,180);
});

test("a road hazard after the slide uses reverse travel even with a follow-up skid pending",async()=>{
  // The follow-up skid is installed before the move's road contacts resolve;
  // a total of 0 lets the burning-oil crash replace it.
  const {a,report}=await slidingCar({x:400,y:520,shape:{width:100,height:100}},{followup:0.5,total:0});
  assert.match(report,/burning oil/);
  assert.ok(a.system.turnState.crash,"a crash is pending");
  assert.notEqual(a.system.turnState.crash.distance,0.5,"the burning-oil crash replaced the follow-up skid");
  assert.equal(a.system.turnState.crash.travelHeading,180);
});
