// SPDX-License-Identifier: GPL-3.0-only
// Issue #23: magazine hardware (Classic p. 57) as a paid campaign purchase. An
// extra feed costs $50 (15 lb, one space, one weapon DP) and installs as a
// Trivial job (the p. 41 salvage list names magazines); a selector costs $250
// and installs at Easy (Sacha, 2026-12-23: salvage difficulty). The p. 52
// ten-percent charge applies unless the hardware fills a vacant original slot.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {designFor,execute} from "../module/services/gameplay.mjs";
import {magazineHardwareKey,magazinePlan,magazinePurchaseQuote} from "../module/rules/purchases.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,gun,command,owner,observer} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The fixture's 2d6 always totals 6.
async function armed({mechanic=2,funds=1000,magazines=0,build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=mechanic;game.actors.push(p,a);
  const weapon=await gun(a);
  if(magazines)await weapon.update({"system.magazines":Array.from({length:magazines},(_,n)=>feed(weapon,`feed${n}`)),"system.durability.value":weapon.system.durability.value+magazines,"system.durability.max":weapon.system.durability.max+magazines});
  if(build)await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[]};
  return {p,a,weapon,buy:(hardware,itemId=weapon.id)=>command("purchaseMagazine",a,{itemId,hardware,person:p.id,tools:"basic"})};
}
// The fixture's randomID() is constant, so each extra feed and weapon gets an explicit id.
async function anotherGun(a,id) {
  const [made]=await a.createEmbeddedDocuments("Item",[{...structuredClone(a.items.find(item=>item.type==="weapon")?.toObject?.()??{}),_id:id}],{keepId:true});
  return a.items.get(id)??made;
}
const feed=(weapon,id)=>({id,ammunition:{value:0,max:weapon.system.ammunition.max}});
const installs=a=>a.system.service.log.filter(entry=>entry.operation==="installPart");

test("an extra magazine is bought for $55 and fitted empty to its weapon as a Trivial job",async()=>{
  const {a,weapon,buy}=await armed();
  const dp=weapon.system.durability.max;
  const report=await buy("magazine");
  assert.match(report,/Purchased Extra magazine for Test gun: \$55, including \$5 retrofit surcharge/);
  assert.equal(installs(a).at(-1).success,true);
  assert.equal(weapon.system.magazines.length,1);assert.deepEqual(weapon.system.magazines[0].ammunition,{value:0,max:20});
  assert.equal(weapon.system.durability.max,dp+1);
  assert.equal(fundsBalance(a.system.service),945);assert.equal(a.system.service.salvaged.length,0);
  assert.ok(!a.items.some(item=>item.system.kind==="magazine"),"no separate item is created");
});

test("a new feed resizes an installed cover but a selector needs no extra material",async()=>{
  const {a,weapon,buy}=await armed({build:false});
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"?true:get(s,k);
  await command("configureWeaponCover",a,{itemId:weapon.id,fitted:true});
  await command("build",a);
  const before=designFor(a),quote=magazinePurchaseQuote(weapon,"magazine");
  assert.deepEqual([quote.base,quote.weight,quote.total],[300,65,330]);
  assert.equal(magazinePurchaseQuote(weapon,"selector").total,275);
  await buy("magazine");
  assert.equal(fundsBalance(a.system.service),670);
  assert.equal(designFor(a).weight-before.weight,65+weapon.system.ammoWeight*weapon.system.ammunition.max);
});

test("a magazine selector costs $275 at Easy; a failed roll keeps it paid and one selector at a time is bought",async()=>{
  const {p,a,weapon,buy}=await armed({mechanic:0});
  assert.match(await buy("selector"),/\$275, including \$25 retrofit surcharge/);
  // Mechanic 0 with basic tools needs 9 for Easy.
  assert.equal(installs(a).at(-1).threshold,9);assert.equal(installs(a).at(-1).success,false);
  assert.ok(!weapon.system.magazineSwitch);assert.equal(fundsBalance(a.system.service),725);
  await assert.rejects(buy("selector"),/already waiting in the parts inventory/);
  p.system.mechanic=2;
  await command("service",a,{operation:"installPart",target:`stock:${a.system.service.salvaged[0].inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(weapon.system.magazineSwitch,true);assert.equal(fundsBalance(a.system.service),725);
  await assert.rejects(buy("selector"),/already installed/);
  assert.equal(a.system.service.log.filter(entry=>entry.operation==="purchase").length,1);
});

test("first build records original magazine hardware, and refitting a replacement weapon's vacant slot pays no retrofit charge",async()=>{
  const {a,weapon,buy}=await armed({magazines:1});
  assert.deepEqual(a.system.originalMagazines.slots,[{key:magazineHardwareKey(weapon,"magazine"),count:1}]);
  assert.equal(a.system.originalMagazines.origin,"first-build");
  const replacement=await anotherGun(a,"replacementGun01");
  await command("removeEquipment",a,{itemId:weapon.id});
  await replacement.update({"system.magazines":[]});
  await buy("magazine",replacement.id);
  assert.equal(a.system.service.log.at(-2).retrofitCost,0);assert.equal(fundsBalance(a.system.service),950);
  await buy("magazine",replacement.id);
  assert.equal(a.system.service.log.at(-2).retrofitCost,5);assert.equal(fundsBalance(a.system.service),895);
  assert.equal(replacement.system.magazines.length,2);
});

test("hardware already bought and waiting counts against the original slot",async()=>{
  const {a,weapon}=await armed({magazines:1});
  const replacement=await anotherGun(a,"replacementGun01");
  await command("removeEquipment",a,{itemId:weapon.id});
  await replacement.update({"system.magazines":[]});
  const plan=a.system.originalMagazines;
  assert.equal(magazinePurchaseQuote(replacement,"magazine",{original:plan,installed:a.items.contents,pending:0}).surcharge,0);
  assert.equal(magazinePurchaseQuote(replacement,"magazine",{original:plan,installed:a.items.contents,pending:1}).surcharge,5);
});

test("an older vehicle records its current magazine hardware as a labeled legacy plan",async()=>{
  const {a,buy}=await armed({magazines:2});
  a.system.originalMagazines={recorded:false,origin:"",slots:[]};
  await buy("magazine");
  assert.equal(a.system.originalMagazines.origin,"legacy-current");
  assert.deepEqual(a.system.originalMagazines.slots,[{key:magazineHardwareKey(a.items.find(item=>item.type==="weapon"),"magazine"),count:2}]);
  a.system.originalMagazines={recorded:false,origin:"",slots:[]};
  await command("start");
  assert.equal(a.system.originalMagazines.origin,"legacy-current");
});

test("a saved successful roll whose weapon update was cancelled is finished by installing again, without another roll or feed",async()=>{
  const {p,a,weapon,buy}=await armed();
  const update=weapon.update;let calls=0;
  weapon.update=async function(change){calls++;if(calls===1)return undefined;return update.call(this,change);};
  const report=await buy("magazine");
  assert.match(report,/Installation was not completed: .*not fitted/);
  const entry=a.system.service.salvaged[0];assert.ok(entry.installing?.itemId);
  const rolls=installs(a).length;
  await command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"basic"});
  assert.equal(installs(a).length,rolls,"no second roll");
  assert.equal(weapon.system.magazines.length,1);assert.equal(weapon.system.magazines[0].id,entry.installing.itemId);
  assert.equal(a.system.service.salvaged.length,0);
});

test("magazine hardware is refused for beam and cargo weapons and non-owners, and can't be transferred or fitted once its weapon is gone",async()=>{
  const {p,a,weapon,buy}=await armed({mechanic:0});
  await a.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.laser),_id:"beamWeapon000001",system:{...structuredClone(PRESETS.laser.system),location:"equipment"}}],{keepId:true});
  const beam=a.items.get("beamWeapon000001");
  await assert.rejects(buy("magazine",beam.id),/does not support magazine hardware/);
  await weapon.update({"system.location":"cargo"});
  await assert.rejects(buy("magazine"),/installed weapon/);
  await weapon.update({"system.location":"equipment"});
  await assert.rejects(execute({action:"purchaseMagazine",actorUuid:a.uuid,payload:{itemId:weapon.id,hardware:"magazine",person:p.id,tools:"basic"}},observer),/You must own this vehicle/);
  assert.equal(fundsBalance(a.system.service),1000);
  // A failed Easy selector roll leaves stock bound to the weapon.
  await buy("selector");
  const entry=a.system.service.salvaged[0],other=vehicle("Other",driver("Other driver"));game.actors.push(other);
  await assert.rejects(command("service",a,{operation:"transferStock",target:`stock:${entry.inventoryId}`,destinationUuid:other.uuid}),/bought for a weapon on this vehicle/);
  await command("removeEquipment",a,{itemId:weapon.id});
  p.system.mechanic=2;
  await assert.rejects(command("service",a,{operation:"installPart",target:`stock:${entry.inventoryId}`,person:p.id,tools:"basic"}),/no longer on this vehicle/);
});

test("a feed the design can't carry is refused before any charge, counting feeds already bought for that weapon",async()=>{
  const {a,weapon,buy}=await armed();
  // Fill the design's interior with a weightless part taking every space left.
  const stats=designFor(a);
  await a.createEmbeddedDocuments("Item",[{_id:"spaceFiller00001",name:"Space filler",type:"component",system:{kind:"accessory",location:"equipment",weight:0,cost:0,spaces:stats.spaces-stats.usedSpaces,durability:{value:1,max:1}}}],{keepId:true});
  const filler=a.items.get("spaceFiller00001");
  assert.equal(designFor(a).valid,true);
  await assert.rejects(buy("magazine"),/space/i);
  // With one space free, a feed already bought and waiting for this weapon takes it.
  await filler.update({"system.spaces":filler.system.spaces-1});
  a.system.service.salvaged.push({inventoryId:"waiting-feed",name:"Extra magazine for Test gun",type:"component",system:{kind:"magazine",weaponId:weapon.id,hardwareKey:"waiting",location:"equipment",weight:15,cost:50,spaces:1,durability:{value:1,max:1}}});
  await assert.rejects(buy("magazine"),/space/i);
  assert.equal(fundsBalance(a.system.service),1000);assert.equal(a.system.service.log.length,0);
  // A selector has no weight or space, so it is still bought.
  await buy("selector");
  assert.equal(weapon.system.magazineSwitch,true);
});

test("an encounter in progress refuses a magazine purchase",async()=>{
  const {a,buy}=await armed();
  await command("start");
  await assert.rejects(buy("magazine"),/between encounters/);
  assert.equal(fundsBalance(a.system.service),1000);
});

test("the original hardware plan counts feeds and selectors per weapon slot, leaving out cargo",()=>{
  const weapon=(mount,extra)=>({type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount,location:"equipment",quantity:1,magazines:[],...extra}});
  const front=weapon("front",{magazines:[{id:"a"},{id:"b"}],magazineSwitch:true}),rear=weapon("rear",{magazines:[{id:"c"}]});
  const plan=magazinePlan([front,rear,weapon("front",{location:"cargo",magazines:[{id:"d"}]})]);
  assert.deepEqual(plan.slots,[{key:magazineHardwareKey(front,"magazine"),count:2},{key:magazineHardwareKey(front,"selector"),count:1},{key:magazineHardwareKey(rear,"magazine"),count:1}]);
});
