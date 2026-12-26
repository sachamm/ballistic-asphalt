// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
for(const [reduction,consumes]of [[10,false],[15,true]])test(`${reduction} mph braking ${consumes?"uses":"does not use"} the voluntary maneuver slot`,async()=>{
  const pilot=driver("Pilot"),car=vehicle("Braking probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;car.system.speed=60;await command("start");car.system.handling=10;
  await command("speed",car,{speed:60-reduction});assert.equal(Boolean(car.system.turnState.maneuvered),consumes);
  const move=()=>command("move",car,{tokenUuid:counter.uuid,kind:"bend",angle:15,distance:1});
  if(consumes){await assert.rejects(move(),/Only one maneuver/);assert.equal(counter.y,400);}else await move();
});
test("rapid-braking control uses original speed, and its crash takes effect in the braking phase (p. 8)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Braking crash probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=50;car.system.handling=-4;
  await command("speed",car,{speed:35});
  // Post-D1 handling -5: original50 needs4, whereas new35 needs3. The fixed3
  // loses only at the original speed; crash2d6=6,+1 speed,-2 difficulty totals5.
  assert.equal(car.system.turnState.crash.total,5);assert.equal(car.system.speed,35);
  // Sacha's ruling of 2026-12-25: due now, not in the next phase (p. 17).
  assert.equal(car.system.turnState.crash.notBefore,0);
  await assert.rejects(command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1}),/Resolve the pending crash/);
  await command("crash",car,{tokenUuid:counter.uuid});
  // A moderate skid: 3/4 in., 10 mph slower, a point off each tire and a trivial skid in the next phase it moves.
  assert.equal(car.system.speed,25);assert.equal(car.system.tires[0].value,8);
  assert.deepEqual([car.system.turnState.crash.distance,car.system.turnState.crash.notBefore],[0.25,1]);
  await assert.rejects(command("crash",car,{tokenUuid:counter.uuid}),/next phase with movement/);
});
async function brakingCrash({speed=50,target=35,handling=-4,phase=1,total}={}) {
  const pilot=driver("Pilot"),car=vehicle("Braking crash",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;car.system.speed=speed;await command("start");
  setSaved({...saved,phase});car.system.handling=handling;
  const report=await command("speed",car,{speed:target});
  if(total!==undefined)assert.equal(car.system.turnState.crash.total,total);
  return {pilot,car,counter,report,at:{tokenUuid:counter.uuid}};
}
test("the braking report says when its crash takes effect",async()=>{
  const {report}=await brakingCrash();assert.match(report,/The skid takes effect in this phase: resolve it as this vehicle's movement\./);
});
test("a vehicle that no longer moves in the braking phase crashes the next time it moves",async()=>{
  // 35 mph moves in phase 4 only as a half move, 25 mph not at all in it.
  const {car,at,report}=await brakingCrash({speed:40,target:25,phase:4,handling:-6});
  assert.equal(car.system.speed,25);assert.ok(car.system.turnState.crash);assert.match(report,/does not move again this phase, so the \w+ takes effect the next time it moves/);
  await assert.rejects(command("crash",car,at),/resolves in the next phase with movement/);
  await command("next");assert.equal(saved.phase,5);await command("crash",car,at);
});
test("the new speed, the control check and the crash are one write",async()=>{
  const pilot=driver("Pilot"),car=vehicle("One write",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=50;car.system.handling=-4;
  const update=car.update;const writes=[];car.update=async function(patch,...rest){if("system.turnState.crash" in patch||"system.speed" in patch)writes.push(Object.keys(patch));return update.call(this,patch,...rest);};
  await command("speed",car,{speed:35});car.update=update;
  assert.equal(writes.length,1);for(const key of ["system.speed","system.handling","system.turnState.crash","system.turnState.speedChangedTurn","system.turnState.maneuvered"])assert.ok(writes[0].includes(key),key);
});
test("a speed changed while the braking dice roll stops the command before anything is saved",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Raced",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=50;car.system.handling=-4;
  const real=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){car.system.speed=20;return real.apply(this,args);};
  try{await assert.rejects(command("speed",car,{speed:35}),/speed changed while it was braking/);}finally{Roll.prototype.evaluate=real;}
  assert.equal(car.system.speed,20);assert.equal(car.system.turnState.crash??null,null);assert.notEqual(car.system.turnState.maneuvered,true);
});
test("tires lost to hard braking crash in the braking phase too",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Worn tires",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=100;car.system.handling=10;
  car.system.tires=["front-left","front-right","rear-left","rear-right"].map((corner,index)=>({label:corner,corner,value:index?9:2,max:9}));
  await command("speed",car,{speed:65});
  assert.equal(car.system.tires[0].value,0);assert.equal(car.system.turnState.crash.notBefore,0);
});
test("a hazard's crash still waits for the next phase (p. 17)",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Hazard",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=50;car.system.handling=-6;
  await command("hazard",car,{difficulty:3});assert.equal(car.system.turnState.crash.notBefore,1);
  await assert.rejects(command("crash",car,{tokenUuid:counter.uuid}),/next phase/);
  await command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1});
});
test("a braking crash saved before the ruling finishes under its saved timing",async()=>{
  const {car,at}=await brakingCrash({total:5});
  // As version 0.2.0-alpha saved it: due from the phase after the braking.
  car.system.turnState.crash.notBefore=1;const before=JSON.stringify(car.system.turnState.crash);
  await assert.rejects(command("crash",car,at),/next phase/);
  await command("move",car,{...at,kind:"straight",distance:1});assert.equal(JSON.stringify(car.system.turnState.crash),before);
  await command("next");
  await command("crash",car,at);assert.equal(car.system.speed,25,"its skid is applied once");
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
