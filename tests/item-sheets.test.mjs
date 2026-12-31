// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PORT_CLASSES} from "../module/rules/weapon-declaration.mjs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const strings=JSON.parse(read("lang/en.json"));
const getProperty=(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object);
function expandObject(flat) {
  const patch={};
  for(const [name,value] of Object.entries(flat)){
    const path=name.split("."),key=path.pop();
    path.reduce((obj,part)=>obj[part]??={},patch)[key]=value;
  }
  return patch;
}
class Sheet {
  id="test-sheet";isEditable=true;isVisible=true;rendered=true;form={};events=[];
  _canRender(){return this.isVisible;}
  async _prepareContext(){return {};}
  async submit(){this.events.push("submit");}
  async close(){this.events.push("close");this.rendered=false;}
  _processFormData(event,form,data){return expandObject(data.object);}
  async _processSubmitData(event,form,patch){this.events.push(patch);Object.assign(this.document.system,patch.system);}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ItemSheetV2:Sheet,ActorSheetV2:Sheet}},utils:{getProperty,expandObject,escapeHTML:String}};
const {WeaponSheet,ComponentSheet,CONCEALED_ITEM_SHEET}=await import("../module/sheets/item-sheets.mjs");
const {BallisticItemSheet,closeConcealedRecords}=await import("../module/sheets/record-sheet.mjs");
const warnings=[],requests=[];
let active;
beforeEach(()=>{
  active=false;warnings.length=requests.length=0;
  globalThis.game={user:{id:"owner",isGM:false},users:{activeGM:{}},settings:{get:(id,key)=>key==="encounter"?{active,rules:{ruleset:"classic-2014"}}:false},
    i18n:{localize:key=>getProperty(strings,key)??key}};
  globalThis.ui={notifications:{warn:message=>warnings.push(message)}};
  globalThis.ChatMessage={create:request=>requests.push(request)};
});
function actor(type="vehicle"){
  const items=new Map();
  Object.defineProperty(items,"contents",{get(){return [...items.values()];}});
  const parent={documentName:"Actor",type,items,uuid:"Actor.A",system:{},testUserPermission:user=>user.id==="owner",
    sheet:{render:options=>parent.opened=options}};
  return parent;
}
function sheet(Type,system={},parent,id="item"){
  const app=new Type();
  app.document={documentName:"Item",id,type:Type===WeaponSheet?"weapon":"component",name:"Sample",parent,
    system:{mount:"front",location:"equipment",repairClass:"standard",durability:{value:3,max:4},...system},
    sheet:{render:options=>app.opened=options}};
  parent?.items.set(id,app.document);
  return app;
}
const fields=context=>Object.fromEntries(context.groups.flatMap(group=>group.fields.map(row=>[row.name,row])));
const action=(app,name)=>app.constructor.DEFAULT_OPTIONS.actions[name].call(app);
const input=(name,value)=>({name,value,closest:()=>null,addEventListener(){}});
function bind(app,inputs) {
  app.element={querySelectorAll:selector=>selector==="input[name],select[name],textarea[name]"?inputs:[],querySelector:()=>null};
  app._bindRecordForm({signal:app.domScope.signal});
}

test("weapon and component sheets use the shared ItemSheetV2 lifecycle",()=>{
  for(const Type of [WeaponSheet,ComponentSheet]){
    const app=new Type();
    assert.ok(app instanceof Sheet&&app[CONCEALED_ITEM_SHEET]);
    assert.deepEqual(Type.DEFAULT_OPTIONS.position,{width:520,height:640});
    assert.ok(Type.DEFAULT_OPTIONS.classes.includes("ballistic-asphalt"));
  }
  const template=read("templates/item-sheet.hbs");
  for(const key of ["data-sheet-announcer","data-sheet-alert"])assert.equal(template.split(key).length,2);
  assert.doesNotMatch(template,/<output\b/);
  for(const [,key] of template.matchAll(/localize ["']([^"']+)/g))assert.equal(typeof getProperty(strings,key),"string",key);
});

test("mount choices are schema positions, sidecar and weapon-only sponson are independent booleans",async()=>{
  for(const Type of [WeaponSheet,ComponentSheet]){
    const context=await sheet(Type,{onSidecar:true,sponson:true})._prepareContext({});
    const mount=fields(context)["system.mount"];
    assert.deepEqual(mount.options.map(o=>o.value),["front","rear","left","right","leftBack","rightBack","cabBack","top","underbody","turret","turretBack","frontLeft","frontRight","rearLeft","rearRight"]);
    assert.equal(context.itemFlags.some(f=>f.name==="sponson"&&f.checked),Type===WeaponSheet);
    assert.ok(context.itemFlags.some(f=>f.name==="onSidecar"&&f.checked));
    assert.ok(mount.options.every(o=>!o.label.startsWith("BA.")));
  }
});

test("typed selects retain unknown and empty values and submit only edited fields",async()=>{
  for(const legacy of ["","oddball <old> & \"quote\""]){
    const app=sheet(ComponentSheet,{kind:"fakeWeapon",mount:legacy,location:legacy,repairClass:legacy,portClass:legacy,notes:"saved"});
    const view=await app._prepareContext({}),rows=fields(view);
    const names=["system.mount","system.location","system.repairClass"];
    for(const options of [...names.map(name=>rows[name].options),view.fakePorts]){
      assert.deepEqual(options.filter(o=>o.selected).map(o=>o.value),[legacy]);
    }
    assert.ok(view.fakePorts.every(o=>!o.label.startsWith("BA.")));
    assert.ok(PORT_CLASSES.every(value=>view.fakePorts.some(o=>o.value===value)));
    const controls=[...names,"system.portClass","system.notes"].map(name=>input(name,getProperty(app.document,name)));
    bind(app,controls);
    controls.at(-1).value="edited";
    app.document.system.location="cargo";
    await app._processSubmitData(null,app.form,{});
    assert.deepEqual(app.events,[{system:{notes:"edited"}}]);
    controls[0].value="frontLeft";
    await app._processSubmitData(null,app.form,{});
    assert.deepEqual(app.events.at(-1),{system:{mount:"frontLeft"}});
  }
});

test("weapon fields include ammunition, magazine status, burst, provenance and the full construction profile",async()=>{
  const app=sheet(WeaponSheet,{burst:true,burstRadius:2,notes:"kept",ammunition:{value:2,max:5},magazines:[{id:"b",ammunition:{value:4,max:6}}],selectedMagazine:"b"});
  app.document.getFlag=()=>({publication:"Example",page:7});
  const view=await app._prepareContext({}),rows=fields(view);
  for(const name of ["weight","quantity","kind","capacity","cost","spaces","durability.max","damage","ammoWeight","burstRadius","rockets","link","ammunition.value","ammunition.max"])assert.ok(rows["system."+name],name);
  assert.match(view.burstReference,/2″/);
  assert.equal(view.notes,"kept");assert.equal(view.rulesReference,"Example, p. 7");
  assert.deepEqual(view.magazines[1],{number:2,value:4,max:6,selected:true});
});

test("hardware, armor, personal resources and body-priced items retain conditional fields",async()=>{
  const aero=await sheet(ComponentSheet,{kind:"spoiler",aeroMetal:true,armorType:"legacy"})._prepareContext({});
  assert.ok(aero.bodyPriced&&aero.aerodynamicItem&&aero.aeroMetal&&aero.hardwareStatus);
  assert.equal(aero.aeroMaterials.find(o=>o.selected).value,"legacy");
  assert.ok(!fields(aero)["system.durability.value"]&&!fields(aero)["system.cost"]);
  assert.ok((await sheet(ComponentSheet,{kind:"wheelguard"})._prepareContext({})).guardNeedsConfiguration);
  assert.ok((await sheet(ComponentSheet,{kind:"turret"})._prepareContext({})).turretElevation);
  const driver=actor("driver");driver.system.wornArmor="item";
  const armor=await sheet(ComponentSheet,{kind:"personalArmor",personal:true,fullLoad:true},driver)._prepareContext({});
  assert.ok(armor.wornArmorItem&&armor.personalFullLoad&&fields(armor)["system.durability.value"].locked);
  assert.equal(fields(armor)["system.ge"],undefined);
  const beam=await sheet(WeaponSheet,{personal:true,personalBeam:true},driver)._prepareContext({});
  assert.ok(fields(beam)["system.personalPower.value"]&&fields(beam)["system.vehicleEffect"]);
});

test("parent launch opens the current Blueprint or Hub and standalone items have no parent actions",async()=>{
  for(const type of ["vehicle","driver"]){
    const parent=actor(type),app=sheet(ComponentSheet,{},parent);
    assert.match((await app._prepareContext({})).parentLabel,type==="driver"?/Hub/:/Blueprint/);
    action(app,"openParent");assert.deepEqual(parent.opened,{force:true});
  }
  const standalone=sheet(WeaponSheet);
  assert.equal((await standalone._prepareContext({})).parentLabel,null);
  assert.equal(action(standalone,"openParent"),undefined);
});

test("host selector uses existing assignments and dispatches changes through the parent command",async()=>{
  const parent=actor(),gun=sheet(WeaponSheet,{},parent,"gun");
  sheet(WeaponSheet,{},parent,"another");
  sheet(WeaponSheet,{location:"cargo"},parent,"spare");
  const app=sheet(ComponentSheet,{kind:"computerGunner",assignedWeapon:"gun"},parent);
  const {host}=await app._prepareContext({});
  assert.equal(host.hostItemId,"gun");
  assert.deepEqual(host.options.map(o=>o.value),["","gun","another"]);
  action(app,"openHost");assert.deepEqual(gun.opened,{force:true});
  app.element={querySelector:()=>({value:"another"})};
  await action(app,"assignHost");
  const command=requests[0].flags["ballistic-asphalt"].command;
  assert.equal(command.action,"linkComputerGunner");assert.equal(command.actorUuid,parent.uuid);
  assert.equal(command.payload.weaponId,"another");assert.equal(command.payload.itemId,app.document.id);
  app.submit=async()=>{app.isEditable=false;};
  await action(app,"assignHost");assert.equal(requests.length,1);
});

test("driver attachments, linked weapons and hidden hosts use the parent collection only",async()=>{
  const driver=actor("driver"),rifle=sheet(WeaponSheet,{personal:true,personalProfile:"rifle"},driver,"rifle");
  const blade=sheet(WeaponSheet,{personal:true,personalMelee:true,attachedTo:"rifle"},driver);
  assert.equal((await blade._prepareContext({})).host.hostItemId,"rifle");
  action(blade,"openHost");assert.ok(rifle.opened);
  const vehicle=actor(),gun=sheet(WeaponSheet,{},vehicle,"gun"),link=sheet(ComponentSheet,{kind:"weaponLink",linkMembers:["gun"]},vehicle);
  assert.equal((await link._prepareContext({})).host.hostItemId,"gun");
  game.user.id="observer";link.isEditable=false;
  assert.equal((await link._prepareContext({})).host,null);
  action(link,"openHost");assert.equal(gun.opened,undefined);
});

test("concealed weapon, decoy, turret and ram face refuse explicit opens with a notice, background refreshes silently",()=>{
  const parent=actor();game.user.id="observer";
  for(const [Type,kind] of [[WeaponSheet,"gun"],[ComponentSheet,"fakeWeapon"],[ComponentSheet,"turret"],[ComponentSheet,"ramplate"],[ComponentSheet,"decoyRamplate"]]){
    const app=sheet(Type,{kind},parent);app.rendered=false;
    const count=warnings.length;
    assert.equal(app._canRender({}),false);assert.equal(warnings.length,count);
    assert.equal(app._canRender({force:true}),false);assert.equal(warnings.length,count+1);
    game.user.isGM=true;assert.equal(app._canRender({force:true}),true);game.user.isGM=false;
  }
});

test("inspection revocation closes both sheet generations, discards drafts and skips submit even with stale editability",async()=>{
  const parent=actor(),weapon=sheet(WeaponSheet,{},parent),ram=sheet(ComponentSheet,{kind:"ramplate"},parent),other=sheet(ComponentSheet,{},parent);
  const legacy=new BallisticItemSheet();legacy.document=weapon.document;
  weapon._recordDrafts={entries:new Map([["system.notes","private"]])};
  game.user.id="observer";
  assert.equal(closeConcealedRecords(game.user,[weapon,ram,other,legacy]),3);
  await Promise.resolve();
  for(const app of [weapon,ram,legacy])assert.deepEqual(app.events,["close"]);
  assert.equal(weapon._recordDrafts,undefined);assert.deepEqual(other.events,[]);
});

test("observer, revoked, and unsupported sheets never submit or process mutations",async()=>{
  for(const Type of [WeaponSheet,ComponentSheet])for(const mode of ["observer","unsupported","revoked"]){
    const app=sheet(Type);
    if(mode==="observer")app.isEditable=false;
    if(mode==="unsupported")app.document.system.rules={schemaVersion:9};
    const context=await app._prepareContext({});
    if(mode==="revoked")app.isEditable=false;
    else {assert.equal(context.editable,false);assert.ok(context.groups.every(g=>g.fields.every(f=>f.locked)));}
    assert.equal(app._canDragDrop(),false);
    assert.equal(await app._onDropDocument({}, {documentName:"ActiveEffect"}),null);
    assert.deepEqual(app._processFormData(null,null,{object:{name:"bad"}}),{});
    await app._processSubmitData(null,null,{name:"bad"});
    await app.close();assert.deepEqual(app.events,["close"]);
  }
});

test("encounter and first-build locks recheck a stale form while allowing notes and final editable saves",async()=>{
  const parent=actor(),app=sheet(WeaponSheet,{},parent);
  const controls=[input("system.mount","front"),input("system.notes","")];
  bind(app,controls);controls[0].value="left";controls[1].value="new";
  active=true;
  assert.ok((await app._prepareContext({})).resourcesLocked);
  await app._processSubmitData(null,app.form,{});
  assert.deepEqual(app.events,[{system:{notes:"new"}}]);
  active=false;parent.system.initialized=true;
  assert.ok((await app._prepareContext({})).partStatsLocked);
  game.user.isGM=true;
  assert.equal((await app._prepareContext({})).resourcesLocked,false);
  await app.close();assert.deepEqual(app.events.slice(-2),["submit","close"]);
});

test("queued writes never cross a concealment change, even before the close hook runs",async()=>{
  const parent=actor(),app=sheet(WeaponSheet,{},parent);
  const notes=input("system.notes","");bind(app,[notes]);notes.value="pending";
  const save=app._processSubmitData(null,app.form,{});
  game.user.id="observer";
  await save;
  assert.deepEqual(app.events,[]);
  assert.deepEqual(await app._prepareContext({}),{sheetId:app.id,editable:false});
  assert.equal(app._canRender({}),false);
  assert.deepEqual(app.events,["close"]);
});

test("a failed editable close recovers the active part, then visibility loss discards the draft",async()=>{
  const app=sheet(ComponentSheet);
  const notes=input("system.notes","");bind(app,[notes]);notes.value="not saved";
  app.submit=async()=>{throw new Error("write refused");};
  app.render=options=>app.events.push(options);
  await assert.rejects(app.close(),/write refused/);
  assert.equal(app._recordDrafts.entries.get("system.notes").value,"not saved");
  assert.deepEqual(app.events,[{force:true,parts:["item"],rebindAfterFailedClose:true}]);
  app.isVisible=false;
  await app.close();
  assert.equal(app._recordDrafts,undefined);
  assert.equal(app.events.at(-1),"close");
});

test("host changes survive unrelated redraws and yield to a new saved assignment",async()=>{
  const vehicle=actor();
  for(const id of ["first","second","third"])sheet(WeaponSheet,{},vehicle,id);
  const app=sheet(ComponentSheet,{kind:"singleComputer",assignedWeapon:"first"},vehicle);
  const selected=async()=>(await app._prepareContext({})).host.options.find(o=>o.selected)?.value;
  assert.equal(await selected(),"first");
  app.element={querySelector:()=>null};
  app._onChangeForm({}, {target:{matches:()=>true,value:"second"}});
  assert.equal(await selected(),"second");
  await action(app,"assignHost");assert.equal(requests.length,0);
  app.document.system.assignedWeapon="third";app.document.system.assignedCrew="driver";
  assert.equal(await selected(),"third");
  app.element.querySelector=selector=>selector==="[data-host-item-id]"?{value:"second"}:null;
  await action(app,"assignHost");
  const command=requests[0].flags["ballistic-asphalt"].command;
  assert.equal(command.action,"assignAiming");assert.equal(command.payload.person,"driver");assert.equal(command.payload.weaponId,"second");
});

test("detach commands send empty identifiers through each parent workflow",async()=>{
  for(const [type,system,command,key] of [
    ["driver",{personal:true,personalMelee:true,attachedTo:"gun"},"attachBayonet","rifleId"],
    ["driver",{personal:true,personalProfile:"underRifleGrenadeLauncher",attachedTo:"gun"},"attachUnderRifle","hostId"],
    ["vehicle",{kind:"computerGunner",assignedWeapon:"gun"},"linkComputerGunner","weaponId"]
  ]){
    const parent=actor(type);
    sheet(WeaponSheet,{personal:type==="driver",personalProfile:"rifle"},parent,"gun");
    const app=sheet(type==="vehicle"?ComponentSheet:WeaponSheet,system,parent);
    app.element={querySelector:selector=>selector==="[data-host-item-id]"?{value:""}:null};
    await action(app,"assignHost");
    const sent=requests.at(-1).flags["ballistic-asphalt"].command;
    assert.equal(sent.action,command);assert.equal(sent.payload[key],"");
  }
});

const {PRESETS}=await import("../module/data/equipment.mjs");
function vehicleItem(Type,system) {
  const parent=actor();
  parent.system.design={body:"pickup",wheels:4};
  const app=sheet(Type,system,parent);
  const regions={"[data-sheet-alert]":{textContent:""},"[data-sheet-announcer]":{textContent:""}};
  app.element={querySelector:key=>regions[key],querySelectorAll:()=>[]};
  return app;
}
const keys=app=>app._configurations().map(view=>view.key);
async function configure(app,key,values={}) {
  const root={dataset:{itemConfig:key},querySelector:selector=>{
    const field=selector.split('"')[1],value=values[field];
    return {value:String(value??""),checked:value===true};
  }};
  await app.constructor.DEFAULT_OPTIONS.actions.applyConfiguration.call(app,null,{closest:()=>root});
  return requests.at(-1)?.flags["ballistic-asphalt"].command;
}

test("item commands use typed settings and the current embedded item",async()=>{
  for(const [Type,data,key,values,expected=values] of [
    [WeaponSheet,{spaces:1},"configureWeaponCover",{fitted:true}],
    [WeaponSheet,{spaces:1,weaponCover:true},"setWeaponCover",{closed:false}],
    [WeaponSheet,{kind:"laser"},"configureLaserGuidance",{guided:true}],
    [WeaponSheet,{repairClass:"rocket"},"configureRadarSeeking",{seeking:true}],
    [WeaponSheet,{},"configureComponentArmor",{points:"4"},{points:4}],
    [WeaponSheet,{},"configureFireInsulation",{insulated:true}],
    [ComponentSheet,{kind:"iff"},"setIffCode",{code:"blue"}],
    [ComponentSheet,{kind:"wheelguard"},"configureWheelguard",{corner:"rear-left",plastic:3,metalPoints:1},{corner:"rear-left",plastic:3,metal:1}],
    [ComponentSheet,{kind:"wheelHub",guardCorner:"front-left"},"configureWheelHub",{metal:true,points:1,decoy:false},{corner:"front-left",metal:true,points:1,decoy:false}],
    [ComponentSheet,{kind:"weaponPod",mount:"left"},"configureWeaponPods",{size:2,armor:3,ejection:true,rocketOnly:false},{mount:"sides",size:2,armor:3,ejection:true,rocketOnly:false}],
    [ComponentSheet,{kind:"rocketBooster",durability:{value:2,max:2}},"configureRocket",{mount:"rear",weight:200,burn:50,podSide:""}],
    [ComponentSheet,{location:"cargo",onRack:true},"loadRack",{to:"inside"}]
  ]){
    requests.length=0;
    const app=vehicleItem(Type,data);
    assert.ok(keys(app).includes(key),key);
    const sent=await configure(app,key,values);
    assert.equal(sent?.action,key,warnings.join(" "));
    assert.equal(sent.actorUuid,app.document.parent.uuid);
    const {phase,...payload}=sent.payload;
    assert.deepEqual(payload,{...expected,itemId:"item"});
    assert.match(app.element.querySelector("[data-sheet-announcer]").textContent,/requested/);
  }
});

test("feed loading preserves order and validates the chosen magazine before sending",async()=>{
  const app=vehicleItem(WeaponSheet,{kind:"grenadeLauncher",ammunition:{value:0,max:10},
    magazines:[{id:"extra",ammunition:{value:0,max:10}}]});
  assert.ok(!keys(app).includes("loadRounds"));
  for(const [magazineId,rounds] of [["missing","smoke"],["extra","unknown"]]){
    await configure(app,"loadGrenadeLauncher",{magazineId,rounds});
    assert.equal(requests.length,0);
    assert.ok(app.element.querySelector("[data-sheet-alert]").textContent);
  }
  const sent=await configure(app,"loadGrenadeLauncher",{magazineId:"extra",rounds:"smoke, fragmentation:impact"});
  assert.deepEqual(sent.payload.rounds,["smoke","fragmentation:impact"]);
  assert.equal(sent.payload.magazineId,"extra");
  assert.equal(app.element.querySelector("[data-sheet-alert]").textContent,"");
  const launcher=vehicleItem(WeaponSheet,PRESETS.launcher.system);
  assert.ok(!keys(launcher).includes("loadGrenadeLauncher"));
  const mixed=await configure(launcher,"loadRounds",{magazineId:"",rounds:"plain x2, flare"});
  assert.equal(mixed.action,"loadRounds");
  assert.deepEqual(mixed.payload.rounds,["launcher","launcher","launcherFlare"]);
});

test("range settings use the existing between-encounter routes",async()=>{
  const app=vehicleItem(WeaponSheet,{...PRESETS.launcherDistanceSmoke.system,atadRange:1});
  sheet(ComponentSheet,{kind:"atad"},app.document.parent,"unit");
  const atad=await configure(app,"setAtadRange",{range:4.5});
  assert.equal(atad.action,"connectAtad");
  assert.equal(atad.payload.connected,true);
  assert.equal(atad.payload.range,4.5);
  let query;
  game.users.activeGM.query=async(name,data)=>{query=data;return "Saved";};
  await configure(app,"setRocketRange",{round:JSON.stringify(["",1]),range:6});
  assert.equal(query.action,"refitGear");
  assert.equal(query.payload.job,"setRocketRange");
  assert.equal(query.payload.index,1);
  assert.equal(query.payload.feed,"");
  assert.equal(query.payload.range,6);
  game.users.activeGM.query=async()=>({status:"blocked",text:"Range refused"});
  await configure(app,"setRocketRange",{round:JSON.stringify(["",1]),range:5});
  assert.equal(app.element.querySelector("[data-sheet-alert]").textContent,"Range refused");
});

test("configuration is unavailable on unrelated, read-only, concealed and locked sheets",async()=>{
  assert.deepEqual(keys(sheet(ComponentSheet,{kind:"iff"})),[]);
  assert.deepEqual(keys(vehicleItem(ComponentSheet,{kind:"ammoBox"})),[]);
  assert.deepEqual(keys(vehicleItem(WeaponSheet,{personal:true})),[]);
  const app=vehicleItem(WeaponSheet,{kind:"laser"});
  assert.ok((await app._prepareContext({})).configurations.length);
  for(const change of [
    a=>a.isEditable=false,a=>a.document.parent.visible=false,a=>a.document.parent.system.initialized=true,
    a=>a.document.parent.testUserPermission=()=>false,()=>active=true,()=>game.user.id="observer"
  ]){
    const other=vehicleItem(WeaponSheet,{kind:"laser"});
    change(other);
    assert.deepEqual(keys(other),[]);
    await configure(other,"configureLaserGuidance",{guided:true});
    assert.equal(requests.length,0);
    active=false;game.user.id="owner";
  }
  game.user.isGM=true;active=true;
  assert.deepEqual(keys(app),[]);
});

test("a save cannot race an encounter, a changed fitting, removal or loss of ownership",async()=>{
  for(const change of [a=>a.document.system.kind="other",a=>a.document.parent.items.clear(),
    a=>a.document.parent.system.initialized=true,()=>game.user.id="observer",()=>active=true]){
    const app=vehicleItem(WeaponSheet,{kind:"laser"});
    app.submit=async()=>change(app);
    await configure(app,"configureLaserGuidance",{guided:true});
    assert.equal(requests.length,0);
    active=false;game.user.id="owner";
  }
});

test("configuration inputs are labeled and separate from record submission, errors reach the alert",async()=>{
  const block=read("templates/item-sheet.hbs").split("{{#if configurations.length}}")[1].split("<fieldset data-item-editor>")[0];
  assert.match(block,/<label>{{label}}/);
  assert.doesNotMatch(block,/ name=/);
  assert.match(block,/type="button" data-action="applyConfiguration" data-keyboard-focus="true"/);
  const app=vehicleItem(WeaponSheet,{});
  await configure(app,"configureComponentArmor",{points:""});
  assert.match(app.element.querySelector("[data-sheet-alert]").textContent,/Armor points/);
  app.submit=async()=>{throw new Error("Save refused");};
  await configure(app,"configureComponentArmor",{points:2});
  assert.equal(app.element.querySelector("[data-sheet-alert]").textContent,"Save refused");
  assert.equal(requests.length,0);
});
