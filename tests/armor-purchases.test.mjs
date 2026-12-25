// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,GM_QUERY,requestGmQuery,resolveGmQuery} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,owner,observer,gm,gmNotices} from "./support/gameplay-fixture.mjs";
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
    if(behaviour?.error)throw new Error(behaviour.error);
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
  // A rejected write's own text stays with the GM.
  const notices=gmNotices();interceptUpdates(a,"throw");
  await assert.rejects(command("purchaseArmor",a,payload),error=>/nothing was charged \(the GM has the reason\)/.test(error.message)&&!/Database/.test(error.message));
  assert.match(notices.join(" "),/Database write failed/);
  assert.equal(fundsBalance(a.system.service),500);assert.deepEqual(a.system.service.armorStock??[],[]);
  await command("purchaseArmor",a,payload);
  assert.equal(fundsBalance(a.system.service),412);assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});

test("a cancelled installation write keeps the paid stock unchanged for a retry",async()=>{
  const {p,a,payload}=await builtCar();
  interceptUpdates(a,"apply","cancel");
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installation was not completed: The armor installation was cancelled before it was saved.*stays in stock/);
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
  await assert.rejects(execute({action:"purchaseArmor",actorUuid:a.uuid,payload},observer),/You must own this vehicle/);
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
  a.system.originalArmor={recorded:false,origin:"",body:"",armorType:"",facings:{}};a.system.installedArmor={};a.system.armor.rear.max=24;a.system.armor.rear.value=24;
  await command("start");
  assert.equal(a.system.originalArmor.origin,"legacy-current");assert.deepEqual(a.system.originalArmor.facings.rear,{plastic:24,metal:0});
});

test("stock that no longer fits is refused before the roll and keeps its points",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stock=a.system.service.armorStock[0],minutes=a.system.service.minutes;
  // A vehicle with no recorded armor type (built before the record), so the stock check, not the type lock, refuses it.
  a.system.design.armorType="fireproof";a.system.armorTypes={body:"",sidecar:""};
  await assert.rejects(command("installArmor",a,{stock:stock.stockId,person:p.id,tools:"basic"}),/must match the vehicle's installed armor material/);
  a.system.design.armorType="plastic";
  await assert.rejects(command("installArmor",a,{stock:"",person:p.id,tools:"basic"}),/stock entry is not on the vehicle/);
  assert.equal(a.system.service.minutes,minutes);assert.equal(a.system.service.armorStock[0].remainingPoints,5);assert.equal(a.system.armor.front.max,20);
});

test("a failed performance refresh after a saved installation is not reported as an uncompleted installation",async()=>{
  const {a,payload}=await builtCar();
  const notices=gmNotices();interceptUpdates(a,"apply","apply",{error:"GM-only refresh detail."});
  const report=await command("purchaseArmor",a,payload);
  assert.match(report,/Installed 3 plastic armor points/);assert.match(report,/Refreshing speed and handling failed \(the GM has the reason\)/);assert.doesNotMatch(report,/not completed|GM-only/);
  assert.match(notices.join(" "),/GM-only refresh detail/);
  assert.equal(a.system.armor.front.max,23);assert.equal(a.system.service.armorStock[0].remainingPoints,2);
});

test("pending stock that no longer fits blocks quotes and purchases before any charge",async()=>{
  const {a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);
  // A vehicle with no recorded armor type (built before the record), so the stock check, not the type lock, refuses it.
  a.system.design.armorType="fireproof";a.system.armorTypes={body:"",sidecar:""};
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

test("paid armor stock with a foreign batch size or more points left than bought is refused",async()=>{
  const second=await builtCar();
  second.a.system.service.armorStock=[{stockId:"s1",facing:"front",layer:"plastic",totalPoints:2,remainingPoints:2,armorType:"plastic",body:second.a.system.design.body,batchSize:10}];
  await assert.rejects(command("purchaseArmor",second.a,second.payload),/records a different installation batch/);
  second.a.system.service.armorStock=[{stockId:"s1",facing:"front",layer:"plastic",totalPoints:2,remainingPoints:5,armorType:"plastic",body:second.a.system.design.body}];
  await assert.rejects(command("purchaseArmor",second.a,second.payload),/Remaining paid armor stock/);
  assert.equal(fundsBalance(second.a.system.service),500);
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

test("a purchase and its installation succeed inside one command scope, and a replay of that command is refused",async()=>{
  const {a,payload}=await builtCar(),run=()=>withFundsScope("buy-and-fit",()=>execute({action:"purchaseArmor",actorUuid:a.uuid,payload},gm));
  assert.match(await run(),/Installed 3 plastic armor points/);
  assert.equal(a.system.armor.front.max,23);const funds=fundsBalance(a.system.service),minutes=a.system.service.minutes;
  await assert.rejects(run(),/already resolved/);
  assert.equal(a.system.armor.front.max,23);assert.equal(fundsBalance(a.system.service),funds);assert.equal(a.system.service.minutes,minutes);
});

test("armor goes to the active GM by query, and is refused plainly with no GM connected",async()=>{
  const {a,payload}=await builtCar();
  game.users.activeGM=null;
  await assert.rejects(requestGmQuery("purchaseArmor",a.uuid,payload),/A connected GM is required for this work: the GM's client checks the rules, makes the rolls and moves the money\. Nothing was changed\./);
  assert.equal(fundsBalance(a.system.service),500);assert.equal(a.system.armor.front.max,20);
  // A player's request reaches the GM's handler (run here as the GM's client) with the player as the authenticated requester.
  const sent=[];game.users.activeGM=gm;game.user=owner;
  CONFIG.queries[GM_QUERY]=resolveGmQuery;
  gm.query=async(name,data,options)=>{sent.push({name,options});game.user=gm;return CONFIG.queries[name](data,{user:observer});};
  await assert.rejects(requestGmQuery("purchaseArmor",a.uuid,payload),/You must own this vehicle/);
  assert.equal(sent[0].name,GM_QUERY);assert.ok(sent[0].options.timeout>0);
  assert.equal(fundsBalance(a.system.service),500);assert.deepEqual(a.system.service.armorStock??[],[]);
});

test("the GM query handler names the requester from the query, not the request, and resolves only armor actions",async()=>{
  const {a,payload}=await builtCar();
  await assert.rejects(resolveGmQuery({action:"purchaseArmor",actorUuid:a.uuid,payload},{user:{id:"stranger",isGM:true}}),/authenticated requesting user is unavailable/);
  await assert.rejects(resolveGmQuery({action:"build",actorUuid:a.uuid,payload:{}},{user:gm}),/not resolved by GM query/);
  assert.equal(fundsBalance(a.system.service),500);
  assert.match(await resolveGmQuery({action:"purchaseArmor",actorUuid:a.uuid,payload:{...payload,phase:"1:1"}},{user:gm}),/Installed 3 plastic armor points/);
});

test("two queued armor requests are resolved one after the other",async()=>{
  const {p,a,payload}=await builtCar({mechanic:0});
  await command("purchaseArmor",a,payload);p.system.mechanic=3;
  const stock=a.system.service.armorStock[0].stockId,request={action:"installArmor",actorUuid:a.uuid,payload:{stock,person:p.id,tools:"basic"}};
  // The first installation's roll waits until released.
  let release,gate=new Promise(resolve=>{release=resolve;});const Base=globalThis.Roll;
  globalThis.Roll=class extends Base{async evaluate(){if(gate){const wait=gate;gate=null;await wait;}return super.evaluate();}};
  const first=resolveGmQuery(request,{user:gm}),second=resolveGmQuery(request,{user:gm}),log=a.system.service.log.length;
  for(let i=0;i<20;i++)await Promise.resolve();
  assert.equal(a.system.service.log.length,log,"the second request waits for the first");
  release();
  assert.match(await first,/Installed 3 plastic armor points on the front; 2 paid points remain/);
  assert.match(await second,/Installed 2 plastic armor points on the front;/);
  assert.equal(a.system.armor.front.max,25);assert.deepEqual(a.system.service.armorStock,[]);
});

test("a first build's power unit is created under a chosen id, and only that id counts as created",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p),create=a.createEmbeddedDocuments;game.actors.push(p,a);
  // Another user's item lands meanwhile; the power unit itself is cancelled.
  a.createEmbeddedDocuments=async function(type,items,options){a.createEmbeddedDocuments=create;await create.call(a,"Item",[{name:"Other user's part",type:"component",system:{kind:"extinguisher"}}]);return [...this.items];};
  await assert.rejects(command("build",a),/power unit was not created \(its creation was cancelled\); the vehicle was left uninitialized/);
  assert.equal(a.system.initialized,false);assert.ok(a.items.some(item=>item.name==="Other user's part"),"the other item is untouched");
  await command("build",a);
  const plants=a.items.filter(item=>item.system.kind==="plant");
  assert.equal(plants.length,1);assert.equal(plants[0].id,"duel");assert.equal(a.system.initialized,true);
});
