// SPDX-License-Identifier: GPL-3.0-only
// Issue #9: a smoke dispenser loaded with tear gas (Classic p. 33: $50 and 1 lb per shot).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {droppedFieldKind,weaponType} from "../module/rules/equipment.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {isSpecialActionAllowed} from "../module/rules/equipment-gating.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

async function laid(preset,{speed=0}={}) {
  const p=driver("Runner"),a=vehicle("Runner car",p);a.system.speed=speed;game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const weapon=a.items.at(-1);
  return {p,a,weapon,drop:()=>command("attack",a,{itemId:weapon.id,person:p.id})};
}
const hazard=()=>scene.drawings[0].flags["ballistic-asphalt"].hazard;

test("the tear gas load changes only the shots: their price, weight and cloud",()=>{
  const {system:gas,flags}=PRESETS.tearGasSmoke,{system:smoke}=PRESETS.smoke;
  assert.deepEqual([gas.ammoCost,gas.ammoWeight],[50,1]);
  assert.deepEqual({...gas,ammoCost:smoke.ammoCost,ammoWeight:smoke.ammoWeight,gasLoad:undefined},{...smoke,gasLoad:undefined});
  assert.equal(flags["ballistic-asphalt"].source.page,33);assert.equal(PRESETS.smoke.flags["ballistic-asphalt"].source.page,56);
  assert.deepEqual([droppedFieldKind(gas),droppedFieldKind(smoke),droppedFieldKind({kind:"paint",gasLoad:true})],["irritant","smoke","paint"]);
  assert.notEqual(weaponType(gas),weaponType(smoke));
  assert.notEqual(weaponType({...smoke,gasLoad:true}),weaponType(smoke),"even at the same price");
  assert.ok(ITEM_STAT_FIELDS.includes("gasLoad"));
  assert.equal(isSpecialActionAllowed("tearGasSmoke","dropHazard").allowed,true);
});

test("firing it lays a one-minute tear gas cloud the size of a smokescreen and spends one shot",async()=>{
  const {weapon,drop}=await laid("tearGasSmoke");
  await command("start");
  assert.match(await drop(),/placed tear gas field; ammunition 9/);
  assert.equal(weapon.system.ammunition.value,9);
  assert.deepEqual([hazard().kind,hazard().expiresPhase],["irritant",300]);
  const {shape}=scene.drawings[0];
  assert.deepEqual([shape.width,shape.height],[50,100]);
});

test("a plain smoke dispenser still lays smoke",async()=>{
  const {drop}=await laid("smoke");
  await command("start");
  assert.match(await drop(),/placed smoke field/);assert.equal(hazard().kind,"smoke");
});

test("someone on foot in the dispensed cloud rolls at the phase end; the dispensing car's driver does not",async()=>{
  const {p,drop}=await laid("tearGasSmoke");
  // The car covers y 4-5 in; its rear cloud covers x 0-0.5, y 5-6 in.
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,12,540,0);
  await command("start");await drop();
  const report=await command("next");
  assert.match(report,/Tear gas, this turn's roll: Walker: 1d6 \[3\] = 3\./);
  assert.ok(walker.system.personalEffects.gasSevere>0);
  assert.equal(p.system.personalEffects?.gasSevere??0,0);
  assert.equal(saved.gasRolls.people.length,1);
});

test("on automatic, a standing vehicle lays one tear gas cloud a turn, as a smokescreen does",async()=>{
  const {a,weapon}=await laid("tearGasSmoke");
  weapon.system.automatic=true;
  await command("start");
  for(let i=0;i<5;i++)await command("next");
  assert.equal(a.system.speed,0);
  assert.equal(scene.drawings.length,1,"standing still: once a turn");
  assert.equal(hazard().kind,"irritant");assert.equal(weapon.system.ammunition.value,9);
});
