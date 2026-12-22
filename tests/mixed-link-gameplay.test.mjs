// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 57: a mixed link fires its weapons and starts its mechanisms (p. 58) in one firing action.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay,beforeLookup,RegionDocument} from "./support/gameplay-fixture.mjs";
import {startLinkedMechanisms,recordCrewAction} from "../module/services/linked-deployments.mjs";
import {keyData} from "../module/services/gameplay.mjs";
import {mutateEncounter} from "../module/services/encounter-store.mjs";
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
 // A mechanism with an unsupported record refuses it: the vehicle check covers its items.
 f.weapon.system.ammunition.value=5;f.actuator.system.guardOperation={};f.actuator.system.rules={schemaVersion:99};before=state(f);
 await assert.rejects(fire(f),/Unsupported saved schema version/);assert.equal(state(f),before);
});

test("a mixed link's mechanisms move only when the link is fired",async()=>{
 const f=await setup(),before=state(f);
 await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:false}),/also fires weapons/);
 assert.equal(state(f),before);
});

test("a crew firing action that doesn't save starts no mechanism and fires nothing",async()=>{
 const f=await setup(),ammo=f.weapon.system.ammunition.value,original=f.p.update.bind(f.p);
 f.p.update=async patch=>"system.lastFired" in patch?f.p:original(patch);
 try{await assert.rejects(fire(f),/^Error: The crew firing action was not confirmed saved; nothing was fired.$/);}finally{f.p.update=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.deepEqual(f.actuator.system.guardOperation,{});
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

// Runs `change` at the nth lookup of `uuid` (once to prepare, then once per shot).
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
 // The second weapon's own lookup, before its dice.
 atLookup(f.payload.tokenUuid,4,()=>{f.weapon.system.ammunition.value=0;});
 await assert.rejects(fire(f),/changed while the action was prepared/);
 f.weapon.system.ammunition.value=ammo;assert.equal(state(f),start);
});

test("an ordinary weapon link changed while the action is prepared writes nothing",async()=>{
 const f=await setup({guns:2}),start=state(f);
 f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const unlinked=state(f);
  atLookup(f.payload.tokenUuid,4,()=>{f.weapons[1].system.ammunition.value=0;});
 await assert.rejects(fire(f,{raised:undefined}),/^Error: The weapon is empty\.$/);
 f.weapons[1].system.ammunition.value=f.weapon.system.ammunition.value;assert.equal(state(f),unlinked);
});

test("a weapon link that gains a mechanism at the first shot's lookup spends nothing",async()=>{
 const f=await setup({guns:2});f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id];const start=state(f);
 // Lookups 1-2 are the two preparation passes; the 3rd is the first shot's own.
 atLookup(f.payload.tokenUuid,3,()=>{f.link.system.linkMembers=[f.weapon.id,f.weapons[1].id,f.actuator.id];});
 await assert.rejects(fire(f,{raised:undefined}),/changed while the action was prepared/);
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
 // The first shot's dice are rolled before anything is written.
 const evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;f.weapon.system.durability.value=0;}return evaluate.call(this);};
 try{await assert.rejects(fire(f),/^Error: This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again\.$/);}finally{Roll.prototype.evaluate=evaluate;}
 // Every die is rolled before anything is written: nothing was.
 assert.deepEqual(f.weapons.map(w=>w.system.ammunition.value),ammo);
 assert.deepEqual(f.actuator.system.guardOperation??{},{});assert.equal(f.p.system.lastFired,"");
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
 // Lookup 4 is the dropped weapon's own lookup, before its dice.
 atLookup(f.payload.tokenUuid,4,()=>{f.b.system.rules={profile:"unknown"};});
 await assert.rejects(fire(f));
 f.b.system.rules=undefined;delete f.b.system.rules;assert.equal(state(f),start);
});


test("an aimed target token deleted while a later dropped weapon is checked starts no mechanism",async()=>{
 const f=await setup({oil:true}),start=state(f),target=foundry.utils.fromUuidSync(f.payload.targetUuid);
 // Lookup 4 is the dropped weapon's own lookup, before its dice.
 atLookup(f.payload.tokenUuid,4,()=>scene.deleteEmbeddedDocuments("Token",[target.id]));
 await assert.rejects(fire(f),/targets changed while the action was prepared|Target another vehicle or participating pedestrian/);
 assert.equal(state(f),start);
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

test("a deployment link's mechanism started during the crew stamp's save is not overwritten",async()=>{
 const f=await setup({guns:0,turret:true,guardsRaised:false}),original=f.p.update.bind(f.p),moving={encounter:saved.id,at:9,raised:false};
 f.p.update=async patch=>{const result=await original(patch);f.actuator.system.guardOperation=structuredClone(moving);return result;};
 try{await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/^Error: A linked mechanism is already moving; no mechanism was started\. This firing action is used\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation,moving);assert.deepEqual(f.popup.system.turretOperation??{},{});
});

// An input changed during the dice (nothing written) or the crew stamp (only the stamp) is refused.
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
 ["a burst bystander moves out of the radius",{moments:["crew"],before:f=>{Object.assign(f.weapons[1].system,{burst:true,burstRadius:5});const q=driver("Burst bystander");q.system.pedestrian={pace:"stationary"};game.actors.push(q);saved.participants.push(q.uuid);f.bystander=token(q,50,150,0);},change:f=>{f.bystander.y=4000;}}],
 ["a burst bystander's Token gets another pedestrian",{moments:["crew"],before:f=>{preparedInputs[preparedInputs.findIndex(([n])=>n.includes("out of the radius"))][1].before(f);const o=driver("Other bystander");o.system.pedestrian={pace:"stationary"};game.actors.push(o);saved.participants.push(o.uuid);f.other=o;},change:f=>{f.bystander.actor=f.other;}}],
 ["a mechanism's operation changes",{change:f=>{f.actuator.system.guardOperation={encounter:saved.id,at:9,raised:true};}}]
];
for(const [name,{moments=["crew","dice"],before,change}] of preparedInputs)for(const moment of moments)test(`${name} during ${moment==="crew"?"the crew stamp's save":"the dice"} is refused`,async()=>{
 const f=await setup({guns:2});before?.(f);
 const target=foundry.utils.fromUuidSync(f.payload.targetUuid),items=()=>JSON.stringify(f.a.items.filter(item=>item.id!==f.actuator.id).map(item=>item.toObject().system));
 const start=items(),operation=structuredClone(f.actuator.system.guardOperation??{}),original=f.p.update.bind(f.p),evaluate=Roll.prototype.evaluate;let attacks=0;
 if(moment==="crew")f.p.update=async patch=>{const result=await original(patch);change(f,target,moment);return result;};
 else Roll.prototype.evaluate=async function(){if(this.formula==="2d6"&&++attacks===2)change(f,target,moment);return evaluate.call(this);};
 try{await assert.rejects(fire(f),moment==="crew"?/Nothing was fired and no mechanism was started; this firing action is used\.$/:error=>!/firing action is used/.test(error.message));}
 finally{f.p.update=original;Roll.prototype.evaluate=evaluate;}
 assert.equal(f.p.system.lastFired,moment==="crew"?`${saved.id}:1`:"");
 assert.equal(f.weapon.system.lastFired,"");assert.equal(f.weapons[1].system.lastFired,"");assert.equal(saved.pending.length,0);
 if(name!=="a mechanism's operation changes")assert.deepEqual(f.actuator.system.guardOperation??{},operation,"no mechanism started");
 if(!/rocket|destroyed|link loses|laser/.test(name))assert.equal(items(),start);
});

test("a deployment link whose sidecar detaches during the crew stamp's save starts nothing",async()=>{
 const f=await setup({guns:0,turret:true,guardsRaised:false}),original=f.p.update.bind(f.p);
 f.a.system.design.sidecar=true;f.a.system.sidecar={attached:true,side:"right"};f.actuator.system.onSidecar=true;
 f.p.update=async patch=>{const result=await original(patch);f.a.system.sidecar.attached=false;return result;};
 try{await assert.rejects(command("deployEquipmentLink",f.a,{itemId:f.link.id,person:f.p.id,raised:true}),/^Error: Equipment on a detached sidecar cannot be deployed; no mechanism was started\. This firing action is used\.$/);}finally{f.p.update=original;}
 assert.deepEqual(f.actuator.system.guardOperation??{},{});assert.deepEqual(f.popup.system.turretOperation??{},{});
});

// The volley commits in one vehicle update.
for(const failure of ["cancelled","throws"])test(`a vehicle commit that is ${failure==="cancelled"?"cancelled by a hook":"rejected by the server"} writes nothing and queues no damage`,async()=>{
 const f=await setup({guns:2}),original=f.a.update.bind(f.a),items=JSON.stringify(f.a.items.map(item=>item.toObject().system));
 f.a.update=async(patch,...rest)=>{if(!patch.items)return original(patch,...rest);if(failure==="throws")throw new Error("disconnected");return undefined;};
 try{await assert.rejects(fire(f),failure==="cancelled"?/^Error: Mixed link car: the vehicle update was cancelled\. Nothing was fired and no mechanism was started; this firing action is used\.$/:/^Error: Mixed link car: the vehicle update failed \(disconnected\)\. Nothing was fired and no mechanism was started; this firing action is used\.$/);}finally{f.a.update=original;}
 assert.equal(JSON.stringify(f.a.items.map(item=>item.toObject().system)),items);assert.equal(saved.pending.length,0);
 // The crew stamp is its own record, written first.
 assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

// A rejected update that read back saved is followed through.
test("a vehicle commit that saves and then rejects queues its damage",async()=>{
 const f=await setup(),original=f.a.update.bind(f.a),ammo=f.weapon.system.ammunition.value;
 f.a.update=async(patch,...rest)=>{const result=await original(patch,...rest);if(patch.items)throw new Error("disconnected");return result;};
 try{assert.match(await fire(f),/linked mechanism/);}finally{f.a.update=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo-1);assert.equal(saved.pending.length,1);
});

test("a vehicle commit whose save adds a default field to an operation reads as saved",async()=>{
 const f=await setup(),original=f.a.update.bind(f.a);
 f.a.update=async(patch,...rest)=>{const result=await original(patch,...rest);if(patch.items)f.actuator.system.guardOperation.source="default";return result;};
 try{assert.match(await fire(f),/linked mechanism/);}finally{f.a.update=original;}
 assert.equal(saved.pending.length,1);
});

// Recovery lists only what landed: the damage of the weapons that fired.
for(const stripped of ["weapon","mechanism","lastTarget"])test(`a vehicle commit a hook saves without its ${stripped} queues nothing and lists what landed`,async()=>{
 const f=await setup({guns:2}),original=f.a.update.bind(f.a),gone=stripped==="mechanism"?f.actuator.id:f.weapon.id;
 const strip=items=>stripped==="lastTarget"?items.map(item=>item._id===gone?{...item,system:(({lastTarget,...rest})=>rest)(item.system)}:item):items.filter(item=>item._id!==gone);
 f.a.update=async(patch,...rest)=>original(patch.items?{...patch,items:strip(patch.items)}:patch,...rest);
 let message;try{await fire(f).catch(error=>{message=error.message;});}finally{f.a.update=original;}
 if(stripped==="lastTarget")assert.match(message,/saved only in part; check its weapons and mechanisms; set by hand: Test gun system\.lastTarget; damage not queued, apply it by hand: \d+ to Mixed link target \(front, dice \d\), \d+ to/);
 else assert.match(message,stripped==="weapon"?/saved only in part; check its weapons and mechanisms; did not fire: Test gun; damage not queued, apply it by hand: \d+ to Mixed link target \(front, dice \d\)\.?$/:new RegExp(`; not started: ${f.actuator.name}; damage not queued, apply it by hand: \\d+ to Mixed link target \\(front, dice \\d\\), \\d+ to`));
 assert.equal(saved.pending.length,0);
});

test("a successful volley writes every weapon, the power and the mechanisms in one vehicle update",async()=>{
 const f=await setup({guns:2});Object.assign(f.weapons[1].system,{kind:"laser",energyCost:2});
 const original=f.a.update.bind(f.a),commits=[],power=f.a.system.power.value,ammo=f.weapon.system.ammunition.value;
 f.a.update=async(patch,...rest)=>{if(patch.items)commits.push(patch);return original(patch,...rest);};
 for(const item of f.a.items)item.update=async()=>{throw new Error("an item was written on its own");};
 await fire(f);f.a.update=original;
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].items.map(item=>item._id).sort(),[f.weapon.id,f.weapons[1].id,f.actuator.id].sort());
 assert.equal(commits[0]["system.power.value"],power-2);assert.equal(f.a.system.power.value,power-2);
 assert.equal(f.weapon.system.ammunition.value,ammo-1);assert.equal(f.weapons[1].system.lastFired,`${saved.id}:1`);
 assert.deepEqual(f.actuator.system.guardOperation,{encounter:saved.id,at:5,raised:false});
});

for(const saves of [false,true])test(`a field whose creation ${saves?"saves and then rejects counts as placed":"rejects is reported for the GM to place"}`,async()=>{
 const f=await setup({oil:true}),original=scene.createEmbeddedDocuments,ammo=f.dropper.system.ammunition.value,drawings=scene.drawings.length;
 // A rejection that isn't an Error is reported as text; the commit stands.
 scene.createEmbeddedDocuments=async(type,...rest)=>{if(type==="Drawing"){if(saves)await original(type,...rest);throw "disconnected";}return original(type,...rest);};
 try{if(saves){assert.doesNotMatch(await fire(f),/not placed|by hand/);assert.equal(scene.drawings.length,drawings+1);}else await assert.rejects(fire(f),/could not place .+ field.+Saved, but not completed: place the oil field at \([\d.-]+, [\d.-]+\) by hand \(disconnected\)\.$/);}finally{scene.createEmbeddedDocuments=original;}
 // The vehicle-side effects landed together.
 assert.equal(f.dropper.system.ammunition.value,ammo-1);assert.equal(f.actuator.system.guardOperation.raised,false);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});

test("damage that can't be queued after the commit is reported for the GM to apply, part, dice and fire included",async()=>{
 const f=await setup();Object.assign(f.weapon.system,{damage:"2d6",fireModifier:2,burnDuration:3});f.payload={...f.payload,targetType:"tire",tire:0};const original=game.settings.set,ammo=f.weapon.system.ammunition.value;
 game.settings.set=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/\d+ damage not queued\. .*Saved, but not completed: the damage was not queued \(disconnected\); apply it by hand: \d+ to Mixed link target \(tire 1, dice \d, \d, fire modifier 2, burn duration 3\)\.$/);}finally{game.settings.set=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo-1);assert.equal(saved.pending.length,0);
});

// Scheduled fire is planned again after its dice, with no await before the commit.
const AUTOMATIC_REFUSALS={destroyed:/it or its vehicle can no longer fire automatically/,moved:/its weapon or target changed while its dice were rolled/,deleted:/its firing Token is no longer on the scene/,wrecked:/it or its vehicle can no longer fire automatically/,speed:/the vehicle's speed no longer drops this phase/,unsupported:/Unsupported saved schema version; preserve\/export this record before conversion/,phase:/the encounter moved on/,shooter:/the encounter moved on/,target:/the encounter moved on/};
for(const change of Object.keys(AUTOMATIC_REFUSALS))test(`an automatic ${change==="speed"?"drop whose vehicle speeds up during its water port roll":`shot whose ${{destroyed:"weapon is destroyed",moved:"target moves away",deleted:"firing Token is deleted",wrecked:"vehicle is destroyed",unsupported:"nonparticipant target's record becomes unsupported",phase:"encounter's phase advances",shooter:"vehicle leaves the encounter",target:"target leaves the encounter"}[change]} during its dice`} spends nothing`,async()=>{
 const p=driver("Automatic gunner"),q=driver("Automatic target pilot"),a=vehicle("Automatic car",p),b=vehicle("Automatic target",q);game.actors.push(p,q,a,b);
 let weapon=await gun(a);
 if(change==="speed"){weapon.system.automatic=false;await command("preset",a,{preset:"oil"});weapon=a.items.at(-1);
  // A port roll is made for a drop in water: the change lands during it.
  const creek=new RegionDocument();Object.assign(creek,{name:"Creek",documentName:"Region"});Object.assign(creek.source,{name:"Creek",shapes:[{type:"rectangle",x:0,y:300,width:100,height:300,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:1}}}});scene.regions.push(creek);}
 weapon.system.automatic=true;const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;await command("start");
 if(change==="unsupported")saved.participants=saved.participants.filter(uuid=>uuid!==b.uuid);
 // Losing the encounter stops the phase: a later weapon and the traces are untouched.
 let later;if(change==="phase"){await gun(a);later=a.items.at(-1);later.system.automatic=true;a.system.turnState.trace=[{x:1,y:2}];}
 const ammo=weapon.system.ammunition.value,evaluate=Roll.prototype.evaluate;let changed=false;
 Roll.prototype.evaluate=async function(){if(!changed){changed=true;({destroyed:()=>{weapon.system.durability.value=0;},moved:()=>{target.x=800;},deleted:()=>{scene.tokens.splice(scene.tokens.indexOf(source),1);},wrecked:()=>{a.system.destroyed=true;},unsupported:()=>{b.system.rules={schemaVersion:99};},phase:()=>{saved.phase=6;},shooter:()=>{saved.participants=saved.participants.filter(uuid=>uuid!==a.uuid);},target:()=>{saved.participants=saved.participants.filter(uuid=>uuid!==b.uuid);},speed:()=>{a.system.speed=10;}})[change]();}return evaluate.call(this);};
 let report;try{saved.phase=5;report=await command("next").catch(error=>error.message);}finally{Roll.prototype.evaluate=evaluate;}
 assert.ok(changed,"the dice were rolled");
 assert.match(report,new RegExp(`Automatic car, ${weapon.name}: automatic fire (not resolved|stopped); ${AUTOMATIC_REFUSALS[change].source}; nothing was spent([.;]|$)`));
 assert.equal(weapon.system.ammunition.value,ammo);assert.ok(!weapon.system.lastFired);
 assert.ok(!saved.pending.some(hit=>hit.actorUuid===b.uuid),"no damage queued");
 if(later){assert.equal(later.system.ammunition.value,20);assert.deepEqual(a.system.turnState.trace,[{x:1,y:2}]);}
});

// Routing is planned: a trike's exposed turret added during the crew stamp is refused.
test("a trike target that gains an exposed turret during the crew stamp's save is refused",async()=>{
 const f=await setup();f.b.system.design.body="trikeLight";const original=f.p.update.bind(f.p),ammo=f.weapon.system.ammunition.value;
 f.p.update=async patch=>{const result=await original(patch);await f.b.createEmbeddedDocuments("Item",[{name:"Target turret",type:"component",system:{kind:"turret",location:"body"}}]);return result;};
 try{await assert.rejects(fire(f,{side:"top"}),/^Error: This link, its weapons, mechanisms or targets changed while the action was prepared; refresh and try again\. Nothing was fired and no mechanism was started; this firing action is used\.$/);}finally{f.p.update=original;}
 assert.equal(f.weapon.system.ammunition.value,ammo);assert.equal(saved.pending.length,0);
});

test("damage whose queue save lands before rejecting counts as queued, never handed to the GM twice",async()=>{
 const f=await setup(),original=game.settings.set;
 game.settings.set=async function(...args){await original.apply(this,args);throw new Error("disconnected");};
 try{assert.doesNotMatch(await fire(f),/by hand|not queued/);}finally{game.settings.set=original;}
 assert.equal(saved.pending.length,1);
});

test("a rocket pod's damage that can't be queued keeps its control grouping in the GM's instructions",async()=>{
 const f=await setup();Object.assign(f.weapon.system,{rocketPod:true,rockets:2});const original=game.settings.set;
 game.settings.set=async()=>{throw new Error("disconnected");};
 try{await assert.rejects(fire(f),/apply it by hand: \d+ to Mixed link target \(front, dice \d, no control hazard of its own\), \d+ to Mixed link target \(front, dice \d, control hazard from \d+ damage\)\.$/);}finally{game.settings.set=original;}
});

test("a shot key holds a document's uuid, never the record its toJSON serialises",()=>{
 const doc=(uuid,flags)=>({documentName:"Token",uuid,flags,toJSON(){return {uuid,flags};}});
 const key=shot=>JSON.stringify(keyData(shot));
 const first={target:doc("Scene.s.Token.t",{a:1}),hits:[{token:doc("Scene.s.Token.u",{})}],point:{x:1,y:2}};
 assert.equal(key(first),JSON.stringify({target:"Scene.s.Token.t",hits:[{token:"Scene.s.Token.u"}],point:{x:1,y:2}}));
 // Unrelated metadata on a referenced document leaves the key unchanged.
 assert.equal(key({...first,target:doc("Scene.s.Token.t",{a:2,b:3})}),key(first));
});

// The queue save keeps a hit queued meanwhile and refuses a phase advance.
for(const moved of [false,true])test(`damage queued while the vehicle update is saved ${moved?"after a phase advance is left for the GM":"keeps the other hit"}`,async()=>{
 const f=await setup(),original=f.a.update.bind(f.a),other={actorUuid:f.b.uuid,amount:1,side:"back",weapon:true};
 f.a.update=async patch=>{const result=await original(patch);await mutateEncounter(latest=>{if(moved)latest.phase+=1;else latest.pending.push(other);});return result;};
 try{
  if(moved)await assert.rejects(fire(f),/the damage was not queued \(The encounter changed.*\); apply it by hand: \d+ to Mixed link target/);
  else{await fire(f);assert.deepEqual(saved.pending.map(hit=>hit.side),["back","front"]);}
 }finally{f.a.update=original;}
});

test("a weapon formula changed during the attack roll and restored before the damage roll does not roll its damage",async()=>{
 const f=await setup(),evaluate=Roll.prototype.evaluate,formulas=[];
 Roll.prototype.evaluate=async function(){formulas.push(this.formula);if(this.formula==="2d6")f.weapon.system.damage="10d6";else f.weapon.system.damage="1d6";return evaluate.call(this);};
 f.weapon.system.damage="1d6";
 try{await fire(f);}finally{Roll.prototype.evaluate=evaluate;}
 assert.deepEqual(formulas,["2d6","1d6"]);
});

// The encounter moving on during an automatic update: no field placed, traces kept.
for(const kind of ["drop","miss"])test(`an encounter that advances during an automatic ${kind==="drop"?"drop":"unaimed shot"}'s update places nothing and keeps the traces`,async()=>{
 const p=driver("Automatic gunner"),a=vehicle("Automatic car",p);game.actors.push(p,a);
 let weapon=await gun(a);if(kind==="drop"){await command("preset",a,{preset:"oil"});weapon.system.automatic=false;weapon=a.items.at(-1);}
 weapon.system.automatic=true;a.system.speed=0;token(a,0,400,0);canvas.scene=scene;await command("start");a.system.turnState.trace=[{x:1,y:2}];
 const original=a.update.bind(a),drawings=scene.drawings?.contents?.length??0;
 a.update=async(patch,...rest)=>{const result=await original(patch,...rest);if(patch.items)saved.turn+=1;return result;};
 let message;try{saved.phase=5;await command("next").catch(error=>{message=error.message;});}finally{a.update=original;}
 assert.match(message,kind==="drop"?/place the .+ by hand \(the encounter moved on\)/:/the encounter moved on; the remaining movement traces were left as they are/);
 assert.equal(scene.drawings?.contents?.length??0,drawings);assert.deepEqual(a.system.turnState.trace,[{x:1,y:2}]);
});
