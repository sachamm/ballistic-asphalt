// SPDX-License-Identifier: GPL-3.0-only
// Saved-versus-animated adapter characterization, not new rule-source oracles.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
function animate(counter,rotation){const source=counter.toObject();counter.toObject=()=>structuredClone(source);counter.rotation=rotation;}

test("queued weapon impacts retain the target's saved travel heading",async()=>{
  const p=driver("First pilot"),q=driver("Second pilot"),a=vehicle("First car",p),b=vehicle("Second car",q);game.actors.push(p,q,a,b);const source=token(a,0,400,0),target=token(b,0,0,180),weapon=await gun(a);canvas.scene=scene;await command("start");animate(source,90);animate(target,270);
  await command("attack",a,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:weapon.id,person:p.id,side:"front",modifier:10});
  assert.equal(saved.pending.length,1);assert.equal(saved.pending[0].travelHeading,180);assert.equal(weapon.system.ammunition.value,19);
});

test("a dropped field uses the same saved heading as its placement center",async()=>{
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);const source=token(car,0,400,0);canvas.scene=scene;await command("preset",car,{preset:"smoke"});const weapon=car.items[0];await command("start");animate(source,90);
  await command("attack",car,{tokenUuid:source.uuid,itemId:weapon.id,person:p.id});
  assert.equal(scene.drawings.length,1);assert.equal(scene.drawings[0].rotation,0);assert.equal(weapon.system.ammunition.value,9);
});

test("collision control consequences use each participant's admitted saved heading",async()=>{
  const p=driver("First pilot"),q=driver("Second pilot"),a=vehicle("First car",p),b=vehicle("Second car",q);game.actors.push(p,q,a,b);
  for(const car of [a,b])for(const [face,armor]of Object.entries(car.system.armor))Object.assign(armor,{value:face==="front"?200:0,max:face==="front"?200:0});
  const source=token(a,0,400,0),target=token(b,0,400,180);canvas.scene=scene;await command("start");for(const car of [a,b]){car.system.speed=40;car.system.handling=-6;}animate(source,90);animate(target,270);
  await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"});
  assert.equal(a.system.turnState.crash.travelHeading,0);assert.equal(b.system.turnState.crash.travelHeading,180);
});
