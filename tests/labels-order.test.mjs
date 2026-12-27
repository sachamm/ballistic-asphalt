// SPDX-License-Identifier: GPL-3.0-only
// Plain names for power plants and tires, and the order of the buy lists (issue #522). Neither changes a key, a
// value or a saved record.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

class BaseSheet {async _prepareContext(){return {};}}
class Field {constructor(options={}){this.options=options;}}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},
  abstract:{TypeDataModel:class {}},data:{fields:Object.fromEntries(["NumberField","StringField","SchemaField","ArrayField","BooleanField","ObjectField","AnyField"].map(name=>[name,Field]))},utils:{}};
const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
const {resetGameplay,driver,vehicle,command}=await import("./support/gameplay-fixture.mjs");
const {TIRES}=await import("../module/rules/construction.mjs");
const {PLANTS}=await import("../module/rules/power-plants.mjs");
const {INSTALLABLE_PRESETS,PRESETS,searchEquipment}=await import("../module/data/equipment.mjs");
const {PERSONAL_PRESETS}=await import("../module/data/personal-equipment.mjs");
const {buyListOrder}=await import("../module/rules/buy-list.mjs");
const {eligibleTripodPresets}=await import("../module/rules/personal-tripods.mjs");
const {personalLoadedPrice}=await import("../module/rules/personal-equipment.mjs");
const {allowedPublications,withdrawalOf,OPTIONAL_PUBLICATIONS}=await import("../module/rules/publications.mjs");
const {plantLabel,plantChoiceLabel,tireLabel,partLabel}=await import("../module/services/design-labels.mjs");
const {inventoryRows}=await import("../module/sheets/inventory-rows.mjs");
const {tripodPurchaseContext}=await import("../module/sheets/tripod-controls.mjs");

const lang=JSON.parse(await readFile(new URL("../lang/en.json",import.meta.url),"utf8"));
const localize=key=>key.split(".").reduce((value,part)=>value?.[part],lang)??key;
const everything=allowedPublications(Object.fromEntries(OPTIONAL_PUBLICATIONS.map(id=>[id,true])));
const english=()=>{game.i18n={localize,format:localize};};
// Every publication allowed, for the lists the sheet makes itself.
const allowAll=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?true:get(scope,key);};
beforeEach(()=>{resetGameplay();english();});

async function sheetContext(actor) {
  if(actor.type==="vehicle"){actor.system.ignition??={running:false};actor.system.doors??={left:false,right:false};}
  foundry.utils.getProperty=(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object);
  return Object.assign(Object.create(BallisticActorSheet.prototype),{document:actor,id:`sheet-${actor.id}`,rendered:true,render(){}})._prepareContext({});
}
async function mechanicCar() {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:9000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,garage:{person:p.id,tools:"garage"}};
}

test("the plant and tire tables keep their keys, order and values",()=>{
  assert.deepEqual(Object.entries(PLANTS),[
    ["car1",[500,500,3,5,800]],["car2",[1000,700,4,8,1400]],["car3",[2000,900,5,10,2000]],["car4",[3000,1100,6,12,2600]],
    ["car5",[6000,1000,6,12,3000]],["car6",[12000,2000,8,15,6700]],
    ["cycle1",[500,100,1,2,400]],["cycle2",[1000,150,1,3,600]],["cycle3",[1500,175,2,4,800]],["cycle4",[2000,200,2,5,1000]],["cycle5",[3000,250,3,6,1200]]
  ]);
  assert.deepEqual(Object.entries(TIRES),[["standard",[50,30,4]],["reinforced",[100,40,6]],["resistant",[200,50,9]],["solid",[500,75,12]],["plasticCore",[1000,150,25]]]);
});

test("every power plant and tire type has its own name in the language file",()=>{
  for(const [group,table,label] of [["PowerPlant",PLANTS,plantLabel],["TireType",TIRES,tireLabel]]) {
    assert.deepEqual(Object.keys(lang.BA[group]),Object.keys(table));
    const names=Object.keys(table).map(label);
    assert.equal(new Set(names).size,names.length);
    for(const key of Object.keys(table))assert.equal(label(key),lang.BA[group][key]);
  }
  assert.equal(plantChoiceLabel("car6"),"Top-output · $12000 · 6700 power factors");
  // Without a language file the key is shown, as before.
  game.i18n=undefined;assert.equal(plantLabel("car3"),"car3");
  game.i18n={localize:key=>key};assert.equal(tireLabel("resistant"),"resistant");
});

test("the vehicle sheet offers the same plants and tires in the same order, under their names",async()=>{
  const {a}=await mechanicCar();allowAll();
  const before=structuredClone(a.system.design),context=await sheetContext(a);
  const field=name=>Object.values(context).filter(Array.isArray).flat().find(entry=>entry?.name===name&&Array.isArray(entry.options));
  const plants=field("plant").options.filter(option=>Object.hasOwn(PLANTS,option.value)),tires=field("tire").options;
  assert.deepEqual(plants.map(option=>option.value),Object.keys(PLANTS));
  assert.deepEqual(plants.map(option=>option.label),Object.keys(PLANTS).map(plantChoiceLabel));
  assert.deepEqual(plants.filter(option=>option.selected).map(option=>option.value),["car3"]);
  assert.deepEqual(tires.map(option=>[option.value,option.label]),Object.keys(TIRES).map(key=>[key,tireLabel(key)]));
  assert.deepEqual(tires.filter(option=>option.selected).map(option=>option.value),["resistant"]);
  assert.deepEqual(context.tireChange.types.map(type=>[type.value,type.label]),Object.keys(TIRES).map(key=>[key,tireLabel(key)]));
  assert.deepEqual(a.system.design,before);
});

test("a bought power unit and a tire change save the same keys and read by name",async()=>{
  const {a,garage}=await mechanicCar();
  await command("service",a,{operation:"salvage",target:a.items.find(item=>item.system.kind==="plant").id,...garage});
  const offered=(await sheetContext(a)).plantPurchase.types;
  assert.match(offered.find(type=>type.value==="car4").label,/^Super: \$3300 /);
  assert.match(await command("purchasePlant",a,{...garage,plant:"car4"}),/Purchased Power unit \(Super\): \$3300,/);
  assert.equal(a.system.design.plant,"car4");assert.equal(a.system.installedPlant,"car4");
  assert.match(await command("changeTireType",a,{...garage,tire:"reinforced"}),/^Fitted \d+ heavy-duty tires for/);
  assert.equal(a.system.design.tire,"reinforced");
  const stored=a.system.service.salvaged.find(entry=>entry.system.kind==="tire");
  assert.equal(stored.tireSpec.tire,"resistant");assert.match(stored.name,/ \(Puncture-resistant\)$/);
});

test("a part saved under its key is listed by name and left as saved",()=>{
  const salvaged=[
    {inventoryId:"p",name:"Power unit (car4)",system:{kind:"plant",plant:"car4"}},
    {inventoryId:"t",name:"Tire 1 (resistant)",tireSpec:{tire:"resistant"},system:{kind:"tire"}},
    {inventoryId:"u",name:"Power unit",system:{kind:"plant"}},{inventoryId:"r",name:"My tire",tireSpec:{tire:"solid"},system:{kind:"tire"}},
    {inventoryId:"w",name:"Spare gun (car4)",system:{kind:"projectile"}}
  ],before=structuredClone(salvaged);
  assert.deepEqual(inventoryRows({system:{service:{salvaged}}}).map(row=>row.name),["Power unit (Super)","Tire 1 (Puncture-resistant)","Power unit","My tire","Spare gun (car4)"]);
  assert.deepEqual(salvaged,before);
  assert.equal(partLabel(undefined),undefined);
});

// Each list holds every entry exactly once, grouped by kind and priced upward within a kind.
function assertOrdered(keys,catalogue,price) {
  const group=key=>{const {type,system}=catalogue[key];return `${type}|${Boolean(system.personalMelee)}|${system.kind??""}`;};
  const seen=new Set();let last=null;
  for(const key of keys) {
    const now=group(key);
    if(now!==last){assert.equal(seen.has(now),false,`${now} is split`);seen.add(now);last=now;}
    else assert.ok(price(keys[keys.indexOf(key)-1])<=price(key),`${key} is out of price order`);
  }
  const firstComponent=keys.findIndex(key=>catalogue[key].type==="component");
  if(firstComponent>=0)assert.ok(keys.slice(firstComponent).every(key=>catalogue[key].type==="component"));
}

test("the vehicle equipment list holds every item, by kind and price, and leaves the catalogue alone",()=>{
  const before=JSON.stringify(INSTALLABLE_PRESETS),listed=searchEquipment("","",{allowed:everything}).map(entry=>entry.value);
  assert.deepEqual([...listed].sort(),Object.keys(INSTALLABLE_PRESETS).filter(key=>!withdrawalOf(INSTALLABLE_PRESETS[key])).sort(),"every entry that is sold");
  assertOrdered(listed,INSTALLABLE_PRESETS,key=>INSTALLABLE_PRESETS[key].system.cost??0);
  assert.equal(JSON.stringify(INSTALLABLE_PRESETS),before);
});

test("the sheet offers published fittings only to matching hosts",async()=>{
  const p=driver("Mechanic"),a=vehicle("Fleet",p);
  game.actors.push(p,a);
  const choices=async()=>new Set((await sheetContext(a)).presets.map(option=>option.value));
  assert.equal((await choices()).has("amphibiousConversion"),false);
  allowAll();
  const land=await choices();
  assert.ok(land.has("amphibiousConversion")&&land.has("sam"));
  assert.ok(!land.has("diverSled")&&!land.has("bombRack")&&!land.has("sonar"));
  Object.assign(a.system.design,{body:"speedboat",plant:"boatMedium",wheels:0});
  const boat=await choices();
  assert.ok(boat.has("torpedoDecoy")&&boat.has("standardTorpedo")&&boat.has("underwaterLaser"));
  assert.ok(!boat.has("oars")&&!boat.has("bomb"));
  Object.assign(a.system.design,{body:"watercraftHeavy",plant:"boatMini"});
  const personalCraft=await choices();
  assert.ok(!personalCraft.has("sonar")&&!personalCraft.has("miniTorpedo")&&!personalCraft.has("bilgePump"));
  Object.assign(a.system.design,{body:"heliStandard",plant:"heliStandard"});
  const heli=await choices();
  assert.ok(heli.has("bombRack")&&heli.has("bombBay")&&heli.has("clusterBomb"));
  assert.ok(!heli.has("seaAnchor"));
});

test("the personal equipment and tripod lists hold every item, by kind and loaded price",async()=>{
  const p=driver("Walker");Object.assign(p.system,{pedestrian:{prone:false,speed:null},campaign:{log:[],skills:[],skillPoints:[]},...p.system});game.actors.push(p);allowAll();
  const before=JSON.stringify([PERSONAL_PRESETS,PRESETS]),context=await sheetContext(p);
  const personal=context.personalPresets.map(entry=>entry.value);
  assert.deepEqual([...personal].sort(),Object.keys(PERSONAL_PRESETS).sort());
  assertOrdered(personal,PERSONAL_PRESETS,key=>personalLoadedPrice(PERSONAL_PRESETS[key]));
  for(const {value,label} of context.personalPresets)assert.ok(label.startsWith(PERSONAL_PRESETS[value].name)&&label.includes(` · $${personalLoadedPrice(PERSONAL_PRESETS[value])}`),label);
  const tripod=tripodPurchaseContext().tripodPresets;
  assert.deepEqual(tripod.map(entry=>entry.value).sort(),eligibleTripodPresets().sort());
  const shown=Object.fromEntries(tripod.map(({value,label})=>[value,Number(label.match(/ · \$([\d.]+)/)[1])]));
  assertOrdered(tripod.map(entry=>entry.value),PRESETS,key=>shown[key]);
  assert.equal(JSON.stringify([PERSONAL_PRESETS,PRESETS]),before);
});

test("equal kinds and prices fall back to the name, whatever order they came in",()=>{
  const item=(name,cost,extra={})=>({name,type:"weapon",system:{kind:"k",cost,...extra}});
  const entries=Object.entries({z:item("B",5),y:item("A",5),x:item("C",1,{personalMelee:true}),w:{name:"D",type:"component",system:{kind:"a"}},v:item("E",2)});
  const order=list=>buyListOrder(list).map(([key])=>key);
  assert.deepEqual(order(entries),["v","y","z","x","w"]);assert.deepEqual(order([...entries].reverse()),order(entries));
});
