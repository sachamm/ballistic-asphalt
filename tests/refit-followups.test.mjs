// SPDX-License-Identifier: GPL-3.0-only
// Issue #23 follow-ups to "players run refit on their own cars" (Sacha, 2026-12-24): new copies and JSON imports
// can't carry service money or stock past the lock, taking armor off a vehicle that already fails the design is
// allowed when it adds no new error, the sheet's readiness mirrors use the services' own requester check, and the
// refit panel's no-GM notice follows GMs connecting and leaving. The fixture's "owner" owns every document unless a
// test says otherwise; "observer" owns none.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";

// Only the sheet's rendering shell and the data model's base classes are stubbed; the fixture replaces foundry on reset.
class BaseSheet {async _prepareContext(){return {};}}
class Field {constructor(options={}){this.options=options;}}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},
  abstract:{TypeDataModel:class {}},data:{fields:Object.fromEntries(["NumberField","StringField","SchemaField","ArrayField","BooleanField","ObjectField","AnyField"].map(name=>[name,Field]))},utils:{}};
const {BallisticActorSheet,refreshRefitNotice}=await import("../module/sheets/record-sheet.mjs");
const {VehicleData}=await import("../module/data-models/records.mjs");
const fixture=await import("./support/gameplay-fixture.mjs");
const {resetGameplay,driver,vehicle,gun,command,gm,owner,observer}=fixture;
const {designFor,encounter,phaseKey,execute}=await import("../module/services/gameplay.mjs");
const {LOCKED_SERVICE,LOCKED_VEHICLE_RECORD,SERVICE_CLEARED_ON_CREATE,SERVICE_KEPT_ON_IMPORT,emptyService,serviceCarried,vehicleUpdateRefusal}=await import("../module/rules/record-locks.mjs");
const {checkVehicleSave,checkVehicleUpdate,clearCreatedService}=await import("../module/services/record-locks.mjs");
const {removeArmor}=await import("../module/services/armor-removal.mjs");
const {REFIT_NOT_OWNER}=await import("../module/rules/refit-access.mjs");
const {purchaseBlocker}=await import("../module/rules/purchase-readiness.mjs");
const {serviceBlocker}=await import("../module/rules/service-readiness.mjs");
const {accessoryPurchasePart,accessoryPurchaseQuote}=await import("../module/services/purchases.mjs");

let notices;
beforeEach(()=>{resetGameplay();notices=[];ui.notifications.warn=message=>notices.push(["warn",message]);ui.notifications.info=message=>notices.push(["info",message]);});

const notOwnedBy=document=>{document.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";};
const stocked=()=>({fundsBase:9000,ledger:{t1:{delta:500}},ledgerVersion:1,minutes:30,log:[{operation:"repair"}],salvaged:[{inventoryId:"s1",name:"Spare gun",system:{kind:"weapon"}}],replacements:[{inventoryId:"r1"}],armorStock:[{points:3}]});
async function car({build=true,funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  if(build)await command("build",a);
  a.system.service={fundsBase:funds,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[],replacements:[],armorStock:[]};
  return {p,a,mech:{person:p.id,tools:"basic"}};
}
// A vehicle as Foundry holds it while it is being created: its source, and updateSource with operators applied.
function pending(system) {
  const actor={type:"vehicle",_source:{system:structuredClone(system)},writes:[]};
  actor.updateSource=changes=>{actor.writes.push(changes);for(const [path,value] of Object.entries(changes))fixture.mergePath(actor._source,path,value);};
  return actor;
}

// --- New copies: compendium import, duplicate, Actor.create -------------------------------------------------------
test("a player's new vehicle keeps everything but its service record, which starts empty with a notice",async()=>{
  const actor=pending({initialized:true,armor:{front:{max:20}},service:stocked()});
  // The data model's own hook, which runs for every creation path (Foundry calls _preCreate before preCreateActor).
  assert.notEqual(await VehicleData.prototype._preCreate.call({parent:actor},{},{},owner),false);
  assert.deepEqual(actor._source.system.service,emptyService());
  assert.equal(serviceCarried(actor._source.system.service),false);
  assert.deepEqual(actor._source.system.armor,{front:{max:20}});
  assert.equal(actor._source.system.initialized,true);
  // The ledger is replaced outright, not merged into, so no old entry survives.
  assert.ok(actor.writes[0]["system.service"] instanceof foundry.data.operators.ForcedReplacement);
  assert.deepEqual(notices,[["info",SERVICE_CLEARED_ON_CREATE]]);
});

test("the GM's new vehicles, and a player's with nothing in service, are left alone",async()=>{
  const forGM=pending({service:stocked()});
  await VehicleData.prototype._preCreate.call({parent:forGM},{},{},gm);
  assert.deepEqual(forGM._source.system.service,stocked());
  const empty=pending({service:emptyService()});
  clearCreatedService(empty,owner);
  const bare=pending({});
  clearCreatedService(bare,owner);
  assert.deepEqual([forGM.writes.length,empty.writes.length,bare.writes.length],[0,0,0]);
  assert.deepEqual(notices,[]);
});

test("each kind of service content counts: funds, ledger, time, history, stock, replacements and stored armor",()=>{
  for(const [key,value] of Object.entries(stocked()))if(key!=="ledgerVersion")assert.equal(serviceCarried({...emptyService(),[key]:value}),true,key);
  assert.equal(serviceCarried(emptyService()),false);
});

// --- Import Data into an existing vehicle ---------------------------------------------------------------------------
// Foundry's importFromJSON saves with {diff:false,recursive:false,noHook:true}: no preUpdateActor hook runs, only the
// data model's _preUpdate. The core removes noHook from the options it passes there (found live, #186).
const IMPORT={diff:false,recursive:false};
test("a player's Import Data into a vehicle that isn't built keeps the vehicle's own service and the rest imports",async()=>{
  const {a}=await car({build:false,funds:100});
  const before=structuredClone(a.system.service);
  const changes={name:"Imported",system:{...structuredClone(a.system),notes:"from file",service:stocked()}};
  assert.equal(await VehicleData.prototype._preUpdate.call({parent:a},changes,IMPORT,owner),true);
  assert.deepEqual(changes.system.service,before);
  assert.equal(changes.system.notes,"from file");
  assert.deepEqual(notices,[["info",SERVICE_KEPT_ON_IMPORT]]);
  // The hook path accepts the same save once the service is kept.
  assert.equal(checkVehicleUpdate(a,changes,{recursive:false},owner.id),true);
});

test("a player's Import Data into a built vehicle is refused as a record change, with the service kept either way",async()=>{
  const {a}=await car({funds:100});
  const before=structuredClone(a.system.service);
  const changes={system:{...structuredClone(a.system),service:stocked()}};
  assert.equal(await VehicleData.prototype._preUpdate.call({parent:a},changes,IMPORT,owner),false);
  assert.deepEqual(changes.system.service,before);
  assert.deepEqual(notices,[["info",SERVICE_KEPT_ON_IMPORT],["warn",LOCKED_VEHICLE_RECORD]]);
});

test("the GM's Import Data is not changed by the data model, and a player's ordinary save is checked there too",async()=>{
  const {a}=await car({build:false});
  const imported={system:{...structuredClone(a.system),service:stocked()}};
  assert.equal(await VehicleData.prototype._preUpdate.call({parent:a},imported,IMPORT,gm),true);
  assert.deepEqual(imported.system.service,stocked());
  const ordinary={"system.service.fundsBase":9000};
  assert.equal(checkVehicleSave(a,ordinary,{},owner),false);
  assert.deepEqual(ordinary,{"system.service.fundsBase":9000});
  assert.deepEqual(notices,[["warn",LOCKED_SERVICE]]);
  assert.equal(checkVehicleSave(a,{"system.notes":"mine"},{},owner),true);
  assert.equal(checkVehicleSave(a,ordinary,{},gm),true);
  // The hook would refuse it as well.
  assert.equal(checkVehicleUpdate(a,ordinary,{},owner.id),false);
});

test("replacing system by any other form is still the service lock",async()=>{
  const {a}=await car({build:false});
  const replaced={system:new foundry.data.operators.ForcedReplacement({...structuredClone(a.system),service:stocked()})};
  assert.equal(vehicleUpdateRefusal(a,replaced,owner,{}),LOCKED_SERVICE);
  assert.equal(await VehicleData.prototype._preUpdate.call({parent:a},replaced,{},owner),false);
  // A non-recursive save carrying only part of the service replaces system too: the service is set back to the
  // vehicle's current one rather than taking the partial change, and the unbuilt vehicle takes the rest.
  const partial={system:{service:{fundsBase:9000}}};
  assert.equal(await VehicleData.prototype._preUpdate.call({parent:a},partial,{recursive:false},owner),true);
  assert.deepEqual(partial.system.service,a.system.service);
});

// --- Taking armor off a vehicle that already fails the design ------------------------------------------------------
// designFor(items,{armor,sidecarArmor}): the real design, plus one standing error and one the proposal adds below
// 18 front points, to stand for an overloaded vehicle and a rule the removal would break.
const failing=(a,{newBelow=null}={})=>(items,options)=>{
  const design=designFor(a,items,options);
  const front=(options?.armor??a.system.armor).front.max;
  return {...design,valid:false,errors:[...design.errors,"Maximum chassis load exceeded.",...(newBelow!==null&&front<newBelow?["A brush blade needs front armor."]:[])]};
};
test("armor comes off a vehicle that already fails the design when the removal adds no new error",async()=>{
  const {a,p}=await car();
  const rolls=[];
  const report=await removeArmor(a,{section:"body",facing:"front",layer:"plastic",points:3,tools:"basic"},p,async formula=>{rolls.push(formula);return {total:6};},null,failing(a));
  assert.match(report,/taken off/);
  assert.equal(a.system.armor.front.max,17);
  assert.equal(rolls.length,1);
});

test("armor comes off a genuinely overloaded vehicle through the real design check",async()=>{
  const {a,mech}=await car();
  await a.createEmbeddedDocuments("Item",[{name:"Heavy load",type:"equipment",system:{kind:"cargo",location:"equipment",weight:5000,cost:0,spaces:0,quantity:1,durability:{value:1,max:1}}}]);
  assert.ok(designFor(a).errors.includes("Maximum chassis load exceeded."));
  assert.match(await command("service",a,{...mech,operation:"removeArmor",facing:"front",layer:"plastic",points:3}),/taken off/);
  assert.equal(a.system.armor.front.max,17);
});

test("a removal that adds a design error is still refused, before the roll, naming only the new error",async()=>{
  const {a,p}=await car();
  const rolls=[];
  await assert.rejects(removeArmor(a,{section:"body",facing:"front",layer:"plastic",points:3,tools:"basic"},p,async formula=>{rolls.push(formula);return {total:6};},null,failing(a,{newBelow:18})),
    error=>error.message==="A brush blade needs front armor.");
  assert.deepEqual(rolls,[]);
  assert.equal(a.system.armor.front.max,20);
});

// --- The sheet's readiness mirrors use the services' requester check -----------------------------------------------
const purchase=(a,user,payload)=>purchaseBlocker({kind:"weapon",vehicle:a,user,active:false,preset:"gun",mount:"front",tools:payload.tools,items:a.items.contents,system:a.system,
  mechanic:game.actors.get(payload.person),designFor:items=>designFor(a,items),accessoryPart:part=>accessoryPurchasePart(a,part),accessoryQuote:part=>accessoryPurchaseQuote(a,part)});
const service=(a,user,payload,operation="repair",target)=>serviceBlocker({vehicle:a,user,active:false,operation,target,tools:payload.tools,items:a.items.contents,system:a.system,
  mechanic:game.actors.get(payload.person),vehicleUuid:a.uuid,designFor:items=>designFor(a,items)});
test("the purchase and service explanations refuse a vehicle the player doesn't own with the services' own reason",async()=>{
  const {a,mech}=await car();
  const weapon=a.items.find(item=>item.name==="Test gun")??(await gun(a),a.items.find(item=>item.name==="Test gun"));
  weapon.system.durability.value=Math.max(0,weapon.system.durability.max-1);
  assert.equal(purchase(a,owner,mech),null);
  assert.equal(service(a,owner,mech,"repair",weapon.id),null);
  notOwnedBy(a);
  assert.deepEqual(purchase(a,owner,mech),{reason:REFIT_NOT_OWNER,remedy:""});
  assert.deepEqual(service(a,owner,mech,"repair",weapon.id),{reason:REFIT_NOT_OWNER,remedy:""});
  // The same reason the service gives.
  await assert.rejects(execute({action:"purchaseWeapon",actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),...mech,preset:"gun",mount:"front"}},owner),/You must own this vehicle/);
  // A mirror called without a vehicle refuses rather than passing; the GM is unaffected.
  assert.deepEqual(purchaseBlocker({kind:"weapon",user:owner,system:a.system,items:[]}),{reason:REFIT_NOT_OWNER,remedy:""});
  assert.equal(purchase(a,gm,mech),null);
  assert.deepEqual(service(a,gm,{...mech,tools:"garage"},"repair",weapon.id),null);
  delete a.testUserPermission;
  // The owner may choose garage tools too (Sacha, 2026-12-24).
  assert.equal(service(a,owner,{...mech,tools:"garage"},"repair",weapon.id),null);
  assert.equal(purchase(a,owner,{...mech,tools:"garage"}),null);
});

// --- The refit panel's no-GM notice ---------------------------------------------------------------------------------
function sheetFor(document) {
  return Object.assign(Object.create(BallisticActorSheet.prototype),{document,id:`sheet-${document.id}`,rendered:true,renders:0,render(){this.renders++;}});
}
function renderable(a) {
  // The fields the fixture's vehicle lacks that the sheet reads, and Foundry's localization and property helpers.
  a.system.ignition??={running:false};a.system.doors??={left:false,right:false};
  game.i18n={localize:key=>key,format:key=>key};
  foundry.utils.getProperty=(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object);
}
test("the owner's rendered sheet context offers refit with their own mechanics and says whether a GM is connected",async()=>{
  const {a,p}=await car();
  const other=driver("Someone else's mechanic");notOwnedBy(other);game.actors.push(other);
  renderable(a);
  game.user=owner;
  const sheet=sheetFor(a);
  let context=await sheet._prepareContext({});
  assert.equal(context.refitAllowed,true);
  assert.equal(context.gmConnected,true);
  assert.deepEqual([...context.mechanics].map(person=>person.id),[p.id]);
  game.users.activeGM=null;
  context=await sheet._prepareContext({});
  assert.equal(context.gmConnected,false);
  assert.equal(sheet._gmConnected,false);
  // An observer gets no refit panel; the GM sees every character as a mechanic.
  game.user=observer;
  assert.equal((await sheet._prepareContext({})).refitAllowed,false);
  game.user=gm;game.users.activeGM=gm;
  assert.deepEqual([...(await sheet._prepareContext({})).mechanics].map(person=>person.id).sort(),[p.id,other.id].sort());
});

test("a GM connecting or leaving re-renders only the open vehicle sheets that show the other answer",async()=>{
  const {a}=await car();
  const p=driver("Person");game.actors.push(p);
  const shown=sheetFor(a),current=sheetFor(a),closed=sheetFor(a),person=sheetFor(p);
  shown._gmConnected=false;current._gmConnected=true;closed._gmConnected=false;closed.rendered=false;person._gmConnected=false;
  assert.equal(refreshRefitNotice([shown,current,closed,person],true),1);
  assert.deepEqual([shown.renders,current.renders,closed.renders,person.renders],[1,0,0,0]);
  // With the GM gone, the sheet prepared while one was connected is the one re-rendered.
  game.users.activeGM=null;
  assert.equal(refreshRefitNotice([shown,current]),1);
  assert.deepEqual([shown.renders,current.renders],[1,1]);
});

test("the client re-renders the notice on userConnected and on a role change",async()=>{
  const {readFileSync}=await import("node:fs");
  const main=readFileSync(new URL("../ballistic-asphalt.mjs",import.meta.url),"utf8");
  assert.match(main,/Hooks\.on\("userConnected",\(\)=>refreshRefitNotice\(\)\);/);
  assert.match(main,/if\(changes&&"role" in changes\)refreshRefitNotice\(\);/);
});

// Issue #28: a long vehicle's sheet lists its ten armor places. The stand-in body exists only in this file's process.
test("a long vehicle's sheet lists ten armor places; a car's lists six, and the back halves as targets once a long vehicle exists",async()=>{
  const {BODIES}=await import("../module/rules/construction.mjs"),{LONG_FACINGS}=await import("../module/rules/armor-locations.mjs");
  const {a}=await car({build:false});renderable(a);
  const armorGroups=context=>context.groups.map(group=>group.label).filter(label=>label.startsWith("BA.Armor"));
  let context=await sheetFor(a)._prepareContext({});
  assert.deepEqual(armorGroups(context),["front","rear","left","right","top","underbody"].map(side=>`BA.Armor.${side}`));
  assert.equal(context.facings.length,6);assert.equal(context.targetFacings.length,6);assert.equal(context.collisionFacings.length,6);
  assert.equal(context.serviceTargets.filter(target=>target.value.startsWith("armor:")).length,6);
  BODIES.bus40=[7000,5500,21000,60,0,40,18];
  try {
    const p=driver("Coach driver"),bus=vehicle("Coach",p);Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
    bus.system.armor=Object.fromEntries(LONG_FACINGS.map(side=>[side,{value:5,max:5,metal:0,metalMax:0}]));game.actors.push(p,bus);renderable(bus);
    const long=await sheetFor(bus)._prepareContext({});
    assert.deepEqual(armorGroups(long),LONG_FACINGS.map(side=>`BA.ArmorLong.${side}`));
    assert.deepEqual(long.groups.find(group=>group.label==="BA.ArmorLong.leftBack").fields.map(field=>field.name),["system.armor.leftBack.value","system.armor.leftBack.max","system.armor.leftBack.metal","system.armor.leftBack.metalMax"]);
    assert.deepEqual(long.facings.map(entry=>entry.label),["front","back","front left","front right","front top","front underbody","back left","back right","back top","back underbody"]);
    assert.deepEqual(long.targetFacings,long.facings);// A collision may strike the back half of a long side (issue #22).
    assert.deepEqual(long.collisionFacings.map(entry=>entry.value),["front","rear","left","right","top","underbody","leftBack","rightBack"]);
    assert.deepEqual(long.collisionFacings.slice(-2).map(entry=>entry.label),["back left (long vehicle)","back right (long vehicle)"]);
    assert.deepEqual(long.serviceTargets.filter(target=>target.value.startsWith("armor:")).map(target=>target.label).slice(6),["back left armor","back right armor","back top armor","back underbody armor"]);
    // The car's sheet now offers the back halves as places to aim at, and nothing else of its own changes.
    context=await sheetFor(a)._prepareContext({});
    assert.equal(context.facings.length,6);assert.equal(armorGroups(context).length,6);
    assert.deepEqual(context.targetFacings.slice(6).map(entry=>[entry.value,entry.label]),[["leftBack","back left (long vehicle)"],["rightBack","back right (long vehicle)"],["topBack","back top (long vehicle)"],["underbodyBack","back underbody (long vehicle)"]]);
  } finally {delete BODIES.bus40;}
});

test("an electric vehicle's sheet offers a fuel tank, then combustion engines once the tank is fitted",async()=>{
  const {a,p}=await car({funds:20000});renderable(a);
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
  const garage={person:p.id,tools:"garage"};
  let context=await sheetFor(a)._prepareContext({});
  // The tank is offered; the beam battery and boost bottle wait for an engine.
  assert.equal(context.enginePartPurchase.gas,false);assert.equal(context.enginePartPurchase.tanks.length,4);
  await command("service",a,{operation:"salvage",target:a.items.find(item=>item.system.kind==="plant").id,...garage});
  context=await sheetFor(a)._prepareContext({});
  assert.equal(context.plantPurchase.types.some(type=>type.value.startsWith("gas")),false);assert.equal(context.plantPurchase.mods,null);
  await command("purchaseEnginePart",a,{part:"fuelTank",tank:"light",gallons:15,...garage});
  context=await sheetFor(a)._prepareContext({});
  assert.equal(context.plantPurchase.types.some(type=>type.value==="gas200"),true);assert.equal(context.plantPurchase.types.some(type=>type.value==="car3"),true);
  assert.ok(context.plantPurchase.mods.length>0);
  // The design's own plant is still electric, so its quote names no modifications.
  assert.equal(context.plantPurchase.ownGas,false);
  await command("purchasePlant",a,{...garage,plant:"gas200"});
  context=await sheetFor(a)._prepareContext({});
  assert.equal(context.enginePartPurchase.gas,true);
  game.settings.get=get;
});

test("a combustion-engined vehicle's sheet lists the single engine changes with their prices and jobs",async()=>{
  const p=driver("Mechanic"),a=vehicle("Gas car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.initialized=false;a.system.design.plant="gas200";a.system.design.engineMods=["headers"];
  for(const item of [...a.items])a.items.splice(a.items.indexOf(item),1);
  const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
  try {
    await command("fuelTank",a,{tank:"light",gallons:15});await command("build",a);
    a.system.service={fundsBase:20000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[],replacements:[],armorStock:[]};renderable(a);
    const context=await sheetFor(a)._prepareContext({});
    const choices=Object.fromEntries(context.engineModChange.choices.map(choice=>[choice.value,choice.label]));
    assert.equal(choices["fit:blueprinting"],"Fit hand-balanced build: $3025 ($275 retrofit surcharge), hard job");
    assert.equal(choices["off:headers"],"Take off tuned exhaust: $0, hard job");
    assert.equal(choices["fit:carburetor"],"Fit single carburetor: $0, medium job");
    // What is fitted cannot be fitted again, and what is not fitted cannot be taken off.
    assert.equal("fit:headers" in choices,false);assert.equal("off:blueprinting" in choices,false);
    // An electric vehicle is offered none.
    const {a:electric}=await car();renderable(electric);
    assert.equal((await sheetFor(electric)._prepareContext({})).engineModChange,null);
  } finally {game.settings.get=get;}
});

// Classic p. 51: the driver's side is chosen as the vehicle is built (#34).
test("the designer offers the driver's seat side, left by default, fixes it once recorded, and has none for a cycle",async()=>{
  const {a}=await car();renderable(a);game.user=gm;
  const seat=async()=>(await sheetFor(a)._prepareContext({})).designChoices.find(choice=>choice.name==="driverSide");
  // A vehicle built before the choice existed is left-seated, and fixed; a design set to the right can be set back.
  delete a.system.originalConstruction.driverSideRecorded;delete a.system.originalConstruction.driverSide;delete a.system.design.driverSide;
  let choice=await seat();
  assert.equal(choice.locked,true);assert.equal(choice.options.find(option=>option.selected).value,"left");
  a.system.design.driverSide="right";assert.equal((await seat()).locked,false);
  a.system.initialized=false;a.system.originalConstruction={};delete a.system.design.driverSide;
  choice=await seat();
  assert.equal(choice.locked,false);assert.deepEqual(choice.options.map(option=>[option.value,option.selected]),[["left",true],["right",false]]);
  a.system.design.driverSide="right";a.system.originalConstruction={chassis:"standard",driverSideRecorded:true,driverSide:"right"};
  choice=await seat();
  assert.equal(choice.locked,true);assert.equal(choice.options.find(option=>option.selected).value,"right");
  a.system.design.body="cycleHeavy";assert.equal(await seat(),undefined);
});
