// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {applyPracticeRequestState,practiceRequestState,resetPracticeRequestState,runPracticeRequest} from "../module/sheets/practice-request.mjs";

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture() {
  const doc={focuses:[]};doc.body={isConnected:true};doc.activeElement=doc.body;
  const attributes=()=>{const map=new Map();return {getAttribute:name=>map.get(name)??null,setAttribute:(name,value)=>map.set(name,String(value)),removeAttribute:name=>map.delete(name)};};
  const section={...attributes()},status={textContent:""},error={textContent:""};
  const button={disabled:false,isConnected:true,focus(){doc.activeElement=this;doc.focuses.push("create");}};
  const outside={isConnected:true};
  const root={ownerDocument:doc,isConnected:true,contains:node=>[section,status,error,button].includes(node),
    querySelector:selector=>({"[data-practice-busy]":section,'[data-action="create"]':button,"[data-practice-status]":status,"[data-practice-error]":error})[selector]??null};
  const app={element:root,rendered:true,closes:0,async close(){this.closes++;this.rendered=false;resetPracticeRequestState(this);return this;}};
  return {doc,section,status,error,button,outside,root,app};
}

test("a pending practice request disables the button, marks the dialog busy and ignores a second activation",async()=>{
  const f=fixture(),gate=deferred();let sent=0;
  const first=runPracticeRequest(f.app,()=>{sent++;return gate.promise;});
  assert.equal(f.button.disabled,true);assert.equal(f.section.getAttribute("aria-busy"),"true");assert.match(f.status.textContent,/Sending/);
  assert.equal(await runPracticeRequest(f.app,()=>{sent++;}),false);assert.equal(sent,1);
  gate.resolve();assert.equal(await first,true);assert.equal(sent,1);assert.equal(f.app.closes,1);
  assert.equal(f.section.getAttribute("aria-busy"),null);
});

test("a failed send keeps the dialog open with a persistent alert and focus on the re-enabled button",async()=>{
  const f=fixture();
  assert.equal(await runPracticeRequest(f.app,async()=>{throw new Error("An active GM is required to resolve shared gameplay actions.");}),false);
  assert.equal(f.app.closes,0);assert.equal(f.button.disabled,false);assert.equal(f.section.getAttribute("aria-busy"),null);
  assert.equal(f.error.textContent,"An active GM is required to resolve shared gameplay actions.");assert.equal(f.status.textContent,"");
  assert.deepEqual(f.doc.focuses,["create"]);
  let sent=0;assert.equal(await runPracticeRequest(f.app,()=>{sent++;}),true);assert.equal(sent,1);assert.equal(f.error.textContent,"");
});

test("a failure without a usable message uses fallback text rather than an empty alert",async()=>{
  for(const thrown of [new Error("   "),"plain string",null]) {
    const f=fixture();await runPracticeRequest(f.app,async()=>{throw thrown;});
    assert.equal(f.error.textContent,"The practice request could not be sent.");
  }
});

test("a failure does not take focus back from a control outside the dialog",async()=>{
  const f=fixture(),gate=deferred();const run=runPracticeRequest(f.app,()=>gate.promise);
  f.doc.activeElement=f.outside;gate.reject(new Error("Socket closed."));await run;
  assert.deepEqual(f.doc.focuses,[]);assert.equal(f.doc.activeElement,f.outside);assert.equal(f.error.textContent,"Socket closed.");
});

test("a sent request stays locked when closing fails, so a retry cannot post a duplicate",async()=>{
  const f=fixture();f.app.close=async()=>{throw new Error("close failed");};let sent=0;
  assert.equal(await runPracticeRequest(f.app,()=>{sent++;}),true);
  assert.equal(f.button.disabled,true);assert.match(f.status.textContent,/sent/);assert.equal(f.error.textContent,"");
  assert.equal(await runPracticeRequest(f.app,()=>{sent++;}),false);assert.equal(sent,1);
});

test("a rerender after failure or while pending restores the same state from the application",async()=>{
  const f=fixture(),gate=deferred();const run=runPracticeRequest(f.app,()=>gate.promise);
  const fresh=fixture();fresh.app=f.app;applyPracticeRequestState(fresh.root,practiceRequestState(f.app));
  assert.equal(fresh.button.disabled,true);assert.equal(fresh.section.getAttribute("aria-busy"),"true");
  gate.reject(new Error("No GM."));await run;
  const after=fixture();applyPracticeRequestState(after.root,practiceRequestState(f.app));
  assert.equal(after.button.disabled,false);assert.equal(after.error.textContent,"No GM.");assert.equal(after.section.getAttribute("aria-busy"),null);
});

test("closing resets a settled dialog but keeps the guard for a request still in flight",async()=>{
  const f=fixture();await runPracticeRequest(f.app,()=>{});
  assert.deepEqual(practiceRequestState(f.app),{pending:false,sent:false,status:"",error:""});
  const g=fixture(),gate=deferred();let sent=0;const run=runPracticeRequest(g.app,()=>{sent++;return gate.promise;});
  g.app.rendered=false;resetPracticeRequestState(g.app);
  assert.equal(await runPracticeRequest(g.app,()=>{sent++;}),false);assert.equal(sent,1);
  gate.resolve();assert.equal(await run,true);assert.equal(g.app.closes,0);
  assert.equal(practiceRequestState(g.app).sent,false);
});

test("a request that fails after the dialog closed notifies and leaves no stale alert for the next opening",async()=>{
  const f=fixture(),gate=deferred(),notices=[];const run=runPracticeRequest(f.app,()=>gate.promise,{notify:message=>notices.push(message)});
  f.app.rendered=false;gate.reject(new Error("late failure"));assert.equal(await run,false);
  assert.deepEqual(notices,["late failure"]);
  assert.deepEqual(practiceRequestState(f.app),{pending:false,sent:false,status:"",error:""});assert.deepEqual(f.doc.focuses,[]);
  const g=fixture(),later=deferred();const second=runPracticeRequest(g.app,()=>later.promise,{notify:()=>{throw new Error("notifications unavailable");}});
  g.app.rendered=false;later.reject(null);assert.equal(await second,false);
  let sent=0;assert.equal(await runPracticeRequest(fixture().app,()=>{sent++;}),true);assert.equal(sent,1);
});

test("a second dialog cannot send while another dialog's request is in flight",async()=>{
  const first=fixture(),second=fixture(),gate=deferred();let sent=0;
  const run=runPracticeRequest(first.app,()=>{sent++;return gate.promise;});
  assert.equal(await runPracticeRequest(second.app,()=>{sent++;}),false);assert.equal(sent,1);
  assert.match(second.status.textContent,/already being sent/);assert.equal(second.button.disabled,false);assert.equal(second.error.textContent,"");
  gate.reject(new Error("first failed"));await run;
  assert.equal(await runPracticeRequest(second.app,()=>{sent++;}),true);assert.equal(sent,2);
});

test("the template exposes the dialog name, live regions and error description to assistive technology",async()=>{
  const {readFile}=await import("node:fs/promises");
  const template=await readFile(new URL("../templates/practice-setup.hbs",import.meta.url),"utf8");
  assert.match(template,/aria-labelledby="\{\{sheetId\}\}-heading"/);assert.match(template,/<h2 id="\{\{sheetId\}\}-heading">/);
  assert.match(template,/id="\{\{sheetId\}\}-status" data-practice-status role="status" aria-live="polite"/);
  const busy=template.slice(template.indexOf("<div data-practice-busy"),template.indexOf("</div>"));
  assert.match(busy,/data-action="create"/);assert.doesNotMatch(busy,/role="(status|alert)"|aria-live/);assert.match(template,/id="\{\{sheetId\}\}-error"[^>]*role="alert"/);
  assert.match(template,/data-action="create" aria-describedby="\{\{sheetId\}\}-error"\{\{#if practice\.locked\}\} disabled\{\{\/if\}\}/);
  assert.doesNotMatch(template,/style=/);
});

test("the registered dialog wires the shared state into its context, render and close lifecycle",async()=>{
  class Base {
    static DEFAULT_OPTIONS={};rendered=true;closed=0;
    async _prepareContext(){return {base:true};}
    async _onRender(){}
    _onClose(){this.closed++;}
  }
  const saved={foundry:globalThis.foundry,game:globalThis.game,Hooks:globalThis.Hooks},hooks=[];
  globalThis.foundry={applications:{api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class}}};
  globalThis.Hooks={on:name=>hooks.push(name),off:name=>hooks.splice(hooks.indexOf(name),1)};
  globalThis.game={user:{id:"gm",isGM:true},users:{contents:[{id:"gm",isGM:true,name:"GM"},{id:"pat",isGM:false,name:"Pat"}]},scenes:[],i18n:{localize:key=>key,format:key=>key}};
  try {
    const {PracticeSetup}=await import("../module/sheets/practice-setup.mjs");
    assert.deepEqual(PracticeSetup.DEFAULT_OPTIONS.classes,["ballistic-asphalt"]);
    const app=new PracticeSetup(),f=fixture();app.element=f.root;app.close=async()=>{throw new Error("close failed");};
    await runPracticeRequest(app,()=>{});
    const prepared=await app._prepareContext({});
    assert.equal(prepared.base,true);
    assert.equal(prepared.sheetId,"ba-practice-setup");
    assert.deepEqual(prepared.practice,{pending:false,sent:true,status:"Practice request sent. The result appears in chat.",error:"",locked:true});
    assert.equal(prepared.arena,null,"no arena yet");assert.deepEqual(prepared.sides.map(side=>side.label),["BA.Practice.First","BA.Practice.Second"]);
    for(const side of prepared.sides){assert.ok(side.designs.length>0);assert.equal(side.designs.filter(entry=>entry.selected).length,1);assert.deepEqual(side.owners.map(entry=>entry.value),["","pat"]);}
    game.user.isGM=false;assert.equal(app._canRender({}),false,"the window is the GM's");game.user.isGM=true;
    const rerendered=fixture();app.element=rerendered.root;await app._onRender({},{});assert.equal(rerendered.button.disabled,true);assert.ok(hooks.length>0);
    app._onClose({});assert.equal(app.closed,1);assert.equal(hooks.length,0);assert.equal((await app._prepareContext({})).practice.locked,false);
  } finally {for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});

test("a dialog replaced by a newer instance reports failure by notification and is not closed on success",async()=>{
  const f=fixture(),gate=deferred(),notices=[];const run=runPracticeRequest(f.app,()=>gate.promise,{notify:message=>notices.push(message)});
  f.root.isConnected=false;gate.reject(new Error("replaced failure"));assert.equal(await run,false);
  assert.deepEqual(notices,["replaced failure"]);assert.deepEqual(f.doc.focuses,[]);
  assert.deepEqual(practiceRequestState(f.app),{pending:false,sent:false,status:"",error:""});
  const g=fixture(),later=deferred();const second=runPracticeRequest(g.app,()=>later.promise);
  g.root.isConnected=false;later.resolve();assert.equal(await second,true);assert.equal(g.app.closes,0);
  assert.equal(practiceRequestState(g.app).sent,false);
});

test("the registered create action shows a send failure in the dialog and notifies one that lands after close",async()=>{
  class Base {static DEFAULT_OPTIONS={};rendered=true;async _prepareContext(){return {};}async _onRender(){}_onClose(){}}
  const saved={foundry:globalThis.foundry,game:globalThis.game,ui:globalThis.ui},notices=[];
  globalThis.foundry={utils:{randomID:()=>"operation-0001"},applications:{api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class}}};
  globalThis.game={users:{activeGM:null}};globalThis.ui={notifications:{error:message=>notices.push(message)}};
  try {
    const {PracticeSetup}=await import("../module/sheets/practice-setup.mjs"),create=PracticeSetup.DEFAULT_OPTIONS.actions.create;
    const open=new PracticeSetup(),f=fixture();open.element=f.root;
    await create.call(open);assert.equal(f.error.textContent,"An active GM is required to resolve shared gameplay actions.");assert.deepEqual(notices,[]);
    const closed=new PracticeSetup(),g=fixture();closed.element=g.root;closed.rendered=false;
    await create.call(closed);assert.deepEqual(notices,["An active GM is required to resolve shared gameplay actions."]);assert.equal(g.error.textContent,"");
  } finally {for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});

test("pressing Create with the keyboard keeps focus inside the window while the request is pending",async()=>{
  // Live check for #186: the disabled button dropped focus to the page, and Foundry takes Tab there.
  const f=fixture(),gate=deferred();f.status.focus=function(){f.doc.activeElement=this;f.doc.focuses.push("status");};
  f.doc.activeElement=f.button;
  const run=runPracticeRequest(f.app,()=>gate.promise);
  assert.equal(f.button.disabled,true);assert.equal(f.doc.activeElement,f.status);assert.equal(f.status.tabIndex,-1);assert.deepEqual(f.doc.focuses,["status"]);
  // A later repaint of the same pending state does not move focus again.
  applyPracticeRequestState(f.root,practiceRequestState(f.app));assert.deepEqual(f.doc.focuses,["status"]);
  gate.reject(new Error("No GM."));await run;
  assert.equal(f.button.disabled,false);assert.equal(f.doc.activeElement,f.button,"a failed request returns focus to the retry button");
  // Focus that was elsewhere when the request started is left alone.
  const g=fixture(),other=deferred();g.status.focus=()=>{throw new Error("focus must not move");};g.doc.activeElement=g.outside;
  const second=runPracticeRequest(g.app,()=>other.promise);assert.equal(g.doc.activeElement,g.outside);other.resolve();await second;
});

test("a window that stays open shows the answer, unlocks and takes focus back for its next request",async()=>{
  const f=fixture();f.doc.activeElement=f.button;
  assert.equal(await runPracticeRequest(f.app,async()=>"Created the arena.",{keepOpen:true}),true);
  assert.equal(f.app.closes,0);assert.equal(f.status.textContent,"Created the arena.");assert.equal(f.button.disabled,false);assert.equal(f.doc.activeElement,f.button);
  assert.equal(await runPracticeRequest(f.app,async()=>"Again.",{keepOpen:true}),true);assert.equal(f.status.textContent,"Again.");
});
