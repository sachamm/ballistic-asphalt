// SPDX-License-Identifier: GPL-3.0-only
// A smart link (Classic p. 58) may hold mechanisms as an ordinary link does
// (p. 57), Sacha's decision of 2026-12-23 (#219).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay,retractableGuards} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A gunner's car with a front gun, a turret gun and a retractable guard pair, facing a target car.
async function setup({kind="smartLink",guardsRaised=true}={}) {
  const p=driver("Gunner"),a=vehicle("Smart car",p),q=driver("Target pilot"),b=vehicle("Target",q);
  p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
  const {guards,actuator}=await retractableGuards(a,{raised:guardsRaised});
  await gun(a);const front=a.items.at(-1);await gun(a);const turretGun=a.items.at(-1);turretGun.system.mount="turret";
  await command("preset",a,{preset:"turret1"});
  await command("preset",a,{preset:kind});const link=a.items.at(-1);
  await command("build",a);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  return {a,p,b,front,turretGun,actuator,guards,link,source,target,
    configure:members=>command("configureLink",a,{itemId:link.id,members}),
    fire:extra=>command("attack",a,{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:10,raised:false,...extra})};
}
const snapshot=f=>JSON.stringify({items:f.a.items.map(item=>item.toObject()),person:f.p.toObject()});

test("a smart link holding a mechanism and weapons in two locations fires both and starts the mechanism in one firing action",async()=>{
  const f=await setup();
  assert.match(await f.configure([f.front.id,f.turretGun.id,f.actuator.id]),/3 members configured/);
  await command("start");
  const report=await f.fire();
  assert.equal(f.front.system.ammunition.value,19);assert.equal(f.turretGun.system.ammunition.value,19);
  assert.equal(saved.pending.length,2);
  assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:false});
  assert.equal(f.p.system.lastFired,`${saved.id}:1`);
  assert.match(report,/linked mechanism/);
  // The mechanism keeps its own timer: the guards drop when it completes.
  assert(f.guards.every(guard=>guard.system.guardRaised===true));
  await phases(5);
  assert(f.guards.every(guard=>guard.system.guardRaised===false));
});

test("the same members in an ordinary link are still refused: its weapons must share a location",async()=>{
  const f=await setup({kind:"weaponLink"});
  await assert.rejects(f.configure([f.front.id,f.turretGun.id,f.actuator.id]),/smart link/);
  assert.deepEqual(f.link.system.linkMembers,[]);
});

test("a smart link's mechanisms keep the ordinary refusals: one direction, positions, moving mechanisms and grouped quantities",async()=>{
  const f=await setup();await f.configure([f.front.id,f.turretGun.id,f.actuator.id]);await command("start");
  let before=snapshot(f);
  await assert.rejects(f.fire({raised:undefined}),/raise or lower/);assert.equal(snapshot(f),before);
  await assert.rejects(f.fire({raised:true}),/already in that position/);assert.equal(snapshot(f),before);
  f.actuator.system.guardOperation={encounter:saved.id,at:3,raised:false};before=snapshot(f);
  await assert.rejects(f.fire(),/already moving/);assert.equal(snapshot(f),before);
  f.actuator.system.guardOperation={};f.link.system.quantity=2;before=snapshot(f);
  await assert.rejects(f.fire(),/one piece/);assert.equal(snapshot(f),before);
  // Its mechanisms move only when it is fired.
  f.link.system.quantity=1;
  await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:false}),/use Fire link and raise or Fire link and lower/);
});

test("a smart link's weapons each still need an arc to the target; one without refuses the whole action",async()=>{
  const f=await setup();f.front.system.mount="rear";
  await f.configure([f.front.id,f.turretGun.id,f.actuator.id]);await command("start");
  const before=snapshot(f);
  await assert.rejects(f.fire(),/firing arc/);
  assert.equal(snapshot(f),before);assert.equal(saved.pending.length,0);
});

test("a smart link of mechanisms only raises them together, each on its own timer",async()=>{
  const f=await setup({guardsRaised:false});
  await command("preset",f.a,{preset:"popup1"});const popup=f.a.items.at(-1);
  await command("configureTurret",f.a,{itemId:popup.id,raised:false});
  await f.configure([f.actuator.id,popup.id]);await command("start");
  assert.match(await command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/./);
  assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:true});
  assert.deepEqual(popup.system.turretOperation,{encounter:saved.id,at:5,raised:true});
  await phases(5);
  assert(f.guards.every(guard=>guard.system.guardRaised===true));assert.equal(popup.system.turretRaised,true);
});
