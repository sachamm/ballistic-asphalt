// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,setSaved,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
test("encounter setup preserves distinct actual reflex totals even when their handling bonuses match",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);game.actors.push(p,q,a,b);
  const BaseRoll=Roll,dice=[2,4],formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}async evaluate(){await super.evaluate();const die=dice.shift();this.total=die;this.dice=[{results:[{result:die,active:true}]}];return this;}};
  const report=await command("start");assert.deepEqual(formulas,["1d6","1d6"]);assert.equal(a.system.reflex,0);assert.equal(b.system.reflex,0);
  for(const [actor,pilot,die]of [[a,p,2],[b,q,4]])assert.deepEqual(actor.system.turnState.reflexCheck,{version:1,status:"rolled",encounterId:saved.id,driverUuid:pilot.uuid,formula:"1d6",dice:[die],die,skillModifier:0,personalPenalty:0,modifier:0,total:die,handlingBonus:0});
  assert.match(report,/Car A: reflex.*2/);assert.match(report,/Car B: reflex.*4/);
});
test("stored reflex records preserve the existing skill and personal penalty without another die",async()=>{
  const p=driver("Skilled protected pilot"),a=vehicle("Car",p);p.system.driving=2;game.actors.push(p,a);await command("setupPersonal",p,{preset:"improvedArmor"});await command("wearPersonalArmor",p,{itemId:p.items[0].id});
  let rolls=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolls++;return super.evaluate();}};
  await command("start");const check=a.system.turnState.reflexCheck;
  assert.equal(rolls,1);assert.deepEqual([check.die,check.skillModifier,check.personalPenalty,check.modifier,check.total,check.handlingBonus],[3,2,1,1,4,0]);assert.equal(a.system.reflex,0);
});
test("an unavailable driver has an explicit no-roll marker rather than a fabricated zero die",async()=>{
  const p=driver("Unavailable pilot"),a=vehicle("Car",p);p.system.health.value=1;game.actors.push(p,a);globalThis.Roll=class{constructor(){throw new Error("Unexpected reflex die");}};
  await command("start");assert.equal(a.system.reflex,0);assert.deepEqual(a.system.turnState.reflexCheck,{version:1,status:"not-rolled",encounterId:saved.id,reason:"driver-unavailable"});
});
test("ordinary phase changes retain the recorded encounter reflex without rerolling it",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);await command("start");assert.equal(a.system.turnState.reflexCheck.status,"rolled");const check=structuredClone(a.system.turnState.reflexCheck);
  await command("next",null);assert.deepEqual(a.system.turnState.reflexCheck,check);
});
test("older active encounters keep their handling bonus and do not invent historical reflex dice",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);a.system.reflex=1;setSaved({active:true,id:"old",turn:1,phase:1,participants:[a.uuid],pending:[]});
  await command("next",null);assert.equal(a.system.reflex,1);assert.equal(a.system.turnState.reflexCheck,undefined);
});
