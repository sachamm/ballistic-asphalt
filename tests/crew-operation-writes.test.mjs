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

for(const [label,fixture] of [["a concealed turret",turretFixture],["a wheel guard pair",guardFixture]]) for(const mode of ["cancel","throw"]) {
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

// Completion at phase end and set-up between encounters (#35): one write each, read back.
const advance=async count=>{let report;for(let i=0;i<count;i++)report=await command("next");return report;};
for(const mode of ["cancel","throw"]) {
  test(`a turret whose completion is not saved (${mode}) is reported as still moving, and completes at the next phase end`,async()=>{
    const f=await turretFixture(),update=f.mechanism.update;await f.run();await advance(4);
    f.mechanism.update=refuse[mode];
    const report=await advance(1);
    assert.match(report,/its raised state could not be saved \((the GM has the reason|its update was refused)\); it is still moving and completes at a phase end that saves it\./);
    assert.doesNotMatch(report,/secret hook detail/);assert.doesNotMatch(report,/: raised\./);
    assert.equal(f.mechanism.system.turretRaised,false);assert.equal(moving(f),true);
    f.mechanism.update=update;
    assert.match(await advance(1),/: raised\./);assert.equal(f.mechanism.system.turretRaised,true);assert.equal(moving(f),false);
  });
  test(`a wheel guard pair whose completion is not saved (${mode}) keeps its position and its operation together`,async()=>{
    const f=await guardFixture(),update=f.car.update,guards=[...f.car.items].filter(item=>item.system.kind==="wheelguard");await f.run();await advance(4);
    // Only the completion's own update (the one carrying items) goes wrong.
    f.car.update=function(change,...rest){return change.items?refuse[mode]():update.call(this,change,...rest);};
    const report=await advance(1);
    assert.match(report,/its retracted state could not be saved \(.*\); it is still moving/);assert.doesNotMatch(report,/secret hook detail/);
    assert.deepEqual(guards.map(guard=>guard.system.guardRaised),[true,true]);assert.equal(moving(f),true);
    f.car.update=update;
    assert.match(await advance(1),/: retracted\./);assert.deepEqual(guards.map(guard=>guard.system.guardRaised),[false,false]);assert.equal(moving(f),false);
  });
}

test("a wheelguard pair's position and its finished operation are saved in one vehicle update",async()=>{
  const f=await guardFixture(),update=f.car.update,updates=[];await f.run();await advance(4);
  f.car.update=async function(change,...rest){if(change.items)updates.push(change);return update.call(this,change,...rest);};
  f.car.updateEmbeddedDocuments=async()=>assert.fail("the shrouds are saved with their actuators");
  await advance(1);
  assert.equal(updates.length,1);assert.equal(updates[0].items.length,3);assert.equal(moving(f),false);
});

test("set-up that is not saved changes nothing and says so",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  await command("preset",car,{preset:"popup1"});const turret=car.items.at(-1);
  const {guards,actuator}=await retractableGuards(car);
  const turretUpdate=turret.update,carUpdate=car.update,raised=turret.system.turretRaised;
  turret.update=refuse.cancel;
  await assert.rejects(command("configureTurret",car,{itemId:turret.id,raised:!raised}),/its initial position could not be saved \(its update was refused\); nothing changed\./);
  assert.equal(turret.system.turretRaised,raised);turret.update=turretUpdate;
  assert.match(await command("configureTurret",car,{itemId:turret.id,raised:!raised}),/initially/);assert.equal(turret.system.turretRaised,!raised);
  car.update=refuse.cancel;
  await assert.rejects(command("configureGuardPair",car,{itemId:actuator.id,members:guards.map(guard=>guard.id),raised:false}),/the pair could not be saved \(its update was refused\); nothing was configured\./);
  assert.deepEqual(guards.map(guard=>guard.system.guardRaised),[true,true]);car.update=carUpdate;
  assert.match(await command("configureGuardPair",car,{itemId:actuator.id,members:guards.map(guard=>guard.id),raised:false}),/pair configured retracted/);
  assert.deepEqual(guards.map(guard=>guard.system.guardRaised),[false,false]);
});
