// SPDX-License-Identifier: GPL-3.0-only
// The Equipment Catalogue window for a Driver (UI/UX Workbench spec §6, #963): what it lists, and what it does.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,setRuleset,driver,documents,owner,gm,observer,command,token,vehicle,scene} from "./support/gameplay-fixture.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalTerms} from "../module/data/also-called.mjs";
import {PUBLICATIONS,presetAllowed} from "../module/rules/publications.mjs";
import {COMPARE_LIMIT,catalogueView,focusFallback,loadPreview,takesFuse} from "../module/sheets/view-models/catalogue-vm.mjs";

const STRINGS=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
const t=(key,data={})=>{
  const value=key.split(".").reduce((at,part)=>at?.[part],STRINGS);
  assert.equal(typeof value,"string",`${key} has a text`);
  return value.replace(/\{(\w+)\}/g,(match,name)=>{assert.ok(name in data,`${key} is given ${name}`);return data[name];});
};
const ALL=new Set(Object.keys(PUBLICATIONS));
const view=(input={})=>catalogueView({t,sheetId:"cat",presets:PERSONAL_PRESETS,publications:ALL,termsOf:personalTerms,target:{state:"ready",name:"Pat"},...input});
const keysIn=result=>result.cards.flatMap(card=>[card.key,...card.variants.map(entry=>entry.key)]);
const GRENADE=Object.keys(PERSONAL_PRESETS).find(key=>takesFuse(PERSONAL_PRESETS[key]));

test("every allowed preset is under exactly one of the eight tabs, and All shows each once",()=>{
  const all=view(),everything=new Set(all.cards.map(card=>card.key));
  assert.equal(all.tabs.length,9);assert.equal(all.tabs.filter(tab=>tab.tabIndex===0).length,1);
  const open=view({expanded:everything});
  assert.deepEqual(keysIn(open).sort(),Object.keys(PERSONAL_PRESETS).filter(key=>presetAllowed(PERSONAL_PRESETS[key],ALL)).sort());
  const byTab=all.tabs.filter(tab=>tab.id!=="all").flatMap(tab=>keysIn(view({tab:tab.id,expanded:everything})));
  assert.deepEqual(byTab.sort(),keysIn(open).sort());
  const ids=open.cards.flatMap(card=>[card,...card.variants]).flatMap(entry=>[entry.chooseId,entry.pinId]);assert.equal(new Set(ids).size,ids.length);
});

test("a search looks in the variants too and says what a disabled book would add",()=>{
  const folded=view().cards.find(card=>card.variantsLabel);assert.equal(folded.open,false);assert.deepEqual(folded.variants,[]);
  const inner=view({expanded:new Set([folded.key])}).cards.find(card=>card.key===folded.key).variants.at(-1);
  const found=view({query:inner.name}).cards.find(card=>card.key===folded.key);assert.ok(found,"found through its variant");
  const none=view({query:"zzzz"});assert.equal(none.cards.length,0);assert.match(none.empty,/No search results/);
  const base=new Set(["classic-2014"]),less=view({publications:base});assert.ok(less.hidden);assert.ok(less.cards.length<view().cards.length);
  const gone=Object.keys(PERSONAL_PRESETS).find(key=>!presetAllowed(PERSONAL_PRESETS[key],base));
  const chosen=view({publications:base,selected:gone,pinned:[gone]});assert.equal(chosen.selected,"");assert.deepEqual(chosen.pinned,[]);
});

test("nothing can be added unless the Driver is ready and an entry is chosen; the reason is given",()=>{
  assert.equal(view().footer.disabled,true);assert.equal(view({selected:GRENADE}).footer.disabled,false);
  for(const state of ["locked","observer","draft","closed","none"]) {
    const closed=view({selected:GRENADE,target:{state,name:"Pat"}});assert.equal(closed.footer.disabled,true,state);assert.ok(closed.footer.reason,state);assert.ok(closed.target.message,state);
  }
  const block={text:"Half saved."},blocked=view({selected:GRENADE,queue:{block}});assert.equal(blocked.footer.disabled,true);assert.equal(blocked.target.block.text,"Half saved.");
  assert.equal(view({queue:{block},target:{state:"observer",name:"Pat"}}).target.block,null,"an observer is not shown the half-saved change");
  assert.ok(!JSON.stringify(view({target:{state:"closed",name:""}})).includes("Pat"));
});

test("fuse choices belong to the chosen grenade, and radio only with its books",()=>{
  const choices=input=>view({selected:GRENADE,...input}).cards.find(card=>card.fuse)?.fuse;
  assert.deepEqual(choices({radioAllowed:true}).choices.map(row=>row.value),["timer","impact","radio"]);
  const fallback=choices({fuse:"radio"});assert.deepEqual(fallback.choices.map(row=>[row.value,row.selected]),[["timer",true],["impact",false]]);assert.equal(fallback.timed,true);
  assert.equal(choices({fuse:"impact"}).timed,false);
  const plain=Object.keys(PERSONAL_PRESETS).find(key=>!takesFuse(PERSONAL_PRESETS[key]));assert.equal(view({selected:plain}).cards.some(card=>card.fuse),false);
});

test("a grenade folded under another entry gets its fuse choices too",()=>{
  const base=PERSONAL_PRESETS[GRENADE],presets={first:{...base,name:"First (one)"},second:{...base,name:"First (two)"}};
  const {cards}=view({presets,selected:"second",fuse:"impact"});
  const rows=cards.flatMap(card=>[card,...card.variants]);
  assert.deepEqual(rows.map(row=>[row.key,Boolean(row.fuse)]).sort(),[["first",false],["second",true]]);
  assert.equal(view({presets,selected:"second",fuse:"impact"}).fuse,"impact");
});

test("pins are limited, and focus moves to the row that took the place of a lost one",()=>{
  const keys=view().cards.slice(0,COMPARE_LIMIT+1).map(card=>card.key),full=view({pinned:keys});
  assert.equal(full.compare.length,COMPARE_LIMIT);assert.equal(full.cards[COMPARE_LIMIT].pinDisabled,true);assert.equal(full.cards[0].pinDisabled,false);
  assert.equal(focusFallback(["a","b","c"],["a","b","c"],"b"),"b");assert.equal(focusFallback(["a","b","c"],["a","c"],"b"),"c");
  assert.equal(focusFallback(["a","b"],["a"],"b"),"a");assert.equal(focusFallback(["a"],[],"a"),null);
  assert.equal(loadPreview({now:1,after:6,limit:6},"X",t).tone,"warn");assert.equal(loadPreview({refusal:"No."},"X",t).text,"X: No.");
});

// --- The window -----------------------------------------------------------------------------------------------------------
// A stand-in for ApplicationV2 that records redraws; the page itself is checked live and by the rendered-sheet check.
const redraws=[];
class Base {
  static DEFAULT_OPTIONS={};
  rendered=false;element=null;
  get id(){return this.constructor.DEFAULT_OPTIONS.id;}
  async _prepareContext(){return {};}
  async render(options={}){this.rendered=true;redraws.push(options.parts??"all");this.context=await this._prepareContext(options);return this;}
  async close(){this.rendered=false;this._onClose({});return this;}
  _onClose(){}
}
let hookId=0;
globalThis.foundry??={};
async function load() {
  globalThis.foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class},instances:new Map()};
  globalThis.Hooks??={on:()=>++hookId,off(){}};
  return import("../module/sheets/equipment-catalogue.mjs");
}
const press=(app,name,dataset={})=>app.constructor.DEFAULT_OPTIONS.actions[name].call(app,{},{dataset,disabled:false,matches:()=>false,closest:()=>null});
beforeEach(()=>{
  resetGameplay();redraws.length=0;
  globalThis.game.i18n={localize:key=>t(key),format:(key,data)=>t(key,data)};
  globalThis.fromUuidSync=uuid=>documents.get(uuid)??null;
});
async function openOn(actor,user=owner) {
  const {EquipmentCatalogueApp}=await load();globalThis.game.user=user;
  const app=EquipmentCatalogueApp.open(actor),sent=[];
  app.coordinator.install=(uuid,install)=>{sent.push({uuid,...install});return Promise.resolve({status:"complete"});};
  await new Promise(setImmediate);
  return {app,sent};
}

test("choosing and adding sends the chosen entry, its options and its place to the Driver the window is on",async()=>{
  const actor=driver("Pat"),{app,sent}=await openOn(actor);
  assert.equal(app.context.target.state,"ready");assert.equal(app.coordinator.targetUuid,actor.uuid);
  press(app,"addChosen");assert.equal(sent.length,0,"nothing chosen yet");
  await press(app,"choosePreset",{presetKey:GRENADE});assert.equal(app.context.selection.key,GRENADE);
  press(app,"addChosen");
  assert.deepEqual(sent,[{uuid:actor.uuid,presetKey:GRENADE,destinationId:"carried",options:{grenadeDelay:1},label:PERSONAL_PRESETS[GRENADE].name}]);
  await press(app,"chooseTab",{tabId:"armor-protection"});assert.deepEqual(redraws.at(-1),["tabs","results","footer"]);assert.equal(app.context.tab,"armor-protection");
  await app.close();assert.equal(app.coordinator.targetUuid,"");
});

test("the Catalogue keeps a Deluxe zero-second timer through Add and rechecks the minimum in Classic",async()=>{
  setRuleset("deluxe-1985");
  const {app,sent}=await openOn(driver("Pat"));
  await press(app,"choosePreset",{presetKey:GRENADE});
  const delays=()=>app.context.cards.find(card=>card.fuse).fuse.delays;
  assert.deepEqual(delays().map(row=>row.value),[0,1,2,3,4,5]);
  app.element=Object.assign(new EventTarget(),{dataset:{catalogueOption:"delay"},value:"0",ownerDocument:{activeElement:null,defaultView:{}},
    contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]});
  await app._onRender(app.context,{});
  app.element.dispatchEvent(new Event("change"));await new Promise(setImmediate);
  assert.deepEqual(delays().find(row=>row.selected),{value:0,label:"0 seconds",selected:true});
  press(app,"addChosen");assert.deepEqual(sent[0].options,{grenadeDelay:0});
  setRuleset("classic-2014");
  press(app,"addChosen");assert.deepEqual(sent[1].options,{grenadeDelay:1});
  await app.render();
  assert.deepEqual(delays().map(row=>row.value),[1,2,3,4,5]);
  assert.equal(delays().find(row=>row.selected).label,"1 second");
  await app.close();
});

test("closing gives the focus back, also to a button that was redrawn meanwhile",async()=>{
  const {EquipmentCatalogueApp}=await load(),actor=driver("Pat"),focused=[],button=(name,isConnected)=>({id:"add",isConnected,focus(){focused.push(name);}});
  globalThis.game.user=owner;
  const page={getElementById:id=>id==="add"?button("new",true):null};
  for(const opener of [button("same",true),button("gone",false)]){const app=EquipmentCatalogueApp.open(actor,{opener:Object.assign(opener,{ownerDocument:page})});await new Promise(setImmediate);await app.close();}
  assert.deepEqual(focused,["same","new"]);
});

test("a viewer browses without adding, a stranger gets no name, and an encounter locks the loadout",async()=>{
  const actor=driver("Pat");
  let {app}=await openOn(actor,observer);assert.equal(app.context.target.state,"observer");await app.close();
  actor.testUserPermission=user=>user.isGM;
  ({app}=await openOn(actor,observer));assert.equal(app.context.target.state,"none");assert.ok(!JSON.stringify(app.context.target).includes("Pat"));await app.close();
  delete actor.testUserPermission;game.user=gm;const car=vehicle("Car",actor);game.actors.push(car);await command("build",car);token(car,0,0,0);canvas.scene=scene;await command("start");
  ({app}=await openOn(actor,gm));assert.equal(app.context.target.state,"locked");assert.equal(app.context.footer.disabled,true);await app.close();
});

test("a Driver who is deleted, or no longer visible, leaves nothing on screen or in the queue at once",async()=>{
  for(const lose of [actor=>{documents.delete(actor.uuid);return "deleteActor";},actor=>{actor.testUserPermission=user=>user.isGM;return "updateActor";}]) {
    const listeners=new Map(),keep=globalThis.Hooks;
    globalThis.Hooks={on:(name,callback)=>{listeners.set(name,callback);return ++hookId;},off(){}};
    const actor=driver("Pat"),{app}=await openOn(actor,observer),forgotten=[];
    const removed=[],nodes=[{textContent:"Pat"}];
    app.element=Object.assign(new EventTarget(),{dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:selector=>selector==="[data-target-private]"?[{remove:()=>removed.push(1)}]:selector.includes("data-sheet-announcer")?nodes:[]});
    app.element.ownerDocument={activeElement:null,defaultView:{}};
    await app._onRender({},{});
    app.coordinator.forget=uuid=>forgotten.push(uuid);
    listeners.get(lose(actor))(actor);
    assert.deepEqual(forgotten,[actor.uuid]);assert.equal(removed.length,1);assert.equal(nodes[0].textContent,"");
    assert.equal((await app._prepareContext({})).target.state,"closed");
    delete app.coordinator.forget;app.element=null;await app.close();globalThis.Hooks=keep;
  }
});
