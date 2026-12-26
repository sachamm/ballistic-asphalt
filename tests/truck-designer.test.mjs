// SPDX-License-Identifier: GPL-3.0-only
// Truck designer, twelve armor places, armored box armor, tipping bed controls and target facings on the sheet (issue #28).
import {test,beforeEach,after} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

class BaseSheet {async _prepareContext(){return {};}}
class Field {constructor(options={}){this.options=options;}}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},
  abstract:{TypeDataModel:class {}},data:{fields:Object.fromEntries(["NumberField","StringField","SchemaField","ArrayField","BooleanField","ObjectField","AnyField"].map(name=>[name,Field]))},utils:{}};

const {BallisticActorSheet,armorFacingChoices}=await import("../module/sheets/record-sheet.mjs");
const {designDraft,designFieldLabel}=await import("../module/sheets/design-totals.mjs");
const {BODIES}=await import("../module/rules/construction.mjs");
const {TRUCK_PLANTS,TRUCK_ENGINES,TRUCK_BEDS,TRUCK_CAB_NAMES,TRUCK_BED_NAMES,TRUCKS_OFFERED,truckCabRow,truckDesignerChoices}=await import("../module/rules/oversized.mjs");
const {TRUCK_FACINGS,BASE_FACINGS,placeLabel}=await import("../module/rules/armor-locations.mjs");
const {resetGameplay,driver,vehicle}=await import("./support/gameplay-fixture.mjs");
const {encounter}=await import("../module/services/gameplay.mjs");

BODIES.cabOverEngine=truckCabRow("cabOverEngine");
BODIES.cabLongHood=truckCabRow("cabLongHood");
after(()=>{delete BODIES.cabOverEngine;delete BODIES.cabLongHood;});

beforeEach(resetGameplay);

function renderable(actor) {
  actor.system.doors??={left:false,right:false};
  actor.system.ignition??={running:true,operation:null};
  game.i18n={localize:key=>key,format:key=>key};
  foundry.utils.getProperty=(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object);
}
const sheetFor=document=>Object.assign(Object.create(BallisticActorSheet.prototype),{document,id:`sheet-${document.id}`,isEditable:true,_rulesSupported:true,rendered:true,renders:0,render(){this.renders++;}});

function makeTruck({body="cabOverEngine",bed="open",bedBox=false,cabDoors=false}={}) {
  const p=driver("Trucker"),a=vehicle("Rig",p);
  Object.assign(a.system.design,{body,bed,bedBox,cabDoors,chassis:"standard",suspension:"heavy",plant:"truckRegular",tire:"standard",wheels:10});
  a.system.armor=Object.fromEntries(TRUCK_FACINGS.map(side=>[side,{value:5,max:5,metal:0,metalMax:0}]));
  a.system.bedBoxArmor=Object.fromEntries(BASE_FACINGS.map(side=>[side,{value:4,max:4,metal:0,metalMax:0}]));
  renderable(a);
  game.actors.push(p,a);
  return {p,a};
}

test("vehicle sheets use craft armor places and include a semi flatbed's armored box",async()=>{
  const {hoverBodyRow}=await import("../module/rules/hovercraft.mjs");
  const {boatBodyRow}=await import("../module/rules/boats.mjs");
  const {semiTrailerBodyRow}=await import("../module/rules/big-rigs.mjs");
  for(const [body,row,plant,wheels,count,field] of [
    ["hoverCargo",hoverBodyRow,"boatHeavyDuty",0,10,"armor.topBack"],
    ["speedboat",boatBodyRow,"boatMedium",0,7,"armor.deck"],
    ["semiFlatbed",semiTrailerBodyRow,"truckSuper",8,10,"bedBoxArmor.rear"]
  ]) {
    const previous=BODIES[body];
    BODIES[body]=row(body);
    try {
      const {a}=makeTruck({body,bed:"",bedBox:body==="semiFlatbed"});
      Object.assign(a.system.design,{plant,wheels,thrustFans:3,trailerFrontWheels:0});
      const ctx=await sheetFor(a)._prepareContext({});
      const fields=ctx.groups.flatMap(g=>g.fields.map(f=>f.name));
      assert.equal(fields.filter(n=>/^system\.armor\.\w+\.value$/.test(n)).length,count);
      assert.ok(fields.includes(`system.${field}.max`));
      if(!wheels)assert.equal(ctx.designChoices.find(c=>c.name==="plant").options.find(o=>o.selected).value,plant);
    } finally {
      if(previous)BODIES[body]=previous;else delete BODIES[body];
    }
  }
});

test("truckDesignerChoices offers truck chassis, suspension, plants, engines, beds and flags while keeping TRUCKS_OFFERED false",()=>{
  assert.equal(TRUCKS_OFFERED,false);
  assert.deepEqual(Object.keys(TRUCK_CAB_NAMES),["cabOverEngine","cabLongHood"]);
  assert.deepEqual(Object.keys(TRUCK_BED_NAMES),Object.keys(TRUCK_BEDS));
  const choices=truckDesignerChoices({body:"cabOverEngine",chassis:"standard",suspension:"heavy",plant:"truckRegular",bed:"open"});
  assert.deepEqual(choices.chassis,["standard","heavy","extraHeavy"]);
  assert.deepEqual(choices.suspension,["heavy"]);
  assert.deepEqual(choices.plant,[...Object.keys(TRUCK_PLANTS),...Object.keys(TRUCK_ENGINES)]);
  assert.deepEqual(choices.bed,["",...Object.keys(TRUCK_BEDS)]);
  assert.equal(choices.wheels,10);
  assert.deepEqual(["steelbelt","radial","offroad","tireFireproof","slick","snowTire","reversed","streamlined","sloped","lightFrame","cabDoors","bedBox"].filter(choices.flag),["steelbelt","tireFireproof","streamlined","sloped","lightFrame","cabDoors","bedBox"]);
  assert.throws(()=>truckDesignerChoices({body:"bus40"}),/Not a truck cab/);
});

test("truck sheet lists twelve armor places with cab/bed labels, bed choice, cabDoors/bedBox flags and open-bed armored box groups",async()=>{
  const {a}=makeTruck({body:"cabLongHood",bed:"open",bedBox:true,cabDoors:true});
  const ctx=await sheetFor(a)._prepareContext({});

  const armorGroups=ctx.groups.map(g=>g.label).filter(label=>label.startsWith("BA.Armor"));
  assert.equal(armorGroups.filter(label=>label.startsWith("BA.ArmorTruck.")).length,12);
  assert.equal(armorGroups.filter(label=>label.startsWith("BA.ArmorBedBox.")).length,6);
  assert.deepEqual(ctx.groups.find(g=>g.label==="BA.ArmorTruck.cabBack").fields.map(f=>f.name),["system.armor.cabBack.value","system.armor.cabBack.max","system.armor.cabBack.metal","system.armor.cabBack.metalMax"]);
  assert.deepEqual(ctx.groups.find(g=>g.label==="BA.ArmorBedBox.front").fields.map(f=>f.name),["system.bedBoxArmor.front.value","system.bedBoxArmor.front.max","system.bedBoxArmor.front.metal","system.bedBoxArmor.front.metalMax"]);

  assert.equal(ctx.wheelMax,10);
  const bedChoice=ctx.designChoices.find(c=>c.name==="bed");
  assert.ok(bedChoice);
  assert.equal(bedChoice.options.find(o=>o.selected)?.value,"open");
  assert.equal(ctx.designChoices.some(c=>c.name==="higherTurret"),false,"trucks do not show bus higher-turret selector");

  const flagNames=ctx.designFlags.map(f=>f.name);
  assert.ok(flagNames.includes("cabDoors"));
  assert.ok(flagNames.includes("bedBox"));

  // Twelve armor facings labeled with placeLabel.
  assert.deepEqual(ctx.facings.map(f=>f.value),TRUCK_FACINGS);
  assert.deepEqual(ctx.facings.map(f=>f.label),TRUCK_FACINGS.map(side=>placeLabel(side,"cabLongHood")));
  assert.deepEqual(ctx.targetFacings.map(f=>f.value),TRUCK_FACINGS);
  assert.ok(ctx.serviceTargets.some(t=>t.value==="armor:cabBack"&&t.label==="cab back armor"));
  assert.ok(ctx.serviceTargets.some(t=>t.value==="armor:bedFront"&&t.label==="bed front armor"));
  assert.ok(ctx.armorSections.some(s=>s.value==="bedBox"));
});

test("when a truck is in the world, other vehicles and pedestrians gain cabBack and bedFront target facings, and tipper controls show in play",async()=>{
  const {a:tipper}=makeTruck({body:"cabOverEngine",bed:"tipper"});
  const p2=driver("CarDriver"),car=vehicle("Car",p2);
  renderable(car);
  p2.system.onFoot=true;p2.system.pedestrian={prone:false,speed:10,pace:"run",cover:"open"};
  p2.system.campaign={skills:[],skillPoints:[],general:0,months:0,prestige:0,log:[],funds:0};
  p2.system.personalEffects={};p2.system.health={value:3,max:3};p2.system.medical={log:[]};
  game.actors.push(p2,car);
  await game.settings.set("ballistic-asphalt","encounter",{...encounter(),active:true,id:"e",turn:1,phase:1,participants:[tipper.uuid,car.uuid,p2.uuid]});
  tipper.system.turnState.tipper={position:10,mode:"raising",spilling:true,spillSteps:0};

  const carCtx=await sheetFor(car)._prepareContext({});
  assert.ok(carCtx.targetFacings.some(f=>f.value==="cabBack"));
  assert.ok(carCtx.targetFacings.some(f=>f.value==="bedFront"));
  assert.ok(carCtx.collisionFacings.some(f=>f.value==="cabBack"));

  const pedCtx=await sheetFor(p2)._prepareContext({});
  assert.ok(pedCtx.personalBackHalves.some(f=>f.value==="cabBack"));
  assert.ok(pedCtx.personalBackHalves.some(f=>f.value==="bedFront"));
  assert.equal(pedCtx.tipperOutside,true);

  const tipperCtx=await sheetFor(tipper)._prepareContext({});
  assert.ok(tipperCtx.tipper);
  assert.match(tipperCtx.tipper.status,/Raising \(29%, 5 turns to full height\); loose cargo spilling out/);
});

test("template includes armored box target option, armor sections and tipping bed controls, and designDraft reads bedBoxArmor",async()=>{
  const template=await readFile(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/data-input="targetType">[^]*?value="bedBox">Armored weapon box \(open-bed truck\)/);
  assert.doesNotMatch(template,/data-input="personalTarget">[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="bedBox">/);
  assert.match(template,/data-tipper-controls/);
  assert.match(template,/data-tipper-outside/);
  assert.match(template,/data-action="tipBed"/);
  assert.match(template,/armorSections\.length/);

  // Minimal DOM stub verifying designDraft and designFieldLabel handle bedBoxArmor fields.
  const input={
    name:"system.bedBoxArmor.front.max",type:"number",value:"12",disabled:false,validity:{},
    closest:sel=>sel==="label"?{childNodes:[{nodeType:3,textContent:"Maximum"}]}:sel==="fieldset"?{querySelector:()=>({childNodes:[{nodeType:3,textContent:"Armored box front armor"}]})}:null
  };
  const draft=designDraft({querySelectorAll:()=>[input]});
  assert.deepEqual(draft.bedBoxArmor,{front:{max:12}});
  assert.equal(designFieldLabel(input),"Armored box front armor: Maximum");
});

test("switching paid armorSection to bedBox updates armorFacing to the six armored-box facings and dispatches valid purchase payloads",()=>{
  const {p,a}=makeTruck({body:"cabLongHood",bed:"open",bedBox:true});
  for(const face of ["bedFront","leftBack","rightBack","topBack","rear"])a.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  assert.deepEqual(armorFacingChoices("cabLongHood","bedBox"),BASE_FACINGS.map(value=>({value,label:`armored box ${value}`})));
  assert.deepEqual(armorFacingChoices("cabLongHood","body").map(c=>c.value),TRUCK_FACINGS);

  // Minimal DOM stub for _bindArmorPurchase + purchaseArmor action.
  const makeSelect=(initialValue)=>{
    const listeners=[];
    return {
      value:initialValue,options:[],
      ownerDocument:{createElement:()=>({value:"",textContent:""})},
      replaceChildren(...nodes){this.options=nodes;},
      addEventListener(type,fn){listeners.push({type,fn});},
      trigger(type){for(const l of listeners)if(l.type===type)l.fn();}
    };
  };
  const sectionSel=makeSelect("body"),facingSel=makeSelect("leftBack"),layerSel=makeSelect("plastic"),pointsInput=makeSelect("3");
  const mechSel=makeSelect(p.id),toolsSel=makeSelect("basic"),output={textContent:""};
  const controls={armorSection:sectionSel,armorFacing:facingSel,armorLayer:layerSel,armorPoints:pointsInput,mechanic:mechSel,serviceTools:toolsSel};
  const sheet=sheetFor(a);
  sheet.element={querySelector:sel=>{
    if(sel==='[data-armor-quote]')return output;
    const m=/\[data-input="([^"]+)"\]/.exec(sel);
    return m?controls[m[1]]??null:null;
  }};
  sheet._bindArmorPurchase({});
  assert.equal(facingSel.options.length,12);
  assert.equal(facingSel.value,"leftBack");

  // Switching to bedBox swaps to the 6 armored-box facings and resets invalid "leftBack" to "front".
  sectionSel.value="bedBox";
  sectionSel.trigger("change");
  assert.deepEqual(facingSel.options.map(o=>[o.value,o.textContent]),BASE_FACINGS.map(v=>[v,`armored box ${v}`]));
  assert.equal(facingSel.value,"front");
  assert.match(output.textContent,/armored box armor \$33/);

  // Selecting "left" on bedBox and invoking purchaseArmor sends section:"bedBox", facing:"left".
  facingSel.value="left";
  const calls=[];
  sheet._command=(action,payload)=>{calls.push({action,payload});return Promise.resolve("ok");};
  BallisticActorSheet.DEFAULT_OPTIONS.actions.purchaseArmor.call(sheet);
  assert.deepEqual(calls,[{action:"purchaseArmor",payload:{section:"bedBox",facing:"left",layer:"plastic",points:3,person:p.id,tools:"basic"}}]);
});

test("tipBed sheet action dispatches cab crew payload from truck and targetUuid payload from on-foot pedestrian",()=>{
  const {p,a}=makeTruck({body:"cabOverEngine",bed:"tipper"});
  const calls=[];
  const truckSheet=sheetFor(a);
  truckSheet._input=key=>key==="firer"?p.id:"";
  truckSheet._command=(action,payload)=>{calls.push({action,payload});return Promise.resolve("ok");};
  BallisticActorSheet.DEFAULT_OPTIONS.actions.tipBed.call(truckSheet,null,{dataset:{mode:"raise"}});
  assert.deepEqual(calls[0],{action:"tipBed",payload:{control:"cab",person:p.id,mode:"raise"}});

  const ped=driver("Loader");
  const pedSheet=sheetFor(ped);
  assert.equal(truckSheet._usesSceneTarget("tipBed",{control:"cab",mode:"raise"}),false,"cab tipBed does not require a scene target");
  assert.equal(pedSheet._usesSceneTarget("tipBed",{mode:"lower"}),true,"bed-side tipBed requires an unambiguous scene target");
  pedSheet._command=(action,payload)=>{calls.push({action,payload});return Promise.resolve("ok");};
  const prevTargets=game.user.targets;
  try {
    game.user.targets=Object.assign(new Set([{document:{uuid:"Scene.s1.Token.t1"}}]),{first:()=>({document:{uuid:"Scene.s1.Token.t1"}})});
    BallisticActorSheet.DEFAULT_OPTIONS.actions.tipBed.call(pedSheet,null,{dataset:{mode:"lower"}});
  } finally {
    game.user.targets=prevTargets;
  }
  assert.deepEqual(calls[1],{action:"tipBed",payload:{targetUuid:"Scene.s1.Token.t1",mode:"lower"}});
});

test("reversed flag stays unlocked on an initialized non-truck with no originalConstruction chassis",async()=>{
  const p=driver("Driver"),car=vehicle("LegacyCar",p);
  car.system.initialized=true;
  car.system.originalConstruction={};
  renderable(car);
  game.actors.push(p,car);
  const ctx=await sheetFor(car)._prepareContext({});
  assert.equal(ctx.designFlags.find(f=>f.name==="reversed")?.locked,false);
});
