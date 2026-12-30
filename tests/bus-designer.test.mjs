// SPDX-License-Identifier: GPL-3.0-only
// What the designer and the sheet offer for a bus (issue #28; Compendium 1990 pp. 60-62 and 64).
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {BODIES} from "../module/rules/construction.mjs";
import {BUSES_OFFERED,BUS_BODIES,BUS_BODY_NAMES,TRUCK_PLANTS,TRUCK_ENGINES,TRUCK_PLANT_NAMES,busDesignerChoices,isTruckPlant} from "../module/rules/oversized.mjs";
import {purchaseMounts} from "../module/rules/armor-locations.mjs";
import {BlueprintDraft} from "../module/sheets/blueprint-draft.mjs";
import {vehicleDestinations} from "../module/sheets/catalogue-vehicle.mjs";

test("all three bus bodies are offered in the body table together",()=>{
  assert.equal(BUSES_OFFERED,true);
  for(const body of Object.keys(BUS_BODIES))assert.equal(Object.hasOwn(BODIES,body),true,body);
});

test("every bus body and truck plant has a name of ours",()=>{
  assert.deepEqual(Object.keys(BUS_BODY_NAMES),Object.keys(BUS_BODIES));
  assert.deepEqual(Object.keys(TRUCK_PLANT_NAMES),Object.keys(TRUCK_PLANTS));
  assert.equal(isTruckPlant("truckLarge"),true);assert.equal(isTruckPlant("car3"),false);assert.equal(isTruckPlant("toString"),false);
});

test("the designer offers a bus its own chassis, suspension, plants and tire options",()=>{
  const choices=busDesignerChoices({body:"bus40",chassis:"standard",suspension:"heavy",plant:"truckRegular"});
  assert.deepEqual(choices.chassis,["standard","heavy","extraHeavy"]);
  assert.deepEqual(choices.suspension,["heavy"]);
  assert.deepEqual(choices.plant,[...Object.keys(TRUCK_PLANTS),...Object.keys(TRUCK_ENGINES)]);
  assert.equal(choices.wheels,10);
  assert.deepEqual(["steelbelt","radial","offroad","tireFireproof","slick","snowTire","reversed","streamlined","sloped","lightFrame","platinumCatalysts","superconductors","extraCells","highOutputCells"].filter(choices.flag),["steelbelt","tireFireproof","streamlined","sloped","lightFrame"]);
});

test("a choice the record already holds stays listed, so the sheet shows what is saved",()=>{
  // A midsize just changed to a bus still names its light chassis, improved suspension, car plant and radials.
  const choices=busDesignerChoices({body:"minibus",chassis:"light",suspension:"improved",plant:"car3",radial:true});
  assert.deepEqual(choices.chassis,["standard","heavy","extraHeavy","light"]);
  assert.deepEqual(choices.suspension,["heavy","improved"]);
  assert.equal(choices.plant.at(-1),"car3");assert.equal(choices.plant.length,10);
  assert.equal(choices.flag("radial"),true);assert.equal(choices.flag("offroad"),false);
  assert.throws(()=>busDesignerChoices({body:"midsize"}),/Not a bus body/);
});

test("a weapon bought for a long bus may go on the back half of a side",()=>{
  assert.deepEqual(purchaseMounts("midsize"),["front","rear","left","right","turret"]);
  assert.deepEqual(purchaseMounts("minibus"),["front","rear","left","right","turret"]);
  assert.deepEqual(purchaseMounts("bus30"),["front","rear","left","leftBack","right","rightBack","turret"]);
  assert.deepEqual(purchaseMounts("bus40"),purchaseMounts("bus30"));
});

test("the sheet takes its mounts and its wheel limit from the record, and the Blueprint offers the same places",async()=>{
  const draft=new BlueprintDraft({vehicle:{system:{design:{body:"bus40",chassis:"standard",suspension:"heavy",plant:"truckRegular",tire:"standard",wheels:10,armorType:"plastic"},armor:{},crew:[]}},items:[]});
  assert.deepEqual(vehicleDestinations(draft).map(({value})=>value).filter(value=>value.startsWith("facing:left")||value.startsWith("facing:right")).sort(),["facing:left","facing:leftBack","facing:right","facing:rightBack"]);
  draft.proposeBody("midsize");draft.accept();assert.equal(draft.system.design.wheels,4);
  draft.proposeBody("bus40");draft.accept();assert.equal(draft.system.design.wheels,10,"a bus body brings its own wheels");
  const sheet=await readFile(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/wheelMax:.*oversizedChoices\?oversizedChoices\.wheels:6/);
  const service=await readFile(new URL("../module/services/purchases.mjs",import.meta.url),"utf8");
  assert.match(service,/choice\(payload\.mount,vehiclePurchaseMounts\(actor\.system\.design\.body,actor\.system\.design\.bed\),"weapon mount"\)/);
  // The sheet's "can I buy this" check reads the same list, so it never refuses a mount the service takes.
  const readiness=await readFile(new URL("../module/rules/purchase-readiness.mjs",import.meta.url),"utf8");
  assert.match(readiness,/choice\(mount,vehiclePurchaseMounts\(system\.design\?\.body,system\.design\?\.bed\),"weapon mount"\)/);
});

// The paid services price a bus's tires and plant from the truck tables.
import {tireUnitProfile,partPurchaseQuote,purchasedPlantPart} from "../module/rules/purchases.mjs";
const coach={body:"bus40",chassis:"standard",suspension:"heavy",plant:"truckRegular",tire:"standard",wheels:10,armorType:"plastic"};

test("a replacement bus tire is a truck tire",()=>{
  assert.deepEqual((({cost,weight,dp})=>({cost,weight,dp}))(tireUnitProfile(coach)),{cost:150,weight:60,dp:8});
  // Steel belts: half again the price and weight, a quarter more damage points; fireproofing doubles the price.
  assert.deepEqual((({cost,weight,dp})=>({cost,weight,dp}))(tireUnitProfile({...coach,tire:"resistant",steelbelt:true,tireFireproof:true})),{cost:1800,weight:150,dp:22});
  assert.throws(()=>tireUnitProfile({...coach,radial:true}),/Truck tires are not made/);
  assert.throws(()=>tireUnitProfile(coach,{tire:"standard",offroad:true}),/Truck tires are not made/);
  assert.throws(()=>tireUnitProfile({...coach,tire:"plasticCore",tireFireproof:true}),/plastic-core truck tire cannot be fireproofed/);
  // A car's tire is as it was.
  assert.equal(tireUnitProfile({...coach,body:"midsize",plant:"car3",wheels:4}).cost,50);
});

test("a replacement bus plant is a truck plant with its own damage points",()=>{
  const part=purchasedPlantPart(coach,"truckLarge");
  assert.equal(part.system.plant,"truckLarge");assert.equal(part.system.durability.max,26);assert.match(part.name,/truck plant, large/);
  assert.equal(purchasedPlantPart(coach).name,"Power unit");
  // A combustion engine is not quoted for a bus.
  assert.throws(()=>partPurchaseQuote({type:"component",system:{kind:"plant",plant:"gas150",cost:0,weight:0,spaces:0,durability:{value:9,max:9}}},{design:coach}),/A bus takes a truck power plant/);
  const quote=partPurchaseQuote({type:"component",system:{kind:"plant",plant:"truckLarge",cost:0,weight:0,spaces:0,durability:{value:26,max:26}}},{design:coach});
  assert.equal(quote.base,20000);
});
