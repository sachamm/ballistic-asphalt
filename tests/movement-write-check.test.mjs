// SPDX-License-Identifier: GPL-3.0-only
// An ordinary ground move counts only once its saved writes read back (#98):
// a cancelled, altered or failed Actor, Token or encounter write is never
// reported as a completed move.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {phaseKey,registerGameplay} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,hooks,roadDrawing,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

async function fixture({speed=10}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  game.actors.push(pilot,car);
  car.system.speed=speed;
  const counter=token(car,600,700,0);
  canvas.scene=scene;
  await command("start");
  const payload={tokenUuid:counter.uuid,phase:phaseKey(saved),kind:"straight",distance:1};
  // The turn state as it stands before the move, to compare a restore with.
  const before=()=>structuredClone(car.system.turnState);
  return {car,counter,payload,before,move:()=>command("move",car,payload)};
}
const turnWrite=patch=>Object.hasOwn(patch,"system.turnState");
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the move was reported as complete");};

test("an ordinary move saves the turn state, the counter and the encounter record",async()=>{
  const {car,counter,move}=await fixture();
  assert.match(await move(),/Car: moved 1 inches; 1\/1 this phase/);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(counter.y,600);
  assert.equal(saved.movementStarted,true);
});

for(const mode of ["cancel","throw"])test(`a Token update that does not move the counter (${mode}) fails the move and spends nothing`,async()=>{
  const {car,counter,before,move}=await fixture(),prior=before(),update=counter.update;
  let attempts=0;
  counter.update=async function(){attempts++;if(mode==="throw")throw new Error("secret hook detail");return undefined;};
  const error=await failure(move());
  assert.match(error.message,/Car: the counter did not move \(.*\); nothing was spent\. Try the move again\./);
  // A rejected write's own text stays off the chat card.
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");
  assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  assert.match(error.publicMessage,mode==="throw"?/the GM has the reason/:/not saved as requested/);
  assert.deepEqual(car.system.turnState,prior);
  assert.equal(counter.y,700);
  assert.equal(saved.movementStarted,false);
  assert.equal(attempts,1);
  // The retry is one ordinary move, not extra movement.
  counter.update=update;
  assert.match(await move(),/1\/1 this phase/);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(counter.y,600);
});

test("a Token update that saves and then rejects is a completed move",async()=>{
  const {car,counter,move}=await fixture(),update=counter.update;
  counter.update=async function(...args){await update.apply(this,args);throw new Error("late hook failure");};
  assert.match(await move(),/moved 1 inches/);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(counter.y,600);
  assert.equal(saved.movementStarted,true);
});

for(const mode of ["replaced","edited in place"])test(`a counter saved somewhere else (patch ${mode}) fails the move, keeps it spent and marks movement begun`,async()=>{
  const {car,counter,move}=await fixture(),update=counter.update,zone=marker();
  let effects=0;zone.setFlag=async()=>{effects++;};
  counter.update=async function(patch,...args){if(mode==="replaced")return update.call(this,{...patch,x:patch.x+7},...args);patch.x+=7;return update.call(this,patch,...args);};
  const error=await failure(move());
  assert.match(error.message,/the counter was saved at x \d+, y 600, rotation 0 instead of x \d+, y 600, rotation 0 .*whole move is spent.*no road effect.*Do not repeat the move/);
  assert.equal(error.adjusted,true);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(saved.movementStarted,true);
  assert.equal(effects,0);
  // The spent allowance refuses a second attempt.
  counter.update=update;
  await assert.rejects(move());
  assert.equal(car.system.turnState.spent,1);
});

test("a counter that did not move with a turn state that cannot be put back is flagged for the GM, not retried",async()=>{
  const {car,counter,move}=await fixture(),update=car.update;
  counter.update=async()=>undefined;
  let writes=0;
  car.update=async function(patch,...args){if(turnWrite(patch)&&++writes>1)throw new Error("restore refused");return update.call(this,patch,...args);};
  const error=await failure(move());
  assert.match(error.message,/the counter did not move .*movement spent could not be put back\. Do not repeat the move: the GM reviews/);
  assert.equal(error.partial,true);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(counter.y,700);
  assert.equal(saved.movementStarted,false);
});

for(const mode of ["cancel","throw"])test(`an Actor update that saves nothing (${mode}) stops before the Token and encounter writes`,async()=>{
  const {car,counter,before,move}=await fixture(),prior=before(),update=car.update,moved=counter.update;
  let tokenWrites=0;
  counter.update=async function(...args){tokenWrites++;return moved.apply(this,args);};
  car.update=async function(patch,...args){if(turnWrite(patch)){if(mode==="throw")throw new Error("secret hook detail");return this;}return update.call(this,patch,...args);};
  const error=await failure(move());
  assert.match(error.message,/Car: the move was not saved \(.*\); nothing was spent and the counter was not moved\. Try the move again\./);
  assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  assert.match(error.publicMessage,mode==="throw"?/the GM has the reason/:/not saved as requested/);
  assert.deepEqual(car.system.turnState,prior);
  assert.equal(tokenWrites,0);
  assert.equal(counter.y,700);
  assert.equal(saved.movementStarted,false);
});

test("a turn state saved other than requested is put back before anything moves",async()=>{
  const {car,counter,before,move}=await fixture(),prior=before(),update=car.update;
  let writes=0;
  // A hook edits the first write in place; the restore goes through.
  car.update=async function(patch,...args){if(turnWrite(patch)&&++writes===1)patch["system.turnState"].value.spent=0.5;return update.call(this,patch,...args);};
  const error=await failure(move());
  assert.match(error.message,/the move was not saved .*nothing was spent/);
  assert.equal(writes,2);
  assert.deepEqual(car.system.turnState,prior);
  assert.equal(counter.y,700);
  assert.equal(saved.movementStarted,false);
});

test("a turn state saved other than requested that cannot be put back is flagged for the GM",async()=>{
  const {car,counter,move}=await fixture(),update=car.update;
  let writes=0;
  car.update=async function(patch,...args){if(turnWrite(patch)){if(++writes>1)return this;patch["system.turnState"].value.spent=0.5;}return update.call(this,patch,...args);};
  const error=await failure(move());
  assert.match(error.message,/turn state was saved other than requested .*could not be put back; the counter was not moved\. Do not repeat the move/);
  assert.equal(error.partial,true);
  assert.equal(car.system.turnState.spent,0.5);
  assert.equal(counter.y,700);
  assert.equal(saved.movementStarted,false);
});

test("an Actor update that saves and then rejects is a completed move",async()=>{
  const {car,counter,move}=await fixture(),update=car.update;
  car.update=async function(patch,...args){await update.call(this,patch,...args);if(turnWrite(patch))throw new Error("late hook failure");return this;};
  assert.match(await move(),/moved 1 inches/);
  assert.equal(counter.y,600);
  assert.equal(saved.movementStarted,true);
});

for(const mode of ["cancel","throw"])test(`an encounter save that does not land (${mode}) fails the move and says what is saved`,async()=>{
  const {car,counter,move}=await fixture();
  game.settings.set=async()=>{if(mode==="throw")throw new Error("secret hook detail");};
  const error=await failure(move());
  assert.match(error.message,/Car: the move is saved \(movement spent and counter moved\), but the encounter's record of it was not: .*Do not repeat the move: the GM checks this phase/);
  assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  assert.match(error.publicMessage,/the move is saved .*Do not repeat the move/);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(counter.y,600);
  assert.equal(saved.movementStarted,false);
});

test("a counter saved somewhere else with an encounter save that does not land says both",async()=>{
  const {car,counter,move}=await fixture(),update=counter.update;
  counter.update=async function(patch,...args){return update.call(this,{...patch,x:patch.x+7},...args);};
  game.settings.set=async()=>{throw new Error("secret hook detail");};
  const error=await failure(move());
  assert.match(error.message,/the counter was saved at .*Do not repeat the move: the GM reconciles the counter's position first\. The encounter's record that movement has begun was not saved either\./);
  assert.match(error.publicMessage,/the counter was saved at .*was not saved either\./);
  assert.doesNotMatch(error.message+error.publicMessage,/secret hook detail/);
  assert.equal(error.adjusted,true);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(saved.movementStarted,false);
});

function marker() {
  return roadDrawing({x:600,y:650,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});
}

test("a counter that did not move resolves no road effect along the planned path",async()=>{
  const {counter,move}=await fixture(),zone=marker();
  let effects=0;zone.setFlag=async()=>{effects++;};
  counter.update=async()=>undefined;
  await assert.rejects(move(),/did not move/);
  assert.equal(effects,0);
});

test("the shared chat command reports a cancelled Token update as failed, not complete",async()=>{
  const {car,counter,payload}=await fixture();
  registerGameplay();
  counter.update=async()=>{throw new Error("secret hook detail");};
  const flags={status:"pending",command:{action:"move",actorUuid:car.uuid,payload}};
  const message={id:"cancelled-move",getFlag:(_scope,key)=>flags[key],setFlag:async(_scope,key,value)=>{mergePath(flags,key,value);},
    update:async patch=>{message.content=patch.content;flags.status=patch["flags.ballistic-asphalt.status"];}};
  hooks.createChatMessage(message,{},owner.id);
  for(let i=0;i<50&&!["failed","complete"].includes(flags.status);i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(flags.status,"failed");
  assert.match(message.content,/the counter did not move \(the GM has the reason\); nothing was spent/);
  assert.doesNotMatch(message.content,/secret hook detail/);
  assert.equal(car.system.turnState.spent??0,0);
  assert.equal(counter.y,700);
});

// The counter patch is cleaned to what the Token document saves (whole pixels,
// rotation in [0,360)) before the move and verified against the installed
// fields (verifyTokenPosition), so the exact read-back holds for a maneuver
// whose continuous end pose is fractional or turns past north.
for(const angle of [-15,15])test(`a ${angle} degree bend with a fractional end pose reads back exactly and completes`,async()=>{
  const {car,counter,payload}=await fixture({speed:30});
  const seen=[],update=counter.update;
  counter.update=async function(patch,...args){seen.push({...patch});return update.call(this,patch,...args);};
  assert.match(await command("move",car,{...payload,kind:"bend",angle}),/Car: moved 1 inches/);
  const [patch]=seen;
  assert.ok(Number.isInteger(patch.x)&&Number.isInteger(patch.y)&&patch.rotation>=0&&patch.rotation<360,JSON.stringify(patch));
  assert.equal(patch.rotation,angle<0?345:15);
  assert.deepEqual({x:counter.x,y:counter.y,rotation:counter.rotation},patch);
  assert.equal(car.system.turnState.spent,1);
  assert.equal(saved.movementStarted,true);
});
