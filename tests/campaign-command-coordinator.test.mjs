// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {selectPausedCommandStore as select} from "../module/services/campaign-command-selection.mjs";
import {createPausedCommandStoreWriter as writer,assertCommandStoreWriterSelectionCurrent as assertWriterSelection} from "../module/services/campaign-command-writer.mjs";
import {admitPausedCampaignRequest as admit} from "../module/services/campaign-request-admission.mjs";
import {createPausedCampaignCommandCoordinator as coordinator} from "../module/services/campaign-command-coordinator.mjs";
import {COORDINATOR_INITIAL as initial,COORDINATOR_PENDING as pending,COORDINATOR_SETTLED as settled,COORDINATOR_PENDING_TEXT as pendingText,COORDINATOR_SETTLED_TEXT as settledText,COORDINATOR_REQUEST as request,COORDINATOR_SUBJECT as subjectId,COORDINATOR_BINDING as binding,COORDINATOR_DIGEST as digest,COMMAND_COORDINATOR_CASES as cases,COORDINATOR_CONSTRUCTION_CASES as constructionCases} from "./fixtures/campaign-command-coordinator.mjs";
const choice={storageUserUuid:request.storageUserUuid,namespaceId:request.namespaceId};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const hashed=bytes=>{const b=createHash("sha256").update(bytes).digest();return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
async function cryptoWith(value,run){const prior=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await run();}finally{if(prior)Object.defineProperty(globalThis,"crypto",prior);else delete globalThis.crypto;}}
async function rejection(promise,expected){let failed=false;await promise.then(()=>assert.fail("Expected refusal"),reason=>{failed=true;if(expected!==undefined)assert.equal(reason,expected);});assert(failed);}
async function environment(base,run){
 const previous=globalThis.game,user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,active:false,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"campaignCommandStoreCandidate");return this.flag;}}),controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),subject=user(subjectId,1),users=new Map([controller,storage,subject].map(u=>[u.id,u]));users.activeGM=controller;
 const actors=new Map(base.store.entries.map(row=>{const id=row.actorUuid.slice(6);return [id,{id,uuid:row.actorUuid,documentName:"Actor",type:"driver",parent:null,pack:null,ownership:{default:3},get system(){throw Error("Actor gameplay state is outside this coordinator");}}];})),target=actors.get(request.actorUuid.slice(6));
 const writes=[];storage.flag=JSON.stringify(base);let callback=async text=>{storage.flag=text;return storage;};storage.update=change=>{assert.deepEqual(Object.keys(change),["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);const text=change[Object.keys(change)[0]];writes.push(text);return callback(text);};
 const game=globalThis.game={ready:true,system:{id:"ballistic-asphalt"},world:{id:request.worldId},socket:{connected:true},paused:true,user:controller,users,actors,encounter:{active:false},settings:{get:()=>game.encounter}};
 try{return await run({game,storage,subject,target,user,writes,calls:()=>writes.length,setCallback:fn=>{callback=fn;}});}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
}
for(const c of cases)test(`prepared campaign coordinator: ${c.case}`,()=>environment(c.case.includes("settled")||c.case.includes("retained-request")?settled:c.case.startsWith("matching-pending")||c.case.startsWith("pending-noop")?pending:initial,async f=>{
 if(c.case==="nonowner-subject-no-write")f.target.ownership.default=0;
 const selected=await select(choice),session=coordinator(selected),original=structuredClone(request),texts={initial:JSON.stringify(initial),pending:pendingText,settled:settledText};
 assert(Object.isFrozen(session)&&Object.isFrozen(session.snapshot())&&Object.isFrozen(session.snapshot().writer));
 const final=()=>{assert.equal(f.calls(),c.calls);assert.equal(f.storage.flag,texts[c.saved]);assert.equal(session.snapshot().busy,false);if(c.admission)assert.equal(session.snapshot().admission,c.admission);assert.deepEqual(session.snapshot().writer.uncertain,c.uncertain?[c.uncertain]:[]);};
 const success=result=>{assert.equal(result.disposition,"settled");assert.equal(result.selection.sourceText,settledText);assert.deepEqual(result.binding,binding);assert.equal(result.digest,digest);assert.equal(result.binding.request.expectedStoreRevision,0);assert.deepEqual(result.binding.request.payload,request.payload);assert(Object.isFrozen(result)&&Object.isFrozen(result.binding.request.payload));};
 if(["healthy-original-owner-two-writes","matching-pending-one-write","matching-settled-zero-writes","old-selection-alias-retrieves-same-wrapper"].includes(c.case)){
  success(await session.resolve(original,subjectId));assert.equal(coordinator(selected),session);assert.equal(coordinator(await select(choice)),session);if(c.calls===2)assert.deepEqual(f.writes,[pendingText,settledText]);final();return;
 }
 if(c.case==="factory-same-writer-same-wrapper"){assert.equal(coordinator(selected),session);assert.equal(coordinator(await select(choice)),session);final();return;}
 if(c.case==="factory-counterfeit-selection"){assert.throws(()=>coordinator(structuredClone(selected)),e=>e.code===c.expected);final();return;}
 if(c.case==="closed-factory-cannot-reopen"){const stopped=session.drain();assert.equal(session.drain(),stopped);await stopped;assert.equal(coordinator(await select(choice)),session);await rejection(session.resolve(original,subjectId));final();return;}
 if(c.case==="external-writer-stales-wrapper"){await writer(selected).prepareEligible(await admit(selected,original,subjectId));await rejection(session.resolve(original,subjectId));final();return;}
 if(["malformed-request-no-write","retained-request-reuse-no-write","unknown-subject-no-write","nonowner-subject-no-write"].includes(c.case)){
  if(c.case.startsWith("malformed"))original.requesterId=subjectId;if(c.case.startsWith("retained"))original.payload.periodId="changed-period";await rejection(session.resolve(original,c.case.startsWith("unknown")?"ZZZZZZZZZZZZZZZZ":subjectId));final();return;
 }
 const start=deferred(),release=deferred();let hashes=0,afterPrepare=0,drained,drainDone=false,held=false;
 const stop=()=>{drained=session.drain();drained.then(()=>{drainDone=true;});return drained;};
 const hashHold=()=>{
  if(c.case==="drain-during-settled-noop-commit-prehash"||c.case==="pending-noop-commit-prehash-falsy-rejection")return hashes===4;
  if(c.case.includes("prepare-posthash"))return f.calls()===1&&afterPrepare===1;
  if(c.case.includes("commit-prehash"))return f.calls()===1&&afterPrepare===2;
  if(c.case.includes("commit-posthash"))return f.calls()===2;
  return c.case.includes("admission")&&hashes===1;
 };
 await cryptoWith({subtle:{async digest(name,bytes){assert.equal(name,"SHA-256");const copy=Buffer.from(bytes);hashes++;if(f.calls()===1)afterPrepare++;
  if(c.case==="initial-crypto-falsy-rejection")throw 0;
  if(c.case==="initial-falsy-rejection-with-stale-selection"){f.game.paused=false;throw 0;}
  if(c.case.endsWith("falsy-rejection")&&hashHold())throw 0;
  if(hashHold()&&!held){held=true;start.resolve();if(c.case==="reentrant-drain-during-admission")stop();await release.promise;}
  return hashed(copy);
 }}},async()=>{
  f.setCallback(async text=>{
   const stage=f.calls()===1?"prepare":"commit";
   if(c.case===stage+"-canceled")return undefined;
   f.storage.flag=text;
   if(c.case===stage+"-applied-rejected")throw Error("Original applied response rejection");
   if(c.case===stage+"-wrong-reference")return {...f.storage};
   if(c.case==="permission-loss-after-prepare-write")f.target.ownership.default=0;
   if(c.case==="subject-replaced-after-prepare-write")f.game.users.set(subjectId,f.user(subjectId,1));
   if(c.case.endsWith(stage+"-native")){start.resolve();await release.promise;}
   return f.storage;
  });
  const operation=session.resolve(original,subjectId);operation.catch(()=>{});
  const simple=c.case.includes("falsy-rejection")||c.case.includes("canceled")||c.case.includes("applied-rejected")||c.case.includes("wrong-reference")||c.case.includes("after-prepare-write");
  if(simple){await rejection(operation,c.case.includes("falsy")?0:undefined);final();if(c.admission==="closed"){await session.drain();const calls=f.calls();await rejection(session.resolve(request,subjectId));assert.equal(f.calls(),calls);}return;}
  await start.promise;
  try{
   assert.equal(session.snapshot().busy,true);
   if(c.case==="caller-mutation-during-admission"){original.id="mutated";original.payload.periodId="mutated-period";original.expectedStoreRevision=9;}
   if(c.case==="selection-stale-during-admission")f.game.paused=false;
   if(c.case==="subject-role-stale-during-initial-admission")f.subject.role=2;
   if(c.case==="subject-reference-stale-during-initial-admission")f.game.users.set(subjectId,f.user(subjectId,1));
   if(c.case.startsWith("busy-")){await assert.rejects(session.resolve({...request,id:"other-request"},subjectId),e=>e.code==="campaign-coordinator-busy");}
   if(c.case.startsWith("drain-")||c.case.startsWith("reentrant-")){if(!drained)stop();await Promise.resolve();assert.equal(drainDone,false);assert.equal(session.snapshot().admission,"closed");assert.equal(session.drain(),drained);}
  }finally{release.resolve();}
  if(c.case.startsWith("busy-")||c.case.startsWith("caller-mutation")||c.result==="settled")success(await operation);
  else if(c.case.startsWith("subject-"))await assert.rejects(operation,e=>e.code==="request-admission-stale");else await rejection(operation);
  if(drained){const result=await drained;assert.equal(drainDone,true);assert.equal(result.busy,false);assert.equal(result.admission,"closed");assert.deepEqual(result.writer.pending,[]);}
  final();
  if(c.case.startsWith("subject-")){success(await session.resolve(request,subjectId));assert.equal(f.calls(),2);assert.equal(session.snapshot().admission,"open");}
 });
}));
for(const c of constructionCases)test(`prepared coordinator construction: ${c.case}`,()=>environment(initial,async f=>{
 const selected=await select(choice),session=writer(selected);
 if(c.case.includes("counterfeit")){
  let reads=0;const counterfeit=new Proxy({},{get(){reads++;throw Error("Untrusted writer inspection");}});assert.throws(()=>assertWriterSelection(counterfeit,selected),e=>e.code===c.expected);assert.equal(reads,0);assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"open");return;
 }
 const prepared=await session.prepareEligible(await admit(selected,request,subjectId));assert.equal(f.storage.flag,pendingText);
 if(c.expected==="settled"){
  const wrapper=coordinator(prepared.selection),result=await wrapper.resolve(request,subjectId);assert.equal(result.selection.sourceText,settledText);assert.deepEqual(result.binding,binding);assert.equal(f.calls(),2);return;
 }
 const candidate=c.case.includes("reread")?await select(choice):selected;
 assert.throws(()=>coordinator(candidate),e=>e.code===c.expected);assert.equal(f.calls(),1);assert.equal(f.storage.flag,pendingText);assert.equal(session.snapshot().admission,"open");
 // Refusing a constructor must not close or modify the healthy original writer.
 const result=await session.commitEligible(prepared.admission);assert.equal(result.selection.sourceText,settledText);assert.equal(f.calls(),2);
}));
