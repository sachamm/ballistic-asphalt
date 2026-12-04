// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
import {SKID_DIRECTION_ORACLE,PLAIN_SKID_CASES} from "./fixtures/classic-2014-skid-direction.mjs";
beforeEach(resetGameplay);

function observeCrashRoll(dice) {
  const BaseRoll=Roll,formulas=[];
  globalThis.Roll=class extends BaseRoll {
    constructor(formula){super(formula);formulas.push(formula);}
    async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=dice[0]+dice[1];this.dice=[{results:dice.map(result=>({result,active:true}))}];}return this;}
  };
  return formulas;
}
for(const sample of PLAIN_SKID_CASES)test(`new ${sample.label} maneuver skid consumes no unused direction selector`,async()=>{
  assert.equal(SKID_DIRECTION_ORACLE.review.status,"bounded-plain-skid-selector-approved");
  const pilot=driver("Pilot"),car=vehicle("Plain skid probe",pilot);game.actors.push(pilot,car);const counter=token(car,400,400,0);canvas.scene=scene;
  await command("start");car.system.speed=SKID_DIRECTION_ORACLE.initial.speed;car.system.handling=SKID_DIRECTION_ORACLE.initial.handling;car.system.conditions={surface:"paved",weather:"dry",bank:"flat"};
  const formulas=observeCrashRoll(sample.dice);
  await command("move",car,{tokenUuid:counter.uuid,...SKID_DIRECTION_ORACLE.initial.maneuver});
  const crash=car.system.turnState.crash;assert.equal(crash.kind,"skid");assert.equal(crash.total,sample.total);assert.equal(crash.distance,sample.distance);
  assert.deepEqual(formulas,sample.queueFormulas);assert.equal(Object.hasOwn(crash,"direction"),false);
});

test("the retained wheel-loss adapter omits only the unused selector for its new plain skid",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Wheel-loss skid probe",pilot);game.actors.push(pilot,car);token(car,400,400,0);canvas.scene=scene;await command("start");car.system.speed=20;car.system.conditions={surface:"paved",weather:"dry",bank:"flat"};
  car.system.tires=[{label:"Old lost wheel",corner:"front-left",value:0,max:9,missing:true,wheelLost:true},{label:"New wheel",corner:"front-right",value:9,max:9}];
  car.system.turnState.crash={kind:"skid",total:1,direction:-1};
  const formulas=observeCrashRoll([1,1]);await command("wheel",car,{tire:1,present:false});
  // Characterize the retained trigger; this does not certify its timing/family rules.
  assert.equal(car.system.turnState.crash.kind,"skid");assert.equal(car.system.turnState.crash.total,3);
  assert.deepEqual(formulas,["2d6"]);assert.equal(Object.hasOwn(car.system.turnState.crash,"direction"),false);
});
