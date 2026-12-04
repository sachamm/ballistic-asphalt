// SPDX-License-Identifier: GPL-3.0-only
// Movement-order contribution checkpoints, not source-conformance oracles.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,gatherVehicleMove,prepareVehicleMove,previewMove,clearPreview,movementPreviewFeedback,phaseKey} from "../module/services/gameplay.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";
import {resetGameplay,documents,saved,scene,driver,vehicle,token,command,owner,gm,Document} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture(foot=false) {
  const pilot=driver("Pilot"),otherPilot=driver("Other pilot"),lastPilot=driver("Last pilot"),car=vehicle("Car",pilot),earlier=foot?driver("PRIVATE participant"):vehicle("PRIVATE participant",otherPilot),later=vehicle("Later participant",lastPilot);
  game.actors.push(pilot,otherPilot,lastPilot,car,earlier,later);car.system.speed=10;
  const source=token(car,150,500,0);canvas.scene=scene;await command("start");
  saved.participants=[car.uuid,earlier.uuid,later.uuid];Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});
  if(foot)Object.assign(earlier.system,{onFoot:true,pedestrian:{pace:"stationary",phase:phaseKey(saved),spent:0}});
  return {car,earlier,later,source,payload:{tokenUuid:source.uuid,phase:phaseKey(saved),kind:"straight",distance:1}};
}
const snapshot=()=>JSON.stringify(worldSnapshot());
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))if(d.update){const original=d.update;d.update=async function(...args){writes.push({id:d.id,patch:structuredClone(args[0])});return original.apply(this,args);};restore.push(()=>d.update=original);}
  const set=game.settings.set;game.settings.set=async(...args)=>{writes.push({kind:"Setting"});return set(...args);};restore.push(()=>game.settings.set=set);
  const roll=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=roll);
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
const vehicleChanges=[
  {name:"faster speed",change:f=>f.earlier.system.speed=20},
  {name:"reverse speed",change:f=>f.earlier.system.speed=-20},
  {name:"remaining movement",setup:f=>{f.earlier.system.speed=20;f.earlier.system.turnState={phase:phaseKey(saved),spent:movementSchedule(20)[0]};},change:f=>f.earlier.system.turnState.spent=0},
  {name:"spent phase",setup:f=>{f.earlier.system.speed=20;f.earlier.system.turnState={phase:phaseKey(saved),spent:movementSchedule(20)[0]};},change:f=>f.earlier.system.turnState.phase="older-phase"},
  {name:"destroyed",change:f=>f.earlier.system.destroyed=true},
  {name:"restored",setup:f=>f.earlier.system.destroyed=true,change:f=>f.earlier.system.destroyed=false},
  {name:"appearance",setup:f=>documents.delete(f.earlier.uuid),change:f=>documents.set(f.earlier.uuid,f.earlier)},
  {name:"disappearance",change:f=>documents.delete(f.earlier.uuid)},
  {name:"reference replacement",change:f=>documents.set(f.earlier.uuid,Object.assign(Object.create(Object.getPrototypeOf(f.earlier)),f.earlier))},
  {name:"own reference replacement",change:f=>documents.set(f.car.uuid,Object.assign(Object.create(Object.getPrototypeOf(f.car)),f.car)),reason:/acting vehicle changed/},
  {name:"name",change:f=>f.earlier.name="Renamed participant"},
  {name:"unsupported metadata",change:f=>f.earlier.system.rules={schemaVersion:99},reason:/schema/}
];
const run=f=>Object.assign(f.earlier.system.pedestrian,{pace:"run"});
const footChanges=[
  {name:"pace",change:run},
  {name:"health",setup:f=>{run(f);f.earlier.system.health.value=1;},change:f=>f.earlier.system.health.value=3},
  {name:"personal operation",setup:f=>{run(f);f.earlier.system.personalOperation={encounter:"operation"};},change:f=>f.earlier.system.personalOperation={}},
  {name:"on-foot state",setup:f=>{run(f);f.earlier.system.onFoot=false;},change:f=>f.earlier.system.onFoot=true},
  {name:"spent movement",setup:f=>{run(f);f.earlier.system.pedestrian.spent=.25;},change:f=>f.earlier.system.pedestrian.spent=0},
  {name:"last fired",setup:f=>{run(f);f.earlier.system.lastFired=`${saved.id}:${saved.turn}`;},change:f=>f.earlier.system.lastFired=""},
  {name:"prone state",setup:f=>{run(f);f.earlier.system.pedestrian.prone=true;},change:f=>f.earlier.system.pedestrian.prone=false},
  {name:"personal armor",setup:f=>{run(f);f.earlier.system.bodyArmorType="improved";},change:f=>f.earlier.system.bodyArmorType="standard"},
  {name:"running skill",setup:f=>{run(f);f.car.system.speed=60;},change:f=>f.earlier.system.campaign={skills:[{key:"running",level:1}]}}
];
async function rejectChange(spec,stage,mode="move",foot=false) {
  const f=await fixture(foot);spec.setup?.(f);const trace=observe(),resolve=fromUuid;let sourceLookups=0,cleanings=0,afterInjection,drawn=0;
  const final=stage.startsWith("final"),inject=()=>{assert.equal(afterInjection,undefined);spec.change(f);afterInjection=snapshot();};
  if(stage.endsWith("gather"))globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid)sourceLookups++;if(uuid===f.later.uuid&&sourceLookups===(final?2:1)&&afterInjection===undefined){await Promise.resolve();inject();}return resolve(uuid);};
  else {
    const schema=f.source.constructor.schema,rotation=schema.getField("rotation"),field=Object.assign(Object.create(Object.getPrototypeOf(rotation)),rotation,{validate(value){const result=rotation.validate(value);if(++cleanings===(final?2:1))queueMicrotask(inject);return result;}});
    f.source.constructor={schema:{getField:key=>key==="rotation"?field:schema.getField(key)}};
  }
  if(mode==="preview"){globalThis.PIXI={Graphics:class{constructor(){drawn++;}}};canvas.controls={addChild(){throw Error("Unexpected graphic");}};}
  try {
    const task=mode==="preview"?previewMove(f.car,f.payload,owner,{origin:"participant-read"}):execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);
    await assert.rejects(task,spec.reason??/Another participant changed/);assert.notEqual(afterInjection,undefined);assert.equal(snapshot(),afterInjection);
    assert.equal(trace.writes.length,final?1:0);assert.deepEqual(trace.rolls,[]);if(final)assert(Object.hasOwn(trace.writes[0].patch,"system.equipmentHandling"));
    assert.equal(f.car.system.turnState.spent,0);assert.equal(f.source.y,500);
    if(mode==="preview"){assert.equal(drawn,0);const feedback=movementPreviewFeedback(f.car.uuid);assert.equal(feedback.status,"rejected");assert(!feedback.message.includes("PRIVATE"));}
  }finally{globalThis.fromUuid=resolve;clearPreview();trace.stop();}
}
for(const spec of vehicleChanges)for(const stage of ["early-gather","final-gather","early-return","final-return"])test(`vehicle participant ${spec.name} during ${stage} stops further effects`,()=>rejectChange(spec,stage));
for(const spec of footChanges)for(const stage of ["early-gather","final-return"])test(`pedestrian participant ${spec.name} during ${stage} stops further effects`,()=>rejectChange(spec,stage,"move",true));
for(const spec of [vehicleChanges[0],vehicleChanges[6],vehicleChanges[8],vehicleChanges[11]])for(const stage of ["early-gather","early-return"])test(`Preview participant ${spec.name} at ${stage} rejects privately without effects`,()=>rejectChange(spec,stage,"preview"));
for(const [name,change]of [["addition",f=>saved.participants.push("Actor.new")],["removal",f=>saved.participants=saved.participants.filter(uuid=>uuid!==f.earlier.uuid)],["reorder",f=>saved.participants=[f.car.uuid,f.later.uuid,f.earlier.uuid]]])for(const stage of ["early-gather","early-return"])test(`Preview participant list ${name} at ${stage} rejects`,()=>rejectChange({name,change,reason:/encounter changed/},stage,"preview"));
for(const graph of ["equipment","crew","crew equipment"])for(const stage of ["early-gather","early-return"])test(`Preview revalidates participant ${graph} metadata at ${stage}`,()=>rejectChange({
  name:graph,reason:/schema/,
  setup:f=>{const person=game.actors.get(f.earlier.system.crew[0].actorId);f.graphRecord=graph==="crew"?person:new Document("component","Participant equipment",{});if(graph!=="crew")(graph==="equipment"?f.earlier:person).items.push(f.graphRecord);},
  change:f=>f.graphRecord.system.rules={schemaVersion:99}
},stage,"preview"));
for(const stage of ["early-gather","early-return"])test(`Preview phase change at ${stage} retains stale-phase rejection`,()=>rejectChange({name:"phase",change:()=>saved.phase=2,reason:/earlier phase/},stage,"preview"));
test("unchanged missing, destroyed, self and duplicate participant occurrences remain accepted",async()=>{
  const f=await fixture();f.earlier.system.destroyed=true;saved.participants=[f.car.uuid,"Actor.missing",f.earlier.uuid,f.later.uuid,f.later.uuid];
  const {snapshot:input,participantReadSet}=await gatherVehicleMove(f.car,f.payload,gm);
  assert.deepEqual(participantReadSet.records.map(r=>r.uuid),saved.participants);assert.equal(participantReadSet.records.length,5);
  assert.deepEqual(participantReadSet.records.slice(0,3).map(r=>r.entry),[null,null,null]);assert.equal(input.participants.length,2);
  const before=snapshot();await prepareVehicleMove(f.car,f.payload,gm);assert.equal(snapshot(),before);
  await command("move",f.car,f.payload);assert.equal(f.source.y,400);
});
test("duplicate contributions are retained independently instead of losing an occurrence in a map",async()=>{
  const f=await fixture(),resolve=fromUuid;saved.participants=[f.car.uuid,f.earlier.uuid,f.earlier.uuid,f.later.uuid];let occurrences=0;
  globalThis.fromUuid=async uuid=>{if(uuid===f.earlier.uuid&&++occurrences===2)f.earlier.system.speed=20;if(uuid===f.later.uuid)f.earlier.system.speed=0;return resolve(uuid);};
  try{await assert.rejects(prepareVehicleMove(f.car,f.payload,gm),/Another participant changed/);assert.equal(occurrences,2);}
  finally{globalThis.fromUuid=resolve;}
});
test("contribution comparison distinguishes nonfinite values which JSON would collapse",async()=>{
  const f=await fixture(),resolve=fromUuid;f.earlier.system.turnState={phase:phaseKey(saved),spent:NaN};
  globalThis.fromUuid=async uuid=>{if(uuid===f.later.uuid)f.earlier.system.turnState.spent=Infinity;return resolve(uuid);};
  try{await assert.rejects(prepareVehicleMove(f.car,f.payload,gm),/Another participant changed/);assert.equal(f.earlier.system.turnState.spent,Infinity);}
  finally{globalThis.fromUuid=resolve;}
});
test("unrelated participant notes and fresh handling-refresh inputs do not pin the old order snapshot",async()=>{
  const f=await fixture(),resolve=fromUuid,update=f.car.update;let refresh=false;
  globalThis.fromUuid=async uuid=>{if(uuid===f.later.uuid)f.earlier.system.notes="Unrelated text";return resolve(uuid);};
  f.car.update=async function(patch,...args){const value=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling")){f.earlier.system.speed=5;refresh=true;}return value;};
  try{await execute({action:"move",actorUuid:f.car.uuid,payload:f.payload},owner);assert(refresh);assert.equal(f.source.y,400);assert.equal(f.earlier.system.speed,5);}
  finally{globalThis.fromUuid=resolve;f.car.update=update;}
});
test("gathered conditions are detached copies, including unknown nested fields",async()=>{
  const f=await fixture();f.car.system.conditions={surface:"paved",weather:"dry",bank:"flat",future:{"literal.key":[1,2]}};
  const {snapshot:input}=await gatherVehicleMove(f.car,f.payload,gm),before=JSON.stringify(input);
  f.car.system.conditions.weather="ice";f.car.system.conditions.future["literal.key"].push(3);
  assert.equal(JSON.stringify(input),before);assert.notEqual(input.conditions,f.car.system.conditions);
  input.conditions.future["literal.key"].push(4);assert.deepEqual(f.car.system.conditions.future["literal.key"],[1,2,3]);
});
