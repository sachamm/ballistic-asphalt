// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, following Sacha's rulings for the power unit type (#237) and the sidecar (#242): after the first build
// the tire type and tire options change only through the paid tire type change (#240), which updates the record in
// the same write. A same-type replacement is not a change. Older vehicles adopt their current tires.
// Also: "Add to design" is GM-only after the first build, matching Sacha's Remove ruling (#243).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {TIRES_LOCKED,builtTires,tireRecord} from "../module/rules/tire-change.mjs";
import {ADD_AFTER_BUILD} from "../module/services/wheelguards.mjs";
beforeEach(resetGameplay);

const as=(user,action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),...payload}},user);
// The fixture's 2d6 always rolls 6: a Mechanic+3 passes a Trivial job with basic tools.
async function car({build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design={...a.system.design,tire:"standard"};
  if(build)await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}
const locked=error=>error.message===TIRES_LOCKED;

test("the record holds the tire type and options; a differing design is refused once recorded",()=>{
  const design={tire:"standard",steelbelt:false,radial:true,offroad:false,tireFireproof:false};
  assert.deepEqual(tireRecord(design),{tire:"standard",steelbelt:false,radial:true,offroad:false,tireFireproof:false,slick:false,snowTire:false});
  assert.deepEqual(builtTires(design,{}),tireRecord(design),"an unrecorded vehicle adopts its tires");
  assert.deepEqual(builtTires(design,tireRecord(design)),tireRecord(design));
  assert.throws(()=>builtTires({...design,tire:"solid"},tireRecord(design)),locked);
  assert.throws(()=>builtTires({...design,radial:false},tireRecord(design)),locked);
});

test("the first build records the tires",async()=>{
  const {a}=await car();
  assert.deepEqual({...a.system.installedTires},{tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false,snowTire:false});
});

for(const [label,change] of [
  ["tire type",design=>{design.tire="solid";}],
  ["steelbelting",design=>{design.steelbelt=true;}],
  ["radial tires",design=>{design.radial=true;}],
  ["off-road tires",design=>{design.offroad=true;}],
  ["fireproof tires",design=>{design.tireFireproof=true;}]
]) test(`after the first build, a free change of ${label} is refused at rebuild, encounter start and purchase`,async()=>{
  const {a,payload}=await car();
  const tires=structuredClone(a.system.tires);
  change(a.system.design);
  await assert.rejects(command("build",a),locked);
  await assert.rejects(as(owner,"build",a),locked,"a player's rebuild too");
  assert.deepEqual(a.system.tires,tires,"the tires did not change");
  await assert.rejects(command("start",a),locked);
  assert.equal(encounter().active,false);
  await assert.rejects(command("purchaseWeapon",a,{...payload,preset:"gun",mount:"front"}),locked);
});

test("before the first build the tires are a free design choice",async()=>{
  const {a}=await car({build:false});
  a.system.design.tire="solid";a.system.design.steelbelt=true;
  await command("build",a);
  assert.equal(a.system.installedTires.tire,"solid");assert.equal(a.system.installedTires.steelbelt,true);
});

test("a vehicle built before the record adopts its current tires at its next encounter start or build",async()=>{
  const {a}=await car();
  a.system.installedTires={tire:"",steelbelt:false,radial:false,offroad:false,tireFireproof:false};
  a.system.design.tire="solid";// whatever the vehicle has now is taken as built
  await command("start",a);
  assert.equal(a.system.installedTires.tire,"solid");
  await command("end");
  const {a:other}=await car();
  other.system.installedTires={tire:"",steelbelt:false,radial:false,offroad:false,tireFireproof:false};
  other.system.design.offroad=true;
  await command("build",other);
  assert.equal(other.system.installedTires.offroad,true);
});

test("the paid tire type change updates the record in the same write, so the next build passes",async()=>{
  const {a,payload}=await car();
  await command("changeTireType",a,{...payload,tire:"reinforced",steelbelt:true});
  assert.deepEqual(tireRecord(a.system.installedTires),{tire:"reinforced",steelbelt:true,radial:false,offroad:false,tireFireproof:false,slick:false,snowTire:false});
  await command("build",a);
  await command("start",a);
  assert.equal(encounter().active,true);
});

test("a same-type tire replacement still works and is not a change",async()=>{
  const {a,payload}=await car();
  await command("service",a,{...payload,operation:"salvageTire",target:"tire:0"});
  assert.equal(a.system.tires[0].missing,true);
  await command("service",a,{...payload,operation:"replaceTire",target:"tire:0"});
  assert.equal(a.system.tires[0].missing,false);
  assert.equal(a.system.installedTires.tire,"standard");
  await command("build",a);
});

test("tire service refuses an edited design, so a replacement can't fit a new type for free",async()=>{
  const {a,payload}=await car();
  await command("service",a,{...payload,operation:"salvageTire",target:"tire:0"});
  a.system.design.tire="solid";
  await assert.rejects(command("service",a,{...payload,operation:"replaceTire",target:"tire:0"}),locked);
  assert.equal(a.system.tires[0].missing,true);assert.equal(a.system.tires[0].max,4);
  await assert.rejects(command("service",a,{...payload,operation:"salvageTire",target:"tire:1"}),locked);
});

test("after the first build only the GM may add equipment outright; a player is pointed to the paid purchase",async()=>{
  const {a}=await car();
  const count=a.items.length;
  await assert.rejects(as(owner,"preset",a,{preset:"gun"}),error=>error.message===ADD_AFTER_BUILD);
  assert.equal(a.items.length,count,"nothing was added");
  assert.match(ADD_AFTER_BUILD,/campaign purchase/);
  await command("preset",a,{preset:"gun"});// the GM, as a correction tool
  assert.equal(a.items.length,count+1);
});

test("before the first build anyone who may edit the vehicle adds equipment",async()=>{
  const {a}=await car({build:false});
  await as(owner,"preset",a,{preset:"gun"});
  assert.equal(a.items.length,1);
});
