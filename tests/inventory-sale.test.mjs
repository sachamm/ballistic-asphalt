// SPDX-License-Identifier: GPL-3.0-only
// Selling from the parts inventory. Classic p. 52 (Q166, 2026-12-25, superseding the quarter price of #236): a part's
// salvage value is its list price (no retrofit charge) less the shop price of repairing it, and it sells for half of
// that; a part with no DP rating sells for half its list price, a destroyed one for nothing. The credit is written to
// the vehicle's service funds through the ledger in the same update that removes the entry.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,saved,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {inventorySaleQuote,saleCondition,saleRefusal,salvageRepairCost,SALE_FRACTION} from "../module/rules/inventory-sale.mjs";
import {inventoryRows} from "../module/sheets/inventory-rows.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resolveGmQuery,usesGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

const midsize={design:{body:"midsize",armorType:"plastic"},armor:{}};
const part=(preset,durability)=>{const item=structuredClone(PRESETS[preset]);if(durability!==undefined)item.system.durability=durability;return item;};

test("a sale pays half of the list price less the shop price of the repair, without the retrofit charge",()=>{
  assert.equal(SALE_FRACTION,0.5);
  // A machine gun's list price is $1000 for the gun; its loaded ammunition and the 10% charge are not included.
  assert.deepEqual(inventorySaleQuote(part("gun"),midsize),{listPrice:1000,condition:{rated:true,value:3,max:3,fraction:1},repairCost:0,salvageValue:1000,price:500});
  // One hit costs a tenth of the price to mend at a shop, two hits three tenths (p. 52).
  assert.deepEqual(inventorySaleQuote(part("gun",{value:2,max:3}),midsize).price,450);
  assert.deepEqual(inventorySaleQuote(part("gun",{value:1,max:3}),midsize).price,350);
  const destroyed=inventorySaleQuote(part("gun",{value:0,max:3}),midsize);
  assert.deepEqual([destroyed.repairCost,destroyed.salvageValue,destroyed.price],[null,0,0],"a destroyed part has no repair and sells for nothing");
  assert.equal(inventorySaleQuote(part("safetySeat"),midsize).price,250);
  // No DP rating: nothing to repair, so half the list price.
  const unrated=part("safetySeat");delete unrated.system.durability;
  assert.deepEqual(saleCondition(unrated),{rated:false,value:null,max:null,fraction:1});
  assert.equal(inventorySaleQuote(unrated,midsize).price,250);
  assert.equal(saleCondition(part("gun",{value:0,max:0})).fraction,1);
});

test("a repair dearer than the part leaves it worth nothing",()=>{
  // A 4 DP part that has lost 3: a shop charges five tenths of its price (one, three, five tenths for 1, 2, 3 hits).
  assert.equal(salvageRepairCost({system:{durability:{value:1,max:4}}},1000),500);
  // Lost 6 of 8: eleven tenths of the price, more than the part is worth.
  assert.equal(salvageRepairCost({system:{durability:{value:2,max:8}}},1000),1100);
  const worn=part("gun");worn.system.durability={value:2,max:8};
  assert.deepEqual([inventorySaleQuote(worn,midsize).salvageValue,inventorySaleQuote(worn,midsize).price],[0,0]);
  // Stored armor is mended by the point: $50 a point times its repair multiplier (fireproof twice).
  const armor=(armorType,value)=>({storedArmor:{section:"body",facing:"front",armorType,points:10},system:{kind:"storedArmor",durability:{value,max:10}}});
  assert.equal(salvageRepairCost(armor("plastic",8),100),100);
  assert.equal(salvageRepairCost(armor("fireproof",8),100),200);
  assert.equal(salvageRepairCost({storedArmor:{section:"body",facing:"front",layer:"metal",armorType:"metal",metalFinish:"reflective",points:4},system:{kind:"storedArmor",durability:{value:3,max:4}}},100),250);
  // Armor worn to nothing can still be patched, so it is not "destroyed": its repair is priced.
  assert.equal(salvageRepairCost(armor("plastic",0),100),500);
  // A surge capacitor's damage to a plant costs half to mend (Compendium 1990 p. 51): 1 of 2 lost points here.
  assert.equal(salvageRepairCost({system:{kind:"plant",durability:{value:1,max:3},capacitor:{damage:1}}},1000),200);
  // A fuel tank, where Dueltrack's repair is allowed: a tenth of the $250 empty tank a point, so 3 points cost $75.
  const tank={system:{kind:"fuelTank",gas:{tank:"armored",gallons:10},durability:{value:5,max:8}}};
  assert.equal(salvageRepairCost(tank,250,undefined,{tankRepair:true}),75);
  assert.equal(salvageRepairCost(tank,250),125,"without that repair, the general scale (five tenths for 3 hits)");
});

test("entries being installed or transferred, and parts without a list price, are refused",()=>{
  assert.match(saleRefusal({...part("gun"),installing:{itemId:"x"}}),/being installed/);
  assert.match(saleRefusal({...part("gun"),transfer:{id:"t",destinationUuid:"Actor.b"}}),/being transferred/);
  assert.equal(saleRefusal(part("gun")),null);
  assert.throws(()=>inventorySaleQuote(part("rollCage"),midsize),/list price of .* cannot be worked out/);
});

// The fixture's 2d6 always totals 6; a Mechanic+3 salvages the gun.
async function stocked({funds=100,damage=0}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  const weapon=await gun(a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  if(damage)await weapon.update({"system.durability.value":weapon.system.durability.max-damage});
  await command("service",a,{operation:"salvage",target:weapon.id,person:p.id,tools:"basic"});
  const [entry]=a.system.service.salvaged;
  assert.ok(entry,"the salvaged gun is stored");
  return {p,a,entry,sell:(user=gm,id=entry.inventoryId)=>resolveGmQuery({action:"sellInventory",actorUuid:a.uuid,payload:{target:`stock:${id}`}},{user})};
}

test("the GM sells a stored part: the credit, the ledger entry and the entry's removal are one update",async()=>{
  const {a,entry,sell}=await stocked({damage:1});
  assert.equal(usesGmQuery("sellInventory"),true);
  const max=entry.system.durability.max,value=entry.system.durability.value,repair=Math.round(entry.system.cost*(2*(max-value)-1)/10*100)/100;
  const price=Math.round((entry.system.cost-repair)/2*100)/100,after=Math.round((100+price)*100)/100;
  const updates=[];const update=a.update;a.update=async function(data,...rest){updates.push(Object.keys(data));return update.call(this,data,...rest);};
  const report=await sell();
  a.update=update;
  assert.match(report,new RegExp(`^Car: sold ${entry.name} for \\$${price} \\(half of \\$${entry.system.cost} list price less \\$${repair} repair, at ${value}/${max} DP\\); service funds \\$${after}\\.$`));
  assert.equal(updates.length,1,"one actor update");
  assert.ok(updates[0].includes("system.service.salvaged")&&updates[0].some(key=>key.startsWith("system.service.ledger.")));
  assert.equal(fundsBalance(a.system.service),after);
  assert.equal(a.system.service.salvaged.length,0);
  const ledger=Object.values(a.system.service.ledger).find(record=>record.kind==="sale");
  assert.deepEqual([ledger.delta,ledger.label],[price,entry.name]);
  const log=a.system.service.log.at(-1);
  assert.deepEqual([log.operation,log.amount,log.listPrice,log.repairCost,log.salvageValue,log.condition,log.inventoryId],["sale",price,entry.system.cost,repair,Math.round((entry.system.cost-repair)*100)/100,`${value}/${max} DP`,entry.inventoryId]);
  // A repeat finds the entry gone and changes nothing.
  await assert.rejects(sell(),/inventory entry has changed/);
  assert.equal(fundsBalance(a.system.service),after);
});

test("only the owner or the GM sells, between encounters, and never an entry being installed or transferred",async()=>{
  const {a,entry,sell}=await stocked();
  await assert.rejects(sell(observer),/You must own this vehicle/);
  a.system.service.salvaged[0]={...entry,installing:{itemId:"pending"}};
  await assert.rejects(sell(),/being installed/);
  a.system.service.salvaged[0]={...entry,transfer:{id:"t1",destinationUuid:"Actor.other"}};
  await assert.rejects(sell(),/being transferred/);
  a.system.service.salvaged[0]=entry;
  saved.active=true;
  await assert.rejects(sell(),/Sell parts between encounters/);
  saved.active=false;
  assert.equal(fundsBalance(a.system.service),100);assert.equal(a.system.service.salvaged.length,1);
});

test("the record sheet offers each entry's sale price, or the reason it cannot be sold",async()=>{
  const {a,entry}=await stocked();
  a.system.service.salvaged.push({...structuredClone(entry),inventoryId:"moving",transfer:{id:"t",destinationUuid:"Actor.b"}});
  const [ready,moving]=inventoryRows(a,{sell:true});
  assert.deepEqual(ready.sale,{price:entry.system.cost*0.5});
  assert.match(moving.sale.refusal,/being transferred/);
  assert.equal(inventoryRows(a).every(row=>row.sale===undefined),true);
});
