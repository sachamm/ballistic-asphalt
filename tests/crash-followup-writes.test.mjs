// SPDX-License-Identifier: GPL-3.0-only
// After a crash has moved the counter (#35): its follow-up state is read back, and a failure among the writes that
// follow the move is marked committed and says what is saved, so the crash still shown as pending is not resolved twice.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the crash was reported as resolved");};
// A roll under way: its move turns the counter a quarter and damages a side.
async function rolling() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,0,400,0);car.system.speed=60;canvas.scene=scene;
  await command("start");
  car.system.turnState.crash={kind:"roll",total:12,damage:"1d6",travelHeading:0,direction:1,started:true,firePenalty:null};
  return {car,counter,at:()=>({x:counter.x,y:counter.y}),crash:()=>command("crash",car,{tokenUuid:counter.uuid})};
}
const followUp=patch=>Object.hasOwn(patch,"system.turnState")&&Object.hasOwn(patch,"system.speed");

for(const mode of ["cancel","throw"])test(`a crash whose follow-up state is not saved (${mode}) is not reported as resolved`,async()=>{
  const {car,at,crash}=await rolling(),start=at(),update=car.update;
  car.update=async function(patch,...rest){if(followUp(patch)){if(mode==="throw")throw new Error("secret hook detail");return undefined;}return update.call(this,patch,...rest);};
  const error=await failure(crash());
  assert.match(error.message,/^Car: the roll moved the counter and its damage is applied, but its follow-up crash state and speed were not saved \(.+\)\. The crash is still shown as pending\. Do not resolve it again: the GM sets the pending crash and speed before anything moves again\.$/);
  assert.equal(error.committed,true);assert.notDeepEqual(at(),start);
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");
  if(mode==="throw")assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  // The turn state was not advanced: the roll's side count is as it was.
  assert.notEqual(car.system.turnState.rollSide,1);
});

test("a crash whose effects stop partway after the counter moved says so and is marked committed",async()=>{
  const {car,at,crash}=await rolling(),start=at();
  car.update=async()=>{throw new Error("database offline");};
  const error=await failure(crash());
  assert.match(error.message,/^Car: the roll moved the counter, but applying its effects stopped partway: .*database offline.*\. The crash is still shown as pending\. Do not resolve it again: the GM reviews the vehicle's damage, then sets its pending crash and speed\.$/);
  assert.equal(error.committed,true);assert.notDeepEqual(at(),start);
});

test("a crash that is saved but whose encounter record is not says the crash is resolved",async()=>{
  const {car,crash}=await rolling(),set=game.settings.set;
  game.settings.set=async()=>{throw new Error("store offline");};
  const error=await failure(crash());game.settings.set=set;
  assert.match(error.message,/^Car: the roll is resolved and saved \(counter, damage, pending crash and speed\), but what followed it stopped: .*store offline.*\. Do not resolve the crash again; the GM checks the road and edge effects of this move\.$/);
  assert.equal(error.committed,true);assert.equal(car.system.turnState.rollSide,1);
});

test("a crash whose writes all save still resolves",async()=>{
  const {car,crash}=await rolling();
  assert.match(await crash(),/Car: resolved roll/);assert.equal(car.system.turnState.rollSide,1);assert.equal(saved.movementStarted,true);
});
