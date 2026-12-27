// SPDX-License-Identifier: GPL-3.0-only
// Issue #23: a replacement power unit bought between encounters (Classic p. 49 price, p. 52 retrofit charge, p. 41
// Hard job). Sacha, 2026-12-23: a newly bought unit arrives fully charged; the old unit's charge leaves with it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,saved,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {installedPlantCharge,purchasedPlantPart} from "../module/rules/purchases.mjs";
import {plantPurchaseRequest} from "../module/services/purchases.mjs";
import {resolveGmQuery,usesGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// The fixture car has a car3 unit: $2000, 10 DP, 5 spaces, so 250 power units. The fixture's 2d6 always rolls 6:
// a Mechanic+3 needs 7 for Hard (8 with a garage, 6 with basic tools) and 5 for the Medium salvage.
async function carWithoutPlant({funds=3000,charge=40}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  const plant=a.items.find(item=>item.system.kind==="plant");
  await command("service",a,{operation:"salvage",target:plant.id,person:p.id,tools:"basic"});
  assert.equal(a.items.some(item=>item.system.kind==="plant"),false);
  a.system.power.value=charge;
  return {p,a,payload:{person:p.id,tools:"garage"}};
}
const plants=a=>a.items.filter(item=>item.system.kind==="plant");
const bought=a=>(a.system.service.salvaged??[]).filter(entry=>entry.arrivesCharged===true);

test("a bought replacement power unit installs at Hard and arrives fully charged",async()=>{
  const {a,payload}=await carWithoutPlant();
  assert.equal(usesGmQuery("purchasePlant"),true);
  const report=await command("purchasePlant",a,payload);
  assert.match(report,/Purchased Power unit: \$2000, including \$0 retrofit surcharge\./);
  assert.match(report,/The new power unit is fully charged \(250 power units\)\./);
  assert.equal(fundsBalance(a.system.service),1000);
  const [plant]=plants(a);
  assert.deepEqual({dp:plant.system.durability,location:plant.system.location,marker:plant.arrivesCharged},{dp:{value:10,max:10},location:"frontPlant",marker:undefined});
  assert.deepEqual({value:a.system.power.value,max:a.system.power.max},{value:250,max:250});
  // The salvaged old unit stays in the parts inventory; the bought entry is released.
  assert.equal(bought(a).length,0);assert.equal(a.system.service.salvaged.filter(entry=>entry.system.kind==="plant").length,1);
  const log=a.system.service.log.at(-2);
  assert.deepEqual({operation:log.operation,cost:log.cost,retrofit:log.retrofitCost},{operation:"purchase",cost:2000,retrofit:0});
});

test("a bought unit whose roll fails waits in inventory and is charged when installed later",async()=>{
  const {p,a}=await carWithoutPlant();
  const report=await command("purchasePlant",a,{person:p.id,tools:"basic"});
  assert.match(report,/installPart failed/);
  assert.equal(plants(a).length,0);assert.equal(a.system.power.value,40);assert.equal(fundsBalance(a.system.service),1000);
  const [entry]=bought(a);
  assert.ok(entry,"the paid unit stays in the parts inventory with its charge marker");
  await assert.rejects(command("purchasePlant",a,{person:p.id,tools:"garage"}),/already waiting in the parts inventory/);
  assert.equal(fundsBalance(a.system.service),1000);
  const installed=await command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"garage"});
  assert.match(installed,/fully charged \(250 power units\)/);
  assert.equal(plants(a).length,1);assert.equal(a.system.power.value,250);assert.equal(fundsBalance(a.system.service),1000);
});

test("reinstalling a salvaged power unit keeps the vehicle's current charge",async()=>{
  const {p,a}=await carWithoutPlant({charge:40});
  const [old]=a.system.service.salvaged.filter(entry=>entry.system.kind==="plant");
  const report=await command("service",a,{operation:"installPart",target:`stock:${old.inventoryId}`,person:p.id,tools:"garage"});
  assert.doesNotMatch(report,/fully charged/);
  assert.equal(plants(a).length,1);assert.equal(a.system.power.value,40);
});

test("a release that fails after the unit is created finishes on retry with one unit and one full charge",async()=>{
  const {p,a,payload}=await carWithoutPlant();
  const original=a.update;let failed=false;
  a.update=async function(update){
    if(!failed&&"system.power.value" in update){failed=true;throw new Error("Database write failed.");}
    return original.call(this,update);
  };
  const report=await command("purchasePlant",a,payload);
  a.update=original;
  assert.match(report,/Installation was not completed/);
  assert.equal(plants(a).length,1,"the unit was created under its saved id");assert.equal(a.system.power.value,40);
  const [entry]=bought(a);assert.ok(entry.installing);
  const minutes=a.system.service.minutes;
  const retry=await command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"garage"});
  assert.match(retry,/installation finished from its saved successful roll\. The new power unit is fully charged \(250 power units\)/);
  assert.equal(plants(a).length,1);assert.equal(bought(a).length,0);assert.equal(a.system.power.value,250);
  assert.equal(a.system.service.minutes,minutes,"the retry does not roll again");assert.equal(fundsBalance(a.system.service),1000);
});

test("a replacement unit is refused before anything is charged",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds:3000,minutes:0,log:[],salvaged:[],replacements:[]};
  await assert.rejects(command("purchasePlant",a,{person:p.id,tools:"garage"}),/Salvage the installed power unit before buying a replacement/);
  assert.equal(fundsBalance(a.system.service),3000);
  const poor=await carWithoutPlant({funds:1999});
  await assert.rejects(command("purchasePlant",poor.a,poor.payload),/Purchase requires \$2000/);
  assert.equal(fundsBalance(poor.a.system.service),1999);assert.equal(bought(poor.a).length,0);
  // Hard is out of reach for an untrained mechanic.
  const novice=await carWithoutPlant();novice.p.system.mechanic=-1;
  await assert.rejects(command("purchasePlant",novice.a,novice.payload),/cannot be attempted at this mechanic level/);
  assert.equal(fundsBalance(novice.a.system.service),3000);
  const busy=await carWithoutPlant();saved.active=true;
  await assert.rejects(command("purchasePlant",busy.a,busy.payload),/between encounters/);
  saved.active=false;assert.equal(fundsBalance(busy.a.system.service),3000);
});

test("the retrofit charge applies only to a unit that differs from the recorded original",async()=>{
  const {a}=await carWithoutPlant();
  // First builds record accessories before the unit exists, so the design's own unit counts as original.
  assert.equal(a.system.originalAccessories.slots.some(slot=>slot.key.startsWith('["plant"')),false);
  assert.equal(plantPurchaseRequest(a).quote.surcharge,0);
  a.system.originalAccessories={recorded:true,origin:"legacy-current",slots:[{key:JSON.stringify(["plant","car2"]),count:1}]};
  assert.deepEqual({total:plantPurchaseRequest(a).quote.total,surcharge:plantPurchaseRequest(a).quote.surcharge},{total:2200,surcharge:200});
  a.system.originalAccessories.slots=[{key:JSON.stringify(["plant","car3"]),count:1}];
  assert.equal(plantPurchaseRequest(a).quote.surcharge,0);
});

test("the charge rule fills only a bought unit",()=>{
  const part=purchasedPlantPart({plant:"cycle3"});
  assert.deepEqual(part.system.durability,{value:4,max:4});
  assert.equal(installedPlantCharge(part,100),100);
  assert.equal(installedPlantCharge({...part,arrivesCharged:undefined},100),null);
  assert.equal(installedPlantCharge({type:"component",arrivesCharged:true,system:{kind:"radio"}},100),null);
  assert.throws(()=>purchasedPlantPart({plant:"warp"}),/power plant/);
});

test("the purchase is resolved by the active GM's query handler, refusing a non-owner as requester",async()=>{
  const {a,payload}=await carWithoutPlant();
  await assert.rejects(resolveGmQuery({action:"purchasePlant",actorUuid:a.uuid,payload},{user:observer}),/You must own this vehicle/);
  assert.equal(fundsBalance(a.system.service),3000);assert.equal(plants(a).length,0);
  assert.match(await resolveGmQuery({action:"purchasePlant",actorUuid:a.uuid,payload},{user:gm}),/fully charged \(250 power units\)/);
  assert.equal(plants(a).length,1);assert.equal(fundsBalance(a.system.service),1000);
});

test("a damaged power unit costs its salvage value and is fitted with its damage (Classic p. 52, #37)",async()=>{
  const {a,payload}=await carWithoutPlant();
  const report=await command("purchasePlant",a,{...payload,dpLost:2});
  assert.match(report,/damaged \(2 DP lost\), at its salvage value: \$1400/,"$2000 less a tenth of the price for the first DP and two tenths for the second");
  assert.equal(fundsBalance(a.system.service),1600);
  assert.deepEqual(plants(a)[0].system.durability,{value:8,max:10});
  await assert.rejects(command("purchasePlant",a,{...payload,dpLost:2}),/Salvage the installed power unit/);
});
