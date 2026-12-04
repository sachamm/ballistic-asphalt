// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
for(const [speed,handling,expected,text]of [[10,3,[],/no control roll required/],[60,-1,["1d6"],/1d6 3, control target 2, retained/],[90,-6,["2d6","1d6"],/unavoidable control loss; no control die/]])test(`control workflow at ${speed} mph/handling ${handling} consumes only source-required dice`,async()=>{
  const pilot=driver("Pilot"),car=vehicle("Control test car",pilot);game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=handling;
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  const report=await command("hazard",car,{difficulty:1});assert.match(report,text);assert.deepEqual(formulas,expected);assert.equal(car.system.handling,Math.max(-6,handling-1));
});
