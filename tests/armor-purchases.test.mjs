// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,owner,gm} from "./support/gameplay-fixture.mjs";
import {withFundsScope} from "../module/services/funds.mjs";
import {armorPurchaseRequest} from "../module/services/purchases.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
beforeEach(resetGameplay);

// Worked by hand: a mid-size body's plastic armor costs $16 and weighs 8 lb a
// point (Classic p. 49); metal costs 2.5 times as much. Parts beyond the original
// design add 10% (p. 52). Armor installs at Medium, three points per success
// (p. 41). The fixture's 2d6 always rolls 6: Mechanic+3 needs 5 for Medium,
// Mechanic needs 11, and an untrained mechanic cannot attempt it.
async function builtCar({mechanic=3,funds=500}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=mechanic;game.actors.push(p,a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"}};
}

// Replaces the next update() calls with the given behaviours, then restores it.
function interceptUpdates(actor,...behaviours) {
  const original=actor.update;
  actor.update=async function(update){
    const behaviour=behaviours.shift();
    if(!behaviours.length)actor.update=original;
    if(behaviour==="cancel")return undefined;
    if(behaviour==="throw")throw new Error("Database write failed.");
    if(behaviour?.strip){const kept={...update};for(const path of behaviour.strip)delete kept[path];return original.call(this,kept);}
    if(behaviour?.before){await behaviour.before();return original.call(this,update);}
    if(behaviour?.mutate)return original.call(this,behaviour.mutate(update));
    if(behaviour?.after){await original.call(this,update);throw new Error(behaviour.after);}
    return original.call(this,update);
  };
}

test("first build records the original armor profile and paid armor installs in three-point batches",async()=>{
  const {p,a,payload}=await builtCar();
  assert.equal(a.system.originalArmor.origin,"first-build");assert.deepEqual(a.system.originalArmor.facings.front,{plastic:20,metal:0});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/\$88, including \$8 retrofit/);assert.match(report,/Installed 3 plastic armor points on the front; 2 paid points remain/);
  assert.equal(fundsBalance(a.system.service),412);assert.deepEqual(a.system.armor.front,{value:23,max:23,metal:0,metalMax:0});
  const [stock]=a.system.service.armorStock;assert.equal(stock.remainingPoints,2);assert.equal(stock.purchaseCost,88);
  await command("installArmor",a,{stock:stock.stockId,person:p.id,tools:"basic"});
  assert.deepEqual(a.system.armor.front,{value:25,max:25,metal:0,metalMax:0});assert.equal(a.system.service.armorStock.length,0);
  assert.equal(fundsBalance(a.system.service),412);assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
  assert.equal(a.system.service.minutes,60);
  await assert.rejects(command("installArmor",a,{stock:stock.stockId,person:p.id,tools:"basic"}),/stock entry is not on the vehicle/);
  // The original profile is not rewritten by later purchases.
  assert.deepEqual(a.system.originalArmor.facings.front,{plastic:20,metal:0});
});

test("a failed installation roll keeps the paid armor and a later roll installs it without another charge",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/failed \(6 against 11\); 60 service minutes\. The paid armor \(5 points\) stays in stock/);
  assert.equal(fundsBalance(a.system.service),412);assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.armorStock[0].remainingPoints,5);
  p.system.mechanic=3;await command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"});
  assert.equal(a.system.armor.front.max,23);assert.equal(fundsBalance(a.system.service),412);
});

test("metal armor uses the metal layer and price",async()=>{
  const {a,payload}=await builtCar();
  await command("purchaseArmor",a,{...payload,layer:"metal",points:2});
  assert.equal(fundsBalance(a.system.service),412);assert.deepEqual(a.system.armor.front,{value:20,max:20,metal:2,metalMax:2});
});

test("refilling vacant original armor waives the surcharge once, counting armor already in stock",async()=>{
  const {a,payload}=await builtCar({mechanic:0});
  a.system.originalArmor.facings.front.plastic=25;
  await command("purchaseArmor",a,payload);
  assert.equal(a.system.service.log[0].retrofitCost,0);assert.equal(a.system.service.log[0].originalMatch,true);assert.equal(fundsBalance(a.system.service),420);
  // The first five points are still in stock, so the next five exceed the original facing.
  await command("purchaseArmor",a,payload);
  assert.equal(a.system.service.log.at(-2).retrofitCost,8);assert.equal(fundsBalance(a.system.service),332);
  assert.equal(new Set(a.system.service.armorStock.map(entry=>entry.stockId)).size,2);
});

test("an already-built vehicle without a profile records its current armor as a labeled legacy profile",async()=>{
  const {a,payload}=await builtCar();
  a.system.originalArmor={recorded:false,origin:"",body:"",armorType:"",facings:{}};
  await command("purchaseArmor",a,payload);
  assert.equal(a.system.originalArmor.recorded,true);assert.equal(a.system.originalArmor.origin,"legacy-current");assert.equal(a.system.originalArmor.facings.front.plastic,20);
});

test("a cancelled or failed purchase write charges nothing and a retry charges once",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,"cancel");
  await assert.rejects(command("purchaseArmor",a,payload),/not saved, so nothing was charged/);
  assert.equal(fundsBalance(a.system.service),500);assert.deepEqual(a.system.service.armorStock??[],[]);assert.equal(a.system.service.log.length,0);
  interceptUpdates(a,"throw");
  await assert.rejects(command("purchaseArmor",a,payload),/Database write failed/);
  assert.equal(fundsBalance(a.system.service),500);assert.deepEqual(a.system.service.armorStock??[],[]);
  await command("purchaseArmor",a,payload);
  assert.equal(fundsBalance(a.system.service),412);assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});

test("a cancelled installation write keeps the paid stock unchanged for a retry",async()=>{
  const {p,a,payload}=await builtCar();
  interceptUpdates(a,"apply","apply","cancel");
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installation was not completed: The armor installation was not saved/);
  assert.equal(fundsBalance(a.system.service),412);assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.armorStock[0].remainingPoints,5);
  await command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"});
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.armorStock[0].remainingPoints,2);assert.equal(fundsBalance(a.system.service),412);
});

test("armor purchase preflight rejects without spending anything",async()=>{
  const {p,a,payload}=await builtCar({mechanic:-1,funds:50});
  await assert.rejects(command("purchaseArmor",a,payload),/cannot be attempted/);p.system.mechanic=3;
  await assert.rejects(command("purchaseArmor",a,payload),/\$88/);
  await assert.rejects(command("purchaseArmor",a,{...payload,points:0}),/Armor modification points/);
  await assert.rejects(command("purchaseArmor",a,{...payload,facing:"inside"}),/armor facing/);
  a.system.service.funds=100000;
  await assert.rejects(command("purchaseArmor",a,{...payload,layer:"metal",points:100}),/Maximum chassis load exceeded/);
  assert.equal(fundsBalance(a.system.service),100000);assert.equal(a.system.service.minutes,0);assert.equal(a.system.service.log.length,0);assert.deepEqual(a.system.service.armorStock??[],[]);
  await assert.rejects(execute({action:"purchaseArmor",actorUuid:a.uuid,payload},owner),/GM resolves/);
  await command("start");
  await assert.rejects(command("purchaseArmor",a,payload),/between encounters/);
});

test("installing on a damaged facing adds the new points without repairing existing damage",async()=>{
  const {a,payload}=await builtCar();a.system.armor.front.value=12;
  await command("purchaseArmor",a,payload);
  assert.deepEqual(a.system.armor.front,{value:15,max:23,metal:0,metalMax:0});
});

test("starting an encounter records a legacy armor profile for an older built vehicle",async()=>{
  const {a}=await builtCar();
  a.system.originalArmor={recorded:false,origin:"",body:"",armorType:"",facings:{}};a.system.armor.rear.max=24;a.system.armor.rear.value=24;
  await command("start");
  assert.equal(a.system.originalArmor.origin,"legacy-current");assert.deepEqual(a.system.originalArmor.facings.rear,{plastic:24,metal:0});
});

test("stock that no longer fits is refused before the roll and keeps its points",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stock=a.system.service.armorStock[0],minutes=a.system.service.minutes;
  a.system.design.armorType="fireproof";
  await assert.rejects(command("installArmor",a,{stock:stock.stockId,person:p.id,tools:"basic"}),/must match the vehicle's installed armor material/);
  a.system.design.armorType="plastic";
  await assert.rejects(command("installArmor",a,{stock:"",person:p.id,tools:"basic"}),/stock entry is not on the vehicle/);
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.service.armorStock[0].remainingPoints,5);assert.equal(a.system.armor.front.max,20);
});

test("a failed performance refresh after a saved installation is not reported as an uncompleted installation",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,"apply","apply","apply","throw");
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installed 3 plastic armor points/);assert.match(report,/Refreshing speed and handling failed/);assert.doesNotMatch(report,/not completed/);
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.armorStock[0].remainingPoints,2);
});

test("a hook that strips purchase fields is reported as an uncertain partial save, not as a free retry",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,{strip:["system.service.armorStock"]});
  await assert.rejects(command("purchaseArmor",a,payload),error=>/only partly saved/.test(error.message)&&/funds ledger entry/.test(error.message)&&/do not repeat/.test(error.message)&&!/nothing was charged/.test(error.message));
  assert.equal(fundsBalance(a.system.service),412);assert.deepEqual(a.system.service.armorStock??[],[]);
});

test("a hook that strips installation fields reports uncertain state instead of claiming the stock is safe",async()=>{
  for(const strip of [["system.armor.front.max","system.armor.front.value"],["system.service.minutes"],["system.service.armorStock"]]) {
    resetGameplay();
    const {a,payload}=await builtCar();
    interceptUpdates(a,"apply","apply",{strip});
    const report=await command("purchaseArmor",a,payload);
    assert.match(report,/Installation state is uncertain: The armor installation was only partly saved/);assert.doesNotMatch(report,/stays in stock/);
  }
});

test("pending stock that no longer fits blocks quotes and purchases before any charge",async()=>{
  const {a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);
  a.system.design.armorType="fireproof";
  assert.throws(()=>armorPurchaseRequest(a,payload),/must match the vehicle's installed armor material/);
  const funds=fundsBalance(a.system.service),log=a.system.service.log.length;
  await assert.rejects(command("purchaseArmor",a,{...payload,layer:"metal",points:1}),/must match the vehicle's installed armor material/);
  assert.equal(fundsBalance(a.system.service),funds);assert.equal(a.system.service.log.length,log);assert.equal(a.system.service.armorStock.length,1);
});

test("installation writes only its own fields, so a funds change during the roll is kept",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stockId=a.system.service.armorStock[0].stockId;
  // Another writer adds a ledger entry while the installation rolls.
  globalThis.Roll=class extends globalThis.Roll{async evaluate(){a.system.service.ledger={...a.system.service.ledger,gift:{delta:100,kind:"adjustment",label:"",at:0}};return super.evaluate();}};
  await command("installArmor",a,{stock:stockId,person:p.id,tools:"basic"});
  assert.equal(fundsBalance(a.system.service),512);assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.armorStock[0].remainingPoints,2);
});

test("stock changed during the roll is re-checked and nothing is saved",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stockId=a.system.service.armorStock[0].stockId,minutes=a.system.service.minutes;
  globalThis.Roll=class extends globalThis.Roll{async evaluate(){a.system.service.armorStock[0].note="edited";return super.evaluate();}};
  await assert.rejects(command("installArmor",a,{stock:stockId,person:p.id,tools:"basic"}),/changed during the installation roll, so this attempt saved nothing/);
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.armor.front.max,20);
  globalThis.Roll=class extends globalThis.Roll{async evaluate(){a.system.design.armorType="fireproof";return super.evaluate();}};
  await assert.rejects(command("installArmor",a,{stock:stockId,person:p.id,tools:"basic"}),/must match the vehicle's installed armor material/);
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.armor.front.max,20);
});

test("a wrapper that edits the submitted update in place cannot hide an uncharged purchase",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,{mutate:update=>{for(const key of Object.keys(update))if(key.startsWith("system.service.ledger."))delete update[key];return update;}});
  await assert.rejects(command("purchaseArmor",a,payload),error=>/only partly saved/.test(error.message)&&/service\.armorStock/.test(error.message));
  assert.equal(fundsBalance(a.system.service),500);
  resetGameplay();
  const second=await builtCar();
  interceptUpdates(second.a,{mutate:update=>{update["system.service.armorStock"].length=0;return update;}});
  await assert.rejects(command("purchaseArmor",second.a,second.payload),/only partly saved/);
  assert.deepEqual(second.a.system.service.armorStock,[]);
});

test("a wrapper that edits the submitted installation update in place is reported as uncertain",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,"apply","apply",{mutate:update=>{delete update["system.armor.front.max"];delete update["system.armor.front.value"];return update;}});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installation state is uncertain/);assert.doesNotMatch(report,/stays in stock/);
});

test("stock removed or changed during the automatic installation roll is not reported as still in stock",async()=>{
  const {a,payload}=await builtCar();
  globalThis.Roll=class extends globalThis.Roll{async evaluate(){a.system.service.armorStock=[];return super.evaluate();}};
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installation was not completed/);assert.match(report,/no longer on the vehicle/);assert.doesNotMatch(report,/stays in stock/);
  resetGameplay();
  const second=await builtCar();
  globalThis.Roll=class extends globalThis.Roll{async evaluate(){second.a.system.service.armorStock[0].remainingPoints=1;return super.evaluate();}};
  const changed=await command("purchaseArmor",second.a,second.payload);
  assert.match(changed,/stock entry has changed since it was read/);assert.doesNotMatch(changed,/stays in stock/);
});

test("a save that applies every field and then reports an error is treated as saved",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,{after:"Late notification failure."});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Every change was saved, but the save then reported an error \(Late notification failure\.\)/);
  assert.match(report,/Installed 3 plastic armor points/);assert.equal(fundsBalance(a.system.service),412);
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});

test("a failed build retried after an armor change records the armor actually built",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);game.actors.push(p,a);
  // The original-records write succeeds; the initialization write is cancelled.
  interceptUpdates(a,undefined,"cancel");
  await assert.rejects(command("build",a),/The vehicle build was not saved/);
  assert.notEqual(a.system.initialized,true);
  a.system.armor.front.max=30;a.system.armor.front.value=30;
  await command("build",a);
  assert.equal(a.system.initialized,true);
  assert.deepEqual(a.system.originalArmor.facings.front,{plastic:30,metal:0},"not the failed attempt's 20 points");
});

test("paid armor stock needs a matching body and a unique stock id",async()=>{
  const {a,payload}=await builtCar();
  const entry={stockId:"s1",facing:"front",layer:"plastic",totalPoints:2,remainingPoints:2,armorType:"plastic",body:a.system.design.body};
  a.system.service.armorStock=[{...entry,body:""}];
  await assert.rejects(command("purchaseArmor",a,payload),/does not match the vehicle body/);
  a.system.service.armorStock=[entry,{...entry}];
  await assert.rejects(command("purchaseArmor",a,payload),/missing or repeated stock id/);
  a.system.service.armorStock=[{...entry,stockId:""}];
  await assert.rejects(command("installArmor",a,{stock:"",person:payload.person,tools:"basic"}),/missing or repeated stock id|not on the vehicle/);
  assert.equal(fundsBalance(a.system.service),500,"nothing was charged");
});

test("a weapon purchase pays through the ledger and a cancelled write charges nothing",async()=>{
  const {p,a}=await builtCar({funds:5000});
  const order={preset:"gun",mount:"front",person:p.id,tools:"basic"};
  interceptUpdates(a,"cancel");
  await assert.rejects(command("purchaseWeapon",a,order),/was not saved, so nothing was charged/);
  assert.equal(fundsBalance(a.system.service),5000);assert.equal(a.system.service.salvaged.length,0);
  await command("purchaseWeapon",a,order);
  const ledger=Object.values(a.system.service.ledger??{});
  assert.equal(ledger.length,1);assert.equal(ledger[0].kind,"purchase");assert.equal(ledger[0].delta,-1600);assert.equal(fundsBalance(a.system.service),3400);
});

test("a rebuild whose save is rejected or cancelled is reported, even when the original profile is already recorded",async()=>{
  for(const behaviour of ["throw","cancel"]) {
    resetGameplay();
    const {a}=await builtCar();
    const topSpeed=a.system.topSpeed;a.system.design.plant="car2";
    interceptUpdates(a,undefined,behaviour);
    await assert.rejects(command("build",a),behaviour==="throw"?/Database write failed/:/The vehicle build was not saved/);
    assert.equal(a.system.topSpeed,topSpeed,"the old performance stays");
  }
});

test("a hook editing the submitted build in place can't record a different original armor profile",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);game.actors.push(p,a);
  interceptUpdates(a,undefined,{mutate:update=>{if(update["system.originalArmor"])update["system.originalArmor"].facings.front.plastic=99;return update;}});
  await assert.rejects(command("build",a),/The vehicle build was not saved; the vehicle was left uninitialized, so build it again\./);
  assert.equal(a.system.initialized,false);
  await command("build",a);
  assert.equal(a.system.originalArmor.facings.front.plastic,20,"the retry records the armor actually built");
});

test("a partial weapon purchase points the GM at the parts inventory, and stock with a foreign batch size is refused",async()=>{
  const {p,a,payload}=await builtCar({funds:5000});
  interceptUpdates(a,{strip:["system.service.salvaged"]});
  await assert.rejects(command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"}),error=>/only partly saved/.test(error.message)&&/purchased parts inventory/.test(error.message)&&!/armor stock/.test(error.message));
  resetGameplay();
  const second=await builtCar();
  second.a.system.service.armorStock=[{stockId:"s1",facing:"front",layer:"plastic",totalPoints:2,remainingPoints:2,armorType:"plastic",body:second.a.system.design.body,batchSize:10}];
  await assert.rejects(command("purchaseArmor",second.a,second.payload),/records a different installation batch/);
  second.a.system.service.armorStock=[{stockId:"s1",facing:"front",layer:"plastic",totalPoints:2,remainingPoints:5,armorType:"plastic",body:second.a.system.design.body}];
  await assert.rejects(command("purchaseArmor",second.a,second.payload),/Remaining paid armor stock/);
  assert.equal(fundsBalance(second.a.system.service),500);
});

test("a legacy profile a hook altered on a refused save is marked unrecorded, on rebuild and at encounter start",async()=>{
  const corrupt=update=>{const profile=update["system.originalArmor"];if(profile)profile.facings.front.plastic=99;return update;};
  // Rebuild: the recorded profile is resubmitted and altered by a hook.
  const {a}=await builtCar();
  interceptUpdates(a,undefined,{mutate:corrupt});
  await assert.rejects(command("build",a),/was not saved\. The stored original armor profile differed from the one intended, so it was marked unrecorded\./);
  assert.equal(a.system.originalArmor.recorded,false);
  // Encounter start: the legacy snapshot is altered by a hook.
  const update=a.update;a.update=async function(changes){return update.call(this,corrupt(changes));};
  try{await assert.rejects(command("start"),/original armor profile was not saved\. The stored original armor profile differed/);}finally{a.update=update;}
  assert.equal(a.system.originalArmor.recorded,false);
  // A later purchase records a fresh legacy snapshot and prices from it.
  const {p}=await builtCar();
  const report=await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  assert.match(report,/\$88, including \$8 retrofit/);assert.equal(a.system.originalArmor.facings.front.plastic,20);
});

test("a weapon purchase whose installation throws keeps the receipt and the paid part",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  // The installation roll fails after the payment is saved.
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  const report=await command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"}).catch(error=>error.message);
  globalThis.Roll=BaseRoll;
  assert.match(report,/^Purchased .*\$1600.*Installation was not completed: Dice server unavailable\. The part stays in the parts inventory/);
  assert.equal(fundsBalance(a.system.service),3400);assert.equal(a.system.service.salvaged.length,1);
});

test("a purchase never rewrites a recorded original armor profile, and distrusts one a hook corrupts",async()=>{
  // Recorded: the payment write gains a corrupted profile field from a hook.
  const {a,payload}=await builtCar({mechanic:0});
  interceptUpdates(a,{mutate:update=>({...update,"system.originalArmor.facings.front.plastic":99})});
  assert.match(await command("purchaseArmor",a,payload),/\$88, .*so it was marked unrecorded\./);
  assert.equal(a.system.originalArmor.recorded,false);assert.equal(fundsBalance(a.system.service),412);
  // Legacy: the snapshot saved with the purchase is corrupted by a hook.
  interceptUpdates(a,{mutate:update=>{update["system.originalArmor"].facings.front.plastic=99;return update;}});
  await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*originalArmor.*so it was marked unrecorded\.$/s);
  assert.equal(a.system.originalArmor.recorded,false);
});

for(const [how,fail,message] of [["fails",async()=>{throw new Error("Item creation failed.");},/Item creation failed; the vehicle was left uninitialized, so build it again\./],["is cancelled",async()=>[],/power unit was not created \(its creation was cancelled\); the vehicle was left uninitialized/]])test(`a first build whose power unit creation ${how} is left uninitialized, and a retry records the armor then built`,async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);game.actors.push(p,a);
  const create=a.createEmbeddedDocuments;a.createEmbeddedDocuments=fail;
  try{await assert.rejects(command("build",a),message);}finally{a.createEmbeddedDocuments=create;}
  assert.notEqual(a.system.initialized,true);
  a.system.armor.front.max=30;a.system.armor.front.value=30;
  await command("build",a);
  assert.equal(a.system.initialized,true);assert.deepEqual(a.system.originalArmor.facings.front,{plastic:30,metal:0});
  assert.equal(a.items.filter(item=>item.system.kind==="plant").length,1);
});

test("a hook that alters the payment's ledger label or timestamp is reported as a partial save",async()=>{
  for(const alter of [entry=>{entry.label="Edited";},entry=>{entry.at=0;},entry=>{entry.at+=1;}]) {
    const {a,payload}=await builtCar({mechanic:0});
    interceptUpdates(a,{mutate:update=>{for(const [key,value] of Object.entries(update))if(key.startsWith("system.service.ledger."))alter(value);return update;}});
    await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*funds ledger entry/s);
  }
});

test("armor installation with a partial portable shop searches for the part before rolling",async()=>{
  const BaseRoll=globalThis.Roll;
  for(const [die,tools,report] of [[3,"portable",/1d100 3 against 25: part found, \+1/],[90,"improvised",/1d100 90 against 25: part missing, carried tools used/]]) {
    const {a,payload}=await builtCar();
    await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.portableShopCase)]);
    globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d100")this.total=die;return this;}};
    try{assert.match(await command("purchaseArmor",a,{...payload,tools:"portable"}),report);}finally{globalThis.Roll=BaseRoll;}
    const entry=a.system.service.log.at(-1);
    assert.equal(entry.tools,tools);assert.deepEqual([entry.portableShop.die,entry.portableShop.available],[die,die===3]);
  }
});

test("a rebuild whose power unit update is cancelled is not reported as complete",async()=>{
  const {a}=await builtCar(),plant=a.items.find(item=>item.system.kind==="plant");
  plant.system.durability.max=1;plant.update=async()=>undefined;
  await assert.rejects(command("build",a),/power unit's durability was not saved/);
});

// Paid stock is usable only as its records show: its payment in the ledger, and its installations in the log.
test("stock whose payment or installation a hook stripped can't be installed again",async()=>{
  const unpaid=await builtCar();
  interceptUpdates(unpaid.a,{mutate:update=>Object.fromEntries(Object.entries(update).filter(([key])=>!key.startsWith("system.service.ledger.")))});
  await assert.rejects(command("purchaseArmor",unpaid.a,unpaid.payload),/only partly saved/);
  await assert.rejects(command("installArmor",unpaid.a,{stock:unpaid.a.system.service.armorStock[0].stockId,person:unpaid.p.id,tools:"basic"}),/no matching payment in the funds ledger/);
  assert.equal(unpaid.a.system.armor.front.max,20);
  resetGameplay();
  const {p,a,payload}=await builtCar();
  interceptUpdates(a,"apply","apply",{strip:["system.service.armorStock"]});
  assert.match(await command("purchaseArmor",a,payload),/Installation state is uncertain/);
  await assert.rejects(command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"}),/does not match its installation log/);
  assert.equal(a.system.armor.front.max,23,"no armor beyond the installed batch");
});

test("a purchased part moved to another vehicle keeps its payment proof and installs there",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  await command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"}).catch(error=>error.message);
  globalThis.Roll=BaseRoll;
  const id=a.system.service.salvaged[0].inventoryId;
  await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  await command("service",b,{operation:"installPart",target:`stock:${id}`,person:p.id,tools:"basic"});
  assert.equal(b.items.filter(item=>item.type==="weapon").length,1);assert.equal(b.system.service.salvaged.length,0);
});

test("paid stock that repeats a payment or changes its size is refused",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);
  const [entry]=a.system.service.armorStock;
  a.system.service.armorStock=[entry,{...entry,stockId:"copy"}];
  await assert.rejects(command("installArmor",a,{stock:entry.stockId,person:p.id,tools:"basic"}),/name the same payment/);
  a.system.service.armorStock=[{...entry,totalPoints:8,remainingPoints:8}];
  await assert.rejects(command("installArmor",a,{stock:entry.stockId,person:p.id,tools:"basic"}),/payment/);
  assert.equal(a.system.armor.front.max,20);
});

test("an installation whose stock and log a hook both stripped can't be repeated",async()=>{
  const {p,a,payload}=await builtCar();
  interceptUpdates(a,"apply","apply",{strip:["system.service.armorStock","system.service.log"]});
  await command("purchaseArmor",a,payload).catch(error=>error.message);
  await assert.rejects(command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"}),/installing mark/);
  assert.ok(a.system.armor.front.max<=23,"no armor beyond the installed batch");
});

test("a first build whose existing power unit update is cancelled leaves the vehicle uninitialized",async()=>{
  const {a}=await builtCar(),plant=a.items.find(item=>item.system.kind==="plant");
  a.system.initialized=false;plant.system.durability.max=1;plant.update=async()=>undefined;
  await assert.rejects(command("build",a),/power unit's durability was not saved.*left uninitialized/);
  assert.equal(a.system.initialized,false);
});

test("service work saved while the installing mark is written is kept, and a design change then installs nothing",async()=>{
  const {p,a,payload}=await builtCar();
  interceptUpdates(a,"apply",{before:async()=>{a.system.service.minutes+=30;a.system.service.log=[...a.system.service.log,{operation:"repair",target:"Other work",minutes:30}];}});
  assert.match(await command("purchaseArmor",a,payload),/Installed 3 plastic armor points/);
  assert.equal(a.system.service.minutes,60,"30 from the other work, 30 from this one");assert.ok(a.system.service.log.some(entry=>entry.target==="Other work"));
  resetGameplay();
  const second=await builtCar();
  interceptUpdates(second.a,"apply",{before:async()=>{second.a.system.design.body="subcompact";}});
  assert.match(await command("purchaseArmor",second.a,second.payload),/changed while the installation began/);
  assert.equal(second.a.system.armor.front.max,20);assert.equal(second.a.system.service.armorStock[0].installing,undefined,"the mark is cleared");
});

test("a fully installed batch restored under another stock id can't install again",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,{...payload,points:3});
  const [entry]=a.system.service.armorStock;p.system.mechanic=3;
  await command("installArmor",a,{stock:entry.stockId,person:p.id,tools:"basic"});
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.armorStock.length,0);
  a.system.service.armorStock=[{...entry,stockId:"restored"}];
  await assert.rejects(command("installArmor",a,{stock:"restored",person:p.id,tools:"basic"}),/does not match its installation log/);
  assert.equal(a.system.armor.front.max,23);
});

test("a first build whose new power unit a hook altered is left uninitialized",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p),create=a.createEmbeddedDocuments;game.actors.push(p,a);
  a.createEmbeddedDocuments=async(type,items)=>{a.createEmbeddedDocuments=create;return create.call(a,type,items.map(item=>({...item,system:{...item.system,durability:{value:1,max:1}}})));};
  await assert.rejects(command("build",a),/power unit was created with other durability.*left uninitialized/);
  assert.equal(a.system.initialized,false);
});

test("a wrapper editing the submitted power unit in place can't hide other durability",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p),create=a.createEmbeddedDocuments;game.actors.push(p,a);
  a.createEmbeddedDocuments=async(type,items)=>{a.createEmbeddedDocuments=create;for(const item of items)item.system.durability={value:1,max:1};return create.call(a,type,items);};
  await assert.rejects(command("build",a),/power unit was created with other durability.*left uninitialized/);
});

test("the sheet's armor quote refuses an order the design can't carry with the armor already in stock",async()=>{
  const {a}=await builtCar();
  assert.throws(()=>armorPurchaseRequest(a,{facing:"front",layer:"metal",points:100},undefined,armor=>({valid:false,errors:["Too heavy for the chassis."]})),/Too heavy for the chassis/);
  assert.doesNotThrow(()=>armorPurchaseRequest(a,{facing:"front",layer:"plastic",points:1},undefined,()=>({valid:true,errors:[]})));
});

test("an installation command resolved again under the same message is refused",async()=>{
  const {p,a}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  p.system.mechanic=3;
  const stock=a.system.service.armorStock[0].stockId,run=()=>withFundsScope("install-message",()=>execute({action:"installArmor",actorUuid:a.uuid,payload:{stock,person:p.id,tools:"basic"}},gm));
  await run();
  assert.equal(a.system.armor.front.max,23);const minutes=a.system.service.minutes;
  await assert.rejects(run(),/already resolved/);
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.minutes,minutes);
});

// A part installed as an item saves its attempt and the item's id on its entry first, then creates the item with that id:
// every retry finds the item it created, resumes the same attempt without rolling, and never installs twice.
const order=p=>({preset:"gun",mount:"front",person:p.id,tools:"basic"});
const weapons=actor=>actor.items.filter(item=>item.type==="weapon").length;
const noRoll=()=>{const BaseRoll=globalThis.Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("rolled again");}};return ()=>{globalThis.Roll=BaseRoll;};};
const installAgain=(a,p)=>command("service",a,{operation:"installPart",target:`stock:${a.system.service.salvaged[0].inventoryId}`,person:p.id,tools:"basic"});

test("a creation that is cancelled, throws first or throws after saving is resolved by the item's id, once",async()=>{
  for(const behaviour of ["cancel","throw-before","throw-after","drop-flags"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
    a.createEmbeddedDocuments=async(type,items,options)=>{
      a.createEmbeddedDocuments=create;
      if(behaviour==="cancel")return [];
      if(behaviour==="throw-before")throw new Error("Creation failed.");
      if(behaviour==="drop-flags")return create.call(a,type,items.map(item=>({...item,flags:{}})),options);
      await create.call(a,type,items,options);throw new Error("Creation reported an error.");
    };
    const report=await command("purchaseWeapon",a,order(p));
    if(behaviour==="cancel"||behaviour==="throw-before") {
      assert.match(report,/installed item was not created.*install it again to finish without another roll/,behaviour);
      assert.equal(weapons(a),0);assert.equal(a.system.service.salvaged[0].installing.log.success,true);
      const restore=noRoll();
      try{assert.match(await installAgain(a,p),/succeeded \(resumed from its saved attempt\)/);}finally{restore();}
    } else assert.match(report,/Installed|succeeded/,behaviour);
    assert.equal(weapons(a),1,behaviour);assert.equal(a.system.service.salvaged.length,0,behaviour);assert.equal(fundsBalance(a.system.service),3400,`${behaviour}: charged once`);
    assert.equal(a.system.service.log.filter(entry=>entry.operation==="installPart").length,1,behaviour);
  }
});

test("an installed part whose service record was not saved resumes on retry without a second item, and can't be moved meanwhile",async()=>{
  for(const failure of ["throw",{mutate:update=>Object.fromEntries(Object.entries(update).filter(([key])=>!key.startsWith("system.service.")||key.startsWith("system.service.ledger")))}]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);
    interceptUpdates(a,"apply","apply",failure);
    assert.match(await command("purchaseWeapon",a,order(p)),/The part was installed, but a later step failed/);
    assert.equal(weapons(a),1);
    await assert.rejects(command("service",a,{operation:"transferStock",target:`stock:${a.system.service.salvaged[0].inventoryId}`,destinationUuid:b.uuid}),/installation is saved on this vehicle/);
    const restore=noRoll();
    try{await installAgain(a,p);}catch(error){if(failure!=="throw")throw error;}finally{restore();}
    if(failure!=="throw")assert.equal(a.system.service.salvaged.length,0);
    assert.equal(weapons(a),1,"never a second item");
  }
});

test("a legacy parts entry gets a lasting id when its installation begins, so a retry after a cancelled record can't install a copy",async()=>{
  const {p,a}=await builtCar({funds:5000}),part=structuredClone(PRESETS.gun);part.system.mount="front";part.system.location="equipment";
  a.system.service.salvaged=[part];
  interceptUpdates(a,"apply","cancel");
  await assert.rejects(command("service",a,{operation:"installPart",target:"stock:legacy-0",person:p.id,tools:"basic"}),/service record was only partly saved/);
  assert.equal(weapons(a),1);const [entry]=a.system.service.salvaged;assert.match(entry.inventoryId,/-part$/);assert.ok(entry.installing);
  const restore=noRoll();
  try{await installAgain(a,p);}finally{restore();}
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,0);
});

test("service work saved during the installation roll is kept, not overwritten by the record read before it",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  const stockBefore=structuredClone(a.system.service.armorStock);
  const part=structuredClone(PRESETS.gun);part.system.mount="front";part.system.location="equipment";part.inventoryId="spare";
  a.system.service.salvaged=[part];
  // Another armor installation lands while this roll is made.
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;a.system.service.armorStock=[];a.system.service.log=[...a.system.service.log,{operation:"installArmor",target:"other"}];}return super.evaluate();}};
  try{await command("service",a,{operation:"installPart",target:"stock:spare",person:p.id,tools:"basic"});}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(a.system.service.armorStock,[],"the consumed stock is not restored");assert.notDeepEqual(stockBefore,[]);
  assert.ok(a.system.service.log.some(entry=>entry.target==="other"));
});

test("a wrapper that removes this attempt from the submitted service log in place is not reported as done",async()=>{
  const {p,a}=await builtCar({funds:5000});
  interceptUpdates(a,"apply","apply",{mutate:update=>{update["system.service.log"].pop();return update;}});
  assert.match(await command("purchaseWeapon",a,order(p)),/service record was only partly saved/);
});

test("a legacy part moved to another vehicle gets a lasting id and installs there, and the source keeps no synthetic ids",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);await command("build",b);
  const part=()=>{const data=structuredClone(PRESETS.gun);data.system.mount="front";data.system.location="equipment";return data;};
  a.system.service.salvaged=[part(),part()];
  await command("service",a,{operation:"transferStock",target:"stock:legacy-0",destinationUuid:b.uuid});
  assert.equal(a.system.service.salvaged.length,1);assert.equal(a.system.service.salvaged[0].inventoryId,undefined);
  const [moved]=b.system.service.salvaged;assert.match(moved.inventoryId,/-part$/);
  await command("service",b,{operation:"installPart",target:`stock:${moved.inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(weapons(b),1);assert.equal(b.system.service.salvaged.length,0);
});

test("a release write that saved the log but kept the entry finishes on retry without a second log entry or minutes",async()=>{
  const {p,a}=await builtCar({funds:5000});
  interceptUpdates(a,"apply","apply",{strip:["system.service.salvaged"]});
  assert.match(await command("purchaseWeapon",a,order(p)),/later step failed.*parts inventory entry was not released/);
  const minutes=a.system.service.minutes,logs=a.system.service.log.filter(entry=>entry.operation==="installPart").length;
  assert.equal(logs,1);
  const restore=noRoll();
  try{await installAgain(a,p);}finally{restore();}
  assert.equal(a.system.service.salvaged.length,0);assert.equal(weapons(a),1);
  assert.equal(a.system.service.minutes,minutes,"minutes not added twice");
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="installPart").length,1,"one log entry");
  resetGameplay();
  // Minutes dropped alone: named for the GM, nothing repeated.
  const second=await builtCar({funds:5000});
  interceptUpdates(second.a,"apply","apply",{strip:["system.service.minutes"]});
  assert.match(await command("purchaseWeapon",second.a,order(second.p)),/service minutes were not added; add them by hand/);
});

test("a parts entry changed during the installation roll is not installed from its earlier check",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  const part=structuredClone(PRESETS.gun);part.system.mount="front";part.system.location="equipment";part.inventoryId="spare";
  a.system.service.salvaged=[part];
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;a.system.service.salvaged=[{...a.system.service.salvaged[0],system:{...a.system.service.salvaged[0].system,durability:{value:0,max:3}}}];}return super.evaluate();}};
  try{await assert.rejects(command("service",a,{operation:"installPart",target:"stock:spare",person:p.id,tools:"basic"}),/changed during the installation; nothing was installed/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(weapons(a),0);
});

test("a saved installation whose item exists finishes its record instead of being refused as a duplicate",async()=>{
  for(const kind of ["wheelguard","weapon"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000});
    let part=structuredClone(PRESETS.gun);
    if(kind==="wheelguard"){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});part=guard.toObject();delete part._id;a.items.splice(a.items.indexOf(guard),1);}
    if(kind==="weapon"){part.system.mount="front";part.system.location="equipment";}
    part.inventoryId="spare";a.system.service.salvaged=[part];
    interceptUpdates(a,"apply","cancel");
    await assert.rejects(command("service",a,{operation:"installPart",target:"stock:spare",person:p.id,tools:"basic"}),/only partly saved/,kind);
    const items=a.items.length,restore=noRoll();
    try{assert.match(await installAgain(a,p),/resumed from its saved attempt/,kind);}finally{restore();}
    assert.equal(a.items.length,items,kind);assert.equal(a.system.service.salvaged.length,0,kind);
  }
});

test("a stored part with a persisted legacy-prefixed id installs by that id",async()=>{
  const {p,a}=await builtCar({funds:5000}),part=structuredClone(PRESETS.gun);
  part.system.mount="front";part.system.location="equipment";part.inventoryId="legacy-0";a.system.service.salvaged=[part];
  await command("service",a,{operation:"installPart",target:"stock:legacy-0",person:p.id,tools:"basic"});
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,0);
});
