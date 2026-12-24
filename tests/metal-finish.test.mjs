// SPDX-License-Identifier: GPL-3.0-only
// Laser-reflective finish on metal armor (issue #23, slice B; Classic p. 49; Sacha's decisions of 2026-12-23).
import {test} from "node:test";
import assert from "node:assert/strict";
import {penetrateArmor} from "../module/rules/combat.mjs";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {armorPurchaseQuote,sidecarArmorPurchaseQuote,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {wheelguardConstruction} from "../module/rules/wheelguards.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {metalFactors,metalRepairMultiplier,reflectiveMetal,sectionMetalFinish} from "../module/rules/metal-finish.mjs";
import {builtArmorTypes,METAL_FINISH_LOCKED} from "../module/rules/armor-type-change.mjs";

test("a reflective finish halves a laser before the metal; the 6s still wear the metal",()=>{
  const lr=penetrateArmor({amount:10,plastic:5,metal:3,laser:true,metalReflective:true,dice:[6,2]});
  // 10 halves to 5, the metal stops 3, the plastic takes 2; one 6 costs the metal a point.
  assert.deepEqual([lr.remaining,lr.plastic,lr.metal,lr.metalLoss],[0,3,2,1]);
  const plain=penetrateArmor({amount:10,plastic:5,metal:3,laser:true,dice:[6,2]});
  assert.deepEqual([plain.remaining,plain.plastic,plain.metal],[2,0,2]);
  // Odd damage rounds down.
  assert.equal(penetrateArmor({amount:9,metal:3,laser:true,metalReflective:true,dice:[1,1]}).remaining,1);
});

test("finished metal over reflective plastic halves a laser once, not once per layer",()=>{
  const both=penetrateArmor({amount:20,plastic:10,metal:2,laser:true,reflective:true,metalReflective:true,dice:[1,2,3]});
  assert.deepEqual([both.remaining,both.plastic],[0,2]); // 20 -> 10, metal stops 2, plastic takes 8
  const plasticOnly=penetrateArmor({amount:20,plastic:10,metal:2,laser:true,reflective:true,dice:[1,2,3]});
  assert.deepEqual([plasticOnly.remaining,plasticOnly.plastic],[0,1]); // 20 - 2 = 18 -> 9 into the plastic
});

test("the finish ignores other weapons and protects nothing once the metal is gone",()=>{
  assert.deepEqual(penetrateArmor({amount:10,metal:3,metalReflective:true,dice:[2]}),penetrateArmor({amount:10,metal:3,dice:[2]}));
  assert.equal(penetrateArmor({amount:10,plastic:2,metal:0,laser:true,metalReflective:true}).remaining,8);
  // Worn-out finished metal over reflective plastic: the plastic's own halving still applies.
  assert.equal(penetrateArmor({amount:10,plastic:2,metal:0,laser:true,reflective:true,metalReflective:true}).remaining,3);
});

test("construction prices finished metal at a tenth more and weighs it the same",()=>{
  const armorCost=BODIES.midsize[5],design={body:"midsize",armor:{front:2},metal:{front:4,rear:2}};
  const plain=construction(design),lr=construction({...design,metalFinish:"reflective"});
  assert.equal(Math.round((lr.cost-plain.cost)*100)/100,Math.round(6*armorCost*0.25*100)/100);
  assert.equal(lr.weight,plain.weight);
  assert.throws(()=>construction({...design,metalFinish:"mirror"}),/metal finish/);
  assert.deepEqual(metalFactors("reflective"),[2.75,5]);assert.deepEqual(metalFactors(undefined),[2.5,5]);
});

test("the sidecar's metal takes the sidecar's own finish",()=>{
  const base={frame:"lightSidecar",metal:{front:2}};
  const plain=sidecarConstruction(base),lr=sidecarConstruction({...base,metalFinish:"reflective"});
  assert.ok(lr.cost>plain.cost);assert.equal(lr.weight,plain.weight);
  const design={body:"cycleMedium",sidecar:"lightSidecar",metalFinish:"plain",sidecarMetalFinish:"reflective"};
  const quote=sidecarArmorPurchaseQuote({design,facing:"front",layer:"metal",points:1});
  const plainQuote=sidecarArmorPurchaseQuote({design:{...design,sidecarMetalFinish:"plain"},facing:"front",layer:"metal",points:1});
  assert.equal(quote.unitCost,Math.round(plainQuote.unitCost*1.1*100)/100);assert.equal(quote.unitWeight,plainQuote.unitWeight);
  assert.equal(sectionMetalFinish(design,"sidecar"),"reflective");assert.equal(sectionMetalFinish(design,"body"),"plain");
});

test("purchase quotes charge the finish on metal points and metal accessories, never on plastic",()=>{
  const armorCost=BODIES.midsize[5],plain={body:"midsize",armorType:"plastic",metalFinish:"plain"},lr={...plain,metalFinish:"reflective"};
  const metal=armorPurchaseQuote({design:lr,facing:"front",layer:"metal",points:2});
  assert.equal(metal.unitCost,Math.round(armorCost*2.75*100)/100);
  assert.equal(metal.unitWeight,armorPurchaseQuote({design:plain,facing:"front",layer:"metal",points:2}).unitWeight);
  assert.equal(armorPurchaseQuote({design:lr,facing:"front",points:2}).unitCost,armorPurchaseQuote({design:plain,facing:"front",points:2}).unitCost);
  const ram={type:"component",system:{kind:"ramplate",mount:"front"}},armor={front:0},metalArmor={front:4};
  const ramPlain=partPurchaseQuote(ram,{design:plain,armor,metal:metalArmor}),ramLr=partPurchaseQuote(ram,{design:lr,armor,metal:metalArmor});
  assert.equal(Math.round((ramLr.base-ramPlain.base)*100)/100,Math.round(1.5*4*armorCost*0.25*100)/100);
  assert.equal(ramLr.weight,ramPlain.weight);
});

test("metal wheelguard armor takes the body's finish",()=>{
  const data={guardCorner:"rear-left",armorType:"plastic",guardArmor:{max:0},guardMetal:{max:2}};
  const plain=wheelguardConstruction({body:"midsize",metalFinish:"plain"},data),lr=wheelguardConstruction({body:"midsize",metalFinish:"reflective"},data);
  assert.equal(plain.cost,50);assert.equal(lr.cost,55);assert.equal(lr.weight,plain.weight);
});

test("finished metal repairs at twice plain metal's price, decided by the metal alone",()=>{
  assert.equal(metalRepairMultiplier("plain"),2.5);assert.equal(metalRepairMultiplier("reflective"),5);
  assert.equal(reflectiveMetal("reflective"),true);assert.equal(reflectiveMetal(""),false);
});

test("once built, the metal finish is locked like the armor type",()=>{
  const recorded=builtArmorTypes({armorType:"plastic",metalFinish:"reflective"},{});
  assert.equal(recorded.bodyMetal,"reflective");
  assert.throws(()=>builtArmorTypes({armorType:"plastic",metalFinish:"plain"},recorded),error=>error.message===METAL_FINISH_LOCKED);
  // A vehicle recorded before the finish existed adopts its design's finish.
  assert.equal(builtArmorTypes({armorType:"plastic",metalFinish:"reflective"},{body:"plastic",sidecar:""}).bodyMetal,"reflective");
  const withSidecar=builtArmorTypes({body:"cycleMedium",sidecar:"lightSidecar",sidecarMetalFinish:"reflective"},{});
  assert.equal(withSidecar.sidecarMetal,"reflective");
  assert.throws(()=>builtArmorTypes({body:"cycleMedium",sidecar:"lightSidecar",sidecarMetalFinish:"plain"},withSidecar),error=>error.message===METAL_FINISH_LOCKED);
});

for(const [armorType,plastic,front,plant]of [["reflective",10,9,20],["plastic",0,0,19]])test(`a laser hit on finished metal over ${plastic} ${armorType} points halves once and saves the result`,async()=>{
  const {resetGameplay,driver,vehicle,command}=await import("./support/gameplay-fixture.mjs");resetGameplay();
  const p=driver("Pilot"),car=vehicle("Polished car",p);game.actors.push(p,car);
  Object.assign(car.system.design,{armorType,metalFinish:"reflective"});
  car.system.armor.front={value:plastic,max:plastic,metal:4,metalMax:4};
  await car.createEmbeddedDocuments("Item",[{name:"Original receiver",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:20,max:20}}}]);
  // 11 halves to 5 before the metal (once, even over reflective plastic); the metal stops 4; the 6 wears it by one.
  await command("damage",car,{side:"front",amount:11,laser:true,dice:[5,6]});
  assert.equal(car.system.armor.front.value,front);assert.equal(car.system.armor.front.metal,3);
  assert.equal(car.items[0].system.durability.value,plant);
});

test("metal-only bumper spikes and metal aerodynamic parts take the finish; mixed facings use the plastic (pre-review)",()=>{
  const armorCost=BODIES.midsize[5],plain={body:"midsize",armorType:"plastic",metalFinish:"plain"},lr={...plain,metalFinish:"reflective"};
  const spikes={type:"component",system:{kind:"bumperSpikes",mount:"rear"}},metalOnly={armor:{rear:0},metal:{rear:3}},mixed={armor:{rear:2},metal:{rear:3}};
  const base=(item,design,facing)=>partPurchaseQuote(item,{design,...facing}).base;
  assert.equal(Math.round((base(spikes,lr,metalOnly)-base(spikes,plain,metalOnly))*100)/100,Math.round(5*armorCost*0.25*100)/100);
  assert.equal(base(spikes,lr,mixed),base(spikes,plain,mixed));
  const aero={type:"component",system:{kind:"spoiler",mount:"rear",armorType:"plastic",aeroMetal:true}};
  assert.equal(Math.round((base(aero,lr,{})-base(aero,plain,{}))*100)/100,Math.round(25*armorCost*0.25*100)/100);
  const built=finish=>construction({body:"midsize",metal:{rear:3},metalFinish:finish,items:[{type:"component",system:{kind:"bumperSpikes",mount:"rear",location:"equipment",weight:0,cost:0,spaces:0,durability:{value:1,max:1}}}]});
  assert.equal(Math.round((built("reflective").cost-built("plain").cost)*100)/100,Math.round(8*armorCost*0.25*100)/100);
});
