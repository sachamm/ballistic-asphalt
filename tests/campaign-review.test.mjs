// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readCampaignReview as read,campaignReviewChoices as choices,CAMPAIGN_RAW_PREVIEW_LIMIT} from "../module/services/campaign-review.mjs";
import {encodeUserStore} from "../module/data-models/campaign-user-store.mjs";
import {USER_SELECTION_INPUT as choice,USER_SELECTION_STORE as initial,USER_SELECTION_MULTI_STORE as multi} from "./fixtures/campaign-user-selection.mjs";
import {USER_STORE_PENDING,USER_STORE_SETTLED} from "./fixtures/campaign-user-store.mjs";
import {CAMPAIGN_REVIEW_CASES as cases,CAMPAIGN_REVIEW_LIMITS as limits,CAMPAIGN_REVIEW_UI_CASES as uiCases} from "./fixtures/campaign-review.mjs";
const reason=expected=>error=>error.code===expected;
function fixture(base){
  let writes=0;const forbid=()=>{writes++;throw Error("Review must never mutate native documents");};
  const user=(id,role)=>({id,uuid:`User.${id}`,name:`Account ${id}`,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},getFlag(ns,key){assert.equal(ns,"ballistic-asphalt");assert.equal(key,"campaignUserStoreCandidate");return this.flag;},update:forbid,delete:forbid,setFlag:forbid});
  const controller=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),owner=user("aBlwivwKw60eagRF",1),users=new Map([controller,storage,owner].map(u=>[u.id,u]));users.activeGM=controller;
  const actors=new Map(base.entries.map(entry=>{const id=entry.actorUuid.slice(6);return [id,{id,uuid:entry.actorUuid,name:`Driver ${id}`,documentName:"Actor",parent:null,pack:null,type:"driver",update:forbid,delete:forbid}];}));
  storage.flag=encodeUserStore(base,{worldId:base.worldId,...choice});
  const game={ready:true,world:{id:base.worldId},system:{id:"ballistic-asphalt"},socket:{connected:true},paused:true,user:controller,users,actors,settings:{get:()=>({active:false}),set:forbid}};
  return {game,controller,storage,owner,actors,writes:()=>writes};
}
for(const c of cases)test(`prepared read-only campaign review: ${c.case}`,()=>{
  const previous=globalThis.game,base=c.case.includes("nonfirst")?multi:c.case==="pending-intent"?{...USER_STORE_PENDING,storageUserUuid:choice.storageUserUuid}:c.case==="settled-receipt"?{...USER_STORE_SETTLED,storageUserUuid:choice.storageUserUuid}:initial,f=fixture(base);globalThis.game=f.game;let input=choice,getterCalls=0;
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
    if(c.expected.startsWith("review-"))assert.throws(()=>read(input),reason(c.expected));
    else{
      const result=read(input);assert.equal(Object.isFrozen(result),true);assert.equal(result.rawText,typeof original==="string"?original:null);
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
test("throwing native reads expose a refusal without exporting another reviewed value",()=>{
  const previous=globalThis.game,f=fixture(initial);globalThis.game=f.game;
  try{const before=read(choice);f.storage.getFlag=()=>{throw Error("Unavailable");};assert.throws(()=>read(choice),reason("review-unavailable"));assert.equal(before.rawText,f.storage.flag);assert.equal(f.writes(),0);}
  finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}
});
