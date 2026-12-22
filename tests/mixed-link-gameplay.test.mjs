// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 57: one link can activate any equipment with one firing action,
// weapons together with other equipment. A mixed ordinary link fires its
// weapons and starts its deployment mechanisms (p. 58) in that action.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay,beforeLookup} from "./support/gameplay-fixture.mjs";
import {startLinkedMechanisms,recordCrewAction} from "../module/services/linked-deployments.mjs";
beforeEach(resetGameplay);

async function setup({guns=1,turret=false,guardsRaised=true,oil=false}={}){
 const p=driver("Mixed link gunner"),a=vehicle("Mixed link car",p),q=driver("Mixed link target pilot"),b=vehicle("Mixed link target",q);
 p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
 const guards=[];
 for(const side of ["left","right"]){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);guards.push(guard);await command("configureWheelguard",a,{itemId:guard.id,corner:"front-"+side,plastic:5,metal:0});}
 await command("preset",a,{preset:"guardActuator"});const actuator=a.items.at(-1);await command("configureGuardPair",a,{itemId:actuator.id,members:guards.map(g=>g.id),raised:guardsRaised});
 let popup=null;if(turret){await command("preset",a,{preset:"popup1"});popup=a.items.at(-1);await command("configureTurret",a,{itemId:popup.id,raised:false});}
 const weapons=[];for(let i=0;i<guns;i++){await gun(a);weapons.push(a.items.at(-1));}const weapon=weapons[0];
 let dropper=null;if(oil){await command("preset",a,{preset:"oil"});dropper=a.items.at(-1);}
 await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);await command("configureLink",a,{itemId:link.id,members:[...weapons.map(w=>w.id),...(dropper?[dropper.id]:[]),actuator.id,...(popup?[popup.id]:[])]});
 await command("build",a);
 const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("start");
 return {a,p,b,link,weapon,weapons,dropper,actuator,popup,guards,payload:{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:10,raised:false}};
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
 await assert.rejects(command("attack",f.a,{...f.payload,raised:undefined,itemId:f.weapon.id,single:true}),/already/i);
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
 // With both blocked, the weapon is named first, as the sheet explains it.
 f.actuator.system.guardOperation={encounter:saved.id,at:3,raised:false};before=state(f);
 await assert.rejects(fire(f),/empty/);assert.equal(state(f),before);
});

test("a mixed link's mechanisms move only when the link is fired",async()=>{
 const f=await setup(),before=state(f);
 await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:false}),/also fires weapons/);
 assert.equal(state(f),before);
});

// The crew member's firing action is recorded before any mechanism or shot,
// so a later failure leaves it used and the report says what saved.
test("mechanisms that don't save stop the action before any shot, with the firing action used",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/^Error: disconnected. Nothing was fired. This firing action is used.$/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a volley that fails after the mechanisms started says they keep moving and uses the firing action",async()=>{
 const f=await setup(),original=f.weapon.update.bind(f.weapon);
 f.weapon.update=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/^Error: disconnected\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/);}finally{f.weapon.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:false});
 assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 await assert.rejects(command("attack",f.a,{...f.payload,raised:undefined,itemId:f.weapon.id,single:true}),/already/i);
});

test("a crew firing action that doesn't save starts no mechanism and fires nothing",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.p.update.bind(f.p);
 f.p.update=async patch=>"system.lastFired" in patch?f.p:original(patch);
 try{await assert.rejects(fire(f),/^Error: The crew firing action was not confirmed saved; nothing was fired.$/);}finally{f.p.update=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.deepEqual(f.actuator.system.guardOperation,{});
});

test("a target made unsupported while the mechanisms save stops the volley before its first shot",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(...args)=>{const result=await original(...args);f.b.system.rules={profile:"unknown"};return result;};
 try{await assert.rejects(fire(f),/keep moving; this firing action is used/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo,"no shot");assert.equal(f.actuator.system.guardOperation.at,5);
});

// A concealed turret on the link, with its own weapon mounted in it.
async function turretSetup(raised){
 const p=driver("Turret gunner"),a=vehicle("Turret car",p),q=driver("Turret target pilot"),b=vehicle("Turret target",q);
 p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
 await command("preset",a,{preset:"popup1"});const turret=a.items.at(-1);await command("configureTurret",a,{itemId:turret.id,raised});
 await gun(a);const weapon=a.items.at(-1);weapon.system.mount="turret";
 await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);await command("configureLink",a,{itemId:link.id,members:[weapon.id,turret.id]});
 await command("build",a);
 const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("start");
 return {a,p,b,link,weapon,turret,payload:{itemId:link.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:10}};
}

test("a raised turret fires its own weapon while the same action starts lowering it",async()=>{
 const f=await turretSetup(true),ammo=f.weapon.system.ammunition.value;
 await fire(f,{raised:false});
 assert.equal(f.weapon.system.ammunition.value,ammo-1);assert.equal(f.turret.system.turretRaised,true);
 assert.deepEqual(f.turret.system.turretOperation,{encounter:saved.id,at:5,raised:false});assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 await phases(5);assert.equal(f.turret.system.turretRaised,false);assert.deepEqual(f.turret.system.turretOperation,{});
});

test("a concealed turret's weapon can't fire in the action that starts raising it",async()=>{
 const f=await turretSetup(false),before=state(f);
 await assert.rejects(fire(f,{raised:true}),/Raise the concealed turret before firing its weapons/);
 assert.equal(state(f),before);assert.notEqual(f.p.system.lastFired,`${saved.id}:1`);
});

test("raising several mechanisms with a two-gun volley uses one crew action and completes each",async()=>{
 const f=await setup({guns:2,turret:true,guardsRaised:false}),ammo=f.weapons.map(w=>w.system.ammunition.value);
 const report=await fire(f,{raised:true});
 assert.deepEqual(f.weapons.map(w=>w.system.ammunition.value),ammo.map(n=>n-1));
 assert.match(report,/2 linked mechanisms started raising with this firing action/);
 assert.equal(f.actuator.system.guardOperation.raised,true);assert.equal(f.popup.system.turretOperation.raised,true);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 await phases(5);
 assert(f.guards.every(g=>g.system.guardRaised===true));assert.equal(f.popup.system.turretRaised,true);
});

test("when only some mechanisms save, they keep moving, the action is used and nothing is fired",async()=>{
 const f=await setup({turret:true,guardsRaised:false}),ammo=f.weapon.system.ammunition.value,original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>original(type,updates.slice(0,1));
 try{await assert.rejects(fire(f,{raised:true}),/^Error: Linked deployment was not confirmed saved\. Review pending mechanisms before trying again\. [^,]+ \(d\d+\) started raising and keeps moving\. Nothing was fired\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 assert.equal([f.actuator.system.guardOperation,f.popup.system.turretOperation].filter(op=>op?.encounter).length,1);
});

test("a link changed while the action was prepared writes nothing",async()=>{
 const f=await setup({guns:2}),before=()=>JSON.stringify({items:f.a.items.filter(i=>i.id!==f.link.id).map(i=>i.toObject()),person:f.p.toObject()}),start=before();
 f.link.system.linkMembers=[f.weapon.id,f.actuator.id];
 // Preparation looks the firing counter up; the link gains a weapon meanwhile.
 beforeLookup(f.payload.tokenUuid,async()=>{f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id,f.actuator.id];});
 await assert.rejects(fire(f),/changed while the action was prepared/);
 assert.equal(before(),start);
});

test("a linked weapon changed while the action was prepared writes nothing",async()=>{
 const f=await setup(),start=state(f);
 beforeLookup(f.payload.tokenUuid,async()=>{f.weapon.system.damage="2d6";});
 await assert.rejects(fire(f),/changed while the action was prepared/);
 f.weapon.system.damage="1d6";assert.equal(state(f),start);
});

// Runs `change` at the nth lookup of `uuid` on the command path. An attack
// looks its firing counter up once per weapon in each preparation pass.
function atLookup(uuid,n,change){let count=0;const hook=async()=>{if(++count===n)await change();else beforeLookup(uuid,hook);};beforeLookup(uuid,hook);}

test("a link that loses its mechanism while the action is prepared writes nothing, even as a weapons-only link",async()=>{
 const f=await setup({guns:2}),start=state(f);
 atLookup(f.payload.tokenUuid,1,()=>{f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];});
 await assert.rejects(fire(f),/no longer joins weapons with mechanisms/);
 f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id,f.actuator.id];assert.equal(state(f),start);
});

test("a weapon link that gains a mechanism while the action is prepared writes nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const start=state(f);
 atLookup(f.payload.tokenUuid,1,()=>{f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id,f.actuator.id];});
  // A plain volley request has no direction for the mechanism it now starts.
 await assert.rejects(fire(f,{raised:undefined}),/Choose raise or lower/);
 f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];assert.equal(state(f),start);
});

test("a first weapon emptied while the second is validated writes nothing",async()=>{
 const f=await setup({guns:2}),ammo=f.weapon.system.ammunition.value,start=state(f);
 // The second weapon's check in the final preparation pass.
 atLookup(f.payload.tokenUuid,4,()=>{f.weapon.system.ammunition.value=0;});
 await assert.rejects(fire(f),/changed while the action was prepared/);
 f.weapon.system.ammunition.value=ammo;assert.equal(state(f),start);
});

test("an ordinary weapon link changed while the action is prepared writes nothing",async()=>{
 const f=await setup({guns:2}),start=state(f);
 f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const unlinked=state(f);
 atLookup(f.payload.tokenUuid,4,()=>{f.weapons[1].system.ammunition.value=0;});
 await assert.rejects(fire(f,{raised:undefined}),/changed while the action was prepared/);
 f.weapons[1].system.ammunition.value=f.weapon.system.ammunition.value;assert.equal(state(f),unlinked);
});

test("a weapon link that gains a mechanism at the first shot's lookup spends nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const start=state(f);
 // Lookups 1-4 are the two preparation passes; the 5th is the first shot's own.
 atLookup(f.payload.tokenUuid,5,()=>{f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id,f.actuator.id];});
 await assert.rejects(fire(f,{raised:undefined}),/Choose raise or lower/);
 f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];assert.equal(state(f),start);
});

test("a weapon emptied while the first shot's dice are rolled spends nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const ammo=f.weapons[1].system.ammunition.value,start=state(f);
 // Dice are only rolled once the action has been admitted.
 const evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;f.weapons[1].system.ammunition.value=0;}return evaluate.call(this);};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: The weapon is empty\.$/);}finally{Roll.prototype.evaluate=evaluate;}
 f.weapons[1].system.ammunition.value=ammo;assert.equal(state(f),start);
});

test("a smart link with a mechanism is refused for that reason",async()=>{
 const f=await setup();f.link.system.kind="smartLink";const start=state(f);
 await assert.rejects(fire(f),/smart mechanism links are unsupported/);
 assert.equal(state(f),start);
});

test("a crew firing action that saves before its write rejects counts as recorded",async()=>{
 const f=await setup(),original=f.p.update.bind(f.p);
 f.p.update=async patch=>{await original(patch);throw new Error("socket closed after the save");};
 try{await recordCrewAction(f.p,saved);}finally{f.p.update=original;}
 assert.equal(f.p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("a mixed link's weapon disabled while the first shot's dice are rolled spends nothing",async()=>{
 const f=await setup({guns:2}),ammo=f.weapons.map(w=>w.system.ammunition.value);
 // Dice are only rolled after the mechanisms have saved.
 const evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;f.weapon.system.durability.value=0;}return evaluate.call(this);};
 try{await assert.rejects(fire(f),/^Error: The weapon is destroyed\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/);}finally{Roll.prototype.evaluate=evaluate;}
 assert.deepEqual(f.weapons.map(w=>w.system.ammunition.value),ammo);
 assert.equal(f.actuator.system.guardOperation.raised,false);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a mixed volley that fails between a shot's weapon and power writes reports what saved",async()=>{
 const f=await setup();Object.assign(f.weapon.system,{kind:"laser",energyCost:2});
 const power=f.a.system.power.value,original=f.a.update.bind(f.a);
 f.a.update=async patch=>{if(Object.hasOwn(patch,"system.power.value"))throw new Error("disconnected");return original(patch);};
 try{await assert.rejects(fire(f),/^Error: disconnected\. Partly saved for Test gun: its weapon record changed; the vehicle's power did not\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/);}finally{f.a.update=original;}
 assert.equal(f.weapon.system.lastFired,`${saved.id}:1`);assert.equal(f.a.system.power.value,power);
});

test("when only some of a deployment link's mechanisms save, they keep moving and the action is used",async()=>{
 const f=await setup({guns:0,turret:true,guardsRaised:false}),original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>original(type,updates.slice(0,1));
 try{await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/^Error: Linked deployment was not confirmed saved\. Review pending mechanisms before trying again\. [^,]+ \(d\d+\) started raising and keeps moving\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 assert.equal([f.actuator.system.guardOperation,f.popup.system.turretOperation].filter(op=>op?.encounter).length,1);
});

test("a fire-and-move request for a link that is no longer mixed writes nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const start=state(f);
 await assert.rejects(fire(f),/no longer joins weapons with mechanisms/);
 assert.equal(state(f),start);
});

test("an aimed target outside the encounter made unsupported while a later dropped weapon is checked starts no mechanism",async()=>{
 const f=await setup({oil:true});
 // A target outside the encounter is not rechecked with its participants.
 saved.participants=saved.participants.filter(uuid=>uuid!==f.b.uuid);const start=state(f);
 // Lookup 4 is the dropped weapon's check in the final preparation pass.
 atLookup(f.payload.tokenUuid,4,()=>{f.b.system.rules={profile:"unknown"};});
 await assert.rejects(fire(f));
 f.b.system.rules=undefined;delete f.b.system.rules;assert.equal(state(f),start);
});

// Foundry's Document#update resolves undefined when a hook cancels the write.
test("a weapon write cancelled by a hook fires nothing and says so",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const ammo=f.weapons.map(w=>w.system.ammunition.value),original=f.weapon.update.bind(f.weapon);
 f.weapon.update=async()=>undefined;
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: Mixed link car, Test gun: the weapon update was cancelled, so this shot was not fired\. This firing action is used\.$/);}finally{f.weapon.update=original;}
 assert.deepEqual(f.weapons.map(w=>w.system.ammunition.value),ammo);assert.equal(saved.pending.length,0,"no damage queued");assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a laser's power write cancelled by a hook queues no damage and says what saved",async()=>{
 const f=await setup();Object.assign(f.weapon.system,{kind:"laser",energyCost:2});
 const power=f.a.system.power.value,original=f.a.update.bind(f.a);
 f.a.update=async patch=>Object.hasOwn(patch,"system.power.value")?undefined:original(patch);
 try{await assert.rejects(fire(f),/^Error: Mixed link car, Test gun: the vehicle's power update was cancelled after the weapon was marked fired, so this shot was not fired\. Partly saved for Test gun: its weapon record changed; the vehicle's power did not\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/);}finally{f.a.update=original;}
 assert.equal(f.a.system.power.value,power);assert.equal(saved.pending.length,0,"no damage queued");
});


test("a dropped weapon whose write is cancelled after its field is placed says so",async()=>{
 const f=await setup({oil:true}),ammo=f.dropper.system.ammunition.value,original=f.dropper.update.bind(f.dropper);f.dropper.update=async()=>undefined;
 try{await assert.rejects(fire(f),/Mixed link car, Oil dispenser: the weapon update was cancelled after its field was placed, so its ammunition was not spent; check the field and the weapon\. Fired before this: .+ The 1 linked mechanism started lowering/s);}finally{f.dropper.update=original;}
 assert.equal(f.dropper.system.ammunition.value,ammo);
});

test("an ordinary volley that fails after its first shot uses the firing action and keeps that shot's result",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const second=f.weapons[1],original=second.update.bind(second);second.update=async()=>undefined;
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: Mixed link car, Test gun: the weapon update was cancelled, so this shot was not fired\. Fired before this: .+\. This firing action is used\.$/s);}finally{second.update=original;}
 assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 await assert.rejects(command("attack",f.a,{...f.payload,raised:undefined,itemId:second.id,single:true}),/already/i);
});

test("a dropped weapon whose field creation is cancelled spends nothing for it",async()=>{
 const f=await setup({oil:true}),ammo=f.dropper.system.ammunition.value,drawings=scene.drawings.length,original=scene.createEmbeddedDocuments;
 scene.createEmbeddedDocuments=async(type,...rest)=>type==="Drawing"?[]:original(type,...rest);
 try{await assert.rejects(fire(f),/Mixed link car, Oil dispenser: the field's creation was cancelled, so nothing was dropped\./);}finally{scene.createEmbeddedDocuments=original;}
 assert.equal(f.dropper.system.ammunition.value,ammo);assert.equal(scene.drawings.length,drawings);
});

test("a dropped weapon whose write fails after its field is placed names the placed field",async()=>{
 const f=await setup({oil:true}),original=f.dropper.update.bind(f.dropper);f.dropper.update=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/Mixed link car, Oil dispenser: the field was placed, but the weapon update failed \(disconnected\); check the field and the weapon\./);}finally{f.dropper.update=original;}
});

test("an aimed target token deleted while a later dropped weapon is checked starts no mechanism",async()=>{
 const f=await setup({oil:true}),start=state(f),target=foundry.utils.fromUuidSync(f.payload.targetUuid);
 // Lookup 4 is the dropped weapon's check in the final preparation pass.
 atLookup(f.payload.tokenUuid,4,()=>scene.deleteEmbeddedDocuments("Token",[target.id]));
 await assert.rejects(fire(f),/targets changed while the action was prepared|Target another vehicle or participating pedestrian/);
 assert.equal(state(f),start);
});

test("an ordinary volley whose first dropped weapon places its field but isn't spent uses the firing action",async()=>{
 const f=await setup({oil:true});f.link.system.linkMembers=[f.dropper.id,f.weapon.id];
 const drawings=scene.drawings.length,original=f.dropper.update.bind(f.dropper);f.dropper.update=async()=>undefined;
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: Mixed link car, Oil dispenser: the weapon update was cancelled after its field was placed, so its ammunition was not spent; check the field and the weapon\. This firing action is used\.$/);}finally{f.dropper.update=original;}
 assert.equal(scene.drawings.length,drawings+1,"the field stays");assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a volley whose crew firing action is cancelled fires nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const ammo=f.weapons.map(w=>w.system.ammunition.value),original=f.p.update.bind(f.p);f.p.update=async()=>undefined;
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: The crew firing action was cancelled; nothing was fired\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.weapons.map(w=>w.system.ammunition.value),ammo);assert.equal(saved.pending.length,0);
});

test("a target Token deleted while the first shot's dice are rolled spends nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const start=state(f),target=foundry.utils.fromUuidSync(f.payload.targetUuid),evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;await scene.deleteEmbeddedDocuments("Token",[target.id]);}return evaluate.call(this);};
 try{await assert.rejects(fire(f,{raised:undefined}),/targets changed while the action was prepared|Target another vehicle or participating pedestrian/);}finally{Roll.prototype.evaluate=evaluate;}
 assert.equal(state(f),start);
});

test("a target Token given another actor while the first shot's dice are rolled spends nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const other=vehicle("Mixed link stand-in",driver("Stand-in pilot"));game.actors.push(other);
 const start=state(f),target=foundry.utils.fromUuidSync(f.payload.targetUuid),evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;target.actor=other;}return evaluate.call(this);};
 try{await assert.rejects(fire(f,{raised:undefined}),/targets changed while the action was prepared|Target another vehicle or participating pedestrian/);}finally{Roll.prototype.evaluate=evaluate;target.actor=f.b;}
 assert.equal(state(f),start);
});

test("a weapon write that saves and then rejects still uses the firing action",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const original=f.weapon.update.bind(f.weapon);f.weapon.update=async patch=>{await original(patch);throw new Error("disconnected after saving");};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: disconnected after saving\. Partly saved for Test gun: its weapon record changed; the vehicle's power did not\. This firing action is used\.$/);}finally{f.weapon.update=original;}
 assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a mechanism operation a hook changes while saving it counts as started",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);f.actuator.system.guardOperation={...f.actuator.system.guardOperation,at:6};return result;};
 try{await assert.rejects(fire(f),/^Error: Linked deployment was not confirmed saved\. Review pending mechanisms before trying again\. Paired shroud actuators \(d\d+\) started lowering and keeps moving\. Nothing was fired\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a target Token given another actor while the mechanisms save fires no shot at it",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,target=foundry.utils.fromUuidSync(f.payload.targetUuid);
 const other=vehicle("Mixed link stand-in",driver("Stand-in pilot"));game.actors.push(other);
 const original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(...args)=>{const result=await original(...args);target.actor=other;return result;};
 try{await assert.rejects(fire(f),/^Error: This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;target.actor=f.b;}
 assert.equal(f.weapon.system.ammunition.value,ammo);
});

test("a partly saved batch reports each started mechanism's saved direction",async()=>{
 const f=await setup({turret:true,guardsRaised:false}),original=f.a.updateEmbeddedDocuments.bind(f.a);
 // The first operation saves reversed by a hook; the second doesn't save.
 f.a.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates.slice(0,1));const item=f.a.items.get(updates[0]._id),field=Object.keys(updates[0]).find(key=>key!=="_id").slice("system.".length);item.system[field]={...item.system[field],raised:false};return result;};
 try{await assert.rejects(fire(f,{raised:true}),/ \(d\d+\) started lowering and keeps moving\. Nothing was fired\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
});

test("a partly saved batch with a cleared operation doesn't report it as moving",async()=>{
 const f=await setup({turret:true,guardsRaised:false}),original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);const item=f.a.items.get(updates[0]._id),field=Object.keys(updates[0]).find(key=>key!=="_id").slice("system.".length);item.system[field]={stale:true};return result;};
 try{await assert.rejects(fire(f,{raised:true}),/ \(d\d+\) saved an operation that isn't moving; check it; .+ \(d\d+\) started raising and keeps moving\. Nothing was fired\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
});

test("a later shot whose target Token gets another actor during its dice fires nothing at it",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const other=vehicle("Mixed link stand-in",driver("Stand-in pilot"));game.actors.push(other);
 const ammo=f.weapons[1].system.ammunition.value,target=foundry.utils.fromUuidSync(f.payload.targetUuid),evaluate=Roll.prototype.evaluate;
 // The first shot rolls to hit and for damage; the third roll is the second shot's.
 let rolls=0;Roll.prototype.evaluate=async function(){if(++rolls===3)target.actor=other;return evaluate.call(this);};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again\. Fired before this: .+ This firing action is used\.$/s);}finally{Roll.prototype.evaluate=evaluate;target.actor=f.b;}
 assert.equal(f.weapons[1].system.ammunition.value,ammo);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a field that saves before its creation rejects leaves the firing action used",async()=>{
 const f=await setup({oil:true});f.link.system.linkMembers=[f.dropper.id,f.weapon.id];
 const ammo=f.dropper.system.ammunition.value,drawings=scene.drawings.length,original=scene.createEmbeddedDocuments;
 scene.createEmbeddedDocuments=async(type,...rest)=>{const result=await original(type,...rest);if(type==="Drawing")throw new Error("disconnected after saving");return result;};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: Mixed link car, Oil dispenser: the field's creation reported an error \(disconnected after saving\); it may have been placed, so check the scene\. Its ammunition was not spent\. This firing action is used\.$/);}finally{scene.createEmbeddedDocuments=original;}
 assert.equal(scene.drawings.length,drawings+1);assert.equal(f.dropper.system.ammunition.value,ammo);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a weapon write a hook strips of its expenditure fires nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const ammo=f.weapon.system.ammunition.value,original=f.weapon.update.bind(f.weapon);
 f.weapon.update=async patch=>original({"system.lastTarget":patch["system.lastTarget"]});
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: Mixed link car, Test gun: the weapon update didn't save as written, so this shot was not fired; check the weapon\. Partly saved for Test gun: its weapon record changed; the vehicle's power did not\. This firing action is used\.$/);}finally{f.weapon.update=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.equal(saved.pending.length,0,"no damage queued");
});

test("a target Token given another actor during the weapon write queues no damage at it",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const other=vehicle("Mixed link stand-in",driver("Stand-in pilot"));game.actors.push(other);
 const target=foundry.utils.fromUuidSync(f.payload.targetUuid),original=f.weapon.update.bind(f.weapon);
 f.weapon.update=async patch=>{const result=await original(patch);target.actor=other;return result;};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again\. Partly saved for Test gun: its weapon record changed; the vehicle's power did not\. This firing action is used\.$/);}finally{f.weapon.update=original;target.actor=f.b;}
 assert.equal(saved.pending.length,0,"no damage queued");assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("a batch that saves only operations that aren't moving says none is moving",async()=>{
 const f=await setup(),original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);f.actuator.system.guardOperation={encounter:saved.id,raised:false};return result;};
 try{await assert.rejects(fire(f),/^Error: Linked deployment was not confirmed saved\. Review pending mechanisms before trying again\. Paired shroud actuators \(d\d+\) saved an operation that isn't moving; check it\. Nothing was fired\. This firing action is used\.$/);}finally{f.a.updateEmbeddedDocuments=original;}
});

test("a mechanism started during the crew stamp's save is not overwritten",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.p.update.bind(f.p),moving={encounter:saved.id,at:9,raised:true};
 f.p.update=async patch=>{const result=await original(patch);f.actuator.system.guardOperation=structuredClone(moving);return result;};
 try{await assert.rejects(fire(f),/^Error: A linked mechanism is already moving\. Nothing was fired\. This firing action is used\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation,moving);assert.equal(f.weapon.system.ammunition.value,ammo);
});

test("a deployment link's mechanism started during the crew stamp's save is not overwritten",async()=>{
 const f=await setup({guns:0,turret:true,guardsRaised:false}),original=f.p.update.bind(f.p),moving={encounter:saved.id,at:9,raised:false};
 f.p.update=async patch=>{const result=await original(patch);f.actuator.system.guardOperation=structuredClone(moving);return result;};
 try{await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/^Error: A linked mechanism is already moving\. This firing action is used\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation,moving);assert.deepEqual(f.popup.system.turretOperation??{},{});
});

test("a later target lost while a dropped weapon is about to fire first spends nothing",async()=>{
 const f=await setup({oil:true});f.link.system.linkMembers=[f.dropper.id,f.weapon.id];
 const start=state(f),drawings=scene.drawings.length,target=foundry.utils.fromUuidSync(f.payload.targetUuid);
 // Lookups 1-4 are the two preparation passes; the 5th is the drop's own.
 atLookup(f.payload.tokenUuid,5,()=>scene.deleteEmbeddedDocuments("Token",[target.id]));
 await assert.rejects(fire(f,{raised:undefined}),/targets changed while the action was prepared|Target another vehicle or participating pedestrian/);
 assert.equal(scene.drawings.length,drawings);
 const {target:_,...now}=JSON.parse(state(f)),{target:__,...before}=JSON.parse(start);assert.deepEqual(now,before);
});

test("a later weapon destroyed during its own dice doesn't fire",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const ammo=f.weapons[1].system.ammunition.value,evaluate=Roll.prototype.evaluate;
 let rolls=0;Roll.prototype.evaluate=async function(){if(++rolls===3)f.weapons[1].system.durability.value=0;return evaluate.call(this);};
 try{await assert.rejects(fire(f,{raised:undefined}),/^Error: The weapon is destroyed\. Fired before this: .+ This firing action is used\.$/s);}finally{Roll.prototype.evaluate=evaluate;}
 assert.equal(f.weapons[1].system.ammunition.value,ammo);
});

test("a target made unsupported during the weapon write gets no damage",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];
 const original=f.weapon.update.bind(f.weapon);f.weapon.update=async patch=>{const result=await original(patch);f.b.system.rules={profile:"unknown"};return result;};
 try{await assert.rejects(fire(f,{raised:undefined}),/This firing action is used\.$/);}finally{f.weapon.update=original;delete f.b.system.rules;}
 assert.equal(saved.pending.length,0,"no damage queued");
});

test("a saved operation read back with its keys in another order counts as started",async()=>{
 const f=await setup(),plan={updates:[{_id:f.actuator.id,"system.guardOperation":{encounter:saved.id,at:5,raised:false}}]},original=f.a.updateEmbeddedDocuments.bind(f.a);
 f.a.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);f.actuator.system.guardOperation={raised:false,at:5,encounter:saved.id};return result;};
 try{await startLinkedMechanisms(f.a,plan);}finally{f.a.updateEmbeddedDocuments=original;}
});

test("a volley that fails on a later weapon keeps the earlier shot's result in its message",async()=>{
 const f=await setup({guns:2}),original=f.weapons[1].update.bind(f.weapons[1]);
 f.weapons[1].update=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/^Error: disconnected\. Fired before this: .+\. The 1 linked mechanism started lowering before this and keep moving; this firing action is used\.$/s);}finally{f.weapons[1].update=original;}
});

// Every input the volley's preparation reads, changed during the crew stamp's
// save or during a later shot's dice: the same preparation runs again at each
// await boundary, so each change is refused before anything more is written.
const preparedInputs=[
 ["the target moves out of the firing arc",{change:(f,target)=>{target.y=800;}}],
 ["the target moves to another range",{change:(f,target)=>{target.y=100;}}],
 ["the target Token gets another actor",{change:(f,target)=>{const other=vehicle("Prepared input stand-in",driver("Stand-in"));game.actors.push(other);target.actor=other;}}],
 ["the target's record becomes unsupported",{change:f=>{f.b.system.rules={schemaVersion:99};}}],
 ["the sidecar carrying a mechanism detaches",{moments:["crew"],before:f=>{f.a.system.design.sidecar=true;f.a.system.sidecar={attached:true,side:"right"};f.actuator.system.onSidecar=true;},change:f=>{f.a.system.sidecar.attached=false;}}],
 ["the link loses the later weapon",{change:f=>{f.link.system.linkMembers=f.link.system.linkMembers.filter(id=>id!==f.weapons[1].id);}}],
 ["the later rocket pod loses rockets",{before:f=>Object.assign(f.weapons[1].system,{rocketPod:true,rockets:4}),change:f=>{f.weapons[1].system.rockets=2;}}],
 ["the later weapon is destroyed",{change:f=>{f.weapons[1].system.durability.value=0;}}],
 ["the later laser loses its power",{before:f=>Object.assign(f.weapons[1].system,{kind:"laser",energyCost:2}),change:f=>{f.a.system.power.value=1;}}],
 ["a mechanism's operation changes",{change:(f,target,moment)=>{f.actuator.system.guardOperation=moment==="crew"?{encounter:saved.id,at:9,raised:true}:{};}}]
];
for(const [name,{moments=["crew","dice"],before,change}] of preparedInputs)for(const moment of moments)test(`${name} during ${moment==="crew"?"the crew stamp's save":"a later shot's dice"} is refused`,async()=>{
 const f=await setup({guns:2});before?.(f);
 const target=foundry.utils.fromUuidSync(f.payload.targetUuid),later=()=>({lastFired:f.weapons[1].system.lastFired,ammunition:f.weapons[1].system.ammunition.value});
 const unfired=later(),original=f.p.update.bind(f.p),evaluate=Roll.prototype.evaluate;let attacks=0;
 if(moment==="crew")f.p.update=async patch=>{const result=await original(patch);change(f,target,moment);return result;};
 else Roll.prototype.evaluate=async function(){if(this.formula==="2d6"&&++attacks===2)change(f,target,moment);return evaluate.call(this);};
 try{await assert.rejects(fire(f),moment==="crew"?/Nothing was fired\. This firing action is used\.$/:/Fired before this: .+ keep moving; this firing action is used\.$/s);}
 finally{f.p.update=original;Roll.prototype.evaluate=evaluate;}
 assert.equal(f.p.system.lastFired,`${saved.id}:1`,"the firing action is used");
 assert.deepEqual(later(),unfired,"the later weapon didn't fire");
 if(moment==="crew"){assert.equal(f.weapon.system.lastFired,"","nothing fired");assert.equal(saved.pending.length,0);}
});

test("a deployment link whose sidecar detaches during the crew stamp's save starts nothing",async()=>{
 const f=await setup({guns:0,turret:true,guardsRaised:false}),original=f.p.update.bind(f.p);
 f.a.system.design.sidecar=true;f.a.system.sidecar={attached:true,side:"right"};f.actuator.system.onSidecar=true;
 f.p.update=async patch=>{const result=await original(patch);f.a.system.sidecar.attached=false;return result;};
 try{await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/^Error: Equipment on a detached sidecar cannot be deployed\. This firing action is used\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation??{},{});assert.deepEqual(f.popup.system.turretOperation??{},{});
});
