// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's decisions of 2026-12-23 (Classic 2014 p. 41): an accessory
// with no repair difficulty installs at its salvage difficulty, Easy when the
// salvage list does not name it, and a computer installs at Medium. Through the
// real purchase and installation commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {componentInstallDifficulty} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The fixture's 2d6 always totals 6.
async function shop(mechanic,funds) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=mechanic;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  return {p,a};
}
const lastInstall=a=>a.system.service.log.filter(entry=>entry.operation==="installPart").at(-1);

test("the lookup: a named repair difficulty is kept; otherwise the salvage difficulty",()=>{
  for(const key of ["aimComputer","singleComputer","neuralAim","vehicleComputer"])assert.equal(componentInstallDifficulty(PRESETS[key].system),"medium",key);
  for(const key of ["extinguisher","turret1","safetySeat","brakeControl","searchlight","portableShopCase","bodyBlades"])assert.equal(componentInstallDifficulty(PRESETS[key].system),"easy",key);
  assert.equal(componentInstallDifficulty({kind:"plant"}),"hard","a power unit keeps its Hard repair");
  assert.equal(componentInstallDifficulty({kind:"radio"}),"hard");
  assert.equal(componentInstallDifficulty({kind:"smartLink"}),"easy","a smart link has no repair entry of its own");
  assert.equal(componentInstallDifficulty({kind:"gadget",repairClass:"rocket"}),"hard","a listed repair class keeps its difficulty");
});

test("an extinguisher is bought and installed at Easy through the GM purchase path",async()=>{
  const {p,a}=await shop(2,400);
  const report=await command("purchaseAccessory",a,{preset:"extinguisher",person:p.id,tools:"basic"});
  assert.match(report,/Purchased .*\$330, including \$30 retrofit surcharge/);
  // Easy needs 9 at mechanic 0 with basic tools; mechanic 2 makes it 5, which the roll of 6 meets.
  assert.equal(lastInstall(a).threshold,5);assert.equal(lastInstall(a).success,true);
  assert.ok(a.items.some(item=>item.system.kind==="extinguisher"));
  assert.equal(fundsBalance(a.system.service),70);assert.equal(a.system.service.salvaged.length,0);
});

test("a computer installs at Medium; a failed roll keeps the paid part, and installing it later charges nothing more",async()=>{
  const {p,a}=await shop(2,1200);
  await command("purchaseAccessory",a,{preset:"aimComputer",person:p.id,tools:"basic"});
  // Medium needs 11 at mechanic 0 with basic tools; mechanic 2 makes it 7, which a 6 misses.
  assert.equal(lastInstall(a).threshold,7);assert.equal(lastInstall(a).success,false);
  assert.equal(fundsBalance(a.system.service),100);
  const stock=a.system.service.salvaged[0];assert.equal(stock.system.kind,"aimingComputer");
  assert.equal(a.items.some(item=>item.system.kind==="aimingComputer"),false);
  p.system.mechanic=3;
  await command("service",a,{operation:"installPart",target:`stock:${stock.inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(lastInstall(a).threshold,5);assert.equal(lastInstall(a).success,true);
  assert.ok(a.items.some(item=>item.system.kind==="aimingComputer"));
  assert.equal(fundsBalance(a.system.service),100);assert.equal(a.system.service.salvaged.length,0);
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});

// Sacha, 2026-12-23: a smart link installs at Easy, as a weapon link (p. 41).
test("a smart link is bought at Easy; a failed roll keeps the paid link and a later roll installs it unconfigured",async()=>{
  const {p,a}=await shop(0,600);
  const report=await command("purchaseAccessory",a,{preset:"smartLink",person:p.id,tools:"basic"});
  assert.match(report,/Purchased Coordinated trigger link: \$550, including \$50 retrofit surcharge/);
  // Mechanic 0 with basic tools needs 9 for Easy; the fixture rolls 6.
  assert.equal(lastInstall(a).threshold,9);assert.equal(lastInstall(a).success,false);
  assert.equal(fundsBalance(a.system.service),50);assert.equal(a.system.service.salvaged.length,1);
  assert.ok(!a.items.some(item=>item.system.kind==="smartLink"));
  p.system.mechanic=2;
  await command("service",a,{operation:"installPart",target:`stock:${a.system.service.salvaged[0].inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(lastInstall(a).threshold,5);assert.equal(lastInstall(a).success,true);
  const link=a.items.find(item=>item.system.kind==="smartLink");
  assert.ok(link);assert.deepEqual(link.system.linkMembers,[]);
  assert.equal(fundsBalance(a.system.service),50);assert.equal(a.system.service.salvaged.length,0);
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});
