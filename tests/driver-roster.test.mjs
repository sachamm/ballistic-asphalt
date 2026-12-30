// SPDX-License-Identifier: GPL-3.0-only
// Team, garage, seats, deleted Drivers, Repair Roster and player-made records (spec §4.2, #965).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,Document,gm,owner,observer,scene,saveAsFoundry} from "./support/gameplay-fixture.mjs";
import {execute,resolveGmQuery,registerGameplay} from "../module/services/gameplay.mjs";
import {checkActorPointerSave} from "../module/services/driver-pointers.mjs";
import {checkSeatPlan,recoverDeletedDriver,rosterRepairs,setDriverLink} from "../module/services/driver-roster.mjs";
import {checkSeatSave,sanitizeCreatedSeats} from "../module/services/seat-guard.mjs";
import {mayCreate} from "../module/services/owned-assets.mjs";

const guarded=actor=>{const update=actor.update;actor.update=async function(change,options={}){return checkActorPointerSave(this,change,options,game.user)===false?undefined:update.call(this,change);};return actor;};
const foreign=actor=>{actor.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";return actor;};
let warned;
beforeEach(()=>{resetGameplay();warned=[];ui.notifications.warn=text=>warned.push(text);ui.notifications.info=()=>{};owner.name="Pat";});
const person=(name,system={})=>{const p=guarded(driver(name));Object.assign(p.system,{employerId:"",seatedVehicle:"",onFoot:true},system);game.actors.push(p);return p;};
const car=(name,crew=[],system={})=>{const v=guarded(vehicle(name,{id:"x"}));Object.assign(v.system,{ownerDriverId:"",crew,...system});game.actors.push(v);return v;};
const seat=(p,role="driver")=>({actorId:p.id,role});
const query=(user,action,actor,payload={})=>resolveGmQuery({action,actorUuid:actor?.uuid??"",payload},{user});
const as=(user,action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload},user);

// --- Links ---------------------------------------------------------------------------------------------------------------
test("linking, moving and ending a link need edit access to the record and both Drivers, by command or direct update",async()=>{
  const mine=person("Mine"),second=person("Second"),theirs=foreign(person("Theirs")),v=car("Car"),theirCar=foreign(car("Their car")),hand=person("Hand");
  const link=(child,id,user=owner)=>setDriverLink(child,id,{user});
  game.user=owner;
  try{
    assert.match(await link(v,mine.id),/belongs to Mine/);assert.equal(v.system.ownerDriverId,mine.id);
    assert.match(await link(v,second.id),/belongs to Second/);
    await assert.rejects(link(v,theirs.id),/you own/);
    await assert.rejects(link(theirCar,mine.id),/Requires edit access/);
    assert.match(await link(hand,mine.id),/works for Mine/);
    await assert.rejects(link(mine,hand.id),/cycle/);await assert.rejects(link(mine,mine.id),/own employer/);
    // Held by someone else's Driver: neither moving nor clearing is theirs to do.
    v.system.ownerDriverId=theirs.id;hand.system.employerId=theirs.id;
    for(const [child,next] of [[v,mine.id],[v,""],[hand,mine.id],[hand,""]]) {
      await assert.rejects(link(child,next),/both linked Drivers/);
      const field=child.type==="vehicle"?"ownerDriverId":"employerId";
      assert.equal(await child.update({[`system.${field}`]:next}),undefined,"a direct update is refused too");assert.equal(child.system[field],theirs.id);
    }
    game.user=gm;assert.match(await link(v,"",gm),/no owning Driver/);
  }finally{game.user=gm;}
  assert.equal(theirCar.testUserPermission(owner,"OWNER"),false,"links give nobody edit access");
});

// --- Seats ---------------------------------------------------------------------------------------------------------------
test("seating, displacing and removing someone needs edit access to them as well as the vehicle",async()=>{
  const mine=person("Mine"),theirs=foreign(person("Theirs")),v=car("Car",[seat(theirs)]);
  await assert.rejects(as(owner,"crew",v,{person:theirs.id,role:"gunner"}),/edit access to Theirs/);
  await assert.rejects(as(owner,"crew",v,{person:mine.id,role:"driver"}),/edit access to Theirs/,"the driver put out of the seat");
  await assert.rejects(as(owner,"removeCrew",v,{person:theirs.id}),/edit access to Theirs/);
  assert.match(await as(owner,"crew",v,{person:mine.id,role:"gunner"}),/assigned as gunner/);
  assert.deepEqual(v.system.crew.map(member=>member.actorId),[theirs.id,mine.id]);
  await assert.rejects(as(owner,"swapSeats",v,{person:theirs.id,other:mine.id}),/edit access to Theirs/);
  assert.match(await as(gm,"swapSeats",v,{person:theirs.id,other:mine.id}),/exchanged seats/);
  assert.deepEqual(v.system.crew.map(({actorId,role})=>[actorId,role]),[[mine.id,"driver"],[theirs.id,"gunner"]]);
  v.system.crew.push({actorId:"gone",role:"passenger"});
  assert.match(await as(owner,"removeCrew",v,{person:"gone"}),/removed/,"a deleted person's seat can be cleared");
});

test("a place in several vehicles is kept and noted; being aboard two, two seats in one, or shared equipment is refused",async()=>{
  const p=person("Pilot",{onFoot:false}),a=car("A",[seat(p)]),b=car("B");p.system.seatedVehicle=a.uuid;
  assert.match(await as(owner,"crew",b,{person:p.id,role:"driver"}),/assigned as driver\. Pilot also has a reserved place in A\./);
  assert.equal(a.system.crew.length,1);
  assert.throws(()=>checkSeatPlan(b,{crew:[seat(p)],passengerId:p.id},gm),/one seat/);
  await a.createEmbeddedDocuments("Item",[{name:"Shared kit",type:"component",system:{}}]);b.items.push(a.items[0]);
  assert.throws(()=>checkSeatPlan(b,{crew:[seat(p)],passengerId:""},gm),/share the equipment record Shared kit/);
  await assert.rejects(as(owner,"swapSeats",a,{person:p.id,other:p.id}),/two people/);
  // Someone else's older double seat, or a fault between two other vehicles, does not stop an unrelated change.
  const twice=person("Twice"),next=person("Next"),c=car("C",[seat(twice),seat(twice,"gunner")]);
  assert.match(await as(owner,"crew",c,{person:next.id,role:"passenger"}),/assigned as passenger/);
  assert.throws(()=>checkSeatPlan(c,{crew:[seat(next),seat(next,"gunner")],passengerId:""},gm),/one seat/);
});

test("direct seat updates, imports and new copies follow the same rule",()=>{
  const mine=person("Mine"),theirs=foreign(person("Theirs")),v=car("Car",[seat(theirs)]);v._source=v;
  const save=(change,options={},user=owner,encounter=null)=>checkSeatSave(v,change,options,user,{encounter});
  assert.equal(save({system:{crew:[seat(theirs),seat(mine,"gunner")]}}),true);
  assert.equal(save({system:{crew:[]}}),false);assert.equal(save({system:{crew:[seat(theirs,"gunner")]}}),false);
  assert.equal(save({system:{sidecar:{passengerId:theirs.id}}}),false);assert.equal(save({system:{sidecar:{passengerId:"nobody"}}}),false);
  // A seat listed twice counts twice.
  v.system.crew=[seat(theirs),seat(theirs)];assert.equal(save({system:{crew:[seat(theirs)]}}),false);v.system.crew=[seat(theirs)];assert.equal(save({system:{crew:[seat(theirs),seat(theirs)]}}),false);
  assert.equal(save({system:{notes:"x"}}),true);assert.equal(save({system:{crew:[]}},{},gm),true);
  class ForcedReplacement{constructor(value){this.value=value;}}class ForcedDeletion{}
  assert.equal(save({system:{crew:new ForcedReplacement([])}}),false);assert.equal(save({system:new ForcedReplacement({notes:""})}),false);assert.equal(save({system:{crew:new ForcedDeletion()}}),false);
  // During an encounter a participant's seats stay as they are.
  assert.equal(save({system:{crew:[seat(theirs),seat(mine,"gunner")]}},{},owner,{active:true,participants:[v.uuid]}),false);
  // Import Data keeps the seats and the rest of the file.
  const whole={system:{notes:"imported",crew:[]}};assert.equal(save(whole,{recursive:false}),true);
  assert.deepEqual(whole.system.crew,[seat(theirs)]);assert.equal(whole.system.notes,"imported");
  const copy=car("Copy",[seat(theirs),seat(mine,"gunner")],{sidecar:{passengerId:theirs.id}});copy.updateSource=change=>saveAsFoundry(copy,change);
  assert.equal(sanitizeCreatedSeats(copy,owner),true);assert.deepEqual(copy.system.crew,[seat(mine,"gunner")]);assert.equal(copy.system.sidecar.passengerId,"");
  assert.equal(sanitizeCreatedSeats(car("GM copy",[seat(theirs)]),gm),false);
});

// --- Deleted Drivers and Repair Roster -----------------------------------------------------------------------------------
test("deleting a Driver releases their crew and vehicles, on the GM's queue and during an encounter",async()=>{
  const boss=person("Boss"),hand=person("Hand",{employerId:boss.id}),v=car("Car",[seat(hand)],{ownerDriverId:boss.id}),other=person("Other"),kept=car("Kept",[],{ownerDriverId:other.id});
  await command("build",v);token(v,0,0,0);canvas.scene=scene;await command("start");
  assert.deepEqual(await recoverDeletedDriver(boss.id),[],"nothing while the Driver exists");assert.equal(v.system.ownerDriverId,boss.id);
  game.actors.splice(game.actors.indexOf(boss),1);
  const all={};Hooks.on=(name,fn)=>{(all[name]??=[]).push(fn);};game.settings.register=()=>{};game.settings.registerMenu=()=>{};registerGameplay();
  for(const fn of all.deleteActor)fn(boss,{},"gm");
  await resolveGmQuery({action:"repairRoster",actorUuid:hand.uuid,payload:{}},{user:gm}).catch(()=>{});
  assert.equal(hand.system.employerId,"");assert.equal(v.system.ownerDriverId,"");assert.equal(kept.system.ownerDriverId,other.id);
});

function brokenRoster() {
  const boss=person("Boss",{employerId:"gone"}),hand=person("Hand",{employerId:boss.id,seatedVehicle:"Actor.missing"}),outsider=foreign(person("Outsider"));
  const good=car("Good",[seat(boss),seat(outsider,"gunner")],{ownerDriverId:boss.id}),second=car("Second",[seat(boss)],{ownerDriverId:"gone"});
  const bad=car("Bad",[seat(boss),{actorId:"gone",role:"gunner"},seat(boss,"passenger")],{ownerDriverId:boss.id});
  return {boss,hand,outsider,good,second,bad};
}
test("Repair Roster previews only broken links and seats, and keeps every valid seat and reservation",async()=>{
  const {boss,hand,good,second,bad}=brokenRoster(),before=JSON.stringify(game.actors.map(actor=>actor.system));
  const preview=await query(owner,"repairRoster",boss);
  assert.deepEqual(preview.repairs.map(row=>row.id).sort(),[`employer:${boss.id}`,`owner:${second.id}`,`seats:${bad.id}`,`starting-seat:${hand.id}`].sort());
  assert.equal(JSON.stringify(game.actors.map(actor=>actor.system)),before,"a preview changes nothing");
  await assert.rejects(query(owner,"repairRoster",boss,{confirm:true}),/changed since this preview/);
  const result=await query(owner,"repairRoster",boss,{confirm:true,expectedRevision:preview.revision});
  assert.equal(result.status,"complete");assert.equal(result.pending.length,0);
  assert.equal(boss.system.employerId,"");assert.equal(hand.system.seatedVehicle,"");assert.equal(hand.system.employerId,boss.id);assert.equal(second.system.ownerDriverId,"");
  assert.deepEqual(bad.system.crew,[seat(boss)]);assert.equal(good.system.crew.length,2);assert.equal(second.system.crew.length,1);
  assert.match((await query(owner,"repairRoster",boss)).text,/needs no repair/);
});

test("repairs the requester may not make wait for the GM, and one link of a loop is enough",async()=>{
  const boss=person("Boss"),v=foreign(car("Lent",[seat(boss),{actorId:"gone",role:"gunner"}]));
  const preview=await query(owner,"repairRoster",boss);assert.equal(preview.repairs[0].allowed,false);
  const result=await query(owner,"repairRoster",boss,{confirm:true,expectedRevision:preview.revision});
  assert.equal(result.applied,false);assert.match(result.text,/Left for the GM: Lent/);assert.equal(v.system.crew.length,2);
  await query(gm,"repairRoster",boss,{confirm:true,expectedRevision:rosterRepairs(boss,{user:gm}).revision});assert.equal(v.system.crew.length,1);
  // Clearing a link to someone else's Driver needs both, in a loop too.
  const mine=person("Mine"),theirs=foreign(person("Theirs",{employerId:mine.id}));mine.system.employerId=theirs.id;
  assert.equal(rosterRepairs(mine,{user:owner}).repairs.find(row=>row.id===`employer:${mine.id}`).allowed,false);
  const a=person("A"),b=person("B",{employerId:a.id});a.system.employerId=b.id;
  await query(gm,"repairRoster",a,{confirm:true,expectedRevision:rosterRepairs(a,{user:gm}).revision});
  assert.deepEqual([a.system.employerId,b.system.employerId].filter(Boolean).length,1);
  await assert.rejects(query(observer,"repairRoster",a),/edit access/);
});

// --- Records a player makes ------------------------------------------------------------------------------------------------
test("a player creates a Driver or vehicle they own, linked only to a Driver they own, once per request",async()=>{
  const boss=person("Boss"),theirs=foreign(person("Theirs")),made=[];
  Actor.create=async data=>{const actor=new Document(data.type,data.name,data.system);Object.assign(actor,{ownership:data.ownership,flags:data.flags});made.push(actor);game.actors.push(actor);return actor;};
  const payload={assetType:"vehicle",name:" New car ",driverId:boss.id,operationId:"create-0001"};
  const answer=await query(owner,"createOwnedDriverAsset",null,payload);
  assert.equal(answer.status,"complete");assert.equal(made[0].name,"New car");assert.deepEqual(made[0].ownership,{default:0,owner:3});assert.equal(made[0].system.ownerDriverId,boss.id);
  assert.equal((await query(owner,"createOwnedDriverAsset",null,payload)).actorUuid,answer.actorUuid);assert.equal(made.length,1);
  await query(owner,"createOwnedDriverAsset",null,{assetType:"driver",name:"Hand",driverId:boss.id,operationId:"create-0002"});assert.equal(made[1].system.employerId,boss.id);
  await assert.rejects(query(owner,"createOwnedDriverAsset",null,{...payload,driverId:theirs.id,operationId:"create-0003"}),/Requires edit access/);
  await assert.rejects(query(owner,"createOwnedDriverAsset",null,{...payload,driverId:"gone",operationId:"create-0004"}),/Choose a world Driver/);
  await assert.rejects(query(owner,"createOwnedDriverAsset",null,{...payload,name:" ",operationId:"create-0005"}),/name/);
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="allowPlayerCreation"?false:get(scope,key);
  await assert.rejects(query(owner,"createOwnedDriverAsset",null,{...payload,operationId:"create-0006"}),/GM has turned off/);
  assert.equal(mayCreate({can:permission=>permission==="ACTOR_CREATE"},"ACTOR_CREATE"),true,"Foundry's own permission still counts");
  assert.equal(made.length,2);
});

test("a player places one counter for a record they own on a scene they can view, between encounters",async()=>{
  const p=person("Walker"),v=car("Car",[seat(p)]),theirs=foreign(car("Their car")),placed=[];
  Object.assign(scene,{name:"Arena",active:true,width:1000,height:800});game.scenes={active:scene,get:id=>id===scene.id?scene:hidden,contents:[scene]};
  const hidden={id:"hidden",active:false,testUserPermission:()=>false,tokens:{contents:[]}};
  const create=scene.createEmbeddedDocuments;scene.createEmbeddedDocuments=async(type,rows)=>{placed.push(...rows);return create(type,rows);};
  const answer=await query(owner,"deployOwnedToken",v,{});
  assert.match(answer.text,/Car placed on Arena/);assert.deepEqual([placed[0].x,placed[0].y,placed[0].actorLink],[500,400,true]);
  await assert.rejects(query(owner,"deployOwnedToken",v,{}),/already has a counter/);
  await assert.rejects(query(owner,"deployOwnedToken",theirs,{}),/edit access to Their car/);
  await assert.rejects(query(owner,"deployOwnedToken",p,{sceneId:"hidden"}),/scene you can view/);
  p.system.onFoot=false;p.system.seatedVehicle=v.uuid;await assert.rejects(query(owner,"deployOwnedToken",p,{}),/aboard Car/);
  p.system.onFoot=true;await assert.rejects(query(owner,"deployOwnedToken",p,{x:"left"}),/point on the scene/);await assert.rejects(query(owner,"deployOwnedToken",p,{x:5000,y:10}),/point on the scene/);
  // The padding round the scene is no part of it.
  scene.dimensions={width:1400,height:1200,sceneX:200,sceneY:200,sceneWidth:1000,sceneHeight:800};
  try{await assert.rejects(query(owner,"deployOwnedToken",p,{x:100,y:300}),/point on the scene/);}finally{delete scene.dimensions;}
  await command("build",v);canvas.scene=scene;await command("start");
  await assert.rejects(query(owner,"deployOwnedToken",p,{}),/between encounters/);
});
