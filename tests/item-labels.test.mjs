// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {itemActionLabels} from "../module/sheets/item-labels.mjs";
const item=(id,name)=>({id,name});
test("distinct item names need no visible numbering and leave source rows unchanged",()=>{
  const rows=[item("a","Front gun"),item("b","Rear gun")],before=structuredClone(rows),labels=itemActionLabels(rows,{noun:"Weapon"});
  assert.deepEqual([...labels],[['a',{name:"Front gun",ordinal:"",label:"Front gun"}],['b',{name:"Rear gun",ordinal:"",label:"Rear gun"}]]);assert.deepEqual(rows,before);assert(Object.isFrozen(labels.get("a")));
});
test("duplicate names number only matching items in the supplied row order",()=>{
  const labels=itemActionLabels([item("a","Gun"),item("other","Other"),item("b","Gun")],{noun:"Weapon"});
  assert.deepEqual(labels.get("a"),{name:"Gun",ordinal:"Weapon 1 of 2",label:"Gun · Weapon 1 of 2"});assert.deepEqual(labels.get("b"),{name:"Gun",ordinal:"Weapon 2 of 2",label:"Gun · Weapon 2 of 2"});assert.deepEqual(labels.get("other"),{name:"Other",ordinal:"",label:"Other"});
});
test("rendered whitespace is normalized for name matching",()=>{
  const labels=itemActionLabels([item("a","  Spare\n clip\t"),item("b","Spare clip")],{noun:"Spare"});
  assert.equal(labels.get("a").name,"Spare clip");assert.equal(labels.get("a").label,"Spare clip · Spare 1 of 2");assert.equal(labels.get("b").ordinal,"Spare 2 of 2");
});
test("empty names share an explicit fallback and markup remains literal text",()=>{
  const literal='<b>Original</b> & "name"',labels=itemActionLabels([item("a"," "),item("b",null),item("c",literal)],{noun:"Weapon",fallback:"Unnamed weapon"});
  assert.equal(labels.get("a").name,"Unnamed weapon");assert.equal(labels.get("a").label,"Unnamed weapon · Weapon 1 of 2");assert.equal(labels.get("b").label,"Unnamed weapon · Weapon 2 of 2");assert.equal(labels.get("c").name,literal);assert.equal(labels.get("c").label,literal);
});
test("literal ordinal-like names cannot collide with generated duplicate labels",()=>{
  const rows=[item("a","Gun"),item("b","Gun"),item("c","Gun · Weapon 1 of 2"),item("d","Gun · Weapon 1 of 4")],labels=itemActionLabels(rows,{noun:"Weapon"});
  assert.equal(new Set([...labels.values()].map(row=>row.label)).size,4);assert.equal(labels.get("a").label,"Gun · Weapon 1 of 4");assert.equal(labels.get("c").label,"Gun · Weapon 1 of 2 · Weapon 3 of 4");assert.equal(labels.get("d").label,"Gun · Weapon 1 of 4 · Weapon 4 of 4");
});
test("collection-wide suffixes distinguish single/double digit positions while keeping each name first",()=>{
  const rows=[item("a","Gun"),item("b","Gun"),item("c","Gun · Weapon 1 of 2"),...Array.from({length:11},(_,index)=>item(`other-${index}`,`Other ${index}`))],labels=itemActionLabels(rows,{noun:"Weapon"});
  assert.equal(new Set([...labels.values()].map(row=>row.label)).size,14);assert.equal(labels.get("a").ordinal,"Weapon 1 of 14");assert.equal(labels.get("other-7").ordinal,"Weapon 11 of 14");for(const row of rows)assert(labels.get(row.id).label.startsWith(row.name+" · "));
});
test("rename, reorder and removal change presentation without changing identity keys",()=>{
  const a=item("a","Gun"),b=item("b","Gun");assert.equal(itemActionLabels([b,a],{noun:"Weapon"}).get("a").ordinal,"Weapon 2 of 2");
  b.name="Other";assert.equal(itemActionLabels([a,b]).get("a").label,"Gun");assert.deepEqual([...itemActionLabels([b]).keys()],["b"]);
});
test("separate eligible spare lists use their own list order and do not share results",()=>{
  const a=item("a","Clip"),b=item("b","Clip"),one=itemActionLabels([a,b],{noun:"Spare"}),two=itemActionLabels([b],{noun:"Spare"});
  assert.equal(one.get("b").label,"Clip · Spare 2 of 2");assert.equal(two.get("b").label,"Clip");one.clear();assert.equal(two.size,1);
});
test("literal special identity keys are safe and empty lists stay empty",()=>{
  assert.equal(itemActionLabels([item("__proto__","A"),item("constructor","B")]).get("__proto__").label,"A");assert.equal(itemActionLabels([]).size,0);
});
for(const ids of [["same","same"],[""],[null],[1]])test(`unsupported item identity list ${JSON.stringify(ids)} cannot alias controls`,()=>{
  assert.throws(()=>itemActionLabels(ids.map(id=>item(id,"Name"))),TypeError);
});
