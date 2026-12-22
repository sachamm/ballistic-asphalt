// SPDX-License-Identifier: GPL-3.0-only
// #178 agent-review 7934940661: an interception write a hook cancels is never
// credited, so the injury it would have reduced is not applied reduced.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {injurePerson} from "../module/services/medical.mjs";
import {scene,driver,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const STATE={active:true,id:"e1",turn:1,phase:1};
const cancel=item=>{item.update=async()=>item;};

async function carrier(system) {
  const person=driver("Carrier");person.system.health={value:3,max:3};person.system.bodyArmor={value:0,max:0};game.actors.push(person);
  await person.createEmbeddedDocuments("Item",[{name:"Gear",type:"equipment",system:{personal:true,wearMode:"worn",durability:{value:3,max:3},...system}}]);
  return {person,item:person.items.at(-1)};
}
const GEAR=[
  ["portable kit",{kind:"personalPortableMedikit"},{kitInterceptionDie:1}],
  ["armored vest",{kind:"personalVest",vestArmored:true},{vestInterceptionDie:1}],
];
for(const [label,system,dice] of GEAR) {
  test(`a worn ${label} intercepts a weapon hit when its write saves`,async()=>{
    const {person,item}=await carrier(system);
    await injurePerson(person,2,STATE,{weaponHit:true,...dice});
    assert.ok(item.system.durability.value<3,"the interception is saved");assert.ok(person.system.health.value>1,"and reduces the injury");
  });
  test(`a worn ${label} write a hook cancels is not credited and no injury is applied`,async()=>{
    const {person,item}=await carrier(system);cancel(item);
    await assert.rejects(injurePerson(person,2,STATE,{weaponHit:true,...dice}),/Carrier: Gear's interception was not saved, so it reduced nothing; no injury was applied/);
    assert.equal(item.system.durability.value,3);assert.equal(person.system.health.value,3);
  });
}

test("a tripod gunshield write a hook cancels is not credited and no injury is applied",async()=>{
  const operator=driver("Shielded gunner");operator.system.pedestrian={pace:"stationary"};operator.system.health={value:3,max:3};operator.system.bodyArmor={value:0,max:0};
  game.actors.push(operator);token(operator,0,400,0);canvas.scene=scene;
  await command("setupTripod",operator,{preset:"gun",gunshieldArmor:3});
  const tripod=operator.items.at(-1);await command("changeTripod",operator,{itemId:tripod.id,mode:"laidDown"});
  const pose=tripod.system.storagePose;cancel(tripod);
  await assert.rejects(injurePerson(operator,3,STATE,{weaponHit:true,vehicleEffect:"full",tripodShieldInterceptionDie:1,pose}),/Shielded gunner: .*'s interception was not saved, so it reduced nothing; no injury was applied/);
  assert.equal(tripod.system.tripodShield.value,3);assert.equal(operator.system.health.value,3);
});

// #178 pre-review on c75ebd5.
test("an injury whose medical log a hook appends a duplicate entry to is not saved",async()=>{
  const person=driver("Patient");person.system.health={value:3,max:3};person.system.bodyArmor={value:0,max:0};game.actors.push(person);
  const original=person.update.bind(person);
  person.update=async update=>{const result=await original(update);const log=person.system.medical?.log;if(log?.length)log.push(structuredClone(log.at(-1)));return result;};
  await assert.rejects(injurePerson(person,1,STATE),/Patient: the injury was not saved/);
});

for(const [label,change] of [["removed",(person,armor)=>{person.items.splice(person.items.indexOf(armor),1);}],["replaced",(person,armor)=>{const copy=Object.assign(Object.create(Object.getPrototypeOf(armor)),structuredClone({...armor,update:undefined}));copy.update=armor.update;copy.system.durability.value=9;person.items.splice(person.items.indexOf(armor),1,copy);}]])test(`worn armor ${label} while its injury write saves is not confirmed from the detached item`,async()=>{
  const person=driver("Armored");person.system.health={value:3,max:3};game.actors.push(person);
  await person.createEmbeddedDocuments("Item",[{name:"Plate",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const armor=person.items.at(-1);person.system.wornArmor=armor.id;person.system.bodyArmor={value:4,max:4};
  const original=armor.update.bind(armor);armor.update=async update=>{const result=await original(update);change(person,armor);return result;};
  await assert.rejects(injurePerson(person,2,STATE),/Armored: the injury was not saved \(Plate\)/);
});
