// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=true;this.form={};this.events=[];}
  async submit(){this.events.push("submit");await new Promise(resolve=>setImmediate(resolve));this.events.push("saved");}
  async close(){this.rendered=false;this.events.push("closed");return this;}
  _onChangeForm(){this.events.push("autosave");}
  async _onRender(){await this.waitForRender;}
  async _preRender(){}
  async render(){this.events.push("rendered");return this._onRender({},{});}
  _processFormData(event,form,formData){return formData.object;}
  async _processSubmitData(event,form,patch){this.savedPatches??=[];this.savedPatches.push(structuredClone(patch));const gate=this.waitForSave;this.waitForSave=undefined;await gate;if(this.cancelSave)return {};const apply=(target,data)=>{for(const [key,value]of Object.entries(data)){if(value&&typeof value==="object")apply(target[key]??={},value);else target[key]=value;}};apply(this.document,patch);return {updated:this.document};}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{getProperty:(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object),expandObject:flat=>{const result={};for(const [path,value]of Object.entries(flat)){const parts=path.split(".");let target=result;for(const part of parts.slice(0,-1))target=target[part]??={};target[parts.at(-1)]=value;}return result;}}};
globalThis.game={i18n:{localize:key=>key}};
const {BallisticActorSheet,BallisticItemSheet}=await import("../module/sheets/record-sheet.mjs");
test("closing an editable record waits for the final focused field to save",async()=>{
  for(const Sheet of [BallisticActorSheet,BallisticItemSheet]){
    const sheet=new Sheet(),closing=sheet.close();assert.deepEqual(sheet.events,["submit"]);
    await closing;assert.deepEqual(sheet.events,["submit","saved","closed"]);
  }
});
test("closing an observer record never submits changes",async()=>{
  const sheet=new BallisticActorSheet();sheet.isEditable=false;await sheet.close();assert.deepEqual(sheet.events,["closed"]);
});

test("action selectors do not trigger document autosave while named record fields still do",()=>{
  const sheet=new BallisticActorSheet();
  sheet._onChangeForm({}, {target:{matches:()=>true}});assert.deepEqual(sheet.events,[]);
  sheet._onChangeForm({}, {target:{matches:()=>false}});assert.deepEqual(sheet.events,["autosave"]);
});

function renderFixture() {
  const input=new EventTarget();Object.assign(input,{dataset:{input:"distance"},type:"number",tagName:"INPUT",value:"0.25",matches:()=>false});
  const details=new EventTarget();Object.assign(details,{open:false,querySelector:()=>({textContent:"Movement"})});
  const sheet=new BallisticActorSheet();sheet.element={querySelectorAll:selector=>selector==="[data-input]"?[input]:selector==="details"?[details]:[],querySelector:()=>null};
  return {sheet,input,details};
}
test("repeated part renders bind one control listener and preserve action drafts and disclosure",async()=>{
  const {sheet,input,details}=renderFixture();let remembers=0;
  const remember=sheet._rememberControls.bind(sheet);sheet._rememberControls=()=>{remembers++;remember();};
  for(let index=0;index<10;index++)await sheet._onRender({},{});
  input.value="1";input.dispatchEvent(new Event("input"));assert.equal(remembers,1);
  details.open=true;details.dispatchEvent(new Event("toggle"));
  input.value="0.25";details.open=false;await sheet._onRender({},{});
  assert.equal(input.value,"1");assert.equal(details.open,true);
  await sheet.close();input.dispatchEvent(new Event("input"));assert.equal(remembers,1);
});
test("a superseded asynchronous render cannot rebind controls after a newer render or close",async()=>{
  const {sheet,input}=renderFixture();let release;
  sheet.waitForRender=new Promise(resolve=>{release=resolve;});
  const old=sheet._onRender({},{});sheet.waitForRender=undefined;await sheet._onRender({},{});
  const controller=sheet._controlListeners;release();await old;assert.equal(sheet._controlListeners,controller);
  let finish;sheet.waitForRender=new Promise(resolve=>{finish=resolve;});const pending=sheet._onRender({},{});
  await sheet.close();finish();await pending;assert.equal(controller.signal.aborted,true);
  assert.equal(sheet._controlListeners,controller);input.dispatchEvent(new Event("input"));assert.equal(sheet._controlValues,undefined);
});

test("disabled action selectors show rendered state rather than an older cached choice",async()=>{
  const {sheet,input}=renderFixture();Object.assign(input,{tagName:"SELECT",type:"select-one",value:"saved",options:[{value:"saved"},{value:"draft"}],matches:selector=>selector===":disabled"});
  sheet._controlValues=new Map([["distance","draft"]]);await sheet._onRender({},{});assert.equal(input.value,"saved");
});

test("named form fields submit only current permitted edits and block conflicting remote state",async()=>{
  const sheet=new BallisticActorSheet(),speed=new EventTarget(),name=new EventTarget();
  Object.assign(speed,{name:"system.speed",type:"number",value:"10",closest:()=>null,setCustomValidity:()=>{}});
  Object.assign(name,{name:"name",type:"text",value:"Original",closest:()=>null,setCustomValidity:()=>{}});
  sheet.document={name:"Original",system:{speed:10}};sheet.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?[speed,name]:[],querySelector:()=>null};
  await sheet._onRender({},{});speed.value="15";speed.dispatchEvent(new Event("input"));
  const submit=()=>sheet._processFormData(null,sheet.element,{object:{name:"Original","system.speed":Number(speed.value)}});
  assert.deepEqual(submit(),{"system.speed":15});
  sheet.document.name="Remote name";assert.deepEqual(submit(),{"system.speed":15});
  sheet.document.system.speed=20;assert.throws(submit,/BA.Drafts.Resolve/);
  await sheet._preRender({},{});await sheet._onRender({},{});assert.equal(speed.value,15);assert.equal(name.value,"Remote name");
  speed.disabled=true;sheet._recordDrafts.resolve("system.speed",20,true);assert.deepEqual(submit(),{});
});

test("a failed save keeps the sheet open and restores its control bindings",async()=>{
  const {sheet,input}=renderFixture();await sheet._onRender({},{});const original=sheet._controlListeners;
  sheet.submit=async()=>{throw new Error("save unavailable");};
  await assert.rejects(sheet.close(),/save unavailable/);assert.equal(sheet.rendered,true);assert.equal(original.signal.aborted,true);
  assert.equal(sheet._controlListeners.signal.aborted,false);input.value="1";input.dispatchEvent(new Event("input"));assert.equal(sheet._controlValues.get("distance"),"1");
});

function namedFixture(){const sheet=new BallisticActorSheet(),input=new EventTarget();Object.assign(input,{name:"name",type:"text",value:"Original",closest:()=>null,setCustomValidity:()=>{}});sheet.document={name:"Original",system:{}};sheet.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?[input]:[],querySelector:()=>null};return {sheet,input};}
test("typing and then reverting a visible field removes the abandoned draft",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});
  input.value="First";input.dispatchEvent(new Event("input"));input.value="Original";input.dispatchEvent(new Event("input"));
  assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:"Original"}}),{});assert.equal(sheet._recordDrafts.entries.size,0);
});
for(const newer of ["Second","Original"])test(`pending record save preserves the newer ${newer} edit and coalesces queued writes`,async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});let release;sheet.waitForSave=new Promise(resolve=>{release=resolve;});
  input.value="First";input.dispatchEvent(new Event("input"));const initial=sheet._processFormData(null,sheet.element,{object:{name:"First"}}),first=sheet._processSubmitData(null,sheet.element,initial);await new Promise(resolve=>setImmediate(resolve));
  input.value=newer;input.dispatchEvent(new Event("input"));const next=sheet._processFormData(null,sheet.element,{object:{name:newer}}),second=sheet._processSubmitData(null,sheet.element,next);release();await Promise.all([first,second]);
  assert.deepEqual(sheet.savedPatches,[{name:"First"},{name:newer}]);assert.equal(sheet.document.name,newer);assert.equal(sheet._recordDrafts.entries.size,0);
});
test("an invalid unsubmitted action input does not prevent closing a record",async()=>{
  const sheet=new BallisticActorSheet();sheet.form={checkValidity:()=>false,reportValidity:()=>{throw new Error("unrelated action validated");}};await sheet.close();assert.equal(sheet.rendered,false);
});
test("a normalized name save does not become an own-save conflict or reappear as dirty",async()=>{
  const {sheet,input}=namedFixture();sheet.document.validate=({changes})=>{if(typeof changes.name==="string")changes.name=changes.name.trim();};await sheet._onRender({},{});
  input.value="First ";input.dispatchEvent(new Event("input"));const prepared=sheet._processFormData(null,sheet.element,{object:{name:"First "}});await sheet._processSubmitData(null,sheet.element,prepared);
  assert.equal(sheet.document.name,"First");assert.equal(sheet._recordDrafts.entries.size,0);assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:input.value}}),{});
  input.value="Second";input.dispatchEvent(new Event("input"));assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:"Second"}}),{name:"Second"});
});
test("a canonical no-op is acknowledged even when Foundry returns no updated document",async()=>{
  const {sheet,input}=namedFixture();sheet.cancelSave=true;sheet.document.validate=({changes})=>{changes.name=changes.name.trim();};await sheet._onRender({},{});
  input.value="Original ";input.dispatchEvent(new Event("input"));const prepared=sheet._processFormData(null,sheet.element,{object:{name:input.value}});await sheet._processSubmitData(null,sheet.element,prepared);
  assert.equal(sheet._recordDrafts.entries.size,0);assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:input.value}}),{});
});
test("an unsatisfied canceled save rejects and retains local intent",async()=>{
  const {sheet,input}=namedFixture();sheet.cancelSave=true;await sheet._onRender({},{});input.value="First";input.dispatchEvent(new Event("input"));
  await assert.rejects(sheet._processSubmitData(null,sheet.element,{name:"First"}),/BA.Drafts.NotSaved/);assert.equal(sheet.document.name,"Original");assert.equal(sheet._recordDrafts.entries.get("name").value,"First");
});
