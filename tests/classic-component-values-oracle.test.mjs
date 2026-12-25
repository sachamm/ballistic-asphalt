// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";

const oracle=JSON.parse(readFileSync(new URL("./fixtures/classic-2014-component-values.json",import.meta.url),"utf8"));
const copy=id=>structuredClone(PRESETS[id]);
function increment(design,item,expected) {
  const before=construction({...design,items:[]}),after=construction({...design,items:[item]});
  for(const field of ["cost","weight"])assert.equal(after[field]-before[field],expected[field],field);
  if(expected.spaces!==undefined)assert.equal(after.usedSpaces-before.usedSpaces,expected.spaces,"interior spaces");
  return after;
}

test("selected source fixture covers all existing component IDs without declaring unprinted fields",()=>{
  assert.equal(oracle.listed.length,20);
  assert.equal(new Set(oracle.listed.map(row=>row.id)).size,20);
  assert.equal(oracle.frames.length,3);assert.equal(oracle.aerodynamics.length,5);
  assert.equal(oracle.ramplates.length,5);assert.equal(oracle.guards.length,10);
  assert.equal(oracle.guards.filter(row=>row.overweight).length,3);
  const selected=[...oracle.listed.map(row=>row.id),"rollCage","spoiler","airdam","ramplate","decoyRamplate","bumperSpikesFront","bumperSpikesRear","brushcutter","portableShopCase","searchlight","armoredSearchlight","bodyBlades","fakeBlades","wheelguard",
    // Universal variants derive from the listed turrets (tests/universal-turrets.test.mjs).
    "universalTurret1","universalTurret2","universalTurret3","universalPopup1","universalPopup2","universalPopup3"].sort();
  // This oracle is Classic's; other publications' components have their own tests.
  assert.deepEqual(Object.entries(PRESETS).filter(([,item])=>item.type==="component"&&item.flags["ballistic-asphalt"].source.publication==="classic-2014").map(([id])=>id).sort(),selected);
  for(const row of oracle.listed)assert(!("durability" in row.fields));
});

for(const {id,page,fields}of oracle.listed)test(`selected source component fields and design increment: ${id}`,()=>{
  const item=copy(id);
  assert.equal(item.type,"component");
  assert.deepEqual(item.flags["ballistic-asphalt"].source,{publication:"classic-2014",page:id==="weaponLink"?33:page});
  for(const [field,expected]of Object.entries(fields))assert.equal(item.system[field],expected,field);
  // The pair actuator needs configured guard members for a legal installation.
  // Numeric accounting here does not declare an isolated actuator a valid design.
  increment({body:"van"},item,fields);
});

for(const row of oracle.frames)test(`selected source frame increment: ${row.body}/${row.armorType}`,()=>{
  const item=copy("rollCage");
  assert.equal(item.flags["ballistic-asphalt"].source.page,58);
  assert.equal(item.system.spaces,1);
  assert.equal(increment({body:row.body,plant:row.plant,armorType:row.armorType},item,row).valid,true);
});

for(const row of oracle.aerodynamics)for(const id of ["spoiler","airdam"])test(`selected source aerodynamic increment: ${id}/${row.material}/${row.metal}`,()=>{
  const item=copy(id);Object.assign(item.system,{armorType:row.material,aeroMetal:row.metal});
  assert.equal(item.flags["ballistic-asphalt"].source.page,59);
  assert.equal(increment({body:"midsize"},item,row).valid,true);
});

for(const row of oracle.ramplates)test(`selected source front reinforcement increment: ${row.material}/${row.metal}`,()=>{
  const item=copy("ramplate");
  assert.equal(item.flags["ballistic-asphalt"].source.page,57);
  assert.equal(increment({body:"midsize",armorType:row.material,armor:{front:row.plastic},metal:{front:row.metal}},item,row).valid,true);
});

for(const row of oracle.guards)test(`selected source car guard construction: ${row.material}/${row.plastic}/${row.metal}`,()=>{
  const item=copy("wheelguard");
  Object.assign(item.system,{armorType:row.material,guardCorner:"front-left",guardConfigured:true,
    guardArmor:{value:row.plastic,max:row.plastic},guardMetal:{value:row.metal,max:row.metal}});
  const design={body:"midsize",armorType:row.material,metal:{front:row.metal?1:0}};
  assert.equal(item.flags["ballistic-asphalt"].source.page,59);
  if(row.overweight) {
    const after=construction({...design,items:[item]});
    assert.equal(after.valid,false);
    assert(after.errors.some(error=>error.includes("40 lb limit")),after.errors.join("; "));
  } else assert.equal(increment(design,item,row).valid,true);
});
