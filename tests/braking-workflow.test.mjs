// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
for(const [reduction,consumes]of [[10,false],[15,true]])test(`${reduction} mph braking ${consumes?"uses":"does not use"} the voluntary maneuver slot`,async()=>{
  const pilot=driver("Pilot"),car=vehicle("Braking probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;car.system.speed=60;await command("start");car.system.handling=10;
  await command("speed",car,{speed:60-reduction});assert.equal(Boolean(car.system.turnState.maneuvered),consumes);
  const move=()=>command("move",car,{tokenUuid:counter.uuid,kind:"bend",angle:15,distance:1});
  if(consumes){await assert.rejects(move(),/Only one maneuver/);assert.equal(counter.y,400);}else await move();
});
test("rapid-braking control uses original speed; physical timing remains labeled legacy characterization",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Braking crash probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=50;car.system.handling=-4;
  await command("speed",car,{speed:35});
  // Post-D1 handling -5: original50 needs4, whereas new35 needs3. The fixed3
  // loses only at the original speed; crash2d6=6,+1 speed,-2 difficulty totals5.
  assert.equal(car.system.turnState.crash.total,5);assert.equal(car.system.speed,35);
  // Characterization only: p8 versus p17 timing is not a certified exception.
  assert.equal(car.system.turnState.crash.notBefore,1);
  await assert.rejects(command("crash",car,{tokenUuid:counter.uuid}),/next phase/);
});
for(const [weather,controller,expected]of [["dry",false,1],["heavyRain",false,3],["heavyRain",true,2]])test(`driver rapid-braking fire modifier retains effective D${expected} (${weather}, ABS ${controller})`,async()=>{
  const pilot=driver("Pilot"),other=driver("Other"),car=vehicle("Braking firer",pilot),target=vehicle("Target",other);game.actors.push(pilot,other,car,target);const counter=token(car,0,400,0),targetToken=token(target,0,0,180),weapon=await gun(car);canvas.scene=scene;
  if(controller)await command("preset",car,{preset:"brakeControl"});
  car.system.speed=60;car.system.conditions={surface:"paved",weather,bank:"flat"};await command("start");car.system.handling=10;
  await command("speed",car,{speed:45});assert.equal(car.system.turnState.maneuver,expected);
  await command("skipMovement",car);
  const report=await command("attack",car,{tokenUuid:counter.uuid,targetUuid:targetToken.uuid,itemId:weapon.id,person:pilot.id});
  const modifiers=JSON.parse(/modifiers (\{[^}]+\})/.exec(report)[1]);assert.equal(modifiers.maneuver,-expected);
});
test("rapid braking in a later phase resets the prior phase allowance and maneuver difficulty",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Later-phase brake",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;car.system.speed=60;await command("start");car.system.handling=10;
  await command("move",car,{tokenUuid:counter.uuid,kind:"bend",angle:45,distance:1});await command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1});
  assert.equal(car.system.turnState.spent,2);assert.equal(car.system.turnState.maneuver,3);
  await command("next");await command("speed",car,{speed:45});
  assert.equal(car.system.turnState.spent,0);assert.equal(car.system.turnState.maneuver,1);assert.equal(car.system.turnState.maneuvered,true);
  await command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1});assert.equal(car.system.turnState.spent,1);
});
