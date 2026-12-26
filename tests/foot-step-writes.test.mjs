// SPDX-License-Identifier: GPL-3.0-only
// An on-foot step counts only once its saved writes read back (#35), as a vehicle's ordinary move does (#98):
// a cancelled, altered or failed record or counter write is never reported as a completed step.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {registerGameplay} from "../module/services/gameplay.mjs";
import {moveOnGround} from "../module/services/ground-move.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,hooks,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

async function fixture() {
  const pilot=driver("Pilot"),walker=driver("Walker"),car=vehicle("Car",pilot);
  game.actors.push(pilot,walker,car);
  token(car,0,400,0);
  const counter=token(walker,0,0,0);
  canvas.scene=scene;
  await command("start");
  const before=()=>structuredClone(walker.system.pedestrian);
  return {walker,counter,before,step:()=>command("movePedestrian",walker,{dx:1,dy:0})};
}
const recordWrite=patch=>Object.hasOwn(patch,"system.pedestrian");
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the step was reported as complete");};

test("an on-foot step saves the record, the counter and the encounter record",async()=>{
  const {walker,counter,step}=await fixture(),x=counter.x;
  assert.match(await step(),/Walker: moved one quarter-inch square; 0\.25\/0\.25 this phase/);
  assert.equal(walker.system.pedestrian.spent,0.25);assert.equal(walker.system.pedestrian.trace.length>0,true);
  assert(counter.x>x);assert.equal(saved.movementStarted,true);
});

for(const mode of ["cancel","throw"])test(`a Token update that does not move the counter (${mode}) fails the step and spends nothing`,async()=>{
  const {walker,counter,before,step}=await fixture(),prior=before(),x=counter.x,update=counter.update;
  counter.update=async function(){if(mode==="throw")throw new Error("secret hook detail");return undefined;};
  const error=await failure(step());
  assert.match(error.message,/Walker: the counter did not move \(.*\); nothing was spent\. Try the move again\./);
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");
  assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  assert.deepEqual(walker.system.pedestrian,prior);assert.equal(counter.x,x);
  assert.notEqual(saved.movementStarted,true);
  // The same step can then be made, once.
  counter.update=update;
  assert.match(await step(),/0\.25\/0\.25 this phase/);
  await assert.rejects(step(),/movement|step/i);
});

for(const mode of ["cancel","throw"])test(`a record update that saves nothing (${mode}) fails the step before the counter moves`,async()=>{
  const {walker,counter,before,step}=await fixture(),prior=before(),x=counter.x,update=walker.update;
  let moved=0;const tokenUpdate=counter.update;counter.update=async function(...args){moved++;return tokenUpdate.apply(this,args);};
  walker.update=async function(patch,...rest){if(!recordWrite(patch))return update.call(this,patch,...rest);if(mode==="throw")throw new Error("rejected");return undefined;};
  const error=await failure(step());
  assert.match(error.message,/Walker: the move was not saved \(.*\); nothing was spent and the counter was not moved\. Try the move again\./);
  assert.deepEqual(walker.system.pedestrian,prior);assert.equal(counter.x,x);assert.equal(moved,0);
});

test("a record saved other than requested is put back, and the counter stays",async()=>{
  const {walker,counter,before,step}=await fixture(),prior=before(),x=counter.x,update=walker.update;
  let writes=0;
  // A hook rewrites the first save; the restore is saved as asked.
  walker.update=async function(patch,...rest){if(recordWrite(patch)&&!writes++){this.system.pedestrian={...structuredClone(prior),spent:9};return this;}return update.call(this,patch,...rest);};
  const error=await failure(step());
  assert.match(error.message,/the move was not saved .*nothing was spent and the counter was not moved/);
  assert.deepEqual(walker.system.pedestrian,prior);assert.equal(counter.x,x);
});

test("a record that cannot be put back after the counter stayed says not to repeat the step",async()=>{
  const {walker,counter,step}=await fixture(),x=counter.x,update=walker.update;
  let writes=0;
  counter.update=async()=>undefined;
  walker.update=async function(patch,...rest){if(recordWrite(patch)&&writes++)return undefined;return update.call(this,patch,...rest);};
  const error=await failure(step());
  assert.match(error.message,/the counter did not move .*movement spent could not be put back\. Do not repeat the move: the GM reviews this pedestrian's movement this phase first\./);
  assert.equal(error.partial,true);assert.equal(walker.system.pedestrian.spent,0.25);assert.equal(counter.x,x);
});

test("a counter saved somewhere else keeps the step spent, records movement as begun and is not repeated",async()=>{
  const {walker,counter,step}=await fixture(),update=counter.update;
  counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+40},...rest);};
  const error=await failure(step());
  assert.match(error.message,/Walker: the counter was saved at [\d.]+ in, [\d.]+ in instead of [\d.]+ in, [\d.]+ in \(.*\)\. The whole move is spent.*Do not repeat the move: the GM reconciles the counter's position first\. The pedestrian's cover, rubble and ditch records are those of the intended square: check them as well\./);
  assert.match(error.publicMessage,/check them as well/);
  assert.equal(error.adjusted,true);assert.equal(walker.system.pedestrian.spent,0.25);assert.equal(saved.movementStarted,true);
  await assert.rejects(step(),/movement|step/i);
});

test("an adjusted step whose encounter save fails says that too",async()=>{
  const {counter,step}=await fixture(),update=counter.update,set=game.settings.set;
  counter.update=async function(patch,...rest){return update.call(this,{...patch,x:patch.x+40},...rest);};
  game.settings.set=async()=>{throw new Error("setting rejected");};
  let error;try{error=await failure(step());}finally{game.settings.set=set;}
  assert.match(error.message,/check them as well\. The encounter's record that movement has begun was not saved either\./);
});

test("a counter saved within the Token's pixel rounding of the step counts as moved",async()=>{
  const {walker,counter,step}=await fixture(),update=counter.update;
  // Foundry keeps whole pixels: the saved position may differ from the patch by under a pixel.
  let intended;counter.update=async function(patch,...rest){intended=patch;const result=await update.call(this,patch,...rest);this.x=patch.x+0.45;this.y=patch.y-0.45;return result;};
  assert.match(await step(),/moved one quarter-inch square/);
  assert.notEqual(counter.x,intended.x);assert.notEqual(counter.y,intended.y);
  assert.equal(walker.system.pedestrian.spent,0.25);
});

test("the step's failure reaches the chat card without the write's own text",async()=>{
  const {walker,counter}=await fixture();
  counter.update=async()=>{throw new Error("secret hook detail");};
  registerGameplay();
  const flags={status:"pending",command:{version:1,action:"movePedestrian",actorUuid:walker.uuid,payload:{dx:1,dy:0,phase:`${saved.id}:${saved.turn}:${saved.phase}`}}};
  const message={id:"step",author:owner,content:"",getFlag:(scope,key)=>flags[key],setFlag:async(scope,key,value)=>{mergePath(flags,key,value);},update:async change=>{message.content=change.content??message.content;flags.status=change["flags.ballistic-asphalt.status"]??flags.status;return message;}};
  hooks.createChatMessage(message,{},owner.id);
  for(let i=0;i<20&&!["failed","complete"].includes(flags.status);i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(flags.status,"failed");
  assert.match(message.content,/the counter did not move \(the GM has the reason\); nothing was spent/);
  assert.doesNotMatch(message.content,/secret hook detail/);
});

test("the shared helper keeps the vehicle wording and exact comparison by default",async()=>{
  let turn={spent:0};const at={x:1,y:1,width:1,height:1,rotation:0,level:null,elevation:0};
  const error=await failure(moveOnGround({name:"Car",readTurn:()=>turn,turnState:{spent:1},saveTurn:async()=>{turn={spent:1};},restoreTurn:async()=>{},moveToken:async()=>{},readToken:()=>at,original:at,intended:{...at,x:2}}));
  assert.match(error.message,/the counter did not move .*Do not repeat the move: the GM reviews this vehicle's movement this phase first\./);
  turn={spent:0};const off={...at,x:2.4};
  const adjusted=await failure(moveOnGround({name:"Car",readTurn:()=>turn,turnState:{spent:1},saveTurn:async()=>{turn={spent:1};},restoreTurn:async()=>{turn={spent:0};},moveToken:async()=>{},readToken:()=>off,original:at,intended:{...at,x:2}}));
  assert.match(adjusted.message,/the counter was saved at x 2\.4, y 1, rotation 0 instead of x 2, y 1, rotation 0/);
});
