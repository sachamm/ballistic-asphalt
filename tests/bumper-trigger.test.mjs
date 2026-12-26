// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {driver,vehicle,token,scene,gun,command,resetGameplay,saved,observer} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {bumperSides,bumperShots} from "../module/rules/bumper-trigger.mjs";
import {settleDependents} from "../module/services/equipment.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});

async function fit(car,weapon,side) {
  await command("preset",car,{preset:"bumperTrigger"});
  const unit=car.items.at(-1);
  if(weapon)await command("connectBumper",car,{itemId:unit.id,side,members:[weapon.id]});
  return unit;
}
async function crossing({start=true,both=false}={}) {
  const p=driver("One"),q=driver("Two"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);
  game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);
  canvas.scene=scene;
  const first=await gun(a),reply=await gun(b);
  first.system.toHit=reply.system.toHit=2;
  reply.system.mount="right";
  const left=await fit(a,first,"front"),right=both?await fit(b,reply,"right"):null;
  const toggle=(armed=true)=>command("switchBumper",a,{itemId:left.id,person:p.id,armed});
  const collide=()=>command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  if(start) {
    for(const car of [a,b])await command("build",car);
    await command("start");
    await toggle();
    if(both)await command("switchBumper",b,{itemId:right.id,person:q.id,armed:true});
    a.system.speed=40;b.system.speed=20;a.system.handling=b.system.handling=6;
  }
  return {p,q,a,b,source,target,first,reply,left,right,toggle,collide};
}

test("vehicle contact fires both sides before impact, even with movement outstanding",async()=>{
  const {a,b,collide,first,reply}=await crossing({both:true});
  const report=String(await collide());
  assert.match(report,/Bumper trigger:/);
  assert.equal(first.system.ammunition.value,19,report);
  assert.equal(reply.system.ammunition.value,19,report);
  assert.equal(saved.pending.length,0);
  assert.equal(saved.resolvedHits,2,report);
  assert.ok(a.system.armor.front.value<20&&b.system.armor.right.value<20);
  await assert.rejects(collide(),/remained in contact/);
});

test("a bumper shot draws linked return fire before impact while normal gunner fire still waits for movement",async()=>{
  const {a,b,q,source,target,first,reply,collide,toggle}=await crossing({start:false});
  for(const preset of ["autopilot","navigationUnit","mapCard","radar","computerGunner","gunnerResponse"])
    await command("preset",b,{preset});
  const gunner=b.items.find(item=>item.system.kind==="computerGunner"),link=b.items.at(-1);
  await command("linkComputerGunner",b,{itemId:gunner.id,weaponId:reply.id});
  await command("connectGunnerResponse",b,{itemId:link.id,gunnerId:gunner.id});
  for(const car of [a,b])await command("build",car);
  await command("programAutopilot",b,{route:"Cross the junction",cruise:20,turning:10,passing:35,positionFix:true});
  await command("start");
  await toggle();
  a.system.speed=40;b.system.speed=20;a.system.handling=b.system.handling=6;
  await assert.rejects(command("computerGunnerFire",b,{itemId:gunner.id,tokenUuid:target.uuid,
    targetUuid:source.uuid,contact:true}),/movement to resolve/);
  const held={actorUuid:b.uuid,amount:1,side:"rear",queueId:"earlier"};
  saved.pending.push(held);
  const report=String(await collide());
  assert.match(report,/Crossing car return fire/);
  assert.equal(first.system.ammunition.value,19);
  assert.equal(reply.system.ammunition.value,19);
  assert.equal(q.system.lastFired,"");
  assert.equal(saved.resolvedHits,2);
  assert.deepEqual(saved.pending,[held]);
});

test("a bumper-fired laser triggers a laser web's linked fixed gun while movement is outstanding and leaves unrelated hits queued",async()=>{
  const {a,b,q,source,target,first,reply,left,collide,toggle}=await crossing({start:false});
  await command("preset",a,{preset:"laser"});
  const beam=a.items.at(-1);
  beam.system.toHit=2;
  beam.system.damage="3";
  await command("connectBumper",a,{itemId:left.id,side:"front",members:[beam.id]});
  await command("preset",b,{preset:"laserWeb"});
  const web=b.items.at(-1);
  await command("configureLaserWeb",b,{itemId:web.id,side:"right",members:[reply.id]});
  for(const car of [a,b])await command("build",car);
  await command("start");
  await toggle();
  a.system.speed=40;b.system.speed=20;a.system.handling=b.system.handling=6;
  await assert.rejects(command("attack",b,{itemId:reply.id,tokenUuid:target.uuid,targetUuid:source.uuid,person:q.id,side:"front"}),/movement to resolve/);
  const held={actorUuid:b.uuid,amount:1,side:"rear",queueId:"earlier"};
  saved.pending.push(held);
  const frontValues=[],update=a.update;
  a.update=async function(...args) {
    const result=await update.apply(this,args);
    const value=this.system.armor.front.value;
    if(value!==(frontValues.at(-1)??20))frontValues.push(value);
    return result;
  };
  const report=String(await collide());
  assert.match(report,/Bumper trigger:/);
  assert.match(report,/Laser response:/);
  assert.equal(first.system.ammunition.value,20);
  assert.equal(reply.system.ammunition.value,19,report);
  assert.equal(q.system.lastFired,"");
  assert.equal(saved.resolvedHits,2,report);
  assert.deepEqual(saved.pending,[held]);
  assert.equal(frontValues.length,2,report);
  assert.equal(frontValues[0],17,report);
  assert.ok(frontValues[1]<frontValues[0]);
});

test("a bumper-fired laser triggers a laser web's illumination launcher while movement is outstanding",async()=>{
  const {a,b,q,left,collide,toggle}=await crossing({start:false});
  await command("preset",a,{preset:"targetingLaser"});
  const beam=a.items.at(-1);
  beam.system.toHit=2;
  await command("connectBumper",a,{itemId:left.id,side:"front",members:[beam.id]});
  await command("preset",b,{preset:"illuminationLauncher"});
  const flare=b.items.at(-1);
  flare.system.mount="top";
  await command("preset",b,{preset:"laserWeb"});
  const web=b.items.at(-1);
  await command("configureLaserWeb",b,{itemId:web.id,side:"right",members:[flare.id]});
  for(const car of [a,b])await command("build",car);
  await command("start");
  await toggle();
  a.system.speed=40;b.system.speed=20;a.system.handling=b.system.handling=6;
  const held={actorUuid:b.uuid,amount:1,side:"rear",queueId:"earlier"};
  saved.pending.push(held);
  const report=String(await collide());
  assert.match(report,/Laser response:.*illumination shell fired/);
  assert.equal(flare.system.ammunition.value,4,report);
  assert.equal(q.system.lastFired,"");
  assert.equal(saved.resolvedHits,1,report);
  assert.deepEqual(saved.pending,[held]);
});

test("only contact shots jump the phase queue, and impact reads the damaged facing",async()=>{
  const {a,b,collide}=await crossing();
  const held={actorUuid:a.uuid,amount:1,side:"rear",queueId:"held"};
  saved.pending.push(held);
  const values=[],update=b.update;
  b.update=async function(...args) {
    const result=await update.apply(this,args);
    const value=this.system.armor.right.value;
    if(value!==(values.at(-1)??20))values.push(value);
    return result;
  };
  const report=String(await collide());
  assert.deepEqual(saved.pending,[held]);
  assert.equal(saved.resolvedHits,1);
  assert.equal(values.length,2,report);
  assert.equal(values[0],17,report);
  assert.ok(values[1]<values[0]);
});

test("a started queue head holds the collision before any contact or expenditure",async()=>{
  const {collide,first}=await crossing();
  saved.hitStarted="started";
  await assert.rejects(collide(),/started hit/);
  assert.equal(first.system.ammunition.value,20);
  assert.equal(saved.collisionContacts?.length??0,0);
});

test("cycles take end triggers only and separate switches cannot share a gun on one face",async()=>{
  assert.deepEqual(bumperSides("cycleHeavy"),["front","rear"]);
  assert.deepEqual(bumperSides("midsize").sort(),["front","left","rear","right"]);
  const {a,left,first}=await crossing({start:false});
  const other=await fit(a);
  const wire=(side,members)=>command("connectBumper",a,{itemId:other.id,side,members});
  await assert.rejects(wire("top",[first.id]),/facing/);
  await assert.rejects(wire("front",[first.id]),/only one/);
  await assert.rejects(wire("right",[first.id,first.id]),/once/);
  await assert.rejects(wire("front",[left.id]),/weapon/);
  await gun(a);
  const second=a.items.at(-1);
  await wire("front",[second.id]);
  assert.equal(other.system.cost,50);
  assert.equal(other.system.weight,0);
  assert.equal(other.system.spaces,0);
  assert.deepEqual(other.system.linkMembers,[second.id]);
  await command("build",a);
  await command("start");
  await command("switchBumper",a,{itemId:other.id,armed:true});
  await assert.rejects(command("switchBumper",a,{itemId:left.id,armed:true}),/already acted/);
  assert.deepEqual(bumperShots(a.system,a.items.contents,"front","now"),[second]);
});

test("a new unwired trigger can be built but cannot be armed",async()=>{
  const {a}=await crossing({start:false});
  const unit=await fit(a);
  await command("build",a);
  await command("start");
  await assert.rejects(command("switchBumper",a,{itemId:unit.id,armed:true}),/at least one weapon/);
  assert.equal(unit.system.triggerArmed,false);
});

test("after an encounter the workshop can rewire an armed trigger and clear stale connections",async()=>{
  const {a,left,first}=await crossing();
  await command("end");
  assert.equal(left.system.triggerArmed,true);
  const wire=members=>command("connectBumper",a,{itemId:left.id,side:"left",members});
  await wire([first.id]);
  assert.equal(left.system.triggerArmed,false);
  assert.equal(left.system.mount,"left");
  first.system.location="cargo";
  await assert.rejects(command("build",a),/Rewire the left bumper trigger/);
  await wire([]);
  assert.deepEqual(left.system.linkMembers,[]);
  await command("build",a);
});

test("a crew member spends one action on each change, including disarming",async()=>{
  const {a,p,toggle,left,first}=await crossing();
  assert.equal(p.system.lastFired,saved.id+":1");
  await assert.rejects(toggle(false),/already acted/);
  await assert.rejects(command("connectBumper",a,{itemId:left.id,side:"left",members:[first.id]}),/between encounters/);
  saved.turn=2;
  await toggle(false);
  assert.equal(p.system.lastFired,saved.id+":2");
  assert.equal(left.system.triggerArmed,false);
  await assert.rejects(toggle(false),/already set/);
});

test("a refused action save restores the switch, and a non-owner cannot operate it",async()=>{
  const {a,p,left,toggle}=await crossing();
  saved.turn=2;
  await assert.rejects(execute({action:"switchBumper",actorUuid:a.uuid,payload:{phase:phaseKey(saved),itemId:left.id,armed:false,person:p.id}},observer),/own/i);
  p.update=async()=>undefined;
  await assert.rejects(toggle(false),/cancel|not saved|not recorded/i);
  assert.equal(left.system.triggerArmed,true);
});

test("plastic and metal must both be gone to lose a trigger, and other faces survive",async()=>{
  const {a,left}=await crossing();
  a.system.armor.left.value=0;
  a.system.armor.front.value=0;a.system.armor.front.metal=1;
  await settleDependents(a);
  assert.equal(left.system.durability.value,1);
  a.system.armor.front.metal=0;
  await settleDependents(a);
  assert.equal(left.system.durability.value,0);
  assert.equal(left.system.triggerArmed,false);
  saved.turn=2;
  await assert.rejects(command("switchBumper",a,{itemId:left.id,armed:true}),/gone/);
});

for(const [name,change] of [
  ["another facing",({left})=>left.system.mount="rear"],
  ["a disarmed trigger",({left})=>left.system.triggerArmed=false],
  ["a disconnected trigger",({left})=>left.system.linkMembers=[]],
  ["a destroyed trigger",({left})=>left.system.durability.value=0],
  ["a spent gun",({first})=>first.system.lastFired=saved.id+":1"],
  ["a phase-stamped discharge",({first})=>first.system.lastFired=phaseKey(saved)],
  ["a weapon in cargo",({first})=>first.system.location="cargo"]
])test(name+" leaves collision damage alone",async()=>{
  const f=await crossing();
  change(f);
  const report=String(await f.collide());
  assert.doesNotMatch(report,/Bumper trigger:/);
  assert.equal(f.first.system.ammunition.value,20);
  assert.ok(f.b.system.armor.right.value<20);
});
