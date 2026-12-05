// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {admitCommandStoreData as data,decodeCommandStoreData,encodeCommandStoreData,COMMAND_STORE_LIMITS} from "../module/data-models/campaign-command-store.mjs";
import {admitCommandStore as admit,createCommandStore as create,encodeCommandStore as encode,decodeCommandStore as decode,prepareCommandStoreMechanic as prepare,commitCommandStoreMechanic as commit} from "../module/services/campaign-command-store.mjs";
import {COMMAND_STORE_CONTEXT as context,COMMAND_STORE_BINDING as binding,COMMAND_STORE_INITIAL as initial,COMMAND_STORE_PENDING as pending,COMMAND_STORE_SETTLED as settled,COMMAND_STORE_INITIAL_TEXT as initialText,COMMAND_STORE_PENDING_TEXT as pendingText,COMMAND_STORE_SETTLED_TEXT as settledText,COMMAND_STORE_CASES as cases,COMMAND_STORE_HISTORY_PENDING as history,COMMAND_STORE_TEXT_CASES as textCases,preparedCommandStoreText as padded} from "./fixtures/campaign-command-store.mjs";
import {COMMAND_CAPACITY_PENDING as capacity} from "./fixtures/campaign-command-capacity.mjs";
const clone=structuredClone,reason=code=>e=>e.code===code,hash=b=>"sha256-v1:"+createHash("sha256").update("ballistic-asphalt/campaign-request/v1\n"+JSON.stringify(b)).digest("hex");
async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
async function heldMutation(initialStore,isNew){
 let release,captured;const caller=clone(initialStore),request=clone(binding),ctx=clone(context),crypto={subtle:{digest(algorithm,bytes){assert.equal(algorithm,"SHA-256");assert.equal(release,undefined);captured=Buffer.from(bytes);return new Promise(resolve=>{release=()=>{const h=createHash("sha256").update(captured).digest();resolve(h.buffer.slice(h.byteOffset,h.byteOffset+h.byteLength));};});}}};
 return withCrypto(crypto,async()=>{
  const operation=prepare(caller,request,ctx);while(!release)await Promise.resolve();
  caller.store.worldId="mutated-world";request.request.id="mutated-request";request.request.payload.periodId="mutated-period";ctx.worldId="mutated-context";if(caller.requests[0])caller.requests[0].binding.request.id="mutated-retained";
  release();const result=await operation;assert.deepEqual(result.store,pending);assert.equal(result.disposition,isNew?"prepared":"pending");assert.equal(result.binding.request.id,binding.request.id);return result;
 });
}
for(const c of cases)test(`prepared command-store policy: ${c.case}`,async()=>{
 let value=clone(pending),request=clone(binding),guard=1,ctx=clone(context),fn=prepare,raw=null,getters=0;
 switch(c.case){
  case "fresh-initial-creation":assert.deepEqual(await create(ctx,initial.store.entries),initial);return;
  case "prepare-original-request":value=clone(initial);break;
  case "commit-retains-original-root-precondition":fn=commit;break;
  case "pending-retry-original-request":break;
  case "settled-prepare-original-request":value=clone(settled);break;
  case "settled-commit-old-valid-guard":value=clone(settled);fn=commit;guard=0;break;
  case "matching-commit-malformed-guard":for(const bad of [undefined,null,"2",NaN,Infinity,-1,-0,1.5,Number.MAX_SAFE_INTEGER+1])await assert.rejects(()=>commit(settled,binding,bad,ctx),reason(c.expected));return;
  case "pending-commit-stale-current-guard":fn=commit;guard=0;break;
  case "changed-original-root-precondition":request.request.expectedStoreRevision=1;break;
  case "changed-original-requester":case "global-bare-id-across-requesters":request.requesterId="aBlwivwKw60eagRF";break;
  case "changed-original-calendar":request.request.calendarId="another-calendar";break;
  case "changed-original-storage-user":request.request.storageUserUuid="User.QRSTUVWXYZabcd34";break;
  case "changed-original-payload":request.request.payload.expectedWorkRevision=2;break;
  case "unknown-commit":fn=commit;request.request.id="unknown-request";break;
  case "stale-new-prepare":value=clone(initial);request.request.expectedStoreRevision=1;break;
  case "new-id-while-pending":request.request.id="another-request";break;
  case "new-wrong-actor":value=clone(initial);request.request.actorUuid="Actor.QRSTUVWXYZabcd34";break;
  case "new-wrong-calendar":value=clone(initial);request.request.calendarId="another-calendar";break;
  case "new-wrong-world":value=clone(initial);request.request.worldId="another-world";break;
  case "new-wrong-namespace":value=clone(initial);request.request.namespaceId="another-namespace";break;
  case "new-wrong-storage-user":value=clone(initial);request.request.storageUserUuid="User.QRSTUVWXYZabcd34";break;
  case "missing-request-metadata":value.requests=[];fn=admit;break;
  case "extra-request-metadata":value=clone(initial);value.requests=clone(pending.requests);fn=admit;break;
  case "duplicate-request-metadata":value.requests.push(clone(value.requests[0]));fn=admit;break;
  case "request-to-intent-mismatch":value.requests[0].binding.request.payload.periodId="different-period";fn=admit;break;
  case "tampered-digest-format":value.requests[0].digest="SHA256:bad";fn=admit;break;
  case "tampered-digest-bytes":value.requests[0].digest="sha256-v1:"+"0".repeat(64);fn=admit;break;
  case "tampered-unrelated-plan-before-known":value=clone(history);value.store.entries[1].settlement.receipts[0].plan.after.fundsDollars="9999";request=clone(value.requests[0].binding);break;
  case "tampered-unrelated-digest-before-known":value=clone(history);value.requests[1].digest="sha256-v1:"+"0".repeat(64);request=clone(value.requests[0].binding);break;
  case "tampered-root-revision":value.store.revision=3;fn=admit;break;
  case "tampered-acceptance-revision":value.requests[0].binding.request.expectedStoreRevision=2;value.requests[0].digest=hash(value.requests[0].binding);fn=admit;break;
  case "reordered-acceptance-sequence":value=clone(history);[value.requests[0],value.requests[1]]=[value.requests[1],value.requests[0]];fn=admit;break;
  case "pending-is-not-last":value=clone(history);value.requests.unshift(value.requests.pop());value.requests.forEach((r,i)=>{r.binding.request.expectedStoreRevision=i*2;r.digest=hash(r.binding);});fn=admit;break;
  case "version-one-history-not-converted":await assert.rejects(()=>create(ctx,settled.store.entries),reason(c.expected));return;
  case "version-one-envelope-refused":value=clone(initial.store);fn=admit;break;
  case "future-envelope-refused":value.version=3;fn=admit;break;
  case "private-nested-mode-refused":value.store.informationMode="private";fn=admit;break;
  case "nonpaused-nested-status-refused":value.store.status="ready";fn=admit;break;
  case "closed-data-no-accessors":Object.defineProperty(value,"requests",{enumerable:true,get(){getters++;return [];} });await assert.rejects(()=>admit(value,ctx),reason(c.expected));assert.equal(getters,0);return;
  case "dense-request-array-required":delete value.requests[0];fn=admit;break;
  case "total-text-exact-commit-headroom":case "total-text-prospective-commit-overflow":case "root-digit-carry-exact-commit-headroom":case "root-digit-carry-prospective-commit-overflow":{
   const index={"total-text-exact-commit-headroom":0,"total-text-prospective-commit-overflow":1,"root-digit-carry-exact-commit-headroom":2,"root-digit-carry-prospective-commit-overflow":3}[c.case],t=textCases[index];value=padded(t.pendingLength,index<2?pending:history);request=clone(value.requests.at(-1).binding);guard=value.store.revision;fn=commit;assert.equal(JSON.stringify(value).length,t.pendingLength);break;
  }
  case "raw-duplicate-version-preserved":raw=pendingText.replace('"version":2','"version":3,"version":2');fn=decode;break;
  case "raw-reordered-preserved":raw=JSON.stringify(Object.fromEntries(Object.entries(pending).reverse()));fn=decode;break;
  case "raw-escaped-alias-preserved":raw=pendingText.replace('"requests"','"request\\u0073"');fn=decode;break;
  case "raw-whitespace-preserved":raw=" "+pendingText;fn=decode;break;
  case "raw-malformed-preserved":raw="{";fn=decode;break;
  case "raw-oversized-preserved":raw="x".repeat(262145);fn=decode;break;
  case "caller-mutation-during-retained-hash":await heldMutation(pending,false);return;
  case "caller-mutation-during-new-request-hash":await heldMutation(initial,true);return;
  case "crypto-unavailable":await withCrypto(undefined,()=>assert.rejects(()=>admit(pending,ctx),reason(c.expected)));return;
  case "crypto-rejected":{const error=new Error("native crypto rejected");await withCrypto({subtle:{digest:()=>Promise.reject(error)}},()=>assert.rejects(()=>admit(pending,ctx),e=>e===error));return;}
  case "empty-store-does-not-need-crypto":await withCrypto(undefined,async()=>{assert.deepEqual(await admit(initial,ctx),initial);assert.equal(await encode(initial,ctx),initialText);});return;
  case "metadata-over-capacity":value.requests=Array.from({length:65},()=>clone(pending.requests[0]));fn=admit;break;
  case "structural-data-does-not-verify-valid-shaped-hash":value.requests[0].digest="sha256-v1:"+"0".repeat(64);assert.equal(data(value,ctx).requests[0].digest,value.requests[0].digest);await assert.rejects(()=>admit(value,ctx),reason("command-store-digest"));return;
  case "old-settled-prepare-preserves-other-pending":case "old-settled-commit-preserves-other-pending":value=clone(history);request=clone(value.requests[0].binding);if(c.case.includes("commit")){fn=commit;guard=0;}break;
  case "final-sixty-fourth-pending-commit":value=clone(capacity);request=clone(value.requests.at(-1).binding);guard=127;fn=commit;break;
  default:throw Error("Unimplemented prepared case "+c.case);
 }
 const before=JSON.stringify(value),rawBefore=raw,run=()=>fn===admit?admit(value,ctx):fn===decode?decode(raw,ctx):fn===commit?commit(value,request,guard,ctx):prepare(value,request,ctx);
 if(["prepared","pending","settled"].includes(c.expected)){
  const result=await run();assert.equal(result.disposition,c.expected);assert.equal(result.binding.request.expectedStoreRevision,request.request.expectedStoreRevision);assert.equal(result.digest,hash(request));
  if(c.case==="prepare-original-request")assert.deepEqual(result.store,pending);
  else if(c.case==="commit-retains-original-root-precondition")assert.deepEqual(result.store,settled);
  else if(c.case.includes("exact-commit-headroom"))assert.equal(JSON.stringify(result.store).length,262144);
  else if(c.case==="final-sixty-fourth-pending-commit"){assert.equal(result.store.store.revision,128);assert.equal(result.store.requests.length,64);assert.ok(result.store.store.entries.every(e=>e.settlement.receipts.length===4&&e.settlement.pending===null));}
  else assert.deepEqual(result.store,value);
  assert.ok([result,result.store,result.binding,result.store.requests].every(Object.isFrozen));
 }else await assert.rejects(run,reason(c.expected));
 assert.equal(JSON.stringify(value),before);assert.equal(raw,rawBefore);
});
test("complete prepared canonical texts, independently fixed digests and frozen graphs",async()=>{
 assert.equal(cases.length,61);assert.equal(new Set(cases.map(c=>c.case)).size,61);assert.equal(COMMAND_STORE_LIMITS.maxTextLength,262144);
 for(const [value,text]of [[initial,initialText],[pending,pendingText],[settled,settledText]]){assert.equal(await encode(value,context),text);assert.deepEqual(await decode(text,context),value);assert.equal(encodeCommandStoreData(value,context),text);assert.deepEqual(decodeCommandStoreData(text,context),value);}
 for(const value of [pending,history,capacity])for(const row of value.requests)assert.equal(hash(row.binding),row.digest);
 const frozen=v=>{if(v&&typeof v==="object"){assert.equal(Object.isFrozen(v),true);Object.values(v).forEach(frozen);}};[initial,pending,settled,history,capacity,cases].forEach(frozen);
});
test("complete malformed structural data fails before any crypto read",async()=>{
 let reads=0;const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,get(){reads++;throw Error("crypto accessed");}});
 try{for(const mutate of [v=>v.extra=1,v=>v.requests[0].extra=1,v=>v.requests[0].binding.request.payload.extra=1,v=>v.store.entries[0].settlement.pending.plan.after.fundsDollars="wrong"]){const value=clone(pending);mutate(value);await assert.rejects(()=>admit(value,context));}assert.equal(reads,0);}finally{Object.defineProperty(globalThis,"crypto",previous);}
});
test("candidate transitions do not consult Foundry globals",async()=>{
 const names=["game","canvas","Hooks","fromUuid"],previous=names.map(n=>Object.getOwnPropertyDescriptor(globalThis,n));
 for(const name of names)Object.defineProperty(globalThis,name,{configurable:true,get(){throw Error("Foundry global read "+name);}});
 try{assert.deepEqual((await prepare(initial,binding,context)).store,pending);assert.deepEqual((await commit(pending,binding,1,context)).store,settled);}finally{names.forEach((n,i)=>previous[i]?Object.defineProperty(globalThis,n,previous[i]):delete globalThis[n]);}
});
