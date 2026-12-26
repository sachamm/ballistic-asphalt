// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's ruling of 2026-12-24: the body, the wheel count and the reversed-trike layout lock after the
// first build, like the chassis and suspension (p. 52 fixes those; pp. 49 and 54 price six wheels and a reversed
// trike as chassis options; a new body is a different vehicle). The lock mirrors the chassis lock exactly: the sheet
// disables the controls, and every rebuild, encounter start and campaign purchase refuses a changed design, whoever
// asks. Older records adopt the current values.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {BODY_LOCKED,builtBody,originalConstruction} from "../module/rules/construction.mjs";
beforeEach(resetGameplay);

const as=(user,action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),...payload}},user);
const locked=error=>error.message===BODY_LOCKED;
async function car({build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design={...a.system.design,tire:"standard"};
  if(build)await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}
const CHANGES=[
  ["body",design=>{design.body="luxury";},a=>a.system.design.body==="luxury"],
  ["wheel count",design=>{design.wheels=6;},a=>a.system.tires.length===6],
  ["reversed-trike flag",design=>{design.reversed=true;},a=>a.system.design.reversed===true]
];

test("the record holds the body, the wheel count (or its family default) and the reversed flag",()=>{
  assert.deepEqual(builtBody({body:"midsize",wheels:6}),{body:"midsize",wheels:6,reversed:false});
  assert.deepEqual(builtBody({body:"cycleHeavy"}),{body:"cycleHeavy",wheels:2,reversed:false});
  assert.deepEqual(builtBody({body:"midsize",wheels:""}),{body:"midsize",wheels:4,reversed:false},"an empty count is the family default");
  assert.deepEqual(builtBody({body:"trikeMedium",reversed:true}),{body:"trikeMedium",wheels:3,reversed:true});
  const design={body:"midsize",chassis:"standard",suspension:"heavy",wheels:4};
  const record=originalConstruction(design);
  assert.deepEqual({bodyRecorded:record.bodyRecorded,body:record.body,wheels:record.wheels,reversed:record.reversed},{bodyRecorded:true,body:"midsize",wheels:4,reversed:false});
  assert.throws(()=>originalConstruction({...design,body:"luxury"},record),locked);
  // A record from before the body was recorded adopts the current values.
  const legacy={chassis:"standard",suspension:"heavy",origin:"first-build",sidecarRecorded:true,sidecar:"",sidecarSuspension:""};
  assert.deepEqual(originalConstruction({...design,wheels:6},legacy),{...legacy,sidecarSideRecorded:true,sidecarSide:"",bodyRecorded:true,body:"midsize",wheels:6,reversed:false,shapeRecorded:true,streamlined:false,sloped:false,boostersRecorded:true,platinumCatalysts:false,superconductors:false,cellsRecorded:true,extraCells:false,highOutputRecorded:true,highOutputCells:false,frameRecorded:true,lightFrame:false,driverSideRecorded:true,driverSide:"left"});
});

for(const [label,change,changed] of CHANGES) {
  test(`after the first build a changed ${label} is refused at rebuild, for a player and for the GM, at encounter start and at purchase`,async()=>{
    const {a,payload}=await car();
    const tires=structuredClone(a.system.tires);
    change(a.system.design);
    await assert.rejects(as(owner,"build",a),locked,"a player's rebuild");
    // As for the chassis, the GM has no bypass: the design must be set back.
    await assert.rejects(command("build",a),locked,"the GM's rebuild");
    assert.deepEqual(a.system.tires,tires,"nothing was rebuilt");
    await assert.rejects(command("start",a),locked);
    assert.equal(encounter().active,false);
    await assert.rejects(command("purchaseWeapon",a,{...payload,preset:"gun",mount:"front"}),locked);
  });

  test(`before the first build the ${label} is a free design choice`,async()=>{
    const {a}=await car({build:false});
    change(a.system.design);
    await as(owner,"build",a);
    assert.ok(changed(a));
    assert.equal(a.system.originalConstruction.bodyRecorded,true);
  });
}

test("the first build records the values; with the design set back, a rebuild passes again",async()=>{
  const {a}=await car();
  assert.deepEqual({body:a.system.originalConstruction.body,wheels:a.system.originalConstruction.wheels,reversed:a.system.originalConstruction.reversed},{body:"midsize",wheels:4,reversed:false});
  a.system.design.body="luxury";
  await assert.rejects(command("build",a),locked);
  a.system.design.body="midsize";
  await command("build",a);
});

test("a vehicle recorded before the body lock adopts its current body, wheels and layout at its next encounter start or build",async()=>{
  const {a}=await car();
  for(const key of ["body","wheels","reversed"])delete a.system.originalConstruction[key];
  a.system.originalConstruction.bodyRecorded=false;
  a.system.design.wheels=6;// whatever it has now is taken as built
  await command("start",a);
  assert.deepEqual({recorded:a.system.originalConstruction.bodyRecorded,wheels:a.system.originalConstruction.wheels},{recorded:true,wheels:6});
  await command("end");
  const {a:other}=await car();
  other.system.originalConstruction.bodyRecorded=false;
  other.system.design.body="luxury";
  await command("build",other);
  assert.equal(other.system.originalConstruction.body,"luxury");
  other.system.design.body="midsize";
  await assert.rejects(command("build",other),locked);
});
