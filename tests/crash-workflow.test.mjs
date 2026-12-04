// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene} from "./support/gameplay-fixture.mjs";
import {crashResult} from "../module/rules/handling.mjs";
beforeEach(resetGameplay);
test("table-two followup preserves the minor fishtail and forbids aimed fire despite a trivial table-one result",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Crash probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0),weapon=await gun(car);canvas.scene=scene;
  await command("start");car.system.speed=90;car.system.handling=-6;
  const BaseRoll=Roll,crashDice=[[4,5],[1,1]],formulas=[];
  globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}async evaluate(){await super.evaluate();if(this.formula==="2d6"){const values=crashDice.shift();assert.ok(values,"Only the two named crash rolls are expected");this.total=values.reduce((sum,value)=>sum+value,0);this.dice=[{results:values.map(result=>({result,active:true}))}];}return this;}};
  await command("hazard",car,{difficulty:1});
  assert.equal(car.system.turnState.firePenalty,null);assert.equal(car.system.turnState.crash.firePenalty,null);assert.equal(car.system.turnState.crash.fishtail,15);
  assert.deepEqual(formulas,["2d6","2d6","1d6"]);
  await command("skipMovement",car);
  await assert.rejects(command("attack",car,{tokenUuid:counter.uuid,itemId:weapon.id,person:pilot.id}),/prevents aimed fire/);assert.equal(weapon.system.ammunition.value,20);
});
test("a newly generated severe skid retains the source-defined minor followup slowdown",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Severe skid probe",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=60;
  // Total seven, with speed-band +1 and difficulty modifier zero.
  car.system.turnState.crash={...crashResult({table:1,dice:6,speed:60,difficulty:3}),travelHeading:0,direction:1};
  await command("crash",car,{tokenUuid:counter.uuid});assert.equal(car.system.speed,40);assert.equal(car.system.tires[0].value,7);
  assert.equal(car.system.turnState.crash.distance,0.5);assert.equal(car.system.turnState.crash.deceleration,5);
  await command("next");await command("crash",car,{tokenUuid:counter.uuid});
  assert.equal(car.system.speed,35);assert.equal(car.system.tires[0].value,7);assert.equal(car.system.turnState.crash,null);assert.equal(car.system.turnState.firePenalty,null);
});
test("a historical queued skid without explicit followup slowdown retains its serialized alpha behavior",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Legacy pending skid",pilot);game.actors.push(pilot,car);const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=60;
  car.system.turnState.crash={kind:"skid",total:7,distance:1,deceleration:20,tireDamage:"2",firePenalty:null,followup:0.5,travelHeading:0,direction:1};
  await command("crash",car,{tokenUuid:counter.uuid});assert.equal(car.system.turnState.crash.deceleration,0);assert.equal(car.system.turnState.crash.direction,1);
});
