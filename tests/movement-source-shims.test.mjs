// SPDX-License-Identifier: GPL-3.0-only
// Installed v14 DTO compatibility shapes, not effect execution or provenance.
import {test} from "node:test";
import assert from "node:assert/strict";
import {copyMovementData,copyMovementItemData,sameMovementData} from "../module/services/movement-snapshot.mjs";
function alias(object,key,counter,{writable=false,enumerable=false,configurable=true}={}) {
  Object.defineProperty(object,key,{get(){counter.gets++;return "Must not be read";},set:writable?function(){counter.sets++;}:undefined,enumerable,configurable});
}
function fixture({start=null,provenance=null,changes=true}={}) {
  const counter={gets:0,sets:0},effect={name:"Disabled fixture",disabled:true,system:{changes:changes?[{key:"system.handling",type:"add",value:0,phase:"initial"}]:[]},start,duration:{value:1,units:"rounds",expiry:"turnStart",expired:false},flags:{},_stats:{exportSource:provenance}},item={name:"Item fixture",system:{kind:"fixture",equals:"saved",toJSON:"saved"},flags:{},_stats:{exportSource:provenance},effects:[effect]};
  for(const document of [item,effect])alias(document.flags,"exportSource",counter);
  alias(effect,"changes",counter,{writable:true});for(const change of effect.system.changes)alias(change,"mode",counter,{writable:true});
  if(start!==null)alias(effect.duration,"combat",counter,{writable:true});
  for(const key of ["startTime","startRound","startTurn"])alias(effect.duration,key,counter,{writable:true});
  for(const key of ["seconds","rounds","turns"])alias(effect.duration,key,counter);
  return {item,effect,counter};
}
const populatedStart=()=>({combat:null,time:0,round:0,turn:0});
for(const start of [null,populatedStart()])for(const provenance of [null,{worldId:"fixture",coreVersion:"14.370",systemId:"ballistic-asphalt",systemVersion:"0.1.1"}])for(const changes of [false,true])test(`known source aliases omit without callbacks: start=${start===null?"null":"record"}, provenance=${provenance===null?"null":"record"}, changes=${changes}`,()=>{
  const {item,effect,counter}=fixture({start,provenance,changes}),before=Object.getOwnPropertyDescriptor(item.flags,"exportSource"),expected=JSON.parse(JSON.stringify(item));
  assert.throws(()=>copyMovementData(item),error=>error.code==="movement-data");
  const copied=copyMovementItemData(item);assert.deepEqual(copied,expected);assert.deepEqual(counter,{gets:0,sets:0});
  assert.deepEqual(Object.getOwnPropertyDescriptor(item.flags,"exportSource"),before);assert.equal(Object.hasOwn(copied.flags,"exportSource"),false);assert.equal(Object.hasOwn(copied.effects[0],"changes"),false);assert.equal(Object.hasOwn(copied.effects[0].duration,"seconds"),false);
  assert(sameMovementData(copied._stats.exportSource,provenance));assert(sameMovementData(copied.effects[0].start,start));assert(sameMovementData(copied.effects[0].system.changes,JSON.parse(JSON.stringify(effect.system.changes))));
});
for(const [name,change]of [
  ["canonical provenance",f=>f.item._stats.exportSource={worldId:"changed"}],
  ["effect provenance",f=>f.effect._stats.exportSource={worldId:"changed"}],
  ["change type",f=>f.effect.system.changes[0].type="override"],
  ["change value",f=>f.effect.system.changes[0].value=2],
  ["duration value",f=>f.effect.duration.value=2],
  ["duration units",f=>f.effect.duration.units="seconds"],
  ["start time",f=>f.effect.start.time=1]
])test(`canonical ${name} remains present and changes snapshot equality`,()=>{
  const f=fixture({start:populatedStart()}),before=copyMovementItemData(f.item);change(f);const after=copyMovementItemData(f.item);
  assert.equal(sameMovementData(before,after),false);assert.deepEqual(f.counter,{gets:0,sets:0});assert.deepEqual(after,JSON.parse(JSON.stringify(f.item)));
});
const invalid=[
  ["enumerable flag getter",f=>alias(f.item.flags,"exportSource",f.counter,{enumerable:true})],
  ["nonconfigurable flag getter",f=>alias(f.item.flags,"exportSource",f.counter,{configurable:false})],
  ["flag setter",f=>alias(f.item.flags,"exportSource",f.counter,{writable:true})],
  ["flag data descriptor",f=>Object.defineProperty(f.item.flags,"exportSource",{value:1,enumerable:false,configurable:true})],
  ["missing canonical stats",f=>delete f.item._stats],
  ["missing canonical export source",f=>delete f.item._stats.exportSource],
  ["accessor canonical export source",f=>Object.defineProperty(f.item._stats,"exportSource",{get(){f.counter.gets++;return null;},enumerable:true,configurable:true})],
  ["nonenumerable canonical export source",f=>Object.defineProperty(f.item._stats,"exportSource",{value:null,enumerable:false})],
  ["unrelated flags getter",f=>alias(f.item.flags,"unknown",f.counter)],
  ["unrelated flags data",f=>Object.defineProperty(f.item.flags,"unknown",{value:1})],
  ["nested flag lookalike",f=>{f.item.system.nested={flags:{},_stats:{exportSource:null}};alias(f.item.system.nested.flags,"exportSource",f.counter);}],
  ["nested effects lookalike",f=>{f.item.system.effects=[{flags:{},_stats:{exportSource:null}}];alias(f.item.system.effects[0].flags,"exportSource",f.counter);}],
  ["changes getter without setter",f=>alias(f.effect,"changes",f.counter)],
  ["changes missing canonical array",f=>delete f.effect.system.changes],
  ["mode getter without setter",f=>alias(f.effect.system.changes[0],"mode",f.counter)],
  ["mode missing canonical type",f=>delete f.effect.system.changes[0].type],
  ["duration count setter",f=>alias(f.effect.duration,"seconds",f.counter,{writable:true})],
  ["duration missing canonical value",f=>delete f.effect.duration.value],
  ["duration missing canonical units",f=>delete f.effect.duration.units],
  ["duration start alias without setter",f=>alias(f.effect.duration,"startTime",f.counter)],
  ["duration missing canonical start",f=>delete f.effect.start],
  ["duration missing canonical start field",f=>delete f.effect.start.time],
  ["duration inherited-name lookalike",f=>alias(f.effect.duration,"constructor",f.counter,{writable:true})],
  ["duration prototype-name lookalike",f=>alias(f.effect.duration,"__proto__",f.counter,{writable:true})],
  ["unknown effect getter",f=>alias(f.effect,"unknown",f.counter)]
];
for(const [name,change]of invalid)test(`unknown or mismatched ${name} rejects without callbacks`,()=>{
  const f=fixture({start:populatedStart()});change(f);assert.throws(()=>copyMovementItemData(f.item),error=>error.code==="movement-data");assert.deepEqual(f.counter,{gets:0,sets:0});
});
test("duration combat alias is unsupported against start:null",()=>{
  const f=fixture();alias(f.effect.duration,"combat",f.counter,{writable:true});assert.throws(()=>copyMovementItemData(f.item),error=>error.code==="movement-data");assert.deepEqual(f.counter,{gets:0,sets:0});
});
test("raw local and conditions copying never applies the Item DTO exceptions",()=>{
  const f=fixture();for(const value of [f.item,f.effect,{flags:f.item.flags,_stats:f.item._stats}])assert.throws(()=>copyMovementData(value),error=>error.code==="movement-data");assert.deepEqual(f.counter,{gets:0,sets:0});
});
