// SPDX-License-Identifier: GPL-3.0-only
// Firing the hand-held grenade launcher from inside a vehicle (Classic pp. 25 and 34, issue #16).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {vehicleLauncherModifiers} from "../module/rules/personal-grenade-launcher.mjs";
import {grenadeRowHelp} from "../module/sheets/grenade-availability.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

function landingDice(first,second) {
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=first+second;this.dice=[{results:[{result:first,active:true},{result:second,active:true}]}];}return this;}};
}
// A seated character in a car whose counter centre sits at (4.25, 4.5) inches, heading north.
async function seated({role="driver",speed=0,body,rounds=["smoke:impact","paint"]}={}) {
  const p=driver("Seated launcher"),wheel=role==="driver"?p:driver("Wheel"),a=vehicle("Launch car",wheel);
  if(role!=="driver")a.system.crew.push({actorId:p.id,role});
  if(body)a.system.design.body=body;
  for(const person of new Set([p,wheel])){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  a.system.speed=speed;game.actors.push(p,a);if(wheel!==p)game.actors.push(wheel);const counter=token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"grenadeLauncher"});const item=p.items.at(-1);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds});await command("start");
  return {p,a,item,counter};
}
const fire=(p,item,extra={})=>command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:4.5,firingSide:"left",...extra});

test("p. 34 penalties depend on the role and on whether the vehicle moves",()=>{
  assert.deepEqual(vehicleLauncherModifiers({speed:10,role:"driver"}),{vehicle:-3,maneuver:0});
  assert.deepEqual(vehicleLauncherModifiers({speed:-10,role:"gunner"}),{vehicle:-1,maneuver:0});
  assert.deepEqual(vehicleLauncherModifiers({speed:10,role:"sidecarPassenger",maneuver:2,firePenalty:-3,airborne:-2}),{vehicle:-1,maneuver:-2,crash:-3,airborne:-2});
  assert.deepEqual(vehicleLauncherModifiers({speed:0,role:"driver"}),{vehicle:0,maneuver:0});
});

test("a stopped vehicle's occupant fires through the chosen side at no vehicle penalty and spends the action once",async()=>{
  const {p,a,item}=await seated();
  await assert.rejects(fire(p,item,{firingSide:"right"}),/side arc/);assert.equal(item.system.ammunition.value,2);assert.equal(p.system.lastFired,"");
  const report=await fire(p,item);assert.match(report,/launched smoke grenade from Launch car \(to hit 7/);
  const [grenade]=saved.grenades;
  assert.equal(grenade.actor,p.uuid);assert.equal(grenade.vehicle,a.uuid);assert.equal(grenade.fromVehicle,undefined);assert.equal(grenade.required,7);
  assert.deepEqual(grenade.origin,{x:4,y:4.5},"the middle of the left side");assert.deepEqual(grenade.modifiers,{range:0,skill:-2,visibility:0,other:0,vehicle:0,maneuver:0});
  assert.deepEqual(item.system.grenadeRounds,["paint"]);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  await assert.rejects(fire(p,item),/firing action/);assert.equal(saved.grenades.length,1);
});

for(const [role,penalty] of [["driver",-3],["passenger",-1],["gunner",-1]])test(`a moving vehicle's ${role} fires at ${penalty} after movement`,async()=>{
  const {p,a,item}=await seated({role,speed:10});
  await assert.rejects(fire(p,item),/movement to resolve/);assert.equal(item.system.ammunition.value,2);
  await command("move",a,{kind:"straight",distance:1});
  assert.match(await fire(p,item,{y:3.5}),new RegExp(`moving vehicle ${penalty}`));assert.equal(saved.grenades[0].modifiers.vehicle,penalty);
});

test("a cycle's driver fires in any direction",async()=>{
  const {p,item}=await seated({body:"cycleMedium"});
  await fire(p,item,{x:4.25,y:0.5});assert.equal(saved.grenades.length,1);
});

test("a natural 2 launched from a vehicle is a bad miss outside it, and its own counter never deflects it",async()=>{
  const {p,a,item}=await seated();landingDice(1,1);
  await fire(p,item);await phases(5);
  const [record]=saved.grenadeHistory;
  assert.equal(record.insideVehicle,undefined);assert.doesNotMatch(record.landingReport,/dropped inside/);
  assert.doesNotMatch(record.landingReport,new RegExp(a.uuid));assert.equal(scene.drawings.length,1);
});

test("a vehicle whose speed or counter changes while the shot is saved records no grenade and restores the round",async()=>{
  for(const change of [({a})=>{a.system.speed=20;},({counter})=>{counter.x+=100;},({counter})=>{counter.rotation=45;},({p})=>{p.system.seatedVehicle="";p.system.onFoot=true;}]) {
    resetGameplay();const made=await seated(),{p,item}=made,update=item.update.bind(item);let done=false;
    item.update=async changes=>{const result=await update(changes);if(!done){done=true;change(made);}return result;};
    await assert.rejects(fire(p,item),/changed/);
    assert.equal(saved.grenades?.length??0,0);assert.deepEqual(item.system.grenadeRounds,["smoke:impact","paint"]);assert.equal(p.system.lastFired,"");
  }
});

test("crashes, special maneuvers, a destroyed vehicle and a stale phase refuse the shot; the sheet gives the same reason",async()=>{
  const {p,a,item}=await seated();
  const phase=`${saved.id}:${saved.turn}:${saved.phase}`,help=()=>grenadeRowHelp({sheetId:"s",person:p,item,state:saved,actors:game.actors}).launcherFireUnavailable;
  assert.equal(help(),"");
  await assert.rejects(fire(p,item,{phase:"old"}),/current encounter phase/);
  a.system.turnState={...a.system.turnState,phase,firePenalty:null};await assert.rejects(fire(p,item),/crash prevents/);assert.match(help(),/crash prevents/);
  a.system.turnState={phase,firePenalty:0,specialAimBlocked:true};a.system.speed=10;assert.match(help(),/prevents aimed fire/);
  await assert.rejects(fire(p,item),/prevents aimed fire/);a.system.speed=0;
  a.system.turnState={phase,firePenalty:0};a.system.destroyed=true;await assert.rejects(fire(p,item),/destroyed vehicle/);assert.match(help(),/destroyed vehicle/);
  assert.equal(item.system.ammunition.value,2);assert.equal(p.system.lastFired,"");
});
