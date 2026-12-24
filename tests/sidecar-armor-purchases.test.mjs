// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {armorPurchaseRequest} from "../module/services/purchases.mjs";
import {sidecarArmorPlan,sidecarArmorPurchaseQuote} from "../module/rules/purchases.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {designFor} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

// Worked by hand: a heavy sidecar's armor costs $5 and weighs 6 lb a point
// (Classic p. 52), metal 2.5 times the cost and 5 times the weight (p. 49).
// Points beyond the original sidecar facing add 10% (p. 52). Armor installs at
// Medium, three points per success (p. 41). The fixture's 2d6 always rolls 6:
// Mechanic+3 needs 5 for Medium, Mechanic needs 11.
const FACINGS=["front","rear","left","right","top","underbody"];
const sidecarDesign={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
async function builtCycle({mechanic=3,funds=500,sidecar=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Cycle",p);p.system.mechanic=mechanic;
  a.system.design={...sidecarDesign,...(sidecar?{}:{sidecar:""})};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:5,max:5,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{section:"sidecar",facing:"left",layer:"plastic",points:4,person:p.id,tools:"basic"}};
}

test("first build records the sidecar's original armor and paid sidecar armor installs in three-point batches",async()=>{
  const {p,a,payload}=await builtCycle();
  assert.deepEqual({origin:a.system.originalSidecarArmor.origin,frame:a.system.originalSidecarArmor.frame,armorType:a.system.originalSidecarArmor.armorType,left:a.system.originalSidecarArmor.facings.left},{origin:"first-build",frame:"heavySidecar",armorType:"plastic",left:{plastic:5,metal:0}});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Purchased 4 plastic armor points for the sidecar's left: \$22, including \$2 retrofit/);
  assert.match(report,/Installed 3 plastic armor points on the sidecar's left; 1 paid points remain/);
  assert.equal(fundsBalance(a.system.service),478);
  assert.deepEqual(a.system.sidecarArmor.left,{value:8,max:8,metal:0,metalMax:0});
  assert.deepEqual(a.system.armor.left,{value:0,max:0,metal:0,metalMax:0});
  const [stock]=a.system.service.armorStock;
  assert.deepEqual({section:stock.section,frame:stock.frame,remaining:stock.remainingPoints},{section:"sidecar",frame:"heavySidecar",remaining:1});
  assert.equal(a.system.service.log.at(-1).target,"sidecar left plastic armor");
  await command("installArmor",a,{stock:stock.stockId,person:p.id,tools:"basic"});
  assert.deepEqual(a.system.sidecarArmor.left,{value:9,max:9,metal:0,metalMax:0});
  assert.equal(a.system.service.armorStock.length,0);assert.equal(fundsBalance(a.system.service),478);
  assert.deepEqual(a.system.originalSidecarArmor.facings.left,{plastic:5,metal:0});
});

test("a failed sidecar armor roll keeps the paid stock and a later roll installs it without another charge",async()=>{
  const {p,a,payload}=await builtCycle({mechanic:0});
  assert.match(await command("purchaseArmor",a,payload),/failed \(6 against 11\).*The paid armor \(4 points\) stays in stock/);
  assert.equal(a.system.sidecarArmor.left.max,5);assert.equal(fundsBalance(a.system.service),478);
  p.system.mechanic=3;await command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"});
  assert.equal(a.system.sidecarArmor.left.max,8);assert.equal(fundsBalance(a.system.service),478);
});

test("metal sidecar armor uses the metal layer and price, and refilling vacant original armor pays no retrofit charge",async()=>{
  const {a,payload}=await builtCycle();
  await command("purchaseArmor",a,{...payload,layer:"metal",points:2});
  assert.equal(fundsBalance(a.system.service),472.5);assert.deepEqual(a.system.sidecarArmor.left,{value:5,max:5,metal:2,metalMax:2});
  a.system.originalSidecarArmor.facings.right.plastic=9;
  await command("purchaseArmor",a,{...payload,facing:"right"});
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);assert.equal(fundsBalance(a.system.service),452.5);
});

test("sidecar armor is refused without an attached sidecar, or when the order overloads the sidecar, before any charge",async()=>{
  const {a,payload}=await builtCycle();
  await assert.rejects(command("purchaseArmor",a,{...payload,points:100}),/Sidecar maximum load exceeded/);
  a.system.sidecar.attached=false;
  await assert.rejects(command("purchaseArmor",a,payload),/sidecar is detached/);
  assert.equal(fundsBalance(a.system.service),500);assert.equal(a.system.service.armorStock?.length??0,0);
  const bare=await builtCycle({sidecar:false});
  await assert.rejects(command("purchaseArmor",bare.a,bare.payload),/has no sidecar/);
  assert.equal(fundsBalance(bare.a.system.service),500);
});

test("paid sidecar stock is refused once the sidecar is detached or replaced, before the roll and with its points kept",async()=>{
  const {p,a,payload}=await builtCycle({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stockId=a.system.service.armorStock[0].stockId,log=a.system.service.log.length;
  a.system.sidecar.attached=false;
  await assert.rejects(command("installArmor",a,{stock:stockId,person:p.id,tools:"basic"}),/sidecar is detached/);
  // A replaced frame (as a paid removal and purchase leave it).
  a.system.sidecar.attached=true;a.system.design.sidecar="lightSidecar";a.system.originalConstruction.sidecar="lightSidecar";
  await assert.rejects(command("installArmor",a,{stock:stockId,person:p.id,tools:"basic"}),/does not match the vehicle's sidecar/);
  // The unmatched stock also blocks body armor purchases until resolved, as body stock does.
  await assert.rejects(command("purchaseArmor",a,{...payload,section:"body",facing:"front"}),/does not match the vehicle's sidecar/);
  assert.equal(a.system.service.log.length,log);assert.equal(a.system.service.armorStock[0].remainingPoints,4);
});

test("an older vehicle records its sidecar's current armor as a labeled legacy profile",async()=>{
  const {a,payload}=await builtCycle();
  a.system.originalSidecarArmor={recorded:false,origin:"",frame:"",armorType:"",facings:{}};
  a.system.sidecarArmor.left={value:2,max:7,metal:0,metalMax:0};
  a.system.installedArmor={};// an older vehicle has no armor record either (#23)
  await command("purchaseArmor",a,payload);
  assert.equal(a.system.originalSidecarArmor.origin,"legacy-current");assert.deepEqual(a.system.originalSidecarArmor.facings.left,{plastic:7,metal:0});
  a.system.originalSidecarArmor={recorded:false,origin:"",frame:"",armorType:"",facings:{}};
  await command("start");
  assert.equal(a.system.originalSidecarArmor.origin,"legacy-current");
});

test("body armor orders on a sidecar cycle still go to the body, and sidecar quotes carry the sidecar section",()=>{
  return builtCycle().then(async({a,payload})=>{
    const body=armorPurchaseRequest(a,{...payload,section:"body",facing:"front"},undefined,(armor,sidecarArmor)=>designFor(a,undefined,{armor,sidecarArmor}));
    assert.equal(body.section,"body");assert.equal(body.quote.section,undefined);assert.equal(body.quote.unitCost,12);
    const side=armorPurchaseRequest(a,payload,undefined,(armor,sidecarArmor)=>designFor(a,undefined,{armor,sidecarArmor}));
    assert.deepEqual({section:side.section,unit:side.quote.unitCost,weight:side.quote.weight,total:side.quote.total},{section:"sidecar",unit:5,weight:24,total:22});
  });
});

test("sidecar stock with an unknown section is refused before any charge",async()=>{
  const {a,payload}=await builtCycle({mechanic:0});
  await command("purchaseArmor",a,payload);
  a.system.service.armorStock[0].section="turret";
  await assert.rejects(command("purchaseArmor",a,payload),/armor section/);
  assert.equal(fundsBalance(a.system.service),478);
});

test("the sidecar armor rule prices by frame and material and treats another frame as not original",()=>{
  const design={...sidecarDesign,sidecarArmorType:"fireproof"};
  const plan=sidecarArmorPlan(design,{left:{max:6,metalMax:0}});
  assert.deepEqual({frame:plan.frame,armorType:plan.armorType,left:plan.facings.left},{frame:"heavySidecar",armorType:"fireproof",left:{plastic:6,metal:0}});
  const fire=sidecarArmorPurchaseQuote({design,facing:"left",points:3,currentArmor:4,originalSidecarArmor:plan});
  assert.deepEqual({unit:fire.unitCost,weight:fire.unitWeight,original:fire.originalSlotPoints,surcharge:fire.surcharge,total:fire.total,difficulty:fire.difficulty,batch:fire.batchSize},{unit:10,weight:6,original:2,surcharge:1,total:31,difficulty:"medium",batch:3});
  const light=sidecarArmorPurchaseQuote({design:{...design,sidecar:"lightSidecar"},facing:"left",points:3,currentArmor:4,originalSidecarArmor:plan});
  assert.deepEqual({unit:light.unitWeight,original:light.originalSlotPoints,surcharge:light.surcharge},{unit:5,original:0,surcharge:3});
  assert.throws(()=>sidecarArmorPurchaseQuote({design:{...design,body:"midsize"},facing:"left",points:1}),/Only a cycle/);
  assert.throws(()=>sidecarArmorPurchaseQuote({design:{...design,sidecar:""},facing:"left",points:1}),/sidecar frame/);
});
