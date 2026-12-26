// SPDX-License-Identifier: GPL-3.0-only
// Normalized own-input checkpoint characterization, not a source-rule oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,gatherVehicleMove,previewMove,clearPreview,phaseKey} from "../module/services/gameplay.mjs";
import {copyMovementData,sameMovementData} from "../module/services/movement-snapshot.mjs";
import {resetGameplay,documents,saved,scene,driver,vehicle,token,command,owner,gm,Document} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture() {
  const pilot=driver("Pilot"),otherPilot=driver("Other pilot"),car=vehicle("Car",pilot),other=vehicle("Other",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);car.system.speed=60;const source=token(car,150,500,0),obstacle=token(other,900,900,0);canvas.scene=scene;await command("start");
  car.system.equipmentHandling=-1;car.system.conditions={surface:"paved",weather:"dry",bank:"flat",future:{"literal.key":[1]}};
  await car.createEmbeddedDocuments("Item",["First","Second"].map(name=>({name,type:"component",system:{kind:"fixtureEquipment",location:"equipment",durability:{value:1,max:1},notes:""}})));
  return {pilot,car,other,source,obstacle,item:car.items[0],payload:{tokenUuid:source.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
const snapshot=f=>JSON.stringify({world:worldSnapshot(),items:f.car.items.map(i=>i.id)});
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))if(d.update){const original=d.update;d.update=async function(...args){writes.push({id:d.id,patch:structuredClone(args[0])});return original.apply(this,args);};restore.push(()=>d.update=original);}
  const set=game.settings.set;game.settings.set=async(...args)=>{writes.push({kind:"Setting"});return set(...args);};restore.push(()=>game.settings.set=set);
  const roll=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=roll);
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
function injectAfterCapture(f,stage,inject) {
  let calls=0;
  if(stage.endsWith("gather-return")) {
    const original=f.obstacle.toObject,resolve=fromUuid;let injected=false;
    globalThis.fromUuid=async function(uuid,...args){if(uuid===f.source.uuid)calls++;return resolve(uuid,...args);};
    f.obstacle.toObject=function(...args){const result=original.apply(this,args);if(!injected&&calls===(stage.startsWith("final")?2:1)){injected=true;queueMicrotask(inject);}return result;};
    return ()=>{f.obstacle.toObject=original;globalThis.fromUuid=resolve;};
  }
  const schema=f.source.constructor.schema,rotation=schema.getField("rotation"),field=Object.assign(Object.create(Object.getPrototypeOf(rotation)),rotation,{validate(value){const result=rotation.validate(value);if(++calls===(stage.startsWith("final")?2:1))queueMicrotask(inject);return result;}});
  const original=f.source.constructor;f.source.constructor={schema:{getField:key=>key==="rotation"?field:schema.getField(key)}};return ()=>f.source.constructor=original;
}
const changes=[
  {name:"speed",change:f=>f.car.system.speed=0},
  {name:"body",change:f=>f.car.system.design.body="compact"},
  {name:"budget",change:f=>f.car.system.turnState.spent=.25},
  {name:"maneuver flag",change:f=>f.car.system.turnState.maneuvered=true},
  {name:"trace",change:f=>f.car.system.turnState.trace=[{x:1,y:2,rotation:0}]},
  {name:"unknown nested local data",setup:f=>f.car.system.turnState.extension={"literal.key":[1]},change:f=>f.car.system.turnState.extension["literal.key"].push(2)},
  {name:"missing versus undefined",change:f=>f.car.system.turnState.extension=undefined},
  {name:"signed zero",setup:f=>f.car.system.turnState.extension=-0,change:f=>f.car.system.turnState.extension=0},
  {name:"nonfinite marker",setup:f=>f.car.system.turnState.extension=NaN,change:f=>f.car.system.turnState.extension=Infinity},
  {name:"weather",change:f=>f.car.system.conditions.weather="ice"},
  {name:"unknown nested conditions",change:f=>f.car.system.conditions.future["literal.key"].push(2)},
  {name:"item note",change:f=>f.item.system.notes="Changed"},
  {name:"item name",change:f=>f.item.name="Renamed"},
  {name:"item metadata",change:f=>f.item.flags={extension:{"literal.key":[1]}}},
  {name:"item order",change:f=>f.car.items.reverse()},
  {name:"item addition",change:f=>f.car.items.push(new Document("component","Added equipment",{kind:"fixtureEquipment",location:"equipment",durability:{value:1,max:1}}))},
  {name:"item removal",change:f=>f.car.items.pop()},
  {name:"driver availability",change:f=>f.pilot.system.health.value=1},
  {name:"driver busy",change:f=>f.pilot.system.boarding={encounter:"operation"}},
  {name:"wheel eligibility",change:f=>f.car.system.tires=["front-left","front-right"].map(corner=>({corner,value:0,max:9,wheelLost:true,missing:true}))},
  {name:"own unsupported metadata",change:f=>f.car.system.rules={schemaVersion:99},reason:/schema/},
  {name:"driver unsupported metadata",change:f=>f.pilot.system.rules={schemaVersion:99},reason:/schema/},
  {name:"item unsupported metadata",change:f=>f.item.system.rules={schemaVersion:99},reason:/schema/}
];
async function rejectChange(spec,stage,preview=false) {
  const f=await fixture();spec.setup?.(f);const trace=observe();let after,drawn=0;
  const restore=injectAfterCapture(f,stage,()=>{assert.equal(after,undefined);spec.change(f);after=snapshot(f);});
  if(preview){globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};canvas.controls={addChild(){throw Error("Unexpected graphic");}};}
  try {
    await assert.rejects(preview?previewMove(f.car,f.payload,owner):execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),spec.reason??/This vehicle changed/);
    assert.notEqual(after,undefined);assert.equal(snapshot(f),after);assert.deepEqual(trace.rolls,[]);assert.equal(trace.writes.length,stage.startsWith("final")?1:0);
    if(stage.startsWith("final"))assert(Object.hasOwn(trace.writes[0].patch,"system.equipmentHandling"));assert.equal(f.source.y,500);assert.equal(drawn,0);
  }finally{restore();clearPreview();trace.stop();}
}
for(const spec of changes)for(const stage of ["early-gather-return","final-gather-return","early-consumer-return","final-consumer-return"])test(`${spec.name} at ${stage} rejects before further movement effects`,()=>rejectChange(spec,stage));
for(const name of ["speed","budget","weather","item note","driver availability","wheel eligibility","item unsupported metadata"])for(const stage of ["early-gather-return","early-consumer-return"])test(`Preview ${name} at ${stage} rejects without graphic or writes`,()=>rejectChange(changes.find(s=>s.name===name),stage,true));
test("gather retains a closed expected copy separate from source and planner snapshot",async()=>{
  const f=await fixture();f.car.system.turnState.extension={"literal.key":[1]};
  const {snapshot:input,ownInputReadSet}=await gatherVehicleMove(f.car,f.payload,gm),expected=copyMovementData(ownInputReadSet.expected);
  input.local.extension["literal.key"].push(2);input.conditions.future["literal.key"].push(2);input.items[0].system.notes="Changed normalized input";
  assert(sameMovementData(ownInputReadSet.expected,expected));assert.deepEqual(f.car.system.turnState.extension["literal.key"],[1]);assert.equal(f.item.system.notes,"");
});
for(const [name,setup,change]of [
  ["same scalar",()=>{},f=>f.car.system.speed=60],
  ["same condition keys reordered",()=>{},f=>f.car.system.conditions={future:{"literal.key":[1]},bank:"flat",weather:"dry",surface:"paved"}],
  ["Actor note",()=>{},f=>f.car.system.notes="Outside the normalized planner inputs"],
  ["driver skill with same eligibility",()=>{},f=>f.pilot.system.driving=2],
  ["tire health with same eligibility",()=>{},f=>f.car.system.tires[0].value=8]
])test(`unchanged own contribution accepts ${name}`,async()=>{
  const f=await fixture();setup(f);const restore=injectAfterCapture(f,"final-consumer-return",()=>change(f));
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.source.y,400);assert.equal(f.car.system.turnState.spent,1);}finally{restore();}
});
test("a new driver during preparation refuses the move: they did not make this fight's reflex roll",async()=>{
  const f=await fixture(),replacement=driver("Replacement pilot");game.actors.push(replacement);const restore=injectAfterCapture(f,"final-consumer-return",()=>f.car.system.crew=[{actorId:replacement.id,role:"driver"}]);
  const y=f.source.y;
  try{await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),/changed while preparing movement/);assert.equal(f.source.y,y);}finally{restore();}
});
test("changes before capture and during refresh use fresh own input frames",async()=>{
  const f=await fixture(),resolve=fromUuid,update=f.car.update;let first=false,refreshed=false;
  globalThis.fromUuid=async uuid=>{if(uuid===f.other.uuid&&!first&&f.source){f.car.system.conditions.weather="lightRain";first=true;}return resolve(uuid);};
  f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling")){f.car.system.speed=30;f.car.system.turnState.extension={retained:true};refreshed=true;}return result;};
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert(first&&refreshed);assert.equal(f.source.y,400);assert.equal(f.car.system.speed,30);assert.deepEqual(f.car.system.turnState.extension,{retained:true});}finally{globalThis.fromUuid=resolve;f.car.update=update;}
});
test("working-data copies preserve special keys and scalar distinctions without delegated methods",()=>{
  const shared={value:1},value=JSON.parse('{"__proto__":{"polluted":true},"constructor":"saved","equals":"text","toJSON":"text"}');
  Object.assign(value,{undefinedValue:undefined,nan:NaN,positive:Infinity,negative:-Infinity,zero:-0,repeated:[shared,shared],nullRecord:Object.assign(Object.create(null),{value:false})});
  const copied=copyMovementData(value);assert(sameMovementData(value,copied));assert.equal(Object.getPrototypeOf(copied),Object.prototype);assert.equal(Object.hasOwn(copied,"__proto__"),true);assert.equal({}.polluted,undefined);
  assert(Object.is(copied.zero,-0));assert(Object.is(copied.nan,NaN));assert.notEqual(copied.repeated[0],shared);assert.notEqual(copied.repeated[0],copied.repeated[1]);
  assert.equal(sameMovementData({a:undefined},{b:undefined}),false);assert.equal(sameMovementData({a:NaN},{a:null}),false);assert.equal(sameMovementData({a:-0},{a:0}),false);assert.equal(sameMovementData([1,2],[2,1]),false);
});
const unsupported=[
  ["function",()=>()=>{}],["symbol",()=>Symbol("value")],["bigint",()=>1n],["date",()=>new Date(0)],["custom prototype",()=>Object.create({inherited:true})],
  ["accessor",counter=>Object.defineProperty({},"data",{enumerable:true,get(){counter.calls++;return 1;}})],
  ["nonenumerable",()=>Object.defineProperty({},"data",{value:1})],["symbol key",()=>({[Symbol("key")]:1})],
  ["array metadata",()=>Object.assign([1],{extra:true})],["sparse array",()=>Array(2)],["nonenumerable index",()=>Object.defineProperty([1],"0",{value:1,enumerable:false})],
  ["cycle",()=>{const value={};value.self=value;return value;}]
];
for(const [name,make]of unsupported)test(`unsupported ${name} stops the Move before callbacks, handling, writes or dice`,async()=>{
  const f=await fixture(),counter={calls:0},value=make(counter);f.car.system.turnState.extension=value;const trace=observe();
  try{await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),error=>error.code==="movement-data");assert.equal(counter.calls,0);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);assert.equal(f.source.y,500);assert.equal(f.car.system.turnState.extension,value);assert.equal(f.car.system.equipmentHandling,-1);}
  finally{trace.stop();}
});
test("comparison validates identical unsupported values without invoking equals or toJSON",()=>{
  let calls=0;const value={equals(){calls++;return true;},toJSON(){calls++;return {};}};
  assert.throws(()=>sameMovementData(value,value),error=>error.code==="movement-data");assert.equal(calls,0);
});
for(const stage of ["final-gather-return","final-consumer-return","handling refresh"])test(`an unsupported accessor introduced at ${stage} is not invoked or rewritten`,async()=>{
  const f=await fixture(),trace=observe(),update=f.car.update;let calls=0;
  const getter=()=>{calls++;return "Unexpected callback";},inject=()=>Object.defineProperty(f.car.system.turnState,"unsupported",{enumerable:true,configurable:true,get:getter});
  let restore=()=>{};
  if(stage==="handling refresh")f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling"))inject();return result;};
  else restore=injectAfterCapture(f,stage,inject);
  try{await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),error=>error.code==="movement-data");assert.equal(calls,0);assert.equal(Object.getOwnPropertyDescriptor(f.car.system.turnState,"unsupported").get,getter);assert.equal(trace.writes.length,1);assert.deepEqual(trace.rolls,[]);assert.equal(f.source.y,500);}
  finally{restore();f.car.update=update;trace.stop();}
});
for(const value of [null,undefined,42,[],"old-state"])test(`a non-record local root ${String(value)} rejects without mutation`,async()=>{
  const f=await fixture();f.car.system.turnState=value;const trace=observe();
  try{await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),error=>error.code==="movement-data");assert.equal(f.car.system.turnState,value);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);}
  finally{trace.stop();}
});
test("unsupported normalized Item data is checked without invoking its nested accessor",async()=>{
  const f=await fixture(),trace=observe(),toObject=f.item.toObject,raw=f.item.toObject();let calls=0;
  raw.flags=Object.defineProperty({},"unsupported",{enumerable:true,get(){calls++;return 1;}});f.item.toObject=()=>raw;
  try{await assert.rejects(execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner),error=>error.code==="movement-data");assert.equal(calls,0);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);assert.equal(f.source.y,500);}
  finally{f.item.toObject=toObject;trace.stop();}
});
test("frozen admitted records and arrays copy without mutation and compare by values",()=>{
  const source=Object.freeze({values:Object.freeze([Object.freeze({x:1}),undefined,-0])}),copy=copyMovementData(source);
  assert(sameMovementData(source,copy));assert(Object.isFrozen(source));assert(Object.isFrozen(source.values));assert.notEqual(source.values,copy.values);
});
test("a replacement local record with equal values and different key order remains admitted",async()=>{
  const f=await fixture(),restore=injectAfterCapture(f,"final-consumer-return",()=>{f.car.system.turnState=Object.fromEntries(Object.entries(f.car.system.turnState).reverse());});
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.source.y,400);assert.equal(f.car.system.turnState.spent,1);}finally{restore();}
});
test("legacy phase normalization still masks old-phase reset fields rather than fencing raw revisions",async()=>{
  const f=await fixture();Object.assign(f.car.system.turnState,{phase:"older-phase",spent:1,maneuvered:true,maneuver:4});
  const restore=injectAfterCapture(f,"final-consumer-return",()=>Object.assign(f.car.system.turnState,{phase:"another-old-phase",spent:2,maneuver:5}));
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.source.y,400);assert.equal(f.car.system.turnState.phase,phaseKey(saved));assert.equal(f.car.system.turnState.spent,1);assert.equal(f.car.system.turnState.maneuver,0);}finally{restore();}
});
