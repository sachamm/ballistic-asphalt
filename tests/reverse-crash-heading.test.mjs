// SPDX-License-Identifier: GPL-3.0-only
// Classic Crash Table 1 (p. 17): a vehicle that loses control carries on in
// the direction it was travelling. These cases check that reversing vehicles
// record a crash heading opposite their facing on every non-collision path.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing,gun} from "./support/gameplay-fixture.mjs";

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
  token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;const weapon=await gun(a);await command("start");b.system.speed=-20;await command("skipMovement",b);
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  assert.equal(saved.pending.at(-1).actorUuid,b.uuid);
  assert.equal(saved.pending.at(-1).travelHeading,0,"the target backs north while facing south");
});
