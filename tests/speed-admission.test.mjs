// SPDX-License-Identifier: GPL-3.0-only
// Existing-alpha admission ordering/characterization, not a source-rule oracle.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {documents,saved,scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function fixture() {
  const pilot=driver("Original speed pilot"),car=vehicle("Original speed car",pilot);
  game.actors.push(pilot,car);const source=token(car,0,400,0);canvas.scene=scene;
  await command("build",car);await command("start");
  Object.assign(car.system,{speed:10,acceleration:5,topSpeed:100,equipmentHandling:-1,handlingClass:3,handling:20});
  return {pilot,car,source,payload:{speed:15}};
}
const snapshot=()=>JSON.stringify({actors:game.actors.map(a=>({...a.toObject(),items:a.items.map(i=>i.toObject())})),tokens:scene.tokens.map(t=>({uuid:t.uuid,...t.toObject()})),drawings:scene.drawings,state:saved});
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))for(const method of ["update","createEmbeddedDocuments","updateEmbeddedDocuments","deleteEmbeddedDocuments"])if(typeof d[method]==="function"){
    const original=d[method];d[method]=async function(...args){writes.push({id:d.id,method,keys:method==="update"?Object.keys(args[0]):[]});return original.apply(this,args);};restore.push(()=>d[method]=original);
  }
  const set=game.settings.set;game.settings.set=async function(...args){writes.push({method:"setting"});return set.apply(this,args);};restore.push(()=>game.settings.set=set);
  const roll=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=roll);
  return{writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
for(const [name,change,reason]of [
  ["special maneuver",f=>{f.car.system.turnState.special={kind:"bootlegger"};},/Complete the special/],
  ["cycle reverse",f=>{f.car.system.design.body="cycleLight";f.payload.speed=-5;},/powered reverse/],
  ["missing wheels",f=>{for(const tire of f.car.system.tires){tire.wheelLost=true;tire.missing=true;}},/Missing wheels/],
  ["movement started",()=>{saved.movementStarted=true;},/before movement starts/],
  ["missing driver",f=>{f.car.system.crew=[];},/crew member/],
  ["incapacitated driver",f=>{f.pilot.system.health.value=0;},/cannot act/],
  ["outside driver",f=>{f.pilot.system.onFoot=true;saved.participants.push(f.pilot.uuid);},/on foot/],
  ["busy driver",f=>{f.pilot.system.personalOperation={encounter:saved.id};},/personal equipment/],
  ["missing plant",f=>{f.car.items.splice(0,f.car.items.length);},/operational power unit/],
  ["empty power",f=>{f.car.system.power.value=0;},/operational power unit/],
  ["stopped ignition",f=>{f.car.system.ignition={running:false};},/operational power unit/],
  ["nonfinite target",f=>{f.payload.speed=NaN;},/Speed/],
  ["string target",f=>{f.payload.speed="15";},/Speed/],
  ["fraction outside steps",f=>{f.payload.speed=12;},/2.5 mph/],
  ["numeric domain",f=>{f.payload.speed=302.5;},/Speed/],
  ["invalid current speed",f=>{f.car.system.speed=11;},/2.5 mph/],
  ["negative acceleration",f=>{f.car.system.acceleration=-1;},/Acceleration/],
  ["negative top speed",f=>{f.car.system.topSpeed=-1;},/Top speed/],
  ["already changed",f=>{f.car.system.turnState.speedChangedTurn="duel:1";},/already changed/],
  ["opposite direction",f=>{f.payload.speed=-5;},/complete turn/],
  ["standing reverse without full stop",f=>{f.car.system.speed=0;f.car.system.turnState.stoppedTurn=false;f.payload.speed=-5;},/complete turn/],
  ["powered limit",f=>{f.car.system.topSpeed=10;},/powered limit/],
  ["acceleration limit",f=>{f.payload.speed=20;},/Acceleration limit/],
  ["deceleration limit",f=>{f.car.system.speed=60;f.payload.speed=10;},/Deceleration/]
])test(`initial ${name} speed rejection precedes derived handling and dice`,async()=>{
  const f=await fixture();change(f);const before=snapshot(),trace=observe();
  try{await assert.rejects(command("speed",f.car,f.payload),reason);assert.deepEqual(trace.writes,[]);assert.deepEqual(trace.rolls,[]);assert.equal(snapshot(),before);}finally{trace.stop();}
});

for(const [name,initial,target,setup,difficulty,wear]of [
  ["acceleration",10,15,()=>{},0,0],
  ["fractional step",10,12.5,()=>{},0,0],
  ["free braking",20,10,()=>{},0,0],
  ["rapid braking",35,0,()=>{},7,2],
  ["unchanged target",10,10,()=>{},0,0],
  ["deceleration above powered limit",120,115,f=>{f.car.system.topSpeed=100;},0,0],
  ["reverse after full stop",0,-5,f=>{f.car.system.turnState.stoppedTurn=true;},0,0],
  ["deceleration without a plant",10,5,f=>{f.car.items.splice(0,f.car.items.length);},0,0],
  ["no source Token",10,15,f=>{documents.delete(f.source.uuid);scene.tokens.splice(0);},0,0]
])test(`valid ${name} retains existing speed effects`,async()=>{
  const f=await fixture();f.car.system.speed=initial;setup(f);const tires=f.car.system.tires.map(t=>t.value),trace=observe();
  try{await command("speed",f.car,{speed:target});assert.equal(f.car.system.speed,target);assert.equal(f.car.system.turnState.speedChangedTurn,"duel:1");assert.equal(f.car.system.handlingClass,4);assert.equal(f.car.system.equipmentHandling,0);assert.equal(f.car.system.handling,21-difficulty);assert.deepEqual(f.car.system.tires.map(t=>t.value),tires.map(n=>n-wear));assert.deepEqual(trace.rolls,wear?tires.map(()=>"2"):[]);if(difficulty){assert.equal(f.car.system.turnState.maneuvered,true);assert.equal(f.car.system.turnState.maneuver,difficulty);}}finally{trace.stop();}
});

for(const [name,change,reason]of [
  ["power",f=>{f.car.system.power.value=0;},/operational power unit/],
  ["acceleration",f=>{f.car.system.acceleration=0;},/Acceleration limit/],
  ["already changed",f=>{f.car.system.turnState.speedChangedTurn="duel:1";},/already changed/],
  ["driver",f=>{f.pilot.system.health.value=0;},/cannot act/],
  ["special maneuver",f=>{f.car.system.turnState.special={kind:"bootlegger"};},/Complete the special/]
])test(`speed re-prepares after a handling hook changes ${name}`,async()=>{
  const f=await fixture(),trace=observe(),update=f.car.update;let after;
  f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling")){assert.equal(after,undefined);change(f);after=snapshot();}return result;};
  try{await assert.rejects(command("speed",f.car,f.payload),reason);assert(after);assert.equal(snapshot(),after);assert.equal(trace.writes.length,1);assert(trace.writes[0].keys.includes("system.equipmentHandling"));assert.deepEqual(trace.rolls,[]);}finally{f.car.update=update;trace.stop();}
});

test("a changed speed in the handling hook rebuilds braking and tire wear",async()=>{
  const f=await fixture(),update=f.car.update;let injected=false;f.car.system.speed=35;const tires=f.car.system.tires.map(t=>t.value),trace=observe();
  f.car.update=async function(patch,...args){const result=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling")&&!injected){injected=true;this.system.speed=40;this.system.turnState.lastDirection=-1;}return result;};
  try{await command("speed",f.car,{speed:0});assert(injected);assert.equal(f.car.system.speed,0);assert.equal(f.car.system.handling,12);assert.equal(f.car.system.turnState.maneuver,9);assert.equal(f.car.system.turnState.lastDirection,-1);assert.deepEqual(f.car.system.tires.map(t=>t.value),tires.map(n=>n-3));assert.deepEqual(trace.rolls,tires.map(()=>"1d6"));}finally{f.car.update=update;trace.stop();}
});
