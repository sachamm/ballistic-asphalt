// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {selectPausedUserStore as select,assertUserStoreSelectionCurrent as fresh,advanceUserStoreSelection as advance} from "../module/services/campaign-user-selection.mjs";
import {createPausedUserStoreWriter as writer,USER_WRITER_SESSION_LIMIT} from "../module/services/campaign-user-writer.mjs";
import {LocalWriteDrain,LocalDrainRejection,LOCAL_WRITE_LIMIT} from "../module/services/local-write-drain.mjs";
import * as historical from "../experiments/architecture/local-write-drain.mjs";
import {USER_SELECTION_INPUT as choice,USER_SELECTION_STORE as initial} from "./fixtures/campaign-user-selection.mjs";
import {USER_STORE_PENDING,USER_STORE_SETTLED} from "./fixtures/campaign-user-store.mjs";
import {SETTLEMENT_INTENT_FIXTURE as intent} from "./fixtures/campaign-settlement.mjs";
import {USER_WRITER_CASES as cases,USER_WRITE_ADVANCEMENT_CASES as advanceCases,USER_WRITER_HEALTHY as healthy,USER_WRITER_LIMITS as limits} from "./fixtures/campaign-user-writer.mjs";
const code=expected=>error=>error.code===expected,actorUuid=initial.entries[0].actorUuid;
const op=(revision=0)=>({actorUuid,intent:structuredClone(intent),expectedStoreRevision:revision});
const bind=store=>({...store,storageUserUuid:choice.storageUserUuid});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(base=initial){
  const user=(id,role)=>({id,uuid:`User.${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},getFlag(){return this.flag;}});
  const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),owner=user("aBlwivwKw60eagRF",1),users=new Map([controller,storage,owner].map(u=>[u.id,u]));users.activeGM=controller;
  const actor={id:actorUuid.slice(6),uuid:actorUuid,documentName:"Actor",parent:null,pack:null,type:"driver",ownership:{default:0,[owner.id]:3}};
  let calls=0,callback=async(text)=>{storage.flag=text;return storage;};storage.flag=JSON.stringify(base);
  storage.update=change=>{calls++;assert.deepEqual(Object.keys(change),["flags.ballistic-asphalt.campaignUserStoreCandidate"]);return callback(change["flags.ballistic-asphalt.campaignUserStoreCandidate"]);};
  const game={ready:true,world:{id:base.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors:new Map([[actor.id,actor]]),settings:{get:()=>({active:false})}};
  return {game,storage,actor,user,calls:()=>calls,setCallback:fn=>{callback=fn;}};
}
function projection(result,calls){const s=result.selection,v=s.current.entries[0];return {nativeCalls:calls,storeRevision:s.store.revision,fundsDollars:v.state.resources.fundsDollars,pending:s.store.entries.filter(e=>e.settlement.pending).length,receipts:s.store.entries[0].settlement.receipts.length};}
for(const c of cases)test(`prepared local User writer: ${c.case}`,async()=>{
  const previous=globalThis.game,f=fixture(c.case==="matching-pending-prepare"||c.case==="stale-matching-noop"?bind(USER_STORE_PENDING):c.case.startsWith("matching-settled-")?bind(USER_STORE_SETTLED):initial);globalThis.game=f.game;
  const selected=select(choice),session=writer(selected);let specialRun;
  try{
    switch(c.case){
      case "healthy-prepare-commit":{
        const p=await session.prepare(op());assert.deepEqual(projection(p,f.calls()),healthy.prepare);
        assert.throws(()=>fresh(selected),code("user-selection-stale"));assert.equal(fresh(p.selection),p.selection);
        const s=await session.commit(op(1));assert.deepEqual(projection(s,f.calls()),healthy.commit);assert.deepEqual(session.snapshot().acknowledged,healthy.localIds);break;
      }
      case "matching-pending-prepare":case "matching-settled-prepare":case "matching-settled-commit":{
        const result=await session[c.case.endsWith("commit")?"commit":"prepare"](op());assert.equal(result.disposition,c.expected);assert.equal(result.selection,selected);assert.equal(f.calls(),0);assert.deepEqual(session.snapshot().acknowledged,[]);break;
      }
      case "pure-invalid-intent":await assert.rejects(session.prepare({...op(),intent:{}}));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.expected);break;
      case "stale-before-invocation":case "stale-matching-noop":
        f.actor.ownership.default=1;await assert.rejects(session.prepare(op()),code("user-selection-stale"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.expected);break;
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
        await assert.rejects(session.prepare(op()),code("user-writer-closed"));assert.equal(f.calls(),1);break;
      }
      case "concurrent-operation-while-pending":case "reentrant-second-operation":case "registered-before-reentrant-drain":case "drain-waits-returned-promise":case "drain-remains-closed-after-success":case "held-caller-operation-mutation":{
        const hold=deferred();let reentrant,draining,drained=false;const operation=op();
        f.setCallback(async text=>{
          assert.deepEqual(session.snapshot().pending,["write-1"]);
          if(c.case==="reentrant-second-operation")reentrant=assert.rejects(session.prepare(op()),code("user-writer-busy"));
          if(c.case==="registered-before-reentrant-drain")draining=session.drain();
          await hold.promise;f.storage.flag=text;return f.storage;
        });
        const pending=session.prepare(operation);
        if(c.case==="concurrent-operation-while-pending")await assert.rejects(session.prepare(op()),code(c.expected));
        if(c.case.startsWith("drain-"))draining=session.drain();
        if(draining){assert.equal(session.drain(),draining);draining.then(()=>{drained=true;});await Promise.resolve();assert.equal(drained,false);assert.deepEqual(session.snapshot().pending,["write-1"]);}
        if(c.case==="held-caller-operation-mutation"){operation.intent.id="mutated";operation.actorUuid="bad";operation.expectedStoreRevision=99;}
        hold.resolve();const result=await pending;await reentrant;
        assert.equal(result.selection.store.entries[0].settlement.pending.intent.id,intent.id);assert.equal(f.calls(),1);
        if(draining){const s=await draining;assert.equal(s.admission,"closed");assert.deepEqual(s.acknowledged,["write-1"]);await assert.rejects(session.commit(op(1)),code("user-writer-closed"));}break;
      }
      case "drain-refuses-new-operation":session.drain();await assert.rejects(session.prepare(op()),code(c.expected));assert.equal(f.calls(),0);break;
      case "inspection-does-not-reopen":case "uncertain-matching-retry-refused":{
        f.setCallback(text=>{f.storage.flag=text;throw Error("lost result");});await assert.rejects(session.prepare(op()));
        assert.equal(session.inspect().store.revision,1);assert.equal(session.snapshot().admission,"closed");await assert.rejects(session.prepare(op()),code("user-writer-closed"));assert.equal(f.calls(),1);break;
      }
      case "same-scope-factory-same-session":assert.equal(writer(select(choice)),session);assert.equal(writer(selected),session);break;
      case "original-token-reacquire-after-advance":{const result=await session.prepare(op());assert.equal(writer(selected),session);assert.equal(writer(result.selection),session);assert.equal(writer(select(choice)),session);break;}
      case "counterfeit-token-public-same-scope":assert.throws(()=>writer(structuredClone(selected)),code(c.expected));break;
      case "closed-scope-factory-no-reset":session.drain();assert.equal(writer(selected),session);assert.equal(writer(select(choice)),session);assert.equal(session.snapshot().admission,"closed");break;
      case "same-user-different-namespace-open":case "same-user-different-namespace-pending":case "same-user-different-namespace-closed":case "same-user-different-world":{
        let hold,pending;if(c.case.endsWith("pending")){hold=deferred();f.setCallback(async text=>{await hold.promise;f.storage.flag=text;return f.storage;});pending=session.prepare(op());}
        if(c.case.endsWith("closed"))session.drain();
        const text=f.storage.flag,alternate={...initial};let alternateChoice=choice;
        if(c.case.endsWith("world")){alternate.worldId="another-world";f.game.world.id=alternate.worldId;alternate.entries=[];}
        else{alternate.namespaceId="another-namespace";alternate.entries=[];alternateChoice={...choice,namespaceId:alternate.namespaceId};}
        f.storage.flag=JSON.stringify(alternate);assert.throws(()=>writer(select(alternateChoice)),code(c.expected));
        f.game.world.id=initial.worldId;f.storage.flag=text;if(hold){hold.resolve();await pending;}break;
      }
      case "ledger-limit-before-registration":{
        specialRun=LocalWriteDrain.prototype.run;LocalWriteDrain.prototype.run=function(){throw new LocalDrainRejection(c.expected,"Injected pre-registration capacity refusal");};
        await assert.rejects(session.prepare(op()),code(c.expected));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,c.localAdmission);assert.equal(session.snapshot().uncertain.length,c.uncertain);
        LocalWriteDrain.prototype.run=specialRun;specialRun=null;await session.prepare(op());assert.deepEqual(session.snapshot().acknowledged,["write-1"]);break;
      }
      case "local-session-registry-at-capacity":case "local-session-registry-over-capacity":{
        for(let i=1;i<c.count;i++){
          const id=`S${String(i).padStart(15,"0")}`,u=f.user(id,4);u.flag=JSON.stringify({...initial,storageUserUuid:u.uuid,entries:[]});f.game.users.set(id,u);
          const selection=select({...choice,storageUserUuid:u.uuid});
          if(i===16)assert.throws(()=>writer(selection),code(c.expected));else assert.equal(writer(selection).snapshot().admission,"open");
        }break;
      }
      default:assert.fail(`Unimplemented fixture ${c.case}`);
    }
  }finally{if(specialRun)LocalWriteDrain.prototype.run=specialRun;if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
for(const c of advanceCases)test(`prepared expected User text advancement: ${c.case}`,()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{
    const selected=select(choice),text=JSON.stringify(bind(USER_STORE_PENDING));f.storage.flag=text;
    if(c.case==="changed-ownership-with-expected-text")f.actor.ownership.default=1;
    if(c.case==="replaced-native-user-with-expected-text"){const next=f.user(f.storage.id,4);next.flag=text;f.game.users.set(next.id,next);}
    const token=c.case==="counterfeit-token"?structuredClone(selected):selected,expected=c.case==="different-expected-text"?selected.sourceText:text;
    if(c.expected.startsWith("user-selection-"))assert.throws(()=>advance(token,expected),code(c.expected));
    else{const next=advance(token,expected);assert.notEqual(next,selected);assert.equal(next.sourceText,text);assert.equal(selected.sourceText,JSON.stringify(initial));assert.equal(fresh(next),next);assert.throws(()=>fresh(selected),code("user-selection-stale"));}
    assert.equal(f.calls(),0);
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
test("shared ledger identity, bounds and prepared fixtures remain retained",()=>{
  assert.equal(historical.LocalWriteDrain,LocalWriteDrain);assert.equal(historical.LocalDrainRejection,LocalDrainRejection);assert.equal(historical.LOCAL_WRITE_LIMIT,LOCAL_WRITE_LIMIT);
  assert.equal(LOCAL_WRITE_LIMIT,limits.localWrites);assert.equal(USER_WRITER_SESSION_LIMIT,limits.localSessions);assert.equal(16*4*2,limits.naturalV1ChangingWrites);
  const frozen=value=>{if(value&&typeof value==="object"){assert.equal(Object.isFrozen(value),true);Object.values(value).forEach(frozen);}};[cases,advanceCases,healthy,limits].forEach(frozen);
});
test("new genuine same-scope selection cannot refresh an older session",async()=>{
  const previous=globalThis.game,f=fixture();globalThis.game=f.game;
  try{
    const selected=select(choice),session=writer(selected);f.storage.flag=JSON.stringify(bind(USER_STORE_PENDING));
    const later=select(choice);assert.equal(writer(later),session);
    await assert.rejects(session.prepare(op()),code("user-selection-stale"));assert.equal(f.calls(),0);assert.equal(session.snapshot().admission,"closed");
    assert.equal(writer(later),session);assert.equal(session.inspect().sourceText,later.sourceText);assert.equal(session.snapshot().admission,"closed");
  }finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
