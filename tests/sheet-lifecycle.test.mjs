// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {movementInputView} from "../module/sheets/movement-inputs.mjs";
import {attackNumberGroup,attackNumberKeys,personalInjuryKindView,PERSONAL_INJURY_KINDS} from "../module/sheets/attack-inputs.mjs";
import {PERSONAL_INJURY_INPUT_CASES,PERSONAL_INJURY_KIND_READOUT_CASES,PERSONAL_INJURY_KIND_LABELS} from "./fixtures/personal-injury-inputs.mjs";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=true;this.form={};this.events=[];}
  async submit(){this.events.push("submit");await new Promise(resolve=>setImmediate(resolve));this.events.push("saved");}
  async close(){this.rendered=false;this.events.push("closed");return this;}
  _onChangeForm(){this.events.push("autosave");}
  async _onRender(){await this.waitForRender;}
  async _preRender(){}
  async render(){this.events.push("rendered");return this._onRender({},{});}
  _processFormData(event,form,formData){return formData.object;}
  _prepareSubmitData(event,form,formData){const patch=this._processFormData(event,form,formData);this.document.validate?.({changes:patch});return patch;}
  async _processSubmitData(event,form,patch){this.savedPatches??=[];this.savedPatches.push(structuredClone(patch));const gate=this.waitForSave;this.waitForSave=undefined;await gate;if(this.rejectSave)throw this.rejectSave;if(this.cancelSave)return {};const apply=(target,data)=>{for(const [key,value]of Object.entries(data)){if(value&&typeof value==="object")apply(target[key]??={},value);else target[key]=value;}};apply(this.document,patch);this.afterSave?.(patch);return {updated:this.document};}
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

test("a local scene-target change never submits the record's pending fields",()=>{
  const sheet=new BallisticActorSheet();
  sheet._onChangeForm({}, {target:{matches:selector=>selector.includes("[data-scene-target]")}});
  assert.deepEqual(sheet.events,[]);assert.equal(sheet.savedPatches,undefined);
});

test("scene-target hooks bind once across renders and stop with the sheet",async()=>{
  const previous={Hooks:globalThis.Hooks,canvas:globalThis.canvas,CONST:globalThis.CONST,user:game.user};
  const registered=new Map(),removed=[],calls=[];let sequence=0;
  const t={isVisible:true,actor:{type:"vehicle"},document:{id:"target",uuid:"Scene.s.Token.target",parent:{id:"s"},name:"Target",displayName:50}};
  globalThis.Hooks={on:(event,callback)=>{const id=++sequence;registered.set(id,{event,callback});return id;},off:(event,id)=>{removed.push({event,id});registered.delete(id);}};
  globalThis.CONST={TOKEN_DISPLAY_MODES:{ALWAYS:50}};game.user={id:"local",targets:new Set(),isGM:false};
  globalThis.canvas={ready:true,scene:{id:"s"},tokens:{placeables:[t],setTargets:(ids,options)=>{calls.push({ids,options});game.user.targets=new Set(ids.length?[t]:[]);}}};
  const select=new EventTarget();Object.assign(select,{ownerDocument:{createElement:()=>({})},replaceChildren(...options){this.options=options;}});
  const status={textContent:""},sheet=new BallisticActorSheet();sheet.element={querySelector:selector=>selector==="[data-scene-target]"?select:selector==="[data-scene-target-status]"?status:null};
  try{
    for(let i=0;i<10;i++){sheet._controlListeners?.abort();sheet._controlListeners=new AbortController();sheet._bindSceneTargets({signal:sheet._controlListeners.signal});}
    assert.equal(sequence,11);assert.equal(registered.size,11);
    select.value=t.document.uuid;select.dispatchEvent(new Event("change"));assert.deepEqual(calls,[{ids:["target"],options:{mode:"replace"}}]);assert.equal(status.textContent,"Target: Target · Vehicle.");
    let refreshes=0;const refresh=sheet._refreshSceneTargets.bind(sheet);sheet._refreshSceneTargets=()=>{refreshes++;refresh();};
    for(const row of registered.values())if(row.event==="targetToken")row.callback({id:"other"});await Promise.resolve();assert.equal(refreshes,0);
    for(const row of registered.values())if(["sightRefresh","visibilityRefresh"].includes(row.event))row.callback();await Promise.resolve();assert.equal(refreshes,1);
    const emit=async event=>{for(const row of registered.values())if(row.event===event)row.callback();await Promise.resolve();};
    Object.assign(CONST.TOKEN_DISPLAY_MODES,{CONTROL:10,OWNER:40});
    for(const [event,mode,property] of [["controlToken",10,"controlled"],["updateActor",40,"isOwner"],["updateUser",40,"isOwner"]]){
      t.document.displayName=mode;t[property]=true;await emit(event);
      assert.equal(status.textContent,"Target: Target · Vehicle.");
      t[property]=false;await emit(event);
      assert.equal(status.textContent,"Target: Vehicle.");
      assert.equal(select.options[1].textContent,"Vehicle");
      assert.equal(select.value,t.document.uuid);
    }
    let focused=0;status.focus=()=>{focused++;select.ownerDocument.activeElement=status;};
    select.ownerDocument.activeElement=select;canvas.ready=false;await emit("canvasTearDown");
    assert.equal(select.disabled,true);assert.equal(focused,1);assert.equal(select.value,"");
    assert.equal(status.textContent,"Open a scene to choose a target.");
    await emit("sightRefresh");assert.equal(focused,1);
    canvas.ready=true;await emit("canvasReady");assert.equal(select.value,t.document.uuid);
    assert.equal(select.disabled,false);assert.equal(focused,1);
    sheet.isEditable=false;await sheet.close();assert.equal(registered.size,0);assert.equal(removed.length,11);select.dispatchEvent(new Event("change"));assert.equal(calls.length,1);
  }finally{globalThis.Hooks=previous.Hooks;globalThis.canvas=previous.canvas;globalThis.CONST=previous.CONST;game.user=previous.user;}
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
  Object.assign(speed,{dataset:{},name:"system.speed",type:"number",value:"10",closest:()=>null,setCustomValidity:()=>{}});
  Object.assign(name,{dataset:{},name:"name",type:"text",value:"Original",closest:()=>null,setCustomValidity:()=>{}});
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

function namedFixture(){const sheet=new BallisticActorSheet(),input=new EventTarget();Object.assign(input,{dataset:{},name:"name",type:"text",value:"Original",closest:()=>null,setCustomValidity:()=>{}});sheet.document={name:"Original",system:{}};sheet.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?[input]:[],querySelector:()=>null};return {sheet,input};}
test("typing and then reverting a visible field removes the abandoned draft",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});
  input.value="First";input.dispatchEvent(new Event("input"));input.value="Original";input.dispatchEvent(new Event("input"));
  assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:"Original"}}),{});assert.equal(sheet._recordDrafts.entries.size,0);
});
// Found live (#186): a player loses "Add to design" after the first build but keeps the equipment search.
for(const offered of [true,false])test(`a sheet ${offered?"with":"without"} the Add to design button finishes rendering`,async()=>{
  const {sheet}=namedFixture(),previous={Option:globalThis.Option,settings:game.settings};let restored=0;
  const control=()=>Object.assign(new EventTarget(),{value:"",dataset:{},replaceChildren(...options){this.options=options;}});
  const parts={'[data-input="equipmentSearch"]':control(),'[data-input="equipmentType"]':control(),'[data-input="preset"]':control(),"[data-equipment-count]":{}};
  const install=parts['[data-action="install"]']=offered?{disabled:true}:null;
  sheet.element.querySelector=selector=>parts[selector]??null;sheet._restoreRecordFocus=()=>{restored++;};
  globalThis.Option=class{constructor(label,value){Object.assign(this,{label,value});}};game.settings={get:()=>false};
  try{
    await sheet._onRender({},{});
    assert.match(parts["[data-equipment-count]"].textContent,/^[1-9]\d* equipment choices$/);
    assert.equal(restored,1,"Render must reach the focus step after the equipment filter");
    if(offered)assert.equal(install.disabled,false);
  }finally{if(previous.Option===undefined)delete globalThis.Option;else globalThis.Option=previous.Option;game.settings=previous.settings;}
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

test("failed record saves remain identified through renders and clear only when the edit is saved",async()=>{
  const {sheet,input}=namedFixture();sheet.cancelSave=true;await sheet._onRender({},{});input.value="First";input.dispatchEvent(new Event("input"));
  await assert.rejects(sheet._processSubmitData(null,sheet.element,{name:"First"}),/BA.Drafts.NotSaved/);
  await sheet._preRender({},{});await sheet._onRender({},{});assert.equal(input.value,"First");assert.deepEqual([...sheet._recordSaveErrors],["name"]);
  sheet.cancelSave=false;await sheet._processSubmitData(null,sheet.element,{name:"First"});assert.equal(sheet.document.name,"First");assert.equal(sheet._recordSaveErrors.size,0);
});

test("preparation validation failures retain field recovery before any update is attempted",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});input.value="First";input.dispatchEvent(new Event("input"));sheet.document.validate=()=>{throw Object.assign(new Error("invalid record"),{getAllFailures:()=>({name:{invalidValue:"First"}})});};
  assert.throws(()=>sheet._prepareSubmitData(null,sheet.element,{object:{name:"First"}}),/invalid record/);
  assert.deepEqual([...sheet._recordSaveErrors],["name"]);assert.deepEqual([...sheet._recordInvalidFields],["name"]);assert.equal(sheet.savedPatches,undefined);assert.equal(sheet.document.name,"Original");
});

test("using a saved value discards only that local edit and cannot submit another draft",async()=>{
  const {sheet,input}=namedFixture(),other=new EventTarget();Object.assign(other,{dataset:{},name:"system.notes",type:"text",value:"Old note",closest:()=>null,setCustomValidity:()=>{}});sheet.document.system.notes="Old note";
  sheet.element.querySelectorAll=selector=>selector==="input[name],select[name],textarea[name]"?[input,other]:[];await sheet._onRender({},{});
  input.value="Draft";input.dispatchEvent(new Event("input"));other.value="New note";other.dispatchEvent(new Event("input"));sheet._recordSaveErrors=new Set(["name"]);
  await sheet.constructor.DEFAULT_OPTIONS.actions.restoreRecordField.call(sheet,null,{dataset:{field:"name"}});
  assert.equal(input.value,"Original");assert.equal(other.value,"New note");assert.equal(sheet._recordDrafts.entries.has("name"),false);assert.equal(sheet._recordDrafts.entries.get("system.notes").value,"New note");assert.equal(sheet.savedPatches,undefined);assert.equal(sheet._recordSaveErrors.size,0);
});

test("queued writes prevent restoring a value until every queued save has settled",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});let release;sheet.waitForSave=new Promise(resolve=>{release=resolve;});input.value="First";input.dispatchEvent(new Event("input"));
  const first=sheet._processSubmitData(null,sheet.element,{name:"First"});await new Promise(resolve=>setImmediate(resolve));input.value="Second";input.dispatchEvent(new Event("input"));const second=sheet._processSubmitData(null,sheet.element,{name:"Second"});
  assert.equal(sheet._recordSavePending,2);await sheet.constructor.DEFAULT_OPTIONS.actions.restoreRecordField.call(sheet,null,{dataset:{field:"name"}});assert.equal(input.value,"Second");assert.equal(sheet._recordDrafts.entries.get("name").value,"Second");
  release();await Promise.all([first,second]);assert.equal(sheet._recordSavePending,0);assert.equal(sheet.document.name,"Second");
});

test("an older acknowledgment does not clear a failed field while a newer edit remains",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});sheet._recordSaveErrors=new Set(["name"]);let release;sheet.waitForSave=new Promise(resolve=>{release=resolve;});input.value="First";input.dispatchEvent(new Event("input"));
  const save=sheet._processSubmitData(null,sheet.element,{name:"First"});await new Promise(resolve=>setImmediate(resolve));input.value="Second";input.dispatchEvent(new Event("input"));release();await save;
  assert.equal(sheet.document.name,"First");assert.equal(input.value,"Second");assert.deepEqual([...sheet._recordSaveErrors],["name"]);assert.equal(sheet._recordDrafts.entries.get("name").value,"Second");
});

for(const unavailable of ["ownership","rules"])test(`${unavailable} loss shows authoritative values and permits close without touching quarantined drafts`,async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});input.value="Private local edit";input.dispatchEvent(new Event("input"));sheet.document.name="Remote";sheet._recordSaveErrors=new Set(["name"]);
  if(unavailable==="ownership")sheet.isEditable=false;else sheet._rulesSupported=false;input.disabled=true;
  await sheet._onRender({},{});assert.equal(input.value,"Remote");assert.equal(sheet._recordDrafts.entries.get("name").value,"Private local edit");
  await sheet.close();assert.equal(sheet.rendered,false);assert.deepEqual(sheet.events,["closed"]);assert.equal(sheet._recordDrafts.entries.get("name").value,"Private local edit");
});

test("permission loss before a queued save starts prevents that queued mutation",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});let release;sheet._recordSave=new Promise(resolve=>{release=resolve;});input.value="First";input.dispatchEvent(new Event("input"));
  const save=sheet._processSubmitData(null,sheet.element,{name:"First"});sheet.isEditable=false;release();await save;
  assert.equal(sheet.savedPatches,undefined);assert.equal(sheet.document.name,"Original");assert.equal(sheet._recordDrafts.entries.get("name").value,"First");assert.equal(sheet._recordSavePending,0);
});

test("a locked conflicting field cannot trap closing or block saving another permitted edit",async()=>{
  const {sheet,input}=namedFixture(),speed=new EventTarget();Object.assign(speed,{dataset:{},name:"system.speed",type:"number",value:"10",closest:()=>null,setCustomValidity:()=>{}});sheet.document.system.speed=10;sheet.element.querySelectorAll=selector=>selector==="input[name],select[name],textarea[name]"?[input,speed]:[];await sheet._onRender({},{});
  speed.value="15";speed.dispatchEvent(new Event("input"));sheet.document.system.speed=20;speed.disabled=true;await sheet._onRender({},{});assert.equal(speed.value,20);
  input.value="New name";input.dispatchEvent(new Event("input"));assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:"New name","system.speed":20}}),{name:"New name"});await sheet._processSubmitData(null,sheet.element,{name:"New name"});assert.equal(sheet.document.name,"New name");assert.equal(sheet.document.system.speed,20);assert.deepEqual(sheet._recordDrafts.entries.get("system.speed"),{base:10,value:15});
  await sheet.close();assert.equal(sheet.rendered,false);assert.deepEqual(sheet._recordDrafts.entries.get("system.speed"),{base:10,value:15});
});

test("a native-invalid edit receives persistent recovery when close is rejected",async()=>{
  const {sheet,input}=namedFixture();let reports=0;Object.assign(input,{checkValidity:()=>false,reportValidity:()=>reports++});await sheet._onRender({},{});input.value="";input.dispatchEvent(new Event("input"));
  await assert.rejects(sheet.close(),/BA.Drafts.Invalid/);assert.equal(sheet.rendered,true);assert.equal(reports,1);assert.deepEqual([...sheet._recordSaveErrors],["name"]);assert.deepEqual([...sheet._recordInvalidFields],["name"]);assert.equal(sheet.savedPatches,undefined);
});

test("late validation of an older attempted value cannot mark a newer edit invalid",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});let release;sheet.waitForSave=new Promise(resolve=>{release=resolve;});sheet.rejectSave=Object.assign(new Error("older value invalid"),{getAllFailures:()=>({name:{invalidValue:"First"}})});input.value="First";input.dispatchEvent(new Event("input"));
  const save=sheet._processSubmitData(null,sheet.element,{name:"First"});await new Promise(resolve=>setImmediate(resolve));input.value="Second";input.dispatchEvent(new Event("input"));release();await assert.rejects(save,/older value invalid/);
  assert.deepEqual([...sheet._recordSaveErrors],["name"]);assert.equal(sheet._recordInvalidFields.has("name"),false);assert.equal(sheet._recordDrafts.entries.get("name").value,"Second");assert.equal(sheet.document.name,"Original");
});

test("a quarantined locked conflict cannot prevent a sheet command from reaching normal admission",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});input.value="Local";input.dispatchEvent(new Event("input"));sheet.document.name="Remote";input.disabled=true;
  const messages=[],errors=[],previous={users:game.users,settings:game.settings,chat:globalThis.ChatMessage,ui:globalThis.ui,escape:foundry.utils.escapeHTML,clone:foundry.utils.deepClone};
  try{game.users={activeGM:{id:"gm"}};game.settings={get:()=>({id:"test",turn:1,phase:2})};globalThis.ChatMessage={create:async value=>{messages.push(value);return value;}};globalThis.ui={notifications:{error:value=>errors.push(value)}};foundry.utils.escapeHTML=value=>value;foundry.utils.deepClone=structuredClone;
    sheet.document.uuid="Actor.test";await sheet._command("skip",{note:"test"});assert.deepEqual(errors,[]);assert.equal(messages.length,1);assert.equal(messages[0].flags["ballistic-asphalt"].command.action,"skip");assert.equal(sheet._recordDrafts.entries.get("name").value,"Local");
  }finally{game.users=previous.users;game.settings=previous.settings;globalThis.ChatMessage=previous.chat;globalThis.ui=previous.ui;foundry.utils.escapeHTML=previous.escape;foundry.utils.deepClone=previous.clone;}
});

const targetFixture=()=>{const t=id=>({isVisible:true,actor:{type:"vehicle"},document:{id,uuid:`Scene.s.Token.${id}`,parent:{id:"s"},displayName:0}}),a=t("a"),b=t("b");return {a,b,state:{ready:true,sceneId:"s",tokens:[a,b],targeted:[a],displayModes:{NONE:0}}};};

test("token-targeted sheet commands reject ambiguous selection before submitting pending record fields",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});input.value="Local";input.dispatchEvent(new Event("input"));const {state,a,b}=targetFixture();state.targeted=[a,b];sheet._sceneTargetState=()=>state;
  const query=sheet.element.querySelector;sheet.element.querySelector=selector=>['[data-input="exitSquareX"]','[data-input="exitSquareY"]'].includes(selector)?{value:"",validity:{badInput:false,valid:true},matches:()=>false}:query(selector);
  const errors=[],prior=globalThis.ui;globalThis.ui={notifications:{error:message=>errors.push(message)}};
  try{for(const action of ["personalAttack","meleeAttack","usePortableExtinguisher","collision","door","board","disembark","startVehicle","stopVehicle"])await sheet._command(action);assert.equal(errors.length,9);assert(errors.every(message=>message.includes("Choose one visible")));assert.deepEqual(sheet.events,[]);assert.equal(sheet.document.name,"Original");assert.equal(sheet._recordDrafts.entries.get("name").value,"Local");}
  finally{globalThis.ui=prior;}
});

for(const change of ["changed","hidden","multiple"])test(`a ${change} target during a field save prevents the queued sheet action`,async()=>{
  const {sheet}=namedFixture(),{a,b,state}=targetFixture();sheet._sceneTargetState=()=>state;let release;const gate=new Promise(resolve=>{release=resolve;});sheet.submit=async()=>{sheet.events.push("submit");await gate;sheet.events.push("saved");};const errors=[],prior=globalThis.ui;globalThis.ui={notifications:{error:message=>errors.push(message)}};
  try{const action=sheet._command("personalAttack");await Promise.resolve();assert.deepEqual(sheet.events,["submit"]);if(change==="changed")state.targeted=[b];if(change==="hidden")a.document.hidden=true;if(change==="multiple")state.targeted=[a,b];release();await action;assert.deepEqual(sheet.events,["submit","saved"]);assert.equal(errors.length,1);assert.match(errors[0],change==="changed"?/target changed while saving/:/Choose one visible/);}
  finally{globalThis.ui=prior;}
});

test("ground, dropped and linked-dropped firing do not require a scene-token target",()=>{
  const sheet=new BallisticActorSheet(),weapon=(id,kind,link)=>({id,type:"weapon",system:{kind,link,mount:"front",location:"equipment",damage:"1d6",durability:{value:3}}}),gun=weapon("gun","projectile","legacy"),mine=weapon("mine","mine","legacy"),oil=weapon("oil","oil"),links=[{id:"drops",type:"component",system:{kind:"weaponLink",linkMembers:["mine","oil"],durability:{value:1}}},{id:"mixed",type:"component",system:{kind:"weaponLink",linkMembers:["mine","gun"],durability:{value:1}}}],items=[gun,mine,oil,...links];
  sheet.document={system:{design:{body:"luxury"}},items:{contents:items,get:id=>items.find(i=>i.id===id),filter:predicate=>items.filter(predicate)}};
  for(const payload of [{itemId:"gun",targetType:"ground"},{itemId:"oil"},{itemId:"mine",single:true},{itemId:"drops"}])assert.equal(sheet._usesSceneTarget("attack",payload),false);
  for(const payload of [{itemId:"gun"},{itemId:"mine"},{itemId:"mixed"}])assert.equal(sheet._usesSceneTarget("attack",payload),true);
  // An illumination launcher has no target either (Compendium 1990 p. 77), alone or linked with its like or with dropped weapons.
  const shell=id=>({...weapon(id,"projectile"),system:{...weapon(id,"projectile").system,areaLight:true}}),lit=[shell("shell"),shell("shell2"),{...shell("grouped"),system:{...shell("grouped").system,link:"legacy"}}];
  const more=[...lit,{id:"shells",type:"component",system:{kind:"weaponLink",linkMembers:["shell","shell2"],durability:{value:1}}},{id:"shellDrop",type:"component",system:{kind:"weaponLink",linkMembers:["shell","oil"],durability:{value:1}}},{id:"shellGun",type:"component",system:{kind:"weaponLink",linkMembers:["shell","gun"],durability:{value:1}}}];
  items.push(...more);
  for(const payload of [{itemId:"shell"},{itemId:"shell",single:true},{itemId:"shells"},{itemId:"shellDrop"},{itemId:"grouped",single:true}])assert.equal(sheet._usesSceneTarget("attack",payload),false,JSON.stringify(payload));
  for(const payload of [{itemId:"shellGun"},{itemId:"grouped"}])assert.equal(sheet._usesSceneTarget("attack",payload),true,JSON.stringify(payload));
});

test("a queued save cannot read unprojected replacement markup over a newer local edit",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});let release;sheet.waitForSave=new Promise(resolve=>{release=resolve;});input.value="First";input.dispatchEvent(new Event("input"));const first=sheet._processSubmitData(null,sheet.element,{name:"First"});await new Promise(resolve=>setImmediate(resolve));
  input.value="Second";input.dispatchEvent(new Event("input"));const second=sheet._processSubmitData(null,sheet.element,{name:"Second"});
  let replacement;sheet.afterSave=patch=>{if(patch.name!=="First")return;replacement=new EventTarget();Object.assign(replacement,{dataset:{},name:"name",type:"text",value:"First",closest:()=>null,setCustomValidity:()=>{}});sheet.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?[replacement]:[],querySelector:()=>null};};
  release();await Promise.all([first,second]);assert.deepEqual(sheet.savedPatches,[{name:"First"},{name:"Second"}]);assert.equal(sheet.document.name,"Second");await sheet._onRender({},{});assert.equal(replacement.value,"Second");assert.equal(sheet._recordDrafts.entries.size,0);
});

test("typing into a replacement control during delayed base rendering preserves that genuine input",async()=>{
  const {sheet,input}=namedFixture();await sheet._onRender({},{});input.value="First";input.dispatchEvent(new Event("input"));const replacement=new EventTarget();Object.assign(replacement,{dataset:{},name:"name",type:"text",value:"Original",closest:()=>null,setCustomValidity:()=>{}});sheet.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?[replacement]:[],querySelector:()=>null};
  let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});sheet._recordInvalidFields=new Set(["name"]);sheet._recordSelection={selector:"#old",start:1,end:2};const rendering=sheet._onRender({},{});replacement.value="Second";replacement.dispatchEvent(new Event("input"));assert.equal(sheet._recordSelection,null);assert.equal(sheet._recordInvalidFields.has("name"),false);release();await rendering;
  assert.equal(replacement.value,"Second");assert.equal(sheet._recordDrafts.entries.get("name").value,"Second");assert.equal(sheet.document.name,"Original");
});

test("unnamed action text selection waits until its cached value has been restored",async()=>{
  const {sheet,input}=renderFixture(),dom={};let value="";Object.assign(input,{type:"text",id:"action-search",selectionStart:0,selectionEnd:0,setSelectionRange(start,end,direction){this.selectionStart=Math.min(start,value.length);this.selectionEnd=Math.min(end,value.length);this.selectionDirection=direction;}});Object.defineProperty(input,"value",{get:()=>value,set:next=>{value=String(next);input.selectionStart=input.selectionEnd=value.length;}});sheet.element.ownerDocument=dom;dom.activeElement=input;sheet.element.querySelector=selector=>selector==="#action-search"?input:null;sheet._controlValues=new Map([["distance","Cached query"]]);sheet._recordSelection={selector:"#action-search",start:2,end:6,direction:"backward"};
  await sheet._onRender({},{});assert.equal(input.value,"Cached query");assert.deepEqual([input.selectionStart,input.selectionEnd,input.selectionDirection],[2,6,"backward"]);
});

test("focused text scroll offsets restore after value and selection projection",async()=>{
  const {sheet,input}=renderFixture(),dom={activeElement:input};Object.assign(input,{type:"text",id:"scrolled-action",scrollTop:0,scrollLeft:0,setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;this.scrollTop=this.scrollLeft=0;}});sheet.element.ownerDocument=dom;sheet.element.querySelector=s=>s==="#scrolled-action"?input:null;sheet._recordSelection={selector:"#scrolled-action",start:2,end:6,direction:"backward",scrollTop:15,scrollLeft:8};await sheet._onRender({},{});assert.deepEqual([input.selectionStart,input.selectionEnd,input.scrollTop,input.scrollLeft],[2,6,15,8]);
});

test("newer focused text scrolling during held rendering wins over consumed restoration",async()=>{
  const {sheet,input}=renderFixture(),dom={activeElement:input};Object.assign(input,{type:"text",id:"scrolled-action",scrollTop:0,scrollLeft:0,setSelectionRange(){this.scrollTop=this.scrollLeft=0;}});sheet.element.ownerDocument=dom;sheet.element.querySelector=s=>s==="#scrolled-action"?input:null;sheet._recordSelection={selector:"#scrolled-action",start:2,end:6,scrollTop:15,scrollLeft:8};let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.scrollTop,15);input.scrollTop=30;input.scrollLeft=16;release();await rendering;assert.deepEqual([input.scrollTop,input.scrollLeft],[30,16]);
});

test("movement feedback binds once, deduplicates status text and removes its hook on close",async()=>{
  const previous=globalThis.Hooks,registered=new Map(),removed=[];let sequence=0,writes=0,value="";
  globalThis.Hooks={on:(event,callback)=>{const id=++sequence;registered.set(id,{event,callback});return id;},off:(event,id)=>{removed.push({event,id});registered.delete(id);}};
  const sheet=new BallisticActorSheet(),root=new EventTarget(),status={};Object.defineProperty(status,"textContent",{get:()=>value,set:next=>{writes++;value=next;}});Object.assign(root,{querySelector:selector=>selector==="[data-movement-preview]"?status:null,querySelectorAll:()=>[]});sheet.element=root;let text="Preview available.";sheet._movementPreviewText=()=>text;
  try{
    for(let i=0;i<10;i++)await sheet._onRender({},{});
    assert.equal(sequence,1);assert.equal(writes,1);text="Scene changed. Preview again.";registered.get(1).callback();assert.equal(value,text);assert.equal(writes,2);registered.get(1).callback();assert.equal(writes,2);
    sheet.isEditable=false;await sheet.close();assert.equal(registered.size,0);assert.deepEqual(removed,[{event:"ballisticAsphaltMovementPreview",id:1}]);
  }finally{globalThis.Hooks=previous;}
});
test("movement feedback projection denies observers, lost ownership and unsupported rules",()=>{
  const sheet=new BallisticActorSheet();sheet.document={uuid:"Actor.preview",system:{},getActiveTokens:()=>[]};
  assert.match(sheet._movementPreviewText(),/Choose movement/);
  sheet.isEditable=false;assert.equal(sheet._movementPreviewText(),"Movement preview is unavailable for this record.");sheet.isEditable=true;
  sheet.document.testUserPermission=()=>false;assert.equal(sheet._movementPreviewText(),"Movement preview is unavailable for this record.");sheet.document.testUserPermission=()=>true;
  sheet.document.system.rules={profileId:"unknown",profileVersion:999};assert.equal(sheet._movementPreviewText(),"Movement preview is unavailable for this record.");
});

test("movement feedback rejects newly malformed falsy metadata before a rerender updates support state",()=>{
  const sheet=new BallisticActorSheet();sheet._rulesSupported=true;sheet.document={uuid:"Actor.preview",system:{},getActiveTokens:()=>[],testUserPermission:()=>true};
  for(const rules of [null,false,0,""]) {sheet.document.system.rules=rules;assert.equal(sheet._movementPreviewText(),"Movement preview is unavailable for this record.");assert.equal(sheet.document.system.rules,rules);}
});

function tripEntryFixture(sheet=new BallisticActorSheet()) {
  const input=new EventTarget(),attributes=new Map(),error={textContent:""},root=new EventTarget();
  Object.assign(input,{dataset:{input:"tripMass"},type:"number",tagName:"INPUT",value:"",disabled:false,matches:()=>input.disabled,setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k),focus:()=>{input.focused=true;}});
  Object.assign(root,{querySelector:s=>s==='[data-input="tripMass"]'?input:s==='[data-trip-input-error]'?error:null,querySelectorAll:s=>s==='[data-input]'?[input]:[]});sheet.element=root;sheet.id="trip-entry";return{sheet,input,error,attributes};
}
test("blank or invalid departure entry does not submit pending fields and has a persistent associated error",async()=>{
  const {sheet,input,error,attributes}=tripEntryFixture();await sheet._onRender({},{});sheet._command=()=>{throw new Error("Invalid local mass must not submit");};
  for(const value of ["","0","-1","3.5","9007199254740992"]){input.value=value;input.dispatchEvent(new Event("input"));sheet.constructor.DEFAULT_OPTIONS.actions.recordTripMass.call(sheet);assert.equal(attributes.get("aria-invalid"),"true");assert.equal(input.focused,true);assert.equal(error.textContent,"Enter a whole number of pounds greater than zero.");await sheet._onRender({},{});assert.equal(input.value,value);assert.equal(error.textContent,sheet._tripMassError);}
  input.value="4001";input.dispatchEvent(new Event("input"));assert.equal(error.textContent,"");assert.equal(attributes.has("aria-invalid"),false);const calls=[];sheet._command=(...args)=>calls.push(args);sheet.constructor.DEFAULT_OPTIONS.actions.recordTripMass.call(sheet);assert.deepEqual(calls,[["recordTripMass",{mass:4001}]]);
});
test("a disabled departure input cannot dispatch or retain an old input error",async()=>{
  const {sheet,input,error,attributes}=tripEntryFixture();sheet._tripMassError="Old error";input.disabled=true;await sheet._onRender({},{});assert.equal(error.textContent,"");assert.equal(attributes.has("aria-invalid"),false);sheet._command=()=>{throw new Error("Disabled departure input must not dispatch");};input.value="4001";assert.equal(sheet.constructor.DEFAULT_OPTIONS.actions.recordTripMass.call(sheet),undefined);
});
test("departure typing during delayed base rendering survives replacement and clears the old error",async()=>{
  const first=tripEntryFixture();await first.sheet._onRender({},{});first.input.value="1234";first.input.dispatchEvent(new Event("input"));first.sheet._tripMassError="Old error";
  first.sheet._controlValues.set("maneuver","drift");first.sheet._detailsState=new Map([["Movement",true]]);
  const replacement=tripEntryFixture(first.sheet),maneuver=new EventTarget(),details=new EventTarget();Object.assign(maneuver,{dataset:{input:"maneuver"},tagName:"SELECT",type:"select-one",value:"straight",options:[{value:"straight"},{value:"drift"}],matches:()=>false});Object.assign(details,{open:false,querySelector:()=>({textContent:"Movement"})});replacement.sheet.element.querySelectorAll=selector=>selector==='[data-input]'?[replacement.input,maneuver]:selector==='details'?[details]:[];
  let release;first.sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=first.sheet._onRender({},{});replacement.input.value="5432";replacement.input.dispatchEvent(new Event("input"));release();await rendering;assert.equal(replacement.input.value,"5432");assert.equal(replacement.error.textContent,"");assert.equal(first.sheet._controlValues.get("tripMass"),"5432");assert.equal(maneuver.value,"drift");assert.equal(details.open,true);
});
test("an unnamed blank departure entry and its local error do not become saved record fields",async()=>{
  const {sheet}=tripEntryFixture();sheet.document={name:"Original",system:{}};await sheet._onRender({},{});sheet._tripMassInput();assert.deepEqual(sheet._processFormData(null,sheet.element,{object:{name:"Original"}}),{});await sheet.close();assert.deepEqual(sheet.events,["submit","saved","closed"]);
});

async function withActionFeedback(run) {
  const prior={Hooks:globalThis.Hooks,ChatMessage:globalThis.ChatMessage,ui:globalThis.ui,CONFIG:globalThis.CONFIG,user:game.user,users:game.users,messages:game.messages,settings:game.settings,escape:foundry.utils.escapeHTML,clone:foundry.utils.deepClone};
  const hooks=new Map(),messages=new Map(),errors=[],opened=[];let hookId=0,messageId=0;
  globalThis.Hooks={on:(event,callback)=>{const id=++hookId;hooks.set(id,{event,callback});return id;},off:(event,id)=>hooks.delete(id)};
  const fire=(event,message)=>{for(const row of hooks.values())if(row.event===event)row.callback(message);};
  const sheet=new BallisticActorSheet(),attributes=new Map(),dom={activeElement:null};
  const status={textContent:"",setAttribute:(k,v)=>attributes.set(k,v),focus:()=>{dom.activeElement=status;}},button={disabled:true};
  sheet.id="action-sheet";sheet.document={uuid:"Actor.car",system:{}};
  sheet.element={ownerDocument:dom,querySelectorAll:()=>[],querySelector:s=>s==='[data-action-status]'?status:s==='[data-action="viewActionReport"]'?button:null};
  game.user={id:"owner"};game.users={activeGM:{id:"gm"}};game.messages=messages;game.settings={get:()=>({id:"encounter",turn:1,phase:1})};
  foundry.utils.escapeHTML=value=>value;foundry.utils.deepClone=structuredClone;globalThis.ui={notifications:{error:value=>errors.push(value)}};
  const makeMessage=data=>{const message={id:`report-${++messageId}`,author:{id:"owner"},visible:true,isContentVisible:true,...data.flags["ballistic-asphalt"],getFlag(scope,key){return this[key];}};messages.set(message.id,message);return message;};
  globalThis.ChatMessage={create:async data=>makeMessage(data)};
  globalThis.CONFIG={ChatMessage:{popoutClass:class {constructor({message}){opened.push(message);}async render(){return this;}}}};
  try{await run({sheet,status,button,dom,attributes,hooks,fire,messages,makeMessage,errors,opened});}
  finally{Object.assign(globalThis,{Hooks:prior.Hooks,ChatMessage:prior.ChatMessage,ui:prior.ui,CONFIG:prior.CONFIG});Object.assign(game,{user:prior.user,users:prior.users,messages:prior.messages,settings:prior.settings});foundry.utils.escapeHTML=prior.escape;foundry.utils.deepClone=prior.clone;}
}

test("action feedback spans held saves/create, live reports and repeated renders without repeat announcement",async()=>withActionFeedback(async({sheet,status,button,attributes,hooks,fire,messages,makeMessage})=>{
  await sheet._onRender({},{});assert.equal(hooks.size,3);
  let saveDone,createDone;sheet.submit=()=>new Promise(resolve=>{saveDone=resolve;});
  ChatMessage.create=data=>new Promise(resolve=>{createDone=()=>resolve(makeMessage(data));});
  const command=sheet._command("move");assert.match(status.textContent,/Saving record changes/);
  saveDone();await Promise.resolve();assert.match(status.textContent,/not yet confirmed/);
  createDone();await command;assert.match(status.textContent,/awaiting GM resolution/);assert.equal(button.disabled,false);
  const message=[...messages.values()][0];message.status="running";fire("updateChatMessage",message);assert.match(status.textContent,/processing/);assert.equal(attributes.get("aria-live"),"polite");
  for(let i=0;i<10;i++)await sheet._onRender({},{});assert.equal(hooks.size,3);assert.equal(attributes.get("aria-live"),"off");assert.match(status.textContent,/processing/);
  message.status="complete";fire("updateChatMessage",message);assert.match(status.textContent,/marked complete/);assert.equal(attributes.get("aria-live"),"polite");
}));

test("advanced returned report is read from current collection and older completions cannot replace newer feedback",async()=>withActionFeedback(async({sheet,status,fire,messages,makeMessage})=>{
  await sheet._onRender({},{});let firstDone;
  ChatMessage.create=async data=>{const message=makeMessage(data);message.status="complete";fire("updateChatMessage",message);return {...message,status:"pending"};};
  await sheet._command("skipMovement");assert.match(status.textContent,/marked complete/);
  ChatMessage.create=data=>new Promise(resolve=>{firstDone=()=>resolve(makeMessage(data));});
  const older=sheet._command("speed");await new Promise(resolve=>setImmediate(resolve));
  ChatMessage.create=async data=>makeMessage(data);await sheet._command("next");const current=sheet._lastActionRequest.messageId;
  firstDone();await older;assert.equal(sheet._lastActionRequest.messageId,current);assert.match(status.textContent,/Last request: Resolve damage and advance phase/);
  const old=[...messages.values()].at(-1);old.status="complete";fire("updateChatMessage",old);assert.match(status.textContent,/Last request: Resolve damage and advance phase.*awaiting GM/);
}));

test("local and uncertain submission failures remain distinct and failed reports never imply no effects",async()=>withActionFeedback(async({sheet,status,errors,fire,messages})=>{
  await sheet._onRender({},{});sheet._usesSceneTarget=()=>{throw new Error("Choose a target.");};await sheet._command("attack");assert.match(status.textContent,/not sent.*Choose a target/);assert.equal(messages.size,0);
  sheet._usesSceneTarget=()=>false;ChatMessage.create=async()=>{throw new Error("response lost");};await sheet._command("move");assert.match(status.textContent,/could not be confirmed/);assert.doesNotMatch(status.textContent,/not sent/);
  ChatMessage.create=async data=>{const message={id:"saved",author:{id:"owner"},visible:true,isContentVisible:true,...data.flags["ballistic-asphalt"],getFlag(scope,key){return this[key];}};messages.set(message.id,message);return message;};
  await sheet._command("move");const message=messages.get("saved");message.status="failed";fire("updateChatMessage",message);assert.match(status.textContent,/Some changes may have been saved/);assert.deepEqual(errors,["Choose a target.","response lost"]);
}));

test("report opening rechecks visibility; deletion and content loss stay unavailable and preserve other focus",async()=>withActionFeedback(async({sheet,status,button,dom,fire,messages,opened})=>{
  await sheet._onRender({},{});await sheet._command("skipMovement");const message=[...messages.values()][0];await sheet._openActionReport();assert.deepEqual(opened,[message]);
  dom.activeElement=button;message.isContentVisible=false;fire("updateChatMessage",message);assert.match(status.textContent,/unavailable/);assert.equal(button.disabled,true);assert.equal(dom.activeElement,status);await sheet._openActionReport();assert.equal(opened.length,1);
  const other={};dom.activeElement=other;message.isContentVisible=true;fire("updateChatMessage",message);assert.equal(button.disabled,false);assert.equal(dom.activeElement,other);
  fire("deleteChatMessage",message);assert.match(status.textContent,/unavailable/);assert.equal(button.disabled,true);assert.equal(dom.activeElement,other);await sheet._openActionReport();assert.equal(opened.length,1);
}));

test("failed close retains feedback and bindings; successful close forgets local tracking without canceling report",async()=>withActionFeedback(async({sheet,status,hooks,messages,fire})=>{
  await sheet._onRender({},{});await sheet._command("skipMovement");const request=sheet._lastActionRequest,message=[...messages.values()][0];
  sheet.submit=async()=>{throw new Error("save not confirmed");};await assert.rejects(sheet.close(),/save not confirmed/);assert.equal(sheet._lastActionRequest,request);assert.equal(hooks.size,3);
  message.status="complete";fire("updateChatMessage",message);assert.match(status.textContent,/marked complete/);
  sheet.submit=async()=>{};await sheet.close();assert.equal(hooks.size,0);assert.equal(sheet._lastActionRequest,undefined);assert.equal(messages.get(message.id),message);assert.equal(message.status,"complete");
}));

test("an older report-open rejection cannot decorate a newer request or supersede a newer successful open",async()=>withActionFeedback(async({sheet,status})=>{
  await sheet._onRender({},{});await sheet._command("skipMovement");let fail;
  CONFIG.ChatMessage.popoutClass=class {render(){return new Promise((resolve,reject)=>{fail=()=>reject(new Error("late open failure"));});}};
  const older=sheet._openActionReport();await sheet._command("next");fail();await older;assert.doesNotMatch(status.textContent,/could not be opened/);assert.match(status.textContent,/Last request: Resolve damage and advance phase/);
  const firstOpen=sheet._openActionReport();CONFIG.ChatMessage.popoutClass=class {async render(){}};await sheet._openActionReport();fail();await firstOpen;assert.doesNotMatch(status.textContent,/could not be opened/);
}));

test("a locally unavailable GM rejects before creation and retains the useful reason",async()=>withActionFeedback(async({sheet,status,messages})=>{
  await sheet._onRender({},{});game.users.activeGM=null;ChatMessage.create=()=>{throw new Error("Creation must not start");};await sheet._command("skipMovement");
  assert.match(status.textContent,/not sent.*active GM is required/);assert.equal(messages.size,0);assert.equal(sheet._lastActionRequest.messageId,undefined);
}));

test("post-base feedback refresh restores permitted public report reading on a noneditable sheet",async()=>withActionFeedback(async({sheet,button,hooks,opened})=>{
  await sheet._onRender({},{});await sheet._command("skipMovement");sheet.isEditable=false;
  let release;sheet.waitForRender=new Promise(resolve=>{release=()=>{button.disabled=true;resolve();};});const render=sheet._onRender({},{});release();await render;
  assert.equal(button.disabled,false);assert.equal(hooks.size,3);await sheet._openActionReport();assert.equal(opened.length,1);
}));

test("missing create return is unconfirmed and a returned but missing document stays unavailable",async()=>withActionFeedback(async({sheet,status,button,makeMessage,messages})=>{
  await sheet._onRender({},{});ChatMessage.create=async()=>undefined;await sheet._command("skipMovement");assert.match(status.textContent,/could not be confirmed/);assert.equal(button.disabled,true);
  ChatMessage.create=async data=>{const message=makeMessage(data);messages.delete(message.id);return message;};await sheet._command("skipMovement");assert.match(status.textContent,/Report unavailable/);assert.equal(button.disabled,true);
}));

test("closing during creation does not cancel the request or repopulate local tracking",async()=>withActionFeedback(async({sheet,hooks,messages,makeMessage})=>{
  await sheet._onRender({},{});let finish;ChatMessage.create=data=>new Promise(resolve=>{finish=()=>resolve(makeMessage(data));});
  const request=sheet._command("skipMovement");await new Promise(resolve=>setImmediate(resolve));await sheet.close();assert.equal(hooks.size,0);assert.equal(sheet._lastActionRequest,undefined);
  finish();await request;assert.equal(messages.size,1);assert.equal(sheet._lastActionRequest,undefined);assert.equal(hooks.size,0);
}));

function attachAttackInputs({sheet,dom}) {
  const numbers={},notices={},attributes={},root=Object.assign(new EventTarget(),sheet.element),query=root.querySelector;
  for(const key of ["modifier","tire","groundX","groundY","personalModifier","personalTire","grenadeX","grenadeY","grenadeModifier","grenadeDelay","speed","difficulty","distance","angle","drift","skid","road","pedestrianSpeed","exitSquareX","exitSquareY","injuryAmount"]) {
    notices[key]={id:`action-error-${key}`,isConnected:true,ownerDocument:dom,textContent:""};attributes[key]=new Map([["aria-describedby",notices[key].id]]);const input=new EventTarget();
    Object.assign(input,{dataset:{input:key},isConnected:true,ownerDocument:dom,type:"number",tagName:"INPUT",value:["tire","personalTire","grenadeDelay","difficulty"].includes(key)?"1":"0.5",validity:{valid:true,badInput:false},validationMessage:"Value must be at least one.",matches:selector=>selector===":disabled"?Boolean(input.disabled):selector.includes("[data-input]"),getAttribute:attribute=>attributes[key].get(attribute)??null,setAttribute:(k,v)=>attributes[key].set(k,v),removeAttribute:k=>attributes[key].delete(k),focus:()=>{dom.activeElement=input;}});numbers[key]=input;
  }
  root.querySelector=s=>s==='[data-attack-error]'?notices.modifier:s.startsWith('[data-input="')?numbers[s.slice(13,-2)]:s.startsWith('[data-attack-error="')?notices[s.slice(20,-2)]:query(s);
  root.querySelectorAll=s=>s==='[data-input]'?Object.values(numbers):[];sheet.element=root;
  const edit=key=>root.dispatchEvent(Object.defineProperty(new Event("input"),"target",{value:numbers[key]??{dataset:{input:key}}}));
  return{numbers,notices,attributes,edit};
}

async function withReloadInputs(run) {return withActionFeedback(async f=>{
  const {sheet,dom}=f,inputs=new Map(),notices=new Map(),attrs=new Map(),items=[];
  sheet.document.type="driver";sheet.document.testUserPermission=()=>true;
  for(const id of ["first","second"]){
    items.push({id,type:"weapon",system:{personalProfile:"original"}});
    const attributes=new Map([["aria-describedby","existing-help"]]),input=new EventTarget();attrs.set(id,attributes);
    Object.assign(input,{dataset:{input:`personalSpare_${id}`,reloadSpare:id},type:"select-one",tagName:"SELECT",value:"",isConnected:true,ownerDocument:dom,options:[{value:""},{value:"clip-one"},{value:"clip-two"}],matches:selector=>selector===":disabled"?Boolean(input.disabled):false,getAttribute:k=>attributes.get(k)??null,setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k),focus:()=>{dom.activeElement=input;}});inputs.set(id,input);
    notices.set(id,{dataset:{reloadError:id},id:"",textContent:"",isConnected:true,ownerDocument:dom});
  }
  for(const id of ["clip-one","clip-two"])items.push({id,type:"component",system:{kind:"personalClip",personalProfile:"original",ammunition:{value:8}}});
  sheet.document.items={contents:items,get:id=>items.find(item=>item.id===id)};
  const query=sheet.element.querySelector;
  sheet.element.querySelector=s=>s.startsWith('[data-input="personalSpare_')?inputs.get(s.slice('[data-input="personalSpare_'.length,-2)):query(s);
  sheet.element.querySelectorAll=s=>s==="[data-input]"||s==="[data-reload-spare]"?[...inputs.values()]:s==="[data-reload-error]"?[...notices.values()]:[];
  const choose=(id,value)=>{const input=inputs.get(id);input.value=value;input.dispatchEvent(new Event("input"));};
  await sheet._onRender({},{});return run({...f,inputs,notices,attrs,items,choose});
});}

test("reload requires an explicit spare before saving and focuses its associated row error",()=>withReloadInputs(async({sheet,inputs,notices,attrs,dom,messages,errors})=>{
  await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.deepEqual(sheet.events,[]);assert.equal(messages.size,0);assert.deepEqual(errors,[]);assert.equal(dom.activeElement,inputs.get("first"));assert.match(notices.get("first").textContent,/choose an available spare/);assert.equal(attrs.get("first").get("aria-invalid"),"true");assert.equal(attrs.get("first").get("aria-describedby"),"existing-help action-sheet-reload-first-error");assert.equal(notices.get("second").textContent,"");
  await sheet._onRender({},{});assert.match(notices.get("first").textContent,/choose an available spare/);await sheet.close();assert.equal(sheet.rendered,false);
}));

test("a genuine spare correction clears only that row and requests its exact selected ID",()=>withReloadInputs(async({sheet,inputs,notices,choose,messages})=>{
  for(const itemId of ["first","second"])await sheet._command("reloadPersonal",{itemId,clipId:""});choose("first","clip-two");assert.equal(notices.get("first").textContent,"");assert.match(notices.get("second").textContent,/choose an available spare/);
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.reloadPersonal.call(sheet,null,{dataset:{itemId:"first"}});assert.equal([...messages.values()][0].command.payload.clipId,"clip-two");assert.equal(inputs.get("second").value,"");
}));

for(const reason of ["empty","stored","incompatible","deleted","disabled option","payload mismatch","missing control","disabled control"])test(`reload rejects ${reason} without saving or sending`,()=>withReloadInputs(async({sheet,inputs,items,choose,messages})=>{
  choose("first","clip-two");const input=inputs.get("first"),clip=items.find(item=>item.id==="clip-two");let clipId="clip-two";
  if(reason==="empty")clip.system.ammunition.value=0;if(reason==="stored")clip.system.storedIn="original-pack";if(reason==="incompatible")clip.system.personalProfile="other";if(reason==="deleted")items.splice(items.indexOf(clip),1);if(reason==="disabled option")input.options.at(-1).disabled=true;if(reason==="payload mismatch")clipId="clip-one";if(reason==="missing control")inputs.delete("first");if(reason==="disabled control")input.disabled=true;
  await sheet._command("reloadPersonal",{itemId:"first",clipId});assert.deepEqual(sheet.events,[]);assert.equal(messages.size,0);assert.equal(sheet._lastActionRequest.stage,"not-sent");
}));

test("lost spare clears its cached identity and cannot return automatically after eligibility returns",()=>withReloadInputs(async({sheet,inputs,choose})=>{
  choose("first","clip-two");const input=inputs.get("first");input.value="";input.options=[{value:""},{value:"clip-one"}];await sheet._onRender({},{});assert.equal(input.value,"");assert.equal(sheet._controlValues.get("personalSpare_first"),"");
  input.options.push({value:"clip-two"});await sheet._onRender({},{});assert.equal(input.value,"");choose("first","clip-two");await sheet._onRender({},{});assert.equal(input.value,"clip-two");
}));

test("no eligible spare leaves a selectable blank without blocking unrelated record close",()=>withReloadInputs(async({sheet,inputs,choose,messages})=>{
  choose("first","clip-two");const input=inputs.get("first");input.value="";input.options=[{value:""}];await sheet._onRender({},{});assert.equal(input.value,"");await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);await sheet.close();assert.equal(sheet.rendered,false);
}));

test("a stale rendered spare is cleared on rejection and needs a new choice after eligibility returns",()=>withReloadInputs(async({sheet,inputs,items,choose,messages})=>{
  choose("first","clip-two");const clip=items.find(item=>item.id==="clip-two");clip.system.ammunition.value=0;await sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-two"});assert.equal(inputs.get("first").value,"");assert.equal(sheet._controlValues.get("personalSpare_first"),"");clip.system.ammunition.value=8;await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.equal(messages.size,0);choose("first","clip-two");await sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-two"});assert.equal(messages.size,1);
}));

test("a mismatched payload preserves a different currently eligible spare choice",()=>withReloadInputs(async({sheet,inputs,choose,messages})=>{
  choose("first","clip-one");await sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-two"});assert.equal(inputs.get("first").value,"clip-one");assert.equal(sheet._controlValues.get("personalSpare_first"),"clip-one");assert.equal(messages.size,0);
}));

test("reload errors focus the current replacement selector after rejection feedback",()=>withReloadInputs(async({sheet,inputs,dom,errors})=>{
  const old=inputs.get("first"),refresh=sheet._refreshActionFeedback.bind(sheet);let replacement;sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.stage!=="not-sent")return;replacement=Object.assign(new EventTarget(),old,{isConnected:true,focus:()=>{dom.activeElement=replacement;}});old.isConnected=false;inputs.set("first",replacement);};await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.equal(dom.activeElement,replacement);assert.deepEqual(errors,[]);
}));

test("a reload notice removed during rejection retains notification fallback",()=>withReloadInputs(async({sheet,notices,errors})=>{
  const refresh=sheet._refreshActionFeedback.bind(sheet);sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.stage==="not-sent")notices.delete("first");};await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.deepEqual(errors,[sheet._lastActionRequest.error]);
}));

test("spare input during held rendering preserves correction and sibling choice",()=>withReloadInputs(async({sheet,inputs,choose,messages})=>{
  choose("first","clip-one");choose("second","clip-two");let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});choose("first","clip-two");await sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-two"});release();await rendering;assert.equal(inputs.get("first").value,"clip-two");assert.equal(inputs.get("second").value,"clip-two");assert.equal([...messages.values()][0].command.payload.clipId,"clip-two");
}));

test("spare payload stays pinned while a newer selection is made during saving",()=>withReloadInputs(async({sheet,choose,messages})=>{
  choose("first","clip-two");let release;sheet.submit=()=>new Promise(resolve=>{release=resolve;});const command=sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-two"});choose("first","clip-one");release();await command;assert.equal([...messages.values()][0].command.payload.clipId,"clip-two");assert.equal(sheet._controlValues.get("personalSpare_first"),"clip-one");
}));

test("unrelated action ignores blank spare and its previous row error",()=>withReloadInputs(async({sheet,messages,notices})=>{
  await sheet._command("reloadPersonal",{itemId:"first",clipId:""});await sheet._command("skipMovement");assert.equal(messages.size,1);assert.match(notices.get("first").textContent,/choose an available spare/);
}));

for(const loss of ["owner","rules","editability"])test(`reload ${loss} loss hides row errors and retains notification fallback`,()=>withReloadInputs(async({sheet,notices,errors})=>{
  await sheet._command("reloadPersonal",{itemId:"first",clipId:""});if(loss==="owner")sheet.document.testUserPermission=()=>false;if(loss==="rules")sheet.document.system.rules=null;if(loss==="editability")sheet.isEditable=false;await sheet._onRender({},{});assert.equal(notices.get("first").textContent,"");await sheet._command("reloadPersonal",{itemId:"first",clipId:""});assert.equal(errors.length,1);assert.deepEqual(sheet.events,[]);
}));

for(const stage of ["save","create"])test(`foreign ${stage} spare-like errors retain notification fallback`,()=>withReloadInputs(async({sheet,choose,errors})=>{
  choose("first","clip-one");const error=Object.assign(new Error(`Original spare ${stage} fault`),{code:"spare-input",itemId:"first"});if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await sheet._command("reloadPersonal",{itemId:"first",clipId:"clip-one"});assert.deepEqual(errors,[error.message]);
}));

test("an invalid relevant attack number focuses its persistent associated error before saving or requesting",async()=>withActionFeedback(async f=>{
  const {sheet,dom,messages,status}=f,{numbers,notices,attributes}=attachAttackInputs(f);await sheet._onRender({},{});
  numbers.personalTire.value="0";numbers.personalTire.validity={valid:false,badInput:false};await sheet._command("personalAttack",{targetType:"tire"});
  assert.deepEqual(sheet.events,[]);assert.equal(messages.size,0);assert.equal(dom.activeElement,numbers.personalTire);assert.match(notices.personalTire.textContent,/at least one/);assert.equal(attributes.personalTire.get("aria-invalid"),"true");assert.match(status.textContent,/not sent/);
  await sheet._onRender({},{});assert.match(notices.personalTire.textContent,/at least one/);assert.equal(attributes.personalTire.get("aria-invalid"),"true");
  await sheet.close();assert.equal(sheet.rendered,false);assert.deepEqual(sheet.events,["submit","saved","closed"]);
}));

test("editing or changing attack path clears stale field errors without saving",async()=>withActionFeedback(async f=>{
  const {sheet}=f,{numbers,notices,attributes,edit}=attachAttackInputs(f);await sheet._onRender({},{});
  numbers.personalTire.validity={valid:false,badInput:false};assert.throws(()=>sheet._validateAttackInputs("personalAttack",{targetType:"tire"}));
  edit("personalTire");assert.equal(notices.personalTire.textContent,"");assert.equal(attributes.personalTire.has("aria-invalid"),false);
  assert.throws(()=>sheet._validateAttackInputs("personalAttack",{targetType:"tire"}));edit("personalTarget");assert.equal(notices.personalTire.textContent,"");
  sheet._validateAttackInputs("personalAttack",{targetType:"body"});assert.equal(sheet._attackInputErrors.size,0);assert.deepEqual(sheet.events,[]);
}));

test("actual dropped and mixed-link resolution limits numeric admission to consumed fields",async()=>withActionFeedback(async f=>{
  const {sheet}=f,{numbers}=attachAttackInputs(f);await sheet._onRender({},{});
  const gun={id:"gun",type:"weapon",system:{kind:"projectile",mount:"front",location:"equipment",damage:"1d6",durability:{value:3}}},mine={id:"mine",type:"weapon",system:{kind:"mine",mount:"rear",location:"equipment",durability:{value:3}}},oil={id:"oil",type:"weapon",system:{kind:"oil",mount:"rear",location:"equipment",durability:{value:3}}},drops={id:"drops",type:"component",system:{kind:"weaponLink",linkMembers:["mine","oil"],durability:{value:1}}},mixed={id:"mixed",type:"component",system:{kind:"smartLink",linkMembers:["gun","mine"],durability:{value:1}}};
  const items=[gun,mine,oil,drops,mixed];sheet.document.items={contents:items,get:id=>items.find(i=>i.id===id),filter:callback=>items.filter(callback)};sheet.document.system.design={body:"compact"};
  for(const input of Object.values(numbers))input.validity={valid:false,badInput:false};
  for(const itemId of ["mine","oil","drops"])assert.doesNotThrow(()=>sheet._validateAttackInputs("attack",{itemId,targetType:"ground",single:true}));
  assert.throws(()=>sheet._validateAttackInputs("attack",{itemId:"mixed",targetType:"body"}),/Additional attack modifier/);
  numbers.modifier.validity={valid:true,badInput:false};assert.doesNotThrow(()=>sheet._validateAttackInputs("attack",{itemId:"mixed",targetType:"body"}));
  assert.throws(()=>sheet._validateAttackInputs("attack",{itemId:"gun",targetType:"tire",single:true}),/Target tire number/);
  assert.throws(()=>sheet._validateAttackInputs("attack",{itemId:"gun",targetType:"ground",single:true}),/Ground X/);
}));

test("attack typing during held base rendering preserves that value and sibling cached choices",async()=>withActionFeedback(async f=>{
  const {sheet}=f,{numbers,edit}=attachAttackInputs(f);await sheet._onRender({},{});
  sheet._controlValues=new Map([["modifier","0"],["maneuver","drift"]]);sheet._detailsState=new Map([["Movement",true]]);sheet._recordSelection={selector:"#old-field",start:1,end:2};
  let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});
  numbers.modifier.value="5";edit("modifier");assert.equal(sheet._recordSelection,null);release();await rendering;
  assert.equal(numbers.modifier.value,"5");assert.equal(sheet._controlValues.get("modifier"),"5");assert.equal(sheet._controlValues.get("maneuver"),"drift");assert.deepEqual([...sheet._detailsState],[["Movement",true]]);
}));

test("incomplete numeric edits remain distinct from optional blank across render and target changes",async()=>withActionFeedback(async f=>{
  const {sheet,messages}=f,{numbers,notices,edit}=attachAttackInputs(f);await sheet._onRender({},{});
  numbers.personalModifier.value="";numbers.personalModifier.validity={valid:false,badInput:true};edit("personalModifier");
  numbers.personalModifier.validity={valid:true,badInput:false};await sheet._onRender({},{});edit("personalTarget");await sheet._command("personalAttack",{targetType:"body"});
  assert.match(notices.personalModifier.textContent,/previous entry was incomplete.*including 0/);assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);
  sheet._validateAttackInputs("automatic",{});assert(sheet._attackBadInputs.has("personalModifier"));
  numbers.personalModifier.value="0";edit("personalModifier");assert.equal(sheet._attackBadInputs.has("personalModifier"),false);assert.doesNotThrow(()=>sheet._validateAttackInputs("personalAttack",{targetType:"body"}));
  numbers.personalModifier.value="";edit("personalModifier");assert.doesNotThrow(()=>sheet._validateAttackInputs("personalAttack",{targetType:"body"}));
}));

function sourceFixture() {
  const {sheet,input}=namedFixture();Object.assign(sheet,{id:"source-sheet"});Object.assign(sheet.document,{type:"vehicle",uuid:"Actor.source",testUserPermission:()=>true});
  const t=id=>({isOwner:true,isVisible:true,controlled:false,actor:{type:"vehicle",uuid:sheet.document.uuid},document:{id,uuid:`Scene.s.Token.${id}`,parent:{id:"s"},displayName:50,name:"Original source",toObject:()=>({x:id==="a"?0:300,y:400,width:.5,height:1,rotation:0})}}),a=t("a"),b=t("b"),state={ready:true,sceneId:"s",tokens:[a,b],grid:{size:100,distance:15},displayModes:{ALWAYS:50}};
  for(const t of [a,b])t.document.parent.tokens={get:id=>state.tokens.find(t=>t.document.id===id)?.document};
  sheet._sceneSourceState=()=>({...state,actorUuid:sheet.document.uuid,choice:sheet._sourceChoice,permitted:sheet.isEditable&&sheet._rulesSupported!==false});
  const select=new EventTarget(),status={id:"source-sheet-scene-source-status",isConnected:true,dataset:{focusKey:"scene-source-status"},textContent:"",focus(){dom.activeElement=this;}},dom={activeElement:null,createElement:()=>({})},attrs=new Map([["aria-describedby","source-sheet-scene-source-status"]]);
  Object.assign(select,{dataset:{sceneSource:"",focusKey:"scene-source"},isConnected:true,ownerDocument:dom,getAttribute:key=>attrs.get(key)??null,value:"",disabled:false,replaceChildren(...options){this.options=options;},setAttribute:(key,value)=>attrs.set(key,value),removeAttribute:key=>attrs.delete(key),focus(){dom.activeElement=this;},matches:()=>false});
  const query=sheet.element.querySelector;sheet.element.ownerDocument=dom;sheet.element.querySelector=selector=>selector==="[data-scene-source]"?select:selector==="[data-scene-source-status]"?status:query(selector);
  return {sheet,input,a,b,state,select,status,dom,attrs};
}
async function withSourceEnvironment(run) {
  const prior={game:globalThis.game,ui:globalThis.ui,Hooks:globalThis.Hooks,ChatMessage:globalThis.ChatMessage},priorEscape=foundry.utils.escapeHTML,priorClone=foundry.utils.deepClone,hooks=new Map(),requests=[],errors=[];let sequence=0;
  foundry.utils.escapeHTML=value=>String(value);
  foundry.utils.deepClone=structuredClone;
  globalThis.game={i18n:{localize:key=>key},user:{id:"owner"},users:{activeGM:{id:"gm"}},settings:{get:()=>({id:"source-case",turn:1,phase:1})}};
  globalThis.ui={notifications:{error:message=>errors.push(message)}};globalThis.Hooks={on:(event,callback)=>{const id=++sequence;hooks.set(id,{event,callback});return id;},off:(_,id)=>hooks.delete(id)};
  globalThis.ChatMessage={create:async value=>{requests.push(value);return {id:`request${requests.length}`};}};
  try{return await run({hooks,requests,errors});}finally{Object.assign(globalThis,prior);foundry.utils.escapeHTML=priorEscape;foundry.utils.deepClone=priorClone;}
}
test("ambiguous source rejects map commands before named drafts are saved",()=>withSourceEnvironment(async({requests,errors})=>{
  const {sheet,input,select,dom}=sourceFixture();await sheet._onRender({},{});input.value="Local source draft";input.dispatchEvent(new Event("input"));
  for(const action of ["move","attack","collision","crash","continueSpecial"])await sheet._command(action);
  assert.deepEqual(errors,[]);assert.match(sheet._sourceError,/Several counters/);assert.equal(sheet._lastActionRequest.error,sheet._sourceError);assert.equal(sheet._lastActionRequest.stage,"not-sent");assert.equal(requests.length,0);assert.deepEqual(sheet.events,[]);assert.equal(sheet.document.name,"Original");assert.equal(sheet._recordDrafts.entries.get("name").value,"Local source draft");assert.equal(dom.activeElement,select);
}));
for(const change of ["choice","controlled","hidden","unowned","multiple","scene"])test(`a ${change} source change during save preserves the saved record but sends no action`,()=>withSourceEnvironment(async({requests,errors})=>{
  const {sheet,a,b,state,select,status,dom}=sourceFixture();a.controlled=true;await sheet._onRender({},{});let release;const gate=new Promise(resolve=>{release=resolve;});sheet.submit=async()=>{sheet.events.push("submit");await gate;sheet.document.name="Saved before rejection";sheet.events.push("saved");};
  const command=sheet._command("move");await Promise.resolve();assert.deepEqual(sheet.events,["submit"]);
  if(change==="choice"){select.value=b.document.uuid;select.dispatchEvent(new Event("change"));}
  if(change==="controlled"){a.controlled=false;b.controlled=true;}
  if(change==="hidden")a.document.hidden=true;if(change==="unowned")a.isOwner=false;if(change==="multiple")b.controlled=true;if(change==="scene")state.ready=false;
  release();await command;assert.equal(requests.length,0);assert.deepEqual(errors,[]);assert.equal(sheet._lastActionRequest.error,sheet._sourceError);assert.match(sheet._sourceError,/counter|scene/i);assert.equal(dom.activeElement,select.disabled?status:select);assert.equal(sheet.document.name,"Saved before rejection");assert.deepEqual(sheet.events,["submit","saved"]);
}));
test("a chosen source UUID is captured before save and sent unchanged when it remains eligible",()=>withSourceEnvironment(async({requests,errors})=>{
  const {sheet,a,b,select}=sourceFixture();await sheet._onRender({},{});select.value=b.document.uuid;select.dispatchEvent(new Event("change"));await sheet._command("move");assert.deepEqual(errors,[]);assert.equal(requests.length,1);assert.equal(requests[0].flags["ballistic-asphalt"].command.payload.tokenUuid,b.document.uuid);assert.notEqual(requests[0].flags["ballistic-asphalt"].command.payload.tokenUuid,a.document.uuid);
}));
test("searchlight operation requires and sends the chosen source counter like other map actions",()=>withSourceEnvironment(async({requests,errors})=>{
  const {sheet,a,b,select}=sourceFixture();await sheet._onRender({},{});
  assert.equal(sheet._usesSceneSource("operateSearchlight"),true);
  assert.equal(sheet._usesSceneSource("ejectPods"),true);
  a.controlled=true;b.controlled=true;await sheet._command("operateSearchlight",{itemId:"lamp",mode:"track"});
  assert.equal(requests.length,0);assert.match(sheet._sourceError,/counter/i);
  a.controlled=false;b.controlled=false;select.value=b.document.uuid;select.dispatchEvent(new Event("change"));
  await sheet._command("operateSearchlight",{itemId:"lamp",mode:"track"});assert.deepEqual(errors,[]);
  assert.equal(requests.length,1);assert.equal(requests[0].flags["ballistic-asphalt"].command.payload.tokenUuid,b.document.uuid);
}));
test("source changes are local, bypass autosave and preserve the pending named draft",()=>withSourceEnvironment(async({requests})=>{
  const {sheet,input,b,select}=sourceFixture();await sheet._onRender({},{});input.value="Keep this draft";input.dispatchEvent(new Event("input"));let remembered=0;sheet._rememberControls=()=>{remembered++;};select.value=b.document.uuid;select.dispatchEvent(new Event("change"));sheet._onChangeForm({}, {target:{matches:()=>true}});
  assert.equal(sheet._sourceChoice,b.document.uuid);assert.equal(remembered,0);assert.equal(requests.length,0);assert.deepEqual(sheet.events,[]);assert.equal(sheet.document.name,"Original");assert.equal(sheet._recordDrafts.entries.get("name").value,"Keep this draft");
}));
test("a source choice entered during delayed base rendering survives the normal binding",()=>withSourceEnvironment(async()=>{
  const {sheet,b,select}=sourceFixture();let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});select.value=b.document.uuid;select.dispatchEvent(new Event("change"));release();await rendering;assert.equal(sheet._sourceChoice,b.document.uuid);assert.equal(select.value,b.document.uuid);
}));
test("source hooks bind once, coalesce refreshes and detach after closing",()=>withSourceEnvironment(async({hooks})=>{
  const {sheet,b,select}=sourceFixture();let refreshes=0;const refresh=sheet._refreshSceneSources.bind(sheet);sheet._refreshSceneSources=()=>{refreshes++;return refresh();};for(let i=0;i<8;i++)await sheet._onRender({},{});assert.equal(hooks.size,15,"14 source hooks (counter, scene and Region changes) and one driver refresh");
  let before=refreshes;select.value=b.document.uuid;select.dispatchEvent(new Event("change"));assert.equal(refreshes,before+1);before=refreshes;const callbacks=[...hooks.values()].map(h=>h.callback);callbacks.slice(0,4).forEach(f=>f());await Promise.resolve();assert.equal(refreshes,before+1);
  sheet.isEditable=false;await sheet.close();assert.equal(hooks.size,0);assert.equal(sheet._sourceChoice,undefined);before=refreshes;callbacks.forEach(f=>f());await Promise.resolve();assert.equal(refreshes,before);
}));
test("a failed close restores source hooks and preserves the explicit choice",()=>withSourceEnvironment(async({hooks})=>{
  const {sheet,b,select}=sourceFixture();await sheet._onRender({},{});select.value=b.document.uuid;select.dispatchEvent(new Event("change"));sheet.submit=async()=>{throw Error("Original held save failure");};await assert.rejects(sheet.close(),/held save failure/);assert.equal(sheet.rendered,true);assert.equal(sheet._sourceChoice,b.document.uuid);assert.equal(hooks.size,15,"14 source hooks (counter, scene and Region changes) and one driver refresh");sheet.isEditable=false;await sheet.close();assert.equal(hooks.size,0);
}));
for(const unsupported of [false,true])test(`${unsupported?"unsupported":"observer"} source selection remains disabled after base rendering`,()=>withSourceEnvironment(async()=>{
  const {sheet,select,status,a,b}=sourceFixture();if(unsupported)sheet._rulesSupported=false;else sheet.isEditable=false;
  for(const t of [a,b]){Object.defineProperty(t.document,"name",{get(){throw Error("Unavailable source name read");}});t.document.toObject=()=>{throw Error("Unavailable source geometry read");};}
  sheet.waitForRender=Promise.resolve().then(()=>{select.disabled=false;});await sheet._onRender({},{});assert.equal(select.disabled,true);assert.match(status.textContent,/read-only or unsupported/);assert.equal(select.options.length,1);
}));
test("offcanvas and driver commands retain their existing source admission",()=>withSourceEnvironment(async({requests,errors})=>{
  const {sheet}=sourceFixture();await sheet._command("speed",{speed:5});assert.deepEqual(errors,[]);assert.equal(requests.length,1);assert.equal(requests[0].flags["ballistic-asphalt"].command.payload.tokenUuid,undefined);sheet.document.type="driver";assert.equal(sheet._usesSceneSource("move"),false);assert.equal(sheet._usesSceneSource("attack"),false);
}));
test("current unsupported rules disable source details before a cached supported render is replaced",()=>withSourceEnvironment(async()=>{
  const {sheet,state,a,b,select,status}=sourceFixture();delete sheet._sceneSourceState;sheet._sceneTargetState=()=>state;sheet._rulesSupported=true;sheet.document.system.rules=null;
  for(const t of [a,b]){Object.defineProperty(t.document,"name",{get(){throw Error("Unsupported source label read");}});t.document.toObject=()=>{throw Error("Unsupported source geometry read");};}
  sheet._refreshSceneSources();assert.equal(select.disabled,true);assert.match(status.textContent,/read-only or unsupported/);assert.equal(select.options.length,1);
}));
test("an unavailable source error clears when the same explicit counter becomes eligible again",()=>withSourceEnvironment(async()=>{
  const {sheet,a,select,status,attrs}=sourceFixture();sheet._sourceChoice=a.document.uuid;await sheet._onRender({},{});a.isVisible=false;assert.throws(()=>sheet._requireSourceCounter(),/not available/);assert.equal(attrs.get("aria-invalid"),"true");const history=sheet._lastActionRequest={stage:"not-sent",error:sheet._sourceError};
  a.isVisible=true;sheet._refreshSceneSources();assert.equal(select.value,a.document.uuid);assert.equal(attrs.has("aria-invalid"),false);assert.equal(sheet._sourceError,undefined);assert(!status.textContent.includes("not available"));assert.equal(sheet._lastActionRequest,history);
}));
test("a distinct source-changed error is retained in the shared initial-markup presentation",()=>withSourceEnvironment(async()=>{
  const {sheet,a,b,status,attrs}=sourceFixture();sheet._sourceChoice=b.document.uuid;assert.throws(()=>sheet._requireSourceCounter(a.document.uuid),/changed while saving/);const view=sheet._sourcePresentation();assert.match(view.status,/changed while saving.*Source counter:/);assert.equal(view.invalid,true);assert.equal(status.textContent,view.status);assert.equal(attrs.get("aria-invalid"),"true");await sheet._onRender({},{});assert.equal(status.textContent,view.status);assert.equal(sheet._sourcePresentation().status,view.status);
}));
test("changing the sheet source during actual preview preparation prevents a late graphic",()=>withSourceEnvironment(async()=>{
  const {sheet,select}=sourceFixture(),keys=["foundry","game","canvas","CONFIG","fromUuid","Roll","Hooks","ui","PIXI"],prior=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));let release;
  try{
    const support=await import("./support/gameplay-fixture.mjs"),service=await import("../module/services/gameplay.mjs");support.resetGameplay();const pilot=support.driver("Original preview source pilot"),car=support.vehicle("Original preview source car",pilot);game.actors.push(pilot,car);car.system.speed=10;const a=support.token(car,0,400,0),b=support.token(car,600,400,0);canvas.scene=support.scene;await support.command("start");sheet.document=car;
    const tokens=[a,b].map((document,i)=>({document,actor:car,isVisible:true,isOwner:true,controlled:i===0}));sheet._sceneSourceState=()=>({ready:true,permitted:true,sceneId:support.scene.id,actorUuid:car.uuid,tokens,choice:sheet._sourceChoice,grid:support.scene.grid,displayModes:{}});sheet._moveInput=()=>({kind:"straight",distance:1});const listeners=new AbortController();sheet._bindSceneSources({signal:listeners.signal});
    let started;const ready=new Promise(resolve=>{started=resolve;}),gate=new Promise(resolve=>{release=resolve;}),resolve=fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===a.uuid){started();await gate;}return resolve(uuid);};let graphics=0;globalThis.PIXI={Graphics:class{constructor(){graphics++;}}};
    const before=JSON.stringify({actors:game.actors.map(a=>a.toObject()),tokens:support.scene.tokens.map(t=>t.toObject()),state:support.saved});
    const preview=BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);await ready;select.value=b.uuid;select.dispatchEvent(new Event("change"));release();await preview;
    assert.equal(graphics,0);assert.notEqual(service.movementPreviewFeedback(car.uuid,{origin:sheet.id})?.status,"ready");assert.equal(sheet._tokenUuid(),b.uuid);assert.equal(JSON.stringify({actors:game.actors.map(a=>a.toObject()),tokens:support.scene.tokens.map(t=>t.toObject()),state:support.saved}),before);listeners.abort();service.clearPreview("Original test finished",{origin:sheet.id});
  }finally{release?.();Object.assign(globalThis,prior);}
}));
for(const stage of ["save","create"])test(`a ${stage} failure retains its notification even if its code resembles source admission`,()=>withSourceEnvironment(async({errors})=>{
  const {sheet,a}=sourceFixture();a.controlled=true;const error=Object.assign(new Error(`Original ${stage} failure`),{code:"source-unavailable"});
  if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};
  await sheet._command("move");assert.deepEqual(errors,[error.message]);assert.equal(sheet._lastActionRequest.stage,stage==="save"?"not-sent":"unconfirmed");assert.equal(sheet._sourceError,undefined);
}));
test("an older source-field error cannot suppress a different action's save failure",()=>withSourceEnvironment(async({errors})=>{
  const {sheet}=sourceFixture();sheet._sourceErrorKind="source-unavailable";sheet._sourceError="Original earlier source error";sheet.submit=async()=>{throw Object.assign(new Error("Original speed save failure"),{code:"source-unavailable"});};await sheet._command("speed",{speed:5});assert.deepEqual(errors,["Original speed save failure"]);assert.equal(sheet._lastActionRequest.stage,"not-sent");
}));

async function withGrenadeInputs(run) {return withActionFeedback(async f=>{f.sheet.document.type="driver";f.sheet.document.testUserPermission=()=>true;const inputs=attachAttackInputs(f);await f.sheet._onRender({},{});return run({...f,...inputs});});}
async function withSpeedInputs(run) {return withActionFeedback(async f=>{f.sheet.document.type="vehicle";f.sheet.document.testUserPermission=()=>true;const inputs=attachAttackInputs(f);inputs.numbers.speed.value="0";await f.sheet._onRender({},{});return run({...f,...inputs});});}

async function withInjuryInputs(run) {return withActionFeedback(async f=>{
  const {sheet,dom}=f;sheet.document.type="driver";sheet.document.testUserPermission=()=>true;sheet._usesSceneTarget=()=>false;
  const inputs=attachAttackInputs(f),{numbers}=inputs;numbers.injuryAmount.value="1";numbers.injuryAmount.validationMessage="Enter a whole number of zero or more.";
  numbers.personalInjuryKind=Object.assign(new EventTarget(),{dataset:{input:"personalInjuryKind"},value:"impact",type:"select-one",tagName:"SELECT",options:["ordinary","impact","environmentalFire","vehicleFire","flamethrower"].map(value=>({value})),matches:()=>false});
  numbers.bypassBodyArmor=Object.assign(new EventTarget(),{dataset:{input:"bypassBodyArmor"},checked:false,type:"checkbox",matches:()=>false});
  await sheet._onRender({},{});return run({...f,...inputs,apply:()=>BallisticActorSheet.DEFAULT_OPTIONS.actions.injurePerson.call(sheet)});
});}
for(const c of PERSONAL_INJURY_INPUT_CASES)test(`prepared personal injury input: ${c.case}`,()=>withInjuryInputs(async f=>{
  const {sheet,numbers,notices,attributes,dom,messages,errors,edit,apply}=f,input=numbers.injuryAmount;
  if(c.case==="injurePerson-only-consumes-injuryAmount"){
    assert.deepEqual(attackNumberGroup("injurePerson"),["injuryAmount"]);for(const action of ["firstAid","recoverPerson","skipMovement","adjudicateMedical"])assert.deepEqual(attackNumberGroup(action),[]);const copy=attackNumberGroup("injurePerson");copy.length=0;assert.deepEqual(attackNumberGroup("injurePerson"),["injuryAmount"]);return;
  }
  if(c.case==="kind-and-aim-do-not-hide-required-amount"){
    for(const kind of ["ordinary","impact","environmentalFire","vehicleFire","flamethrower"])assert.deepEqual(attackNumberKeys("injurePerson",{kind,hasAim:false,targetType:"ground"}),["injuryAmount"]);return;
  }
  if(["blank-amount","native-incomplete-amount","negative-amount","fractional-amount","current-associated-error-focus","replaced-incomplete-control"].includes(c.case)){
    input.value=c.case==="negative-amount"?"-1":c.case==="fractional-amount"?"0.5":"";input.validity={valid:["blank-amount","current-associated-error-focus"].includes(c.case),badInput:["native-incomplete-amount","replaced-incomplete-control"].includes(c.case)};
    let current=input;if(c.case==="replaced-incomplete-control"){edit("injuryAmount");input.isConnected=false;current=Object.assign(new EventTarget(),input,{isConnected:true,validity:{valid:true,badInput:false},focus:()=>{dom.activeElement=current;}});numbers.injuryAmount=current;await sheet._onRender({},{});}
    await apply();assert.deepEqual(sheet.events,[]);assert.equal(messages.size,0);assert.deepEqual(errors,[]);assert.equal(dom.activeElement,current);assert.equal(attributes.injuryAmount.get("aria-invalid"),"true");assert.equal(notices.injuryAmount.textContent,sheet._lastActionRequest.error);assert.match(notices.injuryAmount.textContent,/Incoming damage before protection/);await sheet._onRender({},{});assert.equal(notices.injuryAmount.textContent,sheet._lastActionRequest.error);return;
  }
  if(["explicit-zero","positive-amount","kind-and-bypass-payload-preserved","payload-amount-replaced-by-validated-control"].includes(c.case)){
    input.value=c.case==="explicit-zero"?"0":"5";
    if(c.case==="kind-and-bypass-payload-preserved"){for(const kind of ["ordinary","impact","environmentalFire","vehicleFire","flamethrower"]){numbers.personalInjuryKind.value=kind;numbers.bypassBodyArmor.checked=true;await apply();const payload=[...messages.values()].at(-1).command.payload;assert.equal(payload.amount,5);assert.equal(payload.kind,kind);assert.equal(payload.bypassArmor,true);}return;}
    if(c.case==="payload-amount-replaced-by-validated-control")await sheet._command("injurePerson",{amount:99,kind:"impact",bypassArmor:false});else await apply();assert.equal(messages.size,1);assert.equal([...messages.values()][0].command.payload.amount,Number(input.value));assert.deepEqual(sheet.events,["submit","saved"]);return;
  }
  if(c.case==="missing-control"||c.case==="disabled-control"){
    if(c.case==="missing-control")delete numbers.injuryAmount;else input.disabled=true;await apply();assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.match(errors[0],/Incoming damage before protection: this control is unavailable/);return;
  }
  if(c.case==="edit-clears-only-injury-error"){
    sheet._attackInputErrors=new Map([["difficulty","Original sibling error"]]);input.value="";await apply();input.value="5";edit("injuryAmount");assert.equal(notices.injuryAmount.textContent,"");assert.equal(attributes.injuryAmount.has("aria-invalid"),false);assert.equal(notices.difficulty.textContent,"Original sibling error");assert.deepEqual(sheet.events,[]);return;
  }
  if(c.case==="invalid-injury-does-not-block-unrelated-action"||c.case==="invalid-injury-does-not-block-close"){
    input.value="";await apply();const error=notices.injuryAmount.textContent;if(c.case.endsWith("action")){await sheet._command("skipMovement");assert.equal(messages.size,1);assert.equal([...messages.values()][0].command.action,"skipMovement");assert.equal(notices.injuryAmount.textContent,error);}else{await sheet.close();assert.equal(sheet.rendered,false);assert.deepEqual(sheet.events,["submit","saved","closed"]);}return;
  }
  if(c.case==="draft-during-held-render"){
    input.value="2";edit("injuryAmount");numbers.speed.value="12.5";edit("speed");input.value="1";let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.value,"2");input.value="5";edit("injuryAmount");await apply();release();await rendering;assert.equal([...messages.values()][0].command.payload.amount,5);assert.equal(input.value,"5");assert.equal(numbers.speed.value,"12.5");assert(!sheet.events.includes("autosave"));return;
  }
  if(c.case==="amount-during-held-save"||c.case==="programmatic-amount-change-during-held-save"){
    input.value="5";let release;sheet.submit=()=>new Promise(resolve=>{release=resolve;});const operation=apply();assert.equal(messages.size,0);input.value="9";if(c.case==="amount-during-held-save")edit("injuryAmount");release();await operation;assert.equal([...messages.values()][0].command.payload.amount,5);if(c.case==="amount-during-held-save")assert.equal(sheet._controlValues.get("injuryAmount"),"9");return;
  }
  if(c.case==="older-injury-error-does-not-refocus-newer-action"){
    input.value="";const refresh=sheet._refreshActionFeedback.bind(sheet);let newer,oldError;sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.action==="injurePerson"&&sheet._lastActionRequest.stage==="not-sent"&&!newer){oldError=sheet._lastActionRequest.error;newer=sheet._command("skipMovement");dom.activeElement=numbers.personalInjuryKind;}};await apply();await newer;assert.equal(sheet._lastActionRequest.action,"skipMovement");assert.equal(messages.size,1);assert.equal(dom.activeElement,numbers.personalInjuryKind);assert.deepEqual(errors,[oldError]);return;
  }
  if(["hidden-error-fallback","disconnected-error-fallback","unassociated-error-fallback"].includes(c.case)){
    input.value="";if(c.case.startsWith("hidden"))notices.injuryAmount.hidden=true;if(c.case.startsWith("disconnected"))notices.injuryAmount.isConnected=false;if(c.case.startsWith("unassociated"))attributes.injuryAmount.set("aria-describedby","other-help");await apply();assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.deepEqual(errors,[sheet._lastActionRequest.error]);return;
  }
  if(c.case==="save-failure-retains-notification"||c.case==="request-failure-retains-notification"){
    const error=Object.assign(new Error(`Original injury ${c.case} failure`),{code:"injury-input",field:"injuryAmount"});if(c.case.startsWith("save"))sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await apply();assert.deepEqual(errors,[error.message]);return;
  }
  if(c.case==="ownership-loss-hides-error"){
    input.value="";await apply();sheet.document.testUserPermission=()=>false;await sheet._onRender({},{});assert.equal(notices.injuryAmount.textContent,"");assert.equal(attributes.injuryAmount.has("aria-invalid"),false);return;
  }
  assert.fail(`Unimplemented prepared injury-input case: ${c.case}`);
}));

for(const c of PERSONAL_INJURY_KIND_READOUT_CASES)test(`prepared personal injury readout: ${c.case}`,()=>withInjuryInputs(async({sheet,numbers,notices,attributes,edit,apply,messages})=>{
  const select=numbers.personalInjuryKind,note={textContent:""},query=sheet.element.querySelector;
  sheet.element.querySelector=selector=>selector==="[data-personal-injury-kind-label]"?note:query(selector);
  select.options=PERSONAL_INJURY_KIND_LABELS.map(({value,label})=>({value,textContent:label}));
  select.matches=selector=>selector===":disabled"&&Boolean(select.disabled);
  Object.defineProperty(select,"selectedOptions",{get:()=>select.options.filter(option=>option.value===select.value)});
  const choose=(value,event="input")=>{select.value=value;select.dispatchEvent(new Event(event));};
  const expect=value=>{assert.equal(select.value,value);assert.equal(note.textContent,`Selected injury kind: ${PERSONAL_INJURY_KIND_LABELS.find(row=>row.value===value).label}`);};
  if(c.case==="kind-readout-all-five-labels"){
    assert.deepEqual(PERSONAL_INJURY_KINDS,PERSONAL_INJURY_KIND_LABELS);
    numbers.injuryAmount.value="";numbers.injuryAmount.validity={valid:false,badInput:true};edit("injuryAmount");await apply();const error=notices.injuryAmount.textContent;
    for(const row of PERSONAL_INJURY_KIND_LABELS){choose(row.value);expect(row.value);choose(row.value,"change");expect(row.value);assert.equal(sheet._controlValues.get("personalInjuryKind"),row.value);assert.equal(notices.injuryAmount.textContent,error);assert.equal(attributes.injuryAmount.get("aria-invalid"),"true");assert(sheet._attackBadInputs.has("injuryAmount"));}
    assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);return;
  }
  if(c.case==="kind-readout-initial-cache-and-notes-scroll"){
    // Native archive tests cover actual scroll geometry; these assert the seed
    // supplying its height is already complete before any render projection.
    for(const row of PERSONAL_INJURY_KIND_LABELS){const view=personalInjuryKindView(row.value);assert.equal(view.summary,`Selected injury kind: ${row.label}`);assert.deepEqual(view.options.filter(option=>option.selected).map(option=>option.value),[row.value]);assert.equal(view.options.length,5);}
    assert.equal(personalInjuryKindView().summary,"Selected injury kind: Ordinary injury");return;
  }
  if(c.case==="kind-readout-follows-current-projection"){
    sheet._controlValues=new Map([["personalInjuryKind","environmentalFire"]]);select.value="ordinary";await sheet._onRender({},{});expect("environmentalFire");
    // The actual selected option text is used as text, including markup-looking
    // content, rather than interpolated as HTML or read from an old context.
    select.options.find(option=>option.value==="impact").textContent="  <Original & label>  ";choose("impact","change");assert.equal(note.textContent,"Selected injury kind: <Original & label>");return;
  }
  if(c.case==="kind-readout-keeps-newer-held-choice"){
    sheet._controlValues=new Map([["personalInjuryKind","vehicleFire"]]);select.value="ordinary";let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});
    try{expect("vehicleFire");choose("flamethrower","change");expect("flamethrower");}finally{release();await rendering;}expect("flamethrower");assert.equal(sheet._controlValues.get("personalInjuryKind"),"flamethrower");return;
  }
  if(c.case==="kind-readout-readonly-or-unsupported-projection"){
    for(const loss of ["disabled","owner","rules","editability"]){
      select.disabled=false;sheet.document.testUserPermission=()=>true;sheet.isEditable=true;const rules=sheet.document.system.rules;sheet._rulesSupported=true;
      sheet._controlValues=new Map([["personalInjuryKind","vehicleFire"]]);select.value="vehicleFire";let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});
      try{expect("vehicleFire");if(loss==="disabled")select.disabled=true;if(loss==="owner")sheet.document.testUserPermission=()=>false;if(loss==="rules")sheet.document.system.rules=null;if(loss==="editability")sheet.isEditable=false;sheet._rememberControls();}finally{release();await rendering;}
      expect("ordinary");assert.equal(sheet._controlValues.get("personalInjuryKind"),"vehicleFire");await sheet._onRender({},{});expect("ordinary");sheet.document.system.rules=rules;
    }return;
  }
  if(c.case==="kind-readout-unknown-or-empty-choice"){
    for(const value of ["","unknown",null]){const view=personalInjuryKindView(value);assert.equal(view.summary,"Choose an injury kind.");assert.deepEqual(view.options.filter(option=>option.selected),[{value:"",label:"Choose an injury kind",selected:true}]);select.value=value;sheet._refreshPersonalInjuryKind();assert.equal(select.value,value);assert.equal(note.textContent,"Choose an injury kind.");}
    return;
  }
  assert.fail(`Unimplemented prepared injury readout case: ${c.case}`);
}));

for(const failure of ["blank","incomplete","range","step"])test(`hazard ${failure} rejects before saving or requesting and focuses its explanation`,()=>withSpeedInputs(async({sheet,numbers,notices,attributes,dom,messages,errors})=>{
  const input=numbers.difficulty;input.value=["blank","incomplete"].includes(failure)?"":failure==="range"?"21":"0.5";input.validity={valid:failure==="blank",badInput:failure==="incomplete"};await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.equal(dom.activeElement,input);assert.match(notices.difficulty.textContent,/Hazard difficulty/);assert.equal(attributes.difficulty.get("aria-invalid"),"true");assert.deepEqual(errors,[]);
}));

test("unfinished hazard intent survives replacement and unrelated validation until genuine correction",()=>withSpeedInputs(async({sheet,numbers,notices,edit,messages})=>{
  numbers.difficulty.value="";numbers.difficulty.validity={valid:false,badInput:true};edit("difficulty");numbers.difficulty.validity={valid:true,badInput:false};await sheet._onRender({},{});edit("maneuver");await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.equal(messages.size,0);assert.match(notices.difficulty.textContent,/previous entry was incomplete/);sheet._validateAttackInputs("setGrenadeTimer",{});assert(sheet._attackBadInputs.has("difficulty"));assert.match(notices.difficulty.textContent,/previous entry was incomplete/);numbers.difficulty.value="0";edit("difficulty");assert.equal(notices.difficulty.textContent,"");await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.equal([...messages.values()][0].command.payload.difficulty,0);
}));

for(const value of ["0","1","20"])test(`explicit hazard ${value} retains its literal payload`,()=>withSpeedInputs(async({sheet,numbers,messages})=>{
  numbers.difficulty.value=value;await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.equal([...messages.values()][0].command.payload.difficulty,Number(value));
}));

test("hazard input during held rendering keeps its value and sibling speed draft",()=>withSpeedInputs(async({sheet,numbers,edit,messages})=>{
  numbers.speed.value="12.5";edit("speed");let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});numbers.difficulty.value="3";edit("difficulty");await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);release();await rendering;assert.equal([...messages.values()][0].command.payload.difficulty,3);assert.equal(numbers.difficulty.value,"3");assert.equal(numbers.speed.value,"12.5");
}));

test("unused invalid hazard remains independent and does not block record close",()=>withSpeedInputs(async({sheet,numbers,edit,notices})=>{
  numbers.difficulty.value="";numbers.difficulty.validity={valid:false,badInput:true};edit("difficulty");numbers.difficulty.validity={valid:true,badInput:false};await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);sheet._validateAttackInputs("speed",{});assert.match(notices.difficulty.textContent,/previous entry was incomplete/);await sheet.close();assert.equal(sheet.rendered,false);
}));

for(const missing of ["absent","disabled"])test(`${missing} hazard control rejects before saving and retains notification fallback`,()=>withSpeedInputs(async({sheet,numbers,messages,errors})=>{
  if(missing==="absent")delete numbers.difficulty;else numbers.difficulty.disabled=true;await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.deepEqual(sheet.events,[]);assert.equal(messages.size,0);assert.match(errors[0],/Hazard difficulty: this control is unavailable/);
}));

for(const stage of ["save","create"])test(`foreign ${stage} hazard-shaped failures keep notifications`,()=>withSpeedInputs(async({sheet,errors})=>{
  const error=Object.assign(new Error(`Original hazard ${stage} failure`),{code:"hazard-input",field:"difficulty"});if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.deepEqual(errors,[error.message]);
}));

test("hazard ownership loss hides retained local errors on replacement",()=>withSpeedInputs(async({sheet,numbers,notices,attributes})=>{
  numbers.difficulty.value="";await BallisticActorSheet.DEFAULT_OPTIONS.actions.hazard.call(sheet);assert.match(notices.difficulty.textContent,/Hazard difficulty/);sheet.document.testUserPermission=()=>false;await sheet._onRender({},{});assert.equal(notices.difficulty.textContent,"");assert.equal(attributes.difficulty.has("aria-invalid"),false);
}));
async function withDriverInputs(run) {return withActionFeedback(async f=>{
  const {sheet,dom}=f;sheet.document.type="driver";sheet.document.testUserPermission=()=>true;sheet._usesSceneTarget=()=>false;
  const inputs=attachAttackInputs(f),{numbers}=inputs;
  numbers.pedestrianSpeed.value="12.5";numbers.exitSquareX.value="";numbers.exitSquareY.value="";
  numbers.pedestrianPace=Object.assign(new EventTarget(),{dataset:{input:"pedestrianPace"},value:"run",type:"select-one",tagName:"SELECT",options:["run","sprint","stationary","crawl","rest"].map(value=>({value})),ownerDocument:dom,matches:()=>false});
  numbers.boardingSide=Object.assign(new EventTarget(),{dataset:{input:"boardingSide"},value:"left",type:"select-one",tagName:"SELECT",options:[{value:"left"},{value:"right"}],matches:()=>false});
  numbers.boardingHarness=Object.assign(new EventTarget(),{dataset:{input:"boardingHarness"},checked:true,type:"checkbox",matches:()=>false});game.user.targets={first:()=>undefined};
  const pace=value=>{numbers.pedestrianPace.value=value;inputs.edit("pedestrianPace");};
  await sheet._onRender({},{});return run({...f,...inputs,pace});
});}
for(const failure of ["blank","incomplete","range","step"])test(`driver running speed ${failure} rejects before save/request`,()=>withDriverInputs(async({sheet,numbers,messages,errors,dom,notices,attributes})=>{
  numbers.pedestrianSpeed.value=["blank","incomplete"].includes(failure)?"":failure==="range"?"27.5":"1";
  numbers.pedestrianSpeed.validity={valid:failure==="blank",badInput:failure==="incomplete"};
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);
  assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.deepEqual(errors,[]);assert.equal(dom.activeElement,numbers.pedestrianSpeed);assert.equal(attributes.pedestrianSpeed.get("aria-invalid"),"true");assert.equal(notices.pedestrianSpeed.textContent,sheet._lastActionRequest.error);
}));
test("driver running zero is explicit, and other paces preserve incomplete intent without sending speed",()=>withDriverInputs(async({sheet,numbers,edit,pace,messages,notices})=>{
  numbers.pedestrianSpeed.value="";numbers.pedestrianSpeed.validity={valid:false,badInput:true};edit("pedestrianSpeed");
  numbers.pedestrianSpeed.validity={valid:true,badInput:false};await sheet._onRender({},{});
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);assert.equal(messages.size,0);assert.match(notices.pedestrianSpeed.textContent,/previous entry was incomplete/);
  pace("sprint");await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);
  assert.equal(messages.size,1);assert.equal(Object.hasOwn([...messages.values()][0].command.payload,"speed"),false);assert(sheet._attackBadInputs.has("pedestrianSpeed"));assert.equal(notices.pedestrianSpeed.textContent,"");
  pace("run");await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);assert.equal(messages.size,1);
  numbers.pedestrianSpeed.value="0";edit("pedestrianSpeed");await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);assert.equal([...messages.values()].at(-1).command.payload.speed,0);assert(!sheet._attackBadInputs.has("pedestrianSpeed"));
}));
for(const [x,y,badX,badY]of [["0.125","",false,false],["","0.375",false,false],["","",true,true],["","",true,false],["0","0.125",false,false],["0.25","0.125",false,false]])test(`driver exit pair ${JSON.stringify([x,y,badX,badY])} rejects before save/request`,()=>withDriverInputs(async({sheet,numbers,edit,messages,errors,notices,dom})=>{
  for(const [key,value,bad]of [["exitSquareX",x,badX],["exitSquareY",y,badY]]){numbers[key].value=value;numbers[key].validity={valid:!bad&&!["0","0.25"].includes(value),badInput:bad};edit(key);}
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.disembark.call(sheet);
  assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.deepEqual(errors,[]);assert(notices.exitSquareX.textContent);assert(notices.exitSquareY.textContent);assert([numbers.exitSquareX,numbers.exitSquareY].includes(dom.activeElement));
}));
for(const coordinates of [["",""],["0.125","0.375"]])test(`driver exit accepted UI coordinates ${JSON.stringify(coordinates)} retain optionality and values`,()=>withDriverInputs(async({sheet,numbers,messages})=>{
  [numbers.exitSquareX.value,numbers.exitSquareY.value]=coordinates;
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.disembark.call(sheet);assert.equal(messages.size,1);
  const payload=[...messages.values()][0].command.payload;
  if(coordinates[0]===""){assert(!Object.hasOwn(payload,"exitX"));assert(!Object.hasOwn(payload,"exitY"));}
  else {assert.equal(payload.exitX,.125);assert.equal(payload.exitY,.375);}
}));
test("driver incomplete exit intent survives replacement and unrelated boarding actions until genuinely cleared",()=>withDriverInputs(async({sheet,numbers,edit,messages,notices})=>{
  for(const key of ["exitSquareX","exitSquareY"]){numbers[key].value="";numbers[key].validity={valid:false,badInput:true};edit(key);numbers[key].validity={valid:true,badInput:false};}
  await sheet._onRender({},{});await BallisticActorSheet.DEFAULT_OPTIONS.actions.disembark.call(sheet);assert.equal(messages.size,0);const error=notices.exitSquareX.textContent;
  for(const action of ["openDoor","closeDoor","board","startVehicle","stopVehicle"]){await BallisticActorSheet.DEFAULT_OPTIONS.actions[action].call(sheet);const payload=[...messages.values()].at(-1).command.payload;assert(!Object.hasOwn(payload,"exitX"));assert(!Object.hasOwn(payload,"exitY"));}
  assert.equal(notices.exitSquareX.textContent,error);assert(sheet._attackBadInputs.has("exitSquareX"));assert(sheet._attackBadInputs.has("exitSquareY"));
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.disembark.call(sheet);assert.equal(messages.size,5);
  edit("exitSquareX");edit("exitSquareY");await BallisticActorSheet.DEFAULT_OPTIONS.actions.disembark.call(sheet);assert.equal(messages.size,6);assert.equal(notices.exitSquareX.textContent,"");assert(!Object.hasOwn([...messages.values()].at(-1).command.payload,"exitX"));
}));
test("driver numeric draft changes during held rendering preserve pace and coordinate siblings",()=>withDriverInputs(async({sheet,numbers,edit,pace,messages})=>{
  numbers.pedestrianSpeed.value="10";edit("pedestrianSpeed");numbers.exitSquareX.value="0.125";edit("exitSquareX");numbers.exitSquareY.value="0.375";edit("exitSquareY");
  let release;sheet.waitForRender=new Promise(resolve=>release=resolve);const rendering=sheet._onRender({},{});
  pace("run");numbers.pedestrianSpeed.value="2.5";edit("pedestrianSpeed");await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);release();await rendering;
  assert.equal([...messages.values()][0].command.payload.speed,2.5);assert.equal(numbers.exitSquareX.value,"0.125");assert.equal(numbers.exitSquareY.value,"0.375");assert(!sheet.events.includes("autosave"));
}));
for(const stage of ["save","create"])test(`driver foreign ${stage} input-shaped failure retains notification fallback`,()=>withDriverInputs(async({sheet,errors})=>{
  const error=Object.assign(new Error("Original foreign driver error"),{code:"driver-input",field:"pedestrianSpeed"});
  if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);assert.deepEqual(errors,[error.message]);
}));
test("invalid driver action drafts do not block unrelated record close",()=>withDriverInputs(async({sheet,numbers,edit})=>{
  numbers.pedestrianSpeed.value="";numbers.pedestrianSpeed.validity={valid:false,badInput:true};edit("pedestrianSpeed");
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.pedestrianPace.call(sheet);await sheet.close();assert.equal(sheet.rendered,false);assert(sheet.events.includes("saved"));
}));
async function withMovementInputs(run) {return withActionFeedback(async f=>{
  const {sheet,dom}=f;sheet.document.type="vehicle";sheet.document.testUserPermission=()=>true;sheet._usesSceneSource=()=>false;sheet._tokenUuid=()=>undefined;const inputs=attachAttackInputs(f),{numbers,attributes}=inputs;
  for(const [key,value]of Object.entries({distance:"1",angle:"15",drift:"0.25",skid:"0.25",road:"0"})){
    const n=numbers[key];n.value=value;n.nativeBadInput=false;Object.defineProperty(n,"validity",{get(){const v=Number(n.value),a=attributes[key],min=a.has("min")?Number(a.get("min")):-Infinity,max=a.has("max")?Number(a.get("max")):Infinity,step=a.get("step")??"any",base=Number.isFinite(min)?min:0;return{badInput:n.nativeBadInput,valid:!n.nativeBadInput&&(n.value===""||Number.isFinite(v)&&v>=min&&v<=max&&(step==="any"||Math.abs((v-base)/Number(step)-Math.round((v-base)/Number(step)))<1e-9))};}});
  }
  const select=numbers.maneuver=Object.assign(new EventTarget(),{dataset:{input:"maneuver"},value:"straight",type:"select-one",tagName:"SELECT",disabled:false,options:["straight","bend","swerve","pivot","drift","controlledSkid","controlledSwerve","bootlegger","tStop"].map(value=>({value})),ownerDocument:dom,focus(){dom.activeElement=select;},matches:s=>s===":disabled"?select.disabled:s.includes("[data-input]")});
  const help={textContent:"",ownerDocument:dom,focus(){dom.activeElement=help;},matches:()=>false},label={textContent:""},previewStatus={textContent:"",isConnected:true,ownerDocument:dom,matches:()=>false,focus(){dom.activeElement=previewStatus;}},query=sheet.element.querySelector;sheet.element.querySelector=s=>s==="[data-movement-input-help]"?help:s==="[data-movement-angle-label]"?label:s==="[data-movement-preview]"?previewStatus:query(s);
  const edit=key=>{numbers[key]?.dispatchEvent(new Event("input"));inputs.edit(key);},kind=value=>{select.value=value;edit("maneuver");};await sheet._onRender({},{});return run({...f,...inputs,select,help,label,previewStatus,edit,kind});
});}
for(const [maneuver,key,value,bad]of [["straight","distance","",false],["straight","distance","",true],["straight","distance","0.1",false],["bend","angle","",false],["bend","angle","0",false],["bend","angle","91",false],["pivot","distance","1",false],["drift","drift","",false],["drift","drift","0",false],["drift","drift","0.6",false],["controlledSkid","skid","0.6",false],["controlledSkid","skid","",false],["bend","road","",true],["bend","road","1.5",false]])test(`${maneuver} ${key} invalid movement entry rejects before save/request with associated focus`,()=>withMovementInputs(async({sheet,numbers,kind,edit,messages,errors,dom,notices,attributes})=>{
  kind(maneuver);numbers[key].value=value;numbers[key].nativeBadInput=bad;edit(key);await BallisticActorSheet.DEFAULT_OPTIONS.actions.move.call(sheet);assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.deepEqual(errors,[]);assert.equal(dom.activeElement,numbers[key]);assert.equal(attributes[key].get("aria-invalid"),"true");assert.equal(notices[key].textContent,sheet._lastActionRequest.error);
}));
for(const [maneuver,values]of [["straight",{distance:"0.3"}],["bend",{distance:"1",angle:"31.25",road:""}],["drift",{distance:"1",drift:"-0.1",road:"-2"}],["pivot",{distance:"0.25",angle:"0",road:"0"}],["bootlegger",{distance:"1",angle:"1000"}],["tStop",{distance:"1",angle:"-1000"}],["controlledSwerve",{distance:"1",angle:"15",skid:"0.75",road:"11"}]])test(`${maneuver} preserves its accepted consumed UI values literally`,()=>withMovementInputs(async({sheet,numbers,kind,edit,messages})=>{
  kind(maneuver);for(const [key,value]of Object.entries(values)){numbers[key].value=value;edit(key);}await BallisticActorSheet.DEFAULT_OPTIONS.actions.move.call(sheet);assert.equal(messages.size,1);const payload=[...messages.values()][0].command.payload;for(const [key,value]of Object.entries(values))assert.equal(payload[key],Number(value));
}));
test("movement kind changes retain inactive text/latches and normalize only their payload values",()=>withMovementInputs(async({sheet,numbers,kind,edit,messages,notices})=>{
  kind("bend");numbers.angle.value="";numbers.angle.nativeBadInput=true;edit("angle");await sheet._command("move",sheet._moveInput());assert(notices.angle.textContent);kind("straight");assert.equal(numbers.angle.disabled,true);assert.equal(notices.angle.textContent,"");assert(sheet._attackBadInputs.has("angle"));await BallisticActorSheet.DEFAULT_OPTIONS.actions.move.call(sheet);assert.equal(messages.size,1);assert.equal([...messages.values()][0].command.payload.angle,0);assert.equal(sheet._controlValues.get("angle"),"");numbers.angle.nativeBadInput=false;await sheet._onRender({},{});kind("bend");assert.equal(numbers.angle.value,"");await sheet._command("move",sheet._moveInput());assert.match(notices.angle.textContent,/previous entry was incomplete/);assert.equal(messages.size,1);numbers.angle.value="31.25";edit("angle");assert(!sheet._attackBadInputs.has("angle"));
}));
test("inactive movement errors cannot block speed or be cleared by unrelated target edits",()=>withMovementInputs(async({sheet,numbers,edit,messages,notices})=>{
  numbers.distance.value="";edit("distance");await sheet._command("move",sheet._moveInput());const error=notices.distance.textContent;edit("targetType");assert.equal(notices.distance.textContent,error);numbers.speed.value="0";edit("speed");await BallisticActorSheet.DEFAULT_OPTIONS.actions.speed.call(sheet);assert.equal(messages.size,1);assert.equal(notices.distance.textContent,error);await sheet.close();assert.equal(sheet.rendered,false);
}));
test("invalid Preview is synchronous local feedback and preserves the last gameplay request",()=>withMovementInputs(async({sheet,numbers,edit,messages,dom})=>{
  const previous=sheet._lastActionRequest={action:"speed",stage:"unconfirmed",messageId:"original-report"};numbers.distance.value="";edit("distance");await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);assert.equal(sheet._lastActionRequest,previous);assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.equal(dom.activeElement,numbers.distance);
}));
test("fresh invalid Preview has a local status without shared preview identity and correction clears it",()=>withMovementInputs(async({sheet,numbers,edit,previewStatus,errors})=>{
  numbers.distance.value="";edit("distance");await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);assert.match(previewStatus.textContent,/Movement unavailable: Movement distance/);assert(sheet._movementInputPreviewError);assert.deepEqual(errors,[]);numbers.distance.value="0.3";edit("distance");assert.equal(sheet._movementInputPreviewError,undefined);assert(!previewStatus.textContent.includes("enter a value"));
}));
for(const unavailable of [false,true])test(`invalid Preview uses ${unavailable?"notification fallback when field and status are unavailable":"visible status when its field notice is disconnected"}`,()=>withMovementInputs(async({sheet,numbers,edit,notices,previewStatus,errors,dom})=>{
  numbers.distance.value="";edit("distance");notices.distance.isConnected=false;if(unavailable)previewStatus.hidden=true;const previous=sheet._lastActionRequest={stage:"unconfirmed",messageId:"original-history"};await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);assert.equal(sheet._lastActionRequest,previous);if(unavailable)assert.equal(errors.length,1);else{assert.deepEqual(errors,[]);assert.equal(dom.activeElement,previewStatus);assert.match(previewStatus.textContent,/Movement unavailable/);}
}));
test("closed Preview makes no local status, error or focus updates",()=>withMovementInputs(async({sheet,numbers,edit,previewStatus,errors,dom,notices})=>{
  numbers.distance.value="";edit("distance");sheet.rendered=false;const before={status:previewStatus.textContent,error:notices.distance.textContent,focus:dom.activeElement};await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);assert.deepEqual({status:previewStatus.textContent,error:notices.distance.textContent,focus:dom.activeElement},before);assert.deepEqual(errors,[]);
}));
test("matching initial maneuver help and label are not rewritten during retained renders",()=>withMovementInputs(async({sheet,kind,help,label})=>{
  kind("bootlegger");const view=movementInputView("bootlegger");assert.equal(help.textContent,view.hint);assert.equal(label.textContent,view.angleLabel);Object.defineProperty(help,"textContent",{get:()=>view.hint,set(){throw Error("Rewrote unchanged help");}});Object.defineProperty(label,"textContent",{get:()=>view.angleLabel,set(){throw Error("Rewrote unchanged label");}});await sheet._onRender({},{});
}));
for(const mode of ["own ready","other ready","held invalid","held kind","held newer","held close"])test(`actual Preview ${mode} respects local input feedback and latest attempt`,()=>withMovementInputs(async({sheet,numbers,edit,kind,previewStatus,messages,errors})=>{
  const keys=["foundry","game","canvas","CONFIG","fromUuid","Roll","Hooks","ui","PIXI"],prior=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));let release,previewPromise,service;
  try{
    const support=await import("./support/gameplay-fixture.mjs");service=await import("../module/services/gameplay.mjs");support.resetGameplay();const pilot=support.driver("Original input-preview pilot"),car=support.vehicle("Original input-preview car",pilot);game.actors.push(pilot,car);car.system.speed=10;const source=support.token(car,0,400,0);canvas.scene=support.scene;await support.command("start");canvas.ready=true;canvas.controls={addChild(){}};Hooks.off=()=>{};let graphics=0,destroyed=0,rolls=0;globalThis.PIXI={Graphics:class{constructor(){graphics++;}lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){destroyed++;}}};const evaluate=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls++;return evaluate.apply(this,args);};
    sheet.document=car;sheet._requireSourceCounter=()=>source.uuid;sheet._tokenUuid=()=>source.uuid;const history=sheet._lastActionRequest={stage:"unconfirmed",messageId:"Original gameplay history"};service.clearPreview("Original test start");const snapshot=()=>JSON.stringify({actors:game.actors.map(a=>a.toObject()),tokens:support.scene.tokens.map(t=>t.toObject()),state:support.saved}),before=snapshot();
    if(mode==="own ready"||mode==="other ready"){
      if(mode==="own ready")await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);else await service.previewMove(car,{kind:"straight",distance:1,tokenUuid:source.uuid,phase:service.phaseKey(support.saved)},game.user,{origin:"original-other-sheet"});
      const graphic=game.ballisticAsphalt.preview;assert(graphic);numbers.distance.value="";await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);assert.match(previewStatus.textContent,/Movement unavailable: Movement distance/);
      if(mode==="own ready"){assert.equal(game.ballisticAsphalt.preview,null);assert.equal(destroyed,1);}else{assert.equal(game.ballisticAsphalt.preview,graphic);assert.equal(destroyed,0);assert.equal(service.movementPreviewFeedback(car.uuid,{origin:"original-other-sheet"}).status,"ready");}
    }else{
      const resolve=fromUuid;let started,held=false;const ready=new Promise(r=>started=r),gate=new Promise(r=>release=r);globalThis.fromUuid=async uuid=>{if(uuid===source.uuid&&!held){held=true;started();await gate;}return resolve(uuid);};const old=previewPromise=BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);await ready;
      if(mode==="held invalid"){numbers.distance.value="";await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);}
      if(mode==="held kind")kind("bend");
      if(mode==="held newer"){numbers.distance.value="0.3";edit("distance");await BallisticActorSheet.DEFAULT_OPTIONS.actions.preview.call(sheet);}
      if(mode==="held close")await sheet.close();
      const text=previewStatus.textContent;release();await old;
      if(mode==="held newer"){assert.equal(graphics,1);assert.equal(service.movementPreviewFeedback(car.uuid,{origin:sheet.id}).status,"ready");assert.equal(service.movementPreviewFeedback(car.uuid,{origin:sheet.id}).spent,.3);}else{assert.equal(graphics,0);assert.notEqual(service.movementPreviewFeedback(car.uuid,{origin:sheet.id})?.status,"ready");assert.equal(previewStatus.textContent,text);}
      if(mode==="held invalid")assert.match(previewStatus.textContent,/Movement unavailable: Movement distance/);
    }
    assert.equal(sheet._lastActionRequest,mode==="held close"?undefined:history);assert.equal(messages.size,0);assert.deepEqual(errors,[]);assert.equal(rolls,0);assert.equal(snapshot(),before);
    service.clearPreview("Original test finished");
  }finally{release?.();await previewPromise?.catch(()=>{});service?.clearPreview("Original test cleanup");Object.assign(globalThis,prior);}
}));
test("movement input and kind edits during held rendering keep active values and sibling drafts",()=>withMovementInputs(async({sheet,numbers,kind,edit,messages})=>{
  numbers.distance.value="0.3";edit("distance");numbers.speed.value="12.5";edit("speed");let release;sheet.waitForRender=new Promise(resolve=>release=resolve);const rendering=sheet._onRender({},{});kind("drift");numbers.distance.value="1";edit("distance");numbers.drift.value="0.1";edit("drift");await BallisticActorSheet.DEFAULT_OPTIONS.actions.move.call(sheet);release();await rendering;const payload=[...messages.values()][0].command.payload;assert.equal(payload.kind,"drift");assert.equal(payload.drift,.1);assert.equal(numbers.drift.value,"0.1");assert.equal(numbers.angle.disabled,true);assert.equal(numbers.speed.value,"12.5");assert(!sheet.events.includes("autosave"));
}));
test("a newly inactive focused field moves focus to the maneuver selector",()=>withMovementInputs(async({numbers,kind,dom,select})=>{
  kind("bend");dom.activeElement=numbers.angle;kind("straight");assert.equal(numbers.angle.disabled,true);assert.equal(dom.activeElement,select);
}));
test("movement owner loss quarantines action drafts and focuses readable help",()=>withMovementInputs(async({sheet,numbers,edit,dom,help})=>{
  numbers.distance.value="0.3";edit("distance");numbers.distance.value="1";let release;sheet.waitForRender=new Promise(resolve=>release=resolve);const rendering=sheet._onRender({},{});assert.equal(numbers.distance.value,"0.3");dom.activeElement=numbers.distance;sheet.document.testUserPermission=()=>false;release();await rendering;assert.equal(numbers.distance.value,"1");assert.equal(numbers.distance.disabled,true);assert.equal(sheet._controlValues.get("distance"),"0.3");assert.equal(dom.activeElement,help);
}));
for(const stage of ["save","create"])test(`foreign ${stage} movement-like errors keep notification fallback`,()=>withMovementInputs(async({sheet,errors})=>{
  const error=Object.assign(new Error(`Original movement ${stage} fault`),{code:"movement-input",field:"distance"});if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await sheet._command("move",sheet._moveInput());assert.deepEqual(errors,[error.message]);
}));
for(const failure of ["blank","incomplete","range","step"])test(`speed ${failure} rejects before saving or sending, with current associated focus`,()=>withSpeedInputs(async({sheet,numbers,dom,messages,errors,attributes,notices})=>{
  numbers.speed.value=["blank","incomplete"].includes(failure)?"":failure==="range"?"302.5":"1";numbers.speed.validity={valid:failure==="blank",badInput:failure==="incomplete"};const stages=[];numbers.speed.focus=()=>{dom.activeElement=numbers.speed;stages.push(sheet._lastActionRequest.stage);};await BallisticActorSheet.DEFAULT_OPTIONS.actions.speed.call(sheet);assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.deepEqual(errors,[]);assert.deepEqual(stages,["not-sent"]);assert.equal(attributes.speed.get("aria-invalid"),"true");assert(numbers.speed.getAttribute("aria-describedby").includes(notices.speed.id));assert.equal(notices.speed.textContent,sheet._lastActionRequest.error);
}));
test("speed incomplete intent survives replacement and unrelated actions until genuine correction",()=>withSpeedInputs(async({sheet,numbers,edit,messages,notices})=>{
  numbers.speed.value="";numbers.speed.validity={valid:false,badInput:true};edit("speed");numbers.speed.validity={valid:true,badInput:false};await sheet._onRender({},{});await sheet._command("speed");const error=notices.speed.textContent;assert.match(error,/previous entry was incomplete/);assert.equal(messages.size,0);edit("targetType");assert.equal(notices.speed.textContent,error);await sheet._command("hazard",{difficulty:1});assert.equal(messages.size,1);assert(sheet._attackBadInputs.has("speed"));assert.equal(notices.speed.textContent,error);numbers.speed.value="0";edit("speed");assert(!sheet._attackBadInputs.has("speed"));assert.equal(notices.speed.textContent,"");await BallisticActorSheet.DEFAULT_OPTIONS.actions.speed.call(sheet);assert.equal([...messages.values()].at(-1).command.payload.speed,0);
}));
for(const value of ["0","2.5","-2.5","300","-300"])test(`explicit speed ${value} passes UI admission literally`,()=>withSpeedInputs(async({sheet,numbers,messages})=>{
  numbers.speed.value=value;await BallisticActorSheet.DEFAULT_OPTIONS.actions.speed.call(sheet);assert.equal(messages.size,1);assert.equal([...messages.values()][0].command.payload.speed,Number(value));
}));
test("speed validation leaves unrelated numeric errors/latches untouched and does not gate close",()=>withSpeedInputs(async({sheet,numbers,edit,notices})=>{
  numbers.grenadeX.value="";numbers.grenadeX.validity={valid:false,badInput:true};edit("grenadeX");await sheet._command("throwGrenade");const error=notices.grenadeX.textContent;await sheet._command("speed",{speed:0});assert(sheet._attackBadInputs.has("grenadeX"));assert.equal(notices.grenadeX.textContent,error);numbers.speed.value="";await sheet._command("speed");await sheet.close();assert.equal(sheet.rendered,false);assert(sheet.events.includes("saved"));
}));
test("a held render projects the speed and preserves input/Tab change alongside sibling drafts",()=>withSpeedInputs(async({sheet,numbers,edit,messages})=>{
  numbers.speed.value="12.5";edit("speed");numbers.modifier.value="0.5";edit("modifier");numbers.speed.value="0";numbers.modifier.value="0";let release;sheet.waitForRender=new Promise(resolve=>release=resolve);const rendering=sheet._onRender({},{});assert.equal(numbers.speed.value,"12.5");numbers.speed.value="15";edit("speed");sheet._onChangeForm({}, {target:numbers.speed});await BallisticActorSheet.DEFAULT_OPTIONS.actions.speed.call(sheet);release();await rendering;assert.equal([...messages.values()][0].command.payload.speed,15);assert.equal(numbers.speed.value,"15");assert.equal(numbers.modifier.value,"0.5");assert(!sheet.events.includes("autosave"));
}));
for(const loss of ["closed","disconnected","unassociated","disabled","ownership","rules"])test(`speed ${loss} presentation retains notification fallback`,()=>withSpeedInputs(async({sheet,numbers,attributes,errors})=>{
  numbers.speed.value="";const refresh=sheet._refreshActionFeedback.bind(sheet);sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.stage!=="not-sent")return;if(loss==="closed")sheet.rendered=false;if(loss==="disconnected")numbers.speed.isConnected=false;if(loss==="unassociated")attributes.speed.set("aria-describedby","other");if(loss==="disabled")numbers.speed.disabled=true;if(loss==="ownership")sheet.document.testUserPermission=()=>false;if(loss==="rules")sheet.document.system.rules=null;};await sheet._command("speed");assert.deepEqual(errors,[sheet._lastActionRequest.error]);
}));
for(const stage of ["save","create"])test(`foreign ${stage} speed-like error retains notification`,()=>withSpeedInputs(async({sheet,errors})=>{
  const error=Object.assign(new Error(`Original speed ${stage} error`),{code:"speed-input",field:"speed"});if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await sheet._command("speed",{speed:0});assert.deepEqual(errors,[error.message]);
}));
test("current local error scrolling reveals the notice then preserves the focused field",()=>withSpeedInputs(async({sheet,numbers,notices,dom,errors})=>{
  const calls=[];numbers.speed.value="";numbers.speed.scrollIntoView=options=>calls.push(["field",options]);notices.speed.scrollIntoView=options=>calls.push(["notice",options]);await sheet._command("speed");assert.deepEqual(calls,[["field",{block:"nearest"}],["notice",{block:"nearest"}],["field",{block:"nearest"}]]);assert.equal(dom.activeElement,numbers.speed);assert.deepEqual(errors,[]);
}));
test("a local explanation scroll failure keeps notification fallback",()=>withSpeedInputs(async({sheet,numbers,notices,errors})=>{
  numbers.speed.value="";notices.speed.scrollIntoView=()=>{throw new Error("Original notice scroll failure");};await sheet._command("speed");assert.deepEqual(errors,[sheet._lastActionRequest.error]);
}));
for(const key of ["grenadeX","grenadeY","grenadeModifier","grenadeDelay"])for(const failure of ["blank","incomplete","native-invalid"]){
  if(key==="grenadeModifier"&&failure==="blank")continue;
  test(`${key} ${failure} rejects before a named save or request with associated current feedback`,()=>withGrenadeInputs(async({sheet,numbers,notices,attributes,dom,messages,errors})=>{
    const input=numbers[key];input.value=failure==="native-invalid"?"-1":"";input.validity={valid:failure==="blank",badInput:failure==="incomplete"};
    await sheet._command(key==="grenadeDelay"?"setGrenadeTimer":"throwGrenade",{});assert.equal(messages.size,0);assert.deepEqual(sheet.events,[]);assert.equal(dom.activeElement,input);assert.equal(attributes[key].get("aria-invalid"),"true");assert(input.getAttribute("aria-describedby").includes(notices[key].id));assert.equal(notices[key].textContent,sheet._lastActionRequest.error);assert.equal(sheet._lastActionRequest.stage,"not-sent");assert.deepEqual(errors,[]);
  }));
}
for(const key of ["grenadeX","grenadeY","grenadeModifier","grenadeDelay"])test(`${key} incomplete intent survives replacement until a real correction`,()=>withGrenadeInputs(async({sheet,numbers,edit,messages})=>{
  const input=numbers[key];input.value="";input.validity={valid:false,badInput:true};edit(key);input.validity={valid:true,badInput:false};await sheet._onRender({},{});await sheet._command(key==="grenadeDelay"?"setGrenadeTimer":"throwGrenade",{});assert.equal(messages.size,0);assert.match(sheet._lastActionRequest.error,/previous entry was incomplete/);assert(sheet._attackBadInputs.has(key));input.value=key==="grenadeDelay"?"1":"0";edit(key);assert.equal(sheet._attackBadInputs.has(key),false);await sheet._command(key==="grenadeDelay"?"setGrenadeTimer":"throwGrenade",{});assert.equal(messages.size,1);
}));
test("Throw ignores invalid/incomplete timer state and keeps its unrelated error",()=>withGrenadeInputs(async({sheet,numbers,edit,messages,notices})=>{
  numbers.grenadeDelay.value="";numbers.grenadeDelay.validity={valid:false,badInput:true};edit("grenadeDelay");await sheet._command("setGrenadeTimer");const timerError=notices.grenadeDelay.textContent;assert(timerError);await BallisticActorSheet.DEFAULT_OPTIONS.actions.throwGrenade.call(sheet,null,{dataset:{itemId:"original-grenade"}});assert.equal(messages.size,1);assert(sheet._attackBadInputs.has("grenadeDelay"));assert.equal(notices.grenadeDelay.textContent,timerError);assert.equal([...messages.values()][0].command.payload.delay,undefined);
}));
test("Set timer ignores invalid/incomplete coordinates/modifier and preserves their independent state",()=>withGrenadeInputs(async({sheet,numbers,edit,messages,notices})=>{
  for(const key of ["grenadeX","grenadeY","grenadeModifier"]){numbers[key].value="";numbers[key].validity={valid:false,badInput:true};edit(key);}await sheet._command("throwGrenade");const error=notices.grenadeX.textContent;numbers.grenadeDelay.value="5";await BallisticActorSheet.DEFAULT_OPTIONS.actions.setGrenadeTimer.call(sheet,null,{dataset:{itemId:"original-grenade"}});assert.equal(messages.size,1);assert.equal([...messages.values()][0].command.payload.delay,5);assert.equal(notices.grenadeX.textContent,error);for(const key of ["grenadeX","grenadeY","grenadeModifier"])assert(sheet._attackBadInputs.has(key));
}));
test("personal/vehicle targeting changes cannot clear unrelated grenade errors or latches",()=>withGrenadeInputs(async({sheet,numbers,edit,notices})=>{
  numbers.grenadeModifier.value="";numbers.grenadeModifier.validity={valid:false,badInput:true};edit("grenadeModifier");await sheet._command("throwGrenade");const error=notices.grenadeModifier.textContent;for(const key of ["targetType","personalTarget"])edit(key);assert.doesNotThrow(()=>sheet._validateAttackInputs("personalAttack",{targetType:"body"}));assert.doesNotThrow(()=>sheet._validateAttackInputs("attack",{targetType:"body"}));assert.equal(notices.grenadeModifier.textContent,error);assert(sheet._attackBadInputs.has("grenadeModifier"));
}));
test("grenade payloads retain explicit zero/fractions and deliberate blank modifier zero",()=>withGrenadeInputs(async({sheet,numbers,messages})=>{
  numbers.grenadeX.value="0";numbers.grenadeY.value="0.125";numbers.grenadeModifier.value="";await BallisticActorSheet.DEFAULT_OPTIONS.actions.throwGrenade.call(sheet,null,{dataset:{itemId:"original-grenade"}});const payload=[...messages.values()][0].command.payload;assert.equal(payload.x,0);assert.equal(payload.y,.125);assert.equal(payload.modifier,0);numbers.grenadeModifier.value="-0.5";await BallisticActorSheet.DEFAULT_OPTIONS.actions.throwGrenade.call(sheet,null,{dataset:{itemId:"original-grenade"}});assert.equal([...messages.values()][1].command.payload.modifier,-.5);
}));
test("invalid timer input opens nested setup disclosures and focuses only after rejection feedback",()=>withGrenadeInputs(async({sheet,numbers,dom,messages,errors})=>{
  const outer={tagName:"DETAILS",open:false,parentElement:sheet.element,querySelector:()=>({textContent:"Outer timer setup"})},inner={tagName:"DETAILS",open:false,parentElement:outer,querySelector:()=>({textContent:"Inner timer setup"})},stages=[];numbers.grenadeDelay.parentElement=inner;numbers.grenadeDelay.value="";numbers.grenadeDelay.getClientRects=()=>inner.open&&outer.open?[{}]:[];numbers.grenadeDelay.focus=()=>{assert(outer.open&&inner.open);stages.push(sheet._lastActionRequest.stage);dom.activeElement=numbers.grenadeDelay;};await sheet._command("setGrenadeTimer");assert.deepEqual(stages,["not-sent"]);assert.equal(sheet._detailsState.get("Outer timer setup"),true);assert.equal(sheet._detailsState.get("Inner timer setup"),true);assert.equal(messages.size,0);assert.deepEqual(errors,[]);assert.deepEqual(sheet.events,[]);
}));
test("a replacement grenade control receives focus instead of the removed validation input",()=>withGrenadeInputs(async({sheet,numbers,dom,errors})=>{
  const old=numbers.grenadeX;old.value="";const refresh=sheet._refreshActionFeedback.bind(sheet);let replacement;sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.stage!=="not-sent")return;replacement=Object.assign(new EventTarget(),old,{isConnected:true});replacement.focus=()=>{dom.activeElement=replacement;};old.isConnected=false;numbers.grenadeX=replacement;};await sheet._command("throwGrenade");assert.equal(dom.activeElement,replacement);assert.deepEqual(errors,[]);
}));
for(const failure of ["closed","disconnected input","disconnected notice","missing notice","unassociated","hidden","disabled","ownership","rules"])test(`${failure} grenade error presentation retains notification fallback`,()=>withGrenadeInputs(async({sheet,numbers,notices,attributes,messages,errors})=>{
  numbers.grenadeX.value="";const refresh=sheet._refreshActionFeedback.bind(sheet);sheet._refreshActionFeedback=()=>{refresh();if(sheet._lastActionRequest?.stage!=="not-sent")return;
    if(failure==="closed")sheet.rendered=false;if(failure==="disconnected input")numbers.grenadeX.isConnected=false;if(failure==="disconnected notice")notices.grenadeX.isConnected=false;if(failure==="missing notice")delete notices.grenadeX;if(failure==="unassociated")attributes.grenadeX.set("aria-describedby","other-notice");if(failure==="hidden")numbers.grenadeX.hidden=true;if(failure==="disabled")numbers.grenadeX.disabled=true;if(failure==="ownership")sheet.document.testUserPermission=()=>false;if(failure==="rules")sheet.document.system.rules={schemaVersion:99};};await sheet._command("throwGrenade");assert.equal(messages.size,0);assert.equal(errors.length,1);assert.equal(errors[0],sheet._lastActionRequest.error);
}));
for(const stage of ["save","create"])test(`foreign ${stage} grenade-like errors retain notification fallback`,()=>withGrenadeInputs(async({sheet,errors})=>{
  const error=Object.assign(new Error(`Original grenade ${stage} fault`),{code:"grenade-input",field:"grenadeX"});if(stage==="save")sheet.submit=async()=>{throw error;};else ChatMessage.create=async()=>{throw error;};await sheet._command("throwGrenade");assert.deepEqual(errors,[error.message]);assert.equal(sheet._lastActionRequest.stage,stage==="save"?"not-sent":"unconfirmed");
}));
test("an older held source rejection cannot overwrite or refocus the newer request",()=>withSourceEnvironment(async({errors,requests})=>{
  const {sheet,a,b,dom}=sourceFixture();a.controlled=true;await sheet._onRender({},{});let release,calls=0;const gate=new Promise(resolve=>{release=resolve;});sheet.submit=async()=>{if(++calls===1)await gate;};const older=sheet._command("move");await Promise.resolve();sheet._sourceChoice=b.document.uuid;await sheet._command("move");const newer=sheet._lastActionRequest,focus={other:true};dom.activeElement=focus;release();await older;assert.equal(requests.length,1);assert.equal(sheet._lastActionRequest,newer);assert.equal(sheet._sourceError,undefined);assert.equal(dom.activeElement,focus);assert.equal(errors.length,1);assert.match(errors[0],/source counter changed/);
}));
test("cached grenade choices and disclosures are projected before early actions and change events",()=>withGrenadeInputs(async({sheet,numbers,edit,messages})=>{
  for(const [key,value]of Object.entries({grenadeX:"2",grenadeY:"3",grenadeModifier:"0.5",grenadeDelay:"4"})){numbers[key].value=value;edit(key);}
  const details=Object.assign(new EventTarget(),{open:false,querySelector:()=>({textContent:"Original grenade setup"})}),query=sheet.element.querySelectorAll;sheet.element.querySelectorAll=selector=>selector==="details"?[details]:query(selector);sheet._detailsState=new Map([["Original grenade setup",true]]);
  for(const key of ["grenadeX","grenadeY","grenadeModifier"])numbers[key].value="0";numbers.grenadeDelay.value="1";let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});
  assert.deepEqual([numbers.grenadeX.value,numbers.grenadeY.value,numbers.grenadeModifier.value,numbers.grenadeDelay.value],["2","3","0.5","4"]);assert.equal(details.open,true);
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.throwGrenade.call(sheet,null,{dataset:{itemId:"original-grenade"}});let payload=[...messages.values()][0].command.payload;assert.deepEqual([payload.x,payload.y,payload.modifier],[2,3,.5]);numbers.grenadeX.value="2.5";edit("grenadeX");sheet._onChangeForm({}, {target:numbers.grenadeX});
  await BallisticActorSheet.DEFAULT_OPTIONS.actions.setGrenadeTimer.call(sheet,null,{dataset:{itemId:"original-grenade"}});assert.equal([...messages.values()][1].command.payload.delay,4);release();await rendering;assert.deepEqual([numbers.grenadeX.value,numbers.grenadeY.value,numbers.grenadeModifier.value,numbers.grenadeDelay.value],["2.5","3","0.5","4"]);assert.equal(details.open,true);assert(!sheet.events.includes("autosave"));
}));
test("genuine generic action input and disclosure changes during held rendering survive",async()=>{
  const {sheet,input,details}=renderFixture();await sheet._onRender({},{});input.value="2";input.dispatchEvent(new Event("input"));details.open=true;details.dispatchEvent(new Event("toggle"));input.value="0.25";details.open=false;let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.value,"2");assert.equal(details.open,true);input.value="3";input.dispatchEvent(new Event("input"));details.open=false;details.dispatchEvent(new Event("toggle"));release();await rendering;assert.equal(input.value,"3");assert.equal(sheet._controlValues.get("distance"),"3");assert.equal(details.open,false);
});
for(const loss of ["disabled","owner","rules","editability"])test(`late ${loss} loss restores the replacement SELECT's rendered value without deleting its draft`,()=>withGrenadeInputs(async({sheet,numbers})=>{
  const input=numbers.grenadeDelay;Object.assign(input,{tagName:"SELECT",type:"select-one",value:"1",options:[{value:"1"},{value:"4"}]});sheet._controlValues=new Map([["grenadeDelay","4"]]);let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.value,"4");if(loss==="disabled")input.disabled=true;if(loss==="owner")sheet.document.testUserPermission=()=>false;if(loss==="rules")sheet.document.system.rules=null;if(loss==="editability")sheet.isEditable=false;sheet._rememberControls();release();await rendering;assert.equal(input.value,"1");assert.equal(sheet._controlValues.get("grenadeDelay"),"4");
}));
test("early projection cannot select a cached value absent from replacement options",async()=>{
  const {sheet,input}=renderFixture();Object.assign(input,{tagName:"SELECT",type:"select-one",value:"saved",options:[{value:"saved"}]});sheet._controlValues=new Map([["distance","removed"]]);let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.value,"saved");release();await rendering;assert.equal(input.value,"saved");
});
for(const edit of ["typing","selection only"])test(`unnamed text ${edit} during held rendering keeps the current range`,async()=>{
  const {sheet,input}=renderFixture(),dom={activeElement:input};let value="fresh markup";Object.assign(input,{dataset:{input:"equipmentSearch"},type:"text",id:"early-equipment-search",selectionStart:0,selectionEnd:0,setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}});Object.defineProperty(input,"value",{get:()=>value,set:next=>{value=String(next);input.selectionStart=input.selectionEnd=value.length;}});sheet.element.ownerDocument=dom;sheet.element.querySelector=selector=>selector==="#early-equipment-search"?input:null;sheet._controlValues=new Map([["equipmentSearch","Cached query"]]);sheet._recordSelection={selector:"#early-equipment-search",start:2,end:6,direction:"backward"};let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(input.value,"Cached query");assert.deepEqual([input.selectionStart,input.selectionEnd,input.selectionDirection],[2,6,"backward"]);assert.equal(sheet._recordSelection,null);
  if(edit==="typing"){input.value="Cached changed query";input.dispatchEvent(new Event("input"));input.setSelectionRange(8,8,"none");}else input.setSelectionRange(4,9,"forward");const expected=[input.value,input.selectionStart,input.selectionEnd,input.selectionDirection];release();await rendering;assert.deepEqual([input.value,input.selectionStart,input.selectionEnd,input.selectionDirection],expected);
});
for(const userFocus of [false,true,"same"])test(`deferred unnamed selection ${userFocus?"yields to newer focus "+userFocus:"restores after late BODY focus recovery"}`,async()=>{
  const {sheet,input,details}=renderFixture(),body={isConnected:true},dom={body,activeElement:body};let value="fresh";Object.assign(input,{dataset:{input:"equipmentSearch"},type:"text",id:"late-equipment-search",isConnected:true,parentElement:details,selectionStart:0,selectionEnd:0,focus(){dom.activeElement=input;},setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}});details.parentElement=sheet.element;Object.defineProperty(input,"value",{get:()=>value,set:next=>{value=String(next);input.selectionStart=input.selectionEnd=value.length;}});sheet.element.ownerDocument=dom;sheet.element.querySelector=selector=>selector==="#late-equipment-search"?input:null;sheet._controlValues=new Map([["equipmentSearch","Cached query"]]);sheet._detailsState=new Map([["Movement",true]]);sheet._recordSelection={selector:"#late-equipment-search",start:2,end:6,direction:"backward"};sheet._recordFocus={selector:"#late-equipment-search",expected:body};let release;sheet.waitForRender=new Promise(resolve=>{release=resolve;});const rendering=sheet._onRender({},{});assert.equal(details.open,true);assert(sheet._recordSelection);const other={isConnected:true};if(userFocus)dom.activeElement=other;if(userFocus==="same"){dom.activeElement=input;input.setSelectionRange(4,9,"forward");}release();await rendering;assert.equal(sheet._recordSelection,null);if(userFocus==="same"){assert.equal(dom.activeElement,input);assert.deepEqual([input.selectionStart,input.selectionEnd,input.selectionDirection],[4,9,"forward"]);}else if(userFocus){assert.equal(dom.activeElement,other);assert.deepEqual([input.selectionStart,input.selectionEnd],[12,12]);}else{assert.equal(dom.activeElement,input);assert.deepEqual([input.selectionStart,input.selectionEnd,input.selectionDirection],[2,6,"backward"]);}
});

test("the collision control maps sideswipe direction and the rammer confirmation to the command payload",()=>{
  const previousUser=game.user;game.user={targets:{first:()=>({document:{uuid:"Scene.s.Token.target"}})}};
  try {
    for(const [direction,opposite]of [["auto","auto"],["same",false],["opposite",true],["","auto"]]) for(const checked of [false,true]) {
      const values={collision:"auto",collisionSideA:"auto",collisionSideB:"left",collisionDirection:direction},boxes={collisionRammerConfirmed:{checked}};
      const sheet=new BallisticActorSheet(),calls=[];sheet._controlValues=new Map([["collisionRammerConfirmed",checked]]);
      sheet.element={querySelector:selector=>{const key=/data-input="([^"]+)"/.exec(selector)?.[1];return boxes[key]??(key in values?{value:values[key]}:null);}};
      sheet._command=(...args)=>calls.push(args);
      sheet.constructor.DEFAULT_OPTIONS.actions.collision.call(sheet);
      // No new-impact override exists; the rammer confirmation applies to one submission.
      assert.deepEqual(calls,[["collision",{targetUuid:"Scene.s.Token.target",type:"auto",sideA:"auto",sideB:"left",opposite,rammerConfirmed:checked}]]);
      assert.equal(boxes.collisionRammerConfirmed.checked,false);assert.equal(sheet._controlValues.get("collisionRammerConfirmed"),false,"a cached render cannot re-tick it");
      assert.equal(typeof calls[0][1].opposite==="boolean",direction==="same"||direction==="opposite");
    }
  } finally {game.user=previousUser;}
});

test("the collision preview shows the command's plan or refusal for the current selection and follows its changes",async()=>{
  const {collisionPreview}=await import("../module/services/gameplay.mjs");
  const previousUser=game.user;game.user={...previousUser,targets:{first:()=>({document:{uuid:"Scene.s.Token.target"}})}};
  try {
    const values={collision:"t-bone",collisionSideA:"front",collisionSideB:"left",collisionDirection:"same"},box={checked:true},preview={textContent:""},listeners=[];
    const group={addEventListener:(type,listener,options)=>listeners.push([type,listener,options])};
    const sheet=new BallisticActorSheet();sheet.document={name:"Preview car",type:"vehicle",uuid:"Actor.preview",items:{contents:[]},system:{speed:0}};sheet._tokenUuid=()=>"Scene.s.Token.source";
    sheet.element={querySelector:selector=>selector==="[data-collision-preview]"?preview:selector==="[data-collision-group]"?group:selector==='[data-input="collisionRammerConfirmed"]'?box:(key=>key in values?{value:values[key]}:null)(/data-input="([^"]+)"/.exec(selector)?.[1])};
    assert.deepEqual(sheet._collisionSelection(),{targetUuid:"Scene.s.Token.target",type:"t-bone",sideA:"front",sideB:"left",opposite:false});
    const signal=new AbortController().signal;sheet._bindCollisionPreview({signal});
    const expected=()=>collisionPreview(sheet.document,{tokenUuid:"Scene.s.Token.source",...sheet._collisionSelection(),rammerConfirmed:box.checked}).text;
    assert.ok(preview.textContent);assert.equal(preview.textContent,expected());
    // A change anywhere in the collision group refreshes it; previewing never ticks the rammer box off.
    assert.deepEqual(listeners.map(([type,,options])=>[type,options.signal]),[["change",signal]]);
    preview.textContent="stale";values.collisionDirection="opposite";listeners[0][1]();
    assert.equal(preview.textContent,expected());assert.equal(box.checked,true);
    // Target, source and counter changes reach it through the scene refreshes; resolving clears the rammer box and refreshes it even if refused.
    const refreshed=[];sheet._refreshCollisionPreview=()=>refreshed.push(box.checked);
    sheet.element.querySelector=(base=>selector=>selector==="[data-scene-target]"||selector==="[data-scene-source]"?null:base(selector))(sheet.element.querySelector);
    for(const method of ["_refreshSceneTargets","_refreshSceneSources"]){const body=BallisticActorSheet.prototype[method].toString();assert.match(body,/this\._refreshCollisionPreview\(\);\s*\}$/,`${method} refreshes the preview`);}
    sheet._controlValues=new Map();sheet._command=async()=>{throw new Error("refused");};
    await assert.rejects(sheet.constructor.DEFAULT_OPTIONS.actions.collision.call(sheet),/refused/);
    assert.deepEqual(refreshed,[false],"refreshed once, after the rammer box was cleared");
  } finally {game.user=previousUser;}
});

test("a planned collision is drawn on the canvas while the GM panel is open and removed when it closes or the sheet closes",async()=>{
  const {clearCollisionOverlay}=await import("../module/sheets/collision-overlay.mjs");
  const previous={canvas:globalThis.canvas,PIXI:globalThis.PIXI,Hooks:globalThis.Hooks,user:game.user};game.user={targets:{first:()=>undefined}};
  const graphics=[],controls={children:[],addChild(child){child.parent=this;this.children.push(child);}};
  globalThis.PIXI={Graphics:class{constructor(){this.destroyed=false;this.children=[];graphics.push(this);}lineStyle(){}moveTo(){}lineTo(){}beginFill(){}drawCircle(){}endFill(){}addChild(child){this.children.push(child);}destroy(){this.destroyed=true;controls.children.splice(controls.children.indexOf(this),1);this.parent=null;}},Text:class{constructor(text){this.text=text;this.position={set(){}};}}};
  globalThis.canvas={ready:true,scene:{id:"s"},controls};globalThis.Hooks={on:()=>0,off(){}};
  try {
    const overlay={sceneId:"s",faces:[{vehicle:"A",side:"front",closed:false,points:[{x:0,y:0},{x:50,y:0}]},{vehicle:"B",side:"right",closed:false,points:[{x:0,y:0},{x:50,y:0}]}],contact:{x:25,y:0},label:"t-bone"};
    const details={open:true,listeners:[],addEventListener(type,listener){this.listeners.push([type,listener]);}},preview={textContent:"",closest:selector=>selector==="details"?details:null};
    const group={closest:selector=>selector==="details"?details:null,addEventListener(){}};
    const sheet=new BallisticActorSheet();sheet.document={name:"Preview car",type:"vehicle",uuid:"Actor.preview"};sheet._tokenUuid=()=>"Scene.s.Token.source";
    let plan={ready:true,text:"Planned t-bone.",overlay};sheet._collisionPreview=()=>plan;
    sheet.element={querySelector:selector=>selector==="[data-collision-preview]"?preview:selector==="[data-collision-group]"?group:null,querySelectorAll:()=>[]};
    sheet._bindCollisionPreview({});
    assert.equal(preview.textContent,"Planned t-bone.");assert.equal(controls.children.length,1,"drawn while the panel is open");
    assert.deepEqual(details.listeners.map(([type])=>type),["toggle"]);
    // Closing the panel removes it; opening it again draws it.
    details.open=false;details.listeners[0][1]();assert.equal(controls.children.length,0);
    details.open=true;details.listeners[0][1]();assert.equal(controls.children.length,1);
    // A refusal (the selection or target changed) removes it.
    plan={ready:false,text:"Position the counters at actual contact."};sheet._refreshCollisionPreview();assert.equal(controls.children.length,0);
    plan={ready:true,text:"Planned t-bone.",overlay};sheet._refreshCollisionPreview();assert.equal(controls.children.length,1);
    // Closing the sheet removes it.
    sheet.isEditable=false;await sheet.close();assert.equal(controls.children.length,0);assert.ok(graphics.every(graphic=>graphic.destroyed));
  } finally {clearCollisionOverlay();globalThis.canvas=previous.canvas;globalThis.PIXI=previous.PIXI;globalThis.Hooks=previous.Hooks;game.user=previous.user;}
});

test("the fixed-obstacle control maps its inputs and explains an unavailable obstacle with the command's refusal",async()=>{
  const {NO_FIXED_OBSTACLE,SIDESWIPE_SIDE_REQUIRED,STATIONARY_VEHICLE}=await import("../module/rules/fixed-obstacle-collision.mjs");
  for(const [values,expected]of [
    // The obstacle's DM is on its Region; the sheet sends none.
    [{obstacleRegion:"r1",obstacleType:"head-on",obstacleSide:"auto"},{regionId:"r1",type:"head-on",side:"auto"}],
    [{obstacleRegion:"r1",obstacleType:"sideswipe",obstacleSide:"left"},{regionId:"r1",type:"sideswipe",side:"left"}]
  ]) {
    const sheet=new BallisticActorSheet(),calls=[];
    sheet.element={querySelector:selector=>{const key=/data-input="([^"]+)"/.exec(selector)?.[1];return key in values?{value:values[key]}:null;}};
    sheet._command=(...args)=>calls.push(args);
    sheet.constructor.DEFAULT_OPTIONS.actions.obstacleCollision.call(sheet);
    assert.deepEqual(calls,[["obstacleCollision",expected]]);
  }
  const sheet=new BallisticActorSheet();sheet.id="sheet";
  const scene={regions:{contents:[]}},counter={parent:scene,toObject:()=>({elevation:0})};
  sheet.document={system:{speed:0},items:{contents:[]}};
  const previous=foundry.utils.fromUuidSync;foundry.utils.fromUuidSync=()=>counter;
  try {
    sheet._tokenUuid=()=>undefined;
    assert.match(sheet._fixedObstacleView().status,/Choose your counter on this scene/);
    sheet._tokenUuid=()=>"Scene.s.Token.t";
    let view=sheet._fixedObstacleView();
    assert.deepEqual([view.available,view.options,view.status],[false,[],NO_FIXED_OBSTACLE],"the command's exact refusal");
    assert.deepEqual(view.notes,["Head-on: the obstacle's damage modifier (DM) is the one set on its Region, 1 unless the GM set another; it sets the vehicle's Temporary Speed if the obstacle is destroyed.",`Sideswipe: ${SIDESWIPE_SIDE_REQUIRED}`,STATIONARY_VEHICLE]);
    const region={id:"r1",name:"Tree",toObject:()=>({name:"Tree",shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20}}}}),includedInLevel:()=>true};
    scene.regions.contents.push(region);sheet.document.system.speed=30;
    view=sheet._fixedObstacleView();
    assert.deepEqual([view.available,view.options,view.notes.length],[true,[{value:"r1",label:"Tree (20 DP)"}],2]);
  } finally {foundry.utils.fromUuidSync=previous;}
});

test("choosing a source counter refreshes the fixed-obstacle controls without a render",async()=>{
  const {NO_FIXED_OBSTACLE}=await import("../module/rules/fixed-obstacle-collision.mjs");
  const dom={activeElement:null,createElement:tag=>({tag,value:"",textContent:""})};
  const node=(extra={})=>({ownerDocument:dom,disabled:false,value:"",textContent:"",children:[],replaceChildren(...children){this.children=children;},setAttribute(){},removeAttribute(){},focus(){},...extra});
  let listener;
  const source=node({addEventListener:(type,handler)=>{if(type==="change")listener=handler;}}),sourceStatus=node();
  let obstacleChange;const obstacle=node({addEventListener:(type,handler)=>{if(type==="change")obstacleChange=handler;}}),button=node({disabled:true}),status=node({textContent:NO_FIXED_OBSTACLE}),help=node();
  const group=node({querySelector:selector=>selector==='[data-input="obstacleRegion"]'?obstacle:selector==='[data-action="obstacleCollision"]'?button:selector==="[data-obstacle-status]"?status:selector==="[data-obstacle-help]"?help:null});
  const sheet=new BallisticActorSheet();sheet.id="sheet";sheet._sceneSourceHooks=[];
  sheet.element={querySelector:selector=>selector==="[data-scene-source]"?source:selector==="[data-scene-source-status]"?sourceStatus:selector==="[data-obstacle-group]"?group:selector==='[data-obstacle-group] [data-input="obstacleRegion"]'?obstacle:null};
  const region={id:"r1",name:"Tree",toObject:()=>({name:"Tree",shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20}}}}),includedInLevel:()=>true};
  const counter={parent:{id:"home",regions:{contents:[region]}},toObject:()=>({elevation:0})};
  sheet.document={uuid:"Actor.a",system:{speed:30},items:{contents:[]}};
  let chosen;sheet._tokenUuid=()=>chosen;sheet._controlValues=new Map([["obstacleRegion","r1"]]);
  sheet._sourcePresentation=()=>({options:[],value:chosen??"",uuid:chosen,disabled:false,status:"",invalid:false});
  sheet._sceneSourceState=()=>({});sheet._refreshMovementPreview=()=>{};
  const previous=foundry.utils.fromUuidSync;foundry.utils.fromUuidSync=()=>counter;
  try {
    sheet._bindSceneSources({});
    assert.equal(button.disabled,true,"no unique source counter yet");assert.match(status.textContent,/Choose your counter/);
    chosen="Scene.s.Token.t";source.value=chosen;
    listener();
    assert.equal(button.disabled,false);assert.equal(obstacle.disabled,false);
    assert.deepEqual(obstacle.children.map(option=>[option.value,option.textContent]),[["","Choose an obstacle"],["r1","Tree (20 DP)"]]);
    assert.equal(obstacle.value,"","no obstacle is chosen for the GM");
    assert.equal(status.textContent,"1 fixed obstacle on this counter's scene and level. Choose a fixed-obstacle Region on this counter's scene and level.");assert.equal(help.children.length,2);
    // A chosen obstacle that disappears is not replaced by another one.
    obstacle.value="r1";obstacleChange();
    obstacle.value="";obstacleChange();
    obstacle.value="r1";obstacleChange();
    assert.equal(status.textContent,"1 fixed obstacle on this counter's scene and level.","choosing an obstacle updates the status");
    const bush={...region,id:"r2",toObject:()=>({name:"Bush",shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:5}}}})};
    counter.parent.regions.contents.splice(0,1,bush);sheet._refreshFixedObstacles();
    assert.equal(obstacle.value,"");assert.deepEqual(obstacle.children.map(option=>option.value),["","r2"]);
    assert.equal(status.textContent,"The chosen obstacle is no longer available. 1 fixed obstacle on this counter's scene and level. Choose a fixed-obstacle Region on this counter's scene and level.");
    obstacle.value="r2";obstacleChange();assert.equal(status.textContent,"1 fixed obstacle on this counter's scene and level.","the lost-selection warning clears");
    // The same Region id on another scene is another obstacle: the choice clears.
    const otherScene={id:"other",regions:{contents:[{...region,id:"r2"}]}},home=counter.parent;
    counter.parent=otherScene;sheet._refreshFixedObstacles();
    assert.equal(obstacle.value,"");
    counter.parent=home;obstacle.value="r2";obstacleChange();
    // An emptied list resets the warning before a new obstacle appears, and
    // focus on the now-disabled select moves to the explaining status.
    // A browser blurs a control as it is disabled; the stub does the same.
    status.focus=function(){dom.activeElement=this;};dom.activeElement=obstacle;
    let disabled=false;Object.defineProperty(obstacle,"disabled",{get:()=>disabled,set:value=>{disabled=value;if(value&&dom.activeElement===obstacle)dom.activeElement=null;},configurable:true});
    counter.parent.regions.contents.splice(0,1);sheet._refreshFixedObstacles();assert.equal(button.disabled,true);
    assert.equal(dom.activeElement,status);assert.equal(status.textContent,NO_FIXED_OBSTACLE);
    assert.equal(sheet._controlValues.get("obstacleRegion"),"","the cached choice is cleared");
    counter.parent.regions.contents.push({...region,id:"r3"});sheet._refreshFixedObstacles();
    assert.equal(status.textContent,"1 fixed obstacle on this counter's scene and level. Choose a fixed-obstacle Region on this counter's scene and level.");
  } finally {foundry.utils.fromUuidSync=previous;}
});

test("choosing a source counter refreshes the ditch-fall controls without a render, and the command sends the chosen ditch",async()=>{
  const {NO_DITCH}=await import("../module/rules/fixed-obstacle-collision.mjs");
  const dom={activeElement:null,createElement:tag=>({tag,value:"",textContent:""})};
  const node=(extra={})=>({ownerDocument:dom,disabled:false,value:"",textContent:"",children:[],replaceChildren(...children){this.children=children;},setAttribute(){},removeAttribute(){},focus(){},...extra});
  let listener,ditchChange;
  const source=node({addEventListener:(type,handler)=>{if(type==="change")listener=handler;}}),sourceStatus=node();
  const ditch=node({addEventListener:(type,handler)=>{if(type==="change")ditchChange=handler;}}),button=node({disabled:true}),status=node({textContent:NO_DITCH}),help=node();
  const group=node({querySelector:selector=>({'[data-input="ditchRegion"]':ditch,'[data-action="ditchFall"]':button,"[data-ditch-status]":status,"[data-ditch-help]":help})[selector]??null});
  const sheet=new BallisticActorSheet();sheet.id="sheet";sheet._sceneSourceHooks=[];
  sheet.element={querySelector:selector=>({"[data-scene-source]":source,"[data-scene-source-status]":sourceStatus,"[data-ditch-group]":group,'[data-ditch-group] [data-input="ditchRegion"]':ditch})[selector]??null};
  const shape={type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false};
  const trench={id:"d1",name:"Trench",toObject:()=>({name:"Trench",shapes:[shape],flags:{"ballistic-asphalt":{terrain:{kind:"ditch",widthFeet:3}}}}),includedInLevel:()=>true};
  const counter={parent:{id:"home",regions:{contents:[trench]}},toObject:()=>({elevation:0})};
  sheet.document={uuid:"Actor.a",system:{speed:10},items:{contents:[]}};
  let chosen;sheet._tokenUuid=()=>chosen;sheet._controlValues=new Map();
  sheet._sourcePresentation=()=>({options:[],value:chosen??"",uuid:chosen,disabled:false,status:"",invalid:false});
  sheet._sceneSourceState=()=>({});sheet._refreshMovementPreview=()=>{};
  const previous=foundry.utils.fromUuidSync;foundry.utils.fromUuidSync=()=>counter;
  try {
    sheet._bindSceneSources({});
    assert.equal(button.disabled,true,"no unique source counter yet");assert.match(status.textContent,/Choose your counter on this scene to list its ditches/);
    chosen="Scene.home.Token.t";source.value=chosen;listener();
    assert.equal(button.disabled,false);assert.equal(ditch.disabled,false);
    assert.deepEqual(ditch.children.map(option=>[option.value,option.textContent]),[["","Choose a ditch"],["d1","Trench (3 ft)"]]);
    assert.equal(status.textContent,"1 ditch on this counter's scene and level. Choose a ditch Region on this counter's scene and level.");
    ditch.value="d1";ditchChange();assert.equal(status.textContent,"1 ditch on this counter's scene and level.");
    const calls=[];sheet._command=(...args)=>calls.push(args);
    const element=sheet.element;sheet.element={querySelector:selector=>selector==='[data-input="ditchRegion"]'?ditch:element.querySelector(selector)};
    sheet.constructor.DEFAULT_OPTIONS.actions.ditchFall.call(sheet);
    assert.deepEqual(calls,[["ditchFall",{regionId:"d1"}]]);sheet.element=element;
    // A chosen ditch that disappears is not replaced, and the list empties to the refusal.
    counter.parent.regions.contents.splice(0,1);sheet._refreshFixedObstacles();
    assert.equal(ditch.value,"");assert.equal(button.disabled,true);assert.equal(status.textContent,NO_DITCH);
    assert.equal(sheet._controlValues.get("ditchRegion"),"");
  } finally {foundry.utils.fromUuidSync=previous;}
});

test("a full render keeps a valid obstacle choice and its DM",async()=>{
  const dom={activeElement:null,createElement:tag=>({tag,value:"",textContent:""})};
  const node=(extra={})=>({ownerDocument:dom,disabled:false,value:"",textContent:"",children:[],replaceChildren(...children){this.children=children;},addEventListener(){},focus(){},...extra});
  const shape={type:"rectangle",x:0,y:0,width:10,height:10,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false};
  const region={id:"r1",name:"Tree",toObject:()=>({name:"Tree",shapes:[shape],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20}}}}),includedInLevel:()=>true};
  const counter={parent:{id:"home",regions:{contents:[region]}},toObject:()=>({elevation:0})};
  const sheet=new BallisticActorSheet();sheet.id="sheet";sheet.document={uuid:"Actor.a",system:{speed:30},items:{contents:[]}};
  sheet._tokenUuid=()=>"Scene.home.Token.t";sheet._controlValues=new Map();
  const mount=()=>{const parts={obstacle:node(),button:node(),status:node(),help:node()};const group=node({querySelector:selector=>({'[data-input="obstacleRegion"]':parts.obstacle,'[data-action="obstacleCollision"]':parts.button,"[data-obstacle-status]":parts.status,"[data-obstacle-help]":parts.help})[selector]??null});sheet.element={querySelector:selector=>selector==="[data-obstacle-group]"?group:null};return parts;};
  const previous=foundry.utils.fromUuidSync;foundry.utils.fromUuidSync=()=>counter;
  try {
    let parts=mount();sheet._refreshFixedObstacles();
    parts.obstacle.value="r1";sheet._controlValues.set("obstacleRegion","r1");sheet._refreshFixedObstacles();
    // The sheet replaces its DOM; the new controls come up on their defaults.
    parts=mount();sheet._refreshFixedObstacles();
    assert.equal(parts.obstacle.value,"r1");
  } finally {foundry.utils.fromUuidSync=previous;}
});

test("a character sheet names its selected or only counter, and none when several are unselected",()=>{
  const sheet=document=>Object.assign(Object.create(BallisticActorSheet.prototype),{document});
  const choose=document=>sheet(document)._characterCounter();
  const person=(counters,token=null)=>{const document={type:"driver",uuid:"Actor.person",token,getActiveTokens:()=>counters.map(make=>make(document))};return document;};
  const counter=(uuid,controlled=false)=>document=>({uuid,actor:document,object:{controlled}});
  const copy=(uuid,controlled=false)=>()=>({uuid,actor:{uuid:`Scene.s.Token.${uuid}.Actor.person`},object:{controlled}});
  assert.equal(choose(person([counter("only")])),"only");
  assert.equal(choose(person([counter("a"),counter("b",true)])),"b","the selected counter");
  assert.equal(choose(person([counter("a"),counter("b")])),undefined,"several unselected: the command asks for a choice");
  assert.equal(choose(person([counter("a",true),counter("b",true)])),undefined,"several selected: the command asks");
  assert.equal(choose(person([counter("b",true),counter("a",true)])),undefined,"in either order");
  assert.equal(choose(person([])),undefined);
  assert.equal(choose(person([counter("linked"),copy("unlinked")])),"linked","an unlinked copy isn't this character");
  assert.equal(choose(person([counter("linked"),copy("unlinked",true)])),"linked","nor is a selected copy");
  assert.equal(choose(person([counter("a"),counter("b")],{uuid:"own"})),"own","an unlinked character's own counter");
});

test("a character sheet offers obstacles around the counter its commands act through",()=>{
  const sheet=document=>Object.assign(Object.create(BallisticActorSheet.prototype),{document});
  const person=(counters,token=null)=>{const document={type:"driver",uuid:"Actor.person",token,getActiveTokens:()=>counters.map(make=>make(document))};return document;};
  const counter=(uuid,controlled=false)=>document=>({uuid,actor:document,object:{controlled}});
  const copy=(uuid,controlled=false)=>()=>({uuid,actor:{uuid:`Scene.s.Token.${uuid}.Actor.person`},object:{controlled}});
  // A selected unlinked copy is another actor: the linked counter is used, as by the command.
  assert.equal(sheet(person([counter("linked"),copy("unlinked",true)]))._characterToken()?.uuid,"linked");
  assert.equal(sheet(person([counter("a"),counter("b")]))._characterToken(),null);
  const own={uuid:"own"};assert.equal(sheet(person([counter("a")],own))._characterToken(),own);
});

// A strict stand-in for the Handlebars forms the obstacle controls use:
// {{#if}}, {{#unless}} and {{#each}} blocks (each with an optional {{else}})
// and HTML-escaped {{path}} values. Lookup follows Handlebars: a bare path
// reads only the current context (inside #each, the item), and `this`, `../`,
// `@root` and #each's @index/@first/@last reach the rest. Any other mustache,
// and an unclosed, stray or mismatched block, throws.
function renderHandlebars(source,context) {
  const tokens=source.split(/({{[^}]*}})/),path="((?:\\.\\.\\/)*[\\w@.]+)";let at=0;
  const parse=open=>{
    const yes=[],no=[];let current=yes,otherwise=false,match;
    while(at<tokens.length){
      const token=tokens[at++];
      if(!token.startsWith("{{"))current.push(token);
      else if((match=token.match(new RegExp(`^{{#(if|unless|each) ${path}}}$`)))){const [inner,alternative]=parse(match[1]);current.push({kind:match[1],path:match[2],yes:inner,no:alternative});}
      else if((match=token.match(/^{{\/(\w+)}}$/))){if(match[1]!==open)throw new Error(`${token} closes ${open?`{{#${open}}}`:"no block"}`);return [yes,no];}
      else if(token==="{{else}}"){if(!open||otherwise)throw new Error("stray {{else}}");otherwise=true;current=no;}
      else if((match=token.match(new RegExp(`^{{${path}}}$`))))current.push({kind:"value",path:match[1]});
      else throw new Error(`unsupported ${token}`);
    }
    if(open)throw new Error(`unclosed {{#${open}}}`);
    return [yes,no];
  };
  const lookup=(frames,name)=>{
    let depth=frames.length-1,rest=name;
    if(rest==="@root"||rest.startsWith("@root.")){depth=0;rest=rest.slice(6);}
    while(rest.startsWith("../")){depth--;rest=rest.slice(3);}
    if(depth<0)throw new Error(`${name} climbs above the root context`);
    if(rest.startsWith("@"))return frames[depth].data?.[rest.slice(1)];
    const keys=rest===""||rest==="this"?[]:rest.replace(/^this\./,"").split(".");
    return keys.reduce((found,key)=>found?.[key],frames[depth].context);
  };
  const truthy=found=>Array.isArray(found)?found.length>0:Boolean(found);
  const escape=found=>String(found??"").replace(/[&<>"'`=]/g,character=>`&#${character.charCodeAt(0)};`);
  const run=(nodes,frames)=>nodes.map(node=>{
    if(typeof node==="string")return node;
    const found=lookup(frames,node.path);
    if(node.kind==="value")return escape(found);
    if(node.kind!=="each")return truthy(found)===(node.kind==="if")?run(node.yes,frames):run(node.no,frames);
    if(!truthy(found))return run(node.no,frames);
    if(!Array.isArray(found))throw new Error(`{{#each ${node.path}}} needs a list`);
    return found.map((item,index)=>run(node.yes,[...frames,{context:item,data:{index,first:index===0,last:index===found.length-1}}])).join("");
  }).join("");
  return run(parse(null)[0],[{context}]);
}

test("the Handlebars stand-in follows Handlebars lookup and rejects malformed blocks",()=>{
  assert.equal(renderHandlebars(`{{#each list}}[{{name}}|{{../name}}|{{@root.name}}|{{this.name}}|{{@index}}]{{else}}none{{/each}}{{#unless list.length}}empty{{/unless}}`,{name:"Outer",list:[{},{name:"<In>"}]}),"[|Outer|Outer||0][&#60;In&#62;|Outer|Outer|&#60;In&#62;|1]");
  assert.equal(renderHandlebars(`{{#each list}}x{{else}}none{{/each}}`,{list:[]}),"none");
  for(const [source,message] of [["{{#if a}}x{{/each}}",/closes \{\{#if\}\}/],["{{#if a}}x",/unclosed/],["x{{/if}}",/closes no block/],["{{else}}",/stray/],["{{#if a}}{{else}}{{else}}{{/if}}",/stray/],["{{lookup a b}}",/unsupported/],["{{../a}}",/climbs above/]])
    assert.throws(()=>renderHandlebars(source,{a:true}),message);
});

test("the rendered obstacle controls send the selected obstacle and each correction's entry id",async()=>{
  const {obstacleCarryContext}=await import("../module/sheets/obstacle-availability.mjs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const start=template.indexOf("{{#if obstacleCarry}}"),section=template.slice(start,template.indexOf("</details>{{/if}}",start)+17);
  const person={type:"driver",uuid:"Actor.p",system:{onFoot:true,carriedObstacle:{},pedestrian:{pace:"stationary"},health:{value:3,max:3}}};
  const corrections=[{entryId:"s.cancel",name:"Crate",mode:"cancel"},{entryId:"s.adopt",name:"Barrel",mode:"adopt"},{entryId:"s.placed",name:"Cone",mode:"reconcile"}];
  const context=obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices:[{id:"r1",name:"Crate",sceneId:"s"},{id:"r2",name:"Drum",sceneId:"s"}],corrections,gm:true});
  const html=renderHandlebars(section,context);
  assert.deepEqual([...html.matchAll(/<option value="([^"]+)"/g)].map(match=>match[1]),["s/r1","s/r2"]);
  // Choose the second obstacle, then press every rendered button through the sheet's own actions.
  const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{document:person,element:{querySelector:selector=>selector==='[data-input="obstacleRegion"]'?{value:"s/r2"}:null}});
  const sent=[];sheet._command=(action,payload)=>sent.push([action,payload]);
  const press=rendered=>{sent.length=0;for(const [,attributes] of rendered.matchAll(/<button([^>]*)>/g)){
    const action=attributes.match(/data-action="(\w+)"/)[1],entryId=attributes.match(/data-entry-id="([^"]*)"/)?.[1];
    BallisticActorSheet.DEFAULT_OPTIONS.actions[action].call(sheet,null,{dataset:entryId===undefined?{}:{entryId}});
  }return sent;};
  press(html);
  assert.deepEqual(sent,[["pickUpObstacle",{regionId:"r2",sceneId:"s"}],["cancelObstaclePickUp",{entryId:"s.cancel"}],["adoptCarriedObstacle",{entryId:"s.adopt"}],["reconcileObstaclePutDown",{entryId:"s.placed"}]]);
  // A carried obstacle offers Put down, and the GM's release once the carrier can't act or lies prone.
  const carrier={...person,system:{...person.system,health:{value:0,max:3}}},entry={id:"s.held",name:"Crate"};
  assert.deepEqual(press(renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person:carrier,state:{active:false},choices:[],entry,gm:true}))),[["putDownObstacle",undefined],["putDownObstacle",{release:true}]]);
  const prone={...person,system:{...person.system,pedestrian:{...person.system.pedestrian,prone:true}}};
  assert.deepEqual(press(renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person:prone,state:{active:false},choices:[],entry,gm:true}))),[["putDownObstacle",undefined],["putDownObstacle",{release:true}]]);
  assert.deepEqual(press(renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices:[],entry,gm:true}))),[["putDownObstacle",undefined]],"a carrier who can act and stands gets no release");
  // A player's sheet renders no correction buttons.
  const player=renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices:[],corrections,gm:false}));
  assert.doesNotMatch(player,/data-entry-id/);
});

test("two obstacles with one name get distinct labels, matching aria-labels, and their own entry ids",async()=>{
  const {obstacleCarryContext}=await import("../module/sheets/obstacle-availability.mjs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const start=template.indexOf("{{#if obstacleCarry}}"),section=template.slice(start,template.indexOf("</details>{{/if}}",start)+17);
  const person={type:"driver",uuid:"Actor.p",system:{onFoot:true,carriedObstacle:{},pedestrian:{pace:"stationary"},health:{value:3,max:3}}};
  const at=(x,y)=>({x,y});
  const choices=[{id:"r1",name:"Crate",sceneId:"s",scene:"Yard",square:at(1,1)},{id:"r2",name:"Crate",sceneId:"s",scene:"Yard",square:at(4,2)}];
  const corrections=[{entryId:"s.r1.aaaaaa1",name:"Crate",mode:"cancel",scene:"Yard",square:at(1,1),record:"aaaaaa"},{entryId:"s.r1.bbbbbb2",name:"Crate",mode:"cancel",scene:"Yard",square:at(1,1),record:"bbbbbb"},{entryId:"s.r2.cccccc3",name:"Crate",mode:"adopt",scene:"",square:null,record:"cccccc"}];
  const html=renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices,corrections,gm:true}));
  assert.deepEqual([...html.matchAll(/<option value="([^"]+)"[^>]*>([^<]*)<\/option>/g)].map(match=>[match[1],match[2]]),[["s/r1","Crate (Yard, square 1, 1)"],["s/r2","Crate (Yard, square 4, 2)"]]);
  const buttons=[...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].filter(([,attributes])=>/data-entry-id/.test(attributes)).map(([,attributes,text])=>({entryId:attributes.match(/data-entry-id="([^"]*)"/)[1],action:attributes.match(/data-action="(\w+)"/)[1],aria:attributes.match(/aria-label="([^"]*)"/)?.[1],text}));
  assert.deepEqual(buttons.map(button=>button.text),["Cancel interrupted pick-up of Crate (Yard, square 1, 1, record aaaaaa)","Cancel interrupted pick-up of Crate (Yard, square 1, 1, record bbbbbb)","Give orphaned Crate (record cccccc) to this character"]);
  for(const button of buttons)assert.equal(button.aria,button.text);
  const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{document:person});
  const sent=[];sheet._command=(action,payload)=>sent.push([action,payload.entryId]);
  for(const button of buttons)BallisticActorSheet.DEFAULT_OPTIONS.actions[button.action].call(sheet,null,{dataset:{entryId:button.entryId}});
  assert.deepEqual(sent,[["cancelObstaclePickUp","s.r1.aaaaaa1"],["cancelObstaclePickUp","s.r1.bbbbbb2"],["adoptCarriedObstacle","s.r2.cccccc3"]]);
  // Unique names stay plain.
  const plain=renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices:[choices[0],{id:"r3",name:"Drum",sceneId:"s",scene:"Yard",square:at(2,2)}],gm:false}));
  assert.match(plain,/<option value="s\/r1" selected>Crate<\/option><option value="s\/r3">Drum<\/option>/);
});

test("a refreshed sheet keeps the chosen obstacle, and clears a choice no longer offered instead of sending another",async()=>{
  const select=options=>{const input=new EventTarget();Object.assign(input,{dataset:{input:"obstacleRegion",clearMissing:""},type:"select-one",tagName:"SELECT",options:["",...options].map(value=>({value})),value:options[0],matches:()=>false});return input;};
  const sheet=new BallisticActorSheet();let input=select(["r1","r2"]);
  sheet.element={querySelectorAll:selector=>selector==="[data-input]"?[input]:[],querySelector:selector=>selector==='[data-input="obstacleRegion"]'?input:null};
  await sheet._onRender({},{});
  input.value="r2";input.dispatchEvent(new Event("input"));
  // A refresh renders a new select with the first obstacle chosen.
  input=select(["r1","r2","r3"]);await sheet._onRender({},{});assert.equal(input.value,"r2");
  // Once it is no longer offered, the choice is cleared, not moved to r1.
  input=select(["r1","r3"]);await sheet._onRender({},{});assert.equal(input.value,"");
  const sent=[];sheet._command=(action,payload)=>sent.push([action,payload]);
  BallisticActorSheet.DEFAULT_OPTIONS.actions.pickUpObstacle.call(sheet);
  assert.deepEqual(sent,[["pickUpObstacle",{regionId:""}]]);
  input=select(["r1","r2"]);await sheet._onRender({},{});assert.equal(input.value,"","a cleared choice stays cleared until the player picks again");
  // The sheet refuses an empty choice before saving or sending anything.
  delete sheet._command;
  const {sheet:named}=namedFixture(),errors=[],prior=globalThis.ui;globalThis.ui={notifications:{error:message=>errors.push(message)}};
  const query=named.element.querySelector;named.element.querySelector=selector=>selector==='[data-input="obstacleRegion"][data-clear-missing]'?input:query(selector);
  // Choosing the empty option by hand gets a neutral prompt; a choice that
  // stopped being offered is named as such, until the player chooses again.
  try{await named._command("pickUpObstacle",{regionId:""});assert.equal(sheet._obstacleLost,true);named._obstacleLost=true;await named._command("pickUpObstacle",{regionId:""});}finally{globalThis.ui=prior;}
  assert.deepEqual(errors,["Obstacle: choose an obstacle in reach first.","Obstacle: choose an obstacle in reach first; the one chosen is no longer offered."]);assert.deepEqual(named.events??[],[]);
  // With no obstacle ever offered, the sheet's availability explanation is
  // shown instead, or the service's when the sheet shows none.
  const empty=select([]),note={textContent:"Pick up obstacle unavailable now: This character cannot act."};let shown=note;errors.length=0;
  named.element.querySelector=selector=>selector==='[data-input="obstacleRegion"][data-clear-missing]'?empty:selector==='[data-obstacle-unavailable="pickUp"]'?shown:query(selector);
  globalThis.ui={notifications:{error:message=>errors.push(message)}};
  try{await named._command("pickUpObstacle",{regionId:""});shown=null;await named._command("pickUpObstacle",{regionId:""});}finally{globalThis.ui=prior;named.element.querySelector=query;}
  assert.deepEqual(errors,["Obstacle: This character cannot act.","Obstacle: No movable obstacle is within reach of this character."]);assert.deepEqual(named.events??[],[]);
});

test("an obstacle choice follows the sheet from none in reach to one, and through carrying and putting it down",async()=>{
  const select=options=>{const input=new EventTarget();Object.assign(input,{dataset:{input:"obstacleRegion",clearMissing:""},type:"select-one",tagName:"SELECT",options:["",...options].map(value=>({value})),value:options[0]??"",matches:()=>false});return input;};
  const sheet=new BallisticActorSheet();sheet.document={type:"driver"};let input=select([]);
  const mount=next=>{input=next;sheet.element={querySelectorAll:selector=>selector==="[data-input]"&&input?[input]:[],querySelector:selector=>selector==='[data-input="obstacleRegion"]'?input:null};};
  // Re-rendered as the character steps next to an obstacle: its default stays chosen.
  mount(select([]));await sheet._onRender({},{});sheet._rememberControls();
  mount(select(["s/r1"]));await sheet._onRender({},{});assert.equal(input.value,"s/r1");assert.notEqual(sheet._obstacleLost,true);
  const sent=[];sheet._command=(action,payload)=>sent.push([action,payload]);
  BallisticActorSheet.DEFAULT_OPTIONS.actions.pickUpObstacle.call(sheet);
  assert.deepEqual(sent,[["pickUpObstacle",{regionId:"r1",sceneId:"s"}]]);
  // Carrying, no choice is shown; once put down, the new Region is chosen and nothing is called lost.
  sheet._rememberControls();mount(null);await sheet._onRender({},{});sheet._rememberControls();
  assert.equal(sheet._controlValues.has("obstacleRegion"),false);
  mount(select(["s/r9"]));await sheet._onRender({},{});assert.equal(input.value,"s/r9");assert.equal(sheet._obstacleLost,false);
  // A choice no longer offered is cleared and named lost, until the player chooses by hand, even the empty option.
  input.value="s/r9";input.dispatchEvent(new Event("input"));
  mount(select(["s/r1"]));await sheet._onRender({},{});assert.equal(input.value,"");assert.equal(sheet._obstacleLost,true);
  sheet._rememberControls();mount(select(["s/r1"]));await sheet._onRender({},{});assert.equal(input.value,"","it stays cleared across a rerender");assert.equal(sheet._obstacleLost,true);
  input.value="";input.dispatchEvent(new Event("input"));assert.equal(sheet._obstacleLost,false);
  // That empty choice was the player's: it stays empty across rerenders, unlike none in reach.
  sheet._rememberControls();mount(select(["s/r1"]));await sheet._onRender({},{});assert.equal(input.value,"","an explicit empty choice is kept");
  sheet._rememberControls();mount(select(["s/r1","s/r2"]));await sheet._onRender({},{});assert.equal(input.value,"","and kept again");
  // Choosing an obstacle by hand ends it: that obstacle is kept instead.
  input.value="s/r2";input.dispatchEvent(new Event("input"));assert.equal(sheet._obstacleChosen,true);
  sheet._rememberControls();mount(select(["s/r1","s/r2"]));await sheet._onRender({},{});assert.equal(input.value,"s/r2");
});

test("an obstacle choice is remembered only when the player chose it, so walking past one into open ground keeps the next default",async()=>{
  const select=options=>{const input=new EventTarget();Object.assign(input,{dataset:{input:"obstacleRegion",clearMissing:""},type:"select-one",tagName:"SELECT",options:["",...options].map(value=>({value})),value:options[0]??"",matches:()=>false});return input;};
  const fresh=()=>{const sheet=new BallisticActorSheet();sheet.document={type:"driver"};let input=null;
    const step=async options=>{sheet._rememberControls();input=select(options);sheet.element={querySelectorAll:selector=>selector==="[data-input]"?[input]:[],querySelector:selector=>selector==='[data-input="obstacleRegion"]'?input:null};await sheet._onRender({},{});return input;};
    return {sheet,step};};
  // Untouched default: next to r1, open ground, then next to r2 picks r2, nothing lost.
  {const {sheet,step}=fresh();await step(["s/r1"]);await step([]);await step([]);const input=await step(["s/r2"]);
    assert.equal(input.value,"s/r2");assert.notEqual(sheet._obstacleLost,true);
    const sent=[];sheet._command=(action,payload)=>sent.push([action,payload]);BallisticActorSheet.DEFAULT_OPTIONS.actions.pickUpObstacle.call(sheet);
    assert.deepEqual(sent,[["pickUpObstacle",{regionId:"r2",sceneId:"s"}]]);}
  // Untouched default r1 replaced directly by r2: the new default, not "lost".
  {const {sheet,step}=fresh();await step(["s/r1"]);const input=await step(["s/r2"]);assert.equal(input.value,"s/r2");assert.notEqual(sheet._obstacleLost,true);}
  // A hand-chosen r1 that disappears is lost and cleared.
  {const {sheet,step}=fresh();let input=await step(["s/r1","s/r3"]);input.value="s/r1";input.dispatchEvent(new Event("input"));
    input=await step(["s/r2"]);assert.equal(input.value,"");assert.equal(sheet._obstacleLost,true);
    // Nothing in reach then forgets it: the next obstacle is the default again.
    await step([]);assert.equal(sheet._obstacleLost,false);assert.equal(sheet._controlValues.has("obstacleRegion"),false);
    input=await step(["s/r4"]);assert.equal(input.value,"s/r4");assert.equal(sheet._obstacleLost,false);}
  // A hand-chosen empty option stays empty while obstacles stay in reach.
  {const {sheet,step}=fresh();let input=await step(["s/r1"]);input.value="";input.dispatchEvent(new Event("input"));
    input=await step(["s/r1","s/r2"]);assert.equal(input.value,"");assert.notEqual(sheet._obstacleLost,true);
    input=await step(["s/r2"]);assert.equal(input.value,"");}
});

test("a chosen obstacle isn't carried over to another scene's Region with the same id",async()=>{
  const select=options=>{const input=new EventTarget();Object.assign(input,{dataset:{input:"obstacleRegion",clearMissing:""},type:"select-one",tagName:"SELECT",options:["",...options].map(value=>({value})),value:options[0],matches:()=>false});return input;};
  const sheet=new BallisticActorSheet();let input=select(["a/r1","a/r2"]);
  sheet.element={querySelectorAll:selector=>selector==="[data-input]"?[input]:[],querySelector:()=>null};
  await sheet._onRender({},{});input.value="a/r2";input.dispatchEvent(new Event("input"));
  input=select(["b/r1","b/r2"]);await sheet._onRender({},{});assert.equal(input.value,"");
});

test("a stale obstacle choice clicked before the sheet rerenders sends its own scene, for the command to check",()=>{
  const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{document:{type:"driver"},element:{querySelector:selector=>selector==='[data-input="obstacleRegion"]'?{value:"old/r2"}:null}});
  const sent=[];sheet._command=(action,payload)=>sent.push([action,payload]);
  BallisticActorSheet.DEFAULT_OPTIONS.actions.pickUpObstacle.call(sheet);
  assert.deepEqual(sent,[["pickUpObstacle",{regionId:"r2",sceneId:"old"}]]);
});

test("the obstacle choice offers an empty option yet selects the first obstacle by default",async()=>{
  const {obstacleCarryContext}=await import("../module/sheets/obstacle-availability.mjs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const start=template.indexOf("{{#if obstacleCarry}}"),section=template.slice(start,template.indexOf("</details>{{/if}}",start)+17);
  const person={type:"driver",uuid:"Actor.p",system:{onFoot:true,carriedObstacle:{},pedestrian:{pace:"stationary"},health:{value:3,max:3}}};
  const html=renderHandlebars(section,obstacleCarryContext({sheetId:"sheet",person,state:{active:false},choices:[{id:"r1",name:"Crate",sceneId:"s"},{id:"r2",name:"Drum",sceneId:"s"}]}));
  assert.match(html,/<select data-input="obstacleRegion" data-clear-missing><option value="">Choose an obstacle<\/option><option value="s\/r1" selected>Crate<\/option><option value="s\/r2">Drum<\/option><\/select>/);
});

test("a seated character's sheet names its vehicle's selected or only counter",()=>{
  const sheet=document=>Object.assign(Object.create(BallisticActorSheet.prototype),{document});
  const car=(uuid,counters,system={})=>{const document={type:"vehicle",uuid,system:{crew:[{actorId:"p",role:"gunner"}],...system},getActiveTokens:()=>counters.map(([id,controlled])=>({uuid:id,actor:document,object:{controlled}}))};return document;};
  const person=(seat="Actor.car")=>({id:"p",type:"driver",uuid:"Actor.p",system:{seatedVehicle:seat}});
  const previous=game.actors,settings=game.settings;
  let participants=["Actor.car","Actor.other"];
  game.settings={get:()=>({active:true,participants})};
  try{
    game.actors=[car("Actor.car",[["one",false]])];assert.equal(sheet(person())._carrierCounter(),"one");
    game.actors=[car("Actor.car",[["a",false],["b",true]])];assert.equal(sheet(person())._carrierCounter(),"b","the selected counter");
    game.actors=[car("Actor.car",[["a",false],["b",false]])];assert.equal(sheet(person())._carrierCounter(),undefined,"several: the command asks");
    game.actors=[car("Actor.car",[["a",false]]),car("Actor.other",[["c",false]])];assert.equal(sheet(person())._carrierCounter(),"a","only the seated vehicle");
    // No recorded seat: only the encounter's vehicle counts, not a spare one the character also crews.
    game.actors=[car("Actor.car",[["a",false],["b",true]]),car("Actor.spare",[["s",false]])];assert.equal(sheet(person(""))._carrierCounter(),"b","the spare vehicle isn't a candidate");
    // An attached sidecar's rider counts, by the services' own rule.
    game.actors=[car("Actor.car",[["side",false]],{crew:[],design:{sidecar:true},sidecar:{attached:true,passengerId:"p"}})];assert.equal(sheet(person(""))._carrierCounter(),"side");
    participants=[];game.actors=[car("Actor.car",[["one",false]])];assert.equal(sheet(person())._carrierCounter(),undefined,"outside the encounter none is named");
    game.actors=[];participants=["Actor.car"];assert.equal(sheet(person())._carrierCounter(),undefined);
  }finally{game.actors=previous;game.settings=settings;}
});

test("the acting and carrier counters are the ones chosen before a delayed save",async()=>{
  const previous={users:game.users,settings:game.settings,chat:globalThis.ChatMessage,ui:globalThis.ui,escape:foundry.utils.escapeHTML,clone:foundry.utils.deepClone,resolve:foundry.utils.fromUuidSync};
  const person={uuid:"Actor.p"},car={uuid:"Actor.car"},tokens=new Map([["own",{actor:person}],["other",{actor:person}],["carA",{actor:car}],["carB",{actor:car}]]);
  try{
    game.users={activeGM:{id:"gm"}};game.settings={get:()=>({id:"test",turn:1,phase:2})};foundry.utils.escapeHTML=value=>value;foundry.utils.deepClone=structuredClone;
    foundry.utils.fromUuidSync=uuid=>tokens.get(uuid)??null;
    for(const outcome of ["kept","removed"]) {
      const messages=[],errors=[];globalThis.ChatMessage={create:async value=>{messages.push(value);return value;}};globalThis.ui={notifications:{error:value=>errors.push(value)}};
      const {sheet}=namedFixture();await sheet._onRender({},{});Object.assign(sheet.document,{uuid:"Actor.p",type:"driver"});
      const chosen={own:"own",car:"carA"};sheet._characterCounter=()=>chosen.own;sheet._carrierChoice=()=>({vehicle:"Actor.car",counter:chosen.car});
      let release;const gate=new Promise(resolve=>{release=resolve;});sheet.submit=async()=>{await gate;};
      const action=sheet._command("skip",{note:"test"});await Promise.resolve();
      // The selection moves to other counters while the record saves.
      chosen.own="other";chosen.car="carB";if(outcome==="removed")tokens.delete("carA");
      release();await action;
      if(outcome==="kept"){assert.deepEqual(errors,[]);const {payload}=messages[0].flags["ballistic-asphalt"].command;assert.equal(payload.tokenUuid,"own");assert.equal(payload.carrierTokenUuid,"carA");}
      else{assert.equal(messages.length,0,"nothing is sent");assert.match(errors[0],/The counter chosen for this action is no longer available; select it again\./);}
    }
  }finally{game.users=previous.users;game.settings=previous.settings;globalThis.ChatMessage=previous.chat;globalThis.ui=previous.ui;foundry.utils.escapeHTML=previous.escape;foundry.utils.deepClone=previous.clone;foundry.utils.fromUuidSync=previous.resolve;}
});

test("a mixed link's fire buttons send their direction, and other fire buttons send none",()=>{
  const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{_input:()=>undefined});
  const sent=[];sheet._command=(action,payload)=>sent.push(payload);
  const target=raised=>({dataset:{itemId:"root",...(raised===undefined?{}:{raised})},closest:()=>({querySelector:()=>null})});
  const prior=game.user;game.user={...prior,targets:{first:()=>undefined}};
  try{for(const raised of ["true","false",undefined])BallisticActorSheet.DEFAULT_OPTIONS.actions.fire.call(sheet,{},target(raised));}finally{game.user=prior;}
  assert.deepEqual(sent.map(payload=>payload.raised),[true,false,undefined]);assert.equal("raised" in sent[2],false);
});

test("the pod and its guiding link send ordered salvo counts, skipping unused target rows",()=>{
  const sent=[],prior=game.user;
  game.user={...prior,targets:{first:()=>({document:{uuid:"first"}})}};
  const values={"salvo-root":2,"salvoTarget-root-2":"second","salvoCount-root-2":1,"salvoTarget-root-5":"third","salvoCount-root-5":3};
  const sheet={_input:key=>values[key],_checked:()=>false,_command:(action,payload)=>sent.push(payload)};
  try {
    for(const single of [true,false]) {
      const row={querySelector:selector=>selector==="[data-salvo]"?{}:null,hasAttribute:name=>!single&&name==="data-equipment-link"};
      BallisticActorSheet.DEFAULT_OPTIONS.actions.fire.call(sheet,{},{dataset:{itemId:"root",single:String(single)},closest:()=>row});
    }
  } finally {game.user=prior;}
  for(const payload of sent) {
    assert.equal(payload.salvo,2);
    assert.deepEqual(payload.salvoTargets,[{targetUuid:"second",count:1},{targetUuid:"third",count:3}]);
  }
});

test("a fire button sends the missed-shot choice only when its box is ticked",()=>{
  const sent=[],target={dataset:{itemId:"gun"},closest:()=>({querySelector:()=>null})},prior=game.user;game.user={...prior,targets:{first:()=>undefined}};
  try{for(const checked of [true,false,null]) {
    const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{_input:()=>undefined,_command:(action,payload)=>sent.push(payload)});
    Object.defineProperty(sheet,"element",{value:{querySelector:selector=>selector==='[data-input="carryMiss"]'&&checked!==null?{checked}:null}});
    BallisticActorSheet.DEFAULT_OPTIONS.actions.fire.call(sheet,{},target);
  }}finally{game.user=prior;}
  assert.deepEqual(sent.map(payload=>payload.carryMiss),[true,undefined,undefined]);assert.equal("carryMiss" in sent[1],false);
});

test("an open sheet offers the choice at equal speeds once a better rival's driver is knocked out",async()=>{
  const previous={Hooks:globalThis.Hooks,settings:game.settings,user:game.user,actors:game.actors,fromUuidSync:foundry.utils.fromUuidSync};
  let update;globalThis.Hooks={on:(event,callback)=>{if(event==="updateActor")update=callback;return 1;},off:()=>{}};
  const people=[],cars=[["Top",6],["Middle",4],["Low",2]].map(([name,total])=>{
    const person={id:name,uuid:`Actor.${name}`,documentName:"Actor",type:"driver",name:`${name} driver`,system:{health:{value:3,max:3}}};people.push(person);
    return {id:`${name}Car`,uuid:`Actor.${name}Car`,documentName:"Actor",type:"vehicle",name,system:{speed:40,destroyed:false,crew:[{actorId:name,role:"driver"}],turnState:{reflexCheck:{version:1,status:"rolled",encounterId:"e",driverUuid:person.uuid,total}}}};
  });
  const bystander={id:"x",uuid:"Actor.x",type:"driver",system:{health:{value:3,max:3}}};
  const state={active:true,id:"e",turn:1,phase:1,participants:cars.map(car=>car.uuid),pending:[]};
  game.settings={get:(scope,key)=>key==="encounter"?state:{}};game.user={isGM:true};game.actors={get:id=>people.find(person=>person.id===id)};
  foundry.utils.fromUuidSync=uuid=>cars.find(car=>car.uuid===uuid);
  try{
    const hold={hidden:true},panel={querySelector:selector=>selector==="[data-phase-hold]"?hold:null},sheet=new BallisticActorSheet();
    sheet.id="sheet";sheet.document=cars[1];sheet.element={querySelector:selector=>selector==="[data-phase-status]"?panel:null};
    assert.equal(sheet._phaseStatusView().hold,false,"it waits for Top");sheet._bindPhaseStatus();
    people[0].system.health.value=1;
    update(bystander);await Promise.resolve();assert.equal(hold.hidden,true,"someone outside the fight changes nothing");
    update(people[0]);await Promise.resolve();assert.equal(hold.hidden,false);
  }finally{globalThis.Hooks=previous.Hooks;game.settings=previous.settings;game.user=previous.user;game.actors=previous.actors;foundry.utils.fromUuidSync=previous.fromUuidSync;}
});

test("the phase summary is replaced in place when another participant updates, and its hook stops with the sheet",async()=>{
  const previous={Hooks:globalThis.Hooks,settings:game.settings,user:game.user,fromUuidSync:foundry.utils.fromUuidSync};
  const hooks=new Map();let hookId=0;
  globalThis.Hooks={on:(event,callback)=>{hooks.set(++hookId,{event,callback});return hookId;},off:(_,id)=>hooks.delete(id)};
  const record=(name,speed)=>({uuid:`Actor.${name}`,documentName:"Actor",name,type:"vehicle",system:{speed,destroyed:false,turnState:{}}});
  const fast=record("Fast",50),slow=record("Slow",20),outsider=record("Outsider",40);
  const state={active:true,id:"e",turn:1,phase:1,participants:[fast.uuid,slow.uuid],pending:[]};
  game.settings={get:(scope,key)=>key==="encounter"?state:{}};game.user={isGM:false};
  foundry.utils.fromUuidSync=uuid=>[fast,slow].find(actor=>actor.uuid===uuid);
  try{
    const text=value=>({textContent:value,hidden:false});
    const title=text(""),own=text(""),list={items:[],ownerDocument:{createElement:()=>({textContent:""})},replaceChildren(...items){this.items=items;}};
    const panel={querySelector:selector=>({"[data-phase-title]":title,"[data-phase-own]":own,"[data-phase-lines]":list})[selector]};
    const sheet=new BallisticActorSheet();sheet.id="sheet";sheet.document=slow;sheet.element={querySelector:selector=>selector==="[data-phase-status]"?panel:null};
    // A player sees token names, and only those Scene target would show them.
    slow.isOwner=true;const mark=(actor,name)=>({isVisible:true,actor,document:{id:name,uuid:`Token.${name}`,parent:{id:"s"},name,displayName:50}}),shown=mark(fast,"Red coupe");
    sheet._sceneTargetState=()=>({ready:true,sceneId:"s",tokens:[shown,mark(slow,"Slow van")],targeted:[],isGM:false,displayModes:{ALWAYS:50}});
    const rendered=sheet._phaseStatusView();
    assert.equal(rendered.own,"This vehicle still has 1″ to move, after Red coupe.");assert.doesNotMatch(JSON.stringify(rendered),/Fast/);
    sheet._bindPhaseStatus();sheet._bindPhaseStatus();
    const events=[...hooks.values()].map(hook=>hook.event);assert.deepEqual(events,["updateActor","canvasReady","canvasTearDown","visibilityRefresh","sightRefresh","createToken","updateToken","deleteToken","controlToken"],"bound once");
    const [{callback}]=hooks.values(),sight=[...hooks.values()].find(hook=>hook.event==="sightRefresh").callback;
    // A record outside the encounter and an unchanged participant change nothing.
    callback(outsider);callback(fast);await Promise.resolve();
    assert.equal(own.textContent,"");assert.equal(list.items.length,0);
    // Losing sight of the other token takes its name off the panel without a render.
    shown.isVisible=false;sight();await Promise.resolve();
    assert.equal(own.textContent,"This vehicle still has 1″ to move, after another participant.");
    // Fast finishes moving: two updates in one tick make one replacement.
    fast.system.turnState={phase:"e:1:1",spent:1};let replaced=0;const replace=list.replaceChildren.bind(list);list.replaceChildren=(...items)=>{replaced++;replace(...items);};
    callback(fast);callback(fast);await Promise.resolve();
    assert.equal(replaced,1);
    assert.equal(title.textContent,"Turn 1, phase 1");
    assert.equal(own.textContent,"This vehicle is next to move: 1″ still to resolve this phase.");assert.equal(own.hidden,false);
    assert.deepEqual(list.items.map(item=>item.textContent),["Next to move: Slow van (1″ left).","The phase cannot end until this is resolved: movement by Slow van."]);
    // An unsupported record shows no panel and binds nothing new.
    const unsupported=new BallisticActorSheet();unsupported.document=slow;unsupported._rulesSupported=false;assert.equal(unsupported._phaseStatusView(),null);
    const item=new BallisticActorSheet();item.document={documentName:"Item",type:"weapon"};item._bindPhaseStatus();assert.equal(hooks.size,events.length);
    game.user={isGM:true};assert.match(sheet._phaseStatusView().lines[0],/Slow \(/,"the GM keeps the record's own name");
    const referee=new BallisticActorSheet();referee.document=slow;referee._bindPhaseStatus();assert.equal(hooks.size,events.length+1,"the GM's names do not follow the tokens");for(const [event,id]of referee._phaseStatusHooks)Hooks.off(event,id);game.user={isGM:false};
    sheet.isEditable=false;await sheet.close();
    assert.equal(hooks.size,0,"the hook is removed when the sheet closes");
    slow.system.turnState={phase:"e:1:1",spent:1};callback(slow);await Promise.resolve();
    assert.equal(replaced,1,"a closed sheet ignores a late update");
  }finally{globalThis.Hooks=previous.Hooks;game.settings=previous.settings;game.user=previous.user;foundry.utils.fromUuidSync=previous.fromUuidSync;}
});

test("the area-sweep casualty buttons send the boxes ticked in their own panel, and the GM's extras their own requests (#36)",async()=>{
  const {actions}=BallisticActorSheet.DEFAULT_OPTIONS,calls=[],errors=[];
  const box=(sweep,target,checked)=>({checked,dataset:{sweepTarget:target},closest:()=>({dataset:{sweep}})});
  const views=[{id:"s1",choose:true,mode:"defender"},{id:"s2",choose:true,mode:"attacker"},{id:"s3",choose:false,mode:""}];
  const sheet={_sweepCasualtyViews:()=>views,_command:(...args)=>calls.push(args),element:{querySelectorAll:()=>[box("s1","t.1",true),box("s1","t.2",false),box("s1","t.3",true),box("s2","t.8",true)]}};
  const notifications=globalThis.ui;globalThis.ui={notifications:{error:text=>errors.push(text)}};
  try {
    await actions.selectSweepCasualties.call(sheet,null,{dataset:{sweepId:"s1"}});
    await actions.selectSweepCasualties.call(sheet,null,{dataset:{sweepId:"s2"}});
    await actions.selectSweepCasualties.call(sheet,null,{dataset:{sweepId:"s3"}});
    await actions.selectSweepCasualties.call(sheet,null,{dataset:{sweepId:"gone"}});
    await actions.authorizeSweepAttacker.call(sheet,null,{dataset:{sweepId:"s1"}});
    await actions.cancelSweep.call(sheet,null,{dataset:{sweepId:"s1"}});
  } finally {globalThis.ui=notifications;}
  assert.deepEqual(calls,[
    ["selectSweepCasualties",{sweepId:"s1",selectedTargetUuids:["t.1","t.3"]}],
    ["selectSweepCasualties",{sweepId:"s2",selectedTargetUuids:["t.8"],contested:true}],
    ["selectSweepCasualties",{sweepId:"s1",authorizeContested:true}],
    ["selectSweepCasualties",{sweepId:"s1",cancel:true}]]);
  assert.equal(errors.length,2);assert.match(errors[0],/no longer waits on a choice here/);
});

test("clearing a search that matched nothing remembers the preset then shown",async()=>{
  const previous={settings:game.settings,Option:globalThis.Option};
  game.settings={get:()=>false};globalThis.Option=function(label,value){return {label,value};};
  try{
    const control=(input,extra)=>Object.assign(new EventTarget(),{dataset:{input},value:"",matches:()=>false,closest:()=>null,...extra});
    const search=control("equipmentSearch",{type:"search",tagName:"INPUT",value:"no such part"}),type=control("equipmentType",{type:"select-one",tagName:"SELECT",options:[{value:""}]});
    const select=control("preset",{type:"select-one",tagName:"SELECT",options:[],focus(){},replaceChildren(...options){this.options=options;if(!options.some(option=>option.value===this.value))this.value=options[0]?.value??"";}});
    const controls=[search,type,select],plain={"[data-equipment-count]":{},'[data-action="install"]':{}};
    const sheet=new BallisticActorSheet();
    sheet.element={querySelectorAll:selector=>selector==="[data-input]"?controls:[],querySelector:selector=>controls.find(input=>selector===`[data-input="${input.dataset.input}"]`)??plain[selector]??null};
    sheet._equipmentQuery="no such part";
    await sheet._onRender({},{});
    assert.equal(select.value,"");
    const escape=new Event("keydown",{cancelable:true});escape.key="Escape";search.dispatchEvent(escape);
    assert.equal(search.value,"");assert.ok(select.value);
    assert.deepEqual([sheet._controlValues.get("equipmentSearch"),sheet._controlValues.get("preset")],["",select.value]);
  }finally{game.settings=previous.settings;globalThis.Option=previous.Option;}
});
test("a sheet whose record was deleted closes without trying to save its draft",async()=>{
  for(const Sheet of [BallisticActorSheet,BallisticItemSheet]){
    const world=new Map([["kept",{}]]);
    const gone=new Sheet();gone.document={id:"gone",name:"Deleted",system:{},collection:world};
    // A failing save used to keep the window open with no way to close it.
    gone.submit=async()=>{gone.events.push("submit");throw new Error("Document creation is not supported.");};
    await gone.close();assert.deepEqual(gone.events,["closed"]);assert.equal(gone.rendered,false);
    const kept=new Sheet();kept.document={id:"kept",name:"Kept",system:{},collection:world};
    await kept.close();assert.deepEqual(kept.events,["submit","saved","closed"]);
  }
});
test("an item whose owner was deleted, and a counter's record whose counter was deleted, close the same way",async()=>{
  const failing=sheet=>{sheet.submit=async()=>{sheet.events.push("submit");throw new Error("Document creation is not supported.");};return sheet;};
  // Deleting an actor leaves its items in the actor's own collection.
  const owner={id:"owner",collection:new Map()},item=failing(new BallisticItemSheet());
  item.document={id:"item",name:"Orphaned",system:{},collection:new Map([["item",{}]]),parent:owner};
  await item.close();assert.deepEqual(item.events,["closed"]);
  // An unlinked counter's record shares its base record's world entry.
  const scene={id:"scene",collection:new Map([["scene",{}]])},token={id:"token",collection:new Map(),parent:scene},counter=failing(new BallisticActorSheet());
  counter.document={id:"base",name:"Counter",system:{},collection:new Map([["base",{}]]),parent:token};
  await counter.close();assert.deepEqual(counter.events,["closed"]);
  const lostScene={id:"scene",collection:new Map()},orphan=failing(new BallisticActorSheet());
  orphan.document={id:"base",name:"Counter",system:{},collection:new Map([["base",{}]]),parent:{id:"token",collection:new Map([["token",{}]]),parent:lostScene}};
  await orphan.close();assert.deepEqual(orphan.events,["closed"]);
  const live=new BallisticActorSheet();live.document={id:"base",name:"Counter",system:{},collection:new Map([["base",{}]]),parent:{id:"token",collection:new Map([["token",{}]]),parent:scene}};
  await live.close();assert.deepEqual(live.events,["submit","saved","closed"]);
});
test("an invalid draft does not hold a deleted record's sheet open",async()=>{
  const {sheet,input}=namedFixture();let reports=0;Object.assign(input,{checkValidity:()=>false,reportValidity:()=>reports++});await sheet._onRender({},{});input.value="";input.dispatchEvent(new Event("input"));
  Object.assign(sheet.document,{id:"gone",collection:new Map()});
  await sheet.close();assert.equal(sheet.rendered,false);assert.equal(reports,0);assert.equal(sheet.savedPatches,undefined);
});
test("a re-render reopens the reader's sections before the scroll position is put back",()=>{
  const {sheet}=renderFixture(),seen=[];
  const section=(label,open)=>({open,querySelector:()=>({textContent:label})});
  const fresh=[section("Movement",false),section("Notes",true),section("New section",false)];
  const newElement={ownerDocument:{activeElement:null},querySelectorAll:selector=>selector==="details"?fresh:[]};
  sheet._detailsState=new Map([["Movement",true],["Notes",false]]);
  BaseSheet.prototype._syncPartState=()=>{seen.push(fresh.map(details=>details.open));};
  try{sheet._syncPartState("record",newElement,{},{scrollPositions:[]});}finally{delete BaseSheet.prototype._syncPartState;}
  // Foundry's own step restores scrollTop; by then the page has its final height.
  assert.deepEqual(seen,[[true,false,false]]);
});

test("the vehicle ground-square control sends the selected speed reference only when enabled",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/data-input="targetType"[^\n]*data-input="burstReference"[^\n]*data-input="groundX"/);
  const sent=[],prior=game.user;
  const uses=BallisticActorSheet.prototype._usesSceneTarget;
  assert.equal(uses.call({},"attack",{targetType:"ground",burstReference:true}),true);
  assert.equal(uses.call({},"attack",{targetType:"ground"}),false);
  for(const action of ["personalAttack","fireTripod"])assert.equal(uses.call({},action,{structure:"building"}),false);
  game.user={...prior,targets:{first:()=>({document:{uuid:"Scene.s.Token.car"}})}};
  try {
    for(const enabled of [true,false]){
      const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{
        _input:key=>key==="targetType"?"ground":undefined,_checked:key=>key==="burstReference"&&enabled,
        _command:(action,payload)=>sent.push([action,payload.burstReference,payload.targetUuid])
      });
      BallisticActorSheet.DEFAULT_OPTIONS.actions.fire.call(sheet,{},{dataset:{itemId:"w"},closest:()=>({querySelector:()=>null})});
    }
  }finally{game.user=prior;}
  assert.deepEqual(sent,[["attack",true,"Scene.s.Token.car"],["attack",undefined,"Scene.s.Token.car"]]);
});

// Issue #821: the three service quotes re-rendered with the part and used to leave one listener behind each time.
test("the tire, suspension and sidecar quotes follow one listener each across renders and none after closing",async()=>{
  const names=["tireChange","suspension","sidecarFrame"],outputs={"[data-tire-change-quote]":{textContent:""},"[data-suspension-quote]":{textContent:""},"[data-sidecar-frame-quote]":{textContent:""}};
  const inputs=Object.fromEntries(names.map(name=>[name,[new EventTarget(),new EventTarget()]]));
  const sheet=new BallisticActorSheet(),calls={tireChange:0,suspension:0,sidecarFrame:0};
  sheet.document={system:{design:{body:"midsize",suspension:"standard"},tires:[]},items:[]};
  sheet.element={querySelectorAll:selector=>inputs[/^\[data-input\^="(\w+)"\]$/.exec(selector)?.[1]]??[],querySelector:selector=>outputs[selector]??null};
  // The quote text itself is the services' business; here only how often a change asks for it.
  sheet._tireChangeRequest=()=>{calls.tireChange++;return {};};
  sheet._suspensionRequest=()=>{calls.suspension++;return {};};
  sheet._sidecarFrameRequest=()=>{calls.sidecarFrame++;return {};};
  for(let render=0;render<4;render++)await sheet._onRender({},{});
  // Each render quotes once for what is already chosen.
  assert.deepEqual(calls,{tireChange:4,suspension:4,sidecarFrame:4});
  for(const name of names)for(const input of inputs[name])input.dispatchEvent(new Event("change"));
  // Two inputs changed once each: two more requests, however many times the part rendered.
  assert.deepEqual(calls,{tireChange:6,suspension:6,sidecarFrame:6});
  await sheet.close();
  for(const name of names)for(const input of inputs[name])input.dispatchEvent(new Event("change"));
  assert.deepEqual(calls,{tireChange:6,suspension:6,sidecarFrame:6});
});
