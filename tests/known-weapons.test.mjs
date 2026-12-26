// SPDX-License-Identifier: GPL-3.0-only
// Issue #9: a weapon that has fired is known exactly (Classic p. 55) for the rest of the encounter (Sacha, 2026-12-25).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {knownWeapons,weaponDeclaration} from "../module/rules/weapon-declaration.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const texts=(car,state=saved)=>knownWeapons(car.items.contents,state).map(entry=>entry.text);
async function armed(...presets) {
  const p=driver("Gunner"),a=vehicle("Car",p),q=driver("Target driver"),b=vehicle("Target",q);game.actors.push(p,a,q,b);
  token(a,0,400,0);const target=token(b,0,0,0);canvas.scene=scene;await command("build",a);
  const weapons=[];for(const preset of presets){await command("preset",a,{preset});weapons.push(a.items.at(-1));}
  return {p,a,target,weapons,fire:weapon=>command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid})};
}

test("a weapon is named once it fires, and stays named on later turns; the others stay unnamed",async()=>{
  const {a,weapons:[gun],fire}=await armed("gun","oil");
  assert.deepEqual(texts(a),[],"no encounter");
  await command("start");assert.deepEqual(texts(a),[]);
  await fire(gun);
  assert.deepEqual(texts(a),[`${gun.name}, front`]);
  for(let i=0;i<10;i++)await command("next");
  assert.equal(saved.turn,3);assert.deepEqual(texts(a),[`${gun.name}, front`]);
  // The declared ports themselves do not change.
  assert.deepEqual(weaponDeclaration(a.items.contents).map(entry=>entry.text),["small-bore projectile, front","dropped liquid, rear"]);
});

test("ending the encounter forgets it, and so does the next one",async()=>{
  const {a,weapons:[gun],fire}=await armed("gun");
  foundry.utils.randomID=()=>"first-encounter";
  await command("start");await fire(gun);await command("next");assert.equal(texts(a).length,1);
  await command("end");assert.deepEqual(texts(a),[]);
  foundry.utils.randomID=()=>"second-encounter";
  await command("start");assert.deepEqual(texts(a),[]);
  await fire(gun);assert.equal(texts(a).length,1);
});

test("a shot that is refused names nothing",async()=>{
  const {a,p,weapons:[gun]}=await armed("gun");
  await command("start");
  await assert.rejects(command("attack",a,{itemId:gun.id,person:p.id,targetUuid:"none"}));
  assert.deepEqual(texts(a),[]);
});

test("a dropped weapon firing on automatic is named too",async()=>{
  const {a,weapons:[oil]}=await armed("oil");
  oil.system.automatic=true;await command("start");
  for(let i=0;i<5;i++)await command("next");
  assert.equal(scene.drawings.length,1);assert.deepEqual(texts(a),[`${oil.name}, rear`]);
});

test("a weapon whose turret was lowered after it fired stays known",()=>{
  const state={active:true,id:"duel",turn:4,phase:1};
  const turret={type:"component",name:"Pop-up",system:{...PRESETS.popup1.system,turretRaised:false}},gun={type:"weapon",name:"Roof gun",system:{...PRESETS.gun.system,mount:"turret",lastFired:"duel:2"}};
  assert.deepEqual(knownWeapons([turret,gun],state).map(entry=>entry.text),["Roof gun, turret"]);
  assert.deepEqual(weaponDeclaration([turret,gun]),[]);
});

test("other encounters, packed and personal weapons, and malformed records name nothing",()=>{
  const state={active:true,id:"duel",turn:4,phase:1},gun=system=>({type:"weapon",name:"Gun",system:{...PRESETS.gun.system,lastFired:"duel:2",...system}});
  assert.equal(knownWeapons([gun({})],state).length,1);
  for(const system of [{lastFired:"duel2:2"},{lastFired:""},{lastFired:undefined},{location:"cargo"},{personal:true}])assert.deepEqual(knownWeapons([gun(system)],state),[],JSON.stringify(system));
  assert.deepEqual(knownWeapons([null,"junk",{type:"weapon",name:"x",system:null}],state),[]);
  assert.deepEqual(knownWeapons([gun({})],{...state,active:false}),[]);assert.deepEqual(knownWeapons([gun({})],{active:true,id:""}),[]);
  assert.deepEqual(knownWeapons(undefined,state),[]);
});

test("the sheet lists them for every viewer",()=>{
  const source=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8"),template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(source,/knownWeapons:vehicle\?knownWeapons\(document\.items\.contents,state\):\[\]/);
  assert.match(template,/\{\{#if knownWeapons\.length\}\}<section class="ba-panel" data-known-weapons>/);
});
