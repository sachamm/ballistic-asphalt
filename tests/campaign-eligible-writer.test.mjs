// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {COMMAND_SELECTION_MULTI as multi} from "./fixtures/campaign-command-selection.mjs";
import {selectPausedCommandStore as select} from "../module/services/campaign-command-selection.mjs";
import {createPausedCommandStoreWriter as writer} from "../module/services/campaign-command-writer.mjs";
import {admitPausedCampaignRequest as admit,assertCampaignRequestAdmissionCurrent as fresh,advanceCampaignRequestAdmission as advance} from "../module/services/campaign-request-admission.mjs";
import {ELIGIBLE_WRITER_INITIAL as initial,ELIGIBLE_WRITER_PENDING as pending,ELIGIBLE_WRITER_SETTLED as settled,ELIGIBLE_WRITER_REQUEST as request,ELIGIBLE_WRITER_SUBJECT as subjectId,ELIGIBLE_WRITER_BINDING as binding,ELIGIBLE_WRITER_DIGEST as digest,ELIGIBLE_WRITER_PENDING_TEXT as pendingText,ELIGIBLE_WRITER_SETTLED_TEXT as settledText,ELIGIBLE_WRITER_CASES as cases,ELIGIBILITY_ADVANCEMENT_CASES as advancementCases} from "./fixtures/campaign-eligible-writer.mjs";
const choice={storageUserUuid:request.storageUserUuid,namespaceId:request.namespaceId},code=expected=>error=>error?.code===expected;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(base=initial){
 const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,active:false,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"campaignCommandStoreCandidate");return this.flag;}});
 const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),subject=user(subjectId,1),users=new Map([controller,storage,subject].map(u=>[u.id,u]));users.activeGM=controller;
 const actor=id=>({id,uuid:`Actor.${id}`,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:3}}),actors=new Map(base.store.entries.map(row=>{const doc=actor(row.actorUuid.slice(6));return [doc.id,doc];})),target=actors.get(request.actorUuid.slice(6));
 storage.flag=JSON.stringify(base);let calls=0,callback=async text=>{storage.flag=text;return storage;};storage.update=change=>{calls++;assert.deepEqual(Object.keys(change),["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);return callback(change["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);};
 const game={ready:true,system:{id:"ballistic-asphalt"},world:{id:request.worldId},socket:{connected:true},paused:true,user:controller,users,actors,encounter:{active:false},settings:{get:()=>game.encounter}};
 return {game,storage,subject,target,user,actor,calls:()=>calls,setCallback:fn=>{callback=fn;}};
}
async function environment(base,fn){const previous=globalThis.game,f=fixture(base);globalThis.game=f.game;try{await fn(f);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}}
async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
const hashed=bytes=>{const b=createHash("sha256").update(bytes).digest();return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
for(const c of cases)test(`prepared eligibility writer: ${c.case}`,()=>environment(c.case.includes("settled-")?settled:c.case.includes("noop")?pending:initial,async f=>{
 const selected=await select(choice),admission=await admit(selected,request,subjectId),session=writer(selected);
 if(c.case.startsWith("matching-")){
  const result=await session[c.case.includes("commit")?"commitEligible":"prepareEligible"](admission);assert.equal(result.disposition,c.expected);assert.equal(result.selection,selected);assert.equal(result.admission,admission);assert.equal(f.calls(),0);assert.deepEqual(session.snapshot().acknowledged,[]);return;
 }
 if(c.case==="healthy-original-owner-prepare-commit"||c.case==="guarded-result-contains-original-binding-digest"){
  const p=await session.prepareEligible(admission);assert.equal(p.selection.sourceText,pendingText);assert.notEqual(p.admission,admission);assert.equal(p.admission.binding,admission.binding);assert.equal(p.admission.digest,digest);assert.equal(fresh(p.admission,p.selection),p.admission);assert.throws(()=>fresh(admission,selected),code("request-admission-stale"));
  assert.equal(writer(p.selection),session);assert(Object.isFrozen(p)&&Object.isFrozen(p.admission)&&Object.isFrozen(p.admission.binding.request.payload));
  if(c.case==="healthy-original-owner-prepare-commit"){const s=await session.commitEligible(p.admission);assert.equal(s.selection.sourceText,settledText);assert.deepEqual(s.binding,binding);assert.equal(s.digest,digest);assert.equal(fresh(s.admission,s.selection),s.admission);assert.equal(f.calls(),2);assert.deepEqual(session.snapshot().acknowledged,["write-1","write-2"]);}return;
 }
 if(c.case==="declared-result-shape-unchanged"){const p=await session.prepare(binding);assert.deepEqual(Object.keys(p).sort(),["binding","digest","disposition","plan","selection"]);return;}
 if(c.case==="declared-prepare-fresh-admission-guarded-commit"){
  const p=await session.prepare(binding);assert.equal(p.selection.sourceText,pendingText);await assert.rejects(session.commitEligible(admission),code("request-admission-token"));const current=await admit(p.selection,request,subjectId),s=await session.commitEligible(current);assert.equal(s.selection.sourceText,settledText);assert.equal(f.calls(),2);return;
 }
 if(c.case==="old-token-after-prepare"){await session.prepareEligible(admission);const before=f.calls();await assert.rejects(session.commitEligible(admission),code(c.expected));assert.equal(f.calls(),before);assert.equal(session.snapshot().admission,"open");return;}
 if(c.case==="closed-session-cannot-reopen-with-fresh-token"){
  await session.drain();const next=await select(choice),token=await admit(next,request,subjectId);assert.equal(writer(next),session);await assert.rejects(session.prepareEligible(token),code("command-writer-closed"));assert.equal(f.calls(),0);return;
 }
 if(["plain-binding-instead-of-token","clone-token","missing-token","selection-instead-of-token","different-genuine-selection-token","new-genuine-same-scope-token-cannot-refresh-session","invalid-token-does-not-close-current-session"].includes(c.case)){
  let token=c.case==="plain-binding-instead-of-token"?binding:c.case==="clone-token"?structuredClone(admission):c.case==="selection-instead-of-token"?selected:undefined;
  if(c.case.includes("genuine")){const other=await select(choice);token=await admit(other,request,subjectId);assert.equal(writer(other),session);}
  await assert.rejects(session.prepareEligible(token),code("request-admission-token"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"open");return;
 }
 if(c.case.endsWith("at-entry")){
  if(c.case.includes("role"))f.subject.role=2;else if(c.case.includes("replaced"))f.game.users.set(subjectId,f.user(subjectId,1));else f.target.ownership.default=0;
  await assert.rejects(session.prepareEligible(admission));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"closed");assert.deepEqual(session.snapshot().uncertain,[]);return;
 }
 const nativeFaults=["native-cancellation","native-applied-then-rejected","native-wrong-reference","subject-role-changed-at-native-fulfillment","subject-replaced-at-native-fulfillment","ownership-lost-at-native-fulfillment","unexpected-post-write-raw-text"];
 if(nativeFaults.includes(c.case)){
  f.setCallback(async text=>{if(c.case==="native-cancellation")return undefined;f.storage.flag=text;if(c.case==="native-applied-then-rejected")throw Error("Applied response rejected");if(c.case==="native-wrong-reference")return {...f.storage};if(c.case==="subject-role-changed-at-native-fulfillment")f.subject.role=2;if(c.case==="subject-replaced-at-native-fulfillment")f.game.users.set(subjectId,f.user(subjectId,1));if(c.case==="ownership-lost-at-native-fulfillment")f.target.ownership.default=0;if(c.case==="unexpected-post-write-raw-text")f.storage.flag+=" ";return f.storage;});
  await assert.rejects(session.prepareEligible(admission));assert.equal(f.calls(),1);assert.equal(session.snapshot().admission,"closed");assert.deepEqual(session.snapshot().uncertain,["write-1"]);if(c.case!=="native-cancellation"&&c.case!=="unexpected-post-write-raw-text")assert.equal(f.storage.flag,pendingText);return;
 }
 const post=c.case.includes("post-write"),started=deferred(),release=deferred();let targets=0,postTargets=0;
 await withCrypto({subtle:{async digest(name,bytes){assert.equal(name,"SHA-256");const captured=Buffer.from(bytes);targets++;if(c.case==="pre-write-crypto-rejection")throw Error("Before invocation");if(f.calls()>0)postTargets++;if(c.case==="post-write-crypto-falsy-rejection"&&f.calls()>0)throw 0;const hold=post?f.calls()>0&&postTargets===1:targets===(c.case.includes("encoding")?2:1);if(hold){started.resolve();await release.promise;}return hashed(captured);}}},async()=>{
  const operation=c.case==="guarded-call-busy-during-declared-hash"?session.prepare(binding):session.prepareEligible(admission);operation.catch(()=>{});
  if(c.case==="pre-write-crypto-rejection"||c.case==="post-write-crypto-falsy-rejection"){await assert.rejects(operation);assert.equal(f.calls(),post?1:0);assert.equal(session.snapshot().admission,post?"closed":"open");assert.deepEqual(session.snapshot().uncertain,post?["write-1"]:[]);return;}
  await started.promise;let drained,drainDone=false;
  try{
   if(c.case.includes("role-changed"))f.subject.role=2;
   if(c.case.includes("replaced"))f.game.users.set(subjectId,f.user(subjectId,1));
   if(c.case.includes("drain")){drained=session.drain().then(()=>{drainDone=true;});await Promise.resolve();assert.equal(session.snapshot().admission,"closed");if(post){assert.deepEqual(session.snapshot().pending,["write-1"]);assert.equal(drainDone,false);}}
   if(c.case==="declared-call-busy-during-guarded-hash")await assert.rejects(session.prepare(binding),code("command-writer-busy"));
   if(c.case==="guarded-call-busy-during-declared-hash")await assert.rejects(session.prepareEligible(admission),code("command-writer-busy"));
  }finally{release.resolve();}
  if(c.case.includes("busy")||c.expected==="acknowledged-closed"){const result=await operation;assert.equal(result.selection.sourceText,pendingText);assert.equal(f.calls(),1);assert.deepEqual(session.snapshot().uncertain,[]);}else await assert.rejects(operation);
  if(drained)await drained;
  if(c.expected==="uncertain"){assert.equal(f.calls(),1);assert.deepEqual(session.snapshot().uncertain,["write-1"]);assert.equal(f.storage.flag,pendingText);}
  else if(!c.case.includes("busy")&&c.expected!=="acknowledged-closed"){assert.equal(f.calls(),0);assert.deepEqual(session.snapshot().uncertain,[]);}
  if(!c.case.includes("busy"))assert.equal(session.snapshot().admission,"closed");
 });
}));
for(const c of advancementCases)test(`prepared eligibility expected-text advancement: ${c.case}`,()=>environment(c.case==="non-first-actor-changed"?multi:initial,async f=>{
 const selected=await select(choice),admission=await admit(selected,request,subjectId);let candidate=admission,text=pendingText,getters=0;
 if(c.case==="non-first-actor-changed")text=JSON.stringify({...pending,store:{...pending.store,entries:[pending.store.entries[0],multi.store.entries[1]]}});
 f.storage.flag=text;
 switch(c.case){
  case "counterfeit-admission":candidate=structuredClone(admission);break;
  case "wrong-expected-text":text=settledText;break;
  case "nontext-expected-text":text=0;break;
  case "subject-role-changed-before-post-write-hash":f.subject.role=2;break;
  case "subject-replaced-before-post-write-hash":f.game.users.set(subjectId,f.user(subjectId,1));break;
  case "subject-deleted-before-post-write-hash":f.game.users.delete(subjectId);break;
  case "permission-lost-before-post-write-hash":f.target.ownership.default=0;break;
  case "current-ownership-accessor-before-post-write-hash":Object.defineProperty(f.target.ownership,"default",{enumerable:true,get(){getters++;return 3;}});break;
  case "current-actor-replaced-before-post-write-hash":f.game.actors.set(f.target.id,f.actor(f.target.id));break;
  case "non-first-actor-changed":f.game.actors.get(multi.store.entries[1].actorUuid.slice(6)).type="vehicle";break;
  case "bad-saved-digest":{const broken=structuredClone(pending);broken.requests[0].digest="sha256-v1:"+"0".repeat(64);text=JSON.stringify(broken);f.storage.flag=text;break;}
  case "restored-subject-role-before-observation":f.subject.role=2;f.subject.role=1;break;
  case "subject-display-or-active-change":f.subject.name="new display";f.subject.active=true;break;
 }
 const verify=async()=>{const result=await advance(candidate,text);assert.equal(result.admission.binding,admission.binding);assert.equal(result.admission.digest,digest);assert.equal(result.selection.sourceText,text);assert.equal(fresh(result.admission,result.selection),result.admission);assert.notEqual(result.admission,admission);assert.deepEqual(admission.binding,binding);assert.throws(()=>fresh(admission,selected),code("request-admission-stale"));assert(Object.isFrozen(result)&&Object.isFrozen(result.admission));return result;};
 if(c.case.includes("during-post-write-hash")){
  const started=deferred(),release=deferred();await withCrypto({subtle:{async digest(_name,bytes){const captured=Buffer.from(bytes);started.resolve();await release.promise;return hashed(captured);}}},async()=>{const operation=advance(admission,text);operation.catch(()=>{});await started.promise;if(c.case.includes("role-changed"))f.subject.role=2;else if(c.case.includes("replaced"))f.game.users.set(subjectId,f.user(subjectId,1));else f.storage.flag+=" ";release.resolve();await assert.rejects(operation,code(c.expected));});
 }else if(c.case==="crypto-rejection")await withCrypto({subtle:{digest:()=>Promise.reject(0)}},async()=>{await advance(admission,text).then(()=>assert.fail("Rejected crypto advanced eligibility"),reason=>assert.equal(reason,0));});
 else if(c.expected==="advanced")await verify();else await assert.rejects(advance(candidate,text),code(c.expected));
 assert.equal(getters,0);assert.equal(f.calls(),0);
}));
