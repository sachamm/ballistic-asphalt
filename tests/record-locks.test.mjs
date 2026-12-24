// SPDX-License-Identifier: GPL-3.0-only
// Issue #23, Sacha's rulings of 2026-12-24 (phases: design, build, fight, repair/refit, fight again): after the first
// build a player can't type in armor points, a part's stats, or movement and power, and the sidecar's side locks
// with its frame. Armor points change through the paid purchase (and, later, taking points off); a record of the
// points built and paid for refuses a rebuild or encounter start that exceeds it. Combat damage and repairs work as
// before. These tests turn the #23 close-out audit's cases into real ones.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,gm,owner} from "./support/gameplay-fixture.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {ARMOR_EXCEEDS_RECORD,CALCULATED_VEHICLE_FIELDS,LIVE_VEHICLE_FIELDS,ITEM_STAT_FIELDS,LOCKED_ITEM_ADD,LOCKED_ITEM_FIELD,LOCKED_VEHICLE_FIELD,armorRecord,builtArmor,changedSystemPaths} from "../module/rules/record-locks.mjs";
import {checkItemPresence,checkItemUpdate,checkVehicleUpdate} from "../module/services/record-locks.mjs";
import {SIDECAR_LOCKED} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
beforeEach(()=>{resetGameplay();ui.notifications.warn=()=>{};});

const FACINGS=["front","rear","left","right","top","underbody"];
const as=(user,action,actor,payload={})=>execute({action,actorUuid:actor.uuid,payload:{phase:phaseKey(encounter()),...payload}},user);
const exceeds=error=>error.message===ARMOR_EXCEEDS_RECORD;
// The fixture's 2d6 always rolls 6: a Mechanic+3 passes the Medium armor installation.
async function car({build=true}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design={...a.system.design,tire:"standard"};
  if(build)await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}
async function cycle() {
  const p=driver("Rider"),a=vehicle("Cycle",p);p.system.mechanic=3;
  a.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
  a.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  a.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
  a.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:2,max:2,metal:0,metalMax:0}]));
  game.actors.push(p,a);await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,payload:{person:p.id,tools:"basic"}};
}

// --- Armor points --------------------------------------------------------------------------------------------------
test("the armor record holds each section's installed plastic and metal points per facing",()=>{
  const system={armor:{front:{max:5,metalMax:2}},sidecarArmor:{rear:{max:3}}};
  const record=armorRecord(system);
  assert.deepEqual([record.recorded,record.body.front,record.body.rear,record.sidecar.rear],[true,{plastic:5,metal:2},{plastic:0,metal:0},{plastic:3,metal:0}]);
  assert.deepEqual(builtArmor(system,{}),record,"an unrecorded vehicle adopts its armor");
  assert.throws(()=>builtArmor({armor:{front:{max:6,metalMax:2}}},record),exceeds);
  assert.doesNotThrow(()=>builtArmor({armor:{front:{max:4,metalMax:2}}},record),"fewer points than the record are not refused");
});

for(const [label,kind,change] of [
  ["plastic armor points","car",a=>{a.system.armor.front.max+=5;a.system.armor.front.value+=5;}],
  ["metal armor points","car",a=>{a.system.armor.front.metalMax+=2;a.system.armor.front.metal+=2;}],
  ["sidecar armor points","cycle",a=>{a.system.sidecarArmor.front.max+=3;a.system.sidecarArmor.front.value+=3;}]
]) test(`after the first build, typed-in ${label} are refused at rebuild (player and GM) and encounter start`,async()=>{
  const {a}=kind==="car"?await car():await cycle();
  change(a);
  await assert.rejects(as(owner,"build",a),exceeds,"a player's rebuild");
  await assert.rejects(command("build",a),exceeds,"the GM's rebuild: armor is bought, not typed in");
  await assert.rejects(command("start",a),exceeds);
  assert.equal(encounter().active,false);
});

test("before the first build armor points are a free design choice",async()=>{
  const {a}=await car({build:false});
  a.system.armor.front.max=30;a.system.armor.front.value=30;
  await as(owner,"build",a);
  assert.equal(a.system.installedArmor.body.front.plastic,30);
});

test("a paid armor installation raises the record in the same write, so the next rebuild passes",async()=>{
  const {a,payload}=await car();
  const before=a.system.installedArmor.body.front.plastic;
  await command("purchaseArmor",a,{...payload,facing:"front",layer:"plastic",points:3});
  assert.equal(a.system.armor.front.max,before+3);
  assert.equal(a.system.installedArmor.body.front.plastic,before+3);
  await command("build",a);
  await command("start",a);
  assert.equal(encounter().active,true);
});

test("combat damage and repairs change current points only, which the record does not hold",async()=>{
  const {a,payload}=await car();
  a.system.armor.front.value=4;// damage
  await command("build",a);
  await command("service",a,{...payload,operation:"repair",target:"armor:front"});
  assert.ok(a.system.armor.front.value>4,"repaired");
  await command("build",a);
});

test("an armor type change takes the old points off the record with the armor",async()=>{
  const {a,payload}=await car();
  await command("changeArmorType",a,{...payload,armorType:"fireproof"});
  assert.equal(a.system.installedArmor.body.front.plastic,a.system.armor.front.max,"the record follows the points installed so far");
});

test("a GM's correction downward lowers the record at the next rebuild",async()=>{
  const {a}=await car();
  a.system.armor.front.max=10;a.system.armor.front.value=10;
  await command("build",a);
  assert.equal(a.system.installedArmor.body.front.plastic,10);
  a.system.armor.front.max=20;a.system.armor.front.value=20;
  await assert.rejects(command("build",a),exceeds,"so the points can't be typed back in");
});

test("a vehicle built before the armor record adopts its current points at its next encounter start or build",async()=>{
  const {a}=await car();
  a.system.installedArmor={};a.system.armor.rear.max=25;
  await command("start",a);
  assert.equal(a.system.installedArmor.body.rear.plastic,25);
  await command("end");
  const {a:other}=await car();
  other.system.installedArmor={};other.system.armor.left.max=22;
  await command("build",other);
  assert.equal(other.system.installedArmor.body.left.plastic,22);
});

test("removing and refitting a sidecar moves its armor's record with it",async()=>{
  const {a,payload}=await cycle();
  await command("service",a,{...payload,operation:"removeSidecar"});
  assert.deepEqual(a.system.installedArmor.sidecar.front,{plastic:0,metal:0});
  const entry=a.system.service.salvaged.find(part=>part.system.kind==="sidecarFrame");
  await command("service",a,{...payload,operation:"installPart",target:`stock:${entry.inventoryId}`});
  assert.deepEqual(a.system.installedArmor.sidecar.front,{plastic:2,metal:0});
  await command("build",a);
});

// --- Sidecar side --------------------------------------------------------------------------------------------------
test("after the first build the sidecar side is locked with its frame; before it, it is free",async()=>{
  const {a}=await cycle();
  assert.deepEqual([a.system.originalConstruction.sidecarSideRecorded,a.system.originalConstruction.sidecarSide],[true,"right"]);
  a.system.design.sidecarSide="left";
  await assert.rejects(as(owner,"build",a),error=>error.message===SIDECAR_LOCKED);
  await assert.rejects(command("build",a),error=>error.message===SIDECAR_LOCKED);
  await assert.rejects(command("start",a),error=>error.message===SIDECAR_LOCKED);
  // An older record adopts the current side.
  a.system.originalConstruction.sidecarSideRecorded=false;
  await command("build",a);
  assert.equal(a.system.originalConstruction.sidecarSide,"left");
});

test("the paid sidecar fitting records its side",async()=>{
  const {a,payload}=await cycle();
  await command("service",a,{...payload,operation:"removeSidecar"});
  assert.deepEqual([a.system.originalConstruction.sidecarSideRecorded,a.system.originalConstruction.sidecarSide],[true,""]);
  const entry=a.system.service.salvaged.find(part=>part.system.kind==="sidecarFrame");
  await command("service",a,{...payload,operation:"installPart",target:`stock:${entry.inventoryId}`});
  assert.equal(a.system.originalConstruction.sidecarSide,"right");
});

// --- Typing in fields (the pre-save hooks) --------------------------------------------------------------------------
test("the update paths are read from both dotted and nested changes",()=>{
  assert.deepEqual(changedSystemPaths({"system.armor.front.max":3,name:"x"}),["armor.front.max"]);
  assert.deepEqual(changedSystemPaths({system:{power:{max:4},notes:"n"}}).sort(),["notes","power.max"]);
});

test("after the first build a player can't type in armor, movement or power on the vehicle; the GM can, and before the build anyone can",async()=>{
  const {a}=await car();
  for(const path of ["armor.front.max","armor.front.value","armor.front.metal","armor.front.metalMax","sidecarArmor.left.max",...CALCULATED_VEHICLE_FIELDS,...LIVE_VEHICLE_FIELDS]) {
    const warnings=[];ui.notifications.warn=text=>warnings.push(text);
    assert.equal(checkVehicleUpdate(a,{[`system.${path}`]:1},{},owner.id),false,path);
    assert.deepEqual(warnings,[LOCKED_VEHICLE_FIELD]);
    assert.equal(checkVehicleUpdate(a,{[`system.${path}`]:1},{},gm.id),true,`${path} (GM)`);
  }
  assert.equal(checkVehicleUpdate(a,{"system.notes":"x"},{},owner.id),true,"notes stay open");
  assert.equal(checkVehicleUpdate(a,{"system.design.sidecarSide":"left"},{},owner.id),true,"design edits are refused at rebuild instead");
  const {a:fresh}=await car({build:false});
  assert.equal(checkVehicleUpdate(fresh,{"system.armor.front.max":30},{},owner.id),true);
});

test("after the first build a player can't type in a part's stats; the GM can, notes stay open, and before the build anyone can",async()=>{
  const {a}=await car();
  await command("preset",a,{preset:"gun"});
  const gun=a.items.find(item=>item.type==="weapon");
  for(const path of ITEM_STAT_FIELDS) {
    assert.equal(checkItemUpdate(gun,{[`system.${path}`]:1},{},owner.id),false,path);
    assert.equal(checkItemUpdate(gun,{[`system.${path}`]:1},{},gm.id),true,`${path} (GM)`);
  }
  assert.equal(checkItemUpdate(gun,{system:{damage:"9d6"}},{},owner.id),false,"nested form too");
  assert.equal(checkItemUpdate(gun,{"system.notes":"mine"},{},owner.id),true);
  const {a:fresh}=await car({build:false});
  await as(owner,"preset",fresh,{preset:"gun"});
  assert.equal(checkItemUpdate(fresh.items[0],{"system.damage":"9d6"},{},owner.id),true);
});

test("a spoiler's armor material is a part stat: GM-only after the first build",async()=>{
  const {a}=await car();
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.spoiler)]);
  const spoiler=a.items.find(item=>item.system.kind==="spoiler");
  assert.equal(checkItemUpdate(spoiler,{"system.armorType":"fireproof"},{},owner.id),false);
  assert.equal(checkItemUpdate(spoiler,{"system.aeroMetal":true},{},owner.id),false);
  assert.equal(checkItemUpdate(spoiler,{"system.armorType":"fireproof"},{},gm.id),true);
});

test("after the first build a player can't create or delete a part outright (a dropped item, say); the GM can",async()=>{
  const {a}=await car();
  await command("preset",a,{preset:"gun"});
  const gun=a.items.find(item=>item.type==="weapon");
  const warnings=[];ui.notifications.warn=text=>warnings.push(text);
  assert.equal(checkItemPresence(gun,{},{},owner.id),false,"create (data, options, userId)");
  assert.equal(checkItemPresence(gun,{},owner.id),false,"delete (options, userId)");
  assert.deepEqual(warnings,[LOCKED_ITEM_ADD,LOCKED_ITEM_ADD]);
  assert.equal(checkItemPresence(gun,{},{},gm.id),true);
  const {a:fresh}=await car({build:false});
  await as(owner,"preset",fresh,{preset:"gun"});
  assert.equal(checkItemPresence(fresh.items[0],{},{},owner.id),true);
  assert.match(LOCKED_ITEM_FIELD,/buying, installing from inventory or selling/);
});
