// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,owner,gm,gmNotices} from "./support/gameplay-fixture.mjs";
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
// A purchase report and the GM notices raised meanwhile: the public report names only "the GM has the reason", the
// notice holds the installation error's own text.
async function reportAndNotice(run) {
  const notices=gmNotices(),report=await run();
  assert.match(report,/the GM has the reason/);
  return `${report} GM notice: ${notices.join(" ")}`;
}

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
  const report=await reportAndNotice(()=>command("purchaseArmor",a,payload));
  assert.match(report,/Installation was not completed \(the GM has the reason\).*GM notice:.*The armor installation was not saved/s);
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
    const report=await reportAndNotice(()=>command("purchaseArmor",a,payload));
    assert.match(report,/Installation state is uncertain \(the GM has the reason\).*GM notice:.*The armor installation was only partly saved/s);assert.doesNotMatch(report,/stays in stock/);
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
  assert.match(await reportAndNotice(()=>command("purchaseArmor",second.a,second.payload)),/changed while the installation began/);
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

// A part installed as an item saves its attempt and the item's id on its entry first, then creates the item with that id:
// every retry finds the item it created, resumes the same attempt without rolling, and never installs twice.
const order=p=>({preset:"gun",mount:"front",person:p.id,tools:"basic"});
const weapons=actor=>actor.items.filter(item=>item.type==="weapon").length;
const noRoll=()=>{const BaseRoll=globalThis.Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("rolled again");}};return ()=>{globalThis.Roll=BaseRoll;};};
const installAgain=(a,p)=>command("service",a,{operation:"installPart",target:`stock:${a.system.service.salvaged[0].inventoryId}`,person:p.id,tools:"basic"});

// Installation: a step record keyed by a token, the Item created with the token as its id, one commit.
const gunPart=id=>{const data=structuredClone(PRESETS.gun);data.system.mount="front";data.system.location="equipment";if(id)data.inventoryId=id;return data;};
const install=(a,p,target)=>command("service",a,{operation:"installPart",target,person:p.id,tools:"basic"});

const spareTire=id=>({name:"Spare tire",type:"component",...(id?{inventoryId:id}:{}),tireSpec:{tire:"resistant",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false},system:{kind:"tire",repairClass:"tire",weight:0,cost:0,spaces:0,durability:{value:5,max:9}}});
const tireOperations={
  salvageTire:{setup:()=>{},payload:{operation:"salvageTire",target:"tire:0"},writes:0},
  replaceTire:{setup:a=>{a.system.tires[0]={...a.system.tires[0],value:0,missing:true};},payload:{operation:"replaceTire",target:"tire:0"},writes:0},
  installTire:{setup:a=>{a.system.tires[0]={...a.system.tires[0],value:0,missing:true};a.system.service.salvaged=[spareTire("spare")];},payload:{operation:"installPart",target:"stock:spare",tire:0},writes:1}
};
const without=(update,prefix)=>Object.fromEntries(Object.entries(update).filter(([key])=>key!==prefix&&!key.startsWith(`${prefix}.`)));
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

test("a partial weapon purchase points the GM at the parts inventory, and stock with a foreign batch size is refused",async()=>{
  const {p,a,payload}=await builtCar({funds:5000});
  interceptUpdates(a,{strip:["system.service.salvaged"]});
  await assert.rejects(command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"}),error=>/only partly saved/.test(error.message)&&/purchased parts inventory/.test(error.message)&&!/armor stock/.test(error.message));
});

test("a weapon purchase whose installation throws keeps the receipt and the paid part",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  // The installation roll fails after the payment is saved.
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  const report=await reportAndNotice(()=>command("purchaseWeapon",a,{preset:"gun",mount:"front",person:p.id,tools:"basic"}));
  globalThis.Roll=BaseRoll;
  assert.match(report,/^Purchased .*\$1600.*Installation was not completed \(the GM has the reason\)\. The part stays in the parts inventory.*GM notice:.*Dice server unavailable/s);
  assert.doesNotMatch(report.split(" GM notice: ")[0],/Dice server/,"the public report keeps the reason out");
  assert.equal(fundsBalance(a.system.service),3400);assert.equal(a.system.service.salvaged.length,1);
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

test("a stored part with a persisted legacy-prefixed id installs by that id",async()=>{
  const {p,a}=await builtCar({funds:5000}),part=structuredClone(PRESETS.gun);
  part.system.mount="front";part.system.location="equipment";part.inventoryId="legacy-0";a.system.service.salvaged=[part];
  await command("service",a,{operation:"installPart",target:"stock:legacy-0",person:p.id,tools:"basic"});
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,0);
});

test("a creation that is cancelled or throws first keeps the saved roll, and installing again creates the token's item once",async()=>{
  for(const behaviour of ["cancel","throw"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
    a.createEmbeddedDocuments=async()=>{a.createEmbeddedDocuments=create;if(behaviour==="cancel")return [];throw new Error("Creation failed.");};
    assert.match(await reportAndNotice(()=>command("purchaseWeapon",a,order(p))),/installed item was not created.*install it again to finish without another roll/,behaviour);
    const {token}=a.system.service.salvaged[0].installation;assert.equal(weapons(a),0);
    const restore=noRoll();
    try{assert.match(await installAgain(a,p),/succeeded \(resumed from its saved roll\)/);}finally{restore();}
    assert.equal(weapons(a),1);assert.ok(a.items.get(token),"the item has the token as its id");
    assert.equal(a.system.service.salvaged.length,0);assert.equal(fundsBalance(a.system.service),3400);
    assert.equal(a.system.service.log.filter(entry=>entry.operation==="installPart").length,1);
  }
});

test("a creation that saves and then throws is found by the token's id",async()=>{
  const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
  a.createEmbeddedDocuments=async(type,items,options)=>{a.createEmbeddedDocuments=create;await create.call(a,type,items,options);throw new Error("Creation reported an error.");};
  assert.match(await command("purchaseWeapon",a,order(p)),/succeeded/);
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,0);
});

test("an item created other than planned (flags, mount, type or durability) releases no stock, now and on retry",async()=>{
  const alterations={flags:item=>({...item,flags:{}}),mount:item=>({...item,system:{...item.system,mount:"back"}}),type:item=>({...item,type:"component"}),durability:item=>({...item,system:{...item.system,durability:{value:1,max:1}}})};
  for(const [name,alter] of Object.entries(alterations)) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;a.system.service.salvaged=[gunPart("spare")];
    a.createEmbeddedDocuments=async(type,items,options)=>{a.createEmbeddedDocuments=create;return create.call(a,type,items.map(alter),options);};
    await assert.rejects(install(a,p,"stock:spare"),/installed item does not match the part.*GM checks/,name);
    assert.equal(a.system.service.salvaged.length,1,name);assert.ok(a.system.service.salvaged[0].installation,name);
    const restore=noRoll();
    try{await assert.rejects(install(a,p,"stock:spare"),/installed item does not match the part.*GM checks/,name);}finally{restore();}
    assert.equal(a.system.service.salvaged.length,1,name);assert.equal(a.items.length,a.items.filter(item=>item.id!==a.system.service.salvaged[0].installation.token).length+1,name);
  }
});

test("an item created under another id than the token is refused as ambiguous, now and on retry",async()=>{
  const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
  a.createEmbeddedDocuments=async(type,items,options)=>{a.createEmbeddedDocuments=create;return create.call(a,type,items.map(item=>({...item,_id:"elsewhere"})),options);};
  assert.match(await reportAndNotice(()=>command("purchaseWeapon",a,order(p))),/created under another id.*GM checks/);
  // The stray item is caught as a changed input or as an item under another id: either way it stops for the GM.
  await assert.rejects(installAgain(a,p),/(exists under another id|changed since this installation was rolled).*GM checks/);
  assert.equal(weapons(a),1);
});

test("a cancelled commit applies nothing, and installing again finishes once without another roll",async()=>{
  for(const kind of ["weapon","wheelguard"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000});
    let part=gunPart("spare");
    if(kind==="wheelguard"){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});part={...guard.toObject(),inventoryId:"spare"};delete part._id;a.items.splice(a.items.indexOf(guard),1);}
    a.system.service.salvaged=[part];
    interceptUpdates(a,"apply","cancel");
    await assert.rejects(install(a,p,"stock:spare"),/service record was not saved.*Install it again to finish without another roll or a second item/,kind);
    const items=a.items.length,minutes=a.system.service.minutes,restore=noRoll();
    try{assert.match(await install(a,p,"stock:spare"),/resumed from its saved roll/,kind);}finally{restore();}
    assert.equal(a.items.length,items,kind);assert.equal(a.system.service.salvaged.length,0,kind);
    assert.ok(a.system.service.minutes>minutes,kind);assert.equal(a.system.service.log.filter(entry=>entry.operation==="installPart").length,1,kind);
  }
});

test("a commit a hook saved only in part stops for the GM, and a retry never counts time or the log twice",async()=>{
  for(const strip of [["system.service.log"],["system.service.log","system.service.salvaged","flags.ballistic-asphalt.lastInstallation"]]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
    interceptUpdates(a,"apply",{strip});
    await assert.rejects(install(a,p,"stock:spare"),/only partly saved.*GM checks/,strip.join());
    const minutes=a.system.service.minutes,restore=noRoll();
    try{await assert.rejects(install(a,p,"stock:spare"),/GM checks|changed; select it again/,strip.join());}finally{restore();}
    assert.equal(a.system.service.minutes,minutes,"time is not counted twice");assert.equal(weapons(a),1);
  }
});

test("a part changed while its roll was saved, or during the roll, installs nothing",async()=>{
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
  interceptUpdates(a,{mutate:update=>{update["system.service.salvaged"][0].system.durability={value:1,max:3};return update;}});
  await assert.rejects(install(a,p,"stock:spare"),/could not begin.*GM checks/);
  assert.equal(weapons(a),0);
  resetGameplay();
  // A legacy tire removed during the roll: the entry that moves into its place is untouched.
  const second=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  second.a.system.tires[0]={...second.a.system.tires[0],value:0,missing:true};
  const tire={name:"Spare tire",type:"component",tireSpec:{tire:"resistant",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false},system:{kind:"tire",repairClass:"tire",weight:0,cost:0,spaces:0,durability:{value:5,max:9}}};
  second.a.system.service.salvaged=[tire,gunPart()];
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;second.a.system.service.salvaged=second.a.system.service.salvaged.slice(1);}return super.evaluate();}};
  try{await assert.rejects(command("service",second.a,{operation:"installPart",target:"stock:legacy-0",tire:0,person:second.p.id,tools:"basic"}),/changed during the roll; nothing was applied/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(second.a.system.service.salvaged.length,1);assert.equal(second.a.system.service.salvaged[0].name,gunPart().name);assert.equal(second.a.system.tires[0].missing,true);
});

test("a legacy entry gets a lasting id with its saved roll, and transfers leave every selector unique",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);await command("build",b);
  a.system.service.salvaged=[gunPart(),gunPart("legacy-0")];
  // Two entries answer to legacy-0: neither is guessed.
  await assert.rejects(install(a,p,"stock:legacy-0"),/answer to this selection/);
  // The destination's entry stored without an id gets a lasting id, never a positional one that collides.
  a.system.service.salvaged=[gunPart("legacy-0")];b.system.service={minutes:0,log:[],salvaged:[gunPart()],replacements:[]};
  await command("service",a,{operation:"transferStock",target:"stock:legacy-0",destinationUuid:b.uuid});
  const ids=b.system.service.salvaged.map(entry=>entry.inventoryId);
  assert.ok(ids.every(Boolean));assert.equal(new Set(ids).size,2);
  await install(b,p,`stock:${ids[1]}`);
  assert.equal(weapons(b),1);
  // A legacy entry installed directly gets its lasting id first, in its own write, before its step record.
  resetGameplay();
  const c=await builtCar({funds:5000});c.a.system.service.salvaged=[gunPart()];
  interceptUpdates(c.a,"apply","apply","cancel");
  await assert.rejects(install(c.a,c.p,"stock:legacy-0"),/not saved/);
  assert.match(c.a.system.service.salvaged[0].inventoryId,/-part$/);
  const restore=noRoll();
  try{await installAgain(c.a,c.p);}finally{restore();}
  assert.equal(weapons(c.a),1);
});

test("service work saved during the installation roll stops the installation and is kept",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
  await command("purchaseArmor",a,{facing:"front",layer:"plastic",points:5,person:p.id,tools:"basic"});
  a.system.service.salvaged=[gunPart("spare")];
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;a.system.service.armorStock=[];a.system.service.log=[...a.system.service.log,{operation:"installArmor",target:"other"}];}return super.evaluate();}};
  try{await assert.rejects(install(a,p,"stock:spare"),/changed during the roll; nothing was applied/);}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(a.system.service.armorStock,[]);assert.ok(a.system.service.log.some(entry=>entry.target==="other"));assert.equal(weapons(a),0);
});

test("every path a tire operation's commit writes, stripped alone, stops for the GM instead of succeeding",async()=>{
  for(const [name,{setup,payload,writes}] of Object.entries(tireOperations)) {
    // The planned update, seen once on a clean run inside a command scope (so the zero-cost work has a ledger entry too).
    resetGameplay();
    // A path is inert when its planned value is already stored: a strip can't be told from a save there.
    let seen=null;const inert=new Set(),first=await builtCar({funds:5000});setup(first.a);
    const stored=key=>key.split(".").reduce((value,part)=>value?.[part],first.a);
    interceptUpdates(first.a,...Array(writes).fill("apply"),{mutate:update=>{seen=Object.keys(update);for(const [key,value] of Object.entries(update))if(JSON.stringify(stored(key))===JSON.stringify(value))inert.add(key);return update;}});
    await withFundsScope(`clean-${name}`,()=>command("service",first.a,{...payload,person:first.p.id,tools:"basic"}));
    const paths=[...new Set(seen.map(key=>key.startsWith("system.service.ledger.")?"system.service.ledger":key))];
    for(const path of ["system.tires","system.service.log","system.service.minutes","system.service.ledger"])assert.ok(paths.includes(path),`${name} writes ${path}`);
    for(const path of ["system.tires","system.service.log","system.service.minutes"])assert.ok(!inert.has(path),`${name} changes ${path}`);
    if(name!=="replaceTire")assert.ok(paths.includes("system.service.salvaged"),`${name} writes its parts inventory entry`);
    if(name==="installTire")assert.ok(paths.includes("flags.ballistic-asphalt.lastInstallation"),"the tire installation writes its marker");
    for(const path of paths) {
      resetGameplay();
      const {p,a}=await builtCar({funds:5000});setup(a);
      interceptUpdates(a,...Array(writes).fill("apply"),{mutate:update=>without(update,path)});
      const run=withFundsScope(`strip-${name}-${path}`,()=>command("service",a,{...payload,person:p.id,tools:"basic"}));
      if(inert.has(path)){await run;continue;}
      await assert.rejects(run,/only partly saved.*GM checks/,`${name} without ${path}`);
    }
  }
});

test("a commit that saved only its marker, or cleared a failed roll's record without the time and log, stops for the GM",async()=>{
  // Marker only: the retry stops too, and nothing is counted twice.
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
  interceptUpdates(a,"apply",{mutate:update=>({"flags.ballistic-asphalt.lastInstallation":update["flags.ballistic-asphalt.lastInstallation"]})});
  await assert.rejects(install(a,p,"stock:spare"),/only partly saved.*GM checks/);
  const minutes=a.system.service.minutes,restore=noRoll();
  try{await assert.rejects(install(a,p,"stock:spare"),/marker is saved.*GM checks/);}finally{restore();}
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.service.salvaged.length,1);
  // A failed roll whose commit cleared the step record but lost the time and the log.
  resetGameplay();
  const second=await builtCar({funds:5000,mechanic:0});second.a.system.service.salvaged=[gunPart("spare")];
  interceptUpdates(second.a,"apply",{strip:["system.service.minutes","system.service.log"]});
  await assert.rejects(install(second.a,second.p,"stock:spare"),/only partly saved.*GM checks/);
  assert.equal(second.a.system.service.salvaged[0].installation,undefined,"the record was cleared");assert.equal(second.a.system.service.minutes,0);
});

test("the plan's inputs are the whole vehicle, its equipment, the payment and the mechanic, before and after the roll",async()=>{
  const BaseRoll=globalThis.Roll;
  const changes={
    design:a=>{a.system.design.body="subcompact";},
    equipment:a=>a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun)]),
    "portable shop":a=>a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.portableShopCase)]),
    "mechanic's items":(a,p)=>p.createEmbeddedDocuments("Item",[structuredClone(PRESETS.portableShopCase)]),
    "armor stock":a=>{a.system.service.armorStock=[{stockId:"other"}];}
  };
  for(const [name,change] of Object.entries(changes)) {
    // During the roll: nothing is applied.
    resetGameplay();
    const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
    let once=true;
    globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;await change(a,p);}return super.evaluate();}};
    try{await assert.rejects(install(a,p,"stock:spare"),/changed during the roll; nothing was applied/,name);}finally{globalThis.Roll=BaseRoll;}
    assert.equal(a.system.service.salvaged[0].installation,undefined,name);
    // Between a saved roll and its replay: the replay stops for the GM rather than using the saved dice.
    resetGameplay();
    const second=await builtCar({funds:5000});second.a.system.service.salvaged=[gunPart("spare")];
    interceptUpdates(second.a,"apply","cancel");
    await assert.rejects(install(second.a,second.p,"stock:spare"),/not saved/,name);
    await change(second.a,second.p);
    const restore=noRoll();
    try{await assert.rejects(install(second.a,second.p,"stock:spare"),/changed since this installation was rolled.*GM checks/,name);}finally{restore();}
  }
});

test("legacy entries all get lasting ids before one is removed, so a repeated legacy selector installs nothing else",async()=>{
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart(),gunPart()];
  await install(a,p,"stock:legacy-0");
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,1);assert.match(a.system.service.salvaged[0].inventoryId,/-part$/);
  await assert.rejects(install(a,p,"stock:legacy-0"),/has changed; select it again/);
  assert.equal(weapons(a),1);
  // A keying write that is not saved as made moves or installs nothing.
  resetGameplay();
  const second=await builtCar({funds:5000});second.a.system.service.salvaged=[gunPart(),gunPart("spare")];
  interceptUpdates(second.a,"cancel");
  await assert.rejects(install(second.a,second.p,"stock:legacy-0"),/could not be given one/);
  assert.equal(weapons(second.a),0);assert.equal(second.a.system.service.salvaged[0].inventoryId,undefined);
});

test("a transferred part takes a fresh id when the destination already uses its id, for stock or an installed item",async()=>{
  for(const clash of ["stock","installed"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);await command("build",b);
    a.system.service.salvaged=[gunPart(),gunPart("spare")];b.system.service={minutes:0,log:[],salvaged:clash==="stock"?[gunPart("spare")]:[],replacements:[]};
    if(clash==="installed")await b.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.gun),flags:{"ballistic-asphalt":{installedFrom:"spare"}}}]);
    await command("service",a,{operation:"transferStock",target:"stock:spare",destinationUuid:b.uuid});
    // The source's legacy entry got a lasting id before the move.
    assert.match(a.system.service.salvaged[0].inventoryId,/-part$/,clash);
    const moved=b.system.service.salvaged.at(-1).inventoryId;
    assert.notEqual(moved,"spare",clash);
    const items=weapons(b);await install(b,p,`stock:${moved}`);assert.equal(weapons(b),items+1,clash);
  }
});

test("a saved roll altered after it was saved is never replayed",async()=>{
  const {p,a}=await builtCar({funds:5000,mechanic:0});a.system.service.salvaged=[gunPart("spare")];
  // The fixture rolls 6 on 2d6, a failure for an untrained hand at this job; a hook saves it as 12.
  interceptUpdates(a,{mutate:update=>{for(const die of update["system.service.salvaged"][0].installation.dice)if(die.formula==="2d6")die.total=12;return update;}});
  await assert.rejects(install(a,p,"stock:spare"),/could not begin.*GM checks/);
  assert.equal(a.system.service.salvaged[0].installation.dice.at(-1).total,12);
  const restore=noRoll();
  try{await assert.rejects(install(a,p,"stock:spare"),/saved record was altered.*GM checks/);}finally{restore();}
  assert.equal(weapons(a),0);assert.equal(a.system.service.salvaged.length,1);
  // The token is sealed too.
  resetGameplay();
  const second=await builtCar({funds:5000});second.a.system.service.salvaged=[gunPart("spare")];
  interceptUpdates(second.a,"apply","cancel");
  await assert.rejects(install(second.a,second.p,"stock:spare"),/not saved/);
  second.a.system.service.salvaged[0].installation.token="forged";
  const again=noRoll();
  try{await assert.rejects(install(second.a,second.p,"stock:spare"),/saved record was altered.*GM checks/);}finally{again();}
  // Its item was created before the cancelled commit; the forged record installs nothing more.
  assert.equal(weapons(second.a),1);assert.equal(second.a.system.service.salvaged.length,1);
});

test("a step record write is compared over the whole parts inventory, so a dropped neighbour stops for the GM",async()=>{
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare"),gunPart("other")];
  interceptUpdates(a,{mutate:update=>({...update,"system.service.salvaged":update["system.service.salvaged"].slice(0,1)})});
  await assert.rejects(install(a,p,"stock:spare"),/saved otherwise than its roll was written.*GM checks/);
  assert.equal(weapons(a),0);
});

test("an entry whose id is null is keyed, installed and transferred like one stored without an id",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);await command("build",b);
  a.system.service.salvaged=[{...gunPart(),inventoryId:null},{...gunPart(),inventoryId:null}];
  await install(a,p,"stock:legacy-0");
  assert.equal(weapons(a),1);assert.equal(a.system.service.salvaged.length,1);assert.match(a.system.service.salvaged[0].inventoryId,/-part$/);
  a.system.service.salvaged=[{...gunPart(),inventoryId:null}];
  await command("service",a,{operation:"transferStock",target:"stock:legacy-0",destinationUuid:b.uuid});
  assert.equal(a.system.service.salvaged.length,0);const moved=b.system.service.salvaged.at(-1);
  assert.match(moved.inventoryId,/-part$/);
  await install(b,p,`stock:${moved.inventoryId}`);assert.equal(weapons(b),1);
});

test("a blank inventory id is keyed like a missing one, so the part after it is never removed in its place",async()=>{
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[{...gunPart(),inventoryId:""},{...gunPart("other"),name:"Other gun"}];
  await install(a,p,"stock:legacy-0");
  assert.equal(weapons(a),1);assert.deepEqual(a.system.service.salvaged.map(entry=>entry.inventoryId),["other"]);
  assert.equal(a.system.service.salvaged[0].name,"Other gun");
  await assert.rejects(install(a,p,"stock:"),/has changed; select it again/);
});

test("a mechanic who falls unconscious during the roll installs nothing, armor or part",async()=>{
  const BaseRoll=globalThis.Roll;
  const knockOut=p=>{let once=true;globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;p.system.health.value=1;}return super.evaluate();}};};
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
  knockOut(p);
  try{await assert.rejects(install(a,p,"stock:spare"),/changed during the roll|no longer conscious/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(weapons(a),0);
});

test("a purchase whose created item a hook altered reports the GM's reconciliation, never an installation to retry",async()=>{
  const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
  a.createEmbeddedDocuments=async(type,items,options)=>{a.createEmbeddedDocuments=create;return create.call(a,type,items.map(item=>({...item,system:{...item.system,mount:"back"}})),options);};
  const report=await reportAndNotice(()=>command("purchaseWeapon",a,order(p)));
  assert.match(report,/stopped for the GM.*does not match the part.*GM checks/);assert.doesNotMatch(report,/was installed|install it again/i);
});

test("an installation whose saved attempt is replaced while its item is created commits nothing",async()=>{
  const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;a.system.service.salvaged=[gunPart("spare")];
  a.createEmbeddedDocuments=async(...args)=>{a.createEmbeddedDocuments=create;const entry=a.system.service.salvaged[0];a.system.service.salvaged=[{...entry,installation:{...entry.installation,dice:entry.installation.dice.map(die=>({...die,total:12}))}}];return create.apply(a,args);};
  const log=a.system.service.log.length;
  await assert.rejects(install(a,p,"stock:spare"),/saved installation was replaced or removed.*GM checks/);
  assert.equal(a.system.service.log.length,log);assert.equal(a.system.service.salvaged.length,1);
});

test("a purchased part's receipt is its own: an unrelated debit of its price or a receipt two entries share is refused",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [entry]=a.system.service.salvaged,paid=a.system.service.ledger[entry.txId],move=id=>command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  a.system.service.ledger={...a.system.service.ledger,repair:{...paid,kind:"service-repair",label:"Other work"}};
  a.system.service.salvaged=[{...entry,txId:"repair"}];
  await assert.rejects(install(a,p,`stock:${entry.inventoryId}`),/no payment of its own/);await assert.rejects(move(entry.inventoryId),/no payment of its own/);
  a.system.service.salvaged=[entry,{...entry,inventoryId:"copy"}];
  for(const id of [entry.inventoryId,"copy"]) {
    await assert.rejects(install(a,p,`stock:${id}`),/no payment of its own/,id);await assert.rejects(move(id),/no payment of its own/,id);
  }
  assert.equal(weapons(a),0);assert.equal(b.system.service?.salvaged?.length??0,0);
  a.system.service.salvaged=[entry];await install(a,p,`stock:${entry.inventoryId}`);assert.equal(weapons(a),1);
});

test("nothing is rolled or sealed for a mechanic knocked out during the purchase or keying write",async()=>{
  // During the purchase write: the payment stands, the part stays in stock with no saved installation.
  const {p,a}=await builtCar({funds:5000});
  interceptUpdates(a,{before:async()=>{p.system.health.value=1;}});
  const report=await reportAndNotice(()=>command("purchaseWeapon",a,order(p)));
  assert.match(report,/Installation was not completed \(the GM has the reason\)\. The part stays in the parts inventory.*GM notice:.*no longer conscious/s);
  assert.equal(a.system.service.salvaged[0].installation,undefined);assert.equal(weapons(a),0);
  p.system.health.value=3;await installAgain(a,p);assert.equal(weapons(a),1);
  // During the keying write of a legacy entry.
  resetGameplay();
  const second=await builtCar({funds:5000});second.a.system.service.salvaged=[gunPart()];
  interceptUpdates(second.a,{before:async()=>{second.p.system.health.value=1;}});
  await assert.rejects(install(second.a,second.p,"stock:legacy-0"),/no longer conscious/);
  assert.match(second.a.system.service.salvaged[0].inventoryId,/-part$/);assert.equal(second.a.system.service.salvaged[0].installation,undefined);
});

test("a save that drops keys holding undefined, as Foundry's does, is still read back as saved",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=1;game.actors.push(p,a);await command("build",a);
  // A log entry holding an undefined key is rewritten with the purchase; a JSON save drops that key.
  a.system.service={funds:100,minutes:0,log:[{operation:"note",target:"Earlier work",detail:undefined}],salvaged:[]};
  const save=a.update;a.update=function(update){return save.call(this,JSON.parse(JSON.stringify(update)));};
  const report=await command("purchaseAccessory",a,{preset:"weaponLink",person:p.id,tools:"basic"});
  assert.doesNotMatch(report,/partly saved|uncertain/);assert.match(report,/\$55/);
});

test("a funds change during a part's roll doesn't stop the installation, and stored arrays never stand for objects",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;a.system.service.salvaged=[gunPart("spare")];
  let once=true;
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;a.system.service.funds+=10;}return super.evaluate();}};
  try{assert.match(await install(a,p,"stock:spare"),/succeeded/);}finally{globalThis.Roll=BaseRoll;}
  const {storedHolds}=await import("../module/services/original-armor.mjs");
  assert.equal(storedHolds([],{}),false);assert.equal(storedHolds(["a"],{0:"a"}),false);assert.equal(storedHolds({0:"a",b:1},{0:"a"}),true);
});

test("a purchased entry that lost its receipt stops for the GM; salvage with no purchase record stays usable",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [entry]=a.system.service.salvaged,{txId:_,...unpaid}=entry;
  a.system.service.salvaged=[unpaid];a.system.service.ledger={};
  await assert.rejects(install(a,p,`stock:${entry.inventoryId}`),/a purchase recorded this entry, but it no longer names its payment.*GM checks/);
  await assert.rejects(command("service",a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:b.uuid}),/no longer names its payment/);
  assert.equal(weapons(a),0);
  a.system.service.salvaged=[gunPart("spare")];await install(a,p,"stock:spare");assert.equal(weapons(a),1);
});

test("an installation record saved on the entry during the roll is never overwritten",async()=>{
  const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll,other={token:"other",dice:[],inputs:"0"};a.system.service.salvaged=[gunPart("spare")];
  globalThis.Roll=class extends BaseRoll{async evaluate(){if(this.formula==="2d6")a.system.service.salvaged=[{...a.system.service.salvaged[0],installation:other}];return super.evaluate();}};
  try{await assert.rejects(install(a,p,"stock:spare"),/Another installation of this part was saved during the roll; nothing was applied/);}finally{globalThis.Roll=BaseRoll;}
  assert.deepEqual(a.system.service.salvaged[0].installation,other);assert.equal(weapons(a),0);
});

test("inputs changed after the item is created stop for the GM, never a retry the seal would refuse",async()=>{
  const {p,a}=await builtCar({funds:5000}),create=a.createEmbeddedDocuments;
  a.createEmbeddedDocuments=async(...args)=>{a.createEmbeddedDocuments=create;const result=await create.apply(a,args);a.system.service.log=[...a.system.service.log,{operation:"repair",target:"Other work"}];return result;};
  const report=await reportAndNotice(()=>command("purchaseWeapon",a,order(p)));
  assert.match(report,/stopped for the GM.*changed since this installation was rolled.*The item is installed.*GM checks/);assert.doesNotMatch(report,/install it again/i);
  assert.equal(weapons(a),1);
});

test("a purchased part sent away and back takes its receipt back and installs on the vehicle that paid for it",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [{inventoryId:id,txId}]=a.system.service.salvaged,balance=fundsBalance(a.system.service);
  await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  assert.equal(b.system.service.salvaged[0].txId,undefined);assert.deepEqual(b.system.service.salvaged[0].paidOn,{vehicleUuid:a.uuid,txId,inventoryId:id});
  await command("service",b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:a.uuid});
  assert.equal(a.system.service.salvaged[0].txId,txId);assert.equal(a.system.service.salvaged[0].paidOn,undefined);
  await install(a,p,`stock:${id}`);
  assert.equal(weapons(a),1);assert.equal(fundsBalance(a.system.service),balance,"no second charge");
});

test("a purchased part renamed on another vehicle takes back the id its purchase record names, and no other part takes that id",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [{inventoryId:id,txId}]=a.system.service.salvaged;
  b.system.service={minutes:0,log:[],salvaged:[gunPart(id)],replacements:[]};
  await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  const moved=b.system.service.salvaged.find(entry=>entry.paidOn);
  assert.notEqual(moved.inventoryId,id);assert.deepEqual(moved.paidOn,{vehicleUuid:a.uuid,txId,inventoryId:id});
  // B's own part with that id, sent to the vehicle whose purchase record names it, is renamed there.
  await command("service",b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:a.uuid});
  assert.equal(a.system.service.salvaged.length,1);assert.notEqual(a.system.service.salvaged[0].inventoryId,id);
  await command("service",b,{operation:"transferStock",target:`stock:${moved.inventoryId}`,destinationUuid:a.uuid});
  const back=a.system.service.salvaged.find(entry=>entry.txId!=null);
  assert.equal(back.inventoryId,id);assert.equal(back.txId,txId);assert.equal(back.paidOn,undefined);
  await install(a,p,`stock:${id}`);
  assert.equal(weapons(a),1);
});

test("a command resolved during its own roll writes nothing more: no step record, item, installing mark or commit",async()=>{
  const BaseRoll=globalThis.Roll,inject=a=>{globalThis.Roll=class extends BaseRoll{async evaluate(){if(this.formula==="2d6")a.system.service.ledger={...a.system.service.ledger,"replayed-msg-1":{delta:0,kind:"other",label:"",at:1}};return super.evaluate();}};};
  const {p,a}=await builtCar({funds:5000});a.system.service.salvaged=[gunPart("spare")];
  inject(a);
  try{await assert.rejects(withFundsScope("replayed-msg",()=>execute({action:"service",actorUuid:a.uuid,payload:{operation:"installPart",target:"stock:spare",person:p.id,tools:"basic"}},gm)),/already resolved/);}finally{globalThis.Roll=BaseRoll;}
  assert.equal(a.system.service.salvaged[0].installation,undefined);assert.equal(weapons(a),0);
});

test("a part's receipt changed during the roll is caught: a replaced purchase record or another entry sharing it",async()=>{
  for(const change of ["record","sharing"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),BaseRoll=globalThis.Roll;
    globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
    try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
    const [entry]=a.system.service.salvaged;let once=true;
    globalThis.Roll=class extends BaseRoll{async evaluate(){if(once&&this.formula==="2d6"){once=false;
      // The log keeps its length: the purchase record now names another entry, or a second entry shares the receipt.
      if(change==="record")a.system.service.log=a.system.service.log.map(record=>record.operation==="purchase"?{...record,inventoryId:"other"}:record);
      else a.system.service.salvaged=[...a.system.service.salvaged,{...entry,inventoryId:"copy"}];}
      return super.evaluate();}};
    try{await assert.rejects(install(a,p,`stock:${entry.inventoryId}`),/changed during the roll|payment/,change);}finally{globalThis.Roll=BaseRoll;}
    assert.equal(weapons(a),0,change);assert.equal(a.system.service.salvaged[0].installation,undefined,change);
  }
});

test("a part command whose ledger marker alone a hook stripped is still refused on replay by its logged command id",async()=>{
  const {p,a}=await builtCar({funds:5000,mechanic:0}),dropLedger=update=>Object.fromEntries(Object.entries(update).filter(([path])=>!path.startsWith("system.service.ledger")));
  a.system.service.salvaged=[gunPart("spare")];
  const run=()=>withFundsScope("part-message",()=>execute({action:"service",actorUuid:a.uuid,payload:{operation:"installPart",target:"stock:spare",person:p.id,tools:"basic"}},gm));
  // The failed roll's commit (step record cleared, minutes and log) saved without its ledger marker.
  interceptUpdates(a,"apply",{mutate:dropLedger});
  await assert.rejects(run(),/only partly saved/);
  const minutes=a.system.service.minutes,log=a.system.service.log.length;
  await assert.rejects(run(),/already resolved/);
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.service.log.length,log);
  // A weapon purchase whose payment alone was stripped.
  resetGameplay();
  const second=await builtCar({funds:5000});
  const buy=()=>withFundsScope("buy-message",()=>execute({action:"purchaseWeapon",actorUuid:second.a.uuid,payload:order(second.p)},gm));
  interceptUpdates(second.a,{mutate:dropLedger});
  await assert.rejects(buy(),/only partly saved/);
  const stock=second.a.system.service.salvaged.length;
  await assert.rejects(buy(),/already resolved/);
  assert.equal(second.a.system.service.salvaged.length,stock);
});

// A transfer is a saga keyed by a token: (a) mark the source entry outgoing with a full copy, (b) add to the
// destination read live, (c) remove the source entry by its token. A retry resumes; no step loses the only copy.
async function twoCars() {
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p);game.actors.push(b);await command("build",b);
  a.system.service.salvaged=[gunPart("spare")];b.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,b,transfer:()=>command("service",a,{operation:"transferStock",target:"stock:spare",destinationUuid:b.uuid})};
}
const arrivedOnce=(a,b)=>{assert.equal(a.system.service.salvaged.length,0);assert.deepEqual(b.system.service.pendingArrivals,[]);assert.equal(b.system.service.salvaged.length,1);assert.equal(b.system.service.log.filter(entry=>entry.operation==="transferIn").length,1);assert.equal(a.system.service.log.filter(entry=>entry.operation==="transferOut").length,1);};

test("a transfer interrupted at any write resumes from it, never losing or doubling the part",async()=>{
  // Writes: source mark, destination pending arrival, source delivery mark, destination entry, destination arrival log,
  // source completion log, source removal with its release record.
  for(const [side,behaviours,message] of [
    ["a",["cancel"],/transfer was not saved; nothing was moved/],
    ["b",["cancel"],/pending arrival was not saved; the part stays on Car, marked outgoing.*Transfer it again/],
    ["b",["apply","cancel"],/stays on Car, marked outgoing.*Transfer it again/],
    ["b",["apply","apply","cancel"],/arrival was not logged.*transfer it again/],
    ["a",["apply","cancel"],/delivery could not begin.*Transfer it again/],
    ["a",["apply","apply","cancel"],/transfer log entry was not saved.*transfer it again/],
    ["a",["apply","apply","apply","cancel"],/still listed there, marked outgoing.*Transfer it again/]]) {
    resetGameplay();const c=await twoCars();
    interceptUpdates(side==="a"?c.a:c.b,...behaviours);
    await assert.rejects(c.transfer(),message,behaviours.join());
    assert.equal(c.a.system.service.salvaged.length+c.b.system.service.salvaged.length>=1,true,"the part is on one vehicle at least");
    if(behaviours[0]==="cancel"&&side==="a")assert.equal(c.a.system.service.salvaged[0].outgoing,undefined);
    else{const restore=noRoll();try{await c.transfer();}finally{restore();}arrivedOnce(c.a,c.b);}
  }
});

test("a delivered part can't be installed, fitted or moved on until its source transfer is finished",async()=>{
  const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
  interceptUpdates(c.a,"apply","apply","apply","cancel");
  await assert.rejects(c.transfer(),/Transfer it again/);
  const id=c.b.system.service.salvaged[0].inventoryId;
  await assert.rejects(install(c.b,c.p,`stock:${id}`),/transfer from Car is not finished/);
  await assert.rejects(command("service",c.b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:third.uuid}),/transfer from Car is not finished/);
  await c.transfer();arrivedOnce(c.a,c.b);
  await install(c.b,c.p,`stock:${id}`);assert.equal(weapons(c.b),1);
  // A tire is held the same way.
  resetGameplay();
  const t=await twoCars();t.a.system.service.salvaged=[spareTire("spare")];t.b.system.tires[0]={...t.b.system.tires[0],value:0,missing:true};
  interceptUpdates(t.a,"apply","apply","apply","cancel");
  await assert.rejects(t.transfer(),/Transfer it again/);
  await assert.rejects(command("service",t.b,{operation:"installPart",target:`stock:${t.b.system.service.salvaged[0].inventoryId}`,tire:0,person:t.p.id,tools:"basic"}),/transfer from Car is not finished/);
  assert.equal(t.b.system.tires[0].missing,true);
});

test("a delivery marker missing any field stops for the GM wherever it is read, and nothing is delivered twice",async()=>{
  for(const key of ["transferIn","transferFrom","transferId","transferCopy"]) {
    resetGameplay();const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
    interceptUpdates(c.b,"apply",{mutate:update=>{delete update["system.service.salvaged"].at(-1)[key];return update;}});
    await assert.rejects(c.transfer(),/saved otherwise than written.*GM checks both vehicles/,key);
    const id=c.b.system.service.salvaged[0].inventoryId;
    await assert.rejects(install(c.b,c.p,`stock:${id}`),/transfer marker is incomplete.*GM checks both vehicles/,key);
    await assert.rejects(command("service",c.b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:third.uuid}),/transfer marker is incomplete/,key);
    await assert.rejects(c.transfer(),/transfer marker is incomplete/,key);
    assert.equal(c.b.system.service.salvaged.length,1,key);assert.equal(third.system.service?.salvaged?.length??0,0,key);assert.ok(c.a.system.service.salvaged[0].outgoing,key);
  }
  // Every marker field stripped: the entry under the planned id is ambiguous on retry, never delivered again.
  resetGameplay();let c=await twoCars();
  interceptUpdates(c.b,"apply",{mutate:update=>{const item=update["system.service.salvaged"].at(-1);for(const key of ["transferIn","transferFrom","transferId","transferCopy"])delete item[key];return update;}});
  await assert.rejects(c.transfer(),/saved otherwise than written/);
  // Its pending arrival still holds the unmarked part: it can't be installed or moved on, so it is never doubled.
  const third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
  await assert.rejects(install(c.b,c.p,"stock:spare"),/transfer from Car is not finished/);
  await assert.rejects(command("service",c.b,{operation:"transferStock",target:"stock:spare",destinationUuid:third.uuid}),/transfer from Car is not finished/);
  await assert.rejects(c.transfer(),/holds this transfer ambiguously/);
  assert.equal(c.b.system.service.salvaged.length,1);assert.equal(third.system.service?.salvaged?.length??0,0);assert.equal(weapons(c.b),0);
  // An entry under the planned id written on the destination while the source was marked: refused, nothing delivered.
  resetGameplay();c=await twoCars();
  interceptUpdates(c.a,{before:async()=>{c.b.system.service.salvaged=[...c.b.system.service.salvaged,gunPart("spare")];}});
  await assert.rejects(c.transfer(),/already uses or reserves this part.s planned id spare/);
  assert.equal(c.b.system.service.salvaged.length,1);assert.ok(c.a.system.service.salvaged[0].outgoing);
});

test("a part in transit whose source can't be found stops for the GM, and a finished transfer clears its marker",async()=>{
  let c=await twoCars();
  interceptUpdates(c.a,"apply","apply","apply","cancel");
  await assert.rejects(c.transfer(),/Transfer it again/);
  {const lookup=globalThis.fromUuid,gone=c.a.uuid;globalThis.fromUuid=async uuid=>uuid===gone?null:lookup(uuid);
  try{await assert.rejects(install(c.b,c.p,`stock:${c.b.system.service.salvaged[0].inventoryId}`),/can't be found.*GM checks both vehicles/);}finally{globalThis.fromUuid=lookup;}}
  resetGameplay();c=await twoCars();
  await c.transfer();
  assert.deepEqual(Object.keys(c.b.system.service.salvaged[0]).filter(key=>key.startsWith("transfer")),[]);
  {const lookup=globalThis.fromUuid,gone=c.a.uuid;globalThis.fromUuid=async uuid=>uuid===gone?null:lookup(uuid);
  try{await install(c.b,c.p,`stock:${c.b.system.service.salvaged[0].inventoryId}`);}finally{globalThis.fromUuid=lookup;}}
  assert.equal(weapons(c.b),1);
});

test("a resumed transfer checks the payment and the provenance again, before delivery and before removal",async()=>{
  for(const [at,change,message] of [
    ["delivery",a=>{a.system.service.ledger={};},/no longer has its own payment/],
    ["removal",a=>{a.system.service.ledger={};},/no longer has its own payment/],
    ["delivery",a=>a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.gun),flags:{"ballistic-asphalt":{installedFrom:"spare"}}}]),/being or was installed/]]) {
    resetGameplay();const c=await twoCars();
    c.a.system.service.salvaged=[{...gunPart("spare"),txId:"paid-1",purchaseCost:100}];c.a.system.service.ledger={"paid-1":{delta:-100,kind:"purchase",label:gunPart().name,at:0}};c.a.system.service.log=[{operation:"purchase",txId:"paid-1",inventoryId:"spare"}];
    interceptUpdates(at==="delivery"?c.b:c.a,...(at==="delivery"?["cancel"]:["apply","cancel"]));
    await assert.rejects(c.transfer(),/transfer it again/i,at);
    await change(c.a);
    await assert.rejects(c.transfer(),message,at);
    assert.ok(c.a.system.service.salvaged[0].outgoing,at);
  }
});

test("a transfer log record saved otherwise than expected stops for the GM instead of releasing the source",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply",{mutate:update=>{delete update["system.service.log"].at(-1).part;return update;}});
  await assert.rejects(c.transfer(),/saved otherwise than written.*GM checks both vehicles/);
  await assert.rejects(c.transfer(),/service log holds this transfer's completion otherwise than expected/);
  assert.ok(c.a.system.service.salvaged[0].outgoing);assert.equal(c.b.system.service.salvaged.length,1);
});

test("a transfer reads the destination live and keeps what was written there meanwhile",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,{before:async()=>{c.b.system.service.salvaged=[...c.b.system.service.salvaged,gunPart("other")];c.b.system.service.log=[...c.b.system.service.log,{operation:"repair",target:"Other work"}];}});
  await c.transfer();
  assert.deepEqual(c.b.system.service.salvaged.map(entry=>entry.inventoryId),["other","spare"]);
  assert.ok(c.b.system.service.log.some(entry=>entry.target==="Other work"));
});

test("an altered transfer copy or source part is never delivered, and both are checked again before removal",async()=>{
  for(const alter of ["copy","source"]) {
    resetGameplay();const c=await twoCars();
    interceptUpdates(c.b,"cancel");
    await assert.rejects(c.transfer(),/Transfer it again/);
    const stored=c.a.system.service.salvaged[0];
    if(alter==="copy")stored.outgoing.part.system.durability={value:1,max:3};else stored.system.durability={value:1,max:3};
    await assert.rejects(c.transfer(),/saved transfer copy differs.*GM checks both vehicles/,alter);
    assert.equal(c.b.system.service.salvaged.length,0,alter);
  }
  // Delivered, then the destination's part changes before the source is released: the source keeps its copy.
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply","cancel");
  await assert.rejects(c.transfer(),/transfer it again/i);
  c.b.system.service.salvaged[0].system.durability={value:1,max:3};
  await assert.rejects(c.transfer(),/differs from the copy sent.*GM checks both vehicles/);
  assert.ok(c.a.system.service.salvaged[0].outgoing);
});

test("each transfer log entry is written once per token and repaired on its own",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply","apply","cancel");
  await assert.rejects(c.transfer(),/Transfer it again/);
  // The destination's receipt lost after delivery: the retry writes it again, once, and delivers nothing more.
  c.b.system.service.log=c.b.system.service.log.filter(entry=>entry.operation!=="transferIn");
  await c.transfer();arrivedOnce(c.a,c.b);
});

test("clearing the arrival is read back: unsaved leaves the part usable once released, a partial save stops for the GM",async()=>{
  let c=await twoCars();
  // Destination writes: pending arrival, entry, arrival log, then the release.
  interceptUpdates(c.b,"apply","apply","apply","cancel");
  assert.match(await c.transfer(),/could not be cleared.*usable only while Car exists/);
  await install(c.b,c.p,"stock:spare");assert.equal(weapons(c.b),1);
  resetGameplay();c=await twoCars();
  interceptUpdates(c.b,"apply","apply","apply",{strip:["system.service.pendingArrivals"]});
  await assert.rejects(c.transfer(),/clearing its transfer marker and pending arrival there was saved otherwise than written.*GM checks/);
});

test("a saved transfer with a blank token or destination id, no destination or a malformed copy is unreadable",async()=>{
  for(const change of [{token:""},{destinationId:" "},{destinationUuid:undefined},{part:[]}]) {
    resetGameplay();const c=await twoCars();
    c.a.system.service.salvaged=[{...gunPart("spare"),outgoing:{token:"abc",destinationUuid:c.b.uuid,destinationId:"spare",part:gunPart("spare"),...change}}];
    await assert.rejects(c.transfer(),/saved transfer is unreadable.*GM checks both vehicles/,JSON.stringify(change));
    assert.equal(c.b.system.service.salvaged.length,0);assert.equal(c.b.system.service.pendingArrivals,undefined);
  }
});

test("a source entry removed during the transfer stops for the GM with the part delivered",async()=>{
  const c=await twoCars();
  // Removed by another write while the part is delivered.
  interceptUpdates(c.b,"apply",{before:async()=>{c.a.system.service.salvaged=[];}});
  await assert.rejects(c.transfer(),/its entry on Car is gone or repeated.*GM checks both vehicles/);
  assert.equal(c.b.system.service.salvaged.length,1);
});

test("an onward transfer clears a finished arrival's marker and pending record, so a later loss of its source can't block it",async()=>{
  const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
  interceptUpdates(c.b,"apply","apply","apply","cancel");
  await c.transfer();
  assert.equal(c.b.system.service.salvaged[0].transferIn!==undefined,true);assert.equal(c.b.system.service.pendingArrivals.length,1);
  const onward=()=>command("service",c.b,{operation:"transferStock",target:"stock:spare",destinationUuid:third.uuid});
  interceptUpdates(third,"cancel");
  await assert.rejects(onward(),/stays on Second car, marked outgoing/);
  const [entry]=c.b.system.service.salvaged;
  assert.ok(entry.outgoing);assert.deepEqual(["transferIn","transferFrom","transferId","transferCopy"].filter(key=>key in entry),[]);assert.deepEqual(c.b.system.service.pendingArrivals,[]);
  const find=globalThis.fromUuid;globalThis.fromUuid=async uuid=>uuid===c.a.uuid?null:find(uuid);
  try{await onward();}finally{globalThis.fromUuid=find;}
  assert.equal(third.system.service.salvaged.length,1);assert.equal(c.b.system.service.salvaged.length,0);
});

test("a log record of this transfer whose operation was altered stops for the GM instead of a second record",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply","cancel");
  await assert.rejects(c.transfer(),/transfer log entry was not saved/);
  c.b.system.service.log=c.b.system.service.log.map(record=>record.transfer?{...record,operation:"repair"}:record);
  await assert.rejects(c.transfer(),/holds this transfer's arrival otherwise than expected/);
  assert.equal(c.b.system.service.log.filter(record=>record.transfer).length,1);
});

// Moved from #112's review of bac08d1: a retry after a cancelled source save, and a delivered copy altered in its write.
test("a retry after the source's removal is cancelled finishes the same transfer, never a second copy",async()=>{
  const c=await twoCars();
  // Source writes: mark, completion log, removal.
  interceptUpdates(c.a,"apply","apply","apply","cancel");
  await assert.rejects(c.transfer(),/still listed there, marked outgoing/);
  assert.equal(c.a.system.service.salvaged.length,1);assert.equal(c.b.system.service.salvaged.length,1);
  await c.transfer();arrivedOnce(c.a,c.b);
});

test("a copy altered as it is delivered is found by its transfer marker and refused, and the source keeps the part",async()=>{
  const c=await twoCars();
  interceptUpdates(c.b,"apply",{mutate:update=>{update["system.service.salvaged"].at(-1).system.durability={value:1,max:3};return update;}});
  await assert.rejects(c.transfer(),/saved otherwise than written.*GM checks both vehicles/);
  await assert.rejects(c.transfer(),/differs from the copy sent.*GM checks both vehicles/);
  assert.equal(c.b.system.service.salvaged.length,1);assert.ok(c.a.system.service.salvaged[0].outgoing);
  await assert.rejects(install(c.b,c.p,"stock:spare"),/transfer from Car is not finished/);
});

test("an onward transfer decides on the entry as it is after waiting for its arrival check",async()=>{
  const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
  interceptUpdates(c.b,"apply","apply","apply","cancel");
  await c.transfer();
  const step={token:"saved-meanwhile",dice:[3,3],seal:"x"};
  const find=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===c.a.uuid)c.b.system.service.salvaged=c.b.system.service.salvaged.map(entry=>({...entry,installation:step}));return find(uuid);};
  try{await assert.rejects(command("service",c.b,{operation:"transferStock",target:"stock:spare",destinationUuid:third.uuid}),/installation is saved on this vehicle/);}finally{globalThis.fromUuid=find;}
  assert.equal(c.b.system.service.salvaged[0].outgoing,undefined);assert.equal(third.system.service?.salvaged?.length??0,0);
});

test("installing a part whose arrival clearing was unsaved clears its finished pending record in the same commit",async()=>{
  const c=await twoCars();
  interceptUpdates(c.b,"apply","apply","apply","cancel");
  await c.transfer();
  assert.equal(c.b.system.service.pendingArrivals.length,1);
  await install(c.b,c.p,"stock:spare");
  assert.equal(weapons(c.b),1);assert.deepEqual(c.b.system.service.pendingArrivals,[]);
});

test("a pending arrival reserves its planned id: another transfer takes a fresh id and both finish",async()=>{
  const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
  // A to B saves its pending arrival, then its delivery is cancelled.
  interceptUpdates(c.b,"apply","cancel");
  await assert.rejects(c.transfer(),/stays on Car, marked outgoing/);
  third.system.service={minutes:0,log:[],salvaged:[gunPart("spare")],replacements:[]};
  await command("service",third,{operation:"transferStock",target:"stock:spare",destinationUuid:c.b.uuid});
  const fromThird=c.b.system.service.salvaged.find(entry=>entry.inventoryId!=="spare");
  assert.ok(fromThird,"the reserved id is not given to another arrival");
  await install(c.b,c.p,`stock:${fromThird.inventoryId}`);assert.equal(weapons(c.b),1);
  await c.transfer();
  assert.equal(c.a.system.service.salvaged.length,0);assert.ok(c.b.system.service.salvaged.some(entry=>entry.inventoryId==="spare"));assert.deepEqual(c.b.system.service.pendingArrivals,[]);
  // A second pending arrival naming a reserved id stops before anything is recorded or delivered.
  resetGameplay();const d=await twoCars();
  // Reserved by another transfer after this one chose its id (while its source was marked).
  interceptUpdates(d.a,{before:async()=>{d.b.system.service.pendingArrivals=[{token:"elsewhere",inventoryId:"spare",sourceUuid:"Actor.gone"}];}});
  await assert.rejects(d.transfer(),/already uses or reserves this part's planned id spare/);
  assert.equal(d.b.system.service.pendingArrivals.length,1);assert.equal(d.b.system.service.salvaged.length,0);
});

test("a source token changed after delivery releases nothing: the delivered part stays held and no second copy is sent",async()=>{
  for(const behaviours of [["apply","apply","cancel"],["apply","apply","apply","cancel"]]) {
    resetGameplay();const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
    interceptUpdates(c.a,...behaviours);
    await assert.rejects(c.transfer(),/transfer it again/i,behaviours.join());
    const [entry]=c.a.system.service.salvaged;c.a.system.service.salvaged=[{...entry,outgoing:{...entry.outgoing,token:"changed1234"}}];
    await assert.rejects(install(c.b,c.p,"stock:spare"),/transfer from Car is not finished/,behaviours.join());
    await assert.rejects(command("service",c.b,{operation:"transferStock",target:"stock:spare",destinationUuid:third.uuid}),/transfer from Car is not finished/,behaviours.join());
    await assert.rejects(c.transfer(),/GM checks both vehicles/,behaviours.join());
    assert.equal(c.b.system.service.salvaged.length,1,behaviours.join());assert.equal(third.system.service?.salvaged?.length??0,0);assert.equal(weapons(c.b),0);
  }
});

test("a delivered part with an installation saved or an item installed from it is never released",async()=>{
  let c=await twoCars();
  interceptUpdates(c.b,"apply",{mutate:update=>{update["system.service.salvaged"].at(-1).installation={token:"forged",dice:[],inputs:"0"};return update;}});
  await assert.rejects(c.transfer(),/saved otherwise than written/);
  await assert.rejects(c.transfer(),/has an installation saved or an item installed from it/);
  assert.ok(c.a.system.service.salvaged[0].outgoing);
  resetGameplay();c=await twoCars();
  interceptUpdates(c.a,"apply","apply","cancel");
  await assert.rejects(c.transfer(),/transfer it again/i);
  await c.b.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.gun),flags:{"ballistic-asphalt":{installedFrom:"spare"}}}]);
  await assert.rejects(c.transfer(),/has an installation saved or an item installed from it/);
  assert.ok(c.a.system.service.salvaged[0].outgoing);
});

test("a completion log alone releases nothing while the source entry it names is still there, or names another vehicle",async()=>{
  const c=await twoCars();
  // Source writes: the outgoing mark, the completion log, then the removal, cancelled.
  interceptUpdates(c.a,"apply","apply","apply","cancel");
  await assert.rejects(c.transfer(),/Transfer it again/);
  // The outgoing mark is lost, the entry stays: the completion log doesn't make the delivered copy usable.
  c.a.system.service.salvaged=c.a.system.service.salvaged.map(({outgoing:_,...rest})=>rest);
  // Neither copy is usable: the source's log shows the entry mid-transfer without its mark, the destination has no release.
  await assert.rejects(install(c.a,c.p,"stock:spare"),/being transferred \(its completion logged, its release not\), but its outgoing mark is missing.*GM checks/);
  await assert.rejects(install(c.b,c.p,"stock:spare"),/transfer from Car is not finished/);
  await assert.rejects(command("service",c.a,{operation:"transferStock",target:"stock:spare",destinationUuid:c.b.uuid}),/outgoing mark is missing/);
  assert.equal(weapons(c.a),0);assert.equal(weapons(c.b),0);
  resetGameplay();const d=await twoCars();
  interceptUpdates(d.b,"apply","apply","apply","cancel");
  await d.transfer();
  d.a.system.service.log=d.a.system.service.log.map(record=>record.operation==="transferOut"?{...record,destinationUuid:"Actor.elsewhere"}:record);
  await assert.rejects(install(d.b,d.p,"stock:spare"),/differ from Car's completion record.*GM checks/);
});

test("an arrival claim added while the claims are checked stops installation and onward transfer, and is kept",async()=>{
  for(const use of ["install","onward"]) {
    resetGameplay();
    const c=await twoCars(),third=vehicle("Third car",c.p);game.actors.push(third);await command("build",third);
    interceptUpdates(c.b,"apply","apply","apply","cancel");
    await c.transfer();
    const intruder={token:"intruder",inventoryId:"spare",sourceUuid:third.uuid},find=globalThis.fromUuid;
    globalThis.fromUuid=async uuid=>{if(uuid===c.a.uuid&&!c.b.system.service.pendingArrivals.some(record=>record.token==="intruder"))c.b.system.service.pendingArrivals=[...c.b.system.service.pendingArrivals,intruder];return find(uuid);};
    const run=use==="install"?()=>install(c.b,c.p,"stock:spare"):()=>command("service",c.b,{operation:"transferStock",target:"stock:spare",destinationUuid:third.uuid});
    try{await assert.rejects(run(),/transfer records changed while they were checked/,use);}finally{globalThis.fromUuid=find;}
    assert.ok(c.b.system.service.pendingArrivals.some(record=>record.token==="intruder"),use);
    assert.equal(weapons(c.b),0,use);assert.equal(c.b.system.service.salvaged[0].outgoing,undefined,use);
  }
});

test("a delivered entry lost while the source is removed keeps its pending arrival and stops for the GM",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply","apply",{before:async()=>{c.b.system.service.salvaged=[];}});
  await assert.rejects(c.transfer(),/delivered entry on Second car is gone or changed; its pending arrival there and the copy in Car's transfer log are kept/);
  assert.equal(c.b.system.service.pendingArrivals.length,1);
  assert.ok(c.a.system.service.log.some(record=>record.operation==="transferOut"&&record.part?.name));
});

test("a purchased part returning home is checked against its payment there, before delivery and before its holder releases it",async()=>{
  for(const when of ["away","during"]) {
    resetGameplay();
    const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
    globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
    try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
    const [{inventoryId:id,txId}]=a.system.service.salvaged;
    await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
    const drop=()=>{const {[txId]:_,...rest}=a.system.service.ledger;a.system.service.ledger=rest;};
    const back=()=>command("service",b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:a.uuid});
    if(when==="away"){drop();await assert.rejects(back(),/payment on the vehicle that bought it no longer holds/,when);}
    else {
      // A's writes on the way back: the pending arrival, then the delivery, after which the payment is lost.
      const update=a.update;let writes=0;a.update=async function(changes){const result=await update.call(this,changes);if(++writes===2)drop();return result;};
      try{await assert.rejects(back(),/no longer has its own payment \(in Second car.s funds ledger, or on the vehicle that bought it\); nothing more was applied/,when);}finally{a.update=update;}
    }
    assert.equal(b.system.service.salvaged.length,1,when);
    if(when==="during")assert.ok(b.system.service.salvaged[0].outgoing,"the holder keeps it, marked outgoing");
  }
});

test("an incoming part with an id shaped as a legacy selector is renamed, so a stale legacy selection picks nothing",async()=>{
  const c=await twoCars();
  c.a.system.service.salvaged=[{...gunPart("legacy-0"),name:"Incoming gun"}];c.b.system.service.salvaged=[{...gunPart(),name:"Old gun"}];
  await command("service",c.a,{operation:"transferStock",target:"stock:legacy-0",destinationUuid:c.b.uuid});
  const byName=Object.fromEntries(c.b.system.service.salvaged.map(entry=>[entry.name,entry.inventoryId]));
  assert.deepEqual(Object.keys(byName).sort(),["Incoming gun","Old gun"]);assert.ok(Object.values(byName).every(id=>id&&id!=="legacy-0"));
  await assert.rejects(install(c.b,c.p,"stock:legacy-0"),/has changed; select it again/);
  assert.equal(weapons(c.b),0);
});

test("a delivery whose markers and id a hook stripped is never keyed or delivered again",async()=>{
  const c=await twoCars();
  // Destination writes: the pending arrival, then the delivery, whose new entry loses its markers and id.
  interceptUpdates(c.b,"apply",{mutate:update=>{const entry=update["system.service.salvaged"].at(-1);for(const key of ["inventoryId","transferIn","transferFrom","transferId","transferCopy"])delete entry[key];return update;}});
  await assert.rejects(c.transfer(),/saved otherwise than written/);
  await assert.rejects(c.transfer(),/a delivery to Second car was begun, but no clean delivery is there; nothing more was keyed or delivered/);
  assert.equal(c.b.system.service.salvaged.length,1);assert.equal(c.b.system.service.salvaged[0].inventoryId,undefined,"never keyed");
  assert.equal(c.a.system.service.salvaged.length,1);
});

test("an arrival claim injected on the source during delivery stops the transfer before the source is removed",async()=>{
  const c=await twoCars();
  interceptUpdates(c.b,"apply",{before:async()=>{c.a.system.service.pendingArrivals=[{token:"intruder",inventoryId:"spare",sourceUuid:"Actor.elsewhere"}];}});
  await assert.rejects(c.transfer(),/the entry on Car claims a transfer arrival again; nothing more was applied/);
  assert.equal(c.a.system.service.salvaged.length,1);assert.ok(c.a.system.service.salvaged[0].outgoing);
  assert.ok(!c.a.system.service.log.some(record=>record.operation==="transferRelease"));
});

test("a returning purchased part whose saved planned id was changed stops instead of taking another id",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),BaseRoll=globalThis.Roll;game.actors.push(b);await command("build",b);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [{inventoryId:id}]=a.system.service.salvaged;
  await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  interceptUpdates(a,"cancel");
  const back=()=>command("service",b,{operation:"transferStock",target:`stock:${id}`,destinationUuid:a.uuid});
  await assert.rejects(back(),/pending arrival was not saved/);
  b.system.service.salvaged=b.system.service.salvaged.map(entry=>({...entry,outgoing:{...entry.outgoing,destinationId:"elsewhere-part"}}));
  await assert.rejects(back(),/its planned id on Car differs from the id its purchase record there names; nothing more was applied/);
  assert.equal(a.system.service.salvaged.length,0);assert.equal(b.system.service.salvaged.length,1);
});

test("a delivered part changed during the source removal is never used: its hash differs from the completion record",async()=>{
  const c=await twoCars();
  interceptUpdates(c.a,"apply","apply","apply",{before:async()=>{c.b.system.service.salvaged=c.b.system.service.salvaged.map(entry=>entry.transferIn?{...entry,name:"Altered gun"}:entry);}});
  await assert.rejects(c.transfer(),/differs from the copy sent.*GM checks/);
  await assert.rejects(install(c.b,c.p,"stock:spare"),/differ from Car's completion record.*GM checks/);
  assert.equal(weapons(c.b),0);
});

test("a part bought elsewhere is installed or moved on only while its payment on the vehicle that bought it holds",async()=>{
  const {p,a}=await builtCar({funds:5000}),b=vehicle("Second car",p),third=vehicle("Third car",p),BaseRoll=globalThis.Roll;game.actors.push(b,third);await command("build",b);await command("build",third);
  globalThis.Roll=class extends BaseRoll{async evaluate(){throw new Error("Dice server unavailable.");}};
  try{await command("purchaseWeapon",a,order(p)).catch(error=>error.message);}finally{globalThis.Roll=BaseRoll;}
  const [{inventoryId:id,txId}]=a.system.service.salvaged;
  await command("service",a,{operation:"transferStock",target:`stock:${id}`,destinationUuid:b.uuid});
  const moved=b.system.service.salvaged[0].inventoryId;
  for(const lose of [()=>{const {[txId]:_,...rest}=a.system.service.ledger;a.system.service.ledger=rest;},()=>{a.system.service.log=a.system.service.log.map(record=>record.operation==="purchase"?{...record,inventoryId:"other"}:record);}]) {
    const ledger=structuredClone(a.system.service.ledger),log=structuredClone(a.system.service.log);
    lose();
    await assert.rejects(install(b,p,`stock:${moved}`),/payment on the vehicle that bought it no longer holds/);
    await assert.rejects(command("service",b,{operation:"transferStock",target:`stock:${moved}`,destinationUuid:third.uuid}),/payment on the vehicle that bought it no longer holds/);
    a.system.service.ledger=ledger;a.system.service.log=log;
  }
  assert.equal(weapons(b),0);await install(b,p,`stock:${moved}`);assert.equal(weapons(b),1);
});
