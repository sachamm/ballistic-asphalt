// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {selectPausedCommandStore as select,assertCommandStoreSelectionCurrent as fresh} from "../module/services/campaign-command-selection.mjs";
import {COMMAND_SELECTION_INPUT as choice,COMMAND_SELECTION_INITIAL as store,COMMAND_SELECTION_MULTI as multi,COMMAND_SELECTION_EMPTY as empty,COMMAND_SELECTION_CASES as cases,COMMAND_SELECTION_PENDING as pending,COMMAND_SELECTION_MULTI_PENDING as multiPending} from "./fixtures/campaign-command-selection.mjs";
import {createHash} from "node:crypto";
import {selectPausedUserStore as selectV1,assertUserStoreSelectionCurrent as freshV1,advanceUserStoreSelection as advanceV1} from "../module/services/campaign-user-selection.mjs";
const controllerId="NU5wyoRbnaYVDABp",storageId=choice.storageUserUuid.slice(5),ownerId="aBlwivwKw60eagRF",unusedId="Z000000000000002",actorId=store.store.entries[0].actorUuid.slice(6),reason=code=>e=>e.code===code;
function fixture(base=store){
  let writes=0;const forbid=()=>{writes++;throw Error("Read-only selection attempted a write");};
  const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},flag:undefined,getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.ok(["campaignCommandStoreCandidate","campaignUserStoreCandidate"].includes(key));return key==="campaignCommandStoreCandidate"?this.flag:this.flagV1;},update:forbid,delete:forbid,setFlag:forbid});
  const controller=user(controllerId,4),storage=user(storageId,4),owner=user(ownerId,1),unused=user(unusedId,2),users=new Map([controller,storage,owner,unused].map(u=>[u.id,u]));users.activeGM=controller;
  const actor=id=>({id,uuid:`Actor.${id}`,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:0,[ownerId]:3},system:{mechanic:0,campaign:{funds:12.5}},update:forbid,delete:forbid,setFlag:forbid});
  const actors=new Map(base.store.entries.map(e=>{const doc=actor(e.actorUuid.slice(6));return [doc.id,doc];}));storage.flag=JSON.stringify(base);
  const encounter={active:false},game={ready:true,world:{id:base.store.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors,settings:{get(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"encounter");return game.encounter;},set:forbid},encounter};
  return {game,controller,storage,owner,unused,actors,user,actor,writes:()=>writes};
}
for(const c of cases.slice(0,51))test(`prepared command selection: ${c.case}`,async()=>{
  const oldGame=globalThis.game,oldCanvas=Object.getOwnPropertyDescriptor(globalThis,"canvas"),f=fixture(["missing-non-first-actor","non-driver-non-first-actor"].includes(c.case)?multi:c.case==="explicit-empty-store"?empty:store);globalThis.game=f.game;Object.defineProperty(globalThis,"canvas",{configurable:true,get(){throw Error("Campaign selection must not access canvas");}});let input=choice,selection;
  try{
    switch(c.case){
      case "same-controller-storage-user":f.controller.flag=JSON.stringify({...store,store:{...store.store,storageUserUuid:f.controller.uuid}});input={...choice,storageUserUuid:f.controller.uuid};break;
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
      case "missing-non-first-actor":f.actors.delete(multi.store.entries[1].actorUuid.slice(6));break;
      case "non-driver-non-first-actor":f.actors.get(multi.store.entries[1].actorUuid.slice(6)).type="vehicle";break;
      case "unknown-actor-ownership-user":f.actors.get(actorId).ownership.QRSTUVWXyzabcdef=3;break;
      case "unsupported-actor-ownership-level":f.actors.get(actorId).ownership.default=4;break;
      case "wrong-world-record":f.storage.flag=JSON.stringify({...store,store:{...store.store,worldId:"different"}});break;
      case "wrong-storage-record":f.storage.flag=JSON.stringify({...store,store:{...store.store,storageUserUuid:f.controller.uuid}});break;
      case "wrong-namespace-record":f.storage.flag=JSON.stringify({...store,store:{...store.store,namespaceId:"different"}});break;
      case "duplicate-raw-version":f.storage.flag=f.storage.flag.replace('"version":2','"version":3,"version":2');break;
      case "future-raw-version":f.storage.flag=f.storage.flag.replace('"version":2','"version":3');break;
    }
    const later=c.expected==="command-selection-stale"||["counterfeit-selection","unchanged-selection","restored-dependency-before-recheck","unused-actor-system-change","unrelated-user-role-change"].includes(c.case);
    if(later){
      selection=await select(input);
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
        case "changed-flag-after-selection":f.storage.flag=JSON.stringify({...store,store:{...store.store,revision:1}});break;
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
      selection=await select(input);assert.equal(selection.storageUserUuid,input.storageUserUuid);assert.equal(selection.controllerUserUuid,f.controller.uuid);assert.equal(selection.current.entries.length,c.case==="explicit-empty-store"?0:1);assert.equal(fresh(selection),selection);
    }else await assert.rejects(()=>select(input),reason(c.expected));
    assert.equal(f.writes(),0);
  }finally{if(oldGame===undefined)delete globalThis.game;else globalThis.game=oldGame;if(oldCanvas)Object.defineProperty(globalThis,"canvas",oldCanvas);else delete globalThis.canvas;}
});
test("selection arguments are strict own data without calling getters or coercion",async()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;let calls=0;
  try{
    for(const key of ["storageUserUuid","namespaceId"]){const input={...choice};Object.defineProperty(input,key,{get(){calls++;throw Error("Getter");},enumerable:true});await assert.rejects(()=>select(input),reason("command-selection-data"));}
    const bad={toString(){calls++;return choice.namespaceId;}};await assert.rejects(()=>select({...choice,namespaceId:bad}),reason("command-selection-identity"));
    for(const input of [null,{},Object.assign(Object.create({}),choice),{...choice,worldId:store.store.worldId},{...choice,[Symbol("extra")]:1}])await assert.rejects(()=>select(input),reason("command-selection-data"));
    const actor=f.actors.get(actorId);Object.defineProperty(actor.ownership,ownerId,{enumerable:true,get(){calls++;return 3;}});await assert.rejects(()=>select(choice),reason("command-selection-ownership"));assert.equal(calls,0);assert.equal(f.writes(),0);
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("both Actors are included and outputs contain no native references",async()=>{
  const previous=globalThis.game,f=fixture(multi);globalThis.game=f.game;
  try{const selected=await select(choice);assert.deepEqual(selected.store,multi);assert.equal(selected.current.entries.length,2);assert.equal(selected.sourceText,JSON.stringify(multi));const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));assert.notEqual(v,f.controller);assert.notEqual(v,f.storage);for(const actor of f.actors.values())assert.notEqual(v,actor);Object.values(v).forEach(inspect);}};inspect(selected);assert.equal(fresh(selected),selected);assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("freshness failures do not consume tokens and unsupported raw flags stay exact",async()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{const selected=await select(choice),raw=f.storage.flag.replace('"version":1','"version":2');f.storage.flag=raw;assert.throws(()=>fresh(selected),reason("command-selection-stale"));assert.equal(f.storage.flag,raw);f.storage.flag=selected.sourceText;assert.equal(fresh(selected),selected);for(const token of [null,{},0,"",structuredClone(selected)])assert.throws(()=>fresh(token),reason("command-selection-token"));assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});

async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
for(const c of cases.slice(51))test(`prepared verified selection boundary: ${c.case}`,async()=>{
 const oldGame=globalThis.game,oldCanvas=Object.getOwnPropertyDescriptor(globalThis,"canvas"),base=c.case==="non-first-actor-replaced-during-hash"?multiPending:pending,f=fixture(base),input={...choice};globalThis.game=f.game;Object.defineProperty(globalThis,"canvas",{configurable:true,get(){throw Error("Campaign selection read canvas");}});
 try{
  if(c.case==="bad-retained-digest"){const bad=structuredClone(base);bad.requests[0].digest="sha256-v1:"+"0".repeat(64);f.storage.flag=JSON.stringify(bad);const before=f.storage.flag;await assert.rejects(()=>select(input),reason(c.expected));assert.equal(f.storage.flag,before);return;}
  if(c.case==="crypto-unavailable-pending"){await withCrypto(undefined,()=>assert.rejects(()=>select(input),reason(c.expected)));return;}
  if(c.case==="crypto-rejected-pending"){const error=new Error("native crypto rejected");await withCrypto({subtle:{digest:()=>Promise.reject(error)}},()=>assert.rejects(()=>select(input),e=>e===error));return;}
  if(c.case==="crypto-unavailable-empty"){f.storage.flag=JSON.stringify(empty);await withCrypto(undefined,async()=>{const selected=await select(input);assert.equal(selected.current.entries.length,0);assert.equal(fresh(selected),selected);});return;}
  if(c.case==="v1-flag-is-never-fallback"){f.storage.flagV1=JSON.stringify(base.store);f.storage.flag=undefined;await assert.rejects(()=>select(input),reason(c.expected));return;}
  if(c.case==="v1-token-is-not-v2-selection"){f.storage.flagV1=JSON.stringify(base.store);const legacy=selectV1(input);assert.equal(freshV1(legacy),legacy);assert.throws(()=>fresh(legacy),reason(c.expected));return;}
  if(c.case==="v2-token-is-not-v1-selection"){const selected=await select(input);assert.throws(()=>freshV1(selected),reason(c.expected));assert.throws(()=>advanceV1(selected,JSON.stringify(base.store)),reason(c.expected));return;}
  let release,calls=0;
  await withCrypto({subtle:{digest(algorithm,bytes){calls++;assert.equal(algorithm,"SHA-256");const captured=Buffer.from(bytes);return new Promise(resolve=>{release=()=>{const hash=createHash("sha256").update(captured).digest();resolve(hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength));};});}}},async()=>{
   const operation=select(input);assert.equal(calls,1);assert.equal(typeof release,"function");
   switch(c.case){
    case "unchanged-after-held-hash":break;
    case "controller-replaced-during-hash":{const next=f.user(controllerId,4);f.game.users.set(controllerId,next);f.game.user=next;f.game.users.activeGM=next;break;}
    case "active-gm-changed-during-hash":f.game.users.activeGM=f.storage;break;
    case "world-changed-during-hash":f.game.world.id="different";break;
    case "system-changed-during-hash":f.game.system.id="different";break;
    case "game-replaced-during-hash":globalThis.game={...f.game};break;
    case "socket-replaced-during-hash":f.game.socket={connected:true};break;
    case "socket-disconnected-during-hash":f.game.socket.connected=false;break;
    case "pause-changed-during-hash":f.game.paused=false;break;
    case "encounter-active-changed-during-hash":f.game.encounter.active=true;break;
    case "storage-role-changed-during-hash":f.storage.role=3;break;
    case "flag-changed-during-hash":f.storage.flag+=" ";break;
    case "actor-type-changed-during-hash":f.actors.get(actorId).type="vehicle";break;
    case "actor-ownership-changed-during-hash":f.actors.get(actorId).ownership[ownerId]=0;break;
    case "owner-role-changed-during-hash":f.owner.role=2;break;
    case "owner-replaced-during-hash":f.game.users.set(ownerId,f.user(ownerId,1));break;
    case "storage-replaced-during-hash":{const next=f.user(storageId,4);next.flag=f.storage.flag;f.game.users.set(storageId,next);break;}
    case "actor-replaced-during-hash":f.actors.set(actorId,f.actor(actorId));break;
    case "caller-choice-mutated-during-hash":input.storageUserUuid=f.controller.uuid;input.namespaceId="mutated-choice";break;
    case "restored-change-during-hash":f.game.paused=false;f.game.paused=true;break;
    case "unused-actor-data-during-hash":f.actors.get(actorId).system={mechanic:9,campaign:{funds:9999}};break;
    case "unrelated-user-role-during-hash":f.unused.role=1;break;
    case "non-first-actor-replaced-during-hash":{const id=multiPending.store.entries[1].actorUuid.slice(6);f.actors.set(id,f.actor(id));break;}
    case "unused-encounter-fields-during-hash":f.game.encounter.turn=999;f.game.encounter.phase=5;break;
    case "controller-supported-role-changed-during-hash":f.controller.role=3;break;
    case "game-not-ready-during-hash":f.game.ready=false;break;
    default:throw Error("Unimplemented prepared held case "+c.case);
   }
   release();
   if(c.expected==="selected"){const selected=await operation;assert.deepEqual(selected.store,base);assert.equal(selected.sourceText,JSON.stringify(base));assert.equal(selected.storageUserUuid,choice.storageUserUuid);assert.equal(selected.namespaceId,choice.namespaceId);assert.equal(fresh(selected),selected);}
   else await assert.rejects(()=>operation,reason(c.expected));
   assert.equal(calls,1);assert.equal(f.writes(),0);
  });
 }finally{assert.equal(f.writes(),0);if(oldGame===undefined)delete globalThis.game;else globalThis.game=oldGame;if(oldCanvas)Object.defineProperty(globalThis,"canvas",oldCanvas);else delete globalThis.canvas;}
});
test("all prepared verified-selection cases are uniquely retained",()=>{assert.equal(cases.length,84);assert.equal(new Set(cases.map(c=>c.case)).size,84);assert.equal(Object.isFrozen(cases),true);});
