// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readTripMass,createTripMass,collisionMass} from "../module/rules/trip-mass.mjs";
import {TRIP_MASS_ORACLE as c} from "./fixtures/classic-2014-trip-mass.mjs";
test("source selected departure DM survives changed estimates until an explicit new record",()=>{
  const tripMass=createTripMass({id:c.initial.tripId,mass:c.initial.mass},c.rules),system={tripMass,rules:c.rules};
  assert.equal(collisionMass(system,()=>c.initial.mass).modifier,c.initial.expectedModifier);
  for(const estimate of c.changedCurrentEstimates){let reads=0;assert.equal(collisionMass(system,()=>{reads++;return estimate;}).modifier,c.retainedModifier);assert.equal(reads,0);}
  system.tripMass=createTripMass({id:c.replacement.tripId,mass:c.replacement.mass},c.rules);assert.equal(collisionMass(system,()=>9000).modifier,c.replacement.expectedModifier);
  assert.equal(tripMass.mass,c.initial.mass);assert(Object.isFrozen(tripMass));assert(Object.isFrozen(tripMass.rules));
});
test("only absent or exact empty legacy state uses the supplied design estimate",()=>{
  for(const tripMass of [undefined,{},Object.create(null)]){assert.equal(readTripMass(tripMass,c.rules),null);let reads=0;assert.deepEqual(collisionMass({tripMass,rules:c.rules},()=>{reads++;return 4000;}),{mass:4000,modifier:2/3,origin:"legacy-design-estimate",tripId:null});assert.equal(reads,1);}
});
const valid=()=>({version:1,id:"trip-1",mass:4001,rules:{...c.rules}});
for(const [label,change]of [
  ["future version",v=>v.version=2],["unknown field",v=>v.future=true],["partial context",v=>v.rules={}],
  ["future context",v=>v.rules.profileVersion=2],["unknown context field",v=>v.rules.future=true],
  ["empty identity",v=>v.id=""],["oversize identity",v=>v.id="a".repeat(65)],["markup identity",v=>v.id="<trip>"],
  ["zero mass",v=>v.mass=0],["negative mass",v=>v.mass=-1],["fractional mass",v=>v.mass=4000.5],
  ["unsafe mass",v=>v.mass=Number.MAX_SAFE_INTEGER+1],["nonfinite mass",v=>v.mass=Infinity],["string mass",v=>v.mass="4001"],
  ["missing mass",v=>delete v.mass],["array context",v=>v.rules=[]]
])test(`departure metadata rejects ${label} without reading a fallback`,()=>{
  const value=valid();change(value);let reads=0;assert.throws(()=>collisionMass({tripMass:value,rules:c.rules},()=>{reads++;return 4000;}));assert.equal(reads,0);
});
test("inherited and non-record metadata cannot become an absent legacy record",()=>{
  for(const tripMass of [null,[],"",0,Object.create(valid()),{[Symbol("future")]:1}])assert.throws(()=>readTripMass(tripMass,c.rules));
});
test("a complete supported record round-trips without mutating the supplied object",()=>{
  const value=valid(),before=structuredClone(value),read=readTripMass(value,c.rules);assert.deepEqual(value,before);assert.deepEqual(read,before);assert.notEqual(read,value);assert.notEqual(read.rules,value.rules);
});
test("unsupported Actor context never reaches a legacy mass fallback",()=>{
  for(const tripMass of [undefined,{},valid()]){let reads=0;assert.throws(()=>collisionMass({tripMass,rules:{...c.rules,profileVersion:2}},()=>{reads++;return 4000;}));assert.equal(reads,0);}
});
