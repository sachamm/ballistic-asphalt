// SPDX-License-Identifier: GPL-3.0-only
// A special-maneuver stage and ground crash movement count only once their saved writes read back (#35),
// as an ordinary move does (#98): a cancelled, altered or failed write is never reported as resolved.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {moveCounter,nearPose,poseText} from "../module/services/ground-move.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the move was reported as resolved");};
const turnWrite=patch=>Object.hasOwn(patch,"system.turnState");

// A reversal (its speed is set after the stage) or a sideways stop (its speed is set with the stage), ready for its second stage.
async function staged(kind) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,0,400,0);car.system.speed=kind==="tStop"?35:30;canvas.scene=scene;
  await command("start");car.system.handling=10;
  await command("move",car,{kind,angle:15,distance:1,tokenUuid:counter.uuid});
  await command("next");await command("next");
  const before=()=>structuredClone({speed:car.system.speed,turnState:car.system.turnState,x:counter.x,y:counter.y,rotation:counter.rotation});
  return {car,counter,before,stage:()=>command("continueSpecial",car)};
}

for(const kind of ["bootlegger","tStop"]) {
  test(`${kind}: a stage saves its turn state, speed and counter`,async()=>{
    const {car,counter,before,stage}=await staged(kind),prior=before();
    assert.match(await stage(),/Car: (reversal|sideways stop) /);
    assert.notDeepEqual({x:counter.x,y:counter.y,rotation:counter.rotation},{x:prior.x,y:prior.y,rotation:prior.rotation});
    assert.equal(car.system.turnState.maneuvered,true);assert.notEqual(car.system.speed,prior.speed);assert.equal(saved.movementStarted,true);
  });
  for(const mode of ["cancel","throw"])test(`${kind}: a Token update that does not move the counter (${mode}) fails the stage, spends nothing and can be continued again`,async()=>{
    const {car,counter,before,stage}=await staged(kind),prior=before(),update=counter.update;
    counter.update=async function(){if(mode==="throw")throw new Error("secret hook detail");return undefined;};
    const error=await failure(stage());
    assert.match(error.message,/Car: the counter did not move \(.*\); nothing was spent\. Try the move again\./);
    assert.doesNotMatch(error.publicMessage,/secret hook detail/);
    assert.deepEqual(before(),prior);assert.notEqual(saved.movementStarted,true);
    counter.update=update;
    assert.match(await stage(),/Car: (reversal|sideways stop) /);
  });
  test(`${kind}: a turn-state update that saves nothing fails the stage before the counter moves`,async()=>{
    const {car,counter,before,stage}=await staged(kind),prior=before(),update=car.update;
    car.update=async function(patch,...rest){if(turnWrite(patch))return undefined;return update.call(this,patch,...rest);};
    const error=await failure(stage());
    assert.match(error.message,/Car: the move was not saved \(.*\); nothing was spent and the counter was not moved\. Try the move again\./);
    assert.deepEqual(before(),prior);
  });
  test(`${kind}: a counter saved somewhere else keeps the stage spent, ends it at its speed and is not continued again`,async()=>{
    const {car,counter,stage}=await staged(kind),update=counter.update,spent=car.system.turnState.phase===`${saved.id}:${saved.turn}:${saved.phase}`?car.system.turnState.spent:0;
    counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+40},...rest);};
    const error=await failure(stage());
    assert.match(error.message,/Car: the counter was saved at .* in, .* in, heading .* instead of .* \(.*\)\. The whole move is spent.*Do not repeat the move: the GM reconciles the counter's position first\./);
    assert.equal(error.adjusted,true);assert(car.system.turnState.spent>spent);assert.equal(saved.movementStarted,true);
    // A reversal's speed is set after the stage: it is still set.
    if(kind==="bootlegger"){assert.equal(car.system.speed,0);assert.equal(car.system.turnState.special,null);}
    counter.update=update;
    await assert.rejects(stage(),/No special maneuver is pending|next phase/);
  });
}

// A roll under way: its move turns the counter a quarter and damages a side.
async function rolling() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,0,400,0);car.system.speed=60;canvas.scene=scene;
  await command("start");
  car.system.turnState.crash={kind:"roll",total:12,damage:"1d6",travelHeading:0,direction:1,started:true,firePenalty:null};
  const before=()=>structuredClone({system:car.system,x:counter.x,y:counter.y,rotation:counter.rotation});
  return {car,counter,before,crash:()=>command("crash",car,{tokenUuid:counter.uuid})};
}

test("crash movement on the ground moves the counter and then applies the crash",async()=>{
  const {car,counter,before,crash}=await rolling(),prior=before();
  assert.match(await crash(),/Car: resolved roll/);
  assert.notDeepEqual({x:counter.x,y:counter.y},{x:prior.x,y:prior.y});assert.equal(car.system.turnState.rollSide,1);assert.equal(saved.movementStarted,true);
});

for(const mode of ["cancel","throw"])test(`crash movement whose counter does not move (${mode}) applies nothing and stays pending`,async()=>{
  const {car,counter,before,crash}=await rolling(),prior=before(),update=counter.update;
  counter.update=async function(){if(mode==="throw")throw new Error("secret hook detail");return undefined;};
  const error=await failure(crash());
  assert.match(error.message,/Car: the counter did not move \(.*\); nothing else was applied and the roll is still pending\. Resolve it again\./);
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  // No damage, no spent movement, no change to the pending crash.
  assert.deepEqual(before(),prior);assert.notEqual(saved.movementStarted,true);
  counter.update=update;
  assert.match(await crash(),/Car: resolved roll/);assert.equal(car.system.turnState.rollSide,1);
});

test("crash movement whose counter is saved somewhere else applies nothing and asks the GM to put it back where it started",async()=>{
  const {car,counter,crash}=await rolling(),update=counter.update,system=structuredClone(car.system);
  counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+40},...rest);};
  const error=await failure(crash());
  assert.match(error.message,/Car: the counter was saved at .* instead of .* \(.*\)\. Nothing else was applied and the roll is still pending\. Do not resolve it again yet: it would be worked out afresh from where the counter stands, so the GM first puts the counter back at .*\.$/);
  // The position named last is where the counter started, not where the crash was to take it: resolving again repeats the whole move from there.
  const [wrong,planned,start]=[...error.message.matchAll(/-?[\d.]+ in, -?[\d.]+ in, heading -?[\d.]+/g)].map(match=>match[0]);
  assert.notEqual(start,planned);assert.notEqual(start,wrong);
  await assert.rejects(moveCounter({name:"Car",pending:"the roll",moveToken:async()=>{},readToken:()=>({x:9,y:9,rotation:0}),original:{x:1,y:2,rotation:3},intended:{x:4,y:5,rotation:6},samePosition:nearPose(0.01),where:poseText}),/puts the counter back at 1 in, 2 in, heading 3\.$/);
  assert.equal(error.adjusted,true);assert.deepEqual(car.system,system);assert.equal(saved.movementStarted,true);
});

test("the counter check allows pixel rounding and a full turn of heading, and a move that goes nowhere passes",async()=>{
  const same=nearPose(0.0071);
  assert.equal(same({x:1,y:1,rotation:0},{x:1.005,y:1.005,rotation:360}),true);
  assert.equal(same({x:1,y:1,rotation:0},{x:1.01,y:1,rotation:0}),false);
  assert.equal(same({x:1,y:1,rotation:90},{x:1,y:1,rotation:0}),false);
  assert.equal(same({x:1,y:1},{x:1,y:1,rotation:0}),true);
  assert.equal(poseText({x:1.23456,y:2,rotation:90}),"1.235 in, 2 in, heading 90");
  const at={x:1,y:1,rotation:0};let calls=0;
  // Stopped at once (rubble under it): the counter is where intended although nothing was written.
  await moveCounter({name:"Car",pending:"the skid",moveToken:async()=>{calls++;return undefined;},readToken:()=>at,original:at,intended:{...at},samePosition:same});
  assert.equal(calls,1);
});

test("an adjusted reversal whose final speed is refused says so",async()=>{
  const {car,counter,stage}=await staged("bootlegger"),update=counter.update,save=car.update,speed=car.system.speed;
  counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+40},...rest);};
  // The stage's own save passes; the later speed-only update is refused without an error.
  car.update=async function(patch,...rest){if(!turnWrite(patch)&&Object.hasOwn(patch,"system.speed"))return undefined;return save.call(this,patch,...rest);};
  const error=await failure(stage());
  assert.match(error.message,/the GM reconciles the counter's position first\. The speed the stage ends at was not saved either\./);
  assert.equal(car.system.speed,speed);
});

test("a counter saved with the wrong heading alone is caught",async()=>{
  const {counter,stage}=await staged("bootlegger"),update=counter.update;
  counter.update=async function(patch,...rest){return update.call(this,{...patch,rotation:(patch.rotation+45)%360},...rest);};
  assert.equal((await failure(stage())).adjusted,true);
});
