// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {campaignReviewChoices as choices,CAMPAIGN_RAW_PREVIEW_LIMIT} from "../module/services/campaign-review.mjs";
import {readCampaignRecordReview as read} from "../module/services/campaign-command-review.mjs";
import {createHash} from "node:crypto";
import {COMMAND_CAPACITY_PENDING as capacity} from "./fixtures/campaign-command-capacity.mjs";

import {COMMAND_REVIEW_CHOICE as choice,COMMAND_REVIEW_ROOTS as roots,COMMAND_REVIEW_CASES as cases,COMMAND_REVIEW_UI_CASES as uiCases,COMMAND_REVIEW_RENDER_CONTEXT_CASES as renderCases} from "./fixtures/campaign-command-review.mjs";
const {initial,pending:USER_STORE_PENDING,settled:USER_STORE_SETTLED,multi}=roots;

import {CAMPAIGN_REVIEW_LIMITS as limits} from "./fixtures/campaign-review.mjs";
const reason=expected=>error=>error.code===expected;
function fixture(base){
  let writes=0;const reads=[],forbid=()=>{writes++;throw Error("Review must never mutate native documents");};
  const user=(id,role)=>({id,uuid:`User.${id}`,name:`Account ${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.ok(["campaignUserStoreCandidate","campaignCommandStoreCandidate"].includes(key));reads.push({id,key});return key==="campaignCommandStoreCandidate"?this.flag:this.flagV1;},update:forbid,delete:forbid,setFlag:forbid});
  const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),owner=user("aBlwivwKw60eagRF",1),users=new Map([controller,storage,owner].map(u=>[u.id,u]));users.activeGM=controller;
  const actors=new Map(base.store.entries.map(entry=>{const id=entry.actorUuid.slice(6);return [id,{id,uuid:entry.actorUuid,name:`Driver ${id}`,documentName:"Actor",parent:null,pack:null,type:"driver",update:forbid,delete:forbid}];}));
  storage.flag=JSON.stringify(base);
  const game={ready:true,world:{id:base.store.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors,settings:{get:()=>({active:false}),set:forbid}};
  return {game,controller,storage,owner,actors,reads,user,writes:()=>writes};
}
for(const c of cases.slice(0,42))test(`prepared command-history review: ${c.case}`,async()=>{
  const previous=globalThis.game,base=c.case.includes("nonfirst")?multi:c.case==="pending-intent"?USER_STORE_PENDING:c.case==="settled-receipt"?USER_STORE_SETTLED:initial,f=fixture(base);globalThis.game=f.game;let input=choice,getterCalls=0;
  try{
    switch(c.case){
      case "canonical-inactive-gm":f.game.users.activeGM=f.storage;break;
      case "assistant-gm":f.controller.role=3;break;
      case "active-encounter-unpaused":f.game.paused=false;f.game.settings.get=()=>({active:true});break;
      case "non-gm":f.game.user=f.owner;break;
      case "counterfeit-current-user":f.game.user={...f.controller};break;
      case "unsupported-current-role":f.controller.role=5;break;
      case "disconnected-game":f.game.socket.connected=false;break;
      case "game-not-ready":f.game.ready=false;break;
      case "different-system":f.game.system.id="other";break;
      case "missing-world":delete f.game.world;break;
      case "missing-choice":input=null;break;
      case "missing-namespace":input={...choice,namespaceId:""};break;
      case "overlong-namespace-retained":input={...choice,namespaceId:"a".repeat(65)};break;
      case "extra-choice-field":input={...choice,extra:true};break;
      case "getter-choice-field":input={...choice};Object.defineProperty(input,"namespaceId",{enumerable:true,get(){getterCalls++;return choice.namespaceId;}});break;
      case "missing-storage-user":f.game.users.delete(f.storage.id);break;
      case "counterfeit-storage-user":f.storage.documentName="Actor";break;
      case "non-gm-storage-user":f.storage.role=1;break;
      case "flag-undefined":f.storage.flag=undefined;break;
      case "flag-null":f.storage.flag=null;break;
      case "flag-object":f.storage.flag={version:2};break;
      case "flag-empty-string":f.storage.flag="";break;
      case "flag-malformed-string":f.storage.flag="{broken";break;
      case "flag-future-version":f.storage.flag=f.storage.flag.replace('"version":1','"version":2');break;
      case "flag-noncanonical":f.storage.flag=" "+f.storage.flag;break;
      case "flag-wrong-namespace":input={...choice,namespaceId:"other"};break;
      case "flag-wrong-world":f.game.world.id="other";break;
      case "flag-wrong-storage-user":f.storage.flag=f.storage.flag.replace(choice.storageUserUuid,f.controller.uuid);break;
      case "flag-over-text-limit":f.storage.flag="x".repeat(262145);break;
      case "raw-preview-at-bound":case "raw-preview-over-bound":f.storage.flag="x".repeat(c.count);break;
      case "raw-crlf-bom-and-nonascii":f.storage.flag="\uFEFFline one\r\né中文\r\n";break;
      case "raw-lone-surrogate":f.storage.flag="x\uD800y\uDC00";break;
      case "raw-preview-surrogate-pair-boundary":f.storage.flag="x".repeat(4095)+"😀end";break;
      case "missing-nonfirst-actor":{const ids=[...f.actors.keys()].sort();f.actors.delete(ids[1]);break;}
      case "nondriver-nonfirst-actor":{const ids=[...f.actors.keys()].sort();f.actors.get(ids[1]).type="vehicle";break;}
      case "malicious-names-and-raw-text":f.storage.name='<img src=x onerror="alert(1)">';[...f.actors.values()][0].name='<script>bad()</script>';f.storage.flag="<script>not markup</script>";break;
    }
    const original=f.storage.flag;
    if(c.expected.startsWith("review-"))await assert.rejects(()=>read(input),reason(c.expected));
    else{
      const result=await read(input);assert.equal(Object.isFrozen(result),true);assert.equal(result.rawText,typeof original==="string"?original:null);
      if(c.download!==undefined)assert.equal(result.download!==null,c.download);
      if(["missing","nontext","unsupported"].includes(c.expected))assert.equal(result.status,c.expected);
      if(c.expected==="review")assert.equal(result.status,"supported");
      if(["complete","truncated"].includes(c.expected)){assert.equal(result.rawPreview.length,4096);assert.equal(result.truncated,c.expected==="truncated");}
      if(c.expected==="no-split-pair"){assert.equal(result.rawPreview,"x".repeat(4095));assert.equal(result.truncated,true);}
      if(c.expected==="json-string-roundtrip"){assert.equal(result.download.format,"json-string");assert.equal(JSON.parse(Buffer.from(result.download.text,"utf8").toString("utf8")),original);}
      else if(result.download){assert.equal(result.download.format,"utf8-text");assert.equal(Buffer.from(result.download.text,"utf8").toString("utf8"),original);}
      if(c.expected.startsWith("retained-")){assert.equal(result.entries.length,2);assert.equal(result.entries[1].relationship,c.expected==="retained-missing"?"missing":"nondriver");}
      if(c.case==="pending-intent"||c.case==="settled-receipt"){assert.equal(result.entries[0].state.resources.fundsDollars,c.fundsDollars);assert.equal(Boolean(result.entries[0].pending),c.case==="pending-intent");assert.equal(result.entries[0].receipts.length,c.case==="settled-receipt"?1:0);}
      if(c.expected==="captured-text-retained"){if(c.case==="storage-deleted-after-review")f.game.users.delete(f.storage.id);else f.storage.flag="changed";assert.equal(result.rawText,original);assert.equal(result.download.text,original);}
      if(c.expected==="escaped"){assert.ok(choices().some(row=>row.label.includes(f.storage.name)));assert.equal(result.rawPreview,original);}
    }
    assert.equal(getterCalls,0);assert.equal(f.writes(),0);
    if(c.case==="overlong-namespace-retained")assert.equal(input.namespaceId.length,65);
    if(!["external-change-after-review","storage-deleted-after-review"].includes(c.case))assert.equal(f.storage.flag,original);
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("choice lists expose only canonical GM accounts and every download keeps its format",()=>{
  const previous=globalThis.game,f=fixture(initial);globalThis.game=f.game;
  try{assert.equal(choices().length,2);f.storage.role=1;assert.equal(choices().length,1);f.controller.role=1;assert.throws(choices,reason("review-controller"));}
  finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
  assert.equal(CAMPAIGN_RAW_PREVIEW_LIMIT,limits.rawPreview);
  const frozen=v=>{if(v&&typeof v==="object"){assert.ok(Object.isFrozen(v));Object.values(v).forEach(frozen);}};[cases,uiCases,limits].forEach(frozen);
});
test("throwing native reads expose a refusal without exporting another reviewed value",async()=>{
  const previous=globalThis.game,f=fixture(initial);globalThis.game=f.game;
  try{const before=await read(choice);f.storage.getFlag=()=>{throw Error("Unavailable");};await assert.rejects(()=>read(choice),reason("review-unavailable"));assert.equal(before.rawText,f.storage.flag);assert.equal(f.writes(),0);}
  finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});

async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
async function heldReview(fn){
 let release,calls=0;const error=new Error("held native crypto rejection");
 return withCrypto({subtle:{digest(algorithm,bytes){assert.equal(algorithm,"SHA-256");calls++;const captured=Buffer.from(bytes);return new Promise((resolve,reject)=>{release=fail=>{if(fail)return reject(error);const hash=createHash("sha256").update(captured).digest();resolve(hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength));};});}}},()=>fn({release:fail=>release(fail),calls:()=>calls,error}));
}
for(const c of cases.slice(42))test(`prepared complete request review: ${c.case}`,async()=>{
 const previous=globalThis.game,base=c.case==="sixty-four-requests-retained-in-order"?capacity:USER_STORE_PENDING,f=fixture(base),input={...choice};globalThis.game=f.game;
 try{
  switch(c.case){
   case "unknown-record-kind":case "missing-record-kind":case "record-kind-coercion-refused":{
    let coercions=0;if(c.case==="missing-record-kind")delete input.recordKind;else input.recordKind=c.case==="unknown-record-kind"?"future-kind":{toString(){coercions++;return "commands";}};
    await assert.rejects(()=>read(input),reason(c.expected));assert.equal(coercions,0);assert.deepEqual(f.reads,[]);break;
   }
   case "kind-aware-choice-accessors-refused":{
    let getters=0;for(const key of ["recordKind","storageUserUuid","namespaceId"]){const bad={...input};Object.defineProperty(bad,key,{enumerable:true,get(){getters++;return input[key];}});await assert.rejects(()=>read(bad),reason(c.expected));}assert.equal(getters,0);assert.deepEqual(f.reads,[]);break;
   }
   case "kind-aware-choice-extras-refused":for(const bad of [{...input,extra:1},{...input,[Symbol("extra")]:1},Object.assign(Object.create({}),input)])await assert.rejects(()=>read(bad),reason(c.expected));break;
   case "settlement-kind-reads-only-settlement-flag":{
    f.storage.flagV1=JSON.stringify(initial.store);input.recordKind="settlement";const result=await read(input);assert.equal(result.status,"supported");assert.equal(result.recordKind,"settlement");assert.equal(result.rawText,f.storage.flagV1);assert.equal(result.download.filename,`campaign-review-${f.storage.id}.txt`);assert.deepEqual(f.reads,[{id:f.storage.id,key:"campaignUserStoreCandidate"}]);break;
   }
   case "commands-kind-reads-only-command-flag":{
    f.storage.flagV1="invalid other record";const result=await read(input);assert.equal(result.status,"supported");assert.equal(result.recordKind,"commands");assert.equal(result.download.filename,`campaign-command-review-${f.storage.id}.txt`);assert.deepEqual(f.reads,[{id:f.storage.id,key:"campaignCommandStoreCandidate"}]);break;
   }
   case "missing-selected-flag-never-falls-back":f.storage.flag=undefined;f.storage.flagV1=JSON.stringify(initial.store);{const result=await read(input);assert.equal(result.status,"missing");assert.equal(result.download,null);assert.deepEqual(f.reads,[{id:f.storage.id,key:"campaignCommandStoreCandidate"}]);}break;
   case "complete-original-request-metadata":{
    const result=await read(input),row=result.requests[0];assert.equal(result.status,"supported");assert.equal(result.revision,c.currentStoreRevision);assert.equal(row.number,1);assert.equal(row.binding.request.expectedStoreRevision,c.originalStoreRevision);assert.deepEqual(row.binding,USER_STORE_PENDING.requests[0].binding);assert.equal(row.digest,USER_STORE_PENDING.requests[0].digest);assert.equal(row.requesterName,f.controller.name);assert.equal(row.pending,true);assert.equal(result.entries[0].state.resources.fundsDollars,"0.25");assert.ok([result,result.requests,row,row.binding].every(Object.isFrozen));break;
   }
   case "bad-digest-retains-raw-no-projection":{
    const bad=structuredClone(base);bad.requests[0].digest="sha256-v1:"+"0".repeat(64);f.storage.flag=JSON.stringify(bad);const result=await read(input);assert.equal(result.status,"unsupported");assert.deepEqual(result.entries,[]);assert.equal(result.requests,undefined);assert.equal(result.rawText,f.storage.flag);assert.equal(result.download.text,f.storage.flag);break;
   }
   case "crypto-unavailable-retains-raw":case "crypto-rejected-retains-raw":{
    await withCrypto(c.case.includes("unavailable")?undefined:{subtle:{digest:()=>Promise.reject(Error("native crypto failed"))}},async()=>{const result=await read(input);assert.equal(result.status,"unsupported");assert.equal(result.rawText,f.storage.flag);assert.equal(result.download.text,f.storage.flag);assert.deepEqual(result.entries,[]);assert.equal(result.requests,undefined);});break;
   }
   case "empty-envelope-without-crypto":{
    f.storage.flag=JSON.stringify({...initial,store:{...initial.store,entries:[]}});await withCrypto(undefined,async()=>{const result=await read(input);assert.equal(result.status,"supported");assert.deepEqual(result.entries,[]);assert.deepEqual(result.requests,[]);});break;
   }
   case "recorded-requester-absent":f.game.user=f.storage;f.game.users.delete(f.controller.id);{const result=await read(input);assert.equal(result.status,"supported");assert.equal(result.requests[0].requesterName,null);assert.equal(result.requests[0].binding.requesterId,f.controller.id);}break;
   case "sixty-four-requests-retained-in-order":{
    input.storageUserUuid=capacity.store.storageUserUuid;f.controller.flag=JSON.stringify(capacity);const result=await read(input);assert.equal(result.status,"supported");assert.equal(result.requests.length,c.count);assert.deepEqual(result.requests.map(r=>r.number),Array.from({length:64},(_,i)=>i+1));assert.deepEqual(result.requests.map(r=>({binding:r.binding,digest:r.digest})),capacity.requests);assert.equal(result.requests.at(-1).pending,true);assert.ok(result.requests.slice(0,-1).every(r=>!r.pending));assert.equal(result.entries.length,16);break;
   }
   default:{
    const requesterCase=c.case.startsWith("requester-");if(requesterCase)f.game.user=f.storage;const original=f.storage.flag,actor=[...f.actors.values()][0],name=actor.name,requesterLabel=f.controller.name;
    await heldReview(async hold=>{
     const operation=read(input);operation.catch(()=>{});assert.equal(hold.calls(),1);
     switch(c.case){
      case "flag-changed-during-hash-retains-captured-text":f.storage.flag="changed after capture";break;
      case "storage-deleted-during-hash-retains-snapshot":f.game.users.delete(f.storage.id);break;
      case "storage-demoted-during-hash-retains-snapshot":f.storage.role=1;break;
      case "actor-name-changed-during-hash-retains-label":actor.name="Changed later";break;
      case "requester-renamed-during-hash-retains-label":f.controller.name="Requester renamed later";break;
      case "requester-deleted-during-hash-retains-label":f.game.users.delete(f.controller.id);break;
      case "current-gm-lost-during-hash":case "current-gm-loss-with-crypto-rejection":f.controller.role=1;break;
      case "current-gm-reference-changed-during-hash":{const next=f.user(f.controller.id,4);f.game.users.set(next.id,next);f.game.user=next;break;}
      case "world-changed-during-hash":f.game.world.id="another-world";break;
      case "game-replaced-during-hash":globalThis.game={...f.game};break;
      case "disconnected-during-hash":f.game.socket.connected=false;break;
      case "same-reference-supported-role-change-during-hash":f.controller.role=3;break;
      case "inspection-admission-state-changed-during-hash":f.game.users.activeGM=f.storage;f.game.paused=false;f.game.settings.get=()=>({active:true});break;
      default:assert.fail("Unimplemented prepared review case "+c.case);
     }
     hold.release(c.case==="current-gm-loss-with-crypto-rejection");
     if(c.expected.startsWith("review-"))await assert.rejects(()=>operation,reason(c.expected));
     else{const result=await operation;assert.equal(result.status,"supported");assert.equal(result.rawText,original);assert.equal(result.download.text,original);assert.equal(result.entries[0].name,name);assert.equal(result.requests[0].requesterName,requesterLabel);}
    });
   }
  }
  assert.equal(f.writes(),0);
 }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("all kind-aware review cases and render-context combinations are unique and frozen",()=>{
 assert.equal(cases.length,71);assert.equal(new Set(cases.map(c=>c.case)).size,71);assert.equal(uiCases.length,43);assert.equal(new Set(uiCases).size,43);assert.equal(renderCases.length,12);assert.equal(new Set(renderCases.map(c=>`${c.change}:${c.outcome}`)).size,12);
});
test("kind-aware structured review requires no canvas and preserves command JSON-string downloads",async()=>{
 const previous=globalThis.game,oldCanvas=Object.getOwnPropertyDescriptor(globalThis,"canvas"),f=fixture(USER_STORE_PENDING);globalThis.game=f.game;Object.defineProperty(globalThis,"canvas",{configurable:true,get(){throw Error("Review accessed canvas");}});
 try{assert.equal((await read(choice)).status,"supported");f.storage.flag="x\uD800";const result=await read(choice);assert.equal(result.download.filename,`campaign-command-review-${f.storage.id}.json`);assert.equal(JSON.parse(result.download.text),f.storage.flag);assert.equal(f.writes(),0);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;if(oldCanvas)Object.defineProperty(globalThis,"canvas",oldCanvas);else delete globalThis.canvas;}
});
for(const rejected of [undefined,null,false,0,""])test(`falsy crypto rejection ${String(rejected)} never exposes structured data`,async()=>{
 const previous=globalThis.game,f=fixture(USER_STORE_PENDING);globalThis.game=f.game;
 try{await withCrypto({subtle:{digest:()=>Promise.reject(rejected)}},async()=>{const result=await read(choice);assert.equal(result.status,"unsupported");assert.deepEqual(result.entries,[]);assert.equal(result.requests,undefined);assert.equal(result.download.text,f.storage.flag);assert.equal(result.rawText,f.storage.flag);assert.equal(f.writes(),0);});}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("arbitrary verification rejection diagnostics are neither read nor coerced",async()=>{
 const previous=globalThis.game,f=fixture(USER_STORE_PENDING);globalThis.game=f.game;let accesses=0;const rejected=new Proxy({},{get(){accesses++;throw Error("Untrusted rejection getter");},getOwnPropertyDescriptor(){accesses++;throw Error("Untrusted rejection descriptor");}});
 try{await withCrypto({subtle:{digest:()=>Promise.reject(rejected)}},async()=>{const result=await read(choice);assert.equal(result.status,"unsupported");assert.deepEqual(result.entries,[]);assert.equal(result.requests,undefined);assert.equal(result.download.text,f.storage.flag);assert.equal(accesses,0);});}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
for(const rejected of [undefined,null,false,0,""])test(`context loss overrides falsy crypto rejection ${String(rejected)}`,async()=>{
 const previous=globalThis.game,f=fixture(USER_STORE_PENDING);globalThis.game=f.game;let reject;
 try{await withCrypto({subtle:{digest:()=>new Promise((_,refuse)=>{reject=refuse;})}},async()=>{const operation=read(choice);assert.equal(typeof reject,"function");f.controller.role=1;reject(rejected);await assert.rejects(()=>operation,reason("review-controller"));assert.equal(f.writes(),0);});}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
