// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,documents,vehicle,driver,owner,observer,gm} from "./support/gameplay-fixture.mjs";
import {INSTALLABLE_PRESETS as presets} from "../module/data/equipment.mjs";
import {vehicleTerms} from "../module/data/also-called.mjs";
import {PUBLICATIONS,withdrawalOf,militaryOf,presetListLabel} from "../module/rules/publications.mjs";
import {BlueprintDraft} from "../module/sheets/blueprint-draft.mjs";
import {catalogueView} from "../module/sheets/view-models/catalogue-vm.mjs";
import {vehicleRequest,vehiclePreview} from "../module/sheets/catalogue-vehicle.mjs";
import {WorkshopCoordinator,catalogueDragSession,parseCatalogueDrop,CATALOGUE_DRAG_TYPE} from "../module/sheets/workshop-coordinator.mjs";

const strings=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url)));
function t(key,data={}){
  const line=key.split(".").reduce((value,part)=>value?.[part],strings);
  assert.equal(typeof line,"string",key);
  return line.replace(/\{(\w+)\}/g,(_,name)=>{assert.ok(name in data,name);return data[name];});
}
const publications=new Set(Object.keys(PUBLICATIONS));
const view=options=>catalogueView({t,presets,publications,termsOf:vehicleTerms,sheetId:"cat",targetType:"vehicle",
  target:{state:"ready",name:"Coupe"},...options});
const rows=vm=>vm.cards.flatMap(card=>[card,...card.variants]);
const tick=()=>new Promise(setImmediate);
let car,uuid,policy,active,coordinator,hooks;
beforeEach(()=>{
  resetGameplay();game.user=owner;game.i18n={format:t,localize:t};
  const get=game.settings.get;
  policy="theatre-of-mind";active=false;
  game.settings.get=(scope,key)=>key==="workshopPolicy"?policy:key.startsWith("publication-")?true:
    key==="encounter"?{...get(scope,key),active}:get(scope,key);
  globalThis.fromUuidSync=id=>documents.get(id);
  car=vehicle("Coupe",driver("A"));uuid=car.uuid;
  hooks=new Map();
  globalThis.Hooks={on(name,callback){const list=hooks.get(name)??[];hooks.set(name,list);list.push(callback);return callback;},off(){}};
  coordinator=new WorkshopCoordinator();
  coordinator.registerHooks();coordinator.lockTarget(uuid);
});
const emit=(name,value)=>hooks.get(name).forEach(fn=>fn(value));
const draft=()=>new BlueprintDraft({vehicle:car.toObject(),items:[],baseActorVersion:"v0",publications});

test("nine tabs cover the current active catalogue once, including folded variants, search aliases and dedicated commands",()=>{
  const all=view(),expanded=new Set(Object.keys(presets));
  assert.equal(all.tabs.length,9);
  const expected=Object.keys(presets).filter(key=>!withdrawalOf(presets[key])).sort();
  const entries=rows(view({expanded}));
  assert.deepEqual(entries.map(e=>e.key).sort(),expected);
  assert.deepEqual(all.tabs.slice(1).flatMap(({id})=>rows(view({tab:id,expanded})).map(e=>e.key)).sort(),expected);
  assert.ok(entries.some(e=>e.military&&militaryOf(presets[e.key])));
  assert.ok(entries.every(e=>e.mountLabel&&e.source===presetListLabel(presets[e.key])));
  const gun=all.cards.find(e=>e.key==="gun");
  assert.match(gun.variantsLabel,/^\+\d+ variants/);assert.equal(gun.open,false);
  assert.ok(rows(view({query:"MG"})).some(e=>e.key==="gun"));
  assert.ok(rows(view({query:presets.gunTraining.name})).some(e=>e.key==="gunTraining"));
  const power=view({tab:"power-drive-craft",selected:"secondPlantCar1"});
  assert.equal(power.fuelTank,true);assert.ok(power.footer.disabled);
  assert.ok(power.cards.some(e=>e.dedicated==="secondPlant"&&!e.draggable));
  assert.equal(view({tab:power.tab,publications:new Set(["classic-2014"])}).fuelTank,false);
  assert.match(view({selected:"gun",incompatible:true}).footer.reason,/No compatible bay/);
  assert.match(view({presets:{gun:presets.gun},publications:new Set()}).empty,/Book disabled/);
});

test("inspection gates every private field, and the Workshop policy governs both direct and staged actions",()=>{
  car.system.initialized=true;
  const state=()=>coordinator.vehicleTarget(car).state;
  assert.equal(state(),"ready");
  policy="campaign-locked";assert.equal(state(),"locked");
  assert.throws(()=>coordinator.install(uuid,vehicleRequest("gun")),/locked/);
  car.flags={"ballistic-asphalt":{workshopOpen:true}};assert.equal(state(),"ready");
  car.flags["ballistic-asphalt"].workshopOpen=false;game.user=gm;assert.equal(state(),"ready");
  const editor={},d=draft();coordinator.attachDraft(uuid,editor,d);
  game.user=owner;assert.equal(state(),"locked");assert.equal(coordinator.activeDraft(uuid),d);
  assert.throws(()=>coordinator.stagePreset(uuid,{presetKey:"gun"}),/locked/);
  active=true;game.user=gm;assert.equal(state(),"locked");
  game.user=observer;
  const vm=view({target:{...coordinator.vehicleTarget(car),name:"PRIVATE"},destinationId:"PRIVATE",
    bays:[{label:"PRIVATE"}],queue:{entries:[{status:"sending",label:"PRIVATE"}],block:{text:"PRIVATE"}}});
  assert.equal(vm.target.state,"observer");assert.ok(!JSON.stringify(vm).includes("PRIVATE"));
  assert.equal(vm.footer.disabled,true);assert.ok(vm.cards.every(card=>!card.draggable));
});

for(const stop of ["failed","partial","unconfirmed"])test("vehicle queue chains the confirmed version then halts on "+stop,async()=>{
  const sent=[],pending=[],notices=[];
  const q=new WorkshopCoordinator({version:()=>"old",send:(action,id,payload)=>{
    sent.push(payload);return new Promise(resolve=>pending.push(resolve));
  }});
  q.addEventListener("notice",event=>notices.push(event.detail));
  const entries=["gun","rocket","laser"].map(key=>q.install(uuid,vehicleRequest(key)));
  assert.equal(sent.length,1);assert.equal(sent[0].targetType,"vehicle");
  pending.shift()({status:"complete",result:{resultingActorVersion:"next"},message:{resultingActorVersion:"wrong"}});
  await tick();assert.equal(sent[1].baseActorVersion,"next");
  pending.shift()({status:stop,result:{text:"Stopped."}});
  assert.deepEqual((await Promise.all(entries)).map(e=>e.status),["complete",stop,"cancelled"]);
  assert.equal(q.activeDraftRevision(uuid),0);assert.equal(notices.filter(n=>n.tone==="stopped").length,1);
  assert.equal(sent.length,2);
});

test("entering Edit cancels waiting installs, preview has no undo side effects and staging changes only the attached draft",async()=>{
  const pending=Promise.withResolvers(),editor={},d=draft(),staged=[],notices=[];
  const q=new WorkshopCoordinator({send:()=>pending.promise});
  q.addEventListener("notice",e=>notices.push(e.detail.text));
  const first=q.install(uuid,vehicleRequest("gun")),second=q.install(uuid,vehicleRequest("laser"));
  q.attachDraft(uuid,editor,d,request=>staged.push(request));
  assert.equal((await second).status,"cancelled");
  assert.throws(()=>q.attachDraft(uuid,{},draft()));
  assert.throws(()=>q.install(uuid,vehicleRequest("gun")));
  pending.resolve({status:"complete",result:{resultingActorVersion:"next"}});await first;
  assert.equal(q.activeDraftRevision(uuid),0);
  const request=vehicleRequest("gunTraining",{destinationId:"facing:rear"});
  assert.equal(request.presetKey,"gun");assert.equal(request.variant,"gunTraining");
  assert.match(vehiclePreview(d,request,t).text,/Spaces \+1.*Weight.*Cost/);assert.equal(d.dirty,false);
  q.stagePreset(uuid,request);
  assert.deepEqual(staged,d.changes.installs);assert.equal(staged.length,1);
  assert.equal(d.virtualItems[0].system.mount,"rear");assert.equal(car.items.length,0);
  assert.match(notices.at(-1),/draft/);assert.equal(q.activeDraftRevision(uuid),1);
  d.undo();assert.deepEqual(d.virtualItems,[]);
  q.detachDraft(uuid,{});assert.equal(q.activeDraft(uuid),d);
  q.detachDraft(uuid,editor);assert.equal(q.hasDraft(uuid),false);
});

class Base {
  rendered=false;renders=0;id="catalogue";
  async _prepareContext(){return {};}
  async render(options){this.rendered=true;this.renders++;this.context=await this._prepareContext(options);return this;}
  _onClose(){}
  async close(){this.rendered=false;this._onClose();}
}
const press=(app,name,dataset={})=>app.constructor.DEFAULT_OPTIONS.actions[name].call(app,{},{dataset,matches:()=>false,closest:()=>null});
function fire(target,type,fields={}) {
  const event=Object.assign(new Event(type,{cancelable:true}),fields);
  target.dispatchEvent(event);return event;
}
async function windows({edit=false,user=owner,destinationId="facing:rear"}={}) {
  game.user=user;
  foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class},instances:new Map()};
  const {EquipmentCatalogueApp,CATALOGUE_ID}=await import("../module/sheets/equipment-catalogue.mjs");
  const app=new EquipmentCatalogueApp();app.coordinator=coordinator;
  foundry.applications.instances.set(CATALOGUE_ID,app);
  const editor={},d=draft(),previews=[],redraws=[],purges=[],controller=new AbortController();
  if(edit)coordinator.attachDraft(uuid,editor,d);
  EquipmentCatalogueApp.open(car,{mode:edit?"edit":"view",destinationId});await tick();
  const preview={hidden:true,dataset:{}},announcer={textContent:""},doc=Object.assign(new EventTarget(),{defaultView:{}});
  const root=app.element=Object.assign(new EventTarget(),{dataset:{cardKey:"gun"},draggable:true,ownerDocument:doc,
    closest:()=>root,contains:()=>false,querySelector:selector=>selector==="[data-catalogue-preview]"?preview:null,
    querySelectorAll:selector=>selector.includes("data-sheet-announcer")?[announcer]:[]});
  await app._onRender(app.context,{});
  const bay=Object.assign(new EventTarget(),{ownerDocument:new EventTarget(),closest:()=>bay,dataset:{catalogueDestination:"facing:left"}});
  coordinator.bindBlueprint(uuid,editor,{root:bay,signal:controller.signal,redraw:()=>redraws.push(1),
    purge:()=>purges.push(1),onPreview:line=>previews.push(line)});
  const transfer=new Map(),dataTransfer={getData:key=>transfer.get(key),setData:(key,value)=>transfer.set(key,value)};
  const drag=()=>fire(root,"dragstart",{dataTransfer});
  return {app,root,bay,preview,announcer,doc,previews,redraws,purges,dataTransfer,drag,d,controller};
}

test("View Add supplies the destination and variant, Edit Add stays in the draft and unavailable bays disable Add",async()=>{
  const {app}=await windows(),sent=[];
  coordinator.install=(id,request)=>sent.push({id,...request});
  await press(app,"choosePreset",{presetKey:"gunTraining"});assert.equal(app.context.footer.disabled,false);
  press(app,"addChosen");assert.deepEqual(sent,[{id:uuid,...vehicleRequest("gunTraining",{destinationId:"facing:rear"})}]);
  app.setTarget(car,null,{destinationId:"wing:missing"});await app.render();
  assert.match(app.context.footer.reason,/No compatible bay/);
  await app.close();
  const staged=await windows({edit:true});
  await press(staged.app,"choosePreset",{presetKey:"gun"});press(staged.app,"addChosen");
  assert.equal(staged.app.context.staging,true);assert.equal(staged.d.changes.installs.length,1);assert.equal(sent.length,1);
});

test("dragover reads the session, forged JSON cannot stage and both surfaces redraw once at dragend",async()=>{
  const {app,root,bay,redraws,dataTransfer,drag,d}=await windows({edit:true});
  const initial=app.renders;
  drag();assert.equal(catalogueDragSession.targetUuid,uuid);assert.equal(catalogueDragSession.presetKey,"gun");
  const raw=dataTransfer.getData(CATALOGUE_DRAG_TYPE);
  dataTransfer.setData(CATALOGUE_DRAG_TYPE,"");
  assert.equal(fire(bay,"dragover",{dataTransfer}).defaultPrevented,true);
  for(const bad of ["{","null","[]",raw.repeat(200),JSON.stringify({...catalogueDragSession,options:{}}),
    JSON.stringify({...catalogueDragSession,variant:"laser"}),JSON.stringify({...catalogueDragSession,targetUuid:"other"})]){
    assert.equal(parseCatalogueDrop(bad),null);
    dataTransfer.setData(CATALOGUE_DRAG_TYPE,bad);fire(bay,"drop",{dataTransfer});assert.equal(d.dirty,false);
  }
  dataTransfer.setData(CATALOGUE_DRAG_TYPE,raw);fire(bay,"drop",{dataTransfer});fire(bay,"drop",{dataTransfer});
  assert.equal(d.changes.installs.length,1);assert.equal(d.virtualItems[0].system.mount,"left");
  await app.render();await tick();assert.equal(app.renders,initial);assert.equal(redraws.length,0);
  fire(root,"dragend");assert.equal(catalogueDragSession,null);assert.equal(parseCatalogueDrop(raw),null);
  assert.equal(app.renders,initial+1);assert.equal(redraws.length,1);
});

test("a View drop installs once, and a change of editor never converts a stale staged action to a direct write",async()=>{
  const w=await windows(),sent=[];
  coordinator.install=(id,request)=>sent.push(request);
  w.drag();fire(w.bay,"drop",{dataTransfer:w.dataTransfer});fire(w.root,"dragend");
  assert.deepEqual(sent,[vehicleRequest("gun",{destinationId:"facing:left"})]);
  const editor={};coordinator.attachDraft(uuid,editor,w.d);await tick();
  await press(w.app,"choosePreset",{presetKey:"gun"});w.drag();
  coordinator.detachDraft(uuid,editor);fire(w.bay,"drop",{dataTransfer:w.dataTransfer});fire(w.root,"dragend");await tick();
  press(w.app,"addChosen",{catalogueStaged:"true"});
  assert.equal(sent.length,1);assert.equal(w.d.dirty,false);
  w.controller.abort();fire(w.root,"focusin");assert.equal(w.previews.length,0);
});

test("Escape in the Blueprint document clears the shared preview and the Catalogue line",async()=>{
  const w=await windows();
  fire(w.root,"focusin");
  assert.ok(fire(w.bay.ownerDocument,"keydown",{key:"Escape"}).defaultPrevented);
  assert.equal(w.preview.hidden,true);assert.equal(w.previews.at(-1),null);
  assert.equal(fire(w.bay.ownerDocument,"keydown",{key:"Escape"}).defaultPrevented,false);
});

for(const event of ["updateUser","updateActor","forget"])test(event+" purges both retained surfaces during a drag before any deferred work",async()=>{
  const w=await windows({edit:true}),{app,root,announcer,preview,purges,previews}=w;
  fire(root,"focusin");assert.ok(!preview.hidden);announcer.textContent="Private";
  w.drag();await app.render();coordinator.touchDraft(uuid,app);
  if(event==="updateUser"){game.user=observer;emit(event,game.user);}
  else if(event==="updateActor"){car.testUserPermission=(_,level)=>level==="OBSERVER";emit(event,car);}
  else coordinator.forget(uuid);
  assert.equal(catalogueDragSession,null);assert.equal(coordinator.targetUuid,"");assert.equal(coordinator.activeDraft(uuid),null);
  assert.equal(purges.length,1);assert.equal(previews.at(-1),null);assert.equal(announcer.textContent,"");
  assert.ok(preview.hidden);assert.equal(preview.textContent,"");
  await tick();assert.equal(app.context.target.state,event==="forget"?"closed":"observer");
  assert.deepEqual(app.context.bays,[]);
});

test("preview persists across windows until Escape consumes the event, observers cannot preview or drag",async()=>{
  const w=await windows();
  fire(w.root,"pointerover");assert.match(w.preview.textContent,/Spaces \+1.*Weight \+200.*Cost/);
  fire(w.root,"pointerleave");assert.equal(w.preview.hidden,false);
  assert.equal(w.previews.at(-1).destinationId,"facing:rear");
  let stopped=false;
  const escape=fire(w.doc,"keydown",{key:"Escape",stopPropagation(){stopped=true;}});
  assert.ok(escape.defaultPrevented&&stopped);assert.equal(w.preview.hidden,true);assert.equal(w.previews.at(-1),null);
  assert.equal(fire(w.doc,"keydown",{key:"Escape"}).defaultPrevented,false);
  await w.app.close();
  const other=await windows({user:observer});
  fire(other.root,"focusin");assert.equal(other.preview.hidden,true);assert.equal(other.previews.length,0);
  assert.ok(other.drag().defaultPrevented);assert.equal(coordinator.targetUuid,"");
});
