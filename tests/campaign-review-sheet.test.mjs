// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {USER_SELECTION_INPUT as choice,USER_SELECTION_STORE as store} from "./fixtures/campaign-user-selection.mjs";
import {COMMAND_REVIEW_ROOTS,COMMAND_REVIEW_TEXTS,COMMAND_REVIEW_UI_CASES,COMMAND_REVIEW_RENDER_CONTEXT_CASES} from "./fixtures/campaign-command-review.mjs";
import {createHash} from "node:crypto";
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
class Base {
  rendered=true;
  id="review-test";
  painted=[];
  _canRender(){return true;}
  async _prepareContext(){this.baseContextEntered?.resolve();await this.baseContextGate;if(this.baseContextFailure)throw this.baseContextFailure;return {};}
  async _onRender(){this.baseRenderEntered?.resolve();await this.baseRenderGate;}
  _replaceHTML(context){this.painted.push(context);}
  async render(options={}){const gate=this.renderGate,context=await this._prepareContext(options);this.renderStarted?.resolve();await gate;this._replaceHTML(context,this.element,options);await this._onRender(context,options);return this;}
  async close(){this.rendered=false;return this;}
}
const downloads=[];
globalThis.foundry={applications:{api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class}},utils:{saveDataToFile:(...args)=>downloads.push(args)}};
const {CampaignReview}=await import("../module/sheets/campaign-review.mjs");
function fixture(){
  const user=(id,role)=>({id,uuid:`User.${id}`,name:id,documentName:"User",parent:null,pack:null,role,get isGM(){return this.role>=3;},getFlag(ns,key){return key==="campaignCommandStoreCandidate"?this.commandFlag:this.flag;}}),gm=user("NU5wyoRbnaYVDABp",4),storage=user(choice.storageUserUuid.slice(5),4),users=new Map([[gm.id,gm],[storage.id,storage]]);storage.flag=JSON.stringify(store);storage.commandFlag=COMMAND_REVIEW_TEXTS.pending;
  const actorUuid=store.entries[0].actorUuid,actor={id:actorUuid.slice(6),uuid:actorUuid,name:"Original review driver",documentName:"Actor",parent:null,pack:null,type:"driver"};
  const game={ready:true,system:{id:"ballistic-asphalt"},world:{id:store.worldId},socket:{connected:true},user:gm,users,actors:new Map([[actor.id,actor]])};
  const doc=Object.assign(new EventTarget(),{body:{},activeElement:null}),focuses=[],control=(id,value="")=>Object.assign(new EventTarget(),{id,value,isConnected:true,ownerDocument:doc,focus(){const previous=doc.activeElement;doc.activeElement=this;focuses.push(id);if(previous!==this)doc.dispatchEvent(new Event("focusin"));},scrollIntoView(){},removeAttribute(){}}),kind=control("kind","settlement"),storageInput=control("storage",choice.storageUserUuid),namespace=control("namespace",choice.namespaceId),button=control("review"),heading=control("result"),status={textContent:""},result={clears:0,replaceChildren(){this.clears++;}};
  const element={ownerDocument:doc,querySelector(selector){return ({'[data-review-choice="recordKind"]':kind,'[data-review-choice="storageUserUuid"]':storageInput,'[data-review-choice="namespaceId"]':namespace,'[data-action="reviewRecord"]':button,'[data-review-heading]':heading,'[data-review-status]':status,'[data-review-result]':result})[selector]??null;},querySelectorAll(selector){return selector==="[data-review-choice]"?[kind,storageInput,namespace]:[];}};
  const sheet=new CampaignReview();sheet.element=element;doc.activeElement=button;
  return {sheet,game,gm,storage,kind,namespace,storageInput,button,heading,status,result,doc,focuses};
}
async function run(fn){const previous=globalThis.game,f=fixture();globalThis.game=f.game;downloads.length=0;try{await fn(f);}finally{if(previous===undefined)delete globalThis.game;else globalThis.game=previous;}}
test("review displays a supported snapshot then downloads exactly that retained text",()=>run(async f=>{
  await f.sheet._reviewRecord();assert.equal(f.sheet._review.status,"supported");assert.deepEqual(f.focuses,["result"]);
  const reviewed=f.storage.flag;f.storage.flag="later";f.sheet._downloadReview();assert.deepEqual(downloads,[[reviewed,"text/plain;charset=utf-8",`campaign-review-${f.storage.id}.txt`]]);
  f.game.users.delete(f.storage.id);f.sheet._downloadReview();assert.equal(downloads[1][0],reviewed);
}));
test("choice edit clears the prior result/export without rerendering the input",()=>run(async f=>{
  await f.sheet._reviewRecord();const renders=f.sheet.painted.length;f.namespace.value="new-choice";f.sheet._changeChoice();f.sheet._downloadReview();
  assert.equal(f.sheet._review,null);assert.equal(downloads.length,0);assert.equal(f.sheet.painted.length,renders);assert.equal(f.namespace.value,"new-choice");assert.match(f.status.textContent,/Choices changed/);
}));
for(const mode of ["missing","nontext","throwing","invalid-choice"])test(`a ${mode} review never reuses the previous export`,()=>run(async f=>{
  await f.sheet._reviewRecord();
  if(mode==="missing")f.storage.flag=undefined;if(mode==="nontext")f.storage.flag={future:2};if(mode==="throwing")f.storage.getFlag=()=>{throw Error("Read failed");};if(mode==="invalid-choice")f.namespace.value="";
  await f.sheet._reviewRecord();f.sheet._downloadReview();assert.equal(downloads.length,0);
  if(["missing","nontext"].includes(mode))assert.equal(f.sheet._review.status,mode);else assert.equal(f.sheet._review,null);
  if(mode==="invalid-choice"){assert.ok(f.sheet._errors.namespaceId);assert.equal(f.doc.activeElement,f.namespace);}
}));
test("an overlong namespace is retained and refused with a field error",()=>run(async f=>{
  f.namespace.value="a".repeat(65);await f.sheet._reviewRecord();assert.equal(f.namespace.value.length,65);assert.equal(f.sheet._choice.namespaceId.length,65);assert.ok(f.sheet._errors.namespaceId);assert.equal(f.doc.activeElement,f.namespace);assert.equal(f.sheet._review,null);
}));
test("held render after a choice change cannot paint or restore the old export",()=>run(async f=>{
  const hold=deferred();f.sheet.renderGate=hold.promise;f.sheet.renderStarted=deferred();const pending=f.sheet._reviewRecord();await f.sheet.renderStarted.promise;
  f.namespace.value="changed";f.sheet._changeChoice();hold.resolve();await pending;assert.equal(f.sheet.painted.length,0);assert.equal(f.sheet._review,null);assert.deepEqual(f.focuses,[]);f.sheet._downloadReview();assert.equal(downloads.length,0);
}));
test("a newer review supersedes an older render and its focus intent",()=>run(async f=>{
  const hold=deferred();f.sheet.renderGate=hold.promise;f.sheet.renderStarted=deferred();const older=f.sheet._reviewRecord();await f.sheet.renderStarted.promise;
  f.sheet.renderGate=undefined;f.storage.flag="unsupported latest text";await f.sheet._reviewRecord();const focusCount=f.focuses.length;hold.resolve();await older;
  assert.equal(f.sheet.painted.length,1);assert.equal(f.sheet.painted[0].review.rawText,"unsupported latest text");assert.equal(f.focuses.length,focusCount);assert.equal(f.sheet._review.rawText,"unsupported latest text");
}));
for(const mode of ["close","gm-loss","disconnect"])test(`${mode} during a held render prevents result/focus completion`,()=>run(async f=>{
  const hold=deferred();f.sheet.renderGate=hold.promise;f.sheet.renderStarted=deferred();const pending=f.sheet._reviewRecord();await f.sheet.renderStarted.promise;
  if(mode==="close")await f.sheet.close();if(mode==="gm-loss")f.gm.role=1;if(mode==="disconnect")f.game.socket.connected=false;
  hold.resolve();await pending;assert.equal(f.sheet.painted.length,0);assert.equal(f.sheet._review,null);assert.deepEqual(f.focuses,[]);f.sheet._downloadReview();assert.equal(downloads.length,0);
}));
test("a newer connected focus target is preserved even without a choice change",()=>run(async f=>{
  const hold=deferred();f.sheet.renderGate=hold.promise;f.sheet.renderStarted=deferred();const pending=f.sheet._reviewRecord();await f.sheet.renderStarted.promise;
  f.namespace.focus();hold.resolve();await pending;assert.equal(f.doc.activeElement,f.namespace);assert.deepEqual(f.focuses,["namespace"]);assert.equal(f.sheet.painted.length,1);
}));
test("leaving and refocusing the same original input during held render preserves newer focus",()=>run(async f=>{
  f.namespace.focus();const hold=deferred();f.sheet.renderGate=hold.promise;f.sheet.renderStarted=deferred();const pending=f.sheet._reviewRecord();await f.sheet.renderStarted.promise;
  f.storageInput.focus();f.namespace.focus();const focusCount=f.focuses.length;hold.resolve();await pending;
  assert.equal(f.doc.activeElement,f.namespace);assert.equal(f.focuses.length,focusCount);
}));
test("programmatic non-GM rendering, review and download cannot reuse captured data",()=>run(async f=>{
  await f.sheet._reviewRecord();f.gm.role=1;assert.throws(()=>f.sheet._canRender({}),e=>e.code==="review-controller");await assert.rejects(f.sheet._prepareContext({}),e=>e.code==="review-controller");await f.sheet._reviewRecord();f.sheet._downloadReview();assert.equal(downloads.length,0);assert.equal(f.sheet._review,null);
}));
test("control listeners bind once across renders and stop on close",()=>run(async f=>{
  for(let i=0;i<10;i++)await f.sheet.render();const before=f.sheet._generation;f.namespace.value="new";f.namespace.dispatchEvent(new Event("input"));assert.equal(f.sheet._generation,before+1);
  await f.sheet.close();const closed=f.sheet._generation;f.namespace.dispatchEvent(new Event("input"));assert.equal(f.sheet._generation,closed);
}));
test("unrelated native data changes do not touch choice drafts or attach document hooks",()=>run(async f=>{
  await f.sheet.render();f.namespace.value="unsaved identifier";f.namespace.dispatchEvent(new Event("input"));f.storage.flag="external text";
  assert.equal(f.namespace.value,"unsaved identifier");assert.equal(f.sheet._choice.namespaceId,"unsaved identifier");assert.equal(f.sheet.painted.length,1);assert.equal(f.sheet._review,null);
}));
test("choice edits during a held base onRender invalidate the connected result immediately",()=>run(async f=>{
  const hold=deferred();f.sheet.baseRenderGate=hold.promise;f.sheet.baseRenderEntered=deferred();const pending=f.sheet._reviewRecord();await f.sheet.baseRenderEntered.promise;
  const generation=f.sheet._generation;f.namespace.value="changed-while-base-waits";f.namespace.dispatchEvent(new Event("input"));
  assert.equal(f.sheet._generation,generation+1);assert.equal(f.sheet._review,null);f.sheet._downloadReview();assert.equal(downloads.length,0);
  hold.resolve();await pending;assert.deepEqual(f.focuses,[]);
}));
test("download also detects a changed DOM choice when no input event was dispatched",()=>run(async f=>{
  await f.sheet._reviewRecord();f.namespace.value="changed-without-event";f.sheet._downloadReview();assert.equal(downloads.length,0);assert.equal(f.sheet._review,null);
}));
test("a nonfield read failure has a rendered outcome heading and focus intent",()=>run(async f=>{
  f.storage.getFlag=()=>{throw Error("Unavailable");};await f.sheet._reviewRecord();assert.equal(f.sheet.painted[0].hasOutcome,true);assert.equal(f.sheet.painted[0].review,null);assert.equal(f.doc.activeElement,f.heading);assert.match(f.sheet._message,/could not be read/);
}));
for(const mode of ["deleted","demoted"])test(`a ${mode} storage account remains an explicit selected option across held context preparation`,()=>run(async f=>{
  await f.sheet._reviewRecord();const saved=f.storage.flag,hold=deferred();f.sheet.baseContextGate=hold.promise;f.sheet.baseContextEntered=deferred();const pending=f.sheet.render();await f.sheet.baseContextEntered.promise;
  if(mode==="deleted")f.game.users.delete(f.storage.id);else f.storage.role=1;hold.resolve();await pending;
  const options=f.sheet.painted.at(-1).choices,selected=options.filter(row=>row.selected);assert.equal(selected.length,1);assert.equal(selected[0].uuid,choice.storageUserUuid);assert.match(selected[0].label,/Unavailable saved selection/);
  f.sheet._downloadReview();assert.equal(downloads[0][0],saved);assert.equal(f.sheet._review.rawText,saved);
}));
for(const mode of ["gm-loss","disconnect","render-error"])test(`${mode} during base context preparation is a handled refusal with no retained export`,()=>run(async f=>{
  const hold=deferred();f.sheet.baseContextGate=hold.promise;f.sheet.baseContextEntered=deferred();const pending=f.sheet._reviewRecord();await f.sheet.baseContextEntered.promise;
  if(mode==="gm-loss")f.gm.role=1;if(mode==="disconnect")f.game.socket.connected=false;if(mode==="render-error")f.sheet.baseContextFailure=Error("Injected render failure");
  hold.resolve();await assert.doesNotReject(pending);assert.equal(f.sheet._review,null);assert.equal(f.sheet._attempted,false);assert.deepEqual(f.focuses,[]);f.sheet._downloadReview();assert.equal(downloads.length,0);assert.ok(f.status.textContent.length>0);
}));
test("routine typing does not repeat the unchanged polite status mutation",()=>run(async f=>{
  await f.sheet.render();let text=f.status.textContent,mutations=0;Object.defineProperty(f.status,"textContent",{get:()=>text,set:value=>{text=value;mutations++;}});
  for(const value of ["a","ab","abc","abcd"]){f.namespace.value=value;f.namespace.dispatchEvent(new Event("input"));}
  assert.equal(mutations,1);assert.equal(text,"Choices changed. Review the selected record.");
}));

async function withReviewCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
async function reviewGate(promise,label){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Review gate timeout: "+label)),5000);})]);}finally{clearTimeout(timer);}}
async function holdFirstReviewDigest(fn){
 const entered=deferred();let release,calls=0;const digest=bytes=>{const hash=createHash("sha256").update(Buffer.from(bytes)).digest();return hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength);};
 return withReviewCrypto({subtle:{digest(algorithm,bytes){assert.equal(algorithm,"SHA-256");calls++;if(calls>1)return Promise.resolve(digest(bytes));const captured=Buffer.from(bytes);return new Promise((resolve,reject)=>{release=fail=>fail?reject(Error("Older review crypto rejection")):resolve(digest(captured));entered.resolve();});}}},()=>fn({entered:entered.promise,release:fail=>release(fail),calls:()=>calls}));
}
function replaceReviewContext(f,change){
 if(change==="gm-reference"){const next={...f.gm};f.game.users.set(next.id,next);f.game.user=next;}
 else if(change==="world")f.game.world.id="another-world";
 else if(change==="game")globalThis.game={...f.game};
 else assert.fail("Unknown context change "+change);
}
function commandOutcome(f,outcome){f.kind.value="commands";if(outcome==="missing")f.storage.commandFlag=undefined;else if(outcome==="unsupported")f.storage.commandFlag="unsupported captured command history";else if(outcome==="empty")f.storage.commandFlag=JSON.stringify({...COMMAND_REVIEW_ROOTS.initial,store:{...COMMAND_REVIEW_ROOTS.initial.store,entries:[]}});}

test("record kind has a visible settlement default and explicit command history",()=>run(async f=>{
 const initial=await f.sheet._prepareContext({});assert.equal(initial.recordKinds.find(k=>k.selected).id,"settlement");assert.equal(initial.invalidKind,false);assert.equal(f.kind.value,"settlement");
 f.kind.value="commands";await f.sheet._reviewRecord();assert.equal(f.sheet._review.recordKind,"commands");assert.equal(f.sheet._review.revision,1);const context=await f.sheet._prepareContext({});assert.equal(context.recordKinds.find(k=>k.selected).id,"commands");assert.equal(context.review.commandHistory,true);assert.equal(context.review.requests[0].binding.request.expectedStoreRevision,0);
 f.sheet._downloadReview();assert.deepEqual(downloads,[[COMMAND_REVIEW_TEXTS.pending,"text/plain;charset=utf-8",`campaign-command-review-${f.storage.id}.txt`]]);
}));
test("kind input clears the prior snapshot/export and an eventless kind change cannot download it",()=>run(async f=>{
 await f.sheet._reviewRecord();f.kind.value="commands";f.kind.dispatchEvent(new Event("input"));assert.equal(f.sheet._review,null);f.sheet._downloadReview();assert.equal(downloads.length,0);
 await f.sheet._reviewRecord();assert.equal(f.sheet._review.recordKind,"commands");f.kind.value="settlement";f.sheet._downloadReview();assert.equal(downloads.length,0);assert.equal(f.sheet._review,null);assert.match(f.status.textContent,/Choices changed/);
}));
for(const invalid of ["","future-kind"])test(`invalid kind ${JSON.stringify(invalid)} stays invalid across error rendering and another review`,()=>run(async f=>{
 f.kind.value=invalid;f.storage.getFlag=()=>{throw Error("Invalid kind must not read a flag");};await f.sheet._reviewRecord();assert.ok(f.sheet._errors.recordKind);assert.equal(f.doc.activeElement,f.kind);assert.equal(f.sheet._review,null);const context=f.sheet.painted.at(-1);assert.equal(context.invalidKind,true);assert.ok(context.recordKinds.every(k=>!k.selected));assert.equal(f.kind.value,invalid);
 await f.sheet._reviewRecord();assert.ok(f.sheet._errors.recordKind);assert.equal(f.sheet._review,null);f.sheet._downloadReview();assert.equal(downloads.length,0);
}));
test("held digest immediately clears the old export and announces progress",()=>run(async f=>{
 await f.sheet._reviewRecord();const oldClears=f.result.clears;f.kind.value="commands";
 await holdFirstReviewDigest(async hold=>{const operation=f.sheet._reviewRecord();await reviewGate(hold.entered,"first hash");assert.equal(f.sheet._review,null);assert.ok(f.result.clears>oldClears);assert.match(f.status.textContent,/Reviewing the captured record/);f.sheet._downloadReview();assert.equal(downloads.length,0);hold.release();await operation;assert.equal(f.sheet._review.recordKind,"commands");});
}));
for(const field of ["kind","namespace","storageInput"])test(`${field} choice change during hashing suppresses the old result`,()=>run(async f=>{
 f.kind.value="commands";await holdFirstReviewDigest(async hold=>{const operation=f.sheet._reviewRecord();await reviewGate(hold.entered,"choice hash");f[field].value=field==="kind"?"settlement":field==="namespace"?"changed-namespace":f.gm.uuid;f.sheet._changeChoice();const paints=f.sheet.painted.length;hold.release();await operation;assert.equal(f.sheet._review,null);assert.equal(f.sheet.painted.length,paints);f.sheet._downloadReview();assert.equal(downloads.length,0);});
}));
for(const field of ["kind","namespace"])test(`eventless ${field} edit during hashing is detected before applying results`,()=>run(async f=>{
 f.kind.value="commands";await holdFirstReviewDigest(async hold=>{const operation=f.sheet._reviewRecord();await reviewGate(hold.entered,"eventless hash");f[field].value=field==="kind"?"settlement":"changed-namespace";hold.release();await operation;assert.equal(f.sheet._review,null);assert.equal(f.sheet.painted.length,0);assert.match(f.status.textContent,/Choices changed/);});
}));
for(const rejectOlder of [false,true])test(`newer command review survives older digest ${rejectOlder?"rejection":"success"}`,()=>run(async f=>{
 f.kind.value="commands";await holdFirstReviewDigest(async hold=>{const older=f.sheet._reviewRecord();await reviewGate(hold.entered,"older hash");f.storage.commandFlag=COMMAND_REVIEW_TEXTS.settled;await f.sheet._reviewRecord();const newer=f.sheet._review,focusCount=f.focuses.length,message=f.status.textContent;assert.equal(newer.revision,2);hold.release(rejectOlder);await older;assert.equal(f.sheet._review,newer);assert.equal(f.focuses.length,focusCount);assert.equal(f.status.textContent,message);f.sheet._downloadReview();assert.equal(downloads[0][0],COMMAND_REVIEW_TEXTS.settled);});
}));
for(const sameTarget of [false,true])test(`${sameTarget?"leaving/refocusing the original input":"new connected focus"} during hashing is preserved`,()=>run(async f=>{
 f.kind.value="commands";if(sameTarget)f.namespace.focus();await holdFirstReviewDigest(async hold=>{const operation=f.sheet._reviewRecord();await reviewGate(hold.entered,"focus hash");if(sameTarget)f.storageInput.focus();f.namespace.focus();const focusCount=f.focuses.length;hold.release();await operation;assert.equal(f.doc.activeElement,f.namespace);assert.equal(f.focuses.length,focusCount);assert.equal(f.sheet._review.status,"supported");});
}));
for(const mode of ["close","gm-loss","disconnect","gm-reference","world","game"])test(`${mode} during digest verification prevents export and focus`,()=>run(async f=>{
 f.kind.value="commands";await holdFirstReviewDigest(async hold=>{const operation=f.sheet._reviewRecord();await reviewGate(hold.entered,"context hash");if(mode==="close")await f.sheet.close();else if(mode==="gm-loss")f.gm.role=1;else if(mode==="disconnect")f.game.socket.connected=false;else replaceReviewContext(f,mode);hold.release();await operation;assert.equal(f.sheet._review,null);assert.equal(f.sheet.painted.length,0);assert.deepEqual(f.focuses,[]);f.sheet._downloadReview();assert.equal(downloads.length,0);});
}));
for(const c of COMMAND_REVIEW_RENDER_CONTEXT_CASES)for(const phase of ["prepare","paint"])test(`${c.change} during ${phase} refuses captured ${c.outcome} outcome`,()=>run(async f=>{
 commandOutcome(f,c.outcome);const gate=deferred();let entered;
 if(phase==="prepare"){f.sheet.baseContextGate=gate.promise;f.sheet.baseContextEntered=deferred();entered=f.sheet.baseContextEntered.promise;}else{f.sheet.renderGate=gate.promise;f.sheet.renderStarted=deferred();entered=f.sheet.renderStarted.promise;}
 const verify=async()=>{const operation=f.sheet._reviewRecord();await reviewGate(entered,"render "+phase);replaceReviewContext(f,c.change);gate.resolve();await operation;assert.equal(f.sheet._review,null);assert.equal(f.sheet.painted.length,0);assert.deepEqual(f.focuses,[]);assert.match(f.status.textContent,/context changed/);f.sheet._downloadReview();assert.equal(downloads.length,0);};
 if(c.outcome==="supported")await verify();else await withReviewCrypto(undefined,verify);
}));
for(const change of ["gm-reference","world","game"])test(`${change} after paint during held onRender clears export`,()=>run(async f=>{
 f.kind.value="commands";const gate=deferred();f.sheet.baseRenderGate=gate.promise;f.sheet.baseRenderEntered=deferred();const operation=f.sheet._reviewRecord();await reviewGate(f.sheet.baseRenderEntered.promise,"onRender");assert.equal(f.sheet.painted.length,1);replaceReviewContext(f,change);f.sheet._downloadReview();assert.equal(downloads.length,0);gate.resolve();await operation;assert.equal(f.sheet._review,null);assert.deepEqual(f.focuses,[]);assert.match(f.status.textContent,/context changed/);
}));
for(const change of ["gm-reference","world","game"])test(`${change} after completed review cannot reuse its download`,()=>run(async f=>{
 f.kind.value="commands";await f.sheet._reviewRecord();assert.equal(f.sheet._review.status,"supported");replaceReviewContext(f,change);f.sheet._downloadReview();assert.equal(downloads.length,0);assert.equal(f.sheet._review,null);assert.match(f.status.textContent,/context changed/);
}));
test("command snapshots retain captured names and JSON-string export after later storage deletion",()=>run(async f=>{
 f.kind.value="commands";f.storage.commandFlag="x\uD800y";await f.sheet._reviewRecord();assert.equal(f.sheet._review.status,"unsupported");const expected=JSON.stringify(f.storage.commandFlag);f.game.users.delete(f.storage.id);f.sheet._downloadReview();assert.deepEqual(downloads,[[expected,"application/json",`campaign-command-review-${f.storage.id}.json`]]);
}));
test("request metadata remains captured text for escaped template rendering",()=>run(async f=>{
 f.kind.value="commands";f.gm.name='<img src=x onerror="bad()">';f.game.actors.values().next().value.name='<script>bad()</script>';await f.sheet._reviewRecord();const context=await f.sheet._prepareContext({});assert.equal(context.review.requests[0].requesterName,f.gm.name);assert.equal(context.review.entries[0].name,'<script>bad()</script>');assert.equal(context.review.requests[0].binding.request.expectedStoreRevision,0);assert.equal(context.review.revision,1);assert.equal(context.recordKinds.find(k=>k.selected).id,"commands");
}));
test("prepared command-review UI obligations and context matrix remain frozen",()=>{assert.equal(COMMAND_REVIEW_UI_CASES.length,43);assert.equal(COMMAND_REVIEW_RENDER_CONTEXT_CASES.length,12);assert.ok(COMMAND_REVIEW_UI_CASES.every(s=>typeof s==="string"));assert.equal(Object.isFrozen(COMMAND_REVIEW_UI_CASES),true);assert.equal(Object.isFrozen(COMMAND_REVIEW_RENDER_CONTEXT_CASES),true);});
