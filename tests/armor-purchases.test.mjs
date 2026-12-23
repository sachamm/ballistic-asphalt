// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,owner,gm} from "./support/gameplay-fixture.mjs";
import {withFundsScope} from "../module/services/funds.mjs";
import {armorPurchaseRequest,confirmedUpdate} from "../module/services/purchases.mjs";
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

test("paid armor stock with a foreign batch size or more points left than bought is refused",async()=>{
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

test("a purchase writes a recorded original armor profile back unchanged, and halts and distrusts one a hook corrupts",async()=>{
  // Recorded: the payment write's profile is corrupted by a hook; the purchase is paid but halts.
  const {a,payload}=await builtCar({mechanic:0});
  interceptUpdates(a,{mutate:update=>({...update,"system.originalArmor":{...update["system.originalArmor"],facings:{...update["system.originalArmor"].facings,front:{plastic:99,metal:0}}}})});
  await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*originalArmor.*so it was marked unrecorded\./s);
  assert.equal(a.system.originalArmor.recorded,false);assert.equal(fundsBalance(a.system.service),412);
  // Legacy: the snapshot saved with the purchase is corrupted by a hook.
  interceptUpdates(a,{mutate:update=>{update["system.originalArmor"].facings.front.plastic=99;return update;}});
  await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*originalArmor.*so it was marked unrecorded\.$/s);
  assert.equal(a.system.originalArmor.recorded,false);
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

test("a first build whose new power unit a hook altered is left uninitialized, and a retry builds a whole new one",async()=>{
  const alterations={durability:system=>({...system,durability:{value:1,max:1}}),placement:system=>({...system,location:"rearPlant"}),kind:system=>({...system,kind:"extinguisher"})};
  for(const [name,alter] of Object.entries(alterations))for(const removable of [true,false]) {
    resetGameplay();
    const p=driver("Mechanic"),a=vehicle("Car",p),create=a.createEmbeddedDocuments,remove=a.deleteEmbeddedDocuments;game.actors.push(p,a);
    a.createEmbeddedDocuments=async(type,items)=>{a.createEmbeddedDocuments=create;return create.call(a,type,items.map(item=>({...item,system:alter(item.system)})));};
    if(!removable)a.deleteEmbeddedDocuments=async()=>{a.deleteEmbeddedDocuments=remove;};
    await assert.rejects(command("build",a),removable?/created with other system than the build gives it; it was removed; the vehicle was left uninitialized/:/created with other system than the build gives it; it could not be removed, and building again removes it first; the vehicle was left uninitialized/,name);
    const left=a.items.filter(item=>item.name==="Power unit");
    assert.equal(a.system.initialized,false,name);assert.equal(left.length,removable?0:1,name);
    if(!removable)assert.deepEqual(a.flags["ballistic-asphalt"].rejectedItems,[left[0].id],name);
    // The retry is a first build again: the altered unit is replaced, never kept with its durability or placement.
    await command("build",a);
    const plants=a.items.filter(item=>item.system.kind==="plant");
    assert.equal(plants.length,1,name);assert.equal(a.items.filter(item=>item.name==="Power unit").length,1,name);assert.equal(plants[0].system.location,"frontPlant",name);
    assert.ok(plants[0].system.durability.max>1,name);assert.equal(plants[0].system.durability.value,plants[0].system.durability.max,name);
    assert.equal(a.system.initialized,true,name);assert.equal(a.flags["ballistic-asphalt"].firstBuildPlant,false,name);
  }
});

test("a wrapper editing the submitted power unit in place can't hide other durability",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p),create=a.createEmbeddedDocuments;game.actors.push(p,a);
  a.createEmbeddedDocuments=async(type,items)=>{a.createEmbeddedDocuments=create;for(const item of items)item.system.durability={value:1,max:1};return create.call(a,type,items);};
  await assert.rejects(command("build",a),/power unit was created with other system.*left uninitialized/);
});

test("the sheet's armor quote refuses an order the design can't carry with the armor already in stock",async()=>{
  const {a}=await builtCar();
  assert.throws(()=>armorPurchaseRequest(a,{facing:"front",layer:"metal",points:100},undefined,armor=>({valid:false,errors:["Too heavy for the chassis."]})),/Too heavy for the chassis/);
  assert.doesNotThrow(()=>armorPurchaseRequest(a,{facing:"front",layer:"plastic",points:1},undefined,()=>({valid:true,errors:[]})));
});

test("an order that fits alone but not with the armor already in stock is refused before payment",async()=>{
  const {p,a}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:8,person:p.id,tools:"basic"});
  assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.armorStock[0].remainingPoints,8);
  // A design that carries at most 30 front points: 20 fitted plus 5 fits, plus the 8 in stock does not.
  const capacity=armor=>armor.front.max<=30?{valid:true,errors:[]}:{valid:false,errors:["Over the front armor capacity."]};
  assert.doesNotThrow(()=>armorPurchaseRequest(a,{facing:"front",layer:"plastic",points:5},[],capacity));
  assert.throws(()=>armorPurchaseRequest(a,{facing:"front",layer:"plastic",points:5},undefined,capacity),/Over the front armor capacity/);
  assert.doesNotThrow(()=>armorPurchaseRequest(a,{facing:"front",layer:"plastic",points:2},undefined,capacity));
});

test("paid armor is never fitted while the original profile is distrusted, even by a mechanic who succeeds",async()=>{
  const {p,a,payload}=await builtCar();
  // The payment write gains a corrupted profile field, so the profile is distrusted and the chained installation stops.
  interceptUpdates(a,{mutate:update=>({...update,"system.originalArmor.facings.front.plastic":99})});
  await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*originalArmor.*marked unrecorded\./s);
  assert.equal(a.system.originalArmor.recorded,false);assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.armorStock[0].remainingPoints,5);
  const install=()=>command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"});
  await assert.rejects(install(),/original armor profile is not recorded/);
  assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.minutes,0);
  // Recorded again from the armor as it is (20 points), then fitted: the waiver baseline never takes in paid points.
  await command("build",a);
  assert.equal(a.system.originalArmor.recorded,true);assert.equal(a.system.originalArmor.facings.front.plastic,20);
  assert.match(await install(),/Installed 3 plastic armor points/);
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.originalArmor.facings.front.plastic,20);
});

test("a corrupted profile whose distrust write is also cancelled still halts the purchase before any installation",async()=>{
  const {a,payload}=await builtCar();
  interceptUpdates(a,{mutate:update=>({...update,"system.originalArmor":{...update["system.originalArmor"],facings:{...update["system.originalArmor"].facings,front:{plastic:99,metal:0}}}})},"cancel");
  await assert.rejects(command("purchaseArmor",a,payload),/only partly saved.*could not be marked unrecorded; check it before buying armor\./s);
  assert.equal(a.system.armor.front.max,20);assert.equal(a.system.service.minutes,0);assert.equal(a.system.service.armorStock[0].remainingPoints,5);
});

test("an installation commit whose original profile a hook alters halts as a partial save, with the profile kept in its log entry",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const before=structuredClone(a.system.originalArmor);
  // Installation writes: the installing mark, then the commit, whose profile loses its recorded flag.
  interceptUpdates(a,"apply",{mutate:update=>({...update,"system.originalArmor":{...update["system.originalArmor"],recorded:false}})});
  await assert.rejects(command("installArmor",a,{stock:a.system.service.armorStock[0].stockId,person:p.id,tools:"basic"}),/only partly saved.*originalArmor/s);
  assert.deepEqual(a.system.service.log.at(-1).originalArmor,JSON.parse(JSON.stringify(before)));
});

test("a purchase and its installation succeed inside one command scope, and a replay of that command is refused",async()=>{
  const {a,payload}=await builtCar(),run=()=>withFundsScope("buy-and-fit",()=>execute({action:"purchaseArmor",actorUuid:a.uuid,payload},gm));
  assert.match(await run(),/Installed 3 plastic armor points/);
  assert.equal(a.system.armor.front.max,23);const funds=fundsBalance(a.system.service),minutes=a.system.service.minutes;
  await assert.rejects(run(),/already resolved/);
  assert.equal(a.system.armor.front.max,23);assert.equal(fundsBalance(a.system.service),funds);assert.equal(a.system.service.minutes,minutes);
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

test("an armor installation whose mechanic's skill changes during the roll saves nothing",async()=>{
  const {p,a}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  p.system.mechanic=3;
  const stock=a.system.service.armorStock[0].stockId,armor=structuredClone(a.system.armor.front),BaseRoll=globalThis.Roll;
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;p.system.mechanic=0;}return super.evaluate();}};
  try{await assert.rejects(command("installArmor",a,{stock,person:p.id,tools:"basic"}),/mechanic.*changed during the installation roll/);}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(a.system.armor.front,armor);assert.equal(a.system.service.armorStock[0].installing,undefined);
});

test("an armor installation whose mechanic falls unconscious during the roll installs nothing",async()=>{
  const BaseRoll=globalThis.Roll;
  const knockOut=p=>{let once=true;globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;p.system.health.value=1;}return super.evaluate();}};};
  const second=await builtCar({mechanic:0});
  await command("purchaseArmor",second.a,{facing:"front",layer:"plastic",points:5,person:second.p.id,tools:"basic"});
  second.p.system.mechanic=3;const stock=second.a.system.service.armorStock[0].stockId,armor=structuredClone(second.a.system.armor.front);
  knockOut(second.p);
  try{await assert.rejects(command("installArmor",second.a,{stock,person:second.p.id,tools:"basic"}),/changed during the installation roll|no longer conscious/);}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(second.a.system.armor.front,armor);
});

test("an armor purchase whose mechanic is knocked out during its write installs nothing and marks nothing",async()=>{
  const third=await builtCar();
  interceptUpdates(third.a,{before:async()=>{third.p.system.health.value=1;}});
  assert.match(await command("purchaseArmor",third.a,third.payload),/Installation was not completed/);
  assert.equal(third.a.system.service.armorStock[0].installing,undefined);assert.equal(third.a.system.armor.front.max,20);
});

test("an armor installation outside a command scope writes no ledger marker, and inside one writes it",async()=>{
  const {p,a}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  p.system.mechanic=3;const stock=a.system.service.armorStock[0].stockId,count=Object.keys(a.system.service.ledger).length;
  await command("installArmor",a,{stock,person:p.id,tools:"basic"});
  assert.equal(Object.keys(a.system.service.ledger).length,count);
  await withFundsScope("install-scoped",()=>command("installArmor",a,{stock,person:p.id,tools:"basic"}));
  assert.equal(Object.keys(a.system.service.ledger).length,count+1);
});

test("a ledger entry already recorded before a refused write is not read as a partial save",async()=>{
  const {a}=await builtCar({funds:5000}),minutes=a.system.service.minutes;
  a.system.service.ledger={...a.system.service.ledger,"recorded-1":{delta:0,kind:"service-installArmor",label:"",at:1}};
  // An explicit id already recorded writes nothing: the step is unsaved, never a partial save.
  const error=await confirmedUpdate(a,{"system.service.minutes":minutes+30},{unsaved:"Unsaved.",partial:"Partial."},{txId:"recorded-1",delta:0,kind:"service-installArmor",label:""}).then(()=>null,error=>error);
  assert.match(error?.message??"",/^Unsaved\./);assert.equal(a.system.service.minutes,minutes);
});

test("an armor installation resolved during its own roll writes no installing mark or commit",async()=>{
  const BaseRoll=globalThis.Roll,inject=a=>{globalThis.Roll=class extends BaseRoll{async evaluate(){if(this.formula==="2d6")a.system.service.ledger={...a.system.service.ledger,"replayed-msg-1":{delta:0,kind:"other",label:"",at:1}};return super.evaluate();}};};
  const second=await builtCar({mechanic:0});
  await command("purchaseArmor",second.a,{facing:"front",layer:"plastic",points:5,person:second.p.id,tools:"basic"});
  second.p.system.mechanic=3;const stock=second.a.system.service.armorStock[0].stockId;
  inject(second.a);
  try{await assert.rejects(withFundsScope("replayed-msg",()=>execute({action:"installArmor",actorUuid:second.a.uuid,payload:{stock,person:second.p.id,tools:"basic"}},gm)),/already resolved/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(second.a.system.service.armorStock[0].installing,undefined);assert.equal(second.a.system.armor.front.max,20);
  await command("installArmor",second.a,{stock,person:second.p.id,tools:"basic"});assert.equal(second.a.system.armor.front.max,23);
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


test("a command whose ledger entry alone a hook stripped is still refused on replay by the id its log entry saved",async()=>{
  const {p,a}=await builtCar({mechanic:0}),dropLedger=update=>Object.fromEntries(Object.entries(update).filter(([path])=>!path.startsWith("system.service.ledger")));
  const run=(action,payload)=>withFundsScope(`${action}-message`,()=>execute({action,actorUuid:a.uuid,payload},gm));
  // The purchase: stock and log saved, its payment stripped.
  interceptUpdates(a,{mutate:dropLedger});
  await assert.rejects(run("purchaseArmor",{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"}),/only partly saved/);
  const stock=structuredClone(a.system.service.armorStock);
  await assert.rejects(run("purchaseArmor",{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"}),/already resolved/);
  assert.deepEqual(a.system.service.armorStock,stock);
  // The installation: armor, stock, minutes and log saved, its ledger marker stripped.
  resetGameplay();
  const second=await builtCar({mechanic:0});
  await command("purchaseArmor",second.a,{facing:"front",layer:"plastic",points:5,person:second.p.id,tools:"basic"});
  second.p.system.mechanic=3;const id=second.a.system.service.armorStock[0].stockId,again=()=>withFundsScope("install-message",()=>execute({action:"installArmor",actorUuid:second.a.uuid,payload:{stock:id,person:second.p.id,tools:"basic"}},gm));
  interceptUpdates(second.a,"apply",{mutate:dropLedger});
  await assert.rejects(again(),/only partly saved/);
  assert.equal(second.a.system.armor.front.max,23);const minutes=second.a.system.service.minutes;
  await assert.rejects(again(),/already resolved/);
  assert.equal(second.a.system.armor.front.max,23);assert.equal(second.a.system.service.minutes,minutes);
});
