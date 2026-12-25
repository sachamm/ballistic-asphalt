// SPDX-License-Identifier: GPL-3.0-only
// Raising a concealed turret or moving a wheelguard pair saves the mechanism's operation and the crew member's action in two documents (#35).
// The request counts only once both read back; otherwise both are left as they were, or the error says what is saved.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {startCrewOperation} from "../module/services/crew-operation.mjs";
import {resetGameplay,driver,vehicle,token,command,retractableGuards,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the operation was reported as started");};
async function turretFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  await command("preset",car,{preset:"popup1"});const mechanism=car.items.at(-1);await command("build",car);await command("start");
  return {pilot,car,mechanism,field:"turretOperation",run:()=>command("deployTurret",car,{itemId:mechanism.id,person:pilot.id,raised:true})};
}
async function guardFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  const {actuator}=await retractableGuards(car);await command("build",car);await command("start");
  return {pilot,car,mechanism:actuator,field:"guardOperation",run:()=>command("deployGuardPair",car,{itemId:actuator.id,person:pilot.id,raised:false})};
}
const moving=f=>Boolean(f.mechanism.system[f.field]?.encounter);
// How a write goes wrong: a hook or the server refuses it (no document comes back), or it throws.
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};

for(const [label,fixture] of [["a concealed turret",turretFixture],["a wheelguard pair",guardFixture]]) for(const mode of ["cancel","throw"]) {
  test(`${label} whose operation is not saved (${mode}) is not started and spends no action`,async()=>{
    const f=await fixture(),update=f.mechanism.update;
    f.mechanism.update=refuse[mode];
    const error=await failure(f.run());
    assert.match(error.message,/the operation was not started \(.*\); nothing changed and no action was spent\. Try again\./);
    assert.equal(error.message.includes("secret hook detail"),mode==="throw");if(mode==="throw")assert.doesNotMatch(error.publicMessage,/secret hook detail/);
    assert.equal(moving(f),false);assert.equal(f.pilot.system.lastFired,"");
    f.mechanism.update=update;
    assert.match(await f.run(),/completes in five phases/);assert.equal(moving(f),true);assert.equal(f.pilot.system.lastFired,`${saved.id}:1`);
  });
  test(`${label} whose crew action is not recorded (${mode}) is cancelled again, and can be started afresh`,async()=>{
    const f=await fixture(),update=f.pilot.update;
    f.pilot.update=refuse[mode];
    const error=await failure(f.run());
    assert.match(error.message,/the crew member's action could not be recorded \(.*\), so the operation was cancelled; nothing changed\. Try again\./);
    assert.notEqual(error.partial,true);assert.equal(moving(f),false);assert.equal(f.pilot.system.lastFired,"");
    f.pilot.update=update;
    assert.match(await f.run(),/completes in five phases/);assert.equal(moving(f),true);
  });
}

test("an operation that started, with its action unrecorded and its cancel refused, is reported as partly saved",async()=>{
  const f=await turretFixture(),update=f.mechanism.update;let writes=0;
  f.pilot.update=refuse.cancel;
  f.mechanism.update=async function(...args){return ++writes>1?undefined:update.apply(this,args);};
  const error=await failure(f.run());
  assert.match(error.message,/the operation started, but the crew member's action could not be recorded \(.*\) and the operation could not be cancelled\. Do not repeat it: the GM reviews/);
  assert.equal(error.partial,true);assert.equal(moving(f),true);assert.equal(f.pilot.system.lastFired,"");
});

test("writes are judged by what is saved: a write that saves and then throws still counts, and one that resolves without saving does not",async()=>{
  const state={operation:false,action:false};
  const parts={name:"Turret",started:()=>state.operation,idle:()=>!state.operation,spent:()=>state.action,cancel:async()=>{state.operation=false;}};
  await startCrewOperation({...parts,start:async()=>{state.operation=true;throw new Error("late failure");},spend:async()=>{state.action=true;throw new Error("late failure");}});
  assert.deepEqual(state,{operation:true,action:true});
  state.operation=state.action=false;
  await assert.rejects(startCrewOperation({...parts,start:async()=>({}),spend:async()=>{state.action=true;}}),/was not started/);
  assert.deepEqual(state,{operation:false,action:false});
});
