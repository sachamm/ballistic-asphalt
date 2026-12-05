// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {selectPausedCommandStore as select} from "../module/services/campaign-command-selection.mjs";
import {createPausedCampaignCommandCoordinator as coordinator} from "../module/services/campaign-command-coordinator.mjs";
import {createPausedCommandStoreWriter as writer} from "../module/services/campaign-command-writer.mjs";
import {admitPausedCampaignRequest as admit} from "../module/services/campaign-request-admission.mjs";
import {BRIDGE_INITIAL as initial,BRIDGE_PENDING_TEXT as pendingText,BRIDGE_SETTLED_TEXT as settledText,BRIDGE_REQUEST as request,BRIDGE_SUBJECT as subjectId,BRIDGE_GM_SUBJECT as gmId,BRIDGE_GM_PENDING_TEXT as gmPendingText,BRIDGE_GM_SETTLED_TEXT as gmSettledText,BRIDGE_DIAGNOSTIC_CODES as codes,COMMAND_BRIDGE_CASES as cases,BRIDGE_TEARDOWN_REVIEW_CASES as teardownCases} from "./fixtures/campaign-command-bridge.mjs";
const oldHooks=globalThis.Hooks;let importReads=0;
globalThis.Hooks=new Proxy({},{get(){importReads++;throw Error("Import attached a native hook");}});
const {attachPausedCampaignCommandBridge:attach,CAMPAIGN_BRIDGE_LIMITS:limits,CAMPAIGN_BRIDGE_REQUEST_FLAG:flag}=await import("../module/services/campaign-command-bridge.mjs");
if(oldHooks===undefined)delete globalThis.Hooks;else globalThis.Hooks=oldHooks;
const choice={storageUserUuid:request.storageUserUuid,namespaceId:request.namespaceId},keys=["version","admission","attached","attempts","pending","settled","refused","capacityReached","lastCompleted","coordinator"];
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const hashed=bytes=>{const b=createHash("sha256").update(bytes).digest();return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
async function cryptoWith(value,run){const prior=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await run();}finally{if(prior)Object.defineProperty(globalThis,"crypto",prior);else delete globalThis.crypto;}}
function hookRegistry(){const handlers=new Map(),onCalls=[],offCalls=[];let next=0;return {handlers,onCalls,offCalls,on(event,fn){const id=++next;handlers.set(id,{event,fn});onCalls.push({event,id});return id;},off(event,id){offCalls.push({event,id});handlers.delete(id);}};}
async function environment(c,run){
 const prior={game:globalThis.game,Hooks:globalThis.Hooks},hooks=hookRegistry(),user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,active:false,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"campaignCommandStoreCandidate");return this.flag;}}),controller=user(gmId,4),storage=user(choice.storageUserUuid.slice(5),4),subject=user(subjectId,1),users=new Map([controller,storage,subject].map(u=>[u.id,u]));users.activeGM=controller;
 const actors=new Map(initial.store.entries.map(row=>{const id=row.actorUuid.slice(6);return [id,{id,uuid:row.actorUuid,documentName:"Actor",type:"driver",parent:null,pack:null,ownership:{default:c.case==="nonowner-hook-subject-refused"?0:3},get system(){throw Error("Bridge accessed Actor gameplay state");}}];})),messages=new Map(),writes=[],bridges=new Set(),releases=[];let sequence=0,callback=async text=>{storage.flag=text;return storage;};storage.flag=JSON.stringify(initial);storage.update=change=>{assert.deepEqual(Object.keys(change),["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);const text=change[Object.keys(change)[0]];writes.push(text);return callback(text);};
 const game=globalThis.game={ready:true,system:{id:"ballistic-asphalt"},world:{id:request.worldId},socket:{connected:true},paused:true,user:controller,users,actors,messages,encounter:{active:false},settings:{get:()=>game.encounter}};globalThis.Hooks=hooks;
 const selected=await select(choice),make=(s=selected)=>{const bridge=attach(s);bridges.add(bridge);return bridge;},message=(data=structuredClone(request))=>{const id="M"+String(++sequence).padStart(15,"0"),doc={id,uuid:`ChatMessage.${id}`,documentName:"ChatMessage",parent:null,pack:null,data,author:subject,getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,flag);return this.data;},update(){throw Error("Bridge wrote Chat state");},setFlag(){throw Error("Bridge wrote Chat flag");}};messages.set(id,doc);return doc;},emit=(doc,who=subjectId)=>[...hooks.handlers.values()].map(h=>h.fn(doc,{},who)),fire=async(doc,who=subjectId)=>Promise.all(emit(doc,who));
 try{return await run({game,hooks,controller,subject,storage,messages,selected,make,message,emit,fire,writes,calls:()=>writes.length,setCallback:fn=>{callback=fn;},releases});}
 finally{for(const release of releases)release();await Promise.allSettled([...bridges].map(b=>b.drain()));if(prior.game===undefined)delete globalThis.game;else globalThis.game=prior.game;if(prior.Hooks===undefined)delete globalThis.Hooks;else globalThis.Hooks=prior.Hooks;}
}
function invariant(bridge){const s=bridge.snapshot();assert.equal(s.pending+s.settled+s.refused,s.attempts);assert.deepEqual(Object.keys(s),keys);assert(Object.isFrozen(s)&&Object.isFrozen(s.coordinator)&&Object.isFrozen(s.coordinator.writer));return s;}
for(const c of cases)test(`prepared campaign hook bridge: ${c.case}`,{timeout:5000},()=>environment(c,async f=>{
 const {game,hooks,selected,make,message,emit,fire,storage}=f;
 if(c.case==="module-import-does-not-attach"){assert.equal(importReads,0);assert.equal(hooks.onCalls.length,0);return;}
 if(c.case==="new-bridge-stale-known-alias-refuses-before-register"){
  coordinator(selected);const p=await writer(selected).prepareEligible(await admit(selected,request,subjectId));assert.equal(f.calls(),c.setupCalls);assert.throws(()=>make(),e=>e.code==="command-selection-stale");assert.equal(hooks.onCalls.length,0);assert.equal(f.calls(),c.setupCalls);assert.equal(storage.flag,pendingText);await writer(p.selection).drain();return;
 }
 if(c.case==="new-bridge-refuses-closed-coordinator"){await coordinator(selected).drain();assert.throws(()=>make(),e=>e.code==="campaign-bridge-closed");assert.equal(hooks.onCalls.length,0);return;}
 if(c.case.startsWith("factory-refuses-")){
  if(c.case.includes("observer"))f.controller.role=1;if(c.case.includes("missing-hook"))globalThis.Hooks={};assert.throws(()=>make(c.case.includes("counterfeit")?structuredClone(selected):selected));assert.equal(hooks.onCalls.length,0);assert.equal(f.calls(),0);return;
 }
 const bridge=make(),originalHandler=[...hooks.handlers.values()][0].fn;
 const check=(attempts,settled,refused,admission="open",attached=true)=>{const s=invariant(bridge);assert.equal(s.attempts,attempts);assert.equal(s.pending,0);assert.equal(s.settled,settled);assert.equal(s.refused,refused);assert.equal(s.admission,admission);assert.equal(s.attached,attached);return s;};
 if(c.case==="factory-registers-one-handler"){assert.equal(make(),bridge);assert.equal(make(await select(choice)),bridge);assert.equal(hooks.onCalls.length,1);check(0,0,0);return;}
 if(c.case==="drained-factory-cannot-reattach"||c.case==="captured-old-callback-after-drain-is-inert"){
  const drained=bridge.drain();assert.equal(bridge.drain(),drained);assert.equal(hooks.handlers.size,0);await drained;assert.equal(make(),bridge);await originalHandler(message(),{},subjectId);assert.equal(hooks.onCalls.length,1);assert.equal(f.calls(),0);check(0,0,0,"closed",false);return;
 }
 if(c.case==="drain-detaches-captured-hook-registry"){const replacement=globalThis.Hooks=hookRegistry();await bridge.drain();assert.equal(hooks.handlers.size,0);assert.equal(hooks.offCalls.length,1);assert.equal(replacement.offCalls.length,0);check(0,0,0,"closed",false);return;}
 if(c.case==="replaced-game-detaches-old-bridge"||c.case==="old-bridge-factory-observes-replaced-game"){
  globalThis.game={...game};if(c.case.startsWith("old-bridge"))assert.equal(make(),bridge);else await originalHandler(message(),{},subjectId);await bridge.drain();assert.equal(hooks.handlers.size,0);assert.equal(f.calls(),0);check(0,0,0,"closed",false);return;
 }
 if(["foreign-flag-ignored","legacy-command-ignored","missing-request-ignored","cloned-message-ignored","foreign-collection-message-ignored","wrong-message-uuid-ignored","embedded-or-compendium-message-ignored"].includes(c.case)){
  const doc=message();if(c.case.includes("flag")||c.case.includes("legacy")||c.case.includes("missing"))doc.data=undefined;if(c.case.includes("foreign-flag"))doc.flags={foreign:request};if(c.case.includes("legacy"))doc.flags={"ballistic-asphalt":{command:request,status:"pending"}};
  if(c.case.includes("cloned"))await fire({...doc});else if(c.case.includes("foreign-collection")){game.messages.delete(doc.id);await fire(doc);}else if(c.case.includes("wrong-message")){doc.uuid="ChatMessage.ZZZZZZZZZZZZZZZZ";await fire(doc);}else if(c.case.includes("embedded")){doc.parent={};await fire(doc);doc.parent=null;doc.pack="test.pack";await fire(doc);}else await fire(doc);
  assert.equal(f.calls(),0);check(0,0,0);return;
 }
 if(c.case==="foreign-messages-do-not-consume-attempt-capacity"){
  for(let i=0;i<1025;i++){const doc=message();doc.data=undefined;await fire(doc);}check(0,0,0);assert.equal(invariant(bridge).capacityReached,false);await fire(message(null));check(1,0,1);assert.equal(f.calls(),0);return;
 }
 if(["present-empty-request-refused","malformed-request-refused","claimed-requester-field-refused","invalid-hook-subject-refused","missing-hook-subject-refused","nonowner-hook-subject-refused"].includes(c.case)){
  const values=c.case.startsWith("present-empty")?[null,"",0,false]:[c.case.startsWith("malformed")?{version:1}:c.case.startsWith("claimed")?{...request,requesterId:subjectId}:structuredClone(request)];for(const value of values){if(c.case.startsWith("missing-hook"))await originalHandler(message(value),{});else await fire(message(value),c.case.startsWith("invalid")?`User.${subjectId}`:subjectId);}const s=check(values.length,0,values.length);if(c.case.startsWith("missing-hook"))assert.equal(s.lastCompleted.code,"request-admission-subject");assert.equal(f.calls(),0);return;
 }
 if(["owner-hook-two-writes","gm-hook-owner-author-uses-gm","owner-hook-gm-author-uses-owner","message-author-getter-is-not-read","old-selection-alias-retrieves-same-bridge","exact-later-duplicate-is-zero-write","changed-later-duplicate-refused","other-subject-later-duplicate-refused","diagnostic-snapshots-are-bounded-detached-frozen"].includes(c.case)){
  const doc=message();let authorReads=0;if(c.case.includes("author-getter"))for(const key of ["author","user","content","speaker","whisper"])Object.defineProperty(doc,key,{get(){authorReads++;throw Error("Transport read claimed author/prose");}});if(c.case.startsWith("owner-hook-gm"))doc.author=f.controller;
  const who=c.case.startsWith("gm-hook")?gmId:subjectId;await fire(doc,who);assert.equal(storage.flag,who===gmId?gmSettledText:settledText);assert.deepEqual(f.writes,who===gmId?[gmPendingText,gmSettledText]:[pendingText,settledText]);assert.equal(authorReads,0);check(1,1,0);
  if(c.case.startsWith("old-selection")){assert.equal(make(selected),bridge);assert.equal(hooks.onCalls.length,1);return;}
  if(c.case.includes("later-duplicate")){const later=message();if(c.case.startsWith("changed"))later.data.payload.periodId="changed-work-period";await fire(later,c.case.startsWith("other-subject")?gmId:subjectId);assert.equal(f.calls(),2);check(2,c.case.startsWith("exact")?2:1,c.case.startsWith("exact")?0:1);assert.equal(storage.flag,settledText);return;}
  if(c.case.startsWith("diagnostic")){const s=invariant(bridge);assert(Object.isFrozen(s.lastCompleted));assert.deepEqual(Object.keys(s.lastCompleted),["messageUuid","disposition","code","failureType"]);for(const text of [request.id,request.payload.periodId,"fundsDollars","storageUserUuid"])assert(!JSON.stringify(s).includes(text));assert.throws(()=>{s.lastCompleted.disposition="changed";},TypeError);assert.throws(()=>{s.coordinator.writer.acknowledged.push("changed");},TypeError);assert.notEqual(bridge.snapshot(),s);}return;
 }
 if(c.case==="prepare-cancellation-detaches"||c.case==="commit-applied-rejection-detaches"){
  f.setCallback(async text=>{if(c.case.startsWith("prepare"))return undefined;storage.flag=text;if(f.calls()===2)throw Error("Original applied native response rejection");return storage;});await fire(message());await bridge.drain();check(1,0,1,"closed",false);assert.equal(f.calls(),c.calls);assert.equal(storage.flag,c.case.startsWith("prepare")?JSON.stringify(initial):settledText);assert.deepEqual(bridge.snapshot().coordinator.writer.uncertain,[c.case.startsWith("prepare")?"write-1":"write-2"]);return;
 }
 if(["initial-falsy-refusal-is-handled","error-code-getter-is-not-invoked","diagnostic-reflection-proxy-is-handled","diagnostic-code-domain-omits-arbitrary-values"].includes(c.case)){
  let reads=0,trapReads=0;const makeError=value=>Object.assign(new Error("Original private prose omitted from diagnostics"),{code:value}),errors=c.case.includes("domain")?[...codes.map(makeError),...['a'.repeat(65),'A_PRIVATE_CODE','Original private prose',"unrecognized-code",7,null,{},new String(codes[0])].map(makeError)]:[c.case.startsWith("initial-falsy")?0:c.case.includes("reflection")?new Proxy({},{getOwnPropertyDescriptor(){trapReads++;invariant(bridge);throw Error("Descriptor trap failed");}}):Object.defineProperty(new Error("Original private prose"),"code",{get(){reads++;throw Error("Getter read");}})];
  for(let i=0;i<errors.length;i++){await cryptoWith({subtle:{digest:()=>Promise.reject(errors[i])}},()=>fire(message()));const s=check(i+1,0,i+1);assert.equal(s.lastCompleted.code,c.case.includes("domain")&&i<codes.length?codes[i]:null);assert(!JSON.stringify(s).includes("Original private prose"));}assert.equal(reads,0);assert.equal(trapReads,c.case.includes("reflection")?1:0);assert.equal(f.calls(),0);return;
 }
 if(c.case==="stale-retained-selection-detaches"){game.paused=false;await fire(message());await bridge.drain();check(1,0,1,"closed",false);assert.equal(f.calls(),0);return;}
 const started=deferred(),release=deferred();f.releases.push(release.resolve);let hashes=0,afterPrepare=0,holding=false,drained,drainDone=false;
 await cryptoWith({subtle:{async digest(name,bytes){assert.equal(name,"SHA-256");const copy=Buffer.from(bytes);hashes++;if(f.calls()===1)afterPrepare++;const postPrepare=c.case.includes("prepare-posthash"),commitPre=c.case.includes("commit-prehash")||c.case.startsWith("postprepare-falsy"),commitPost=c.case.includes("commit-posthash"),at=postPrepare?f.calls()===1&&afterPrepare===1:commitPre?f.calls()===1&&afterPrepare===2:commitPost?f.calls()===2:hashes===1;if(c.case.startsWith("postprepare-falsy")&&at)throw 0;if(at&&!holding){holding=true;started.resolve();if(c.case.startsWith("reentrant")){drained=bridge.drain();drained.then(()=>{drainDone=true;});}await release.promise;}return hashed(copy);}}},async()=>{
  const first=message(),jobs=emit(first);
  if(c.case==="later-request-mutation-cannot-redirect"){assert.equal(holding,true);first.data.id="changed-after-hook";first.data.payload.periodId="changed-after-hook";first.data.expectedStoreRevision=9;}
  if(c.case.startsWith("postprepare-falsy")){await Promise.all(jobs);await bridge.drain();check(1,0,1,"closed",false);assert.equal(f.calls(),1);assert.equal(storage.flag,pendingText);return;}
  await started.promise;
  try{
   assert.equal(invariant(bridge).pending,1);
   if(c.case==="attempt-capacity-closes-and-waits"){
    assert.equal(limits.attempts,1024);const others=[];for(let i=1;i<=1024;i++)others.push(...emit(message({invalid:true})));await Promise.all(others);const s=invariant(bridge);assert.equal(s.attempts,1024);assert.equal(s.pending,1);assert.equal(s.refused,1023);assert.equal(s.capacityReached,true);assert.equal(s.attached,false);drained=bridge.drain();drained.then(()=>{drainDone=true;});await Promise.resolve();assert.equal(drainDone,false);
   }else if(c.case==="concurrent-request-refused-as-busy"||c.case==="completion-order-counts-are-explicit"){
    const later=message({...structuredClone(request),id:"other-request"});await fire(later);const s=invariant(bridge);assert.equal(s.lastCompleted.messageUuid,later.uuid);assert.equal(s.lastCompleted.code,"campaign-coordinator-busy");assert.equal(s.pending,1);assert.equal(s.refused,1);
   }else if(c.case==="initial-subject-drift-can-remain-attached")f.subject.role=2;
   else if(c.case.startsWith("drain-")||c.case.startsWith("reentrant-")){drained??=bridge.drain();drained.then(()=>{drainDone=true;});assert.equal(hooks.handlers.size,0);assert.equal(invariant(bridge).attached,false);await Promise.resolve();assert.equal(drainDone,false);}
   else assert.equal(c.case,"later-request-mutation-cannot-redirect",`Unimplemented prepared bridge case: ${c.case}`);
  }finally{release.resolve();}
  await Promise.all(jobs);if(drained){const s=await drained;assert.equal(s.pending,0);assert.equal(drainDone,true);assert.equal(s.admission,"closed");}
  if(c.case==="concurrent-request-refused-as-busy"||c.case==="completion-order-counts-are-explicit"){const s=check(2,1,1);assert.equal(s.lastCompleted.messageUuid,first.uuid);assert.equal(storage.flag,settledText);assert.equal(f.calls(),2);return;}
  if(c.case==="attempt-capacity-closes-and-waits"){check(1024,0,1024,"closed",false);assert.equal(f.calls(),0);return;}
  if(c.case==="later-request-mutation-cannot-redirect"){check(1,1,0);assert.equal(storage.flag,settledText);assert.equal(f.calls(),2);return;}
  if(c.case==="initial-subject-drift-can-remain-attached"){check(1,0,1);assert.equal(f.calls(),0);assert.equal(bridge.snapshot().lastCompleted.code,"request-admission-stale");await fire(message());check(2,1,1);assert.equal(storage.flag,settledText);return;}
  const committed=c.case.includes("commit-posthash");check(1,committed?1:0,committed?0:1,"closed",false);assert.equal(f.calls(),c.calls);assert.equal(storage.flag,committed?settledText:c.calls===1?pendingText:JSON.stringify(initial));
 });
}));
for(const c of teardownCases)test(`prepared hook teardown correction: ${c.case}`,{timeout:5000},()=>environment(c,async f=>{
 const {hooks,make,message,emit}=f;
 if(c.case==="off-reentry-reuses-published-drain"){
  let bridge,nested,calls=0;const original=hooks.off;hooks.off=function(...args){calls++;if(calls===1)nested=bridge.drain();return original.apply(this,args);};bridge=make();const outer=bridge.drain();assert.equal(nested,outer);assert.equal(bridge.drain(),outer);await outer;assert.equal(calls,1);assert.equal(hooks.offCalls.length,1);assert.equal(hooks.handlers.size,0);assert.equal(invariant(bridge).admission,"closed");assert.equal(f.calls(),0);return;
 }
 if(c.case==="descriptor-trap-drain-joins-current-job"){
  const bridge=make();let drained,done=false,reads=0;const proxy=new Proxy({},{getOwnPropertyDescriptor(){reads++;const s=invariant(bridge);assert.equal(s.pending,1);assert.equal(s.refused,0);drained=bridge.drain();drained.then(()=>{done=true;});assert.equal(done,false);throw Error("Original descriptor trap rejection");}});
  await cryptoWith({subtle:{digest:()=>Promise.reject(proxy)}},async()=>{await Promise.all(emit(message()));const s=await drained;assert.equal(done,true);assert.equal(s.pending,0);assert.equal(s.refused,1);assert.equal(s.lastCompleted.code,null);assert.equal(s.admission,"closed");assert.equal(s.attached,false);assert.equal(reads,1);assert.equal(f.calls(),0);invariant(bridge);});return;
 }
 const detachError=new Error("Original native teardown failure"),started=deferred(),release=deferred();f.releases.push(release.resolve);let offCalls=0;hooks.off=()=>{offCalls++;throw detachError;};const bridge=make(),handler=[...hooks.handlers.values()][0].fn;
 await cryptoWith({subtle:{async digest(_name,bytes){const copy=Buffer.from(bytes);started.resolve();await release.promise;return hashed(copy);}}},async()=>{
  const jobs=emit(message());await started.promise;let settled=false,reason;const drained=bridge.drain();drained.then(()=>{settled=true;},error=>{settled=true;reason=error;});
  try{assert.equal(invariant(bridge).pending,1);assert.equal(bridge.snapshot().admission,"closed");assert.equal(bridge.snapshot().attached,true);assert.equal(bridge.drain(),drained);await handler(message(),{},subjectId);assert.equal(bridge.snapshot().attempts,1);await Promise.resolve();assert.equal(settled,false);}finally{release.resolve();}
  await Promise.all(jobs);await assert.rejects(drained,error=>error===detachError);assert.equal(reason,detachError);assert.equal(settled,true);const s=invariant(bridge);assert.equal(s.pending,0);assert.equal(s.refused,1);assert.equal(s.attached,true);assert.equal(s.admission,"closed");assert.equal(offCalls,1);assert.equal(f.calls(),0);
 });
}));
