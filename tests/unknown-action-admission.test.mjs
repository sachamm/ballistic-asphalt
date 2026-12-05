// SPDX-License-Identifier: GPL-3.0-only
// Dispatcher admission, not a new game-rule oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,owner,observer,documents} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture(){const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);const counter=token(car,150,500,0);canvas.scene=scene;await command("start");Object.assign(car.system,{speed:10,equipmentHandling:-1,handlingClass:3,handling:3});return{car,counter,payload:{phase:phaseKey(saved),tokenUuid:counter.uuid,kind:"straight",distance:1}};}
async function unchanged(run){const before=worldSnapshot(),attempts=[],restores=[];for(const d of new Set(documents.values()))for(const method of ["update","createEmbeddedDocuments","updateEmbeddedDocuments","deleteEmbeddedDocuments"]){if(typeof d[method]!=="function")continue;const original=d[method];d[method]=async function(...args){attempts.push({id:d.id,method});return original.apply(this,args);};restores.push(()=>{d[method]=original;});}const set=game.settings.set,roll=Roll.prototype.evaluate;game.settings.set=async(...args)=>{attempts.push({method:"setting"});return set(...args);};Roll.prototype.evaluate=async()=>{throw Error("Unexpected rule roll");};try{await run();assert.deepEqual(attempts,[]);assert.deepEqual(worldSnapshot(),before);}finally{game.settings.set=set;Roll.prototype.evaluate=roll;for(const restore of restores.reverse())restore();}}

for(const user of [gm,owner])for(const action of ["unknown-action","constructor","__proto__","toString","","move ","Move"])test(`${user.id}: unsupported ${JSON.stringify(action)} rejects without preparation effects`,async()=>{
  const {car,payload}=await fixture();await unchanged(()=>assert.rejects(execute({action,actorUuid:car.uuid,payload},user),/Unknown action/));
});

for(const action of [undefined,null,false,0,{},Symbol("unknown")])test(`nonstring ${typeof action} action rejects without coercion or effects`,async()=>{
  const {car,payload}=await fixture();await unchanged(()=>assert.rejects(execute({action,actorUuid:car.uuid,payload},owner),/Unknown action/));
});

test("an unsupported object action does not invoke its coercion callback",async()=>{
  const {car,payload}=await fixture();let calls=0;const action={toString(){calls++;throw Error("Unexpected coercion");}};await unchanged(()=>assert.rejects(execute({action,actorUuid:car.uuid,payload},owner),/Unknown action/));assert.equal(calls,0);
});

test("unsupported actions are identified even between encounters without touching stale handling",async()=>{
  const {car,payload}=await fixture();saved.active=false;await unchanged(()=>assert.rejects(execute({action:"unknown-action",actorUuid:car.uuid,payload},owner),/Unknown action/));
});

test("ownership still precedes unsupported vehicle action admission",async()=>{
  const {car,payload}=await fixture();await unchanged(()=>assert.rejects(execute({action:"unknown-action",actorUuid:car.uuid,payload},observer),/own/));
});

for(const user of [gm,owner])test(`${user.id}: a known move retains its handling refresh and movement`,async()=>{
  const {car,counter,payload}=await fixture();await execute({action:"move",actorUuid:car.uuid,payload},user);assert.equal(car.system.equipmentHandling,0);assert.equal(car.system.handlingClass,4);assert.equal(car.system.turnState.spent,1);assert.equal(counter.y,400);
});
