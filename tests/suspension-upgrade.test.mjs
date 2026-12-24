// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's house rule of 2026-12-23 (a deliberate departure from Classic p. 52's suspension lock, for
// cycles and sidecars only): a campaign may change a cycle's or sidecar's suspension after it is built, at the new
// suspension's p. 53 percentage of the frame cost (Improved 100%, Heavy 200%, Off-road 300%) plus the 10% retrofit
// charge (p. 52), as an Easy job. Car and trike suspensions stay as built. A downgrade is allowed and refunds nothing.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {BODIES,SIDECAR_LOCKED} from "../module/rules/construction.mjs";
import {SIDECAR_FRAMES} from "../module/rules/cycles-trikes.mjs";
import {suspensionUpgradeQuote,suspensionKitPart,installationProcedure} from "../module/rules/purchases.mjs";
import {inventorySaleQuote} from "../module/rules/inventory-sale.mjs";
import {designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const FACINGS=["front","rear","left","right","top","underbody"];
// A heavy cycle on heavy suspension; the fixture's 2d6 always rolls 6, so a Mechanic+3 passes an Easy job.
async function cycle({sidecar="heavySidecar",funds=5000}={}) {
  const p=driver("Mechanic"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar,sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  const buy=payload=>command("purchaseSuspension",a,{person:p.id,tools:"basic",...payload});
  return {p,a,buy};
}

test("the price is the new suspension's share of the frame cost plus the retrofit charge; cars and trikes stay as built",()=>{
  const design={body:"cycleHeavy",suspension:"light",sidecar:"lightSidecar",sidecarSuspension:"light"};
  const cycleFrame=BODIES.cycleHeavy[0],sidecarFrame=SIDECAR_FRAMES.lightSidecar.cost;
  for(const [suspension,share] of [["improved",1],["heavy",2],["offroad",3]]) {
    const quote=suspensionUpgradeQuote({design,target:"cycle",suspension});
    assert.deepEqual({base:quote.base,surcharge:quote.surcharge,total:quote.total},{base:cycleFrame*share,surcharge:cycleFrame*share/10,total:cycleFrame*share+cycleFrame*share/10});
    assert.equal(suspensionUpgradeQuote({design,target:"sidecar",suspension}).base,sidecarFrame*share);
  }
  const down=suspensionUpgradeQuote({design:{...design,suspension:"offroad"},target:"cycle",suspension:"improved"});
  assert.equal(down.downgrade,true);assert.equal(down.base,cycleFrame,"a downgrade costs the lesser suspension's own share; nothing is refunded");
  assert.equal(suspensionUpgradeQuote({design:{...design,suspension:"heavy"},target:"cycle",suspension:"light"}).total,0);
  assert.throws(()=>suspensionUpgradeQuote({design:{...design,body:"midsize"},target:"cycle",suspension:"heavy"}),/car and trike suspensions stay as built/);
  assert.throws(()=>suspensionUpgradeQuote({design:{...design,body:"trikeMedium"},target:"cycle",suspension:"heavy"}),/car and trike suspensions stay as built/);
  assert.throws(()=>suspensionUpgradeQuote({design,target:"cycle",suspension:"light"}),/already has light suspension/);
  assert.throws(()=>suspensionUpgradeQuote({design:{...design,sidecar:""},target:"sidecar",suspension:"heavy"}),/no sidecar/);
  assert.throws(()=>suspensionUpgradeQuote({design,target:"sidecar",suspension:"heavy",sidecarAttached:false}),/detached/);
  assert.throws(()=>suspensionUpgradeQuote({design,target:"trailer",suspension:"heavy"}),/suspension to change/);
  const part=suspensionKitPart(suspensionUpgradeQuote({design,target:"cycle",suspension:"heavy"}));
  assert.equal(installationProcedure(part).difficulty,"easy");
  assert.equal(inventorySaleQuote(part,{design,armor:{}}).price,cycleFrame*2/4,"a stored kit sells for a quarter of its base price");
});

test("a cycle's suspension upgrade is charged, fitted with an Easy roll, recorded as built, and changes its handling",async()=>{
  const {a,buy}=await cycle();
  const before=a.system.handlingClass;
  const report=await buy({target:"cycle",suspension:"offroad"});
  assert.match(report,/^Purchased Cycle suspension \(Off-road\): \$1320, including \$120 retrofit surcharge\. .*installPart succeeded/);
  assert.equal(fundsBalance(a.system.service),5000-1320);
  assert.equal(a.system.design.suspension,"offroad");assert.equal(a.system.originalConstruction.suspension,"offroad");
  assert.deepEqual(a.system.service.salvaged,[]);
  // Construction gives a cycle's heavy and off-road suspensions the same handling class.
  assert.equal(a.system.handlingClass,before);assert.equal(designFor(a).valid,true);
  await command("build",a);assert.equal(a.system.design.suspension,"offroad","the paid suspension is the built one");
  a.system.design.suspension="light";
  await assert.rejects(command("build",a),/original chassis and suspension/,"a free change is still refused");
});

test("a sidecar's suspension upgrade adds its handling class to the cycle's, and is recorded as built",async()=>{
  const {a,buy}=await cycle();
  const before=a.system.handlingClass;
  await buy({target:"sidecar",suspension:"heavy"});
  assert.equal(a.system.design.sidecarSuspension,"heavy");assert.equal(a.system.originalConstruction.sidecarSuspension,"heavy");
  assert.equal(a.system.handlingClass,before+2,"p. 53: the combined handling class is the sum of the cycle's and the sidecar's");
  assert.equal(fundsBalance(a.system.service),5000-(SIDECAR_FRAMES.heavySidecar.cost*2+SIDECAR_FRAMES.heavySidecar.cost*2/10));
  await command("build",a);
  a.system.design.sidecarSuspension="offroad";
  await assert.rejects(command("build",a),error=>error.message===SIDECAR_LOCKED);
});

test("a downgrade is allowed and refunds nothing",async()=>{
  const {a,buy}=await cycle();
  const before=a.system.handlingClass;
  assert.match(await buy({target:"cycle",suspension:"light"}),/\$0, including \$0 retrofit surcharge/);
  assert.equal(fundsBalance(a.system.service),5000);
  assert.equal(a.system.design.suspension,"light");assert.equal(a.system.handlingClass,before-2);
});

test("a suspension change the vehicle can't take is refused before any money moves",async()=>{
  const p=driver("Mechanic"),car=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,car);await command("build",car);
  car.system.service={funds:5000,minutes:0,log:[],salvaged:[]};
  await assert.rejects(command("purchaseSuspension",car,{person:p.id,tools:"basic",target:"cycle",suspension:"offroad"}),/car and trike suspensions stay as built/);
  assert.equal(fundsBalance(car.system.service),5000);
  const solo=await cycle({sidecar:""});
  await assert.rejects(solo.buy({target:"sidecar",suspension:"heavy"}),/no sidecar/);
  const {a,buy}=await cycle();
  a.system.sidecar.attached=false;
  await assert.rejects(buy({target:"sidecar",suspension:"heavy"}),/detached/);
  a.system.sidecar.attached=true;
  const poor=await cycle({funds:10});
  await assert.rejects(poor.buy({target:"cycle",suspension:"offroad"}),/Purchase requires \$1320/);
  assert.equal(poor.a.system.design.suspension,"heavy");assert.deepEqual(poor.a.system.service.salvaged,[]);
});

test("only the owner or the GM buys a suspension, through the GM query",async()=>{
  const {p,a}=await cycle();
  const payload={person:p.id,tools:"basic",target:"cycle",suspension:"offroad"};
  await assert.rejects(resolveGmQuery({action:"purchaseSuspension",actorUuid:a.uuid,payload},{user:observer}),/You must own this vehicle/);
  assert.match(await resolveGmQuery({action:"purchaseSuspension",actorUuid:a.uuid,payload},{user:gm}),/^Purchased Cycle suspension/);
});

test("a stored kit fits only a frame of the cost it was bought for, and a waiting kit blocks a second purchase (pre-review)",async()=>{
  const {p,a,buy}=await cycle();
  const cheap=suspensionKitPart(suspensionUpgradeQuote({design:{...a.system.design,body:"cycleLight"},target:"cycle",suspension:"offroad"}));
  a.system.service.salvaged.push({...cheap,inventoryId:"kit-1"});
  await assert.rejects(buy({target:"cycle",suspension:"offroad"}),/already waiting in the parts inventory/);
  await assert.rejects(command("service",a,{operation:"installPart",target:"stock:kit-1",person:p.id,tools:"basic"}),/was bought for a \$200 frame and does not fit this \$400 frame/);
  assert.equal(a.system.design.suspension,"heavy");
  a.system.service.salvaged=[{...suspensionKitPart(suspensionUpgradeQuote({design:a.system.design,target:"cycle",suspension:"offroad"})),inventoryId:"kit-2"}];
  assert.match(await command("service",a,{operation:"installPart",target:"stock:kit-2",person:p.id,tools:"basic"}),/installPart succeeded/);
  assert.equal(a.system.design.suspension,"offroad");assert.equal(a.system.originalConstruction.suspension,"offroad");
});
