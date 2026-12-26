// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's decision of 2026-12-23: a bumper spike set or decoy ram
// face bought in a campaign is priced as at construction (Classic p. 57), from
// the facing's installed armor at purchase, plus the p. 52 ten-percent retrofit
// charge unless it fills a vacant original fitting, and installs at Easy.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// Worked by hand: a mid-size body's plastic armor point is $16 and 8 lb (p. 49);
// fireproof doubles the cost; metal is 2.5 times the cost and 5 times the weight.
// Five points: plastic $80 / 40 lb, fireproof $160 / 40 lb, metal $200 / 200 lb.
const quote=(preset,armor,design={})=>partPurchaseQuote(structuredClone(PRESETS[preset]),{design:{body:"midsize",armorType:"plastic",...design},armor});
const priced=q=>({base:q.base,surcharge:q.surcharge,total:q.total,weight:q.weight,difficulty:q.installDifficulty,supported:q.installSupported});

test("a decoy face and spike sets are priced from their facing's armor as at construction, plus the retrofit charge, at Easy",()=>{
  assert.deepEqual(priced(quote("decoyRamplate",{front:{max:10,metalMax:0}})),{base:80,surcharge:8,total:88,weight:40,difficulty:"easy",supported:true});
  assert.deepEqual(priced(quote("decoyRamplate",{front:{max:10,metalMax:0}},{armorType:"fireproof"})),{base:160,surcharge:16,total:176,weight:40,difficulty:"easy",supported:true});
  // A metal-only facing uses metal's factors; a facing with both layers uses the material.
  assert.deepEqual(priced(quote("decoyRamplate",{front:{max:0,metalMax:4}})),{base:200,surcharge:20,total:220,weight:200,difficulty:"easy",supported:true});
  assert.equal(quote("decoyRamplate",{front:{max:3,metalMax:4}}).base,80);
  // Spikes read their own end: a metal-only rear and a plastic front.
  const armor={front:{max:10,metalMax:0},rear:{max:0,metalMax:4}};
  assert.equal(quote("bumperSpikesFront",armor).base,80);
  assert.deepEqual(priced(quote("bumperSpikesRear",armor)),{base:200,surcharge:20,total:220,weight:200,difficulty:"easy",supported:true});
  // The price follows the facing as it is when bought.
  assert.equal(quote("bumperSpikesRear",{...armor,rear:{max:2,metalMax:4}}).base,80);
  assert.throws(()=>partPurchaseQuote({...structuredClone(PRESETS.decoyRamplate),system:{...PRESETS.decoyRamplate.system,mount:"rear"}},{design:{body:"midsize",armorType:"plastic"},armor}),/mounts only at the front/);
});

async function car({mechanic=2,funds=1000,fit=[]}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=mechanic;game.actors.push(p,a);
  for(const preset of fit)await command("preset",a,{preset});
  await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  return {p,a};
}
const lastInstall=a=>a.system.service.log.filter(entry=>entry.operation==="installPart").at(-1);

test("a decoy face is bought and installed at Easy through the GM purchase path",async()=>{
  const {p,a}=await car();
  const report=await command("purchaseAccessory",a,{preset:"decoyRamplate",person:p.id,tools:"basic"});
  assert.match(report,/Purchased Fake ram plate: \$88, including \$8 retrofit surcharge/);
  // Mechanic 2 with basic tools needs 5 for Easy; the fixture rolls 6.
  assert.equal(lastInstall(a).threshold,5);assert.equal(lastInstall(a).success,true);
  assert.ok(a.items.some(item=>item.system.kind==="decoyRamplate"));
  assert.equal(fundsBalance(a.system.service),912);
});

test("a failed spike installation keeps the paid set, and a later roll installs it without another charge",async()=>{
  const {p,a}=await car({mechanic:0});
  await command("purchaseAccessory",a,{preset:"bumperSpikesRear",person:p.id,tools:"basic"});
  assert.equal(lastInstall(a).threshold,9);assert.equal(lastInstall(a).success,false);
  assert.equal(fundsBalance(a.system.service),912);assert.equal(a.system.service.salvaged.length,1);
  p.system.mechanic=2;
  await command("service",a,{operation:"installPart",target:`stock:${a.system.service.salvaged[0].inventoryId}`,person:p.id,tools:"basic"});
  assert.ok(a.items.some(item=>item.system.kind==="bumperSpikes"&&item.system.mount==="rear"));
  assert.equal(fundsBalance(a.system.service),912);
});

test("replacing an original spike set pays no retrofit charge, but a set on the other end does",async()=>{
  const {p,a}=await car({fit:["bumperSpikesFront"]});
  const original=a.items.find(item=>item.system.kind==="bumperSpikes");
  await command("removeEquipment",a,{itemId:original.id});
  await command("purchaseAccessory",a,{preset:"bumperSpikesRear",person:p.id,tools:"basic"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,8);assert.equal(fundsBalance(a.system.service),912);
  await command("purchaseAccessory",a,{preset:"bumperSpikesFront",person:p.id,tools:"basic"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);assert.equal(a.system.service.log.at(-2).originalMatch,true);
  assert.equal(fundsBalance(a.system.service),832);
});

test("an accessory plan recorded before spike sets were keyed by end counts its sets for either end",async()=>{
  const {p,a}=await car({fit:["bumperSpikesFront"]});
  await command("removeEquipment",a,{itemId:a.items.find(item=>item.system.kind==="bumperSpikes").id});
  a.system.originalAccessories={recorded:true,origin:"first-build",slots:[{key:JSON.stringify(["bumperSpikes",0,0,0,0]),count:1}]};
  await command("purchaseAccessory",a,{preset:"bumperSpikesRear",person:p.id,tools:"basic"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);assert.equal(fundsBalance(a.system.service),920);
  // That one legacy set is now taken by the rear, so a front set pays the charge.
  await command("purchaseAccessory",a,{preset:"bumperSpikesFront",person:p.id,tools:"basic"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,8);assert.equal(fundsBalance(a.system.service),832);
});

test("a legacy spike set still fitted on one end leaves no waiver for the other end",async()=>{
  const {p,a}=await car({fit:["bumperSpikesFront"]});
  a.system.originalAccessories={recorded:true,origin:"legacy-current",slots:[{key:JSON.stringify(["bumperSpikes",0,0,0,0]),count:1}]};
  await command("purchaseAccessory",a,{preset:"bumperSpikesRear",person:p.id,tools:"basic"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,8);assert.equal(fundsBalance(a.system.service),912);
});

test("spikes the design refuses (beside a real ram face) are refused before any charge",async()=>{
  const {p,a}=await car({fit:["ramplate"]});
  await assert.rejects(command("purchaseAccessory",a,{preset:"bumperSpikesFront",person:p.id,tools:"basic"}),/ram/i);
  assert.equal(fundsBalance(a.system.service),1000);assert.deepEqual(a.system.service.log,[]);assert.deepEqual(a.system.service.salvaged,[]);
});
