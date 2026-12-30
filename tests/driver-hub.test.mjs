// SPDX-License-Identifier: GPL-3.0-only
// The Driver Hub (UI/UX Workbench spec §4.2, §5.3, #963): what each viewer is shown, its commands, and what is dropped when
// rights are taken away.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,documents,owner,gm,observer,vehicle} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {invalidateDriverIndex} from "../module/services/driver-index.mjs";
import {HUB_TABS,gearView,hubTabs,teamView} from "../module/sheets/view-models/driver-hub-vm.mjs";

const STRINGS=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
const t=(key,data={})=>{
  const value=key.split(".").reduce((at,part)=>at?.[part],STRINGS);
  assert.equal(typeof value,"string",`${key} has a text`);
  return value.replace(/\{(\w+)\}/g,(match,name)=>{assert.ok(name in data,`${key} is given ${name}`);return data[name];});
};
const read=name=>readFileSync(new URL(`../templates/driver-hub-${name}.hbs`,import.meta.url),"utf8");
const input=(extra={})=>({t,sheetId:"hub",owner:true,locked:false,mayCreate:true,mayPlace:true,employer:null,team:[],garage:[],people:[],parentsOf:()=>[],linkable:{vehicles:[],drivers:[]},repair:null,...extra});
const CAR={id:"v",uuid:"Actor.v",name:"Car",body:"Midsize",inspect:true,owner:true,handlingClass:3,topSpeed:100,crew:[{id:"a",name:"Ann",role:"driver"},{id:"b",name:"Bob",role:"gunner"}]};

test("four tabs, one chosen, each naming its panel; every text the templates use exists",()=>{
  const {tabs,open}=hubTabs({t,sheetId:"hub",tab:"health"});
  assert.deepEqual(tabs.map(tab=>tab.id),[...HUB_TABS]);assert.deepEqual(tabs.filter(tab=>tab.tabIndex===0).map(tab=>tab.id),["health"]);assert.equal(open.health,true);
  assert.equal(hubTabs({t,sheetId:"hub",tab:"nothing"}).tab,"team");
  for(const id of HUB_TABS){const source=read(id);assert.match(source,new RegExp(`-panel-${id}" role="tabpanel" aria-labelledby="[^"]*-tab-${id}"`));assert.match(source,/tabindex="0"/);}
  for(const name of ["head",...HUB_TABS])for(const [,key] of read(name).matchAll(/localize ['"](BA\.Hub\.[\w.]+)['"]/g))assert.equal(typeof key.split(".").reduce((at,part)=>at?.[part],STRINGS),"string",key);
  assert.equal([...read("head").matchAll(/data-sheet-announcer/g)].length,1);assert.equal([...read("head").matchAll(/data-sheet-alert/g)].length,1);
  for(const name of ["head",...HUB_TABS])assert.doesNotMatch(read(name),/<output/);
});

test("no tab sells anything or offers the old equipment list",()=>{
  for(const name of HUB_TABS)assert.doesNotMatch(read(name),/data-action="buy|data-paid="true"|data-input="personalPreset"/,name);
});

test("a vehicle's card shows its crew and controls to its owner and only the outside to anyone else",()=>{
  const card=extra=>teamView(input({garage:[{...CAR,...extra}],parentsOf:()=>[{id:"c",name:"Cy"}]})).garage[0];
  const mine=card();assert.equal(mine.edit,true);assert.deepEqual(mine.crew.map(row=>[row.name,row.role]),[["Ann","Driver"],["Bob","Gunner"]]);assert.equal(mine.swap.length,2);assert.equal(mine.parents.length,1);
  assert.ok(!mine.roles.some(role=>role.value==="sidecarPassenger"));assert.ok(card({sidecarSeat:true}).roles.some(role=>role.value==="sidecarPassenger"));
  const other=card({inspect:false,owner:false,exterior:{sidecar:true,known:["Machine gun, front"],fittings:["Turret"]}});
  assert.equal(other.crew,undefined);assert.equal(other.edit,undefined);assert.ok(!JSON.stringify(other).includes("Ann"));assert.equal(other.lines.length,3);
});

test("nothing is changed during an encounter or by a viewer, and a team row says who and where only",()=>{
  const person={id:"p",uuid:"Actor.p",name:"Pat",owner:true,direct:true,place:"reserved",vehicle:"Car"};
  const free=teamView(input({team:[person]}));assert.equal(free.team[0].mayDismiss,true);assert.equal(free.team[0].where,"Seat kept in Car");assert.equal(free.mayPlaceSelf,true);
  for(const extra of [{locked:true},{owner:false}]) {
    const view=teamView(input({team:[person],garage:[CAR],linkable:{vehicles:[{id:"x",name:"X"}],drivers:[{id:"y",name:"Y"}]},...extra}));
    assert.equal(view.edit,false);assert.equal(view.team[0].mayDismiss,false);assert.equal(view.garage[0].edit,false);assert.equal(view.linkVehicles,null);assert.equal(view.linkDrivers,null);assert.equal(view.mayCreate,false);assert.equal(view.mayRepair,false);
  }
  assert.equal(teamView(input({team:[{...person,place:"aboard"}]})).team[0].mayPlace,false,"someone aboard comes with the vehicle");
  assert.equal(gearView({t,load:1,capacity:6,items:[{name:"Vest",quantity:1,worn:true}]}).items[0].text,"Number: 1 · worn");
});

// --- The window -----------------------------------------------------------------------------------------------------------
class Base {
  static DEFAULT_OPTIONS={};
  rendered=true;element=null;redraws=[];submits=0;
  get id(){return "hub";}
  get isEditable(){return this.document.testUserPermission(game.user,"OWNER");}
  async _prepareContext(){return {};}
  async render(options={}){this.redraws.push(options.parts??"all");return this;}
  async submit(){this.submits++;}
  async close(){this.rendered=false;return this;}
  _toggleDisabled(disabled){for(const control of this.element.controls)control.disabled=disabled;}
}
globalThis.foundry??={};
foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class,DialogV2:{}},sheets:{ActorSheetV2:Base,ItemSheetV2:Base},instances:new Map()};
const {DriverHubSheet}=await import("../module/sheets/driver-hub.mjs");
const act=(app,name,dataset={})=>DriverHubSheet.DEFAULT_OPTIONS.actions[name].call(app,{},{dataset});
function page(values={}) {
  const alert={textContent:"",classList:{toggle(){}}},announcer={textContent:""},hidden=[{removed:false,remove(){this.removed=true;}}];
  return {alert,announcer,hidden,dataset:{},ownerDocument:{activeElement:null},querySelector:selector=>selector.includes("sheet-alert")?alert:selector.includes("sheet-announcer")?announcer:(key=>key&&key in values?{value:values[key]}:null)(selector.match(/data-input="([^"]+)"/)?.[1]),querySelectorAll:selector=>selector==="[data-hub-private]"?hidden:[]};
}
function hubOf(actor,user=owner,values={}) {
  game.user=user;invalidateDriverIndex();
  const app=new DriverHubSheet();app.document=actor;app.element=page(values);return app;
}
beforeEach(()=>{
  resetGameplay();invalidateDriverIndex();
  game.i18n={localize:key=>t(key),format:(key,data)=>t(key,data)};
  globalThis.fromUuidSync=uuid=>documents.get(uuid)??null;
});
const view=app=>teamView(app._teamInput({sheetId:"hub",garage:app._garage(),team:[]}));

test("the window lists the Driver's vehicles, links another and takes one off through the shared link rules",async()=>{
  const pat=driver("Pat"),car=vehicle("Car",pat),spare=vehicle("Spare",driver("Al"));game.actors.push(pat,car,spare);car.system.ownerDriverId=pat.id;spare.system.ownerDriverId="";
  const app=hubOf(pat,owner,{"hub-link-vehicle":spare.uuid});
  assert.deepEqual(view(app).garage.map(card=>card.name),["Car"]);assert.ok(view(app).linkVehicles.some(row=>row.value===spare.uuid));
  await act(app,"linkRecord",{source:"hub-link-vehicle"});assert.equal(spare.system.ownerDriverId,pat.id);assert.match(app.element.announcer.textContent,/Spare belongs to Pat/);
  await act(app,"unlinkRecord",{uuid:car.uuid});assert.equal(car.system.ownerDriverId,"");assert.equal(app._hubBusy,false);
  await act(app,"linkRecord",{source:"missing"});assert.equal(app.element.alert.textContent,t("BA.Hub.ChooseRecord"));
});

test("a viewer who can't inspect a vehicle is told nothing of its crew, in the garage or on the team",()=>{
  const pat=driver("Pat"),gunner=driver("Gus"),car=vehicle("Car",pat);game.actors.push(pat,gunner,car);car.system.ownerDriverId=pat.id;car.system.crew.push({actorId:gunner.id,role:"gunner"});
  for(const actor of [pat,gunner,car])actor.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER"||level===2;
  const app=hubOf(pat,observer),shown=JSON.stringify(view(app));
  assert.ok(shown.includes("Car"));assert.ok(!shown.includes("Gus"));assert.ok(!shown.includes("top speed"));
  assert.deepEqual(app._placeOf(gunner,game.actors.contents),{place:"foot"});
  car.system.crew.push({actorId:gunner.id,role:"passenger"});
  const repairs=app._repairs();assert.equal(repairs.repairs.length,1);assert.ok(!JSON.stringify([repairs.repairs[0].text,repairs.kept]).includes("Gus"));game.user=gm;assert.match(app._repairs().repairs[0].text,/Gus's second seat/);game.user=observer;
  gunner.system.onFoot=false;gunner.system.seatedVehicle=car.uuid;assert.equal(app._placeOf(gunner,game.actors.contents).vehicle,"a vehicle");
});

test("losing edit rights drops drafts and private parts at once; losing sight closes the window; neither saves",async()=>{
  const pat=driver("Pat"),app=hubOf(pat),level={now:3};
  pat.testUserPermission=(user,asked)=>level.now>=({OBSERVER:2,OWNER:3}[asked]??asked);
  app._checkAccess();app._recordDrafts={entries:new Map()};app._controlValues=new Map([["hub-new-driver","typed"]]);
  level.now=2;app._checkAccess();
  assert.equal(app._recordDrafts,undefined);assert.equal(app._controlValues,undefined);assert.equal(app.element.hidden[0].removed,true);assert.deepEqual(app.redraws,["all"]);assert.equal(app.rendered,true);
  level.now=0;app._checkAccess();await new Promise(setImmediate);
  assert.equal(app.rendered,false);assert.equal(app.submits,0);
});

test("a viewer who can't edit can still change tabs and open a listed record",()=>{
  const app=hubOf(driver("Pat"),observer),button=action=>({action,disabled:false});
  app.element.controls=["chooseHubTab","openHubRecord","unlinkRecord"].map(button);
  app.element.querySelectorAll=selector=>app.element.controls.filter(({action})=>selector.includes(`"${action}"`));
  app._toggleDisabled(true);
  assert.deepEqual(app.element.controls.map(control=>control.disabled),[false,false,true]);
});

test("a vehicle can be given to another Driver this user owns",async()=>{
  const pat=driver("Pat"),kim=driver("Kim"),car=vehicle("Car",pat);game.actors.push(pat,kim,car);car.system.ownerDriverId=pat.id;
  const app=hubOf(pat,owner,{[`hub-transfer-${car.id}`]:kim.id});
  assert.deepEqual(view(app).garage[0].parents,[{value:kim.id,label:"Kim"}]);
  await act(app,"transferVehicle",{uuid:car.uuid,vehicleId:car.id});assert.equal(car.system.ownerDriverId,kim.id);
});

// The requester's side of a GM query, answered here by the same command code.
function answering(reply) {
  const sent=[];
  globalThis.ChatMessage={create:async data=>({id:"m",...data})};
  game.users.activeGM=Object.assign(gm,{active:true,query:async(name,data)=>{sent.push(data);return reply(data);}});
  return sent;
}
test("seats are assigned, emptied and exchanged through the GM, and a refusal is shown and read out",async()=>{
  const pat=driver("Pat"),gus=driver("Gus"),car=vehicle("Car",pat);game.actors.push(pat,gus,car);car.system.ownerDriverId=pat.id;
  const app=hubOf(pat,owner,{[`hub-person-${car.id}`]:gus.id,[`hub-role-${car.id}`]:"gunner",[`hub-swap-a-${car.id}`]:pat.id,[`hub-swap-b-${car.id}`]:gus.id});
  const sent=answering(async({action,actorUuid,payload})=>{game.user=gm;try{return await execute({action,actorUuid,payload},owner);}finally{game.user=owner;}}),row={uuid:car.uuid,vehicleId:car.id};
  await act(app,"assignSeat",row);assert.match(app._hubStatus,/Gus assigned as gunner/);assert.equal(app._hubFailed,false);
  await act(app,"swapSeats",row);assert.deepEqual(car.system.crew.map(member=>[member.actorId,member.role]),[[gus.id,"driver"],[pat.id,"gunner"]]);
  await act(app,"unseat",{uuid:car.uuid,person:gus.id});assert.equal(car.system.crew.length,1);
  assert.deepEqual(sent.map(row=>row.action),["crew","swapSeats","removeCrew"]);
  await act(app,"swapSeats",row);assert.equal(app._hubFailed,true);assert.match(app._hubStatus,/Both people need a seat/);assert.equal(app.element.alert.textContent,app._hubStatus);
});

test("a new record's request keeps its id until it is answered",async()=>{
  const pat=driver("Pat"),values={"hub-new-vehicle":"  "},app=hubOf(pat,owner,values);let ids=0;foundry.utils.randomID=()=>`operation-000${++ids}`;
  await act(app,"createAsset",{asset:"vehicle"});assert.equal(app.element.alert.textContent,t("BA.Hub.NameNeeded"));assert.equal(app._hubCreate,null);
  values["hub-new-vehicle"]="Van";let answer=()=>{throw Object.assign(new Error("No answer."),{unanswered:true});};
  const sent=answering(data=>answer(data));
  await act(app,"createAsset",{asset:"vehicle"});assert.equal(app._hubFailed,true);
  answer=()=>({status:"complete",text:"Van created."});
  await act(app,"createAsset",{asset:"vehicle"});assert.equal(app._hubStatus,"Van created.");
  assert.equal(sent.length,2);assert.equal(sent[0].payload.operationId,sent[1].payload.operationId);assert.equal(app._hubCreate,null);
});

test("a campaign entry takes the skill chosen beside it",()=>{
  const pat=driver("Pat"),app=hubOf(pat,gm,{campaignKind:"specific",campaignAmount:"2",campaignSkill:"driving",campaignNote:"",characterSkill:"running"}),sent=[];
  app._command=(action,payload)=>sent.push([action,payload.skill]);act(app,"recordCampaign");assert.deepEqual(sent,[["recordCampaign","driving"]]);
  assert.match(read("notes"),/data-input="campaignSkill"/);
});
