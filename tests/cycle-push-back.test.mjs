// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 14: a cycle's rider may push it backward at 2.5 mph.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {cyclePushTarget,CYCLE_REVERSE_REFUSAL} from "../module/rules/cycles-trikes.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// An unbuilt cycle record: its push needs no power plant.
async function cycle() {
  const rider=driver("Rider"),bike=vehicle("Bike",rider);game.actors.push(rider,bike);
  bike.system.design.body="cycleLight";const counter=token(bike,0,400,0);canvas.scene=scene;
  await command("start");
  return {rider,bike,counter};
}
// Plays one turn, moving the cycle a quarter inch in each phase it must move.
async function turn(bike,counter) {
  let moved=0;
  for(let phase=0;phase<5;phase++) {
    try{await command("move",bike,{kind:"straight",distance:0.25,tokenUuid:counter.uuid});moved+=0.25;}catch(error){if(!/No movement|movement remain|does not move|no movement/i.test(error.message))throw error;}
    await command("next");
  }
  return moved;
}

test("only the 2.5 mph push is a legal cycle reverse speed",()=>{
  assert.equal(cyclePushTarget(-2.5),-2.5);
  assert.equal(cyclePushTarget(0),0);
  assert.equal(cyclePushTarget(30),30);
  for(const speed of [-5,-7.5,-25])assert.throws(()=>cyclePushTarget(speed),error=>error.message===CYCLE_REVERSE_REFUSAL);
  assert.throws(()=>cyclePushTarget(Number.NaN),/Speed/);
});

test("the rider pushes a stopped cycle backward at 2.5 mph after a full stopped turn",async()=>{
  const {bike,counter}=await cycle();
  await assert.rejects(command("speed",bike,{speed:-5}),error=>error.message===CYCLE_REVERSE_REFUSAL);
  await phases(5);
  assert.match(await command("speed",bike,{speed:-2.5}),/speed -2\.5 mph/);
  assert.equal(bike.system.speed,-2.5);
  const start=counter.y;
  assert.equal(await turn(bike,counter),0.25,"one quarter inch per turn");
  assert.equal(counter.y-start,25,"backward, away from the cycle's heading");
  await assert.rejects(command("speed",bike,{speed:-5}),error=>error.message===CYCLE_REVERSE_REFUSAL);
  assert.match(await command("speed",bike,{speed:0}),/speed 0 mph/);
});

test("the push needs no running engine, fuel or acceleration",async()=>{
  const {bike,counter}=await cycle();
  bike.system.ignition={running:false};bike.system.power.value=0;bike.system.acceleration=0;bike.system.topSpeed=0;
  await phases(5);
  assert.match(await command("speed",bike,{speed:-2.5}),/speed -2\.5 mph/);
  assert.equal(await turn(bike,counter),0.25);await command("speed",bike,{speed:0});await phases(10);
  await assert.rejects(command("speed",bike,{speed:5}),/running operational power unit/);
});

test("cars keep their powered reverse at one fifth of top speed",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;
  await command("build",car);await command("start");await phases(5);
  assert.match(await command("speed",car,{speed:-5}),/speed -5 mph/);
});

test("an unpowered push continues across turns until the rider can't push",async()=>{
  const {rider,bike,counter}=await cycle();
  bike.system.ignition={running:false};bike.system.power.value=0;
  await phases(5);await command("speed",bike,{speed:-2.5});
  const start=counter.y;
  for(let index=0;index<3;index++)assert.equal(await turn(bike,counter),0.25,`turn ${index+1} moves without a new speed change`);
  assert.equal(bike.system.speed,-2.5);
  assert.equal(counter.y-start,75);
  rider.system.health.value=1;
  await turn(bike,counter);
  assert.ok(bike.system.speed===0,"an incapacitated rider stops pushing");
});

test("a cycle that was moving forward must stop for a full turn before the push",async()=>{
  const {bike}=await cycle();
  // As if the cycle had just braked to a stop from forward travel this turn.
  Object.assign(bike.system.turnState,{lastDirection:1,stoppedTurn:false,stopStamp:5});
  await assert.rejects(command("speed",bike,{speed:-2.5}),/Stop for a complete turn before reversing direction/);
  assert.ok(bike.system.speed===0);
  await phases(5);
  assert.match(await command("speed",bike,{speed:-2.5}),/speed -2\.5 mph/);
});

test("a cycle without a rider can't be pushed",async()=>{
  const {bike}=await cycle();
  bike.system.crew=[];
  await phases(5);
  await assert.rejects(command("speed",bike,{speed:-2.5}),/crew member/);
  assert.ok(bike.system.speed===0);
});
