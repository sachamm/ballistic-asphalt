// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's decision of 2026-12-23: the GM buys a sidecar frame for a cycle at its p. 52 price plus the 10%
// retrofit charge (p. 52), waived when it refills the cycle's original sidecar fitting; the design is checked before
// any money moves, and fitting it is an Easy job through the ordinary purchase and resumable installation.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {sidecarFrameQuote,sidecarFramePart,installationProcedure} from "../module/rules/purchases.mjs";
import {inventorySaleQuote} from "../module/rules/inventory-sale.mjs";
import {maintenanceRequirements} from "../module/rules/maintenance.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS} from "../module/rules/cycles-trikes.mjs";
import {SIDECAR_LOCKED} from "../module/rules/construction.mjs";
import {designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const FACINGS=["front","rear","left","right","top","underbody"];
// A cycle with front and rear armor; the fixture's 2d6 always rolls 6, so a Mechanic+3 passes an Easy job.
async function cycle({body="cycleHeavy",sidecar="",funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body,chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar,sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  const buy=payload=>command("purchaseSidecar",a,{person:p.id,tools:"basic",...payload});
  return {p,a,buy};
}
// What removing a sidecar will leave (a later slice): no sidecar in the design, nothing attached.
const withoutSidecar=a=>{a.system.design.sidecar="";a.system.sidecar={attached:false};Object.assign(a.system.originalConstruction,{sidecar:"",sidecarSuspension:"",sidecarSide:""});};

test("a sidecar frame is priced with its suspension and wheel, plus the retrofit charge unless it refills the original fitting",()=>{
  const design={body:"cycleMedium",tire:"standard",sidecar:""};
  const quote=sidecarFrameQuote({design,frame:"heavySidecar",suspension:"improved"});
  const base=SIDECAR_FRAMES.heavySidecar.cost*(1+SIDECAR_SUSPENSIONS.improved.costFactor)+50;
  assert.deepEqual({base:quote.base,surcharge:quote.surcharge,total:quote.total,originalMatch:quote.originalMatch},{base,surcharge:base/10,total:base*1.1,originalMatch:false});
  const original={recorded:true,origin:"first-build",frame:"heavySidecar",armorType:"plastic",facings:{}};
  assert.equal(sidecarFrameQuote({design,frame:"heavySidecar",originalSidecarArmor:original}).surcharge,0,"the original frame refills its fitting");
  assert.ok(sidecarFrameQuote({design,frame:"lightSidecar",originalSidecarArmor:original}).surcharge>0,"another frame is a retrofit");
  assert.ok(sidecarFrameQuote({design,frame:"heavySidecar",originalSidecarArmor:{...original,recorded:false}}).surcharge>0,"an unrecorded fitting waives nothing");
  assert.throws(()=>sidecarFrameQuote({design:{...design,body:"cycleLight"},frame:"lightSidecar"}),/Only medium and heavy cycles/);
  assert.throws(()=>sidecarFrameQuote({design:{...design,body:"midsize"},frame:"lightSidecar"}),/Only a cycle/);
  assert.throws(()=>sidecarFrameQuote({design:{...design,sidecar:"lightSidecar"},frame:"lightSidecar"}),/already has a sidecar/);
  assert.throws(()=>sidecarFrameQuote({design,frame:"bogus"}),/sidecar frame/);
  const part=sidecarFramePart(quote);
  assert.equal(installationProcedure(part).difficulty,"easy");
  // A stored frame has no DP rating, so it sells for half its price (Classic p. 52).
  assert.equal(inventorySaleQuote(part,{design,armor:{}}).price,base/2);
});

test("the GM buys and fits a sidecar frame: charged, Easy roll, design and live sidecar set with no armor",async()=>{
  const {a,buy}=await cycle();
  const before=designFor(a).weight;
  const report=await buy({frame:"heavySidecar",side:"left"});
  assert.match(report,/^Purchased Sidecar frame \(heavy, light suspension, left side\): \$550, including \$50 retrofit surcharge\. Sidecar frame .*: installPart succeeded/);
  assert.equal(fundsBalance(a.system.service),4450);
  assert.deepEqual({sidecar:a.system.design.sidecar,side:a.system.design.sidecarSide,suspension:a.system.design.sidecarSuspension},{sidecar:"heavySidecar",side:"left",suspension:"light"});
  assert.deepEqual({attached:a.system.sidecar.attached,frame:a.system.sidecar.frame,side:a.system.sidecar.side,spaces:a.system.sidecar.spaces},{attached:true,frame:"heavySidecar",side:"left",spaces:3});
  assert.ok(FACINGS.every(face=>a.system.sidecarArmor[face].max===0&&a.system.sidecarArmor[face].value===0));
  assert.deepEqual(a.system.service.salvaged,[],"the entry is released");
  const stats=designFor(a);
  assert.equal(stats.valid,true);assert.ok(stats.weight>before,"the sidecar's weight counts");
  const [log]=a.system.service.log.filter(record=>record.operation==="installPart");
  assert.equal(log.threshold,maintenanceRequirements({skill:3,difficulty:"easy",tools:"basic"}).threshold,"rolled as an Easy job");
  await assert.rejects(buy({frame:"lightSidecar"}),/already has a sidecar/);
  assert.equal(fundsBalance(a.system.service),4450);
});

test("refilling the original sidecar fitting waives the retrofit charge",async()=>{
  const {a,buy}=await cycle({sidecar:"heavySidecar"});
  assert.equal(a.system.originalSidecarArmor.frame,"heavySidecar");
  withoutSidecar(a);
  assert.match(await buy({frame:"heavySidecar"}),/\$500, including \$0 retrofit surcharge/);
  assert.equal(a.system.design.sidecar,"heavySidecar");
});

test("a frame the cycle cannot take is refused before any money moves",async()=>{
  const light=await cycle({body:"cycleLight"});
  await assert.rejects(light.buy({frame:"lightSidecar"}),/Only medium and heavy cycles can pull a sidecar/);
  assert.equal(fundsBalance(light.a.system.service),5000);assert.deepEqual(light.a.system.service.salvaged,[]);
  const poor=await cycle({funds:100});
  await assert.rejects(poor.buy({frame:"lightSidecar"}),/Purchase requires \$\d+/);
  assert.equal(poor.a.system.design.sidecar,"");assert.deepEqual(poor.a.system.service.salvaged,[]);
});

test("a frame waiting in the inventory is fitted later with the ordinary Easy installation, and blocks a second purchase",async()=>{
  const {p,a,buy}=await cycle();
  const part=sidecarFramePart(sidecarFrameQuote({design:a.system.design,frame:"lightSidecar"}));
  a.system.service.salvaged.push({...part,inventoryId:"frame-1"});
  await assert.rejects(buy({frame:"heavySidecar"}),/already waiting in the parts inventory/);
  const report=await command("service",a,{operation:"installPart",target:"stock:frame-1",person:p.id,tools:"basic"});
  assert.match(report,/installPart succeeded/);
  assert.equal(a.system.design.sidecar,"lightSidecar");assert.equal(a.system.sidecar.attached,true);
  assert.deepEqual(a.system.service.salvaged,[]);
});

test("only the owner or the GM buys a sidecar frame, through the GM query",async()=>{
  const {p,a}=await cycle();
  const payload={person:p.id,tools:"basic",frame:"lightSidecar"};
  await assert.rejects(resolveGmQuery({action:"purchaseSidecar",actorUuid:a.uuid,payload},{user:observer}),/You must own this vehicle/);
  assert.match(await resolveGmQuery({action:"purchaseSidecar",actorUuid:a.uuid,payload},{user:gm}),/^Purchased Sidecar frame/);
});

test("after the first build a free design change to the sidecar frame or suspension is refused; the paid fitting updates the record",async()=>{
  const {a,buy}=await cycle({sidecar:"heavySidecar"});
  assert.deepEqual({recorded:a.system.originalConstruction.sidecarRecorded,sidecar:a.system.originalConstruction.sidecar,suspension:a.system.originalConstruction.sidecarSuspension},{recorded:true,sidecar:"heavySidecar",suspension:"light"});
  a.system.design.sidecar="lightSidecar";
  await assert.rejects(command("build",a),error=>error.message===SIDECAR_LOCKED);
  await assert.rejects(command("start"),error=>error.message===SIDECAR_LOCKED);
  a.system.design.sidecar="heavySidecar";a.system.design.sidecarSuspension="offroad";
  await assert.rejects(command("build",a),error=>error.message===SIDECAR_LOCKED);
  a.system.design.sidecarSuspension="light";a.system.design.sidecar="";
  await assert.rejects(command("build",a),error=>error.message===SIDECAR_LOCKED,"removing it by a design edit is refused too");
  a.system.design.sidecar="heavySidecar";await command("build",a);
  // Without a sidecar (as a paid removal will leave it), the paid fitting is recorded with the design.
  withoutSidecar(a);
  await buy({frame:"lightSidecar",suspension:"improved"});
  assert.deepEqual({sidecar:a.system.originalConstruction.sidecar,suspension:a.system.originalConstruction.sidecarSuspension},{sidecar:"lightSidecar",suspension:"improved"});
  await command("build",a);assert.equal(a.system.design.sidecar,"lightSidecar");
});

test("an older vehicle takes its current sidecar as the built one at its next build or encounter start",async()=>{
  const {a}=await cycle({sidecar:"heavySidecar"});
  const older=()=>{a.system.originalConstruction={chassis:"standard",suspension:"heavy",origin:"legacy-current"};};
  older();a.system.design.sidecarSuspension="heavy";
  await command("build",a);
  assert.deepEqual({recorded:a.system.originalConstruction.sidecarRecorded,sidecar:a.system.originalConstruction.sidecar,suspension:a.system.originalConstruction.sidecarSuspension},{recorded:true,sidecar:"heavySidecar",suspension:"heavy"});
  older();
  await command("start");
  assert.equal(a.system.originalConstruction.sidecarRecorded,true);assert.equal(a.system.originalConstruction.sidecarSuspension,"heavy");
});

test("a frame bought for a cycle built without a sidecar is never taken for an original fitting (pre-review)",async()=>{
  const {a,buy}=await cycle();
  await buy({frame:"heavySidecar"});
  assert.deepEqual({recorded:a.system.originalSidecarArmor.recorded,frame:a.system.originalSidecarArmor.frame},{recorded:true,frame:""});
  await command("build",a);await command("start");await command("end");
  assert.equal(a.system.originalSidecarArmor.frame,"","neither a build nor an encounter start records the bought frame as original");
  withoutSidecar(a);
  assert.match(await buy({frame:"heavySidecar"}),/\$550, including \$50 retrofit surcharge/,"buying it again still pays the retrofit charge");
});
