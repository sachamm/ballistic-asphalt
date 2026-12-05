// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {selectPausedCommandStore as select,assertCommandStoreSelectionCurrent as fresh,advanceCommandStoreSelection as advance} from "../module/services/campaign-command-selection.mjs";
import {createPausedCommandStoreWriter as writer,COMMAND_WRITER_SESSION_LIMIT} from "../module/services/campaign-command-writer.mjs";
import {LocalWriteDrain,LocalDrainRejection,LOCAL_WRITE_LIMIT} from "../module/services/local-write-drain.mjs";
import * as historical from "../experiments/architecture/local-write-drain.mjs";
import {COMMAND_SELECTION_INPUT as choice} from "./fixtures/campaign-command-selection.mjs";
import {COMMAND_WRITER_INITIAL as initial,COMMAND_WRITER_PENDING as USER_STORE_PENDING,COMMAND_WRITER_SETTLED as USER_STORE_SETTLED,COMMAND_WRITER_BINDING as binding} from "./fixtures/campaign-command-writer.mjs";
import {createHash} from "node:crypto";
import {selectPausedUserStore as selectV1} from "../module/services/campaign-user-selection.mjs";
import {createPausedUserStoreWriter as writerV1} from "../module/services/campaign-user-writer.mjs";
const intent=binding.request;
import {COMMAND_WRITER_CASES as cases,COMMAND_WRITE_ADVANCEMENT_CASES as advanceCases,COMMAND_WRITER_HEALTHY as healthy,COMMAND_WRITER_LIMITS as limits} from "./fixtures/campaign-command-writer.mjs";
const code=expected=>error=>error.code===expected,actorUuid=initial.store.entries[0].actorUuid;
const op=()=>structuredClone(binding);
const bind=store=>store;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(base=initial){
  const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");return key==="campaignCommandStoreCandidate"?this.flag:this.flagV1;}});
  const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),owner=user("aBlwivwKw60eagRF",1),users=new Map([controller,storage,owner].map(u=>[u.id,u]));users.activeGM=controller;
  const actor={id:actorUuid.slice(6),uuid:actorUuid,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:0,[owner.id]:3}};
  const firstCall=deferred();let calls=0,callback=async(text)=>{storage.flag=text;return storage;};storage.flag=JSON.stringify(base);
  storage.update=change=>{calls++;firstCall.resolve();assert.deepEqual(Object.keys(change),["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);return callback(change["flags.ballistic-asphalt.campaignCommandStoreCandidate"]);};
  const game={ready:true,world:{id:base.store.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors:new Map([[actor.id,actor]]),settings:{get:()=>({active:false})}};
  return {game,storage,actor,user,calls:()=>calls,firstCall:firstCall.promise,setCallback:fn=>{callback=fn;}};
}
function projection(result,calls){const s=result.selection,v=s.current.entries[0];return {nativeCalls:calls,storeRevision:s.store.store.revision,fundsDollars:v.state.resources.fundsDollars,pending:s.store.store.entries.filter(e=>e.settlement.pending).length,receipts:s.store.store.entries[0].settlement.receipts.length};}
for(const c of cases.slice(0,35))test(`prepared local command writer: ${c.case}`,async()=>{
  const previous=globalThis.game,f=fixture(c.case==="matching-pending-prepare"||c.case==="stale-matching-noop"?bind(USER_STORE_PENDING):c.case.startsWith("matching-settled-")?bind(USER_STORE_SETTLED):initial);globalThis.game=f.game;
  const selected=await select(choice),session=writer(selected);let specialRun;
  try{
    switch(c.case){
      case "healthy-prepare-commit":{
        const p=await session.prepare(op());assert.deepEqual(projection(p,f.calls()),healthy.prepare);
        assert.throws(()=>fresh(selected),code("command-selection-stale"));assert.equal(fresh(p.selection),p.selection);
        const s=await session.commit(op(1));assert.deepEqual(projection(s,f.calls()),healthy.commit);assert.deepEqual(session.snapshot().acknowledged,healthy.localIds);break;
      }
      case "matching-pending-prepare":case "matching-settled-prepare":case "matching-settled-commit":{
        const result=await session[c.case.endsWith("commit")?"commit":"prepare"](op());assert.equal(result.disposition,c.expected);assert.equal(result.selection,selected);assert.equal(f.calls(),0);assert.deepEqual(session.snapshot().acknowledged,[]);break;
      }
      case "pure-invalid-request":await assert.rejects(session.prepare({...op(),intent:{}}));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.expected);break;
      case "stale-before-invocation":case "stale-matching-noop":
        f.actor.ownership.default=1;await assert.rejects(session.prepare(op()),code("command-selection-stale"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.expected);break;
      case "native-undefined-return":case "native-wrong-document-return":case "native-wrong-reference-same-uuid":case "native-synchronous-throw":case "native-promise-rejection":case "applied-then-rejected":case "acknowledged-unexpected-text":case "post-write-ownership-change":{
        f.setCallback(text=>{
          if(c.case==="native-synchronous-throw")throw Error("sync fault");
          if(c.case==="native-promise-rejection")return Promise.reject(Error("async fault"));
          if(c.case==="native-undefined-return")return undefined;
          f.storage.flag=text;
          if(c.case==="native-wrong-document-return")return f.game.user;
          if(c.case==="native-wrong-reference-same-uuid")return {...f.storage};
          if(c.case==="applied-then-rejected")return Promise.reject(Error("applied fault"));
          if(c.case==="acknowledged-unexpected-text")f.storage.flag=JSON.stringify(initial);
          if(c.case==="post-write-ownership-change")f.actor.ownership.default=1;
          return f.storage;
        });
        await assert.rejects(session.prepare(op()));assert.equal(f.calls(),c.nativeCalls);assert.deepEqual(session.snapshot().uncertain,["write-1"]);assert.equal(session.snapshot().admission,"closed");
        await assert.rejects(session.prepare(op()),code("command-writer-closed"));assert.equal(f.calls(),1);break;
      }
      case "concurrent-operation-while-pending":case "reentrant-second-operation":case "registered-before-reentrant-drain":case "drain-waits-returned-promise":case "drain-remains-closed-after-success":case "held-caller-operation-mutation":{
        const hold=deferred();let reentrant,draining,drained=false;const operation=op();
        f.setCallback(async text=>{
          assert.deepEqual(session.snapshot().pending,["write-1"]);
          if(c.case==="reentrant-second-operation")reentrant=assert.rejects(session.prepare(op()),code("command-writer-busy"));
          if(c.case==="registered-before-reentrant-drain")draining=session.drain();
          await hold.promise;f.storage.flag=text;return f.storage;
        });
        const pending=session.prepare(operation);await f.firstCall;
        if(c.case==="concurrent-operation-while-pending")await assert.rejects(session.prepare(op()),code(c.expected));
        if(c.case.startsWith("drain-"))draining=session.drain();
        if(draining){assert.equal(session.drain(),draining);draining.then(()=>{drained=true;});await Promise.resolve();assert.equal(drained,false);assert.deepEqual(session.snapshot().pending,["write-1"]);}
        if(c.case==="held-caller-operation-mutation"){operation.request.id="mutated";operation.request.actorUuid="bad";operation.request.expectedStoreRevision=99;}
        hold.resolve();const result=await pending;await reentrant;
        assert.equal(result.selection.store.store.entries[0].settlement.pending.intent.id,intent.id);assert.equal(f.calls(),1);
        if(draining){const s=await draining;assert.equal(s.admission,"closed");assert.deepEqual(s.acknowledged,["write-1"]);await assert.rejects(session.commit(op(1)),code("command-writer-closed"));}break;
      }
      case "drain-refuses-new-operation":session.drain();await assert.rejects(session.prepare(op()),code(c.expected));assert.equal(f.calls(),0);break;
      case "inspection-does-not-reopen":case "uncertain-matching-retry-refused":{
        f.setCallback(text=>{f.storage.flag=text;throw Error("lost result");});await assert.rejects(session.prepare(op()));
        assert.equal((await session.inspect()).store.store.revision,1);assert.equal(session.snapshot().admission,"closed");await assert.rejects(session.prepare(op()),code("command-writer-closed"));assert.equal(f.calls(),1);break;
      }
      case "same-scope-factory-same-session":assert.equal(writer(await select(choice)),session);assert.equal(writer(selected),session);break;
      case "original-token-reacquire-after-advance":{const result=await session.prepare(op());assert.equal(writer(selected),session);assert.equal(writer(result.selection),session);assert.equal(writer(await select(choice)),session);break;}
      case "counterfeit-token-public-same-scope":assert.throws(()=>writer(structuredClone(selected)),code(c.expected));break;
      case "closed-scope-factory-no-reset":session.drain();assert.equal(writer(selected),session);assert.equal(writer(await select(choice)),session);assert.equal(session.snapshot().admission,"closed");break;
      case "same-user-different-namespace-open":case "same-user-different-namespace-pending":case "same-user-different-namespace-closed":case "same-user-different-world":{
        let hold,pending;if(c.case.endsWith("pending")){hold=deferred();f.setCallback(async text=>{await hold.promise;f.storage.flag=text;return f.storage;});pending=session.prepare(op());await f.firstCall;}
        if(c.case.endsWith("closed"))session.drain();
        const text=f.storage.flag,alternate={...initial,store:{...initial.store}};let alternateChoice=choice;
        if(c.case.endsWith("world")){alternate.store.worldId="another-world";f.game.world.id=alternate.store.worldId;alternate.store.entries=[];}
        else{alternate.store.namespaceId="another-namespace";alternate.store.entries=[];alternateChoice={...choice,namespaceId:alternate.store.namespaceId};}
        f.storage.flag=JSON.stringify(alternate);const alias=await select(alternateChoice);assert.throws(()=>writer(alias),code(c.expected));
        f.game.world.id=initial.store.worldId;f.storage.flag=text;if(hold){hold.resolve();await pending;}break;
      }
      case "ledger-limit-before-registration":{
        specialRun=LocalWriteDrain.prototype.run;LocalWriteDrain.prototype.run=function(){throw new LocalDrainRejection(c.expected,"Injected pre-registration capacity refusal");};
        await assert.rejects(session.prepare(op()),code(c.expected));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.localAdmission);assert.equal(session.snapshot().uncertain.length,c.uncertain);
        LocalWriteDrain.prototype.run=specialRun;specialRun=null;await session.prepare(op());assert.deepEqual(session.snapshot().acknowledged,["write-1"]);break;
      }
      case "local-session-registry-at-capacity":case "local-session-registry-over-capacity":{
        for(let i=1;i<c.count;i++){
          const id=`S${String(i).padStart(15,"0")}`,u=f.user(id,4);u.flag=JSON.stringify({...initial,store:{...initial.store,storageUserUuid:u.uuid,entries:[]}});f.game.users.set(id,u);
          const selection=await select({...choice,storageUserUuid:u.uuid});
          if(i===16)assert.throws(()=>writer(selection),code(c.expected));else assert.equal(writer(selection).snapshot().admission,"open");
        }break;
      }
      default:assert.fail(`Unimplemented fixture ${c.case}`);
    }
  }finally{if(specialRun)LocalWriteDrain.prototype.run=specialRun;if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
for(const c of advanceCases.slice(0,7))test(`prepared expected command text advancement: ${c.case}`,async()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{
    const selected=await select(choice),text=JSON.stringify(bind(USER_STORE_PENDING));f.storage.flag=text;
    if(c.case==="changed-ownership-with-expected-text")f.actor.ownership.default=1;
    if(c.case==="replaced-native-user-with-expected-text"){const next=f.user(f.storage.id,4);next.flag=text;f.game.users.set(next.id,next);}
    const token=c.case==="counterfeit-token"?structuredClone(selected):selected,expected=c.case==="different-expected-text"?selected.sourceText:text;
    if(c.expected.startsWith("command-selection-"))await assert.rejects(()=>advance(token,expected),code(c.expected));
    else{const next=await advance(token,expected);assert.notEqual(next,selected);assert.equal(next.sourceText,text);assert.equal(selected.sourceText,JSON.stringify(initial));assert.equal(fresh(next),next);assert.throws(()=>fresh(selected),code("command-selection-stale"));}
    assert.equal(f.calls(),0);
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("shared ledger identity, bounds and prepared fixtures remain retained",()=>{
  assert.equal(historical.LocalWriteDrain,LocalWriteDrain);assert.equal(historical.LocalDrainRejection,LocalDrainRejection);assert.equal(historical.LOCAL_WRITE_LIMIT,LOCAL_WRITE_LIMIT);
  assert.equal(LOCAL_WRITE_LIMIT,limits.localWrites);assert.equal(COMMAND_WRITER_SESSION_LIMIT,limits.localSessions);assert.equal(16*4*2,limits.naturalV2ChangingWrites);
  const frozen=value=>{if(value&&typeof value==="object"){assert.equal(Object.isFrozen(value),true);Object.values(value).forEach(frozen);}};[cases,advanceCases,healthy,limits].forEach(frozen);
});
test("new genuine same-scope selection cannot refresh an older session",async()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{
    const selected=await select(choice),session=writer(selected);f.storage.flag=JSON.stringify(bind(USER_STORE_PENDING));
    const later=await select(choice);assert.equal(writer(later),session);
    await assert.rejects(session.prepare(op()),code("command-selection-stale"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"closed");
    assert.equal(writer(later),session);assert.equal((await session.inspect()).sourceText,later.sourceText);assert.equal(session.snapshot().admission,"closed");
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});

async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
async function withHeldHash(n,fn){
 const ready=deferred();let release,calls=0;
 const bytesToHash=bytes=>{const h=createHash("sha256").update(Buffer.from(bytes)).digest();return h.buffer.slice(h.byteOffset,h.byteOffset+h.byteLength);};
 return withCrypto({subtle:{digest(algorithm,bytes){assert.equal(algorithm,"SHA-256");calls++;if(calls!==n)return Promise.resolve(bytesToHash(bytes));const captured=Buffer.from(bytes);return new Promise(resolve=>{release=()=>resolve(bytesToHash(captured));ready.resolve();});}}},()=>fn({ready:ready.promise,release:()=>release(),calls:()=>calls}));
}
for(const c of cases.slice(35))test(`prepared verified command writer: ${c.case}`,async()=>{
 const previous=globalThis.game,retained=["stale-during-retained-pre-write-hash","stale-matching-noop-during-hash","drain-during-noop-hash"].includes(c.case),f=fixture(retained?USER_STORE_PENDING:initial);globalThis.game=f.game;
 try{
  const selected=await select(choice),session=writer(selected);
  switch(c.case){
   case "original-request-unchanged-across-two-writes":{
    const p=await session.prepare(op()),s=await session.commit(op());assert.equal(f.calls(),2);assert.deepEqual(p.binding,binding);assert.deepEqual(s.binding,binding);assert.equal(s.selection.store.requests[0].binding.request.expectedStoreRevision,0);assert.equal(s.selection.store.store.revision,2);assert.equal(p.digest,healthy.retainedDigest);assert.equal(s.digest,healthy.retainedDigest);break;
   }
   case "changed-original-root-after-prepare":case "changed-original-requester-after-prepare":{
    await session.prepare(op());const request=op();if(c.case.includes("root"))request.request.expectedStoreRevision=1;else request.requesterId="aBlwivwKw60eagRF";const before=f.calls();await assert.rejects(()=>session.commit(request),code(c.expected));assert.equal(f.calls(),before);assert.equal(session.snapshot().admission,"open");break;
   }
   case "caller-supplied-after-state-refused":case "caller-supplied-commit-guard-refused":{
    const request=op();request[c.case.includes("after-state")?"afterState":"expectedCurrentStoreRevision"]=c.case.includes("after-state")?{}:1;await assert.rejects(()=>session.prepare(request),code(c.expected));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"open");break;
   }
   case "pre-write-crypto-unavailable":case "pre-write-crypto-rejected":{
    const crypto=c.case.includes("unavailable")?undefined:{subtle:{digest:()=>Promise.reject(Error("pre-write crypto rejection"))}};await withCrypto(crypto,()=>assert.rejects(()=>session.prepare(op())));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"open");assert.deepEqual(session.snapshot().pending,[]);assert.deepEqual(session.snapshot().uncertain,[]);await session.prepare(op());assert.deepEqual(session.snapshot().acknowledged,["write-1"]);break;
   }
   case "post-write-crypto-unavailable":case "post-write-crypto-rejected":{
    const original=globalThis.crypto;await withCrypto(original,async()=>{f.setCallback(text=>{f.storage.flag=text;Object.defineProperty(globalThis,"crypto",{configurable:true,value:c.case.includes("unavailable")?undefined:{subtle:{digest:()=>Promise.reject(Error("post-write crypto rejection"))}}});return f.storage;});await assert.rejects(()=>session.prepare(op()));});assert.equal(f.calls(),1);assert.deepEqual(session.snapshot().uncertain,["write-1"]);assert.equal(session.snapshot().admission,"closed");await assert.rejects(()=>session.prepare(op()),code("command-writer-closed"));assert.equal(f.calls(),1);break;
   }
   case "new-genuine-same-scope-token-cannot-refresh-session":{
    f.storage.flag=JSON.stringify(USER_STORE_PENDING);const newer=await select(choice);assert.equal(writer(newer),session);await assert.rejects(()=>session.prepare(op()),code("command-selection-stale"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"closed");assert.equal(writer(newer),session);break;
   }
   case "v1-token-cannot-construct-v2-writer":f.storage.flagV1=JSON.stringify(initial.store);assert.throws(()=>writer(selectV1(choice)),code(c.expected));assert.equal(f.calls(),0);break;
   case "v2-token-cannot-construct-v1-writer":assert.throws(()=>writerV1(selected),code(c.expected));assert.equal(f.calls(),0);break;
   case "same-physical-user-v1-v2-sessions-independent":{
    f.storage.flagV1=JSON.stringify(initial.store);const legacy=writerV1(selectV1(choice));assert.notEqual(legacy,session);await legacy.drain();assert.equal(session.snapshot().admission,"open");await session.prepare(op());assert.equal(legacy.snapshot().admission,"closed");assert.deepEqual(legacy.snapshot().acknowledged,[]);assert.deepEqual(session.snapshot().acknowledged,["write-1"]);assert.equal(f.storage.flagV1,JSON.stringify(initial.store));break;
   }
   default:{
    const post=["drain-waits-post-write-hash","ownership-changed-during-post-write-hash","expected-text-changed-during-post-write-hash"].includes(c.case),encoding=c.case.includes("encoding-hash"),n=post?3:encoding?2:1;
    await withHeldHash(n,async hold=>{
     const request=op(),operation=c.case==="stale-during-retained-pre-write-hash"?session.commit(request):session.prepare(request);operation.catch(()=>{});await hold.ready;
     assert.equal(f.calls(),post?1:0);assert.deepEqual(session.snapshot().pending,post?["write-1"]:[]);
     let draining;
     if(c.case.startsWith("drain-")){draining=session.drain();let done=false;draining.then(()=>{done=true;});await Promise.resolve();if(post)assert.equal(done,false);else{await draining;assert.equal(done,true);}assert.equal(session.snapshot().admission,"closed");}
     if(c.case.startsWith("stale-")||c.case==="ownership-changed-during-post-write-hash")f.actor.ownership.default=1;
     if(c.case==="expected-text-changed-during-post-write-hash")f.storage.flag+=" ";
     if(c.case==="held-caller-binding-mutation-before-write"){request.request.id="mutated";request.request.expectedStoreRevision=99;request.request.payload.periodId="mutated-period";}
     if(c.case==="concurrent-operation-during-pre-write-hash"){await assert.rejects(()=>session.prepare(op()),code(c.expected));assert.equal(f.calls(),0);}
     hold.release();
     if(c.case==="held-caller-binding-mutation-before-write"||c.case==="concurrent-operation-during-pre-write-hash"||c.case==="drain-waits-post-write-hash"){
      const result=await operation;assert.deepEqual(result.binding,binding);assert.equal(f.calls(),1);assert.deepEqual(session.snapshot().acknowledged,["write-1"]);if(draining){await draining;assert.equal(session.snapshot().admission,"closed");}
     }else{
      assert.ok(["stale-during-retained-pre-write-hash","stale-during-new-request-hash","stale-matching-noop-during-hash","stale-during-encoding-hash","drain-during-pre-write-hash","drain-during-noop-hash","drain-during-encoding-hash","ownership-changed-during-post-write-hash","expected-text-changed-during-post-write-hash"].includes(c.case),"Unimplemented prepared writer case "+c.case);
      await assert.rejects(()=>operation);assert.equal(session.snapshot().admission,"closed");assert.equal(f.calls(),post?1:0);assert.deepEqual(session.snapshot().uncertain,post?["write-1"]:[]);assert.deepEqual(session.snapshot().pending,[]);assert.deepEqual(session.snapshot().acknowledged,[]);
     }
    });
   }
  }
 }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
for(const c of advanceCases.slice(7))test(`prepared verified text advancement: ${c.case}`,async()=>{
 const previous=globalThis.game,f=fixture();globalThis.game=f.game;
 try{
  const selected=await select(choice),text=JSON.stringify(USER_STORE_PENDING);f.storage.flag=text;
  if(c.case==="bad-new-retained-digest"){const bad=structuredClone(USER_STORE_PENDING);bad.requests[0].digest="sha256-v1:"+"0".repeat(64);f.storage.flag=JSON.stringify(bad);const before=f.storage.flag;await assert.rejects(()=>advance(selected,before),code(c.expected));assert.equal(f.storage.flag,before);}
  else if(c.case==="crypto-failure-during-advancement"){const error=new Error("advancement crypto rejected");await withCrypto({subtle:{digest:()=>Promise.reject(error)}},()=>assert.rejects(()=>advance(selected,text),e=>e===error));}
  else await withHeldHash(1,async hold=>{
   const operation=advance(selected,text);operation.catch(()=>{});await hold.ready;
   if(c.case==="ownership-changed-during-advancement-hash")f.actor.ownership.default=1;
   else if(c.case==="expected-text-changed-during-advancement-hash")f.storage.flag+=" ";
   else if(c.case==="replacement-user-during-advancement-hash"){const next=f.user(f.storage.id,4);next.flag=text;f.game.users.set(next.id,next);}
   else if(c.case==="restored-native-change-before-advancement-recapture"){f.actor.ownership.default=1;f.actor.ownership.default=0;}
   else assert.fail("Unimplemented prepared advancement case "+c.case);
   hold.release();if(c.expected==="advanced"){const result=await operation;assert.equal(result.sourceText,text);assert.notEqual(result,selected);assert.equal(fresh(result),result);}else await assert.rejects(()=>operation,code(c.expected));
  });
  assert.equal(selected.sourceText,JSON.stringify(initial));assert.equal(f.calls(),0);
 }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("all complete-request writer and advancement policy cases are unique",()=>{assert.equal(cases.length,60);assert.equal(new Set(cases.map(c=>c.case)).size,60);assert.equal(advanceCases.length,13);assert.equal(new Set(advanceCases.map(c=>c.case)).size,13);});
