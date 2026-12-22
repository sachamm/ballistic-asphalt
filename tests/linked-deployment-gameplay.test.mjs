// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {documents,saved,scene,gm,owner,observer,driver,vehicle,token,command,phases,resetGameplay,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function setup({turret=false}={}){
 const p=driver("Link operator"),a=vehicle("Mechanism car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);token(a,0,400,0);
 const mechanisms=[],guards=[];
 for(const axle of turret?["front"]:["front","rear"]){
  const pair=[];
  for(const side of ["left","right"]){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);pair.push(guard);guards.push(guard);await command("configureWheelguard",a,{itemId:guard.id,corner:axle+"-"+side,plastic:5,metal:0});}
  await command("preset",a,{preset:"guardActuator"});const actuator=a.items.at(-1);mechanisms.push(actuator);await command("configureGuardPair",a,{itemId:actuator.id,members:pair.map(g=>g.id),raised:true});
 }
 if(turret){await command("preset",a,{preset:"popup1"});const t=a.items.at(-1);mechanisms.push(t);await command("configureTurret",a,{itemId:t.id,raised:true});}
 await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);await command("configureLink",a,{itemId:link.id,members:mechanisms.map(i=>i.id)});await command("build",a);await command("start");
 return {a,p,link,mechanisms,guards,payload:{itemId:link.id,person:p.id,raised:false}};
}
const snapshot=({a,p})=>JSON.stringify({actor:a.toObject(),items:a.items.map(i=>i.toObject()),person:p.toObject(),state:saved});
const pending=item=>item.system[item.system.kind==="turret"?"turretOperation":"guardOperation"];
const action=({a,payload},extra={})=>command("deployEquipmentLink",a,{...payload,...extra});

test("linked guard pairs use one vehicle update and one crew action, completing at the fifth phase",async()=>{
 const f=await setup(),batches=[],personWrites=[],originalUpdate=f.a.update.bind(f.a),originalPerson=f.p.update.bind(f.p);
 f.a.update=async(patch,...rest)=>{if(patch.items)batches.push(patch.items);return originalUpdate(patch,...rest);};f.p.update=async patch=>{personWrites.push(patch);return originalPerson(patch);};
 const report=await action(f);assert.match(report,/five phases|5 phases/);assert.equal(batches.length,1);assert.equal(batches[0].length,2);assert.equal(personWrites.length,1);assert.equal(f.p.system.lastFired,`${saved.id}:1`);
 assert(f.mechanisms.every(i=>pending(i).at===5&&pending(i).raised===false));assert(f.guards.every(i=>i.system.guardRaised));
 await phases(4);assert(f.guards.every(i=>i.system.guardRaised));await command("next");assert(f.guards.every(i=>!i.system.guardRaised));assert(f.mechanisms.every(i=>Object.keys(pending(i)).length===0));assert.equal(f.a.system.handlingClass,3);
 await action(f,{raised:true});await phases(5);assert(f.guards.every(i=>i.system.guardRaised));assert.equal(f.a.system.handlingClass,2);
});
test("one guard pair and one concealed turret start together and complete independently",async()=>{
 const f=await setup({turret:true});await action(f);assert(f.mechanisms.every(i=>pending(i).at===5));
 await f.a.deleteEmbeddedDocuments("Item",[f.guards[0].id]);await phases(5);
 assert.equal(f.guards[1].system.guardRaised,true);assert.equal(f.mechanisms[1].system.turretRaised,false);assert(f.mechanisms.every(i=>Object.keys(pending(i)).length===0));
});
test("a wheelguard destroyed mid-deployment cancels its pair while a linked concealed turret still completes",async()=>{
 const f=await setup({turret:true});await action(f);assert(f.mechanisms.every(i=>pending(i).at===5));
 f.guards[0].system.durability.value=0;await phases(5);
 assert(f.guards.every(g=>g.system.guardRaised===true));assert.equal(f.mechanisms[1].system.turretRaised,false);assert(f.mechanisms.every(i=>Object.keys(pending(i)).length===0));
});
test("a late-turn start keeps mixed guard positions until its common completion stamp",async()=>{
 const f=await setup();await phases(3);f.guards[0].system.guardRaised=false;await action(f);
 assert(f.mechanisms.every(i=>pending(i).at===8));await phases(4);assert.equal(f.guards[0].system.guardRaised,false);assert(f.guards.slice(1).every(i=>i.system.guardRaised));await command("next");assert(f.guards.every(i=>!i.system.guardRaised));
});
test("an independent mechanism control remains available without using the link",async()=>{
 const f=await setup();await command("deployGuardPair",f.a,{itemId:f.mechanisms[0].id,person:f.p.id,raised:false});
 assert(pending(f.mechanisms[0]).encounter);assert.deepEqual(pending(f.mechanisms[1]),{});await assert.rejects(action(f),/already acted|moving/);
});
test("off-canvas mechanism activation needs neither a target nor an active Token",async()=>{
 const f=await setup();scene.tokens.splice(0);canvas.scene=null;await action(f);assert(f.mechanisms.every(i=>pending(i).encounter===saved.id));
});
test("a later turn can operate another mechanism while a first operation is pending",async()=>{
 const f=await setup({turret:true});await phases(3);await command("deployGuardPair",f.a,{itemId:f.mechanisms[0].id,person:f.p.id,raised:false});await phases(2);
 await command("deployTurret",f.a,{itemId:f.mechanisms[1].id,person:f.p.id,raised:false});assert(pending(f.mechanisms[0]).encounter);assert(pending(f.mechanisms[1]).encounter);assert.equal(f.p.system.lastFired,`${saved.id}:2`);
});
for(const [label,change,match] of [
 ["disabled later mechanism",f=>{f.mechanisms[1].system.durability.value=0;},/disabled/],
 ["already moving",f=>{f.mechanisms[1].system.guardOperation={encounter:saved.id,at:100,raised:false};},/moving/],
 ["already positioned later pair",f=>{for(const g of f.guards.slice(2))g.system.guardRaised=false;},/already/],
 ["destroyed guard",f=>{f.guards.at(-1).system.durability.value=0;},/destroyed|intact/],
 ["passenger",f=>{f.a.system.crew[0].role="passenger";},/passenger/i],
 ["on foot",f=>{f.p.system.onFoot=true;f.p.system.seatedVehicle="";f.p.system.pedestrian={encounter:saved.id};},/foot/],
 ["incapacitated",f=>{f.p.system.health.value=0;},/cannot act/],
 ["boarding busy",f=>{f.p.system.boarding={encounter:saved.id};},/busy/],
 ["already acted",f=>{f.p.system.lastFired=`${saved.id}:${saved.turn}`;},/already acted/],
 ["nonparticipant",f=>{setSaved({...saved,participants:[]});},/including this vehicle/],
 ["destroyed vehicle",f=>{f.a.system.destroyed=true;},/destroyed/],
 ["unsupported rules",f=>{f.a.system.rules={profileId:"unsupported",profileVersion:1};},/unsupported|rules/i]
])test(label+" rejects before handling or pending writes",async()=>{
 const f=await setup();change(f);f.a.system.equipmentHandling=99;const before=snapshot(f);let writes=0;f.a.update=async()=>{writes++;throw Error("Unexpected handling write");};
 await assert.rejects(action(f),match);assert.equal(writes,0);assert.equal(snapshot(f),before);
});
test("owner can request deployment while observer and stale-phase requests cannot",async()=>{
 const f=await setup(),request={action:"deployEquipmentLink",actorUuid:f.a.uuid,payload:{...f.payload,phase:phaseKey(saved)}};
 await assert.rejects(execute(request,observer),/own/);await assert.rejects(execute({...request,payload:{...request.payload,phase:"old"}},owner),/earlier phase/);assert(f.mechanisms.every(i=>!pending(i).encounter));await execute(request,owner);assert(f.mechanisms.every(i=>pending(i).encounter));
});
for(const [label,change] of [
 ["used guard position",f=>{f.guards[0].system.guardRaised=false;}],
 ["used link membership",f=>{f.link.system.linkMembers.reverse();}],
 ["encounter phase",()=>setSaved({...saved,phase:saved.phase+1})],
 ["active GM",()=>{game.users.activeGM={id:"other",isGM:true};}],
 ["requester identity",()=>{game.users.get=id=>id===gm.id?{...gm}:undefined;}],
 ["vehicle identity",f=>{documents.set(f.a.uuid,Object.assign(Object.create(Object.getPrototypeOf(f.a)),f.a));}],
 ["selected Item identity",f=>{const index=f.a.items.indexOf(f.mechanisms[0]);f.a.items[index]=Object.assign(Object.create(Object.getPrototypeOf(f.mechanisms[0])),f.mechanisms[0]);}],
 ["crew eligibility",f=>{f.p.system.health.value=0;}]
])test(label+" changed during refresh rejects before new pending effects",async()=>{
 const f=await setup();f.a.system.equipmentHandling=0;const original=f.a.update.bind(f.a);let refreshed=0;
 f.a.update=async patch=>{await original(patch);if("system.equipmentHandling" in patch){refreshed++;change(f);}return f.a;};
 await assert.rejects(action(f));assert.equal(refreshed,1);assert(f.a.items.filter(i=>f.mechanisms.some(m=>m.id===i.id)).every(i=>!pending(i).encounter));assert.equal(f.p.system.lastFired,"");
});
test("presentation-only changes during refresh do not invalidate the used-input plan",async()=>{
 const f=await setup();f.a.system.equipmentHandling=0;const original=f.a.update.bind(f.a);f.a.update=async patch=>{await original(patch);if("system.equipmentHandling" in patch)f.mechanisms[0].name="New display name";return f.a;};
 await action(f);assert(f.mechanisms.every(i=>pending(i).encounter));
});
test("caller mutation during refresh cannot reverse a valid admitted direction",async()=>{
 const f=await setup();f.guards[0].system.guardRaised=false;f.guards[2].system.guardRaised=false;f.a.system.equipmentHandling=0;
 const request={action:"deployEquipmentLink",actorUuid:f.a.uuid,payload:{...f.payload,phase:phaseKey(saved)}},original=f.a.update.bind(f.a);
 f.a.update=async patch=>{await original(patch);if("system.equipmentHandling" in patch){request.payload.raised=true;request.payload.itemId="changed";request.payload.person="changed";request.payload.phase="changed";}return f.a;};
 await execute(request,gm);assert(f.mechanisms.every(i=>pending(i).raised===false));assert.equal(f.p.system.lastFired,`${saved.id}:1`);
});
test("a mechanism update that saves and then rejects counts as started",async()=>{
 const f=await setup(),original=f.a.update.bind(f.a);
 f.a.update=async(patch,...rest)=>{const result=await original(patch,...rest);if(patch.items)throw Error("disconnected");return result;};
 try{assert.match(await action(f),/started together/);}finally{f.a.update=original;}
 assert(f.mechanisms.every(i=>pending(i).encounter===saved.id));
});
// The mechanisms start in one vehicle update: all of them or none.
for(const mode of ["batch throws","batch cancelled","crew throws","crew resolves unsaved"])test(mode+" starts no mechanism",async()=>{
 const f=await setup(),original=f.a.update.bind(f.a);
 if(mode==="batch throws")f.a.update=async(patch,...rest)=>{if(patch.items)throw Error("Injected batch failure");return original(patch,...rest);};
 if(mode==="batch cancelled")f.a.update=async(patch,...rest)=>patch.items?undefined:original(patch,...rest);
 if(mode==="crew throws")f.p.update=async()=>{throw Error("Injected crew failure");};
 if(mode==="crew resolves unsaved")f.p.update=async()=>f.p;
 await assert.rejects(action(f),mode.startsWith("batch")?/no mechanism was started\. This firing action is used\.$/:undefined);
 assert.equal(f.mechanisms.filter(i=>pending(i).encounter===saved.id).length,0);
 // The firing action is recorded first: a crew failure starts nothing, and a
 // batch failure after it leaves the action used.
 assert.equal(f.p.system.lastFired,mode.startsWith("crew")?"":`${saved.id}:1`);
});
