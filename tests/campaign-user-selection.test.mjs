// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {selectPausedUserStore as select,assertUserStoreSelectionCurrent as fresh} from "../module/services/campaign-user-selection.mjs";
import {USER_SELECTION_INPUT as choice,USER_SELECTION_STORE as store,USER_SELECTION_MULTI_STORE as multi,USER_SELECTION_EMPTY_STORE as empty,USER_SELECTION_CASES as cases} from "./fixtures/campaign-user-selection.mjs";
const controllerId="NU5wyoRbnaYVDABp",storageId=choice.storageUserUuid.slice(5),ownerId="aBlwivwKw60eagRF",unusedId="Z000000000000002",actorId=store.entries[0].actorUuid.slice(6),reason=code=>e=>e.code===code;
function fixture(base=store){
  let writes=0;const forbid=()=>{writes++;throw Error("Read-only selection attempted a write");};
  const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},flag:undefined,getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"campaignUserStoreCandidate");return this.flag;},update:forbid,delete:forbid,setFlag:forbid});
  const controller=user(controllerId,4),storage=user(storageId,4),owner=user(ownerId,1),unused=user(unusedId,2),users=new Map([controller,storage,owner,unused].map(u=>[u.id,u]));users.activeGM=controller;
  const actor=id=>({id,uuid:`Actor.${id}`,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:0,[ownerId]:3},system:{mechanic:0,campaign:{funds:12.5}},update:forbid,delete:forbid,setFlag:forbid});
  const actors=new Map(base.entries.map(e=>{const doc=actor(e.actorUuid.slice(6));return [doc.id,doc];}));storage.flag=JSON.stringify(base);
  const encounter={active:false},game={ready:true,world:{id:base.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors,settings:{get(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"encounter");return game.encounter;},set:forbid},encounter};
  return {game,controller,storage,owner,unused,actors,user,actor,writes:()=>writes};
}
for(const c of cases)test(`prepared User selection: ${c.case}`,()=>{
  const oldGame=globalThis.game,oldCanvas=Object.getOwnPropertyDescriptor(globalThis,"canvas"),f=fixture(["missing-non-first-actor","non-driver-non-first-actor"].includes(c.case)?multi:c.case==="explicit-empty-store"?empty:store);globalThis.game=f.game;Object.defineProperty(globalThis,"canvas",{configurable:true,get(){throw Error("Campaign selection must not access canvas");}});let input=choice,selection;
  try{
    switch(c.case){
      case "same-controller-storage-user":f.controller.flag=JSON.stringify({...store,storageUserUuid:f.controller.uuid});input={...choice,storageUserUuid:f.controller.uuid};break;
      case "non-gm-resolver":f.game.user=f.owner;break;
      case "different-active-gm":f.game.users.activeGM=f.storage;break;
      case "noncanonical-controller-matching-id":f.game.user={...f.controller};break;
      case "noncanonical-active-gm-matching-id":f.game.users.activeGM={...f.controller};break;
      case "game-not-ready":f.game.ready=false;break;
      case "different-system":f.game.system.id="different";break;
      case "disconnected-socket":f.game.socket.connected=false;break;
      case "unpaused-world":f.game.paused=false;break;
      case "active-encounter":f.game.encounter.active=true;break;
      case "encounter-state-missing":f.game.encounter=undefined;break;
      case "malformed-encounter-active":f.game.encounter.active="false";break;
      case "missing-storage-user":f.game.users.delete(storageId);break;
      case "non-gm-storage-user":f.storage.role=1;break;
      case "missing-store-flag":f.storage.flag=undefined;break;
      case "embedded-storage-user-identity":f.storage.uuid="Compendium.original.User."+storageId;break;
      case "missing-actor":f.actors.delete(actorId);break;
      case "embedded-actor-identity":f.actors.get(actorId).uuid="Scene.original.Token.original.Actor."+actorId;break;
      case "non-driver-actor":f.actors.get(actorId).type="vehicle";break;
      case "missing-non-first-actor":f.actors.delete(multi.entries[1].actorUuid.slice(6));break;
      case "non-driver-non-first-actor":f.actors.get(multi.entries[1].actorUuid.slice(6)).type="vehicle";break;
      case "unknown-actor-ownership-user":f.actors.get(actorId).ownership.QRSTUVWXyzabcdef=3;break;
      case "unsupported-actor-ownership-level":f.actors.get(actorId).ownership.default=4;break;
      case "wrong-world-record":f.storage.flag=JSON.stringify({...store,worldId:"different"});break;
      case "wrong-storage-record":f.storage.flag=JSON.stringify({...store,storageUserUuid:f.controller.uuid});break;
      case "wrong-namespace-record":f.storage.flag=JSON.stringify({...store,namespaceId:"different"});break;
      case "duplicate-raw-version":f.storage.flag=f.storage.flag.replace('"version":1','"version":2,"version":1');break;
      case "future-raw-version":f.storage.flag=f.storage.flag.replace('"version":1','"version":2');break;
    }
    const later=c.expected==="user-selection-stale"||["counterfeit-selection","unchanged-selection","restored-dependency-before-recheck","unused-actor-system-change","unrelated-user-role-change"].includes(c.case);
    if(later){
      selection=select(input);
      switch(c.case){
        case "changed-controller-after-selection":{const next=f.user(controllerId,4);f.game.users.set(controllerId,next);f.game.user=next;f.game.users.activeGM=next;break;}
        case "changed-active-gm-after-selection":f.game.users.activeGM=f.storage;break;
        case "changed-world-after-selection":f.game.world.id="different";break;
        case "changed-system-after-selection":f.game.system.id="different";break;
        case "disconnected-after-selection":f.game.socket.connected=false;break;
        case "replaced-socket-after-selection":f.game.socket={connected:true};break;
        case "changed-pause-after-selection":f.game.paused=false;break;
        case "changed-encounter-active-after-selection":f.game.encounter.active=true;break;
        case "changed-storage-user-role-after-selection":f.storage.role=1;break;
        case "changed-flag-after-selection":f.storage.flag=JSON.stringify({...store,revision:1});break;
        case "changed-actor-type-after-selection":f.actors.get(actorId).type="vehicle";break;
        case "changed-actor-ownership-after-selection":f.actors.get(actorId).ownership[ownerId]=0;break;
        case "changed-owner-role-after-selection":f.owner.role=2;break;
        case "replaced-owner-user-after-selection":f.game.users.set(ownerId,f.user(ownerId,1));break;
        case "replaced-canonical-user-after-selection":{const next=f.user(storageId,4);next.flag=f.storage.flag;f.game.users.set(storageId,next);break;}
        case "replaced-canonical-actor-after-selection":f.actors.set(actorId,f.actor(actorId));break;
        case "restored-dependency-before-recheck":f.game.paused=false;f.game.paused=true;break;
        case "unused-actor-system-change":f.actors.get(actorId).system={mechanic:9,campaign:{funds:9999}};break;
        case "unrelated-user-role-change":f.unused.role=1;break;
      }
      const candidate=c.case==="counterfeit-selection"?structuredClone(selection):selection;
      if(c.expected==="selected")assert.equal(fresh(candidate),selection);else assert.throws(()=>fresh(candidate),reason(c.expected));
    }else if(c.expected==="selected"){
      selection=select(input);assert.equal(selection.storageUserUuid,input.storageUserUuid);assert.equal(selection.controllerUserUuid,f.controller.uuid);assert.equal(selection.current.entries.length,c.case==="explicit-empty-store"?0:1);assert.equal(fresh(selection),selection);
    }else assert.throws(()=>select(input),reason(c.expected));
    assert.equal(f.writes(),0);
  }finally{if(oldGame===undefined)delete globalThis.game;else globalThis.game=oldGame;if(oldCanvas)Object.defineProperty(globalThis,"canvas",oldCanvas);else delete globalThis.canvas;}
});
test("selection arguments are strict own data without calling getters or coercion",()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;let calls=0;
  try{
    for(const key of ["storageUserUuid","namespaceId"]){const input={...choice};Object.defineProperty(input,key,{get(){calls++;throw Error("Getter");},enumerable:true});assert.throws(()=>select(input),reason("user-selection-data"));}
    const bad={toString(){calls++;return choice.namespaceId;}};assert.throws(()=>select({...choice,namespaceId:bad}),reason("user-selection-identity"));
    for(const input of [null,{},Object.assign(Object.create({}),choice),{...choice,worldId:store.worldId},{...choice,[Symbol("extra")]:1}])assert.throws(()=>select(input),reason("user-selection-data"));
    const actor=f.actors.get(actorId);Object.defineProperty(actor.ownership,ownerId,{enumerable:true,get(){calls++;return 3;}});assert.throws(()=>select(choice),reason("user-selection-ownership"));assert.equal(calls,0);assert.equal(f.writes(),0);
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("both Actors are included and outputs contain no native references",()=>{
  const previous=globalThis.game,f=fixture(multi);globalThis.game=f.game;
  try{const selected=select(choice);assert.deepEqual(selected.store,multi);assert.equal(selected.current.entries.length,2);assert.equal(selected.sourceText,JSON.stringify(multi));const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));assert.notEqual(v,f.controller);assert.notEqual(v,f.storage);for(const actor of f.actors.values())assert.notEqual(v,actor);Object.values(v).forEach(inspect);}};inspect(selected);assert.equal(fresh(selected),selected);assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("freshness failures do not consume tokens and unsupported raw flags stay exact",()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{const selected=select(choice),raw=f.storage.flag.replace('"version":1','"version":2');f.storage.flag=raw;assert.throws(()=>fresh(selected),reason("user-selection-stale"));assert.equal(f.storage.flag,raw);f.storage.flag=selected.sourceText;assert.equal(fresh(selected),selected);for(const token of [null,{},0,"",structuredClone(selected)])assert.throws(()=>fresh(token),reason("user-selection-token"));assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
