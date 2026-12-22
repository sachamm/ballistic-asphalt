// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {designFor,execute} from "../module/services/gameplay.mjs";
import {createTripMass} from "../module/rules/trip-mass.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
async function fixture() {
  const people=[driver("First pilot"),driver("Second pilot")],cars=people.map((p,i)=>vehicle(`Car ${i}`,p));game.actors.push(...people,...cars);
  for(const car of cars){Object.assign(car.system.design,{body:"compact",chassis:"extraHeavy"});for(const [face,armor]of Object.entries(car.system.armor))if(face!=="front")Object.assign(armor,{value:0,max:0});await car.createEmbeddedDocuments("Item",[{name:"Original cargo mass",type:"component",system:{kind:"massBlock",location:"cargo",weight:0,spaces:0,cost:0,durability:{value:1,max:1}}}]);const block=car.items[0],base=designFor(car).weight;assert(base<=4000,`Fixture mass ${base} must fit the prepared state`);block.system.weight=4000-base;assert.equal(designFor(car).weight,4000);}
  const source=token(cars[0],0,100,0),target=token(cars[1],0,0,180);return{a:cars[0],b:cars[1],source,target,payload:{tokenUuid:source.uuid,targetUuid:target.uuid,type:"head-on",sideA:"front",sideB:"front"}};
}
test("GM departure recording writes only the versioned record and explicit replacement preserves other state",async()=>{
  const {a}=await fixture(),before=structuredClone(a.toObject());await command("recordTripMass",a,{mass:4001});const first=structuredClone(a.system.tripMass);assert.equal(first.mass,4001);assert.deepEqual(first.rules,legacyRules());
  const after=a.toObject();delete after.system.tripMass;assert.deepEqual(after,before);await command("recordTripMass",a,{mass:4000});assert.equal(a.system.tripMass.mass,4000);assert.equal(first.mass,4001);
});
for(const [label,prepare]of [["owner",()=>{}],["active encounter",()=>{saved.active=true;saved.hitRecords=true;}],["pending crash",a=>{a.system.turnState.crash={kind:"vault",remaining:2};}],["pending special",a=>{a.system.turnState.special={kind:"bootlegger"};}]])test(`departure recording rejects ${label} before gameplay mutation`,async()=>{
  const {a}=await fixture();prepare(a);const before=worldSnapshot();await assert.rejects(execute({action:"recordTripMass",actorUuid:a.uuid,payload:{mass:4001}},label==="owner"?owner:gm));assert.deepEqual(worldSnapshot(),before);
});
for(const mass of [0,-1,4000.5,Number.MAX_SAFE_INTEGER+1,NaN,"4001"])test(`invalid departure input ${String(mass)} preserves the previous snapshot`,async()=>{
  const {a}=await fixture();await command("recordTripMass",a,{mass:4001});const before=worldSnapshot();await assert.rejects(command("recordTripMass",a,{mass}));assert.deepEqual(worldSnapshot(),before);
});
test("unknown present metadata cannot be overwritten as if it were absent legacy data",async()=>{
  const {a}=await fixture();a.system.tripMass={version:2,mass:4001,future:{keep:true}};const before=worldSnapshot();await assert.rejects(command("recordTripMass",a,{mass:4000}),/Unsupported departure/);assert.deepEqual(worldSnapshot(),before);
});
test("a canceled Actor update is not reported as a successfully recorded departure",async()=>{
  const {a}=await fixture(),before=worldSnapshot();a.update=async()=>undefined;await assert.rejects(command("recordTripMass",a,{mass:4001}),/not confirmed saved/);assert.deepEqual(worldSnapshot(),before);
});
test("departure mass survives ammunition/cargo changes and encounter boundaries without changing design statistics",async()=>{
  const {a}=await fixture(),before=designFor(a);await command("recordTripMass",a,{mass:4001});assert.deepEqual(designFor(a),before);const stored=structuredClone(a.system.tripMass);
  a.items[0].system.weight-=100;await a.createEmbeddedDocuments("Item",[{name:"Original partly loaded gun",type:"weapon",system:{kind:"gun",weight:50,spaces:1,cost:100,ammoWeight:1,ammoCost:1,ammunition:{value:3,max:20},durability:{value:3,max:3}}}]);a.items[1].system.ammunition.value=1;
  await command("start");assert.deepEqual(a.system.tripMass,stored);await command("end");await command("start");assert.deepEqual(a.system.tripMass,stored);
});
test("recorded source and legacy target use their separate mass inputs in an ordinary collision",async()=>{
  const {a,b,payload}=await fixture();await command("recordTripMass",a,{mass:4001});await command("start");a.system.speed=20;a.system.handling=6;b.system.handling=6;
  const report=await command("collision",a,payload);assert.equal(a.system.armor.front.value,18);assert.equal(b.system.armor.front.value,17);assert.match(report,/4001 lb \(recorded departure\)/);assert.match(report,/4000 lb \(legacy design estimate with full magazines\)/);
});
test("an explicit new departure changes the derived band while legacy collisions keep their existing result",async()=>{
  const {a,b,payload}=await fixture();await command("recordTripMass",a,{mass:4001});await command("recordTripMass",a,{mass:4000});await command("start");a.system.speed=20;a.system.handling=6;b.system.handling=6;await command("collision",a,payload);assert.equal(b.system.armor.front.value,18);
});
for(const which of ["source","target"])test(`unsupported ${which} departure rejects before dice or stale equipment writes`,async()=>{
  const {a,b,payload}=await fixture();await command("start");a.system.speed=20;a.system.equipmentHandling=-1;const car=which==="source"?a:b;car.system.tripMass={...createTripMass({id:"prepared",mass:4001},legacyRules()),version:2};
  const before=worldSnapshot(),previousRoll=Roll;let writes=0;for(const actor of [a,b]){const update=actor.update.bind(actor);actor.update=async data=>{writes++;return update(data);};}globalThis.Roll=class{constructor(){throw new Error("Unexpected dice before departure admission");}};
  try{await assert.rejects(command("collision",a,payload),/Unsupported departure/);assert.equal(writes,0);assert.deepEqual(worldSnapshot(),before);}finally{globalThis.Roll=previousRoll;}
});
test("a recorded modifier outside the temporary-speed domain rejects without clamping or mutation",async()=>{
  const {a,payload}=await fixture();await command("recordTripMass",a,{mass:84001});await command("start");a.system.speed=20;a.system.equipmentHandling=-1;const before=worldSnapshot(),previousRoll=Roll;globalThis.Roll=class{constructor(){throw new Error("Unexpected dice outside the printed domain");}};
  try{await assert.rejects(command("collision",a,payload),/printed vehicle damage modifier/);assert.deepEqual(worldSnapshot(),before);}finally{globalThis.Roll=previousRoll;}
});
for(const which of ["source","target"])test(`recorded mass preserves admission of an unsupported ${which} design before impact dice`,async()=>{
  const {a,b,payload}=await fixture();await command("recordTripMass",a,{mass:4001});await command("recordTripMass",b,{mass:4000});await command("start");a.system.speed=20;a.system.equipmentHandling=-1;(which==="source"?a:b).system.design.body="future-body";
  const before=worldSnapshot(),previousRoll=Roll;globalThis.Roll=class{constructor(){throw new Error("Unexpected impact roll");}};
  try{await assert.rejects(command("collision",a,payload),/body/i);assert.deepEqual(worldSnapshot(),before);}finally{globalThis.Roll=previousRoll;}
});
