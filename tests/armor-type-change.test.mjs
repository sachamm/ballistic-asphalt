// SPDX-License-Identifier: GPL-3.0-only
// Issue #23: changing a vehicle's plastic armor type in a campaign (Sacha, 2026-12-23, following Classic p. 49).
// The change covers the whole plastic layer of the body or of the sidecar. Every point costs the new type's
// per-point price, plus the p. 52 retrofit charge beyond the original design. The old points are stored in the
// parts inventory with their damage (issue #236). The new points go on as paid stock, three per Medium roll
// (p. 41), and the vehicle can't start an encounter until they are all on.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner,observer,gm} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {ARMOR_TYPE_LOCKED,armorTypeChangePlan,builtArmorTypes} from "../module/rules/armor-type-change.mjs";
import {resolveGmQuery,usesGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// Worked by hand: a mid-size body's plastic armor costs $16 a point; fireproof doubles it to $32 (Classic p. 49).
// The fixture car carries 20 plastic points on each of six facings (120 points). None of them is fireproof in the
// original design, so every point pays the 10% retrofit charge: 120 x $32 = $3840, plus $384, gives $4224.
// The fixture's 2d6 always rolls 6, so a Mechanic+3 passes Medium.
const FACINGS=["front","rear","left","right","top","underbody"];
async function builtCar({funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{section:"body",armorType:"fireproof",person:p.id,tools:"basic"}};
}
const stored=a=>a.system.service.salvaged.filter(entry=>entry.system.kind==="storedArmor");
const refit=a=>(a.system.service.armorStock??[]).filter(entry=>entry.refit);

test("p. 49's one-type rule: a change covers the whole layer and is refused when it can't keep the vehicle to one type",()=>{
  const design={body:"midsize",armorType:"plastic"},armor=Object.fromEntries(FACINGS.map(facing=>[facing,{value:20,max:20}]));
  const plan=armorTypeChangePlan({design,armorType:"fireproof",armor});
  assert.deepEqual({points:plan.points,base:plan.base,surcharge:plan.surcharge,total:plan.total,from:plan.from,to:plan.to},{points:120,base:3840,surcharge:384,total:4224,from:"plastic",to:"fireproof"});
  assert.throws(()=>armorTypeChangePlan({design,armorType:"plastic",armor}),/already plastic/);
  assert.throws(()=>armorTypeChangePlan({design,armorType:"fireproof",armor,stock:[{facing:"front",layer:"metal"}]}),/Install or resolve the paid armor already in stock/);
  assert.throws(()=>armorTypeChangePlan({design,armorType:"fireproof",armor,items:[{system:{kind:"wheelguard",location:"equipment",guardArmor:{max:2}}}]}),/salvage them before changing it/);
  assert.throws(()=>armorTypeChangePlan({design,section:"sidecar",armorType:"fireproof",armor}),/no sidecar/);
  assert.throws(()=>armorTypeChangePlan({design,armorType:"steel",armor}),/armor type/);
  assert.deepEqual(builtArmorTypes({armorType:"fireproof"},{}),{body:"fireproof",sidecar:"",bodyMetal:"plain",sidecarMetal:""});
  assert.throws(()=>builtArmorTypes({armorType:"fireproof"},{body:"plastic"}),error=>error.message===ARMOR_TYPE_LOCKED);
});

test("the change is charged once, stores the old points with their damage and stocks the new points, then installs the first batch",async()=>{
  const {a,payload}=await builtCar();
  a.system.armor.front.value=14;
  assert.equal(usesGmQuery("changeArmorType"),true);
  const report=await command("changeArmorType",a,payload);
  assert.match(report,/Changed the vehicle's plastic armor from plastic to fireproof: \$4224 for 120 points, including \$384 retrofit surcharge\./);
  assert.match(report,/Installed 3 plastic armor points on the front; 17 paid points remain in stock/);
  assert.equal(fundsBalance(a.system.service),5000-4224);
  assert.equal(a.system.design.armorType,"fireproof");assert.equal(a.system.armorTypes.body,"fireproof");
  assert.deepEqual(a.system.armor.front,{value:3,max:3,metal:0,metalMax:0});
  assert.deepEqual(a.system.armor.rear,{value:0,max:0,metal:0,metalMax:0});
  assert.equal(refit(a).length,6);assert.equal(refit(a).reduce((sum,entry)=>sum+entry.remainingPoints,0),117);
  assert.ok(refit(a).every(entry=>entry.armorType==="fireproof"&&entry.layer==="plastic"));
  const front=stored(a).find(entry=>entry.storedArmor.facing==="front");
  assert.equal(stored(a).length,6);
  assert.deepEqual({name:front.name,durability:front.system.durability,cost:front.system.cost,type:front.storedArmor.armorType},{name:"Stored plastic armor (front, 20 points)",durability:{value:14,max:20},cost:320,type:"plastic"});
  // A retry is refused: the type has already changed, and nothing more is charged.
  await assert.rejects(command("changeArmorType",a,payload),/already fireproof/);
  assert.equal(fundsBalance(a.system.service),5000-4224);
});

test("an incomplete refit blocks starting an encounter until every new point is on",async()=>{
  const {p,a,payload}=await builtCar();
  await command("changeArmorType",a,payload);
  await assert.rejects(command("start"),/part-way through an armor type change: install the remaining 117 paid armor points/);
  for(let guard=0;refit(a).length&&guard<60;guard++)await command("installArmor",a,{stock:refit(a)[0].stockId,person:p.id,tools:"basic"});
  assert.equal(refit(a).length,0);
  for(const facing of FACINGS)assert.deepEqual(a.system.armor[facing],{value:20,max:20,metal:0,metalMax:0});
  assert.match(await command("start"),/./);
});

test("stored old armor can be sold at its salvage value, but not installed under the new type",async()=>{
  const {p,a,payload}=await builtCar();
  a.system.armor.front.value=14;
  await command("changeArmorType",a,payload);
  const front=stored(a).find(entry=>entry.storedArmor.facing==="front");
  await assert.rejects(command("service",a,{operation:"installPart",target:`stock:${front.inventoryId}`,person:p.id,tools:"basic"}),/is plastic armor; this vehicle's armor is fireproof, and a section's armor is one type\. A different type goes on only through an armor type change\./);
  const before=fundsBalance(a.system.service);
  // Half of 20 x $16 less 6 holes at $50 to patch: (320 - 300) / 2 = $10 (Classic p. 52).
  assert.match(await resolveGmQuery({action:"sellInventory",actorUuid:a.uuid,payload:{target:`stock:${front.inventoryId}`}},{user:gm}),/\$10 /);
  assert.equal(fundsBalance(a.system.service),before+10);
});

test("refusals come before any money moves: a non-owner, short funds, a sidecar-less vehicle",async()=>{
  const {a,payload}=await builtCar({funds:1000});
  await assert.rejects(resolveGmQuery({action:"changeArmorType",actorUuid:a.uuid,payload},{user:observer}),/You must own this vehicle/);
  await assert.rejects(command("changeArmorType",a,payload),/requires \$4224 from the vehicle's service funds \(\$384 retrofit surcharge\)/);
  await assert.rejects(command("changeArmorType",a,{...payload,section:"sidecar"}),/no sidecar/);
  assert.equal(fundsBalance(a.system.service),1000);assert.equal(a.system.design.armorType,"plastic");
  assert.deepEqual(a.system.armor.front,{value:20,max:20,metal:0,metalMax:0});assert.equal(a.system.service.salvaged.length,0);
});

test("after the first build the armor type is not a free design edit",async()=>{
  const {a,payload}=await builtCar();
  assert.deepEqual(a.system.armorTypes,{body:"plastic",sidecar:"",bodyMetal:"plain",sidecarMetal:""});
  a.system.design.armorType="fireproof";
  await assert.rejects(command("build",a),error=>error.message===ARMOR_TYPE_LOCKED);
  await assert.rejects(command("start"),error=>error.message===ARMOR_TYPE_LOCKED);
  await assert.rejects(command("purchaseArmor",a,{facing:"front",layer:"plastic",points:3,person:payload.person,tools:"basic"}),error=>error.message===ARMOR_TYPE_LOCKED);
  a.system.design.armorType="plastic";
  // A vehicle built before the record adopts its design's type.
  a.system.armorTypes={body:"",sidecar:""};await command("build",a);assert.equal(a.system.armorTypes.body,"plastic");
});

test("a sidecar's armor changes on its own, priced by its frame, and may differ from the cycle's",async()=>{
  // A heavy sidecar's armor costs $5 a point (p. 52), fireproof $10; 30 points, all beyond the original type: $330.
  const p=driver("Mechanic"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:5,max:5,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds:500,minutes:0,log:[],salvaged:[],replacements:[]};
  const report=await command("changeArmorType",a,{section:"sidecar",armorType:"fireproof",person:p.id,tools:"basic"});
  assert.match(report,/Changed the sidecar's plastic armor from plastic to fireproof: \$330 for 30 points, including \$30 retrofit surcharge\./);
  assert.equal(a.system.design.sidecarArmorType,"fireproof");assert.equal(a.system.design.armorType,"plastic");
  assert.deepEqual(a.system.armorTypes,{body:"plastic",sidecar:"fireproof",bodyMetal:"plain",sidecarMetal:"plain"});
  assert.deepEqual(a.system.armor.front,{value:10,max:10,metal:0,metalMax:0},"the cycle's own armor is untouched");
  assert.equal(stored(a).length,6);assert.ok(stored(a).every(entry=>entry.storedArmor.section==="sidecar"));
  assert.ok(refit(a).every(entry=>entry.section==="sidecar"&&entry.armorType==="fireproof"));
  // The first batch went on at once, on the sidecar.
  assert.match(report,/Installed 3 plastic armor points on the sidecar's front; 2 paid points remain in stock/);
  assert.deepEqual(a.system.sidecarArmor.front,{value:3,max:3,metal:0,metalMax:0});
});

test("plastic accessories on the section being changed block it, wherever they are mounted (pre-review)",()=>{
  const design={body:"cycleHeavy",armorType:"plastic",sidecar:"heavySidecar",sidecarArmorType:"plastic"},armor={front:{value:5,max:5}};
  const spoiler=onSidecar=>({system:{kind:"spoiler",location:"equipment",onSidecar,aeroMetal:false}});
  assert.throws(()=>armorTypeChangePlan({design,section:"sidecar",armorType:"fireproof",armor,items:[spoiler(true)]}),/share the sidecar's armor type/);
  assert.equal(armorTypeChangePlan({design,section:"sidecar",armorType:"fireproof",armor,items:[spoiler(false)]}).to,"fireproof");
  assert.throws(()=>armorTypeChangePlan({design,section:"body",armorType:"fireproof",armor,items:[spoiler(false)]}),/share the vehicle's armor type/);
});

test("a section with no plastic points changes type at no cost, storing and stocking nothing (pre-review)",async()=>{
  const {a,payload}=await builtCar();
  for(const facing of FACINGS)a.system.armor[facing]={value:0,max:0,metal:2,metalMax:2};
  a.system.installedArmor={};// set up by hand, so built without an armor record (#23)
  const report=await command("changeArmorType",a,payload);
  assert.match(report,/\$0 for 0 points, including \$0 retrofit surcharge\. It carried no plastic points, so nothing was stored or stocked\./);
  assert.equal(a.system.design.armorType,"fireproof");assert.equal(fundsBalance(a.system.service),5000);
  assert.equal(stored(a).length,0);assert.equal(refit(a).length,0);
  assert.deepEqual(a.system.armor.front,{value:0,max:0,metal:2,metalMax:2});
});
