// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 57: one link can activate any equipment with one firing action,
// weapons together with other equipment. A mixed ordinary link fires its
// weapons and starts its deployment mechanisms (p. 58) in that action.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function setup(){
 const p=driver("Mixed link gunner"),a=vehicle("Mixed link car",p),q=driver("Mixed link target pilot"),b=vehicle("Mixed link target",q);
 p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
 const guards=[];
 for(const side of ["left","right"]){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);guards.push(guard);await command("configureWheelguard",a,{itemId:guard.id,corner:"front-"+side,plastic:5,metal:0});}
 await command("preset",a,{preset:"guardActuator"});const actuator=a.items.at(-1);await command("configureGuardPair",a,{itemId:actuator.id,members:guards.map(g=>g.id),raised:true});
 await gun(a);const weapon=a.items.at(-1);
 await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);await command("configureLink",a,{itemId:link.id,members:[weapon.id,actuator.id]});
 await command("build",a);
 const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("start");
 return {a,p,b,link,weapon,actuator,guards,payload:{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:10,raised:false}};
}
const fire=(f,extra={})=>command("attack",f.a,{...f.payload,...extra});
const state=f=>JSON.stringify({items:f.a.items.map(item=>item.toObject()),person:f.p.toObject(),target:f.b.toObject()});

test("firing a mixed link fires its weapons and starts its mechanisms in one firing action",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value;
 const report=await fire(f);
 assert.equal(f.weapon.system.ammunition.value,ammo-1,"the weapon fired once");
 assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:false},"the guard pair started lowering");
 assert.equal(f.p.system.lastFired,`${saved.id}:1`,"one crew firing action");
 assert.match(report,/linked mechanism/);
 // The guards keep their position until the operation completes.
 assert(f.guards.every(g=>g.system.guardRaised===true));
 // The gunner has used this turn's firing action, even for the link's weapon alone.
 await assert.rejects(command("attack",f.a,{...f.payload,itemId:f.weapon.id,single:true}),/already/i);
 await phases(5);assert(f.guards.every(g=>g.system.guardRaised===false));
 assert.deepEqual(f.actuator.system.guardOperation,{});
});

test("a mixed link needs a direction and admits every member before any write",async()=>{
 const f=await setup();
 let before=state(f);
 await assert.rejects(fire(f,{raised:undefined}),/raise or lower/);assert.equal(state(f),before);
 // A mechanism already in that position refuses the whole action, nothing fired.
 await assert.rejects(fire(f,{raised:true}),/already in that position/);assert.equal(state(f),before);
 // A moving mechanism refuses it too.
 f.actuator.system.guardOperation={encounter:saved.id,at:3,raised:false};before=state(f);
 await assert.rejects(fire(f),/already moving/);assert.equal(state(f),before);
 // An empty weapon refuses it before the mechanisms start.
 f.actuator.system.guardOperation={};f.weapon.system.ammunition.value=0;before=state(f);
 await assert.rejects(fire(f),/empty/);assert.equal(state(f),before);
});

test("a mixed link's mechanisms move only when the link is fired",async()=>{
 const f=await setup(),before=state(f);
 await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:false}),/also fires weapons/);
 assert.equal(state(f),before);
});

test("mechanisms that don't save stop the action before any shot",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/disconnected|not confirmed saved/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.notEqual(f.p.system.lastFired,`${saved.id}:1`);
});

test("a volley that fails after the mechanisms started says they keep moving",async()=>{
 const f=await setup(),original=f.weapon.update.bind(f.weapon);
 f.weapon.update=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/linked mechanisms .*started/);}finally{f.weapon.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:false});
});
