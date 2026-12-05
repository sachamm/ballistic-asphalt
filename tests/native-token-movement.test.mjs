// SPDX-License-Identifier: GPL-3.0-only
// Native-boundary adapter tests, not a game-rule or installed-core oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {verifyNativeTokenMovement} from "../module/services/native-token-movement.mjs";
import {prepareVehicleMove,previewMove,movementPreviewFeedback,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture(){const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=10;const counter=token(car,150,500,0);canvas.scene=scene;await command("start");return{car,counter,payload:{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)},patch:{x:150,y:400,rotation:0}};}
async function withQueries(run){const Token=foundry.canvas.placeables.Token,original={terrain:Token.prototype.createTerrainMovementPath,constrain:Token.prototype.constrainMovementPath},calls=[];Token.prototype.createTerrainMovementPath=function(path,options){calls.push({stage:"terrain",path:structuredClone(path),options:structuredClone(options)});return original.terrain.call(this,path,options);};Token.prototype.constrainMovementPath=function(path,options){calls.push({stage:"constrain",path:structuredClone(path),options:structuredClone(options)});return original.constrain.call(this,path,options);};try{return await run(calls);}finally{Token.prototype.createTerrainMovementPath=original.terrain;Token.prototype.constrainMovementPath=original.constrain;}}

test("native query copies the default straight chord and uses saved dimensions, action, preview false and an origin bridge",async()=>{
  const {counter,patch}=await fixture(),before=counter.toObject();await withQueries(async calls=>{verifyNativeTokenMovement(counter,patch);assert.equal(calls.length,2);assert.deepEqual(calls[0].path,[{x:150,y:500,elevation:0,width:.5,height:1,depth:1,shape:4,level:"defaultLevel0000",action:"walk"},{x:150,y:400,elevation:0,width:.5,height:1,depth:1,shape:4,level:"defaultLevel0000",action:"walk",snapped:false,explicit:false,checkpoint:true}]);assert.deepEqual(calls[0].options,{preview:false});assert.deepEqual(calls[1].options,{preview:false,history:[{...calls[0].path[0],cost:0}],measureOptions:{}});assert.equal(Object.hasOwn(calls[0].path[1],"rotation"),false);});assert.deepEqual(counter.toObject(),before);
});

for(const [name,change]of [
  ["unready canvas",()=>{canvas.ready=false;}],["different scene",()=>{canvas.scene={id:"other"};}],["unrendered Token",t=>{t.rendered=false;}],
  ["any native Region",()=>{scene.regions.push({id:"region"});}],["recorded history",t=>{t._movementHistory.push({x:150,y:500});}],["active native combat",t=>{t.combatant={parent:{started:true}};}],
  ["hidden native Region",()=>{scene.regions.push({id:"region",hidden:true});}],["inert native Region",()=>{scene.regions.push({id:"region",behaviors:[]});}],
  ["paused movement",t=>{t.movement.state="paused";}],["pending continuation",t=>{t.movement.pending.waypoints.push({x:1,y:2});}],
  ["nonwalking action",t=>{t.movementAction="fly";}],["teleport action",()=>{CONFIG.Token.movement.actions.walk.teleport=true;}],["nonmeasured action",()=>{CONFIG.Token.movement.actions.walk.measure=false;}],["changed wall mode",()=>{CONFIG.Token.movement.actions.walk.walls=null;}],["custom terrain derivation",()=>{CONFIG.Token.movement.actions.walk.deriveTerrainDifficulty=()=>1;}],["missing cost factory",()=>{delete CONFIG.Token.movement.actions.walk.getCostFunction;}],
  ["nonfinite native height",t=>{t.height=Infinity;}],["missing native level",t=>{delete t.level;}],["noninteger patch",(t,p)=>{p.x=.5;}],
  ["null native level",t=>{t.level=null;}],["unresolved native level",t=>{t.level="otherLevel000000";}],["malformed level identity",t=>{t.level="bad";}],["missing Region collection",()=>{delete scene.regions;}],
  ["unknown native shape",t=>{t.shape=999;}],["fractional native shape",t=>{t.shape=.5;}],["noninteger source X",t=>{t.x=.5;}],["noninteger source Y",t=>{t.y=.5;}],
  ["different placeable class",t=>{t.object={...t.object};}]
])test(`${name} rejects before native queries`,async()=>{
  const {counter,patch}=await fixture();change(counter,patch);await withQueries(async calls=>{assert.throws(()=>verifyNativeTokenMovement(counter,patch),/unsupported/);assert.deepEqual(calls,[]);});
});

test("an instance-overridden native method is rejected without invocation",async()=>{const {counter,patch}=await fixture();let calls=0;counter.object.createTerrainMovementPath=()=>{calls++;return[];};assert.throws(()=>verifyNativeTokenMovement(counter,patch),/unsupported/);assert.equal(calls,0);});

for(const [name,result]of [["constrained",[[],true]],["empty",[[],false]],["missing flag",[[]]],["nonboolean flag",[[],0]],["missing path",[null,false]]])test(`${name} native result rejects`,async()=>{const {counter,patch}=await fixture();counter.object.constraint=result;assert.throws(()=>verifyNativeTokenMovement(counter,patch),/constraint|unsupported/);});

for(const change of [path=>{path.at(-1).y=421;},path=>{path.at(-1).elevation=1;},path=>{path.at(-1).level="other";},path=>{path[0].x++;},path=>{path[0].action="fly";},path=>{path.splice(1,0,{...path[0]});}])test("a changed native position/action or extra native segment rejects",async()=>{const {counter,patch}=await fixture(),Token=foundry.canvas.placeables.Token,original=Token.prototype.constrainMovementPath;Token.prototype.constrainMovementPath=function(path){change(path);return[path,false];};try{assert.throws(()=>verifyNativeTokenMovement(counter,patch),/constraint/);assert.equal(counter.y,500);}finally{Token.prototype.constrainMovementPath=original;}});

test("native API errors reject with an explicit check failure without changing supplied source data",async()=>{const {counter,patch}=await fixture(),Token=foundry.canvas.placeables.Token,original=Token.prototype.createTerrainMovementPath,before=counter.toObject();Token.prototype.createTerrainMovementPath=path=>{path[0].x=999;throw Error("native failure");};try{assert.throws(()=>verifyNativeTokenMovement(counter,patch),/could not be checked/);assert.deepEqual(counter.toObject(),before);}finally{Token.prototype.createTerrainMovementPath=original;}});

test("initial native refusal prevents even stale handling refresh, allowance writes and rolls",async()=>{
  const {car,counter,payload}=await fixture();Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});counter.object.constraint=[[],true];const before=worldSnapshot(),writes=[],old=car.update,roll=Roll.prototype.evaluate;car.update=async patch=>{writes.push(patch);return old.call(car,patch);};Roll.prototype.evaluate=async()=>{throw Error("Unexpected roll");};try{await assert.rejects(command("move",car,payload),/constraint/);assert.deepEqual(writes,[]);assert.deepEqual(worldSnapshot(),before);}finally{car.update=old;Roll.prototype.evaluate=roll;}
});

test("native constraint introduced by handling refresh stops before allowance or Token writes",async()=>{
  const {car,counter,payload}=await fixture();Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});const old=car.update,writes=[];car.update=async function(patch){writes.push(patch);const result=await old.call(this,patch);counter.object.constraint=[[],true];return result;};try{await assert.rejects(command("move",car,payload),/constraint/);assert.equal(writes.length,1);assert(Object.hasOwn(writes[0],"system.equipmentHandling"));assert.equal(car.system.turnState.spent,0);assert.equal(counter.y,500);assert.equal(saved.movementStarted,false);}finally{car.update=old;}
});

test("final ordinary consumer rechecks native constraints after the last prepared plan",async()=>{
  const {car,counter,payload}=await fixture(),Token=foundry.canvas.placeables.Token,original=Token.prototype.constrainMovementPath;let calls=0;Token.prototype.constrainMovementPath=function(path,options){if(++calls===4)return[[],true];return original.call(this,path,options);};try{await assert.rejects(command("move",car,payload),/constraint/);assert.equal(calls,4);assert.equal(car.system.turnState.spent,0);assert.equal(counter.y,500);assert.equal(saved.movementStarted,false);}finally{Token.prototype.constrainMovementPath=original;}
});

test("Preview rechecks native constraints before creating a graphic",async()=>{
  const {car,counter,payload}=await fixture(),Token=foundry.canvas.placeables.Token,original=Token.prototype.constrainMovementPath,before=worldSnapshot();let calls=0;Token.prototype.constrainMovementPath=function(path,options){if(++calls===2)return[[],true];return original.call(this,path,options);};try{await assert.rejects(previewMove(car,payload,gm),/constraint/);assert.equal(calls,2);assert.equal(movementPreviewFeedback(car.uuid).status,"rejected");assert.deepEqual(worldSnapshot(),before);assert.equal(counter.y,500);}finally{Token.prototype.constrainMovementPath=original;}
});

test("unchanged native admission preserves prepared pose and allowance",async()=>{
  const {car,counter,payload}=await fixture(),before=worldSnapshot(),plan=await prepareVehicleMove(car,payload,gm);assert.deepEqual(worldSnapshot(),before);await command("move",car,payload);assert.equal(counter.y,plan.tokenPatch.y);assert.equal(counter.x,plan.tokenPatch.x);assert.equal(counter.rotation,plan.tokenPatch.rotation);assert.equal(car.system.turnState.spent,1);
});
