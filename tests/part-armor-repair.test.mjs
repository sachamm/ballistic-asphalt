// SPDX-License-Identifier: GPL-3.0-only
// Issue #592: worn armor on fitted parts (component armor, armored hubs, weapon pods and car-top carriers; Compendium
// 1990 pp. 83, 85, 88) is patched as vehicle armor is (Classic 2014 pp. 41, 48, 52): a Medium job, 3 points a roll,
// $50 a point times the repair multiplier, a third off for the owner's mechanic; a shop mends it all at full price.
// The fixture's 2d6 always rolls 6, so a Mechanic +3 passes.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,gm} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {partArmorRepair,repairablePartArmorTargets} from "../module/rules/part-armor-repair.mjs";
import {metalRepairMultiplier} from "../module/rules/metal-finish.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);});

async function outfitted({armorType="plastic"}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;a.system.design.armorType=armorType;game.actors.push(p,a);
  const weapon=await gun(a);
  await command("configureComponentArmor",a,{itemId:weapon.id,points:4});
  await command("configureWheelHub",a,{corner:"front-left",points:3});
  await command("configureWeaponPods",a,{size:1,armor:4});
  await command("configureCarrier",a,{size:2,armor:{front:3,rear:0,left:0,right:0,top:2}});
  await command("build",a);
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[],replacements:[]};
  const find=kind=>a.items.find(item=>item.system.kind===kind);
  return {p,a,weapon,hub:find("wheelHub"),pod:a.items.find(item=>item.system.kind==="weaponPod"&&item.system.mount==="left"),carrier:find("carTopCarrier"),mech:{person:p.id,tools:"basic"}};
}

test("the sheet lists each fitted part's armor for repair",async()=>{
  const {a,weapon,hub,pod,carrier}=await outfitted();
  const values=repairablePartArmorTargets(a.items.contents).map(target=>target.value);
  for(const value of [`part:${weapon.id}:component`,`part:${hub.id}:hub`,`part:${pod.id}:pod`,`part:${carrier.id}:carrier:front`,`part:${carrier.id}:carrier:top`])assert.ok(values.includes(value),value);
  assert.equal(values.includes(`part:${carrier.id}:carrier:rear`),false,"a side with no armor has nothing to repair");
});

test("component armor is patched 3 points a roll at $50 a point, less a third",async()=>{
  const {a,weapon,mech}=await outfitted();
  await weapon.update({"system.componentArmor.value":0});
  const report=await command("service",a,{...mech,operation:"repair",target:`part:${weapon.id}:component`});
  assert.match(report,/component armor: repair succeeded/);
  assert.equal(weapon.system.componentArmor.value,3);
  assert.equal(a.system.service.log.at(-1).cost,100);assert.equal(fundsBalance(a.system.service),1900);
  await command("service",a,{...mech,operation:"repair",target:`part:${weapon.id}:component`});
  assert.equal(weapon.system.componentArmor.value,4);
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:`part:${weapon.id}:component`}),/undamaged/);
});

test("hub armor takes the vehicle's armor type's repair price, and its hub works again",async()=>{
  const {a,hub,mech}=await outfitted({armorType:"fireproof"});
  await hub.update({"system.guardArmor.value":0,"system.durability.value":0});
  await command("service",a,{...mech,operation:"repair",target:`part:${hub.id}:hub`});
  assert.deepEqual([hub.system.guardArmor.value,hub.system.durability.value],[3,1]);
  // 3 points x $50 x 2 (fireproof), less a third.
  assert.equal(a.system.service.log.at(-1).cost,200);
});

test("a shop mends pod and carrier armor in full; a torn-off pod and a decoy hub are refused",async()=>{
  const {a,pod,carrier,hub}=await outfitted();
  await pod.update({"system.guardArmor.value":1});
  assert.match(await command("service",a,{operation:"repair",target:`part:${pod.id}:pod`,venue:"shop"}),/pod armor|armor: repaired in full by a shop/);
  assert.equal(pod.system.guardArmor.value,4);assert.equal(fundsBalance(a.system.service),1850);
  await carrier.update({"system.carrierArmor.front.value":0});
  await command("service",a,{operation:"repair",target:`part:${carrier.id}:carrier:front`,venue:"shop"});
  assert.equal(carrier.system.carrierArmor.front.value,3);assert.equal(carrier.system.carrierArmor.top.value,2);
  assert.equal(fundsBalance(a.system.service),1700);
  await pod.update({"system.durability.value":0});
  assert.throws(()=>partArmorRepair(a.items.contents,a.system.design,`part:${pod.id}:pod`),/is off the vehicle; refit it/);
  await hub.update({"system.guardFake":true});
  assert.throws(()=>partArmorRepair(a.items.contents,a.system.design,`part:${hub.id}:hub`),/A decoy hub has no armor to repair/);
  assert.throws(()=>partArmorRepair(a.items.contents,a.system.design,`part:${carrier.id}:carrier:rear`),/no armor on its rear/);
  assert.throws(()=>partArmorRepair(a.items.contents,a.system.design,`part:${carrier.id}:hub`),/Choose an armored hub/);
  await assert.rejects(command("service",a,{operation:"juryRig",target:`part:${carrier.id}:carrier:top`,person:a.system.crew[0].actorId}),/Armor supports repair only/);
});

test("the service explanation gives the same refusals and prices",async()=>{
  const {p,a,weapon}=await outfitted();
  const view=extra=>serviceBlocker({vehicle:a,user:gm,active:false,operation:"repair",target:`part:${weapon.id}:component`,tools:"basic",items:a.items.contents,system:a.system,mechanic:p,...extra});
  assert.match(view({}).reason,/undamaged/);
  await weapon.update({"system.componentArmor.value":1});
  assert.equal(view({}),null);
  a.system.service.funds=50;
  assert.match(view({}).reason,/Repair parts require \$100/);
});

test("linked weapons share space but each repair changes and charges for only the selected weapon",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await gun(a);await gun(a);
  const [first,second]=a.items.filter(item=>item.type==="weapon");
  await a.createEmbeddedDocuments("Item",[{name:"Link",type:"component",system:{kind:"weaponLink",location:"equipment",spaces:0,weight:0,cost:50,quantity:1,durability:{value:1,max:1}}}]);
  await command("configureLink",a,{itemId:a.items.at(-1).id,members:[first.id,second.id]});
  await command("configureComponentArmor",a,{itemId:first.id,points:4,linked:true});
  await command("build",a);
  a.system.service={funds:200,minutes:0,log:[],salvaged:[],replacements:[]};
  await first.update({"system.componentArmor.value":1});
  await second.update({"system.componentArmor.value":3});
  const targets=repairablePartArmorTargets(a.items.contents);
  for(const weapon of [first,second])assert.ok(targets.some(t=>t.value===`part:${weapon.id}:component`&&t.label.includes(`${weapon.system.componentArmor.value}/4`)));
  await command("service",a,{operation:"repair",target:`part:${second.id}:component`,venue:"shop"});
  assert.deepEqual([first.system.componentArmor.value,second.system.componentArmor.value,fundsBalance(a.system.service)],[1,4,150]);
});

test("a pending launcher replacement cannot consume funds for armor it would overwrite",async()=>{
  const {a,weapon}=await outfitted();
  await weapon.update({"system.componentArmor.value":1});
  a.system.service.replacements=[{itemId:weapon.id}];
  const order={operation:"repair",target:`part:${weapon.id}:component`,venue:"shop"};
  const view=serviceBlocker({vehicle:a,user:gm,active:false,items:a.items.contents,system:a.system,...order});
  assert.match(view.reason,/pending launcher/);
  await assert.rejects(command("service",a,order),/pending launcher/);
  assert.equal(fundsBalance(a.system.service),2000);
  assert.equal(weapon.system.componentArmor.value,1);
});

test("a metal hub is mended at the metal finish's price",async()=>{
  const {a,hub,mech}=await outfitted();
  await hub.update({"system.guardArmor":{value:0,max:0},"system.guardMetal":{value:0,max:2},"system.durability.value":0});
  assert.ok(repairablePartArmorTargets(a.items.contents).some(target=>target.value===`part:${hub.id}:hub`));
  const plan=partArmorRepair(a.items.contents,a.system.design,`part:${hub.id}:hub`);
  assert.deepEqual([plan.resource,plan.multiplier],[{value:0,max:2},metalRepairMultiplier("plain")]);
  assert.equal(partArmorRepair(a.items.contents,{...a.system.design,metalFinish:"reflective"},`part:${hub.id}:hub`).multiplier,metalRepairMultiplier("reflective"));
  await command("service",a,{...mech,operation:"repair",target:`part:${hub.id}:hub`});
  assert.deepEqual([hub.system.guardMetal.value,hub.system.guardArmor.value,hub.system.durability.value],[2,0,1]);
});
