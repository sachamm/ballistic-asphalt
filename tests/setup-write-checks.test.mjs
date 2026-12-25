// SPDX-License-Identifier: GPL-3.0-only
// The automatic-fire toggle and the encounter start read their writes back (#35).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the request was reported as done");};
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};
async function gunCar() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  await command("preset",car,{preset:"gun"});const weapon=car.items.at(-1);await command("build",car);
  return {pilot,car,weapon};
}

for(const mode of ["cancel","throw"]) {
  test(`automatic fire whose weapon update is not saved (${mode}) is not switched and spends no action`,async()=>{
    const f=await gunCar();await command("start");const update=f.weapon.update;
    f.weapon.update=refuse[mode];
    const error=await failure(command("automatic",f.car,{itemId:f.weapon.id,person:f.pilot.id}));
    assert.match(error.message,/\(automatic fire\): the operation was not started \(.*\); nothing changed and no action was spent\. Try again\./);
    assert.equal(error.message.includes("secret hook detail"),mode==="throw");
    assert.notEqual(f.weapon.system.automatic,true);assert.equal(f.pilot.system.lastFired,"");
    f.weapon.update=update;
    assert.match(await command("automatic",f.car,{itemId:f.weapon.id,person:f.pilot.id}),/automatic fire enabled/);
    assert.equal(f.weapon.system.automatic,true);assert.equal(f.pilot.system.lastFired,`${saved.id}:1`);
  });
  test(`automatic fire whose crew action is not recorded (${mode}) is switched back`,async()=>{
    const f=await gunCar();await command("start");
    f.pilot.update=refuse[mode];
    const error=await failure(command("automatic",f.car,{itemId:f.weapon.id,person:f.pilot.id}));
    assert.match(error.message,/the crew member's action could not be recorded \(.*\), so the operation was cancelled; nothing changed\. Try again\./);
    assert.notEqual(f.weapon.system.automatic,true);assert.equal(f.pilot.system.lastFired,"");
  });
}

test("an encounter does not start while a vehicle's record could not be reset for it",async()=>{
  const f=await gunCar(),update=f.car.update;
  // Only the reset that carries the new turn state is refused.
  f.car.update=async function(change,...rest){return Object.hasOwn(change,"system.turnState")?undefined:update.call(this,change,...rest);};
  const error=await failure(command("start"));
  assert.match(error.message,/Car: its record could not be reset for the new encounter \(a hook or the server refused the update\); the encounter was not started\. Start it again\./);
  assert.equal(encounter().active,false);
  f.car.update=update;await command("start");assert.equal(encounter().active,true);
});
