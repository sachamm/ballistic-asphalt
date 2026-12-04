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
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{getProperty:(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object)}};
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
  const input=new EventTarget();Object.assign(input,{dataset:{input:"distance"},type:"number",tagName:"INPUT",value:"0.25"});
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
