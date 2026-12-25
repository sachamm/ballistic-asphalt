// SPDX-License-Identifier: GPL-3.0-only
// Flak jacket (2038 Catalog Update, p. 31; issue #27): a second worn layer with its own interception die.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,saved,setSaved} from "./support/gameplay-fixture.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalInterception,FLAK_JACKET_KIND,FLAK_JACKET_SOURCE,FLAK_JACKET_ON,flakJacketCompatible,flakJacketRefusal,wornFlakJacket} from "../module/rules/personal-vests.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-catalog-2038-1988"?true:get(scope,key);};
// Every 1d6 shows the next value of `faces` (the last one repeats); returns how many were rolled.
function dice(...faces) {
  const BaseRoll=Roll,count={rolled:0};
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){const face=faces[Math.min(count.rolled,faces.length-1)];count.rolled++;this.total=face;this.dice=[{results:[{result:face,active:true}]}];}return this;}};
  return count;
}
async function wearer(name="Jacket wearer") {
  allow();const p=driver(name);game.actors.push(p);
  await command("setupPersonal",p,{preset:"flakJacket"});const jacket=p.items.at(-1);
  await command("wearFlakJacket",p,{itemId:jacket.id});
  return {p,jacket};
}

test("the catalogue entry carries the page's numbers and its source",()=>{
  const preset=PERSONAL_PRESETS.flakJacket;
  assert.deepEqual(preset.flags[ID].source,{publication:"catalog-2038-1988",page:31});assert.deepEqual(FLAK_JACKET_SOURCE,{publication:"catalog-2038-1988",page:31});
  assert.deepEqual({kind:preset.system.kind,cost:preset.system.cost,ge:preset.system.ge,dp:preset.system.durability,mode:preset.system.wearMode},{kind:FLAK_JACKET_KIND,cost:150,ge:3,dp:{value:3,max:3},mode:"carried"});
  assert.equal(FLAK_JACKET_ON,4);
});

test("the jacket stops up to its DP on a 1 to 4, after a back unit and before an armored vest",()=>{
  for(const die of [1,2,3,4])assert.deepEqual(personalInterception({amount:5,jacketDP:3,jacketDie:die}),{kit:0,jacket:3,vest:0,total:3});
  for(const die of [5,6])assert.deepEqual(personalInterception({amount:5,jacketDP:3,jacketDie:die}),{kit:0,jacket:0,vest:0,total:0});
  assert.deepEqual(personalInterception({amount:2,jacketDP:3,jacketDie:1}),{kit:0,jacket:2,vest:0,total:2});
  assert.deepEqual(personalInterception({amount:9,kitDP:2,kitDie:1,jacketDP:3,jacketDie:4,vestDP:3,vestDie:4}),{kit:2,jacket:3,vest:3,total:8});
  // What the jacket stops never reaches the vest.
  assert.deepEqual(personalInterception({amount:4,jacketDP:3,jacketDie:2,vestDP:3,vestDie:2}),{kit:0,jacket:3,vest:1,total:4});
  assert.deepEqual(personalInterception({amount:4,jacketDP:3,jacketDie:6,vestDP:3,vestDie:2}),{kit:0,jacket:0,vest:3,total:3});
  // Without a jacket the result is what it always was.
  assert.deepEqual(personalInterception({amount:7,kitDP:2,kitDie:1,vestDP:3,vestDie:4}),{kit:2,jacket:0,vest:3,total:5});
  assert.throws(()=>personalInterception({amount:1,jacketDP:3,jacketDie:7}),/jacketDie/);
});

test("it goes over ordinary body armor but not the improved kind, one at a time",()=>{
  for(const bodyArmorType of ["standard","impact","legacy",undefined])assert.equal(flakJacketCompatible({bodyArmorType}),true);
  for(const bodyArmorType of ["improved","blendedImproved"])assert.equal(flakJacketCompatible({bodyArmorType}),false);
  const jacket=id=>({id,system:{...structuredClone(PERSONAL_PRESETS.flakJacket.system),quantity:1,storedIn:""}}),a=jacket("a"),b=jacket("b");
  assert.equal(flakJacketRefusal({},[a,b],a,true),"");
  assert.equal(flakJacketRefusal({bodyArmorType:"improved"},[a],a,true),"A flak jacket cannot be worn over improved body armor.");
  assert.equal(flakJacketRefusal({},[a],a,false),"This flak jacket is not worn.");
  a.system.wearMode="worn";
  assert.equal(flakJacketRefusal({},[a,b],a,true),"This flak jacket is already worn.");
  assert.equal(flakJacketRefusal({},[a,b],b,true),"Only one flak jacket is worn at a time.");
  assert.equal(flakJacketRefusal({bodyArmorType:"improved"},[a],a,false),"");
  b.system.durability.value=0;assert.match(flakJacketRefusal({},[b],b,true),/no damage points/);
  b.system.durability.value=3;b.system.storedIn="pack";assert.match(flakJacketRefusal({},[b],b,true),/out of its container/);
  assert.equal(flakJacketRefusal({},[],{id:"x",system:{personal:true,kind:"personalVest"}},true),"Choose an individual flak jacket.");
  // A jacket worn under improved armor put on some other way protects nothing.
  assert.equal(wornFlakJacket({system:{bodyArmorType:"improved"},items:[a]}),null);
  assert.equal(wornFlakJacket({system:{},items:[a]}),a);
});

test("the jacket is hidden until the GM allows its book, and is put on and taken off between encounters",async()=>{
  const p=driver("Shopper");game.actors.push(p);
  await assert.rejects(command("setupPersonal",p,{preset:"flakJacket"}),/2038|allow/i);
  const {p:q,jacket}=await wearer();
  assert.equal(jacket.system.wearMode,"worn");
  await assert.rejects(command("wearFlakJacket",q,{itemId:jacket.id}),/already worn/);
  assert.match(await command("wearFlakJacket",q,{itemId:jacket.id,worn:false}),/taken off/);assert.equal(jacket.system.wearMode,"carried");
  await command("wearFlakJacket",q,{itemId:jacket.id});
  const b=vehicle("Car",driver("Other"));game.actors.push(b);token(b,0,0,0);await command("start");
  await assert.rejects(command("wearFlakJacket",q,{itemId:jacket.id,worn:false}),/between encounters/);
});

for(const die of [4,5])test(`a hit on its wearer rolls the jacket's own die: a ${die} ${die===4?"stops 3":"stops nothing"}`,async()=>{
  const {p,jacket}=await wearer();p.system.bodyArmor={value:3,max:3};
  const count=dice(die);
  const report=await command("injurePerson",p,{amount:4});
  assert.equal(count.rolled,1);assert.match(report,new RegExp(`flak jacket 1d6 ${die}, ${die===4?3:0} damage intercepted`));
  assert.equal(jacket.system.durability.value,die===4?0:3);assert.equal(p.system.bodyArmor.value,die===4?2:0);assert.equal(p.system.health.value,die===4?3:2);
});

test("with an armored vest too, each layer rolls its own die, the jacket first",async()=>{
  const {p,jacket}=await wearer();await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);
  const count=dice(2,3);
  const report=await command("injurePerson",p,{amount:7});
  assert.equal(count.rolled,2);
  assert.match(report,/flak jacket 1d6 2, 3 damage intercepted; armored vest 1d6 3, 3 damage intercepted/);
  assert.equal(jacket.system.durability.value,0);assert.equal(vest.system.durability.value,0);assert.equal(p.system.health.value,2);
  // A jacket with nothing left is no longer worn protection: no die for it.
  const again=dice(1);await command("injurePerson",p,{amount:1});assert.equal(again.rolled,0);
});

test("a jacket that stops the whole hit leaves no die for the vest; collisions and fire pass it by",async()=>{
  const {p,jacket}=await wearer();await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);p.system.bodyArmor={value:3,max:3};
  const count=dice(1);
  await command("injurePerson",p,{amount:2});assert.equal(count.rolled,1);assert.equal(jacket.system.durability.value,1);assert.equal(vest.system.durability.value,3);
  await command("injurePerson",p,{amount:1,kind:"impact"});await command("injurePerson",p,{amount:1,kind:"vehicleFire"});
  assert.equal(count.rolled,1);assert.equal(jacket.system.durability.value,1);
});

test("improved body armor and the jacket refuse each other",async()=>{
  const {p,jacket}=await wearer();
  await command("setupPersonal",p,{preset:"improvedArmor"});const armor=p.items.at(-1);
  await assert.rejects(command("wearPersonalArmor",p,{itemId:armor.id}),/Take off the flak jacket/);
  await command("wearFlakJacket",p,{itemId:jacket.id,worn:false});
  await command("wearPersonalArmor",p,{itemId:armor.id});
  await assert.rejects(command("wearFlakJacket",p,{itemId:jacket.id}),/cannot be worn over improved body armor/);
});

test("a crew member's jacket is struck by fire that breaks into the vehicle, in the hit's one update of the person",async()=>{
  allow();const p=driver("Jacketed driver"),a=vehicle("Car",p);game.actors.push(p,a);
  await command("setupPersonal",p,{preset:"flakJacket"});const jacket=p.items.at(-1);await command("wearFlakJacket",p,{itemId:jacket.id});
  a.system.armor.front.value=0;await command("start");
  const count=dice(3);
  const report=await command("damage",a,{side:"front",amount:15});
  assert.ok(count.rolled>=1);assert.match(report,/flak jacket 1d6 3, 3 damage intercepted/);
  assert.equal(jacket.system.durability.value,0);
});

test("a queued hit on a person on foot rolls the jacket's die and applies it at the phase's end",async()=>{
  const {p,jacket}=await wearer("Walker");const b=vehicle("Car",driver("Other"));game.actors.push(b);token(b,0,0,0);
  await command("start");
  setSaved({...saved,pending:[...(saved.pending??[]),{actorUuid:p.uuid,weapon:true,amount:4}]});
  dice(2);
  const report=await command("next");
  assert.match(report,/flak jacket 1d6 2, 3 damage intercepted/);assert.equal(jacket.system.durability.value,0);assert.equal(p.system.health.value,2);
});
