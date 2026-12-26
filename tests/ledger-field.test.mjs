// SPDX-License-Identifier: GPL-3.0-only
// Found live (#186): Import Data and a player's copied vehicle replace the whole service record, which the ledger
// field refused as malformed. scripts/check-foundry.mjs checks the same against the installed core.
import test from "node:test";
import assert from "node:assert/strict";

const VALUE=Symbol("value");
class DataFieldOperator{constructor(value){this[VALUE]=value;}static get(value){return value instanceof DataFieldOperator?value[VALUE]:value;}}
class ForcedReplacement extends DataFieldOperator{}
class AnyField{_updateDiff(key,value,options,state){state.diff[key]=value;state.source[key]=DataFieldOperator.get(value);}}
class ObjectField{_updateDiff(key,value,options,state){state.source[key]={...state.source[key],...value};}}
const previous=globalThis.foundry;
globalThis.foundry={data:{fields:{AnyField,ObjectField},operators:{DataFieldOperator,ForcedReplacement}}};
const {RawLedgerField}=await import("../module/data-models/ledger-field.mjs?ledger-field-test");
test.after(()=>{if(previous===undefined)delete globalThis.foundry;else globalThis.foundry=previous;});
const save=(source,value)=>{const state={source,diff:{}};new RawLedgerField()._updateDiff("ledger",value,{},state);return state;};

test("replacing the whole record takes a well-formed ledger as given",()=>{
  const value=new ForcedReplacement({a:{delta:5}}),state=save({},value);
  assert.deepEqual(state.source.ledger,{a:{delta:5}});assert.equal(state.diff.ledger,value,"the saved change stays a replacement");
  assert.deepEqual(save({},new ForcedReplacement({})).source.ledger,{});
});
test("a malformed ledger in a replaced record is refused",()=>{
  for(const bad of [[],"text",null,7,undefined])assert.throws(()=>save({},new ForcedReplacement(bad)),/malformed/);
});
test("a stored ledger still changes only through its own keys",()=>{
  assert.throws(()=>save({ledger:{a:1}},new ForcedReplacement({b:2})),/own keys/);
  for(const bad of [[],"text",null,7])for(const value of [{b:2},new ForcedReplacement({b:2})])assert.throws(()=>save({ledger:bad},value),/malformed/);
  assert.deepEqual(save({ledger:{a:1}},{b:2}).source.ledger,{a:1,b:2});
});
