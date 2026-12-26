// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 86: decoy wheel shrouds and hubs (#27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {DECOY_GUARD,isDecoyGuard,wheelguardConstruction,workingWheelguards} from "../module/rules/wheelguards.mjs";
import {HUB_KIND,hubConstruction,hubRows} from "../module/rules/armored-hubs.mjs";
import {equipmentHandling} from "../module/rules/equipment.mjs";
import {armorTypeChangePlan} from "../module/rules/armor-type-change.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command,owner} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

const car={body:"midsize",armorType:"plastic",wheels:4};
const shroud=(corner,extra={})=>({id:`shroud-${corner}`,type:"component",system:{kind:"wheelguard",location:"equipment",guardCorner:corner,armorType:"plastic",guardArmor:{value:1,max:1},guardMetal:{value:0,max:0},guardRaised:true,guardFake:true,quantity:1,durability:{value:1,max:1},...extra}});
const hub=(corner,extra={})=>({id:`hub-${corner}`,type:"component",system:{kind:HUB_KIND,location:"equipment",guardCorner:corner,armorType:"plastic",guardArmor:{value:1,max:1},guardFake:true,quantity:1,durability:{value:1,max:1},...extra}});
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};
const hubsOf=actor=>actor.items.filter(item=>item.system.kind===HUB_KIND);

test("a decoy shroud or hub is $2 and 1 lb, whatever the vehicle's armor type",()=>{
  assert.deepEqual(DECOY_GUARD,{source:{publication:BOOK,page:86},cost:2,weight:1});
  assert.ok(isDecoyGuard(shroud("front-left")));assert.ok(!isDecoyGuard({system:{kind:"wheelguard"}}));
  const built=wheelguardConstruction(car,shroud("front-left").system);
  assert.deepEqual([built.cost,built.weight,built.handlingPenalty],[2,1,0]);
  assert.deepEqual(hubConstruction(car,hub("front-left")),{weight:1,cost:2});
  // It need not be of the vehicle's armor type.
  const fireproof={...car,armorType:"fireproof"};
  assert.deepEqual(hubConstruction(fireproof,hub("front-left")),{weight:1,cost:2});
  assert.equal(wheelguardConstruction(fireproof,shroud("front-left").system).cost,2);
  // It carries no armor of its own.
  assert.throws(()=>wheelguardConstruction(car,shroud("front-left",{guardArmor:{value:3,max:3}}).system),/carries no armor/);
  assert.throws(()=>wheelguardConstruction(car,shroud("front-left",{guardMetal:{value:1,max:1}}).system),/carries no armor/);
  assert.throws(()=>hubConstruction(car,hub("front-left",{guardArmor:{value:2,max:2}})),/carries no armor/);
  assert.throws(()=>wheelguardConstruction(car,shroud("middle").system),/existing wheel position/);
  assert.deepEqual(PRESETS.decoyWheelguard.flags["ballistic-asphalt"].source,{publication:BOOK,page:86});
  assert.equal(PRESETS.decoyWheelguard.system.guardFake,true);
});

test("construction counts each decoy, and a decoy shroud on a front wheel does not lower handling",()=>{
  const bare=construction({body:"midsize"}),decoys=construction({body:"midsize",items:[shroud("front-left"),shroud("front-right"),hub("rear-left")]});
  assert.deepEqual([decoys.cost-bare.cost,decoys.weight-bare.weight,decoys.usedSpaces-bare.usedSpaces],[6,3,0]);
  assert.deepEqual(decoys.errors,bare.errors);
  assert.equal(equipmentHandling([shroud("front-left")],{},0,car),0);
  assert.equal(equipmentHandling([shroud("front-left",{guardFake:false,guardArmor:{value:5,max:5}})],{},0,car),-1);
  // On a vehicle of another armor type it is still no error.
  assert.deepEqual(construction({body:"midsize",armorType:"fireproof",items:[shroud("front-left"),hub("front-right")]}).errors,construction({body:"midsize",armorType:"fireproof"}).errors);
  assert.ok(construction({body:"midsize",items:[shroud("front-left"),shroud("front-left",{guardFake:false,guardArmor:{value:5,max:5}})]}).errors.includes("Install only one wheel guard at each wheel position."));
});

test("decoys do not hold up a change of the vehicle's armor type; the sheet marks a decoy hub",()=>{
  const armor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,{value:10,max:10,metal:0,metalMax:0}]));
  const plan=items=>armorTypeChangePlan({design:{...car},armorType:"fireproof",armor,items});
  assert.doesNotThrow(()=>plan([shroud("front-left"),hub("front-right")]));
  assert.throws(()=>plan([hub("front-right",{guardFake:false})]),/Armored hubs share/);
  assert.throws(()=>plan([shroud("front-left",{guardFake:false})]),/Wheel guards and spoilers/);
  const rows=hubRows(car,[hub("front-left"),hub("front-right",{guardFake:false,guardArmor:{value:3,max:3}})]);
  assert.deepEqual(rows.slice(0,2).map(row=>[row.corner,row.decoy,row.left]),[["front-left",true,1],["front-right",false,3]]);
});

// The gunner's car shoots tire 1 (front-left) of a car 4 inches away, from that car's left side.
async function range(fit,damage="3") {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage=damage;allow();
  await fit(b);
  const source=token(a,400,1200,0),target=token(b,400,800,270);canvas.scene=scene;await command("start");
  return {b,fire:async()=>{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"left",modifier:5,targetType:"tire",tire:0});return turn();}};
}
const fitShroud=async b=>{await command("preset",b,{preset:"decoyWheelguard"});const item=b.items.find(entry=>entry.system.kind==="wheelguard");await command("configureWheelguard",b,{itemId:item.id,corner:"front-left"});};

test("in play the first shot to meet a decoy shroud destroys it and loses no damage",async()=>{
  const f=await range(fitShroud);dice(4);
  const guard=f.b.items.find(item=>item.system.kind==="wheelguard");
  assert.deepEqual([guard.system.guardFake,guard.system.guardCorner,guard.system.guardArmor,guard.system.guardMetal.max],[true,"front-left",{value:1,max:1},0]);
  const report=await f.fire();
  assert.match(report,/fake wheel guard destroyed \(4\), nothing stopped/);
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value,f.b.system.tires[0].value],[0,0,6]);
  assert.equal(workingWheelguards(f.b.items.contents).length,0);
  const second=await f.fire();
  assert.doesNotMatch(second,/wheel guard/);
  assert.equal(f.b.system.tires[0].value,3);
});

test("in play a shot that misses the decoy shroud leaves it standing",async()=>{
  const f=await range(fitShroud);dice(5);
  assert.match(await f.fire(),/wheel guard bypassed \(5\)/);
  const guard=f.b.items.find(item=>item.system.kind==="wheelguard");
  assert.deepEqual([guard.system.guardArmor.value,f.b.system.tires[0].value],[1,6]);
});

test("in play a decoy hub is fitted from the hub panel, destroyed by the first side shot, and stops nothing",async()=>{
  const f=await range(async b=>{
    const report=await execute({action:"configureWheelHub",actorUuid:b.uuid,payload:{corner:"front-left",points:7,decoy:true}},owner);
    assert.match(report,/decoy hub on front-left; it stops no damage\./);
  });dice(4);
  const fitted=hubsOf(f.b)[0];
  assert.deepEqual([fitted.name,fitted.system.guardFake,fitted.system.guardArmor,fitted.flags["ballistic-asphalt"].source],["Decoy hub (front-left)",true,{value:1,max:1},{publication:BOOK,page:86}]);
  assert.match(await f.fire(),/decoy hub destroyed \(4\), nothing stopped/);
  assert.deepEqual([fitted.system.guardArmor.value,fitted.system.durability.value,f.b.system.tires[0].value],[0,0,6]);
  assert.doesNotMatch(await f.fire(),/hub/);
});

test("in play a hub changed between armored and decoy is a new fitting, and a decoy needs its book",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const as=payload=>execute({action:"configureWheelHub",actorUuid:a.uuid,payload:{corner:"front-left",...payload}},owner);
  await assert.rejects(as({points:0,decoy:true}),/Compendium|publication|allow/i);
  allow();
  await as({points:4});
  const fitted=hubsOf(a)[0];fitted.system.guardArmor.value=2;
  await as({points:0,decoy:true});
  assert.equal(hubsOf(a).length,1);
  assert.deepEqual([fitted.name,fitted.system.guardFake,fitted.system.guardArmor,fitted.flags["ballistic-asphalt"].source.page],["Decoy hub (front-left)",true,{value:1,max:1},86]);
  await as({points:4});
  assert.deepEqual([fitted.name,fitted.system.guardFake,fitted.system.guardArmor,fitted.flags["ballistic-asphalt"].source.page],["Armored hub (front-left)",false,{value:4,max:4},85]);
  // A destroyed decoy saved again stays destroyed; it is taken off like any hub.
  await as({points:0,decoy:true});fitted.system.guardArmor.value=0;
  assert.match(await as({points:0,decoy:true}),/\(destroyed\)/);
  assert.equal(fitted.system.guardArmor.value,0);
  assert.match(await as({points:0}),/decoy hub removed from front-left/);
  assert.equal(hubsOf(a).length,0);
});

test("in play a destroyed decoy is not repaired, by its armor layer or as a part",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);allow();
  await fitShroud(a);
  await execute({action:"configureWheelHub",actorUuid:a.uuid,payload:{corner:"front-right",points:0,decoy:true}},owner);
  const guard=a.items.find(item=>item.system.kind==="wheelguard"),decoyHub=hubsOf(a)[0];
  for(const item of [guard,decoyHub]){item.system.guardArmor.value=0;item.system.durability.value=0;}
  a.system.service={funds:100,minutes:0,log:[],salvaged:[]};
  const service=(operation,target)=>command("service",a,{operation,target,person:p.id,tools:"basic"});
  await assert.rejects(service("repair",`guard:${guard.id}:plastic`),/A decoy has nothing to repair/);
  for(const item of [guard,decoyHub])for(const operation of ["repair","juryRig"])await assert.rejects(service(operation,item.id),/A decoy has nothing to repair/);
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value,decoyHub.system.durability.value,a.system.service.funds],[0,0,0,100]);
});
