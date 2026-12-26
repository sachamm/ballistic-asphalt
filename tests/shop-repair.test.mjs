// SPDX-License-Identifier: GPL-3.0-only
// Issue #575 (Classic 2014 p. 52, in our words): a repair's printed price covers parts and labor and is what a shop
// charges; the owner's own mechanic saves a third; a shop's bay can be hired for the owner's work at $50 an hour; and a
// vehicle's whole armor can be replaced for its building price plus a tenth. The fixture's 2d6 always rolls 6.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,saved,gm} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {repairPartsCost,shopRepairCost,bayFee,serviceVenue,restoreDurability,BAY_HOURLY_FEE} from "../module/rules/maintenance.mjs";
import {armorReplacementPlan,ARMOR_REPLACEMENT_CHARGE} from "../module/rules/armor-replacement.mjs";
import {plasticUnit,STORED_ARMOR_KIND} from "../module/rules/armor-type-change.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {inventorySaleQuote,saleVehicle} from "../module/rules/inventory-sale.mjs";
import {serviceLogRows} from "../module/sheets/inventory-rows.mjs";
import {serviceAvailabilityText} from "../module/sheets/service-availability.mjs";
import {encounter} from "../module/services/gameplay.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

test("a shop charges the whole p. 52 price and mends every missing point; the owner's mechanic pays two thirds a roll",()=>{
  // A $1,000 part that has lost 2 DP: three tenths of its price to mend at a shop.
  assert.deepEqual(repairPartsCost({value:1,max:3,originalCost:1000,shop:true}),{restored:2,cost:300});
  // The owner's mechanic mends one point a roll: the second hit's step (two tenths), less a third.
  assert.deepEqual(repairPartsCost({value:1,max:3,originalCost:1000}),{restored:1,cost:133.33});
  // Armor: $50 a point at a shop, every point at once.
  assert.deepEqual(repairPartsCost({value:12,max:20,armor:true,shop:true}),{restored:8,cost:400});
  assert.deepEqual(repairPartsCost({value:12,max:20,armor:true,armorMultiplier:2,shop:true}),{restored:8,cost:800});
  // The points a surge capacitor damaged cost half (Compendium 1990 p. 51); they are the first ones mended.
  assert.equal(shopRepairCost({value:1,max:3,originalCost:1000}),300);
  assert.equal(shopRepairCost({value:1,max:3,originalCost:1000,discounted:1,share:0.5}),200);
  assert.deepEqual(restoreDurability({value:1,max:3,success:true,shop:true}),{value:3,juryRigged:false});
  assert.throws(()=>restoreDurability({value:0,max:3,success:false,shop:true}),/requires replacement or jury-rigging/);
});

test("a bay costs $50 an hour of the job's time, and the shop's work covers only repairs",()=>{
  assert.equal(BAY_HOURLY_FEE,50);
  assert.equal(bayFee(60),50);assert.equal(bayFee(30),25);assert.equal(bayFee(0),0);
  assert.equal(serviceVenue(undefined,"installPart"),"own");
  for(const action of ["repair","juryRig","salvage","reload","replaceDisposable"])assert.equal(serviceVenue("bay",action),"bay");
  assert.throws(()=>serviceVenue("bay","installPart"),/A hired bay covers repairs/);
  assert.equal(serviceVenue("shop","repair"),"shop");
  assert.throws(()=>serviceVenue("shop","salvage"),/A shop's paid repair covers repairing damage only/);
  assert.throws(()=>serviceVenue("garage","repair"),/place of work/);
});

async function damagedCar({skill=3,funds=2000}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=skill;game.actors.push(p,a);
  const weapon=await gun(a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,weapon};
}

test("a shop repairs a component in full at its price, with no mechanic, no roll and none of the owner's time",async()=>{
  const {a,weapon}=await damagedCar();
  await weapon.update({"system.durability.value":1});
  const price=Math.round(weapon.system.cost*3/10*100)/100;
  const report=await command("service",a,{operation:"repair",target:weapon.id,venue:"shop"});
  assert.equal(report,`${weapon.name}: repaired in full by a shop at its price, with no roll; $${price} paid.`);
  assert.equal(weapon.system.durability.value,weapon.system.durability.max);
  assert.equal(fundsBalance(a.system.service),2000-price);
  assert.equal(a.system.service.minutes,0);
  const log=a.system.service.log.at(-1);
  assert.deepEqual([log.venue,log.mechanicId,log.cost,log.success,log.minutes],["shop",null,price,true,0]);
  assert.equal(serviceLogRows(a).at(-1).venueText,"done by a shop, no roll");
  await assert.rejects(command("service",a,{operation:"repair",target:weapon.id,venue:"shop"}),/undamaged/);
});

test("a shop patches a whole facing; it can't mend a destroyed part, jury-rig one, or work past the funds",async()=>{
  const {a,weapon}=await damagedCar({funds:300});
  a.system.armor.front.value=14;
  await command("service",a,{operation:"repair",target:"armor:front",venue:"shop"});
  assert.equal(a.system.armor.front.value,20);assert.equal(fundsBalance(a.system.service),0);
  a.system.armor.rear.value=10;
  await assert.rejects(command("service",a,{operation:"repair",target:"armor:rear",venue:"shop"}),/Repair parts require \$500/);
  assert.equal(a.system.armor.rear.value,10);
  await weapon.update({"system.durability.value":0});
  await assert.rejects(command("service",a,{operation:"repair",target:weapon.id,venue:"shop"}),/requires replacement or jury-rigging/);
  await assert.rejects(command("service",a,{operation:"juryRig",target:weapon.id,venue:"shop"}),/A shop's paid repair covers repairing damage only/);
});

test("in a hired bay the owner's mechanic rolls with garage tools, and the bay is paid whatever the roll",async()=>{
  const {p,a,weapon}=await damagedCar();
  await weapon.update({"system.durability.value":1});
  // Mechanic +3 takes 30 minutes: $25 of bay hire, plus the do-it-yourself parts on a success.
  const report=await command("service",a,{operation:"repair",target:weapon.id,person:p.id,tools:"improvised",venue:"bay"});
  assert.match(report,/repair succeeded; \d+ against \d+; 30 minutes recorded in a hired bay with its garage tools; \$25 bay hire; \$133\.33 for parts\./);
  const log=a.system.service.log.at(-1);
  assert.deepEqual([log.venue,log.bayFee,log.tools,log.cost],["bay",25,"garage",133.33]);
  assert.equal(fundsBalance(a.system.service),Math.round((2000-25-133.33)*100)/100);
  assert.equal(serviceLogRows(a).at(-1).venueText,"in a hired bay ($25 bay hire)");
  // An untrained-but-able mechanic (Mechanic +0) fails a Medium repair on 6+2: an hour of bay hire, no parts.
  p.system.mechanic=0;
  const before=fundsBalance(a.system.service);
  assert.match(await command("service",a,{operation:"repair",target:weapon.id,person:p.id,venue:"bay"}),/repair failed; 8 against 11; 60 minutes recorded in a hired bay with its garage tools; \$50 bay hire\./);
  assert.equal(fundsBalance(a.system.service),before-50);
  assert.equal(weapon.system.durability.value,2);
  await assert.rejects(command("service",a,{operation:"installPart",target:"stock:none",person:p.id,venue:"bay"}),/A hired bay covers repairs/);
});

test("an exact balance pays for the bay and the parts, though the sum is not exact in floating point",async()=>{
  // $106.67 of parts (an $800 part's second hit, less a third) and $25 of bay hire add up to 131.67000000000002.
  const {p,a,weapon}=await damagedCar({funds:131.67});
  await weapon.update({"system.cost":800,"system.durability.value":1});
  assert.equal(serviceBlocker({vehicle:a,user:gm,active:false,operation:"repair",target:weapon.id,tools:"basic",venue:"bay",items:a.items.contents,system:a.system,mechanic:p}),null);
  assert.match(await command("service",a,{operation:"repair",target:weapon.id,person:p.id,venue:"bay"}),/repair succeeded.*\$25 bay hire; \$106\.67 for parts\./);
  assert.equal(fundsBalance(a.system.service),0);
});

test("a hired bay is paid for salvage too, and the shop's explanation ignores the selected mechanic",async()=>{
  const {p,a,weapon}=await damagedCar();
  assert.match(await command("service",a,{operation:"salvage",target:weapon.id,person:p.id,venue:"bay"}),/salvage succeeded.*\$25 bay hire\./);
  assert.equal(fundsBalance(a.system.service),1975);
  assert.equal(a.system.service.salvaged.length,1);
  const {a:car,weapon:gunOnCar}=await damagedCar();
  await gunOnCar.update({"system.durability.value":1});
  // A mechanic from outside the crew, on a rules profile this system does not support.
  const other=driver("Outside mechanic");other.system.mechanic=3;other.system.rules={profileVersion:99};game.actors.push(other);
  const view=venue=>serviceAvailabilityText({vehicle:car,user:gm,active:false,encounterRules:encounter().rules,selection:{mechanic:other.id,target:gunOnCar.id,operation:"repair",destination:"",tire:"1",tools:"basic",venue},actors:game.actors,resolveUuid:()=>null,designFor:()=>({})});
  assert.match(view("own"),/Unsupported rules profile/);
  assert.equal(view("shop"),"");
});

test("the bay's hire is checked against the funds before the roll",async()=>{
  const {p,a,weapon}=await damagedCar({funds:140});
  await weapon.update({"system.durability.value":1});
  await assert.rejects(command("service",a,{operation:"repair",target:weapon.id,person:p.id,venue:"bay"}),/The bay hire \(\$25\) and the job's parts \(\$133\.33\) require \$158\.33/);
  assert.equal(a.system.service.log.length,0);
});

test("the service explanation follows the place of work",async()=>{
  const {p,a,weapon}=await damagedCar({funds:140});
  await weapon.update({"system.durability.value":1});
  const view=extra=>serviceBlocker({vehicle:a,user:gm,active:false,operation:"repair",target:weapon.id,tools:"basic",items:a.items.contents,system:a.system,mechanic:p,...extra});
  assert.equal(view({}),null);
  assert.match(view({venue:"bay"}).reason,/The bay hire \(\$25\) and the job's parts \(\$133\.33\) require \$158\.33/);
  // A shop needs no mechanic at all, but its whole price must be there.
  assert.match(view({venue:"shop",mechanic:undefined}).reason,/Repair parts require \$300/);
  a.system.service.funds=1000;
  assert.equal(view({venue:"shop",mechanic:undefined}),null);
  assert.match(view({venue:"shop",operation:"salvage"}).reason,/A shop's paid repair covers repairing damage only/);
});

test("a shop replaces the whole armor for its building price plus a tenth; the old armor is stored with its damage",async()=>{
  const {a}=await damagedCar({funds:5000});
  a.system.armor.front.value=5;a.system.armor.rear.value=0;
  const unit=plasticUnit(a.system.design,"body","plastic").cost,base=Math.round(unit*20*6*100)/100,price=Math.round(base*(1+ARMOR_REPLACEMENT_CHARGE));
  const plan=armorReplacementPlan(a.system);
  assert.deepEqual([plan.base,plan.price,plan.rows.length,plan.stored.length],[base,price,6,5]);
  const report=await command("service",a,{operation:"replaceAllArmor"});
  assert.equal(report,`Car: a shop replaced the whole armor for $${price} (its $${base} building price plus a tenth); every facing is back to full points. The old armor went to the parts inventory as 5 entries, with its damage. Service funds $${5000-price}.`);
  for(const side of ["front","rear","left","right","top","underbody"])assert.equal(a.system.armor[side].value,20,side);
  assert.equal(fundsBalance(a.system.service),5000-price);
  const stored=a.system.service.salvaged;
  assert.equal(stored.every(entry=>entry.system.kind===STORED_ARMOR_KIND),true);
  const front=stored.find(entry=>entry.storedArmor.facing==="front");
  assert.deepEqual([front.storedArmor.points,front.system.durability],[20,{value:5,max:20}]);
  assert.equal(stored.some(entry=>entry.storedArmor.facing==="rear"),false,"armor with no intact points is gone");
  // Old armor sells at its salvage value: an intact facing for half its price, a holed one for what is left after patching.
  const left=stored.find(entry=>entry.storedArmor.facing==="left");
  assert.equal(inventorySaleQuote(left,saleVehicle(a)).price,Math.round(unit*20/2*100)/100);
  assert.equal(inventorySaleQuote(front,saleVehicle(a)).price,Math.round(Math.max(0,unit*20-15*50)/2*100)/100);
  const log=a.system.service.log.at(-1);
  assert.deepEqual([log.operation,log.cost,log.base,log.stored.length],["replaceAllArmor",price,base,5]);
});

test("whole-armor replacement is refused with nothing damaged, with paid armor waiting, short of funds or in play",async()=>{
  const {a}=await damagedCar({funds:5000});
  await assert.rejects(command("service",a,{operation:"replaceAllArmor"}),/None of this vehicle's armor is damaged/);
  a.system.armor.top.value=19;
  a.system.service.armorStock=[{stockId:"s",facing:"front",layer:"plastic",remainingPoints:3,totalPoints:3}];
  await assert.rejects(command("service",a,{operation:"replaceAllArmor"}),/Install or resolve the paid armor waiting in stock/);
  a.system.service.armorStock=[];
  saved.active=true;
  await assert.rejects(command("service",a,{operation:"replaceAllArmor"}),/between encounters/);
  saved.active=false;
  a.system.service.funds=10;
  await assert.rejects(command("service",a,{operation:"replaceAllArmor"}),/Replacing the whole armor requires \$/);
  assert.equal(a.system.armor.top.value,19);assert.equal(a.system.service.salvaged.length,0);
});
