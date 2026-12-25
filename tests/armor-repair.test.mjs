// SPDX-License-Identifier: GPL-3.0-only
// Issue #275: repairing metal armor on a vehicle's facings, and an attached sidecar's armor (Classic 2014 pp. 41, 48,
// 49 and 52). "Reweld or patch armor" is Medium and restores 3 points a roll; a point costs $50 times the armor's cost
// modifier, less a third for the vehicle's own mechanic. The fixture's 2d6 always rolls 6, so a Mechanic+3 passes.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {encounter,execute,phaseKey} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {facingArmorRepair,repairableArmorTargets,METAL_RECORD_MISSING,METAL_RECORD_REMEDY} from "../module/rules/armor-repair.mjs";
import {ARMOR_EXCEEDS_RECORD} from "../module/rules/record-locks.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

const FACINGS=["front","rear","left","right","top","underbody"];
// A built car with 6 points of metal on its front, the metal in its armor record.
async function metalCar({finish="plain",build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design.metalFinish=finish;
  Object.assign(a.system.armor.front,{metal:6,metalMax:6});
  if(build)await command("build",a);
  a.system.service={funds:2000,minutes:0,log:[],salvaged:[]};
  return {p,a,mech:{person:p.id,tools:"basic"}};
}
const as=(user,actor,payload)=>execute({action:"service",actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),operation:"repair",...payload}},user);

test("rewelding metal on a facing restores 3 points a roll at the metal repair price, up to the installed points",async()=>{
  const {a,mech}=await metalCar();
  a.system.armor.front.metal=2;
  const report=await command("service",a,{...mech,operation:"repair",target:"armor:front:metal"});
  assert.match(report,/^front metal armor: repair succeeded/);
  assert.equal(a.system.armor.front.metal,5);
  // 3 points x $50 x 2.5, less a third.
  assert.equal(a.system.service.log.at(-1).cost,250);assert.equal(fundsBalance(a.system.service),1750);
  assert.equal(a.system.armor.front.value,20,"the plastic layer is untouched");
  // The last point: only what is missing is restored and paid for.
  await command("service",a,{...mech,operation:"repair",target:"armor:front:metal"});
  assert.equal(a.system.armor.front.metal,6);assert.equal(a.system.service.log.at(-1).cost,83.33);
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"armor:front:metal"}),/undamaged/);
  // Metal worn to nothing can be rewelded too, as plastic can be patched from zero.
  a.system.armor.front.metal=0;
  await command("service",a,{...mech,operation:"repair",target:"armor:front:metal"});
  assert.equal(a.system.armor.front.metal,3);
});

test("laser-reflective metal repairs at twice the plain metal price",async()=>{
  const {a,mech}=await metalCar({finish:"reflective"});
  a.system.armor.front.metal=3;
  await command("service",a,{...mech,operation:"repair",target:"armor:front:metal"});
  assert.equal(a.system.armor.front.metal,6);assert.equal(a.system.service.log.at(-1).cost,500);
});

test("a repair restores only points the armor record shows were built or bought",async()=>{
  const {a,mech}=await metalCar();
  // Typed-in installed points over the record are refused, whichever layer.
  Object.assign(a.system.armor.front,{metal:2,metalMax:9});
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"armor:front:metal"}),error=>error.message===ARMOR_EXCEEDS_RECORD);
  Object.assign(a.system.armor.front,{metal:2,metalMax:6});
  Object.assign(a.system.armor.rear,{value:10,max:25});
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"armor:rear"}),error=>error.message===ARMOR_EXCEEDS_RECORD);
  // An older vehicle with no record yet can't show its metal was bought.
  delete a.system.installedArmor;
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"armor:front:metal"}),error=>error.message===`${METAL_RECORD_MISSING} ${METAL_RECORD_REMEDY}`);
  const {a:unbuilt,mech:other}=await metalCar({build:false});unbuilt.system.armor.front.metal=3;
  await assert.rejects(command("service",unbuilt,{...other,operation:"repair",target:"armor:front:metal"}),error=>error.message===`${METAL_RECORD_MISSING} ${METAL_RECORD_REMEDY}`);
  // A facing with no metal has nothing to reweld.
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"armor:rear:metal"}),/The rear facing has no metal armor to repair/);
  assert.equal(a.system.service.log.length,0,"nothing was attempted");
});

test("owners and the GM repair metal armor, with any tools including a garage; a non-owner is refused",async()=>{
  const {a,mech}=await metalCar();
  a.system.armor.front.metal=0;
  await assert.rejects(as(observer,a,{...mech,target:"armor:front:metal"}),/You must own this vehicle/);
  assert.equal(a.system.armor.front.metal,0);
  assert.match(await as(owner,a,{...mech,tools:"garage",target:"armor:front:metal"}),/Garage tools were used/);
  assert.equal(a.system.armor.front.metal,3);
  await as(gm,a,{...mech,tools:"mini",target:"armor:front:metal"});
  assert.equal(a.system.armor.front.metal,6);
});

// A heavy cycle with a heavy sidecar on the right carrying plastic and metal armor.
async function sidecarCycle({armorType="plastic",finish="plain"}={}) {
  const p=driver("Rider"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:armorType,sidecarMetalFinish:finish};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:side==="right"?6:0,max:side==="right"?6:0,metal:side==="right"?3:0,metalMax:side==="right"?3:0}]));
  game.actors.push(p,a);
  await command("build",a);
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  return {p,a,mech:{person:p.id,tools:"basic"}};
}

test("an attached sidecar's plastic and metal armor are repaired at their own type and finish",async()=>{
  const {a,mech}=await sidecarCycle({armorType:"fireproof",finish:"reflective"});
  Object.assign(a.system.sidecarArmor.right,{value:1,metal:0});
  assert.match(await command("service",a,{...mech,operation:"repair",target:"sidecar:right"}),/^sidecar right armor: repair succeeded/);
  // Fireproof plastic repairs at twice the price: 3 x $50 x 2, less a third.
  assert.equal(a.system.sidecarArmor.right.value,4);assert.equal(a.system.service.log.at(-1).cost,200);
  assert.match(await command("service",a,{...mech,operation:"repair",target:"sidecar:right:metal"}),/^sidecar right metal armor: repair succeeded/);
  // Finished metal: 3 x $50 x 2.5 x 2, less a third.
  assert.equal(a.system.sidecarArmor.right.metal,3);assert.equal(a.system.service.log.at(-1).cost,500);
  assert.equal(a.system.armor.front.value,10,"the cycle's own armor is untouched");
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"sidecar:left"}),/The sidecar left facing has no plastic armor to repair/);
  // The sidecar's cells of the armor record bound its repairs too.
  Object.assign(a.system.sidecarArmor.right,{metal:1,metalMax:5});
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"sidecar:right:metal"}),error=>error.message===ARMOR_EXCEEDS_RECORD);
  assert.throws(()=>facingArmorRepair(a.system,"guard:right:metal"),/Choose an armor facing/);
});

test("sidecar armor can't be repaired without an attached sidecar",async()=>{
  const {a,mech}=await sidecarCycle();
  a.system.sidecarArmor.right.value=2;
  a.system.sidecar={...(a.system.sidecar??{}),attached:false};
  await assert.rejects(command("service",a,{...mech,operation:"repair",target:"sidecar:right"}),/The sidecar is detached/);
  const {a:car,mech:carMech}=await metalCar();
  await assert.rejects(command("service",car,{...carMech,operation:"repair",target:"sidecar:front"}),/This vehicle has no sidecar/);
  await assert.rejects(command("service",car,{...carMech,operation:"salvage",target:"armor:front:metal"}),/Armor supports repair only/);
  await assert.rejects(command("service",car,{...carMech,operation:"repair",target:"armor:front:plastic"}),/armor layer/);
});

test("the readiness explanation gives the service's own refusal and none for a legal repair",async()=>{
  const {a,p}=await metalCar();
  const explain=target=>serviceBlocker({operation:"repair",target,tools:"basic",tire:0,user:gm,vehicle:a,active:false,system:a.system,items:a.items.contents,mechanic:p,vehicleUuid:a.uuid,designFor:()=>({valid:true,errors:[]})});
  assert.deepEqual(explain("armor:front:metal"),{reason:"This component is undamaged.",remedy:""});
  a.system.armor.front.metal=1;
  assert.equal(explain("armor:front:metal"),null);
  delete a.system.installedArmor;
  // The sheet names the step that clears it: rebuild, or start an encounter.
  assert.deepEqual(explain("armor:front:metal"),{reason:METAL_RECORD_MISSING,remedy:METAL_RECORD_REMEDY});
  assert.match(METAL_RECORD_REMEDY,/^Rebuild it or start an encounter/);
  // The pure rule names what it repairs.
  a.system.installedArmor={recorded:true,body:{front:{plastic:20,metal:6}},sidecar:{}};
  assert.deepEqual(facingArmorRepair(a.system,"armor:front:metal"),{section:"body",facing:"front",layer:"metal",resource:{value:1,max:6},multiplier:2.5,label:"front metal armor",path:"system.armor.front.metal"});
});

test("the sheet lists metal only where it is installed, sidecar armor only on an attached sidecar, and each value is a repair the service makes",async()=>{
  const {a,mech}=await metalCar();
  assert.deepEqual(repairableArmorTargets(a.system),[{value:"armor:front:metal",label:"front metal armor"}]);
  const {a:cycle,mech:rider}=await sidecarCycle();
  Object.assign(cycle.system.armor.rear,{metal:2,metalMax:2});
  cycle.system.installedArmor.body.rear.metal=2;
  const listed=repairableArmorTargets(cycle.system);
  assert.deepEqual(listed.map(entry=>entry.value),["armor:rear:metal","sidecar:right","sidecar:right:metal"]);
  assert.deepEqual(listed.map(entry=>entry.label),["rear metal armor","sidecar right armor","sidecar right metal armor"]);
  // Each listed target, once damaged, is repaired by the service.
  Object.assign(cycle.system.armor.rear,{metal:0});Object.assign(cycle.system.sidecarArmor.right,{value:3,metal:0});
  for(const {value} of listed)assert.match(await command("service",cycle,{...rider,operation:"repair",target:value}),/repair succeeded/);
  assert.deepEqual([cycle.system.armor.rear.metal,cycle.system.sidecarArmor.right.value,cycle.system.sidecarArmor.right.metal],[2,6,3]);
  // A detached sidecar, or none, lists no sidecar armor.
  cycle.system.sidecar={...cycle.system.sidecar,attached:false};
  assert.deepEqual(repairableArmorTargets(cycle.system).map(entry=>entry.value),["armor:rear:metal"]);
  cycle.system.sidecar.attached=true;cycle.system.design.sidecar="";
  assert.deepEqual(repairableArmorTargets(cycle.system).map(entry=>entry.value),["armor:rear:metal"]);
  assert.deepEqual(repairableArmorTargets({}),[]);
});

test("a sidecar frame and sidecar armor bought after the build raise the armor record, so that armor can be repaired",async()=>{
  const p=driver("Rider"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds:10000,minutes:0,log:[],salvaged:[]};
  const mech={person:p.id,tools:"basic"};
  assert.match(await command("purchaseSidecar",a,{...mech,frame:"heavySidecar",side:"right"}),/installPart succeeded/);
  assert.match(await command("purchaseArmor",a,{...mech,section:"sidecar",facing:"right",layer:"plastic",points:3}),/Installed 3 plastic armor points/);
  assert.match(await command("purchaseArmor",a,{...mech,section:"sidecar",facing:"right",layer:"metal",points:3}),/Installed 3 metal armor points/);
  assert.deepEqual(a.system.installedArmor.sidecar.right,{plastic:3,metal:3},"the purchases raised the record");
  Object.assign(a.system.sidecarArmor.right,{value:0,metal:1});
  assert.match(await command("service",a,{...mech,operation:"repair",target:"sidecar:right"}),/^sidecar right armor: repair succeeded/);
  assert.match(await command("service",a,{...mech,operation:"repair",target:"sidecar:right:metal"}),/^sidecar right metal armor: repair succeeded/);
  assert.deepEqual({value:a.system.sidecarArmor.right.value,metal:a.system.sidecarArmor.right.metal},{value:3,metal:3});
});
