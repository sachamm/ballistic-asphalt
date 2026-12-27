// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) refit rules of issue #37: a new weapon link is an Easy repair and no more than three mechanics work on
// one item at once (p. 41); a damaged part is bought at its salvage value and a burned-out wreck is worth nothing (p. 52).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {serviceDifficulty,linkReplacement} from "../module/rules/maintenance.mjs";
import {CREW_FULL,currentCrew,mechanicWork,workItemKey} from "../module/rules/work-crew.mjs";
import {BURNED_WRECK,burnedWreckRefusal} from "../module/rules/burned-wreck.mjs";
import {damagedPurchase,inventorySaleQuote} from "../module/rules/inventory-sale.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {purchaseBlocker} from "../module/rules/purchase-readiness.mjs";
import {weaponPurchaseQuote} from "../module/rules/purchases.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {driver,vehicle,gun,token,command,resetGameplay,scene,gm} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
// Every two-die roll comes up the same until changed.
const rolling=async(total,run)=>{const Fixed=globalThis.Roll;globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();this.total=total;return this;}};try{return await run();}finally{globalThis.Roll=Fixed;}};

async function garage(crew=1) {
  const mechanics=Array.from({length:crew},(_,index)=>{const person=driver(`Mechanic ${index+1}`);person.system.mechanic=1;return person;});
  const car=vehicle("Car",mechanics[0]);game.actors.push(...mechanics,car);
  car.system.service={funds:5000,minutes:0,log:[],salvaged:[]};
  const service=(operation,target,extra={})=>command("service",car,{operation,target,person:mechanics[0].id,tools:"basic",...extra});
  const blocker=(operation,target,extra={})=>serviceBlocker({vehicle:car,user:gm,active:false,operation,target,tire:0,tools:"basic",items:car.items.contents,system:car.system,mechanic:mechanics[0],vehicleUuid:car.uuid,designFor:()=>({valid:true,errors:[],wheelProfiles:[]}),...extra});
  return {mechanics,car,service,blocker};
}
const add=async(car,preset,system={})=>{const data=structuredClone(preset);Object.assign(data.system,system);return (await car.createEmbeddedDocuments("Item",[data]))[0]??car.items.contents.at(-1);};

test("a link is repaired by an Easy job, by putting in a new one",()=>{
  for(const kind of ["weaponLink","smartLink"])assert.equal(serviceDifficulty({action:"repair",kind}),"easy");
  assert.throws(()=>serviceDifficulty({action:"repair",kind:"spoiler"}),/no supported repair/);
  assert.deepEqual(linkReplacement({value:0,max:1,cost:50}),{value:1,cost:50});
  assert.deepEqual(linkReplacement({value:1,max:1,cost:500,broken:true}),{value:1,cost:500});
  assert.throws(()=>linkReplacement({value:1,max:1,cost:50}),/undamaged/);
});

test("a destroyed link is replaced at its full price and keeps its weapons; a failure charges nothing",async()=>{
  const {car,service,blocker}=await garage();
  const link=await add(car,PRESETS.weaponLink),members=["one","two"];
  link.system.linkMembers=members;
  await assert.rejects(service("repair",link.id),/This link is undamaged/);
  assert.match(blocker("repair",link.id).reason,/This link is undamaged/);
  link.system.durability.value=0;
  assert.equal(blocker("repair",link.id),null);
  // Mechanic +1 needs 7 for an Easy job.
  await rolling(6,()=>service("repair",link.id));
  assert.equal(link.system.durability.value,0);assert.equal(fundsBalance(car.system.service),5000);
  await rolling(7,()=>service("repair",link.id));
  assert.equal(link.system.durability.value,1);assert.deepEqual(link.system.linkMembers,members);
  assert.equal(fundsBalance(car.system.service),4950,"$50, with nothing off for the owner's labor");
  assert.equal(car.system.service.log.at(-1).threshold,7);
});

test("a link torn off with a sidecar is replaced and works, ready to be set up again",async()=>{
  const {car,service,blocker}=await garage();
  const link=await add(car,PRESETS.smartLink,{linkBroken:true,linkMembers:[],durability:{value:0,max:1}});
  car.system.service.funds=499;
  await assert.rejects(service("repair",link.id),/Repair parts require \$500/);
  assert.deepEqual(blocker("repair",link.id),{reason:"Repair parts require $500 from the vehicle's service funds.",remedy:"Add $1 to this vehicle's service funds."});
  car.system.service.funds=500;
  await rolling(12,()=>service("repair",link.id));
  assert.equal(link.system.linkBroken,false);assert.equal(link.system.durability.value,1);assert.equal(fundsBalance(car.system.service),0);
});

test("the crew rule: three mechanics to an item in an hour, each with an hour of their own",()=>{
  const log=[],work=(mechanicId,extra={})=>{const entry={mechanicId,minutes:60,...mechanicWork(log,{target:"gun",mechanicId,minutes:60,...extra})};log.push({...entry,...(extra.minutes?{minutes:extra.minutes}:{})});return entry;};
  assert.equal(work("a").workHour,true);
  assert.equal(work("b").workHour,undefined);assert.equal(work("c").workHour,undefined);
  assert.throws(()=>work("d"),{message:CREW_FULL});
  // Another item has its own crew.
  assert.equal(mechanicWork(log,{target:"plant",mechanicId:"d",minutes:60}).workHour,true);
  // One of the three works on into the next hour, and the others may join them.
  assert.equal(work("b").workHour,true);
  assert.deepEqual([...currentCrew(log,"gun").keys()],["b"]);
  work("d");work("e");
  assert.throws(()=>work("a"),{message:CREW_FULL});
  assert.equal(work("a",{newHour:true}).workHour,true);
});

test("the crew rule: a half-hour job leaves room for a second in the same hour",()=>{
  const log=[],work=mechanicId=>{const entry={mechanicId,minutes:30,...mechanicWork(log,{target:"gun",mechanicId,minutes:30})};log.push(entry);return entry.workHour===true;};
  assert.deepEqual([work("a"),work("b"),work("c"),work("a"),work("b")],[true,false,false,false,false]);
  assert.throws(()=>work("d"),{message:CREW_FULL});
  assert.equal(work("a"),true,"a third half hour opens the next hour");
});

test("the crew rule: work on a part's armor is work on the part, and both layers of a facing are one item",()=>{
  assert.equal(workItemKey("guard:abc:plastic"),"abc");assert.equal(workItemKey("part:abc:top"),"abc");
  assert.equal(workItemKey("armor:front:metal"),"armor:front");assert.equal(workItemKey("sidecar:left"),"sidecar:left");
  assert.equal(workItemKey("stock:purchase-1"),"stock:purchase-1");
  // Entries saved before the rule, and jobs that name nothing, hold no crew.
  assert.equal(currentCrew([{mechanicId:"a",minutes:60,target:"gun"}],"gun").size,0);
  assert.deepEqual(mechanicWork([],{target:"",mechanicId:"a",minutes:60}),{});
});

test("in play a fourth mechanic is refused before any roll, until a new hour is opened",async()=>{
  const {mechanics,car,blocker}=await garage(4);
  const weapon=await gun(car);weapon.system.durability={value:1,max:20};
  const repair=(index,extra={})=>command("service",car,{operation:"repair",target:weapon.id,person:mechanics[index].id,tools:"basic",...extra});
  await rolling(2,async()=>{for(const index of [0,1,2])await repair(index);});
  assert.equal(car.system.service.log.length,3);
  await assert.rejects(repair(3),{message:CREW_FULL});
  assert.equal(car.system.service.log.length,3,"no time was spent");
  assert.equal(blocker("repair",weapon.id,{mechanic:mechanics[3]}).reason,CREW_FULL);
  assert.equal(blocker("repair",weapon.id,{mechanic:mechanics[3],newHour:true}),null);
  // Front armor is another item.
  car.system.armor.front={value:1,max:10,metal:0,metalMax:0};
  await rolling(2,()=>command("service",car,{operation:"repair",target:"armor:front",person:mechanics[3].id,tools:"basic"}));
  await rolling(2,()=>repair(3,{newHour:true}));
  const entry=car.system.service.log.at(-1);
  assert.equal(entry.workItem,weapon.id);assert.equal(entry.workHour,true);
  // A shop's repair is the shop's own work and has no crew of the owner's.
  await rolling(2,async()=>{for(const index of [0,1])await repair(index);});
  await command("service",car,{operation:"repair",target:weapon.id,venue:"shop",tools:"basic"});
  assert.equal(weapon.system.durability.value,20);
});

const priced=(preset,dpLost,options)=>{const part=structuredClone(preset);part.system.mount??="front";return damagedPurchase(part,weaponPurchaseQuote(part,{slots:[]},[]),dpLost,options);};

test("a damaged part costs its list price less the shop repair, the retrofit tenth of that, and full ammunition",()=>{
  const fresh=priced(PRESETS.gun,0);
  assert.equal(fresh.quote.total,1600);assert.equal(fresh.quote.dpLost,undefined);
  assert.equal(priced(PRESETS.gun,"").quote.total,1600);
  const max=PRESETS.gun.system.durability.max;assert.ok(max>1);
  // One DP lost: a tenth of the price to repair.
  const {part,quote}=priced(PRESETS.gun,1);
  assert.deepEqual([quote.listPrice,quote.repairCost,quote.base,quote.surcharge,quote.ammunition,quote.total],[1000,100,900,90,500,1490]);
  assert.deepEqual(part.system.durability,{...PRESETS.gun.system.durability,value:max-1});
  assert.equal(PRESETS.gun.system.durability.value,max,"the preset itself is untouched");
  assert.throws(()=>priced(PRESETS.gun,max),/none left is destroyed/);
  assert.throws(()=>priced(PRESETS.gun,1.5),RangeError);assert.throws(()=>priced(PRESETS.gun,-1),RangeError);
});

test("a part with no partial damage, or worth nothing, is not sold damaged",()=>{
  assert.throws(()=>damagedPurchase(structuredClone(PRESETS.weaponLink),{base:50,surcharge:5,ammunition:0,total:55},1),/bought new/);
  const wreck={name:"Unit",type:"component",system:{kind:"accessory",durability:{value:10,max:10}}};
  assert.throws(()=>damagedPurchase(wreck,{base:100,surcharge:10,ammunition:0,total:110},9),/no salvage value/);
});

test("in play a damaged weapon is paid for, fitted with its damage, and still sells for half its value",async()=>{
  const {mechanics,car}=await garage();
  car.system.initialized=true;
  const buy=extra=>command("purchaseWeapon",car,{preset:"gun",mount:"front",person:mechanics[0].id,tools:"basic",...extra});
  const before=fundsBalance(car.system.service);
  const report=await rolling(12,()=>buy({dpLost:1}));
  assert.match(report,/damaged \(1 DP lost\), at its salvage value: \$1490/);
  assert.equal(before-fundsBalance(car.system.service),1490);
  const weapon=car.items.contents.find(item=>item.system.kind===PRESETS.gun.system.kind);
  assert.equal(weapon.system.durability.value,weapon.system.durability.max-1);
  assert.equal(car.system.service.log.find(entry=>entry.operation==="purchase").dpLost,1);
  // The normal resale price (Q166) is unchanged: half of list price less repair.
  assert.equal(inventorySaleQuote({name:"Gun",type:"weapon",system:weapon.toObject().system},{design:car.system.design,armor:car.system.armor}).price,450);
  const blocked=purchaseBlocker({kind:"weapon",vehicle:car,user:gm,active:false,preset:"gun",mount:"front",tools:"basic",items:car.items.contents,system:car.system,mechanic:mechanics[0],designFor:()=>({valid:true,errors:[]}),dpLost:99});
  assert.match(blocked.reason,/none left is destroyed/);
});

test("nothing is taken off or refitted on a burned-out wreck, and its stored parts keep their price",async()=>{
  const {mechanics,car,service,blocker}=await garage();
  const weapon=await gun(car);
  assert.equal(burnedWreckRefusal(car.system,"salvage"),"");
  car.system.burnedOut=true;
  const refused=["salvage","salvageTire","removeSidecar","removeArmor","replaceDisposable","salvageMetalPlate","installPart","replaceTire","repair","juryRig","reload","reloadFromBox","replaceAllArmor",
    "installMetalPlate","patchMetalArmor","repairFault","disarmAntiTheft","setFuseArming","recharge","refuel","fillAmmoBox","replaceEjectionSeat"];
  for(const operation of refused)await assert.rejects(service(operation,weapon.id),{message:BURNED_WRECK},operation);
  for(const action of ["loadRounds","loadGrenadeLauncher"])await assert.rejects(command(action,car,{itemId:weapon.id,rounds:["smoke:impact"],paid:true}),{message:BURNED_WRECK},action);
  for(const operation of ["salvage","repair","installPart","replaceTire"])assert.equal(blocker(operation,weapon.id).reason,BURNED_WRECK);
  assert.equal(burnedWreckRefusal(car.system,"transferStock"),"","a stored part can still be handed over");
  car.system.initialized=true;
  await assert.rejects(command("purchaseWeapon",car,{preset:"gun",mount:"front",person:mechanics[0].id,tools:"basic"}),{message:BURNED_WRECK});
  // A spare is neither unloaded from the wreck nor loaded onto it.
  const spare={name:"Tire",type:"component",system:{kind:"tire"},inventoryId:"spare"};
  for(const carried of [true,false]) {
    car.system.service.salvaged=[{...structuredClone(spare),carried}];
    await assert.rejects(command("carrySpare",car,{stock:"spare",carry:!carried}),{message:BURNED_WRECK});
    assert.equal(car.system.service.salvaged[0].carried,carried);
  }
  car.system.service.salvaged=[{...structuredClone(PRESETS.gun),inventoryId:"stored"}];
  await command("sellInventory",car,{target:"stock:stored"});
  assert.equal(fundsBalance(car.system.service),5500);
});

test("a fire that explodes marks the wreck as burned out",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  token(a,0,2000,0);token(b,0,0,180);canvas.scene=scene;
  await command("start");
  const weapon=await gun(b);await weapon.update({"system.explosive":true});await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  assert.notEqual(b.system.burnedOut,true);
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{await command("next");}finally{globalThis.Roll=Fixed;}
  assert.equal(b.system.destroyed,true);assert.equal(b.system.burnedOut,true);
  assert.notEqual(a.system.burnedOut,true);
});

test("in play a damaged accessory is paid for at its salvage value",async()=>{
  const {mechanics,car}=await garage();
  // Accessories with more than one DP come from the Compendium.
  const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  car.system.initialized=true;
  const report=await rolling(12,()=>command("purchaseAccessory",car,{preset:"towBar",person:mechanics[0].id,tools:"basic",dpLost:1}));
  // $500 less a tenth for the lost DP, and the retrofit's tenth of that.
  assert.match(report,/damaged \(1 DP lost\), at its salvage value: \$495, including \$45/);
  assert.equal(fundsBalance(car.system.service),4505);
});
