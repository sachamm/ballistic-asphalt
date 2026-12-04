// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {canonical,prepareReplay} from "../experiments/architecture/effect-replay.mjs";

test("experiment encoding is deterministic, readable JSON for dense finite state and shared references",()=>{
  const shared={text:'Original "quoted" text\n',value:2/3},value={z:[null,true,false,0,shared],a:shared};
  const encoded=canonical(value);assert.deepEqual(JSON.parse(encoded),value);assert.equal(encoded,canonical({a:shared,z:value.z}));assert.equal(value.a,shared);
});

for(const [label,value]of [["one hole",Array(1)],["two holes",Array(2)],["inner hole",[1,,3]],["extra array property",Object.assign([1],{futureMeaning:true})],["symbol array property",Object.assign([1],{[Symbol("future")]:true})]])test(`experiment rejects ${label} instead of changing its JSON meaning`,()=>{
  assert.throws(()=>canonical(value),TypeError);
  assert.throws(()=>prepareReplay({id:"original-encoding-probe",effects:[],random:value,initial:{},result:"Original probe"}),TypeError);
});

test("experiment rejects unsupported descriptors without invoking getters",()=>{
  let reads=0;const object={};Object.defineProperty(object,"value",{enumerable:true,get(){reads++;return 1;}});
  const array=[1];Object.defineProperty(array,"0",{enumerable:true,get(){reads++;return 1;}});
  for(const value of [object,array]){assert.throws(()=>canonical(value),TypeError);assert.throws(()=>prepareReplay({id:"original-getter-probe",effects:[],random:[],initial:{value},result:"Original probe"}),TypeError);}
  assert.equal(reads,0);
  const hidden={};Object.defineProperty(hidden,"futureMeaning",{value:true});assert.throws(()=>canonical(hidden),TypeError);
  assert.throws(()=>canonical({[Symbol("future")]:true}),TypeError);
});

test("experiment rejects cycles as unsupported JSON without a stack overflow",()=>{
  const object={},array=[];object.self=object;array.push(array);
  for(const value of [object,array])assert.throws(()=>canonical(value),TypeError);
});

test("experiment rejects a custom array prototype before it can replace the effect mapping",()=>{
  let reads=0;const effects=[{target:"actor",before:{value:0},after:{value:1}}];
  Object.setPrototypeOf(effects,{get map(){reads++;return()=>[];}});
  assert.throws(()=>prepareReplay({id:"original-prototype-probe",effects,random:[],initial:{actor:{value:0}},result:"Original probe"}),TypeError);
  assert.equal(reads,0);assert.equal(effects.length,1);
});
