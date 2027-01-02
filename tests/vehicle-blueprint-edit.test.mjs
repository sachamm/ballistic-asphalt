// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,setRuleset,driver,documents,owner,gm,vehicle} from "./support/gameplay-fixture.mjs";
import {rulesetBadge} from "../module/sheets/ruleset-view.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {buildVehicleSchematicVM} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {blueprintEditView,designFields} from "../module/sheets/view-models/blueprint-edit-vm.mjs";
import {actorVersion} from "../module/services/operation-receipts.mjs";
import {resolveGmQuery} from "../module/services/gameplay.mjs";
import {workshopCoordinator as coordinator,catalogueDragSession} from "../module/sheets/workshop-coordinator.mjs";

const en=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
function t(key,data={}){
  const value=key.split(".").reduce((v,k)=>v?.[k],en);
  assert.equal(typeof value,"string",key);
  return value.replace(/\{(\w+)\}/g,(_,k)=>data[k]);
}
const settle=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate);};
let app,actor,level,policy,editable,answers,requests,hooks,reply,dialogs;
class Root extends EventTarget {
  dataset={};alert={};announcer={};preview={dataset:{}};bay={dataset:{catalogueDestination:"facing:front"},classList:{toggle:(key,on)=>this.bay[key]=on}};
  ownerDocument=Object.assign(new EventTarget(),{getElementById:id=>({focus:()=>{this.focused=id;}})});
  closest(selector){return selector==="[data-catalogue-destination]"?this.bay:null;}
  querySelectorAll(selector){
    if(selector.includes("application-part"))return this.page&&(!selector.includes("=")||selector.includes('"'+this.page.dataset.applicationPart+'"'))?[this.page]:[];
    if(selector.includes("catalogue-destination"))return [this.bay];
    return [this.alert,this.announcer];
  }
  querySelector(selector){return selector.includes("alert")?this.alert:selector.includes("announcer")?this.announcer:selector.includes("preview")?this.preview:null;}
}
class Base {
  static DEFAULT_OPTIONS={};
  element=new Root();id="bp";rendered=true;renders=0;submits=0;
  get isEditable(){return editable;}
  _configureRenderOptions(options){options.parts=Object.keys(this._configureRenderParts(options));}
  _configureRenderParts(){return this.constructor.PARTS;}
  async _prepareContext(){return {document:this.document};}
  _replaceHTML(result,root){
    const name=Object.keys(result)[0];
    root.page={dataset:{applicationPart:name},context:result[name],remove:()=>{root.page=null;}};
  }
  queue=Promise.resolve();
  render(options={}){
    return this.queue=this.queue.then(async()=>{
      if(!this.rendered)return;
      this._configureRenderOptions(options);
      const context=await this._prepareContext(options);
      this._replaceHTML({[options.parts[0]]:context},this.element,options);
      this.renders++;
      await this._onRender(context,options);
    });
  }
  async submit(){this.submits++;}
  async close(){this.rendered=false;this.element=null;}
}
const applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class,
  DialogV2:{wait:async config=>{dialogs.push(config);return answers.shift();}}},sheets:{ActorSheetV2:Base,ItemSheetV2:Base},instances:new Map()};
globalThis.foundry={applications};
const {VehicleBlueprintSheet}=await import("../module/sheets/vehicle-blueprint.mjs");
const {EquipmentCatalogueApp,CATALOGUE_ID}=await import("../module/sheets/equipment-catalogue.mjs");
const act=(key,dataset={})=>VehicleBlueprintSheet.DEFAULT_OPTIONS.actions[key].call(app,{},{dataset});
const page=()=>app.element?.page?.dataset.applicationPart;
const view=()=>app.element.page.context.view;
const fire=(name,data)=>{for(const fn of hooks.get(name)??[])fn(data);};
const change=async(key,value)=>{
  app._fieldChange({dataset:{design:key},value:String(value),valueAsNumber:Number(value),checked:value===true});
  await settle();
};
async function edit(){
  await act("editBuild");await settle();
  assert.equal(page(),"edit");
  assert.equal(coordinator.activeDraft(actor.uuid),app._draft);
}
beforeEach(async()=>{
  resetGameplay();level=3;editable=true;policy="theatre-of-mind";answers=[];requests=[];dialogs=[];hooks=new Map();
  foundry.applications=applications;
  game.user=owner;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="workshopPolicy"?policy:get(scope,key);
  const person=driver("Pat");actor=vehicle("Roadster",person);game.actors.push(person,actor);
  actor.testUserPermission=(_,asked)=>level>=({OWNER:3,OBSERVER:2}[asked]??asked);
  globalThis.fromUuidSync=uuid=>documents.get(uuid);
  globalThis.Hooks={...Hooks,on:(name,fn)=>{hooks.set(name,[...hooks.get(name)??[],fn]);return fn;},off(){}};
  game.i18n={localize:t,format:t};
  globalThis.ChatMessage={create:async data=>({id:"message",...data})};
  reply=()=>({status:"complete",text:"Saved."});
  game.users.activeGM={id:"otherGM",query:async(_,request)=>{requests.push(request);return reply(request);}};
  app=new VehicleBlueprintSheet();app.document=actor;
  await app.render();
});
afterEach(()=>{
  applications.instances.clear();app._disposeLifecycle();coordinator.forget(actor.uuid);coordinator.endDrag();
});

test("Blueprint keeps a separate Edit part inaccessible to observers",async()=>{
  assert.deepEqual(Object.keys(VehicleBlueprintSheet.PARTS),["view","edit","public"]);
  level=2;await app.render({parts:["edit"]});await act("editBuild");await settle();
  assert.equal(page(),"public");assert.equal(app._draft,null);assert.equal(view().editLabel,undefined);assert.ok(!("ruleset" in view()));
});

for(const ruleset of ["classic-2014","deluxe-1985"])test("private View and Edit show the current edition and offer its bodies: "+ruleset,async()=>{
  setRuleset(ruleset);await app.render();
  assert.deepEqual(view().ruleset,rulesetBadge(ruleset));
  await edit();
  assert.deepEqual(view().ruleset,rulesetBadge(ruleset));
  const bodies=view().fields.find(field=>field.key==="body").options.map(row=>row.value);
  assert.ok(bodies.includes("midsize"));
  assert.equal(bodies.includes("sedan"),ruleset==="classic-2014");
  assert.ok(!bodies.includes("trailerMini"));
});

test("the Deluxe Builder checks trailer books and keeps an otherwise excluded saved body",()=>{
  const options=body=>designFields({system:{design:{body}},access:{},t,ruleset:"deluxe-1985",publications:new Set(["compendium-2e-1990"])})
    .find(field=>field.key==="body").options;
  const offered=options("midsize").map(row=>row.value);
  assert.ok(offered.includes("trailerMini")&&offered.includes("semiFlatbed"));
  for(const body of ["sedan","semiDualFlatbed"]){
    assert.ok(!offered.includes(body));
    assert.equal(options(body).find(row=>row.selected).value,body);
  }
});

test("all bodies have a family choice, active armor, craft controls and exactly 45 offer movable crates",()=>{
  let offered=0;
  for(const body of Object.keys(BODIES)){
    const system={design:{body}},vm=buildVehicleSchematicVM({vehicle:{system},mode:"edit"});
    const input={system,vm,t,ruleset:"classic-2014",access:{canEditStructure:true},publications:new Set(["compendium-2e-1990"]),step:2,changes:{installs:[]},errors:[],crewName:()=>""};
    const result=blueprintEditView(input),fields=designFields(input);
    assert.doesNotThrow(()=>designFields({...input,ruleset:"deluxe-1985"}),body);
    assert.equal(fields.find(f=>f.key==="body").options.length,67);
    assert.deepEqual(result.boards[0].cells.map(c=>c.facing),vm.facings.map(f=>f.facing));
    if(result.crates)offered++;
    const required={boat:"hydrofoils",hovercraft:"thrustFans",helicopter:"extraMainBlades",truck:"bed",bus:"luxuryPassengers",trike:"reversed",cycle:"windShell",racing:"plant",bigRig:"tire",carTrailer:"tire"};
    if(required[vm.family])assert.ok(fields.some(f=>f.key===required[vm.family]),body);
  }
  assert.equal(offered,45);
});

test("review cancels verbatim or commits together, each step redraws the same draft, undo and discard stay local",async()=>{
  const before=actorVersion(actor);
  await edit();await change("budget",15000);
  const draft=app._draft,old=draft.changes;
  await change("body","pickup");
  assert.equal(view().review.groups.length,4);
  const labels=view().review.groups.flatMap(group=>group.entries);
  assert.ok(labels.some(label=>label.includes("Front")));
  assert.ok(labels.every(label=>!label.includes("armor.")));
  assert.deepEqual(draft.changes,old);
  await act("cancelBody");assert.deepEqual(draft.changes,old);
  await change("body","pickup");await act("acceptBody");await settle();
  assert.equal(app.element.focused,app.id+"-heading");
  assert.equal(draft.system.design.body,"pickup");
  for(let step=2;step<=6;step++){
    await act("builderStep",{step});assert.equal(view().step,step);assert.equal(app._draft,draft);
    if(step===2)await change("tire","solid");
    if(step===4)app._fieldChange({dataset:{armor:"armor",face:"front",layer:"max"},valueAsNumber:12});
  }
  assert.equal(draft.system.armor.front.max,12);assert.equal(draft.system.design.tire,"solid");
  act("undoBuild");assert.equal(draft.system.armor.front.max,20);
  answers.push("Discard");await act("discardBuild");assert.equal(page(),"view");
  assert.equal(coordinator.hasDraft(actor.uuid),false);assert.equal(draft.dirty,false);assert.equal(actorVersion(actor),before);
});

test("correcting an invalid number clears the live alert even at the original value",async()=>{
  await edit();
  const budget=app._draft.system.design.budget;
  await change("budget",1.5);
  assert.match(app.element.alert.textContent,/whole number/);
  await change("budget",budget);
  assert.equal(app.element.alert.textContent,"");
});

test("crew movement uses interiorOrder and cannot move the rear plant",async()=>{
  await actor.createEmbeddedDocuments("Item",[{type:"component",name:"Spare",system:{kind:"reservePlant",location:"cargoPlant"}}]);
  await edit();await act("builderStep",{step:3});
  assert.equal(view().crates.at(-1).locked,true);
  act("moveCrate",{index:"1",delta:"-1"});await settle();
  assert.equal(app._draft.system.design.interiorOrder,"crew-powerPlant-cargo");
  act("moveCrate",{index:2,delta:1});act("moveCrate",{index:3,delta:-1});await settle();
  assert.equal(app._draft.system.design.interiorOrder,"crew-powerPlant-cargo");
  act("moveCrate",{index:0,delta:1});assert.equal(app._draft.system.design.interiorOrder,"powerPlant-crew-cargo");
});

test("only the GM can rebuild a locked chassis or reset a build, and reset leaves service untouched",async()=>{
  actor.system.initialized=true;actor.system.service={log:[{text:"repair"}]};
  await edit();await act("builderStep",{step:2});
  assert.ok(view().fields.find(f=>f.key==="chassis").locked);
  await change("chassis","heavy");assert.equal(app._draft.system.design.chassis,"standard");
  await act("resetBuild");assert.equal(requests.length,0);
  game.user=gm;await app.render();
  assert.equal(view().fields.find(f=>f.key==="chassis").locked,false);
  await change("chassis","heavy");assert.equal(app._draft.system.design.chassis,"heavy");
  answers.push("Cancel","Reset");await act("resetBuild");assert.equal(requests.length,0);
  reply=request=>{game.users.activeGM=gm;return resolveGmQuery(request,{user:gm});};
  await act("resetBuild");assert.equal(requests[0].action,"workshopResetBuild");
  assert.equal(page(),"view",app._status);assert.equal(actor.system.initialized,false);assert.deepEqual(actor.system.service.log,[{text:"repair"}]);
});

function drag(){
  coordinator.lockTarget(actor.uuid);
  const transfer={setData(_,data){this.data=data;},getData(){return this.data;}};
  assert.equal(coordinator.startDrag(actor.uuid,"gun",transfer),true);
  return type=>app.element.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{dataTransfer:transfer}));
}
test("live drag previews and add use the attached draft, defer both redraws and reject altered transfers",async()=>{
  await edit();await act("builderStep",{step:5});
  coordinator.lockTarget(actor.uuid);await settle();
  coordinator.preview(actor.uuid,{presetKey:"gun",destinationId:"facing:front",text:"Delta"});
  const root=app.element;
  assert.equal(root.preview.textContent,"Delta");assert.ok(root.bay["ba-bay--hover"]);
  const send=drag(),before=app.renders;
  root.bay.dataset.catalogueDestination="interior";send("dragover");assert.ok(root.bay["ba-bay--drag-invalid"]);
  root.bay.dataset.catalogueDestination="facing:front";
  send("dragover");assert.ok(root.bay["ba-bay--drag-valid"]);
  let catalogueDraws=0;
  const catalogue=new EquipmentCatalogueApp();
  catalogue.setTarget(actor,null,{mode:"edit"});
  const base=Base.prototype.render;
  Base.prototype.render=function(...args){if(this===catalogue){catalogueDraws++;return Promise.resolve(this);}return base.apply(this,args);};
  try{
    await app.render();await catalogue.render();await catalogue.render();
    assert.equal(app.renders,before);assert.equal(catalogueDraws,0);
    const dataTransfer={getData:()=>JSON.stringify({...catalogueDragSession,targetUuid:"Actor.other"})};
    root.dispatchEvent(Object.assign(new Event("drop",{cancelable:true}),{dataTransfer}));
    assert.equal(app._draft.changes.installs.length,0);assert.match(root.alert.textContent,/does not match/);
    send("drop");send("drop");assert.equal(app._draft.changes.installs.length,1);
    assert.equal(actor.items.length,0);assert.equal(requests.length,0);
    coordinator.endDrag();await settle();assert.equal(catalogueDraws,1);assert.ok(app.renders>before);
    assert.equal(view().staged.length,1);
    act("removeInstall",{index:"0"});assert.equal(app._draft.changes.installs.length,0);
    act("undoBuild");assert.equal(app._draft.changes.installs.length,1);
    act("undoBuild");assert.equal(app._draft.changes.installs.length,0);
  }finally{Base.prototype.render=base;}
});

test("relock preserves read-only edits, privilege loss during a deferred dirty drag purges synchronously",async()=>{
  actor.system.initialized=true;policy="campaign-locked";actor.flags={"ballistic-asphalt":{workshopOpen:true}};
  await edit();await change("budget",12000);
  const draft=app._draft;
  actor.flags["ballistic-asphalt"].workshopOpen=false;fire("updateActor",actor);await settle();
  assert.equal(page(),"edit");assert.equal(view().readOnly,true);assert.equal(app._draft,draft);
  await change("budget",1);assert.equal(draft.system.design.budget,12000);
  answers.push("Stay");await app.close();assert.equal(app._draft,draft);assert.equal(requests.length,0);
  assert.deepEqual(dialogs.pop().buttons.map(b=>b.action),["Discard","Stay"]);
  actor.flags["ballistic-asphalt"].workshopOpen=true;await app.render();drag();await app.render();
  level=2;fire("updateActor",actor);
  assert.equal(page(),undefined);assert.equal(app._draft,null);assert.equal(catalogueDragSession,null);
  assert.equal(coordinator.hasDraft(actor.uuid),false);assert.equal(coordinator.targetUuid,"");
  await settle();assert.equal(page(),"public");assert.deepEqual(Object.keys(app.element.page.context),["view"]);
  assert.ok(!JSON.stringify(view()).includes("12000"));
  await app.close();assert.equal(app.submits,0);assert.equal(dialogs.length,0);
});

test("returning to the narrow Blueprint keeps the same draft, Catalogue selection and destination",async()=>{
  await edit();await act("builderStep",{step:5});
  const draft=app._draft,catalogue=new EquipmentCatalogueApp(),actions=EquipmentCatalogueApp.DEFAULT_OPTIONS.actions;
  catalogue.render=async()=>{catalogue.context=await catalogue._prepareContext({});};
  applications.instances.set(CATALOGUE_ID,catalogue);
  let front=0;app.bringToFront=()=>front++;
  act("openCatalogue",{destination:"facing:rear"});await settle();
  await actions.choosePreset.call(catalogue,{},{dataset:{presetKey:"gun"}});
  assert.ok(catalogue.context.returnBlueprint);
  actions.returnBlueprint.call(catalogue);assert.equal(front,1);
  act("openCatalogue");await settle();
  assert.equal(catalogue.context.selected,"gun");assert.equal(catalogue.context.destination,"facing:rear");
  assert.equal(app._draft,draft);assert.equal(view().step,5);
});

test("an encounter locks the existing draft even for a GM, and ending it permits edits again",async()=>{
  game.user=gm;let active=false;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="encounter"?{...get(scope,key),active}:get(scope,key);
  await edit();await change("budget",15000);const draft=app._draft;
  active=true;fire("ballisticAsphaltEncounterChanged");await settle();
  assert.equal(view().readOnly,true);await change("budget",2);
  assert.equal(draft.system.design.budget,15000);assert.equal(requests.length,0);
  active=false;fire("ballisticAsphaltEncounterChanged");await settle();
  assert.equal(view().readOnly,false);assert.equal(app._draft,draft);
});

test("lost visibility invalidates a pending close decision",async()=>{
  await edit();await change("budget",15000);
  const prompt=Promise.withResolvers();answers.push(prompt.promise);
  const closing=app.close();await settle();
  level=0;fire("updateUser",game.user);await settle();
  assert.equal(app.element,null);assert.equal(coordinator.hasDraft(actor.uuid),false);
  prompt.resolve("SaveClose");await closing;assert.equal(requests.length,0);
});

test("armor sub-boards follow the frame and bed and undo restores removed maxima",async()=>{
  await edit();const draft=app._draft;
  draft.proposeBody("cycleHeavy",{plant:"cycle3",sidecar:"heavySidecar",sidecarSuspension:"light"});draft.accept();
  draft.setArmor("sidecarArmor","front",{max:7,metalMax:1});
  await act("builderStep",{step:4});
  assert.equal(view().boards[1].section,"sidecarArmor");assert.equal(view().boards[1].cells[0].max,7);
  draft.editDesign({sidecar:""});assert.doesNotThrow(()=>draft.system);draft.undo();
  assert.equal(draft.system.sidecarArmor.front.metalMax,1);
  draft.proposeBody("cabOverEngine",{bed:"open",bedBox:true});draft.accept();
  draft.setArmor("bedBoxArmor","rear",{max:8});await app.render();
  assert.equal(view().boards[1].section,"bedBoxArmor");
  draft.editDesign({bedBox:false});assert.doesNotThrow(()=>draft.system);draft.undo();
  assert.equal(draft.system.bedBoxArmor.rear.max,8);
});

test("removing a staged weapon cannot silently move its hardware to another gun",async()=>{
  await edit();
  const draft=app._draft;
  draft.stage({presetKey:"gun"});draft.stage({presetKey:"gun",destinationId:"facing:rear"});
  draft.stage({presetKey:"magazine",hostItemId:"draft-1"});
  const original=draft.changes;
  assert.throws(()=>draft.removeInstall(1),/retained host/);assert.deepEqual(draft.changes,original);
  draft.removeInstall(0);
  assert.equal(draft.changes.installs[1].hostItemId,"draft-0");
  assert.equal(draft.virtualItems[0].system.mount,"rear");assert.equal(draft.virtualItems[0].system.magazines.length,1);
});

test("a staged install and a structural change commit together through the GM and deploy from View",async()=>{
  await edit();await change("budget",15000);await act("builderStep",{step:5});
  drag()("drop");coordinator.endDrag();await settle();
  assert.equal(requests.length,0);assert.equal(actor.items.length,0);
  reply=async request=>{
    const previous=game.user,active=game.users.activeGM;
    game.user=gm;game.users.activeGM=gm;
    try{return await resolveGmQuery(request,{user:owner});}
    finally{game.user=previous;game.users.activeGM=active;}
  };
  answers.push("Build");await act("saveBuild");await settle();
  assert.equal(page(),"view",app._status);assert.equal(actor.system.initialized,true);
  assert.equal(actor.system.design.budget,15000);assert.equal(actor.items.filter(i=>i.type==="weapon").length,1);
  assert.equal(requests[0].payload.installs.length,1);
  reply=()=>({status:"complete",text:"Deployed."});await act("deployToken");assert.equal(requests.at(-1).action,"deployOwnedToken");
});

test("lost replies freeze the exact proposal until a successful retry, including Catalogue staging",async()=>{
  await edit();await change("budget",15000);
  answers.push("Cancel","Build");await act("saveBuild");assert.equal(requests.length,0);
  reply=()=>{throw new Error("Operation has timed out");};
  await act("saveBuild");assert.equal(requests[0].action,"workshopSave");
  assert.ok(view().recovery.retry);assert.ok(requests[0].payload.operationId);assert.equal(requests[0].payload.baseActorVersion,actorVersion(actor));
  await change("budget",2);act("undoBuild");assert.equal(app._draft.system.design.budget,15000);
  assert.throws(()=>coordinator.stagePreset(actor.uuid,{presetKey:"gun",destinationId:"facing:front"}),/current operation/);
  reply=()=>({status:"complete",text:"Built."});await act("recoverBuild",{mode:"retry"});
  assert.deepEqual(requests[1],requests[0]);assert.equal(page(),"view");assert.equal(view().editLabel,"Return to Edit");
  assert.equal(app._draft,null);
});

test("partial requires reconciliation and refuses a new save, including after failed Finish",async()=>{
  await edit();await change("budget",15000);answers.push("Build","Finish","Finish");
  reply=()=>({status:"partial",text:"Interrupted."});await act("saveBuild");
  assert.ok(view().recovery.finish);assert.ok(view().readOnly);
  await act("saveBuild");await act("recoverBuild",{mode:"retry"});assert.equal(requests.length,1);
  reply=()=>{throw new Error("Refused");};await act("recoverBuild",{mode:"finish"});
  assert.equal(requests[1].action,"reconcileInstall");assert.equal(requests[1].payload.operationId,requests[0].payload.operationId);
  assert.ok(view().recovery.finish);
  for(const outcome of ["refused","not-found"]){
    reply=()=>({status:"complete",outcome,text:"Unresolved."});
    await act("recoverBuild",{mode:"check"});
    assert.ok(view().recovery.finish);assert.equal(view().readOnly,true);
    assert.equal(app._pending.payload.operationId,requests[0].payload.operationId);
  }
  reply=()=>({status:"complete",outcome:"complete",text:"Finished."});
  await act("recoverBuild",{mode:"finish"});assert.equal(page(),"view");
});

test("a disconnected owner can close, then resume the exact frozen save even after a relock",async()=>{
  await edit();await change("budget",15000);
  answers.push("Build","Stay","ClosePending");
  reply=()=>{throw new Error("Operation has timed out");};
  await act("saveBuild");const active=game.users.activeGM;game.users.activeGM=null;
  await app.close();assert.ok(app.rendered);
  await app.close();assert.equal(app.rendered,false);assert.equal(coordinator.activeDraft(actor.uuid),null);
  assert.equal(coordinator.blockOf(actor.uuid).operationId,requests[0].payload.operationId);
  assert.throws(()=>coordinator.install(actor.uuid,{presetKey:"gun"}));
  policy="campaign-locked";actor.system.initialized=true;
  app=new VehicleBlueprintSheet();app.document=actor;await app.render();
  assert.equal(view().editLabel,"Resume build recovery");
  await edit();assert.equal(view().step,6);assert.equal(view().readOnly,true);
  assert.equal(app._draft.system.design.budget,15000);assert.deepEqual(app._pending.payload,requests[0].payload);
  game.users.activeGM=active;reply=()=>({status:"complete",outcome:"complete",text:"Built."});
  await act("recoverBuild",{mode:"check"});assert.equal(page(),"view");
  assert.equal(coordinator.buildRecovery(actor.uuid),null);assert.equal(coordinator.blockOf(actor.uuid),null);
});

test("privilege loss purges recovery even when the editor has closed",async()=>{
  await edit();answers.push("Build","ClosePending");
  reply=()=>({status:"partial",text:"Unfinished."});
  await act("saveBuild");await app.close();
  assert.ok(coordinator.buildRecovery(actor.uuid));
  level=2;coordinator.forget(actor.uuid);
  assert.equal(coordinator.buildRecovery(actor.uuid),null);assert.equal(coordinator.blockOf(actor.uuid),null);
});

test("Catalogue reconciliation updates a closed Blueprint without leaving a second block behind",async()=>{
  await edit();answers.push("Build","ClosePending");
  reply=()=>{throw new Error("Operation has timed out");};
  await act("saveBuild");await app.close();
  reply=()=>({status:"partial",text:"Finish the build."});
  await coordinator.reconcile(actor.uuid);
  assert.equal(coordinator.blockOf(actor.uuid).status,"partial");
  app=new VehicleBlueprintSheet();app.document=actor;await app.render();await edit();
  assert.ok(view().recovery.finish);assert.equal(view().recovery.retry,false);
  reply=()=>({status:"complete",text:"Finished."});answers.push("Finish");
  await act("recoverBuild",{mode:"finish"});assert.equal(page(),"view");
  assert.equal(coordinator.blockOf(actor.uuid),null);
});

test("paid inventory consumes capacity and a validation error jumps back to armor",async()=>{
  actor.system.service={armorStock:[{stockId:"stock1",body:"midsize",category:"armor",paid:true,facing:"front",layer:"plastic",armorType:"plastic",totalPoints:999,remainingPoints:999,purchaseCost:100}]};
  await edit();await act("builderStep",{step:6});
  assert.equal(app._draft.validate().valid,true);
  assert.equal(view().canSave,false);assert.ok(view().stock.length);
  const problem=view().problems[0];assert.match(problem.message,/weight|load|armor/i);
  await act("builderStep",{step:problem.step,focus:problem.target});
  assert.equal(view().step,4);assert.match(app.element.focused,/armor/i);
  await act("saveBuild");assert.equal(requests.length,0);
});

for(const answer of ["Stay","Discard","SaveClose","revoked","read-only"])test("dirty close — "+answer,async()=>{
  await edit();await change("budget",15000);
  if(answer==="revoked")level=0;
  if(answer==="read-only")editable=false;
  answers.push(answer);await app.close();
  assert.equal(dialogs.length,level===0||!editable?0:1);
  assert.equal(requests.length,answer==="SaveClose"?1:0);
  assert.equal(app.rendered,answer==="Stay");assert.equal(app.submits,0);
  assert.equal(coordinator.hasDraft(actor.uuid),answer==="Stay");
});

function configure(row,values){
  const root={dataset:{configRow:row.key,version:view().configVersion},querySelectorAll:()=>Object.entries(values).map(([key,value])=>({
    dataset:{configField:key},value:String(value),checked:value===true,valueAsNumber:Number(value)
  }))};
  return VehicleBlueprintSheet.DEFAULT_OPTIONS.actions.configureVehicle.call(app,{}, {closest:()=>root});
}

test("saved setup uses GM queries for crew and never sends controls from public, locked, encounter or draft pages",async()=>{
  const row=view().configuration.find(r=>r.action==="crew"),values={person:actor.system.crew[0].actorId,role:"gunner"};
  await configure(row,values);
  assert.equal(requests[0].action,"crew");
  assert.deepEqual(requests[0].payload,values);
  level=2;await app.render();await settle();
  assert.equal(page(),"public");
  assert.equal(view().configuration,undefined);
  assert.equal(app._publicView().configuration,undefined);
  await configure(row,values);
  level=3;editable=false;await app.render();await configure(row,values);
  assert.equal(view().configuration,undefined);
  editable=true;
  const get=game.settings.get;
  let active=true;
  game.settings.get=(scope,key)=>key==="encounter"?{...get(scope,key),active}:get(scope,key);
  await app.render();await configure(row,values);
  assert.equal(view().configuration,undefined);
  active=false;await app.render();await edit();await configure(row,values);
  assert.equal(view().configuration,undefined);
  assert.equal(requests.length,1);
});

test("stock replacement requires confirmation and a permitted design, then submits a pending command",async()=>{
  const messages=[];
  ChatMessage.create=async data=>{messages.push(data);return data;};
  const row=view().configuration.find(r=>r.action==="stockDesign");
  const design=row.fields[0].options[0].value;
  await configure(row,{design,replace:false});
  assert.match(app.element.alert.textContent,/confirm/);
  await configure(row,{design:"absent",replace:true});
  assert.equal(messages.length,0);
  await configure(row,{design,replace:true,paid:true});
  assert.equal(messages.length,1);
  const {command,status}=messages[0].flags["ballistic-asphalt"];
  assert.equal(status,"pending");assert.equal(command.action,"stockDesign");
  assert.deepEqual(command.payload,{design});assert.equal(command.actorUuid,actor.uuid);
  assert.equal(requests.length,0);
  actor.system.initialized=true;await app.render();
  await configure(row,{design,replace:true});
  assert.equal(messages.length,1);
});

test("a draft or permission change during command redraw prevents dispatch",async()=>{
  const row=view().configuration.find(r=>r.action==="crew");
  const running=configure(row,{person:actor.system.crew[0].actorId,role:"driver"});
  editable=false;await running;
  assert.equal(requests.length,0);
  assert.match(app.element.alert.textContent,/permissions/);
});

test("a vehicle changed since the setup panel rendered needs a fresh review",async()=>{
  const row=view().configuration.find(r=>r.action==="crew");
  actor.system.design.budget=123;
  await configure(row,{person:actor.system.crew[0].actorId,role:"driver"});
  assert.equal(requests.length,0);
  assert.match(app.element.alert.textContent,/changed/);
});

test("only installed items offer setup, with saved checkboxes and a named keyboard action",async()=>{
  await actor.createEmbeddedDocuments("Item",["equipment","cargo"].map(location=>({type:"component",name:location,
    system:{kind:"safetySeat",location,assignedCrew:actor.system.crew[0].actorId,seatHarness:true}})));
  await app.render();
  const rows=view().configuration.filter(r=>r.action==="configureSeat");
  assert.equal(rows.length,1);
  assert.equal(rows[0].fields[0].options[0].selected,true);
  assert.equal(rows[0].fields[1].checked,true);
  const html=readFileSync(new URL("../templates/vehicle-blueprint-view.hbs",import.meta.url),"utf8");
  assert.match(html,/<summary data-keyboard-focus="true">{{title}}/);
  assert.match(html,/<legend>{{title}}/);
  assert.match(html,/data-keyboard-focus="true" data-action="configureVehicle"/);
  const exterior=readFileSync(new URL("../templates/vehicle-blueprint-public.hbs",import.meta.url),"utf8");
  assert.doesNotMatch(exterior,/configuration|configureVehicle|data-config/);
});

test("carrySpare dispatches through GM query on built vehicles and stays hidden from public exterior",async()=>{
  actor.system.initialized=true;
  actor.system.service={
    ...actor.system.service,
    salvaged:[{
      inventoryId:"spare-1",name:"Radial Spare",type:"component",carried:false,
      system:{kind:"tire",rules:{schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,conformance:"unverified",equipmentVersion:0}}
    }]
  };
  await app.render();
  const row=view().configuration.find(r=>r.action==="carrySpare");
  assert.ok(row,"expected carrySpare configuration row");
  assert.equal(app._publicView().configuration,undefined);
  await configure(row,{});
  assert.equal(requests.at(-1).action,"carrySpare");
  assert.deepEqual(requests.at(-1).payload,{stock:"spare-1",carry:true});
});
