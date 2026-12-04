// SPDX-License-Identifier: GPL-3.0-only
// Source-reviewed branch obligations through an in-memory adapter. No expected
// crash total, crash speed basis, wear sequence or physical start time asserted.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

for(const initial of [15,35])test(`control loss braking ${initial} to zero still classifies Table 1 and records its fire restriction`,async()=>{
  const pilot=driver("Original zero-braking pilot"),car=vehicle("Original zero-braking car",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;car.system.speed=initial;await command("start");car.system.handling=-6;
  const evaluate=Roll.prototype.evaluate,formulas=[];Roll.prototype.evaluate=async function(...args){formulas.push(this.formula);const value=await evaluate.apply(this,args);if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return value;};
  try{
    await command("speed",car,{speed:0});
    assert.equal(car.system.speed,0);assert.equal(car.system.turnState.maneuvered,true);
    assert.equal(formulas[0],"1d6");assert.equal(formulas.filter(formula=>formula==="2d6").length,1);
    const crash=car.system.turnState.crash;assert(crash);assert(["skid","spin","roll","vault"].includes(crash.kind));assert(Object.hasOwn(crash,"firePenalty"));assert(Object.hasOwn(car.system.turnState,"firePenalty"));assert.equal(car.system.turnState.firePenalty,crash.firePenalty);
  }finally{Roll.prototype.evaluate=evaluate;}
});
