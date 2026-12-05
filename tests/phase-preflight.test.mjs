// SPDX-License-Identifier: GPL-3.0-only
// Existing-alpha rejection ordering; no new rule outcomes.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,owner,documents} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture(){const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);const counter=token(car,150,500,0);canvas.scene=scene;await command("start");Object.assign(car.system,{speed:10,equipmentHandling:-1,handlingClass:3,handling:3});return{car,counter,payload:{phase:phaseKey(saved)}};}
function observe(){const attempts=[],rolls=[],restore=[];for(const d of new Set(documents.values()))for(const method of ["update","createEmbeddedDocuments","updateEmbeddedDocuments","deleteEmbeddedDocuments"]){if(typeof d[method]!=="function")continue;const original=d[method];d[method]=async function(...args){attempts.push({id:d.id,method});return original.apply(this,args);};restore.push(()=>{d[method]=original;});}const set=game.settings.set,roll=Roll.prototype.evaluate;game.settings.set=async(...args)=>{attempts.push({method:"setting"});return set(...args);};Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return roll.apply(this,args);};return{attempts,rolls,stop(){game.settings.set=set;Roll.prototype.evaluate=roll;for(const fn of restore.reverse())fn();}};}

for(const user of [gm,owner])for(const difficulty of [undefined,null,false,"1",-1,.5,21,NaN,Infinity,-Infinity])test(`${user.id}: invalid hazard ${String(difficulty)} rejects before handling or dice`,async()=>{
  const {car,payload}=await fixture(),before=worldSnapshot(),trace=observe();try{await assert.rejects(execute({action:"hazard",actorUuid:car.uuid,payload:{...payload,difficulty}},user),/Hazard must be an integer/);assert.deepEqual(trace.attempts,[]);assert.deepEqual(trace.rolls,[]);assert.deepEqual(worldSnapshot(),before);}finally{trace.stop();}
});

test("an owned non-GM movement waiver rejects before handling preparation",async()=>{
  const {car,payload}=await fixture(),before=worldSnapshot(),trace=observe();try{await assert.rejects(execute({action:"skipMovement",actorUuid:car.uuid,payload},owner),/Only the GM/);assert.deepEqual(trace.attempts,[]);assert.deepEqual(trace.rolls,[]);assert.deepEqual(worldSnapshot(),before);}finally{trace.stop();}
});

test("a GM movement waiver retains handling refresh and its allowance effect",async()=>{
  const {car,counter,payload}=await fixture(),trace=observe();try{await execute({action:"skipMovement",actorUuid:car.uuid,payload},gm);assert.equal(car.system.equipmentHandling,0);assert.equal(car.system.handlingClass,4);assert.equal(car.system.turnState.spent,1);assert.equal(counter.y,500);assert.equal(trace.attempts.length,2);assert.deepEqual(trace.rolls,[]);}finally{trace.stop();}
});

for(const user of [gm,owner])test(`${user.id}: valid zero hazard retains existing behavior`,async()=>{
  const {car,counter,payload}=await fixture(),trace=observe();try{await execute({action:"hazard",actorUuid:car.uuid,payload:{...payload,difficulty:0}},user);assert.equal(car.system.equipmentHandling,0);assert.equal(car.system.handlingClass,4);assert.equal(car.system.handling,4);assert.equal(car.system.turnState.spent,0);assert.equal(counter.y,500);assert.deepEqual(trace.rolls,[]);}finally{trace.stop();}
});

test("hazard scalar is revalidated after handling refresh changes the working payload",async()=>{
  const {car,payload}=await fixture(),working={...payload,difficulty:0},original=car.update;let writes=0;car.update=async function(patch){writes++;const result=await original.call(this,patch);working.difficulty=21;return result;};try{await assert.rejects(execute({action:"hazard",actorUuid:car.uuid,payload:working},owner),/Hazard must be an integer/);assert.equal(writes,1);assert.equal(car.system.handling,4);assert.equal(car.system.turnState.spent,0);}finally{car.update=original;}
});

test("GM permission is revalidated after the handling refresh await",async()=>{
  const {car,payload}=await fixture(),requester={...gm},original=car.update;let writes=0;car.update=async function(patch){writes++;const result=await original.call(this,patch);requester.isGM=false;return result;};try{await assert.rejects(execute({action:"skipMovement",actorUuid:car.uuid,payload},requester),/Only the GM/);assert.equal(writes,1);assert.equal(car.system.turnState.spent,0);}finally{car.update=original;}
});
