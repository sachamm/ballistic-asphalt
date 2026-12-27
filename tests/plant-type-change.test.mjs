// SPDX-License-Identifier: GPL-3.0-only
// Issue #23: buying a power unit of another type (Classic p. 49 price, p. 52 retrofit charge, p. 41 Hard job). Sacha,
// 2026-12-23: a campaign may buy an upgrade or a change of type; it arrives charged to its own full capacity, the
// design must still pass with it, and after the first build the type changes only this way, never by a design edit.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {installedPlantType,PLANT_TYPE_LOCKED} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {purchasedPlantPart} from "../module/rules/purchases.mjs";
import {plantPurchaseRequest} from "../module/services/purchases.mjs";
import {designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// The fixture car is built with a car3 unit (10 DP). The fixture's 2d6 always rolls 6: a Mechanic+3 passes Hard with
// a garage and the Medium salvage with basic tools.
async function carWithoutPlant({funds=5000,charge=40}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  const plant=a.items.find(item=>item.system.kind==="plant");
  await command("service",a,{operation:"salvage",target:plant.id,person:p.id,tools:"basic"});
  a.system.power.value=charge;
  return {p,a,payload:{person:p.id,tools:"garage"}};
}
const plants=a=>a.items.filter(item=>item.system.kind==="plant");

test("the first build records the power unit type, and afterwards a design edit cannot change it",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  a.system.design.plant="car2";await command("build",a);
  assert.equal(a.system.installedPlant,"car2");
  a.system.design.plant="car4";
  await assert.rejects(command("build",a),error=>error.message===PLANT_TYPE_LOCKED);
  await assert.rejects(command("start"),error=>error.message===PLANT_TYPE_LOCKED);
  a.system.design.plant="car2";
  assert.equal(installedPlantType({plant:"car2"},"car2"),"car2");
  assert.equal(installedPlantType({plant:"car4"},""),"car4","a vehicle built before the record adopts its design's type");
});

test("a vehicle built before the type was recorded adopts its design's type at its next build or encounter",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);await command("build",a);
  a.system.installedPlant="";
  await command("build",a);assert.equal(a.system.installedPlant,"car3");
  a.system.installedPlant="";
  await command("start");assert.equal(a.system.installedPlant,"car3");
});

test("an upgrade is priced at p. 49 with the 10% retrofit charge, installed at Hard and charged to its own capacity",async()=>{
  const {a,payload}=await carWithoutPlant();
  const [cost,,,dp]=PLANTS.car4,capacity=designFor(a,undefined,{plant:"car4"}).powerCapacity;
  const before=designFor(a);
  const report=await command("purchasePlant",a,{...payload,plant:"car4"});
  assert.equal(cost,3000);
  assert.match(report,/Purchased Power unit \(car4\): \$3300, including \$300 retrofit surcharge\./);
  assert.match(report,new RegExp(`The new power unit is fully charged \\(${capacity} power units\\)\\.`));
  assert.equal(fundsBalance(a.system.service),1700);
  assert.equal(a.system.design.plant,"car4");assert.equal(a.system.installedPlant,"car4");
  const [unit]=plants(a);
  assert.deepEqual(unit.system.durability,{value:dp,max:dp});assert.equal(unit.system.plant,undefined,"the type lives on the design");
  assert.deepEqual(a.system.power,{value:capacity,max:capacity});
  const after=designFor(a);
  assert.equal(a.system.topSpeed,after.topSpeed);assert.equal(a.system.acceleration,after.acceleration);
  assert.notEqual(after.topSpeed,before.topSpeed,"the new type's power changes the top speed");
  // The vehicle builds again with its new type.
  await command("build",a);assert.equal(a.system.design.plant,"car4");
});

test("a type the design cannot carry is refused before anything is charged",async()=>{
  const {a,payload}=await carWithoutPlant({funds:50000});
  const proposed=designFor(a,undefined,{plant:"car6"});
  assert.equal(proposed.valid,false,"the fixture midsize cannot carry a car6 unit");
  await assert.rejects(command("purchasePlant",a,{...payload,plant:"car6"}),error=>error.message===proposed.errors.join(" "));
  assert.equal(fundsBalance(a.system.service),50000);assert.equal(a.system.service.salvaged.filter(entry=>entry.arrivesCharged).length,0);
  await assert.rejects(command("purchasePlant",a,{...payload,plant:"cycle3"}),/does not match the vehicle family/);
  await assert.rejects(command("purchasePlant",a,{...payload,plant:"warp"}),/power plant/);
  assert.equal(fundsBalance(a.system.service),50000);assert.equal(a.system.design.plant,"car3");
});

test("a failed Hard roll keeps the paid unit of the new type, and its later installation sets the type",async()=>{
  const {p,a,payload}=await carWithoutPlant();p.system.mechanic=0;
  const report=await command("purchasePlant",a,{...payload,plant:"car2"});
  assert.match(report,/Power unit \(car2\): installPart failed/);
  assert.equal(a.system.design.plant,"car3","nothing changes until it is installed");
  const [entry]=a.system.service.salvaged.filter(item=>item.arrivesCharged);
  assert.equal(entry.system.plant,"car2");
  p.system.mechanic=3;
  await command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"garage"});
  const capacity=designFor(a).powerCapacity;
  assert.equal(a.system.design.plant,"car2");assert.equal(a.system.installedPlant,"car2");
  assert.deepEqual(plants(a)[0].system.durability,{value:PLANTS.car2[3],max:PLANTS.car2[3]});
  assert.deepEqual(a.system.power,{value:capacity,max:capacity});
});

test("a same-type replacement keeps its #227 behaviour; the GM query refuses a non-owner",async()=>{
  const {a,payload}=await carWithoutPlant();
  assert.equal(plantPurchaseRequest(a).quote.surcharge,0);
  assert.equal(plantPurchaseRequest(a,{plant:"car4"}).quote.surcharge,PLANTS.car4[0]*0.1);
  assert.equal(purchasedPlantPart({plant:"car3"}).name,"Power unit");
  await assert.rejects(resolveGmQuery({action:"purchasePlant",actorUuid:a.uuid,payload:{...payload,plant:"car4"}},{user:observer}),/You must own this vehicle/);
  assert.match(await resolveGmQuery({action:"purchasePlant",actorUuid:a.uuid,payload},{user:gm}),/Purchased Power unit: \$2000, including \$0 retrofit surcharge/);
  assert.equal(a.system.design.plant,"car3");
});

test("after a type change, the original design's type is still the original one for the retrofit charge (pre-review)",async()=>{
  const {p,a,payload}=await carWithoutPlant({funds:20000});
  assert.equal(a.system.originalPlant,"car3");
  await command("purchasePlant",a,{...payload,plant:"car4"});
  assert.equal(a.system.originalPlant,"car3");assert.equal(a.system.design.plant,"car4");
  await command("service",a,{operation:"salvage",target:plants(a)[0].id,person:p.id,tools:"basic"});
  assert.equal(plantPurchaseRequest(a).quote.surcharge,300,"the car4 unit still varies from the original design");
  assert.equal(plantPurchaseRequest(a,{plant:"car3"}).quote.surcharge,0,"going back to the original type pays none");
  // A vehicle with no recorded original type takes it from its installed type before the first change.
  a.system.originalPlant="";a.system.installedPlant="car4";
  assert.equal(plantPurchaseRequest(a,{plant:"car4"}).quote.surcharge,0);
});

test("purchases refuse a vehicle whose design's type was edited away from the installed one",async()=>{
  const {a,payload}=await carWithoutPlant();
  a.system.design.plant="car4";
  await assert.rejects(command("purchasePlant",a,payload),error=>error.message===PLANT_TYPE_LOCKED);
  assert.equal(fundsBalance(a.system.service),5000);
});
