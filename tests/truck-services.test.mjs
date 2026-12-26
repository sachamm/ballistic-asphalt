// SPDX-License-Identifier: GPL-3.0-only
// Paid campaign services and oversized acceleration in play for ten-wheel trucks (issue #28; Compendium 1990 pp. 60-62).
import {test,beforeEach,after} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner,gm} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {partPurchaseQuote,purchasedPlantPart,tireUnitProfile,armorPurchaseQuote,bedBoxArmorPurchaseQuote} from "../module/rules/purchases.mjs";
import {facingArmorRepair,repairableArmorTargets} from "../module/rules/armor-repair.mjs";
import {armorReplacementPlan} from "../module/rules/armor-replacement.mjs";
import {tireSize} from "../module/rules/tire-fit.mjs";
import {fitStoredTire} from "../module/rules/tire-change.mjs";
import {BODIES,TRUCK_BED_LOCKED,originalConstruction} from "../module/rules/construction.mjs";
import {truckCabRow} from "../module/rules/oversized.mjs";
import {TRUCK_FACINGS,BASE_FACINGS} from "../module/rules/armor-locations.mjs";
import {vehicleUpdateRefusal,LOCKED_VEHICLE_FIELD,LOCKED_VEHICLE_RECORD} from "../module/rules/record-locks.mjs";
import {ownLimits} from "../module/services/engine-boost.mjs";
import {inventorySaleQuote,saleVehicle} from "../module/rules/inventory-sale.mjs";

BODIES.cabOverEngine=truckCabRow("cabOverEngine");
BODIES.cabLongHood=truckCabRow("cabLongHood");
after(()=>{delete BODIES.cabOverEngine;delete BODIES.cabLongHood;});

beforeEach(resetGameplay);

function truckDesign(overrides={}) {
  return {
    body:"cabLongHood",
    chassis:"standard",
    suspension:"heavy",
    plant:"truckRegular",
    tire:"standard",
    wheels:10,
    bed:"box",
    bedBox:false,
    cabDoors:false,
    armorType:"plastic",
    metalFinish:"plain",
    ...overrides
  };
}

async function builtTruck({design={},armor={},bedBoxArmor={},mechanic=3,funds=50000,items=[]}={}) {
  const mech=driver("Mechanic");
  mech.system.mechanic=mechanic;
  const fullDesign=truckDesign(design);
  const a=vehicle("Rig",mech);
  Object.assign(a.system.design,fullDesign);
  for(const face of TRUCK_FACINGS) {
    const pts=armor[face]??0;
    const isObj=typeof pts==="object";
    a.system.armor[face]={value:isObj?(pts.value??pts.max??0):pts,max:isObj?(pts.max??0):pts,metal:isObj?(pts.metal??pts.metalMax??0):0,metalMax:isObj?(pts.metalMax??0):0};
  }
  a.system.bedBoxArmor??={};
  for(const face of BASE_FACINGS) {
    const pts=bedBoxArmor[face]??0;
    const isObj=typeof pts==="object";
    a.system.bedBoxArmor[face]={value:isObj?(pts.value??pts.max??0):pts,max:isObj?(pts.max??0):pts,metal:isObj?(pts.metal??pts.metalMax??0):0,metalMax:isObj?(pts.metalMax??0):0};
  }
  for(const item of items)a.items.contents.push(item);
  game.actors.push(mech,a);
  await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[],armorStock:[]};
  return {mech,a};
}

test("truck tires share one oversized tire size and run through tire type change, salvage and replacement",async()=>{
  assert.equal(tireSize("cabOverEngine"),"truck");
  assert.equal(tireSize("cabLongHood"),"truck");
  assert.equal(tireSize("bus40"),"truck");
  assert.notEqual(tireSize("cabLongHood"),tireSize("van"));

  const design=truckDesign({body:"cabOverEngine",tire:"resistant",steelbelt:true,tireFireproof:true});
  assert.deepEqual((({cost,weight,dp})=>({cost,weight,dp}))(tireUnitProfile(design)),{cost:1800,weight:150,dp:22});
  assert.throws(()=>tireUnitProfile({...design,radial:true}),/Truck tires are not made/);

  const {mech,a}=await builtTruck({design:{body:"cabOverEngine",tire:"standard"},armor:{front:10},funds:10000});
  assert.equal(a.system.tires.length,10);
  // Paid tire type change replaces all 10 truck tires at truck tire price ($300 * 10 = $3,000, no retrofit charge).
  const change=await command("changeTireType",a,{tire:"reinforced",person:mech.id,tools:"basic"});
  assert.match(change,/Fitted 10 .* tires for \$3000 \(\$300 each, no retrofit charge\); 10 old tires stored/);
  assert.equal(fundsBalance(a.system.service),7000);
  assert.equal(a.system.design.tire,"reinforced");
  assert.equal(a.system.tires.every(t=>t.max===12&&t.value===12),true);
  assert.equal(a.system.service.salvaged.length,10);
  assert.equal(a.system.service.salvaged[0].tireSpec.size,"truck");

  // Salvage and replace a single wheel with a matching truck tire ($300).
  await command("service",a,{operation:"salvageTire",target:"tire:9",person:mech.id,tools:"basic"});
  assert.equal(a.system.tires[9].missing,true);
  await command("service",a,{operation:"replaceTire",target:"tire:9",person:mech.id,tools:"basic"});
  assert.equal(a.system.tires[9].missing,false);
  assert.equal(fundsBalance(a.system.service),6700);

  // Legacy bus tires saved with tireSpec.size === "bus40" still fit buses and ten-wheel trucks, not vans.
  const legacyBusTire={tireSpec:{tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false,snowTire:false,cycle:false,size:"bus40"},system:{kind:"tire",durability:{value:8,max:8}}};
  assert.doesNotThrow(()=>fitStoredTire({body:"bus40",tire:"standard",wheels:10},legacyBusTire,0));
  assert.doesNotThrow(()=>fitStoredTire({body:"cabOverEngine",tire:"standard",wheels:10},legacyBusTire,0));
  assert.throws(()=>fitStoredTire({body:"van",tire:"standard",wheels:4},legacyBusTire,0),/wrong size/);
});

test("truck plants, truck engines, 4-space turrets and resale work on ten-wheel trucks",async()=>{
  const rig=truckDesign({body:"cabLongHood",plant:"truckRegular"});
  // Electric truck plant replacement & upgrade quote.
  const largePlant=purchasedPlantPart(rig,"truckLarge");
  assert.equal(largePlant.system.durability.max,26);
  const q=partPurchaseQuote(largePlant,{design:rig});
  assert.equal(q.base,20000);assert.equal(q.surcharge,2000);

  // Truck combustion engine quote; car engine refused with truck-specific refusal.
  const truckEng=purchasedPlantPart(rig,"truckGasLarge",["truckTurbo"]);
  assert.equal(partPurchaseQuote(truckEng,{design:rig}).base,29500);
  assert.throws(()=>partPurchaseQuote(purchasedPlantPart(rig,"gas150"),{design:rig}),/A truck takes a truck power plant or a truck engine/);

  // 4-space turret purchase quote succeeds on oversized vehicles (buses and trucks).
  const turret={type:"component",system:{kind:"turret",capacity:4,cost:3000,weight:400,spaces:2,durability:{value:10,max:10}}};
  assert.equal(partPurchaseQuote(turret,{design:rig}).base,3000);
  assert.equal(partPurchaseQuote(turret,{design:{...rig,body:"bus40",bed:""}}).base,3000);

  // In-play plant salvage, resale, and paid upgrade on a ten-wheel truck.
  const {mech,a}=await builtTruck({design:{body:"cabLongHood",plant:"truckRegular"},armor:{front:10},funds:30000});
  const plantItem=a.items.contents.find(item=>item.system.kind==="plant");
  await command("service",a,{operation:"salvage",target:plantItem.id,person:mech.id,tools:"garage"});
  const salvagedPlant=a.system.service.salvaged.find(entry=>entry.system.kind==="plant");
  const sale=inventorySaleQuote(salvagedPlant,saleVehicle(a));
  assert.equal(sale.listPrice,15000);assert.equal(sale.price,7500);

  const report=await command("purchasePlant",a,{plant:"truckLarge",person:mech.id,tools:"garage"});
  assert.match(report,/\$22000, including \$2000 retrofit/);
  assert.equal(a.system.design.plant,"truckLarge");
  assert.equal(fundsBalance(a.system.service),8000);
});

test("in play ten-wheel trucks use oversized acceleration steps and truck turbocharger",()=>{
  const engine=(mods,turns=0)=>({type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:32,max:32},gas:{engine:"truckGasLarge",mods,...(turns?{faults:[{key:"transmission",turns}]}:{})}}});
  const actor=(speed,items)=>({system:{design:{body:"cabLongHood"},speed,acceleration:2.5,topSpeed:100,turnState:{}},items:{contents:items}});
  const state={id:"e",turn:1};
  assert.equal(ownLimits(actor(0,[engine([])]),state).acceleration,2.5);
  assert.equal(ownLimits(actor(25,[engine([])]),state).acceleration,5);
  assert.equal(ownLimits(actor(10,[engine(["truckTurbo"])]),state).acceleration,5);
  assert.equal(ownLimits(actor(40,[engine(["truckTurbo"])]),state).acceleration,10);
  // Transmission fault deducts 5 mph from the current step.
  assert.equal(ownLimits(actor(40,[engine(["truckTurbo"],1)]),state).acceleration,5);
});

test("long-hood cab and bed armor are priced at their own rates ($32 vs $30) in paid armor services",async()=>{
  // Long-hood cab armor is $32/15 lb (sloped adds 10% to cab only); bed armor is $30/14 lb (not sloped).
  const slopedRig=truckDesign({body:"cabLongHood",bed:"box",sloped:true});
  const cabQuote=armorPurchaseQuote({design:slopedRig,facing:"front",layer:"plastic",points:10});
  const bedQuote=armorPurchaseQuote({design:slopedRig,facing:"rear",layer:"plastic",points:10});
  assert.equal(cabQuote.unitCost,35.2);assert.equal(cabQuote.unitWeight,15);
  assert.equal(bedQuote.unitCost,30);assert.equal(bedQuote.unitWeight,14);

  const {mech,a}=await builtTruck({design:{body:"cabLongHood",bed:"box"},armor:{front:10,rear:10},funds:20000});
  // Purchase 3 points on bed rear: 3 * $30 = $90 base + $9 retrofit = $99.
  const buyBed=await command("purchaseArmor",a,{facing:"rear",layer:"plastic",points:3,person:mech.id,tools:"basic"});
  assert.match(buyBed,/\$99, including \$9 retrofit/);
  assert.equal(a.system.armor.rear.max,13);
  assert.equal(a.system.installedArmor.body.rear.plastic,13);

  // Remove 3 points from bed rear: stored at $30/pt = $90, 42 lb.
  await command("service",a,{operation:"removeArmor",section:"body",facing:"rear",layer:"plastic",points:3,person:mech.id,tools:"basic"});
  const stored=a.system.service.salvaged.at(-1);
  assert.equal(stored.system.cost,90);assert.equal(stored.system.weight,42);
  assert.equal(a.system.armor.rear.max,10);

  // Reinstall stored bed armor back onto rear.
  await command("service",a,{operation:"installPart",target:`stock:${stored.inventoryId}`,person:mech.id,tools:"basic"});
  assert.equal(a.system.armor.rear.max,13);

  // Whole-armor shop replacement prices cab at $32 and bed at $30.
  a.system.armor.front.value=5;a.system.armor.rear.value=8;
  const repl=armorReplacementPlan(a.system);
  const expectedBase=10*32+13*30;
  assert.equal(repl.base,expectedBase);
  assert.equal(repl.price,Math.round(expectedBase*1.1));
  assert.equal(repl.stored.find(entry=>entry.storedArmor.facing==="front").system.cost,10*32);
  assert.equal(repl.stored.find(entry=>entry.storedArmor.facing==="rear").system.cost,13*30);
});

test("open-bed armored box armor supports paid purchase, repair, removal, replacement and body armor type change",async()=>{
  const openRig=truckDesign({body:"cabOverEngine",bed:"open",bedBox:true});
  const q=bedBoxArmorPurchaseQuote({design:openRig,facing:"front",layer:"plastic",points:5});
  assert.equal(q.unitCost,11);assert.equal(q.unitWeight,5);assert.equal(q.base,55);assert.equal(q.surcharge,5.5);

  const {mech,a}=await builtTruck({
    design:{body:"cabOverEngine",bed:"open",bedBox:true},
    armor:{front:10,underbodyBack:5},
    bedBoxArmor:{front:6,rear:6,left:6,right:6,top:4,underbody:4},
    funds:30000
  });
  assert.equal(a.system.originalBedBoxArmor.recorded,true);
  assert.equal(a.system.originalBedBoxArmor.facings.front.plastic,6);

  // Repairable targets include armored box facings; repair restores damaged box armor.
  const targets=repairableArmorTargets(a.system);
  assert.ok(targets.some(t=>t.value==="bedBox:front"&&t.label==="armored box front armor"));
  a.system.bedBoxArmor.front.value=2;
  const repairCheck=facingArmorRepair(a.system,"bedBox:front");
  assert.equal(repairCheck.path,"system.bedBoxArmor.front.value");
  await command("service",a,{operation:"repair",target:"bedBox:front",venue:"shop"});
  assert.equal(a.system.bedBoxArmor.front.value,6);

  // Purchase & install 3 more plastic points on armored box front: $33 + $3.30 = $36.30.
  const buy=await command("purchaseArmor",a,{section:"bedBox",facing:"front",layer:"plastic",points:3,person:mech.id,tools:"basic"});
  assert.match(buy,/armored box's front: \$36\.3, including \$3\.3 retrofit/);
  assert.equal(a.system.bedBoxArmor.front.max,9);
  assert.equal(a.system.installedArmor.bedBox.front.plastic,9);

  // Remove 3 points from armored box front into storage ($33, 15 lb) and reinstall.
  await command("service",a,{operation:"removeArmor",section:"bedBox",facing:"front",layer:"plastic",points:3,person:mech.id,tools:"basic"});
  const stored=a.system.service.salvaged.at(-1);
  assert.equal(stored.storedArmor.section,"bedBox");assert.equal(stored.system.cost,33);assert.equal(stored.system.weight,15);
  assert.equal(a.system.bedBoxArmor.front.max,6);
  await command("service",a,{operation:"installPart",target:`stock:${stored.inventoryId}`,person:mech.id,tools:"basic"});
  assert.equal(a.system.bedBoxArmor.front.max,9);

  // Whole armor replacement includes armored box armor when damaged.
  a.system.bedBoxArmor.front.value=4;
  const repl=armorReplacementPlan(a.system);
  assert.ok(repl.rows.some(r=>r.section==="bedBox"&&r.facing==="front"&&r.cost===99));

  // Changing body plastic armor type to fireproof converts cab, bed and armored box armor together.
  await command("changeArmorType",a,{section:"body",layer:"plastic",armorType:"fireproof",person:mech.id,tools:"basic"});
  assert.equal(a.system.design.armorType,"fireproof");
  assert.equal(a.system.bedBoxArmor.front.max,0);
  const boxStock=a.system.service.armorStock.filter(entry=>entry.section==="bedBox");
  assert.equal(boxStock.length,6);
  const boxStored=a.system.service.salvaged.find(entry=>entry.storedArmor?.section==="bedBox"&&entry.storedArmor.facing==="front");
  assert.equal(boxStored.system.cost,9*11);

  // Metal finish change also converts open-bed armored box metal armor together with body metal.
  const {mech:m2,a:b}=await builtTruck({
    design:{body:"cabOverEngine",bed:"open",bedBox:true,metalFinish:"plain"},
    armor:{front:{max:5,metalMax:2}},
    bedBoxArmor:{front:{max:4,metalMax:2}},
    funds:30000
  });
  await command("changeArmorType",b,{section:"body",layer:"metal",armorType:"reflective",person:m2.id,tools:"basic"});
  assert.equal(b.system.design.metalFinish,"reflective");
  assert.equal(b.system.bedBoxArmor.front.metalMax,0);
  assert.ok(b.system.service.armorStock.some(entry=>entry.section==="bedBox"&&entry.layer==="metal"&&entry.facing==="front"));

  // Armored box services are refused when the truck has no open-bed armored box.
  const {mech:m3,a:boxTruck}=await builtTruck({design:{body:"cabOverEngine",bed:"box",bedBox:false},armor:{front:10},funds:5000});
  await assert.rejects(command("purchaseArmor",boxTruck,{section:"bedBox",facing:"front",layer:"plastic",points:3,person:m3.id,tools:"basic"}),/no open-bed armored box/);
});

test("first build locks truck bed, cabDoors, bedBox and bedBoxArmor against direct non-GM edits",async()=>{
  const {a}=await builtTruck({design:{body:"cabOverEngine",bed:"open",bedBox:true,cabDoors:false},armor:{front:10},bedBoxArmor:{front:6}});
  assert.throws(()=>originalConstruction({...a.system.design,bed:"box"},a.system.originalConstruction,true),new RegExp(TRUCK_BED_LOCKED.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
  assert.throws(()=>originalConstruction({...a.system.design,bedBox:false},a.system.originalConstruction,true),new RegExp(TRUCK_BED_LOCKED.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
  assert.throws(()=>originalConstruction({...a.system.design,cabDoors:true},a.system.originalConstruction,true),new RegExp(TRUCK_BED_LOCKED.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
  assert.equal(vehicleUpdateRefusal(a,{"system.bedBoxArmor.front.max":20},owner),LOCKED_VEHICLE_FIELD);
  assert.equal(vehicleUpdateRefusal(a,{"system.originalBedBoxArmor.recorded":false},owner),LOCKED_VEHICLE_RECORD);
  assert.equal(vehicleUpdateRefusal(a,{"system.bedBoxArmor.front.max":20},gm),null);
});
