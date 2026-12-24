// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {collisionResult} from "../module/rules/collision.mjs";
import {armorLossFlags,bumperSpikesAtContact,dependentDestructions,STATUS_KINDS} from "../module/rules/equipment.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,documents} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
import {designFor} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

const spikes=(mount="front",extra={})=>({type:"component",system:{...structuredClone(PRESETS[mount==="rear"?"bumperSpikesRear":"bumperSpikesFront"].system),...extra}});
const increment=(design,items)=>{
  const bare=construction(design),fitted=construction({...design,items});
  return {cost:fitted.cost-bare.cost,weight:fitted.weight-bare.weight,errors:fitted.errors};
};
const spikeErrors=(design,items)=>construction({...design,items}).errors.filter(error=>/[Bb]umper spikes/.test(error));

// Classic p. 57: spikes cost and weigh as much as five points of the vehicle's
// armor and must match it. Mid-size plastic armor is $16 and 8 lb per point
// (p. 49); each value below is worked by hand from those rates.
test("bumper spikes price as five armor points of the vehicle's material on their facing",()=>{
  const midsize={body:"midsize",armor:{front:10,rear:10}};
  assert.deepEqual(increment(midsize,[spikes("front")]),{cost:80,weight:40,errors:[]});
  assert.deepEqual(increment(midsize,[spikes("rear")]),{cost:80,weight:40,errors:[]});
  assert.deepEqual(increment(midsize,[spikes("front"),spikes("rear")]),{cost:160,weight:80,errors:[]});
  assert.deepEqual(increment({...midsize,armorType:"fireproof"},[spikes("front")]),{cost:160,weight:40,errors:[]});
  // A metal-only facing uses metal's 2.5 cost and five weight factors.
  assert.deepEqual(increment({body:"midsize",armor:{front:10},metal:{rear:4}},[spikes("rear")]),{cost:200,weight:200,errors:[]});
  // Body armor rates change the result: a van's plastic point is $30 and 14 lb.
  assert.deepEqual(increment({body:"van",plant:"car5",armor:{rear:10}},[spikes("rear")]),{cost:150,weight:70,errors:[]});
  // Cycles carry front and rear armor, so they can carry spikes at either end.
  assert.deepEqual(spikeErrors({body:"cycleMedium",plant:"cycle2",armor:{front:4,rear:4}},[spikes("front"),spikes("rear")]),[]);
});

test("bumper spikes are limited to one armored front or rear set and exclude a real ram face",()=>{
  const armored={body:"midsize",armor:{front:10,rear:10,left:5}};
  assert.deepEqual(spikeErrors(armored,[spikes("front",{mount:"left"})]),["Bumper spikes mount only at the front or rear."]);
  assert.deepEqual(spikeErrors(armored,[spikes("front"),spikes("front")]),["Install only one set of bumper spikes at the front."]);
  assert.deepEqual(spikeErrors(armored,[spikes("rear",{quantity:2})]),["Install only one set of bumper spikes at the rear."]);
  assert.deepEqual(spikeErrors({body:"midsize",armor:{front:10}},[spikes("rear")]),["Bumper spikes need armor on their facing."]);
  const ram={type:"component",system:{kind:"ramplate",mount:"front",durability:{value:1,max:1}}};
  // "In conjunction with" is applied to the whole vehicle, not only the same facing.
  assert.deepEqual(spikeErrors(armored,[spikes("front"),ram]),["Bumper spikes cannot be combined with a reinforced ram face."]);
  assert.deepEqual(spikeErrors(armored,[spikes("rear"),ram]),["Bumper spikes cannot be combined with a reinforced ram face."]);
  // The decoy face is not a ramplate, and packed spares are not installed.
  assert.deepEqual(spikeErrors(armored,[spikes("front"),structuredClone(PRESETS.decoyRamplate)]),[]);
  assert.deepEqual(spikeErrors(armored,[spikes("front"),spikes("front",{location:"cargo"}),{...ram,system:{...ram.system,location:"cargo"}}]),[]);
  assert(construction({...armored,items:[spikes("front",{onSidecar:true})]}).errors.includes("Mount bumper spikes on the main vehicle, not a sidecar."));
});

test("the spike die joins the damage its vehicle gives before that vehicle's damage modifier",()=>{
  const base={type:"head-on",speedA:20,speedB:0,weightA:5000,weightB:5000,damageRoll:6};
  assert.deepEqual([collisionResult(base).damageA,collisionResult(base).damageB],[6,6]);
  const spikedA=collisionResult({...base,spikeA:3});
  assert.deepEqual([spikedA.damageA,spikedA.damageB],[6,9]);
  // Two-thirds DM: (6 + 3) * 2/3 = 6, against 6 * 2/3 = 4 without spikes.
  const light=collisionResult({...base,weightA:3000,spikeA:3});
  assert.equal(light.damageB,6);
  // A ram face on the struck vehicle transforms the spiked total in the normal way.
  const ram=collisionResult({...base,spikeA:3,ramplateB:true});
  assert.deepEqual([ram.damageA,ram.damageB],[12,4]);
  assert.throws(()=>collisionResult({...base,spikeA:-1}),/Collision input/);
});

test("spikes act only at their own working facing and follow that facing's armor",()=>{
  const front={id:"front",system:{...spikes("front").system,location:"equipment"}},rear={id:"rear",system:{...spikes("rear").system,location:"equipment"}};
  assert.equal(bumperSpikesAtContact([front],"front"),true);
  assert.equal(bumperSpikesAtContact([front],"rear"),false);
  assert.equal(bumperSpikesAtContact([rear],"rear"),true);
  assert.equal(bumperSpikesAtContact([front,rear],"left"),false);
  assert.equal(bumperSpikesAtContact([{...front,system:{...front.system,durability:{value:0,max:1}}}],"front"),false);
  assert.equal(bumperSpikesAtContact([{...front,system:{...front.system,location:"cargo"}}],"front"),false);
  assert.deepEqual(dependentDestructions([front,rear],{frontArmorLost:true}),["front"]);
  assert.deepEqual(dependentDestructions([front,rear],{rearArmorLost:true}),["rear"]);
  assert.deepEqual(dependentDestructions([front,rear]),[]);
  const layer=(value,metal)=>({value,metal});
  assert.deepEqual(armorLossFlags({front:layer(0,0),rear:layer(0,1)}),{frontArmorLost:true,rearArmorLost:false});
  assert(STATUS_KINDS.includes("bumperSpikes"));
  for(const id of ["bumperSpikesFront","bumperSpikesRear"])assert.deepEqual(equipmentGateFor(id).readyActions,["passive"]);
});

async function spikedCollision({barrier=false}={}) {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{type:"component",name:"Fixture ballast",system:{kind:"cargo",location:"cargo",weight:500,spaces:0,cost:0,durability:{value:1,max:1}}}]);
  await command("preset",a,{preset:"bumperSpikesFront"});
  for(const actor of [a,b])assert(designFor(actor).weight>=4001&&designFor(actor).weight<=8000);
  // Car B's bare front leaves an exterior excess no automatic rule distributes.
  if(barrier){await gun(b);await gun(b);const [weak,strong]=b.items.filter(item=>item.type==="weapon");weak.system.durability.value=1;strong.system.durability.value=20;b.system.armor.front.value=0;}
  const source=token(a,400,400,0),target=token(b,400,400,180);canvas.scene=scene;
  await command("start");
  a.system.speed=20;b.system.speed=0;
  const formulas=[];
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){this.total=this.formula==="1d6"&&formulas.length>1?5:4;this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  return {a,b,formulas,payload:{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"}};
}

test("front spikes add their own die to a head-on impact the spiked car gives",async()=>{
  const {a,b,formulas,payload}=await spikedCollision();
  const beforeA=a.system.armor.front.value,beforeB=b.system.armor.front.value;
  const report=await command("collision",a,payload);
  assert.deepEqual(formulas,["1d6","1d6"]);
  // Impact roll 4 to both; the spike die (5) is added only to the damage Car A gives.
  assert.equal(beforeA-a.system.armor.front.value,4);
  assert.equal(beforeB-b.system.armor.front.value,9);
  assert.match(report,/Car A bumper spikes 1d6 \[5\] = 5; 4\/9 damage/);
});

test("rear spikes add nothing to a front contact",async()=>{
  const {a,b,formulas,payload}=await spikedCollision();
  const front=a.items.find(item=>item.system.kind==="bumperSpikes");front.system.mount="rear";
  const beforeB=b.system.armor.front.value;
  await command("collision",a,payload);
  assert.deepEqual(formulas,["1d6"]);
  assert.equal(beforeB-b.system.armor.front.value,4);
});

test("a blocked spiked collision records the spike die and writes nothing, so it is not retried",async()=>{
  const {a,formulas,payload}=await spikedCollision({barrier:true});
  const before=worldSnapshot();let writes=0;
  for(const record of new Set(documents.values()))record.update=async()=>{writes++;throw new Error("Unexpected write before collision decision");};
  game.settings.set=async()=>{writes++;throw new Error("Unexpected setting write before collision decision");};
  await assert.rejects(command("collision",a,payload),error=>error.code==="collision-exterior-excess"&&error.details.impact.spikeA===5&&error.details.impact.spikeB===0&&error.details.impact.damageB===9&&/Car A bumper spikes 1d6 \[5\] = 5; planned damage 4\/9/.test(error.message)&&/do not repeat/.test(error.message));
  assert.deepEqual(formulas,["1d6","1d6"]);assert.equal(writes,0);assert.deepEqual(worldSnapshot(),before);
});

test("depleting the rear facing destroys rear spikes but leaves front spikes working",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"bumperSpikesFront"});await command("preset",a,{preset:"bumperSpikesRear"});
  const [front,rear]=a.items.contents;
  assert.deepEqual([front.system.mount,rear.system.mount],["front","rear"]);
  a.system.armor.rear.value=2;await command("damage",a,{side:"rear",amount:1});
  assert.equal(rear.system.durability.value,1);
  await command("damage",a,{side:"rear",amount:1});
  assert.equal(rear.system.durability.value,0);
  assert.equal(front.system.durability.value,1);
});

// Campaign pricing (Sacha, 2026-12-23) is tested in tests/spike-decoy-purchases.test.mjs.
test("campaign retrofits quote bumper spikes at their construction price, never zero",()=>{
  for(const id of ["bumperSpikesFront","bumperSpikesRear"])assert.equal(partPurchaseQuote(structuredClone(PRESETS[id]),{design:{body:"midsize",armorType:"plastic"},armor:{front:10,rear:10}}).base,80);
});
