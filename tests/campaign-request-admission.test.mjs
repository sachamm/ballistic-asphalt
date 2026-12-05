// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {admitPausedCampaignRequest as admit,assertCampaignRequestAdmissionCurrent as fresh} from "../module/services/campaign-request-admission.mjs";
import {selectPausedCommandStore as select} from "../module/services/campaign-command-selection.mjs";
import {selectPausedUserStore as selectV1} from "../module/services/campaign-user-selection.mjs";
import {COMMAND_SELECTION_INITIAL as initial,COMMAND_SELECTION_INPUT as choice} from "./fixtures/campaign-command-selection.mjs";
import {REQUEST_ADMISSION_INPUT as input,REQUEST_ADMISSION_SUBJECT as subjectId,REQUEST_ADMISSION_BINDING as binding,REQUEST_ADMISSION_DIGEST as digest,REQUEST_ADMISSION_CASES as cases,REQUEST_ADMISSION_ASYNC_CASES as asyncCases,REQUEST_ADMISSION_FRESHNESS_CASES as freshnessCases} from "./fixtures/campaign-request-admission.mjs";
const code=expected=>error=>error?.code===expected;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {resolve,promise};};
function fixture(){
 let writes=0;const forbid=()=>{writes++;throw Error("Eligibility attempted a mutation");};
 const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,active:false,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");return key==="campaignCommandStoreCandidate"?this.flag:this.flagV1;},update:forbid,setFlag:forbid,delete:forbid});
 const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),subject=user(subjectId,1),unused=user("Z000000000000002",1),users=new Map([controller,storage,subject,unused].map(u=>[u.id,u]));users.activeGM=controller;
 // Default OWNER deliberately excludes the subject from selector ownership keys.
 const actor={id:input.actorUuid.slice(6),uuid:input.actorUuid,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:3},update:forbid,setFlag:forbid,delete:forbid};
 storage.flag=JSON.stringify(initial);storage.flagV1=JSON.stringify(initial.store);
 const game={ready:true,system:{id:"ballistic-asphalt"},world:{id:input.worldId},socket:{connected:true},user:controller,users,actors:new Map([[actor.id,actor]]),paused:true,encounter:{active:false},settings:{get:()=>game.encounter,set:forbid}};
 return {game,subject,actor,storage,controller,unused,user,writes:()=>writes};
}
async function environment(fn){const previous=globalThis.game,f=fixture();globalThis.game=f.game;try{await fn(f);assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}}
async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
for(const c of cases)test(`prepared requester eligibility: ${c.case}`,()=>environment(async f=>{
 let request=structuredClone(input),hook=subjectId,calls=0;
 switch(c.case){
  case "explicit-owner":case "explicit-owner-over-default-none":f.actor.ownership={default:0,[subjectId]:3};break;
  case "explicit-none-over-default-owner":f.actor.ownership[subjectId]=0;break;
  case "root-explicit-inherit-over-default-owner":f.actor.ownership[subjectId]=-1;break;
  case "root-default-inherit":f.actor.ownership.default=-1;break;
  case "observer":f.actor.ownership.default=2;break;
  case "missing-ownership-default":f.actor.ownership={};break;
  case "assistant-gm-subject":f.subject.role=3;f.actor.ownership.default=0;break;
  case "gm-subject-with-no-actor-permission":f.subject.role=4;f.actor.ownership.default=0;break;
  case "trusted-player-owner":f.subject.role=2;break;
  case "missing-hook-subject":hook=undefined;break;
  case "uuid-instead-of-bare-subject":hook=f.subject.uuid;break;
  case "coercible-hook-subject":hook={toString(){calls++;return subjectId;}};break;
  case "unknown-hook-subject":hook="Z000000000000003";break;
  case "banned-subject":f.subject.role=0;break;
  case "unsupported-subject-role":f.subject.role=1.5;break;
  case "inconsistent-subject-gm":Object.defineProperty(f.subject,"isGM",{value:true});break;
  case "noncanonical-subject-uuid":f.subject.uuid=`Actor.${subjectId}`;break;
  case "embedded-subject":f.subject.parent={};break;
  case "packed-subject":f.subject.pack="original.pack";break;
  case "foreign-world":request.worldId="foreign-world";break;
  case "foreign-namespace":request.namespaceId="foreign-namespace";break;
  case "foreign-storage":request.storageUserUuid=f.controller.uuid;break;
  case "absent-actor-entry":request.actorUuid="Actor.Z000000000000003";break;
  case "foreign-calendar":request.calendarId="foreign-calendar";break;
  case "claimed-requester-extra":request.requesterId=f.controller.id;break;
  case "claimed-author-extra":request.author=f.controller.id;break;
  case "bound-envelope-instead-of-request":request=binding;break;
  case "caller-provided-hash-extra":request.digest=digest;break;
  case "request-accessor-not-invoked":Object.defineProperty(request,"payload",{enumerable:true,get(){calls++;throw Error("Getter invoked");}});break;
  case "stale-revisions-remain-transition-duty":request.expectedStoreRevision=99;request.payload.expectedStateRevision=99;request.payload.expectedWorkRevision=99;break;
  case "unavailable-period-remains-transition-duty":request.payload.periodId="missing-period";break;
 }
 let selected=await select(choice);
 if(c.case==="counterfeit-selection")selected=structuredClone(selected);
 if(c.case==="v1-selection")selected=selectV1(choice);
 if(c.expected==="eligible"){
  const result=await admit(selected,request,hook);assert.equal(fresh(result,selected),result);
  assert.deepEqual(result.binding,{...binding,request});
  if(!["stale-revisions-remain-transition-duty","unavailable-period-remains-transition-duty"].includes(c.case))assert.equal(result.digest,digest);
  if(c.case==="immutable-detached-result"){
   request.id="mutated-after-return";request.payload.periodId="mutated-period";assert.deepEqual(result.binding,binding);
   const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));for(const native of [f.game,f.subject,f.actor,f.storage,selected])assert.notEqual(v,native);Object.values(v).forEach(inspect);}};inspect(result);
  }
 }else await assert.rejects(admit(selected,request,hook),code(c.expected));
 assert.equal(calls,0);
}));
for(const c of asyncCases)test(`prepared requester hash boundary: ${c.case}`,()=>environment(async f=>{
 if(c.case==="gm-role-four-to-three-during-hash")f.subject.role=4;
 const selected=await select(choice),request=structuredClone(input);
 if(c.case==="crypto-unavailable"){await withCrypto(undefined,async()=>{await assert.rejects(admit(selected,request,subjectId));});return;}
 if(c.case==="crypto-falsy-rejection"){await withCrypto({subtle:{digest:()=>Promise.reject(0)}},async()=>{await admit(selected,request,subjectId).then(()=>assert.fail("Falsy crypto rejection issued a token"),reason=>assert.equal(reason,0));});return;}
 const started=deferred(),release=deferred();
 await withCrypto({subtle:{async digest(name,bytes){assert.equal(name,"SHA-256");const captured=Buffer.from(bytes);started.resolve();await release.promise;const hash=createHash("sha256").update(captured).digest();return hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength);}}},async()=>{
  const pending=admit(selected,request,subjectId);pending.catch(()=>{});await started.promise;
  switch(c.case){
   case "caller-request-mutated-during-hash":request.id="mutated-during-hash";request.payload.periodId="mutated-period";break;
   case "default-owner-role-changed-during-hash":f.subject.role=2;break;
   case "gm-role-four-to-three-during-hash":f.subject.role=3;break;
   case "subject-replaced-during-hash":f.game.users.set(subjectId,f.user(subjectId,1));break;
   case "subject-deleted-during-hash":f.game.users.delete(subjectId);break;
   case "permission-lost-during-hash":f.actor.ownership.default=0;break;
   case "selected-text-changed-during-hash":f.storage.flag+=" ";break;
   case "world-unpaused-during-hash":f.game.paused=false;break;
   case "controller-changed-during-hash":f.game.users.activeGM=f.storage;break;
   case "game-replaced-during-hash":globalThis.game={...f.game};break;
   case "subject-name-or-active-changed-during-hash":f.subject.name="changed display";f.subject.active=true;break;
   case "unrelated-user-changed-during-hash":f.unused.role=2;break;
   case "restored-subject-role-before-recapture":f.subject.role=2;f.subject.role=1;break;
  }
  release.resolve();
  if(c.expected==="eligible"||c.expected==="original-binding"){const result=await pending;assert.deepEqual(result.binding,binding);assert.equal(result.digest,digest);assert.equal(fresh(result,selected),result);}else await assert.rejects(pending,code(c.expected));
 });
}));
for(const c of freshnessCases)test(`prepared requester token freshness: ${c.case}`,()=>environment(async f=>{
 const selected=await select(choice),admission=await admit(selected,input,subjectId);let candidate=admission,selection=selected;
 switch(c.case){
  case "clone-token":candidate=structuredClone(admission);break;
  case "selection-as-admission":candidate=selected;break;
  case "different-genuine-selection":selection=await select(choice);break;
  case "subject-role-changed-still-supported":f.subject.role=2;break;
  case "default-owner-subject-replaced":f.game.users.set(subjectId,f.user(subjectId,1));break;
  case "subject-removed":f.game.users.delete(subjectId);break;
  case "actor-permission-changed":f.actor.ownership.default=0;break;
  case "raw-store-changed":f.storage.flag+=" ";break;
  case "requester-name-changed":f.subject.name="new label";break;
  case "restored-read-set":f.subject.role=2;f.subject.role=1;break;
  case "failure-does-not-consume-token":f.subject.role=2;assert.throws(()=>fresh(admission,selected),code("request-admission-stale"));f.subject.role=1;break;
 }
 if(c.expected==="current")assert.equal(fresh(candidate,selection),admission);else assert.throws(()=>fresh(candidate,selection),code(c.expected));
}));
