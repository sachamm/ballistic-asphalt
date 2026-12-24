// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, slice B: changing a built vehicle's metal armor finish, plain to laser-reflective or back (Sacha,
// 2026-12-23, following Classic p. 49). It takes the plastic armor type change's path: every metal point of the
// section is replaced by metal of the new finish at its per-point price, with the p. 52 retrofit charge beyond the
// original design. The old metal is stored with its damage, and the new metal goes on as paid stock.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {METAL_FINISH_LOCKED,STORED_ARMOR_NOT_INSTALLABLE,armorTypeChangePlan} from "../module/rules/armor-type-change.mjs";
import {resolveGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// Worked by hand: a mid-size body's plastic armor costs $16 a point, plain metal 2.5 times that ($40) and
// reflective metal a tenth more ($44). The car below has 2 metal points on the front and on the rear.
const FACINGS=["front","rear","left","right","top","underbody"];
async function builtCar({funds=1000,finish="plain"}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design.metalFinish=finish;
  for(const facing of ["front","rear"])Object.assign(a.system.armor[facing],{metal:2,metalMax:2});
  await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{section:"body",layer:"metal",armorType:finish==="plain"?"reflective":"plain",person:p.id,tools:"basic"}};
}
const stored=a=>a.system.service.salvaged.filter(entry=>entry.system.kind==="storedArmor");
const refit=a=>(a.system.service.armorStock??[]).filter(entry=>entry.refit);
const installAll=async(a,p)=>{for(let guard=0;refit(a).length&&guard<20;guard++)await command("installArmor",a,{stock:refit(a)[0].stockId,person:p.id,tools:"basic"});};

test("a finish change replaces every metal point, charges once and stores the old metal with its damage",async()=>{
  const {p,a,payload}=await builtCar();
  a.system.armor.front.metal=1;
  // 4 points x $44 = $176; none were reflective in the original design, so all pay the 10% charge ($17.60).
  const report=await command("changeArmorType",a,payload);
  assert.match(report,/Changed the vehicle's metal armor finish from plain to reflective: \$193\.6 for 4 points, including \$17\.6 retrofit surcharge\./);
  assert.match(report,/Installed 2 metal armor points on the front; 30 service minutes/);
  assert.equal(fundsBalance(a.system.service),1000-193.6);
  assert.equal(a.system.design.metalFinish,"reflective");assert.equal(a.system.armorTypes.bodyMetal,"reflective");
  assert.deepEqual(a.system.armor.front,{value:20,max:20,metal:2,metalMax:2},"the plastic is untouched");
  assert.deepEqual(a.system.armor.rear,{value:20,max:20,metal:0,metalMax:0});
  assert.ok(refit(a).every(entry=>entry.layer==="metal"));
  const front=stored(a).find(entry=>entry.storedArmor.facing==="front");
  assert.equal(stored(a).length,2);
  assert.deepEqual({name:front.name,durability:front.system.durability,cost:front.system.cost,finish:front.storedArmor.metalFinish,type:front.storedArmor.armorType},
    {name:"Stored plain metal armor (front, 2 points)",durability:{value:1,max:2},cost:80,finish:"plain",type:"metal"});
  await assert.rejects(command("service",a,{operation:"installPart",target:`stock:${front.inventoryId}`,person:p.id,tools:"basic"}),error=>error.message===STORED_ARMOR_NOT_INSTALLABLE);
  // A retry is refused: the finish has already changed, and nothing more is charged.
  await assert.rejects(command("changeArmorType",a,payload),/already has a reflective finish/);
  assert.equal(fundsBalance(a.system.service),1000-193.6);
  // The rest goes on before an encounter can start.
  await assert.rejects(command("start"),/install the remaining 2 paid armor points/);
  await installAll(a,p);
  assert.deepEqual(a.system.armor.rear,{value:20,max:20,metal:2,metalMax:2});
});

test("changing back to the original finish refills the original slots with no retrofit charge",async()=>{
  const {p,a,payload}=await builtCar({funds:2000});
  await command("changeArmorType",a,payload);await installAll(a,p);
  const report=await command("changeArmorType",a,{...payload,armorType:"plain"});
  assert.match(report,/from reflective to plain: \$160 for 4 points, including \$0 retrofit surcharge\./);
  assert.equal(a.system.design.metalFinish,"plain");
  assert.ok(stored(a).some(entry=>entry.name==="Stored reflective metal armor (front, 2 points)"&&entry.system.cost===88));
});

test("after the first build the metal finish is not a free design edit",async()=>{
  const {a,payload}=await builtCar();
  assert.equal(a.system.originalArmor.metalFinish,"plain");
  a.system.design.metalFinish="reflective";
  await assert.rejects(command("build",a),error=>error.message===METAL_FINISH_LOCKED);
  await assert.rejects(command("start"),error=>error.message===METAL_FINISH_LOCKED);
  await assert.rejects(command("purchaseArmor",a,{facing:"front",layer:"metal",points:1,person:payload.person,tools:"basic"}),error=>error.message===METAL_FINISH_LOCKED);
});

test("refusals come before any money moves: a player, short funds, paid stock waiting, metal accessories",async()=>{
  const {a,payload}=await builtCar({funds:100});
  await assert.rejects(resolveGmQuery({action:"changeArmorType",actorUuid:a.uuid,payload},{user:owner}),/The GM resolves campaign equipment purchases/);
  await assert.rejects(command("changeArmorType",a,payload),/The metal finish change requires \$193\.6 from the vehicle's service funds/);
  assert.equal(fundsBalance(a.system.service),100);assert.equal(a.system.design.metalFinish,"plain");assert.equal(a.system.service.salvaged.length,0);
  const design={body:"midsize",metalFinish:"plain"},armor={front:{value:0,max:0,metal:2,metalMax:2}};
  assert.throws(()=>armorTypeChangePlan({design,layer:"metal",armorType:"reflective",armor,stock:[{facing:"front",layer:"plastic"}]}),/before changing its metal finish/);
  const guard={system:{kind:"wheelguard",location:"equipment",guardArmor:{max:0},guardMetal:{max:2}}};
  assert.throws(()=>armorTypeChangePlan({design,layer:"metal",armorType:"reflective",armor,items:[guard]}),/share the vehicle's metal finish/);
  // A plastic-only wheelguard does not block a metal finish change.
  assert.equal(armorTypeChangePlan({design,layer:"metal",armorType:"reflective",armor,items:[{system:{...guard.system,guardArmor:{max:2},guardMetal:{max:0}}}]}).to,"reflective");
  assert.throws(()=>armorTypeChangePlan({design,layer:"metal",armorType:"chrome",armor}),/metal finish/);
});

test("a sidecar's metal finish changes on its own, priced by its frame",()=>{
  // A heavy sidecar's armor costs $5 a point (p. 52); reflective metal 2.75 times that, $13.75; 6 points: $82.50
  // plus the 10% charge, rounded per facing to cents ($1.38 x 6 = $8.28).
  const design={body:"cycleHeavy",metalFinish:"plain",sidecar:"heavySidecar",sidecarMetalFinish:"plain"};
  const armor=Object.fromEntries(FACINGS.map(facing=>[facing,{value:0,max:0,metal:1,metalMax:1}]));
  const plan=armorTypeChangePlan({design,section:"sidecar",layer:"metal",armorType:"reflective",armor});
  assert.deepEqual({points:plan.points,base:plan.base,surcharge:plan.surcharge,total:plan.total,from:plan.from,storedUnit:plan.storedUnit.cost},{points:6,base:82.5,surcharge:8.28,total:90.78,from:"plain",storedUnit:12.5});
  assert.ok(plan.quotes.every(quote=>quote.section==="sidecar"&&quote.layer==="metal"));
});

test("a legacy plan's finish is the current one, and the new finish must be named (pre-review)",()=>{
  const design={body:"midsize",metalFinish:"plain"},armor={front:{value:0,max:0,metal:2,metalMax:2}};
  const original={recorded:true,body:"midsize",armorType:"plastic",metalFinish:"",facings:{front:{plastic:0,metal:2}}};
  // 2 x $44 = $88, with the 10% charge on both points: the original metal was plain.
  assert.equal(armorTypeChangePlan({design,layer:"metal",armorType:"reflective",armor,original}).total,96.8);
  assert.throws(()=>armorTypeChangePlan({design:{...design,metalFinish:"reflective"},layer:"metal",armorType:"",armor}),/metal finish/);
  const spoiler={system:{kind:"spoiler",location:"equipment",aeroMetal:true}};
  assert.throws(()=>armorTypeChangePlan({design,layer:"metal",armorType:"reflective",armor,items:[spoiler]}),/share the vehicle's metal finish/);
});
