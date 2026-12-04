// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {legacyRules,validateRulesContext,encounterRules,validateEncounterRules,validateCommandVersion} from "../module/rules/profiles.mjs";
import {execute,prepareVehicleMove,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,gm} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
test("legacy defaults preserve a distinct unverified profile and independent objects",()=>{
  const first=legacyRules(),second=legacyRules();first.profileVersion=2;assert.equal(second.profileVersion,1);
  assert.deepEqual(validateRulesContext(),second);assert.equal(encounterRules([{}]).informationMode,"public");
  assert.throws(()=>encounterRules([],{options:{ramConcussion:true}}),/optional-rule/);
});
for(const [change,pattern]of [[{schemaVersion:2},/schema/],[{profileId:"classic-2014"},/profile/],[{profileVersion:2},/profile/],[{conformance:"verified"},/conformance/],[{equipmentVersion:1},/equipment/],[{futureMeaning:true},/Unknown/]])test(`unsupported metadata ${Object.keys(change)[0]} rejects without modifying it`,()=>{
  const value={...legacyRules(),...change},before=structuredClone(value);assert.throws(()=>validateRulesContext(value),pattern);assert.deepEqual(value,before);
});
test("encounter contracts reject unknown versions, options and private mode",()=>{
  const context=encounterRules([{}]);assert.deepEqual(validateEncounterRules(context),context);
  assert.throws(()=>validateEncounterRules({...context,informationMode:"private"}),/Private-information/);
  assert.throws(()=>validateEncounterRules({...context,options:{unverified:true}}),/optional-rule/);
  assert.throws(()=>validateCommandVersion(2),/command version/);
});
async function fixture(){const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);const counter=token(car,0,400,0);canvas.scene=scene;return {person,car,counter};}
test("encounter start rejects unsupported crew equipment before any gameplay writes",async()=>{
  const {person}=await fixture();const item=await gun(person);item.system.rules={...legacyRules(),equipmentVersion:2};const before=worldSnapshot();
  await assert.rejects(command("start"),/equipment definition/);assert.deepEqual(worldSnapshot(),before);
});
test("active commands and previews reject a changed participant profile without spending resources",async()=>{
  const {car,counter}=await fixture();car.system.speed=10;await command("start");assert.equal(saved.rules.profileId,"legacy-alpha");assert.deepEqual(saved.rules.options,{});
  car.system.rules={...legacyRules(),profileId:"classic-2014"};const before=worldSnapshot(),payload={tokenUuid:counter.uuid,phase:phaseKey(saved),kind:"straight",distance:1};
  await assert.rejects(command("move",car,payload),/profile/);await assert.rejects(prepareVehicleMove(car,payload,gm),/profile/);assert.deepEqual(worldSnapshot(),before);
});
test("an unsupported command version rejects before an otherwise valid setup action",async()=>{
  const {car}=await fixture(),before=worldSnapshot();await assert.rejects(execute({version:2,action:"preset",actorUuid:car.uuid,payload:{preset:"machineGun"}},gm),/command version/);assert.deepEqual(worldSnapshot(),before);
});
test("stock transfer rejects an unsupported destination without mutating either inventory",async()=>{
  const {person,car}=await fixture(),other=vehicle("Future destination",person);game.actors.push(other);other.system.rules={...legacyRules(),schemaVersion:2,future:{preserve:true}};
  car.system.service={funds:0,minutes:0,log:[],salvaged:[{inventoryId:"part",name:"Stored part",type:"component",system:{kind:"accessory",durability:{value:1,max:1}}}]};const before=worldSnapshot();
  await assert.rejects(command("service",car,{operation:"transferStock",target:"stock:part",destinationUuid:other.uuid}),/schema/);assert.deepEqual(worldSnapshot(),before);
});
test("encounter start cannot reset pending operations on an unsupported unrelated character",async()=>{
  await fixture();const future=driver("Unrelated future operator");future.system.rules={...legacyRules(),schemaVersion:2};future.system.boarding={encounter:"historical",futureKey:true};game.actors.push(future);const before=worldSnapshot();
  await assert.rejects(command("start"),/schema/);assert.deepEqual(worldSnapshot(),before);
});
