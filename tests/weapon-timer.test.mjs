// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {freeTimer,idleTimer,timerExpenditure} from "../module/rules/weapon-timer.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const now={mode:"absolute",turn:1,phase:1,shots:2};
async function setup(preset="gun",{target=false,speed=0,sensor=false}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  game.actors.push(pilot,car);
  token(car,0,400,0);canvas.scene=scene;
  if(target) {
    const other=driver("Other"),enemy=vehicle("Target",other);
    game.actors.push(other,enemy);token(enemy,0,0,180);
  }
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  await command("preset",car,{preset});const weapon=car.items.at(-1);
  await command("preset",car,{preset:"weaponTimer"});const device=car.items.at(-1);
  if(sensor) {
    await command("preset",car,{preset:"atadLaser"});
    await command("connectAtad",car,{itemId:weapon.id,connected:true,range:3});
  }
  if(preset==="laser")await command("build",car);
  car.system.speed=speed;
  await command("start");
  const toggle=(timer,extra={})=>command("automatic",car,{person:pilot.id,itemId:weapon.id,timer,...extra});
  return {pilot,car,weapon,device,toggle};
}

test("an absolute timer reserves a switch, survives reopening and counts spent shots down an empty line",async()=>{
  assert.deepEqual(equipmentGateFor("weaponTimer").readyActions,["automatic"]);
  const {pilot,car,weapon,device,toggle}=await setup();
  assert.match(await toggle({...now,turn:2,phase:3}),/turn 2, phase 3, 2 shots left/);
  assert.equal(pilot.system.lastFired,saved.id+":1");
  assert.equal(freeTimer(car.items.contents),undefined);
  assert.deepEqual((await reopened("weapon",weapon.system)).timer,{device:device.id,at:7,remaining:2});
  await assert.rejects(toggle(),/already acted/);
  const ammo=weapon.system.ammunition.value;
  await phases(9);assert.equal(weapon.system.ammunition.value,ammo);
  assert.match(await phases(1),/unaimed shot spent/);
  assert.equal(weapon.system.timer.remaining,1);
  await phases(5);
  assert.equal(weapon.system.ammunition.value,ammo-2);
  assert.deepEqual(weapon.system.timer,idleTimer());assert.equal(weapon.system.automatic,false);
  assert.equal(freeTimer(car.items.contents),device);
  await phases(5);assert.equal(weapon.system.ammunition.value,ammo-2);
});

test("a delayed drop waits for movement, then stops after the last round in the next magazine",async()=>{
  const {car,weapon,toggle}=await setup("oil",{speed:20});
  weapon.system.ammunition.value=1;
  weapon.system.magazines=[{id:"extra",ammunition:{value:1,max:10}}];
  await toggle({mode:"delay",delay:1,shots:"empty"});
  const move=async()=>{await command("skipMovement",car);await phases(1);};
  await move();assert.equal(weapon.system.ammunition.value,1);
  await phases(1);assert.equal(weapon.system.ammunition.value,1);
  await move();assert.equal(weapon.system.ammunition.value,0);assert.equal(weapon.system.automatic,true);
  await phases(2);await move();
  assert.equal(weapon.system.magazines[0].ammunition.value,0);
  assert.equal(weapon.system.automatic,false);assert.deepEqual(weapon.system.timer,idleTimer());
});

test("a switch lost during the roll skips the shot without spending a round or timer count",async()=>{
  const {weapon,device,toggle}=await setup("gun",{target:true});
  await toggle(now);saved.phase=5;
  const ammo=weapon.system.ammunition.value,roll=Roll.prototype.evaluate;
  Roll.prototype.evaluate=async function(){device.system.durability.value=0;return roll.call(this);};
  try{assert.match(await phases(1),/automatic fire not resolved.*nothing was spent/);}
  finally{Roll.prototype.evaluate=roll;}
  assert.equal(weapon.system.ammunition.value,ammo);assert.equal(weapon.system.timer.remaining,2);
  await phases(5);assert.equal(weapon.system.timer.remaining,2);
  device.system.durability.value=1;
  await phases(5);assert.equal(weapon.system.timer.remaining,1);assert.equal(weapon.system.ammunition.value,ammo-1);
});

test("a stopped dropper skips the turn before its delay expires and uses phase five",async()=>{
  const {weapon,toggle}=await setup("oil");
  await toggle({mode:"delay",delay:5,shots:1});
  const ammo=weapon.system.ammunition.value;
  await phases(9);assert.equal(weapon.system.ammunition.value,ammo);
  await phases(1);assert.equal(weapon.system.ammunition.value,ammo-1);assert.equal(weapon.system.automatic,false);
});

test("setting and cancelling use crew actions and roll back with them",async()=>{
  const {pilot,weapon,toggle}=await setup("spikeProjector");
  await assert.rejects(toggle(now),/ground distance/);
  const update=pilot.update;pilot.update=async()=>undefined;
  await assert.rejects(toggle(now,{groundRange:3}),/operation was cancelled/);
  assert.deepEqual(weapon.system.timer,idleTimer());assert.equal(weapon.system.automatic,false);
  pilot.update=update;
  await toggle(now,{groundRange:3});const timer=structuredClone(weapon.system.timer);
  saved.turn=2;pilot.update=async()=>undefined;
  await assert.rejects(toggle(),/operation was cancelled/);assert.deepEqual(weapon.system.timer,timer);
  pilot.update=update;await toggle();assert.equal(weapon.system.automatic,false);
  assert.deepEqual(weapon.system.timer,idleTimer());assert.equal(pilot.system.lastFired,saved.id+":2");
});

test("a timer cannot bypass automatic restrictions or spend the action on invalid input",async()=>{
  const {weapon,pilot,device,toggle}=await setup();
  saved.phase=2;
  for(const timer of [now,{...now,phase:6},{mode:"delay",delay:0,shots:1},{mode:"delay",delay:2,shots:0},{...now,phase:2,shots:1.5},null])await assert.rejects(toggle(timer));
  const valid={...now,phase:2};
  device.system.location="cargo";await assert.rejects(toggle(valid),/working timer/);
  device.system.location="equipment";weapon.system.mount="turret";await assert.rejects(toggle(valid),/turret/);
  weapon.system.mount="front";weapon.system.kind="grenadeLauncher";await assert.rejects(toggle(valid),/launcher/);
  assert.equal(pilot.system.lastFired,"");assert.ok(!weapon.system.automatic);
});

test("starting another encounter disarms outstanding timers",async()=>{
  const {weapon,toggle}=await setup();await toggle(now);await command("end");await command("start");
  assert.deepEqual(weapon.system.timer,idleTimer());assert.equal(weapon.system.automatic,false);
});

test("until empty for a beam ends when another shot would cost more power than remains",()=>{
  const data={kind:"laser",energyCost:3,timer:{remaining:0}};
  assert.deepEqual(timerExpenditure(data,{power:{value:6}},true),{});
  assert.equal(timerExpenditure(data,{power:{value:5}},true)["system.automatic"],false);
});

test("the sheet sends only the selected clock and limit, keeping ordinary automatic fire separate",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet(),values={firer:"pilot",timerMode:"delay",timerDelay:5,timerLimit:"empty",timerShots:2,timerTurn:4,timerPhase:3,automaticGroundRange:2};
  sheet._input=key=>values[key];sheet._command=(action,payload)=>({action,payload});
  const click=timer=>BallisticActorSheet.DEFAULT_OPTIONS.actions.automatic.call(sheet,null,{dataset:{itemId:"gun",timer}});
  const ordinary={itemId:"gun",person:"pilot",groundRange:2};
  assert.deepEqual(click(),{action:"automatic",payload:ordinary});
  assert.deepEqual(click("true").payload,{...ordinary,timer:{mode:"delay",delay:5,shots:"empty"}});
  values.timerMode="absolute";values.timerLimit="count";
  assert.deepEqual(click("true").payload.timer,{mode:"absolute",turn:4,phase:3,shots:2});
});

test("a sensor shares the turn limit, leaves the count alone and frees the timer on empty",async()=>{
  const {weapon,toggle,car,device}=await setup("gun",{target:true,sensor:true});
  weapon.system.ammunition.value=2;
  const target=scene.tokens.find(t=>t.actor!==car);
  await toggle(now);target.y=150;
  assert.match(await phases(1),/Automatic targeting/);
  assert.equal(weapon.system.timer.remaining,2);assert.equal(weapon.system.ammunition.value,1);
  target.y=0;await phases(4);
  assert.equal(weapon.system.ammunition.value,1);
  target.y=150;assert.match(await phases(1),/Automatic targeting/);
  assert.equal(weapon.system.ammunition.value,0);assert.equal(weapon.system.automatic,false);
  assert.equal(freeTimer(car.items.contents),device);
});

test("a timed beam spends only available power and stops on its last possible shot",async()=>{
  const {weapon,car,toggle}=await setup("laser");
  car.system.power.value=3;
  await toggle({...now,shots:"empty"});
  await phases(5);
  assert.equal(car.system.power.value,1);assert.equal(weapon.system.automatic,false);
});

test("a disposable pod spends all its rockets on a single timed shot",async()=>{
  const {weapon,toggle}=await setup("rocketPod");
  await toggle(now);await phases(5);
  assert.equal(weapon.system.rockets,0);assert.equal(weapon.system.automatic,false);
});
