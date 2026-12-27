// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's ruling of 2026-12-24: after the build, armor points come off into the parts inventory with their
// damage (as #236 stores removed parts) and sell for half of their price less the cost of patching them (Classic p. 52); stored armor goes
// back on a vehicle with the same armor type. Classic p. 41: both are the armor repair roll (Medium), three points a
// successful roll. The record of armor built and paid for moves with the points, so they can't be duplicated.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gm,owner,observer} from "./support/gameplay-fixture.mjs";
import {designFor,execute,encounter,phaseKey,resolveGmQuery} from "../module/services/gameplay.mjs";
import {ARMOR_TYPE_LOCKED,METAL_FINISH_LOCKED} from "../module/rules/armor-type-change.mjs";
import {BODY_LOCKED} from "../module/rules/construction.mjs";
import {ARMOR_EXCEEDS_RECORD} from "../module/rules/record-locks.mjs";
import {armorRemovalPlan,storedArmorFit,storedArmorInstall} from "../module/rules/armor-removal.mjs";
import {metalUnit,plasticUnit} from "../module/rules/armor-type-change.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {CREW_FULL,stockWorkTarget} from "../module/rules/work-crew.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

const FACINGS=["front","rear","left","right","top","underbody"];
const exceeds=error=>error.message===ARMOR_EXCEEDS_RECORD;
const stored=a=>a.system.service.salvaged.filter(entry=>entry.system.kind==="storedArmor");
// The fixture's 2d6 always rolls 6: a Mechanic+3 passes Medium (5), an unskilled Mechanic fails it (11).
async function car({skill=3,build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=skill;game.actors.push(p,a);
  if(build)await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}
async function cycle() {
  const p=driver("Rider"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:4,max:4,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}
const takeOff=(a,payload,args)=>command("service",a,{...payload,operation:"removeArmor",section:"body",facing:"front",layer:"plastic",points:3,...args});
const putOn=(a,payload,entry)=>command("service",a,{...payload,operation:"installPart",target:`stock:${entry.inventoryId}`});

// --- Taking armor off ------------------------------------------------------------------------------------------------
test("taking points off moves them, the record and the inventory entry in one write; the vehicle still builds and starts",async()=>{
  const {a,payload}=await car();
  const {max,value}=a.system.armor.front,record=a.system.installedArmor.body.front.plastic;
  const report=await takeOff(a,payload);
  assert.match(report,/taken off .* into its parts inventory \(3 intact\)/);
  assert.deepEqual([a.system.armor.front.max,a.system.armor.front.value,a.system.installedArmor.body.front.plastic],[max-3,value-3,record-3]);
  const [entry]=stored(a),unit=plasticUnit(a.system.design,"body","plastic");
  assert.equal(entry.name,"Stored plastic armor (front, 3 points)");
  assert.deepEqual([entry.storedArmor.points,entry.system.durability,entry.system.cost,entry.system.location],[3,{value:3,max:3},Math.round(unit.cost*3*100)/100,"cargo"]);
  assert.equal(a.system.service.log.at(-1).operation,"removeArmor");
  assert.equal(fundsBalance(a.system.service),5000,"nothing is charged");
  await command("build",a);await command("start",a);
  assert.equal(encounter().active,true);
});

test("intact points come off first: the facing keeps its damage, and holes taken off are stored as damage",async()=>{
  const {a,payload}=await car();
  a.system.armor.front.value=a.system.armor.front.max-2;// 2 points destroyed
  const max=a.system.armor.front.max;
  await takeOff(a,payload);
  assert.deepEqual([a.system.armor.front.max,a.system.armor.front.value],[max-3,max-5],"still 2 points short");
  assert.deepEqual(stored(a)[0].system.durability,{value:3,max:3});
  // A facing with 1 intact point of 4: 3 come off, 1 of them intact.
  a.system.armor.rear.max=4;a.system.armor.rear.value=1;
  await takeOff(a,payload,{facing:"rear"});
  assert.deepEqual([a.system.armor.rear.max,a.system.armor.rear.value],[1,0]);
  assert.deepEqual(stored(a)[1].system.durability,{value:1,max:3});
});

test("each roll takes up to three points; the report says how many requested points are still on",async()=>{
  const {a,payload}=await car();
  const max=a.system.armor.front.max;
  assert.match(await takeOff(a,payload,{points:5}),/2 of the requested points are still on; each roll takes up to three\./);
  assert.equal(a.system.armor.front.max,max-3);
});

test("a failed roll spends the time and moves nothing",async()=>{
  const {a,payload}=await car({skill:0});
  const before=structuredClone([a.system.armor,a.system.installedArmor]);
  assert.match(await takeOff(a,payload),/failed \(6 against 11\)/);
  assert.deepEqual([a.system.armor,a.system.installedArmor],before);
  assert.equal(stored(a).length,0);
  assert.ok(a.system.service.minutes>0);
});

test("armor typed in over its record can't be taken off into the inventory",async()=>{
  const {a,payload}=await car();
  a.system.armor.front.max+=6;a.system.armor.front.value+=6;
  await assert.rejects(takeOff(a,payload),exceeds);
  assert.equal(stored(a).length,0);
});

test("taking armor off is refused before the first build, for a non-owner, on an empty layer and on a cycle's side",async()=>{
  const {a,payload}=await car({build:false});
  await assert.rejects(takeOff(a,payload),/Before the first build, armor is a design choice/);
  const {a:built,payload:pay}=await car();
  await assert.rejects(execute({action:"service",actorUuid:built.uuid,payload:{phase:phaseKey(encounter()),...pay,operation:"removeArmor",facing:"front",layer:"plastic",points:3}},observer),/You must own this vehicle/);
  await assert.rejects(takeOff(built,pay,{layer:"metal"}),/has no metal armor to take off/);
  const {a:bike,payload:bikePay}=await cycle();
  await assert.rejects(takeOff(bike,bikePay,{facing:"left"}),/armor facing/);
});

test("points taken off can't be typed back in: the record went down with them",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  a.system.armor.front.max+=3;a.system.armor.front.value+=3;
  await assert.rejects(command("build",a),exceeds);
  await assert.rejects(command("start",a),exceeds);
});

test("stored armor sells for half of its price less the shop price of patching its holes (Classic p. 52)",async()=>{
  const {a,payload}=await car();
  a.system.armor.rear.max=4;a.system.armor.rear.value=1;a.system.installedArmor.body.rear.plastic=4;
  await takeOff(a,payload,{facing:"rear"});
  const [entry]=stored(a),before=fundsBalance(a.system.service);
  // 1 of 3 points intact: two holes at $50 each to patch.
  const price=Math.round(Math.max(0,entry.system.cost-100)/2*100)/100;
  assert.match(await resolveGmQuery({action:"sellInventory",actorUuid:a.uuid,payload:{target:`stock:${entry.inventoryId}`}},{user:gm}),new RegExp(`\\$${price}`));
  assert.equal(fundsBalance(a.system.service),before+price);
});

// --- Putting stored armor back on ----------------------------------------------------------------------------------
test("stored armor goes back on its facing with its record, and leaves the inventory",async()=>{
  const {a,payload}=await car();
  const {max,value}=a.system.armor.front,record=a.system.installedArmor.body.front.plastic;
  await takeOff(a,payload);
  assert.match(await putOn(a,payload,stored(a)[0]),/Installed 3 stored plastic armor points on the front \(3 intact\)/);
  assert.deepEqual([a.system.armor.front.max,a.system.armor.front.value,a.system.installedArmor.body.front.plastic],[max,value,record]);
  assert.equal(stored(a).length,0);
  assert.equal(a.system.service.log.at(-1).operation,"installStoredArmor");
  await command("build",a);
});

test("damaged stored armor goes on damaged: its intact points first, then its holes",async()=>{
  const {a,payload}=await car();
  a.system.armor.rear.max=4;a.system.armor.rear.value=1;
  await takeOff(a,payload,{facing:"rear"});
  await putOn(a,payload,stored(a)[0]);
  assert.deepEqual([a.system.armor.rear.max,a.system.armor.rear.value],[4,1]);
});

test("a failed installation keeps the stored armor and changes no points",async()=>{
  const {a,p,payload}=await car();
  await takeOff(a,payload);
  const armor=structuredClone(a.system.armor);p.system.mechanic=0;
  assert.match(await putOn(a,payload,stored(a)[0]),/installation failed \(6 against 11\).*stays in the parts inventory/);
  assert.deepEqual(a.system.armor,armor);
  assert.equal(stored(a).length,1);
});

test("stored armor goes on another vehicle with the same body and armor type, raising that vehicle's record",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  const {a:other,payload:otherPay}=await car();
  const [entry]=a.system.service.salvaged.splice(0,1);// as a finished transfer leaves it
  other.system.service.salvaged.push(entry);
  const max=other.system.armor.front.max,record=other.system.installedArmor.body.front.plastic;
  await putOn(other,otherPay,entry);
  assert.deepEqual([other.system.armor.front.max,other.system.installedArmor.body.front.plastic],[max+3,record+3]);
  await command("build",other);
});

test("stored armor of another type, finish, body or sidecar frame is refused",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  const [entry]=stored(a);
  const system=a.system;
  assert.throws(()=>storedArmorFit(entry,{...system,design:{...system.design,armorType:"fireproof"}}),/is plastic armor; this vehicle's armor is fireproof.*only through an armor type change/);
  assert.throws(()=>storedArmorFit(entry,{...system,design:{...system.design,body:"van"}}),/fits only the same body/);
  const metal={...entry,storedArmor:{...entry.storedArmor,layer:"metal",armorType:"metal",metalFinish:"reflective"}};
  assert.throws(()=>storedArmorFit(metal,system),/has a reflective finish; this vehicle's metal is plain/);
  assert.throws(()=>storedArmorFit({...entry,storedArmor:{...entry.storedArmor,section:"sidecar",frame:"lightSidecar"}},system),/no attached sidecar/);
  const sidecarEntry={...entry,storedArmor:{...entry.storedArmor,section:"sidecar",frame:"lightSidecar"}};
  assert.throws(()=>storedArmorFit(sidecarEntry,{...system,design:{...system.design,sidecar:"heavySidecar"},sidecar:{attached:true}}),/made for a lightSidecar sidecar and fits only the same sidecar frame/);
  await assert.rejects(command("service",a,{...payload,operation:"installPart",target:"stock:missing"}),/has changed; select it again/);
});

test("installing stored armor that the design can't carry is refused before the roll",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  const [entry]=stored(a);
  // Load the front up to the most the design still carries, so only the stored points tip it over.
  const passes=extra=>designFor(a,undefined,{armor:{...a.system.armor,front:{...a.system.armor.front,max:a.system.armor.front.max+extra,value:a.system.armor.front.value+extra}},sidecarArmor:a.system.sidecarArmor}).valid;
  let extra=0;while(passes(extra+1))extra++;
  assert.ok(extra>0&&passes(extra)&&!passes(extra+3));
  a.system.armor.front.max+=extra;a.system.armor.front.value+=extra;a.system.installedArmor.body.front.plastic+=extra;
  const minutes=a.system.service.minutes;
  await assert.rejects(putOn(a,payload,entry),/Maximum chassis load exceeded/);
  assert.equal(a.system.service.minutes,minutes,"no roll was made");
  assert.equal(stored(a).length,1);
});

// Pre-review: an edited design must not price or match armor as something it is not.
test("armor is neither taken off nor put on while the design's body, armor type or metal finish differs from the built one",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  const [entry]=stored(a);
  for(const [change,message] of [[{armorType:"fireproof"},ARMOR_TYPE_LOCKED],[{metalFinish:"reflective"},METAL_FINISH_LOCKED],[{body:"van"},BODY_LOCKED]]) {
    const design=a.system.design;a.system.design={...design,...change};
    await assert.rejects(takeOff(a,payload),error=>error.message===message,JSON.stringify(change));
    await assert.rejects(putOn(a,payload,entry),error=>error.message===message,JSON.stringify(change));
    a.system.design=design;
  }
  assert.equal(stored(a).length,1);
});

test("stored armor goes on only after the first build",async()=>{
  const {a,payload}=await car();
  await takeOff(a,payload);
  const {a:fresh,payload:freshPay}=await car({build:false});
  const [entry]=a.system.service.salvaged.splice(0,1);fresh.system.service.salvaged.push(entry);
  await assert.rejects(putOn(fresh,freshPay,entry),/Before the first build, armor is a design choice/);
});

test("metal armor comes off named and priced by its finish, sells, and goes back on only where the metal has that finish",async()=>{
  const {a,payload}=await car();
  // A built vehicle with 4 points of reflective metal on the front, 1 destroyed.
  Object.assign(a.system.armor.front,{metal:3,metalMax:4});a.system.installedArmor.body.front.metal=4;
  a.system.design.metalFinish="reflective";a.system.armorTypes.bodyMetal="reflective";
  await takeOff(a,payload,{layer:"metal"});
  assert.deepEqual([a.system.armor.front.metalMax,a.system.armor.front.metal,a.system.installedArmor.body.front.metal],[1,0,1]);
  const [entry]=stored(a),unit=metalUnit(a.system.design,"body","reflective");
  assert.equal(entry.name,"Stored reflective metal armor (front, 3 points)");
  assert.deepEqual([entry.storedArmor.metalFinish,entry.system.durability,entry.system.cost],["reflective",{value:3,max:3},Math.round(unit.cost*3*100)/100]);
  assert.throws(()=>storedArmorFit(entry,{...a.system,design:{...a.system.design,metalFinish:"plain"}}),/has a reflective finish; this vehicle's metal is plain/);
  await putOn(a,payload,entry);
  assert.deepEqual([a.system.armor.front.metalMax,a.system.armor.front.metal,a.system.installedArmor.body.front.metal],[4,3,4]);
  await command("build",a);
  // A second removal, undamaged, sells for half its price.
  await takeOff(a,payload,{layer:"metal",points:1});
  const [one]=stored(a),before=fundsBalance(a.system.service),price=Math.round(one.system.cost/2*100)/100;
  await resolveGmQuery({action:"sellInventory",actorUuid:a.uuid,payload:{target:`stock:${one.inventoryId}`}},{user:gm});
  assert.equal(fundsBalance(a.system.service),before+price);
});

test("a stored entry larger than one roll goes on three points at a time, its price and damage shrinking with it",()=>{
  const entry={inventoryId:"x",name:"Stored plastic armor (front, 5 points)",type:"component",storedArmor:{section:"body",facing:"front",armorType:"plastic",points:5,body:"midsize"},system:{kind:"storedArmor",location:"cargo",cost:50,weight:25,spaces:0,durability:{value:2,max:5}}};
  const step=storedArmorInstall(entry,{points:5,intact:2});
  assert.deepEqual([step.applied,step.intactApplied],[3,2]);
  assert.equal(step.remaining.name,"Stored plastic armor (front, 2 points)");
  assert.deepEqual([step.remaining.storedArmor.points,step.remaining.system.cost,step.remaining.system.weight,step.remaining.system.durability],[2,20,10,{value:0,max:2}]);
  assert.equal(storedArmorInstall(step.remaining,{points:2,intact:0}).remaining,null);
});

test("sidecar armor comes off and goes back on the sidecar, with the sidecar's record",async()=>{
  const {a,payload}=await cycle();
  await takeOff(a,payload,{section:"sidecar",facing:"left",points:2});
  assert.deepEqual([a.system.sidecarArmor.left.max,a.system.installedArmor.sidecar.left.plastic],[2,2]);
  const [entry]=stored(a);
  assert.equal(entry.name,"Stored plastic armor (sidecar left, 2 points)");
  await putOn(a,payload,entry);
  assert.deepEqual([a.system.sidecarArmor.left.max,a.system.installedArmor.sidecar.left.plastic],[4,4]);
  await command("build",a);
});

test("the removal plan reads only whole points and the layer's own price",()=>{
  const system={design:{body:"midsize",armorType:"fireproof"},armor:{front:{max:7,value:7,metal:0,metalMax:0}}};
  const plan=armorRemovalPlan({system,facing:"front",points:3,inventoryId:"i"});
  assert.deepEqual([plan.taken,plan.intact,plan.max,plan.value],[3,3,4,4]);
  assert.equal(plan.entry.name,"Stored fireproof armor (front, 3 points)");
  assert.equal(plan.entry.system.cost,Math.round(plasticUnit(system.design,"body","fireproof").cost*3*100)/100);
});

test("putting stored armor back is work on its facing, so a fourth mechanic waits for the next hour (Classic p. 41, #37)",async()=>{
  const {a,payload}=await car(),others=["Two","Three","Four"].map(name=>{const person=driver(name);person.system.mechanic=3;game.actors.push(person);return person;});
  await takeOff(a,payload);
  for(const person of others.slice(0,2))await takeOff(a,{...payload,person:person.id},{points:1});
  const [entry]=stored(a),fourth={...payload,person:others[2].id},before=a.system.service.log.length;
  await assert.rejects(putOn(a,fourth,entry),{message:CREW_FULL});
  assert.equal(a.system.service.log.length,before);
  await putOn(a,{...fourth,newHour:true},entry);
  assert.equal(a.system.service.log.at(-1).workItem,"armor:front");
  assert.equal(stockWorkTarget({salvaged:[{inventoryId:"side",storedArmor:{section:"sidecar",facing:"left"}},{storedArmor:{section:"body",facing:"rear"}}]},"stock:side"),"sidecar:left");
  assert.equal(stockWorkTarget({salvaged:[{storedArmor:{section:"body",facing:"rear"}}]},"stock:legacy-0"),"armor:rear");
  assert.equal(stockWorkTarget({salvaged:[{inventoryId:"gun"}]},"stock:gun"),"stock:gun");
});
