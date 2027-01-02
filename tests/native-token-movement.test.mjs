// SPDX-License-Identifier: GPL-3.0-only
// Native-boundary adapter tests, not a game-rule or installed-core oracle.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {verifyNativeTokenMovement} from "../module/services/native-token-movement.mjs";
import {registerQuarterInchMovement} from "../module/services/quarter-inch-movement.mjs";
import {prepareVehicleMove,previewMove,viewerMovePreview,movementPreviewFeedback,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,RegionDocument} from "./support/gameplay-fixture.mjs";
import {worldSnapshot} from "./support/architecture-capture.mjs";
beforeEach(resetGameplay);
async function fixture(){const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=10;const counter=token(car,150,500,0);canvas.scene=scene;await command("start");return{car,counter,payload:{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)},patch:{x:150,y:400,rotation:0}};}
async function withQueries(run){const Token=foundry.canvas.placeables.Token,original={terrain:Token.prototype.createTerrainMovementPath,constrain:Token.prototype.constrainMovementPath},calls=[];Token.prototype.createTerrainMovementPath=function(path,options){calls.push({stage:"terrain",path:structuredClone(path),options:structuredClone(options)});return original.terrain.call(this,path,options);};Token.prototype.constrainMovementPath=function(path,options){calls.push({stage:"constrain",path:structuredClone(path),options:structuredClone(options)});return original.constrain.call(this,path,options);};try{return await run(calls);}finally{Token.prototype.createTerrainMovementPath=original.terrain;Token.prototype.constrainMovementPath=original.constrain;}}

test("native movement admits only the registered direct TacticalToken with unchanged movement methods",async()=>{
  const {counter,patch}=await fixture(),Token=foundry.canvas.placeables.Token;
  const config={Token:{documentClass:counter.constructor,objectClass:Token},Canvas:{rulerClass:class {}}};
  CONST.KEYBINDING_PRECEDENCE={PRIORITY:1};
  registerQuarterInchMovement("ballistic-asphalt",config,{register(){}});
  assert.notEqual(config.Token.objectClass,Token);
  counter.object=new config.Token.objectClass(counter);
  const verify=()=>verifyNativeTokenMovement(counter,patch);
  assert.doesNotThrow(verify);

  class ForeignToken extends Token {}
  class SubTacticalToken extends config.Token.objectClass {}
  for(const object of [new ForeignToken(counter),new SubTacticalToken(counter),{...counter.object}]) {
    counter.object=object;
    assert.throws(verify,/unsupported/);
  }
  counter.object=new config.Token.objectClass(counter);
  counter.object.constrainMovementPath=()=>assert.fail("instance override invoked");
  assert.throws(verify,/unsupported/);
  delete counter.object.constrainMovementPath;
  config.Token.objectClass.prototype.constrainMovementPath=()=>assert.fail("class override invoked");
  assert.throws(verify,/unsupported/);
});

test("native query copies the default straight chord and uses saved dimensions, action, preview false and an origin bridge",async()=>{
  const {counter,patch}=await fixture(),before=counter.toObject();await withQueries(async calls=>{verifyNativeTokenMovement(counter,patch);assert.equal(calls.length,2);assert.deepEqual(calls[0].path,[{x:150,y:500,elevation:0,width:.5,height:1,depth:1,shape:4,level:"defaultLevel0000",action:"walk"},{x:150,y:400,elevation:0,width:.5,height:1,depth:1,shape:4,level:"defaultLevel0000",action:"walk",snapped:false,explicit:false,checkpoint:true}]);assert.deepEqual(calls[0].options,{preview:false});assert.deepEqual(calls[1].options,{preview:false,history:[{...calls[0].path[0],cost:0}],measureOptions:{}});assert.equal(Object.hasOwn(calls[0].path[1],"rotation"),false);});assert.deepEqual(counter.toObject(),before);
});

for(const [name,change]of [
  ["unready canvas",()=>{canvas.ready=false;}],["different scene",()=>{canvas.scene={id:"other"};}],["unrendered Token",t=>{t.rendered=false;}],
  ["untyped Region",()=>{scene.regions.push({id:"region"});}],["recorded history",t=>{t._movementHistory.push({x:150,y:500});}],["active native combat",t=>{t.combatant={parent:{started:true}};}],
  ["untyped hidden Region",()=>{scene.regions.push({id:"region",hidden:true});}],["untyped inert Region",()=>{scene.regions.push({id:"region",behaviors:[]});}],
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

test("the Tactical Bar's GM preview refuses an endpoint Foundry would not keep; a player's does not hint at it (#950)",async()=>{
  const {car,counter,payload}=await fixture();game.ballisticAsphalt??={};
  assert.equal((await viewerMovePreview(car,payload,gm)).ok,true);
  counter.object.constraint=[[],true];
  const refused=await viewerMovePreview(car,payload,gm);
  assert.equal(refused.ok,false);assert.equal(refused.committable,false);assert.match(refused.publicMessage,/native movement constraint/);
  const player={id:"native-player",isGM:false};
  car.testUserPermission=counter.testUserPermission=()=>true;
  assert.equal((await viewerMovePreview(car,payload,player)).ok,true);
});

test("unchanged native admission preserves prepared pose and allowance",async()=>{
  const {car,counter,payload}=await fixture(),before=worldSnapshot(),plan=await prepareVehicleMove(car,payload,gm);assert.deepEqual(worldSnapshot(),before);await command("move",car,payload);assert.equal(counter.y,plan.tokenPatch.y);assert.equal(counter.x,plan.tokenPatch.x);assert.equal(counter.rotation,plan.tokenPatch.rotation);assert.equal(car.system.turnState.spent,1);
});

for(const hidden of [false,true])test(`a typed ${hidden?"hidden":"visible"} inert Region permits unchanged movement without modifying Region source`,async()=>{
  const {car,counter,payload}=await fixture(),region=new RegionDocument({hidden});scene.regions.push(region);const before=region.toObject();await prepareVehicleMove(car,payload,gm);assert.deepEqual(region.toObject(),before);await command("move",car,payload);assert.equal(counter.y,400);assert.equal(car.system.turnState.spent,1);assert.deepEqual(region.toObject(),before);
});

for(const [name,change]of [
  ["prepared behavior",r=>{r.behaviors.push({id:"behavior"});}],
  ["stored behavior hidden by preparation",r=>{r.source.behaviors.push({_id:"behavior",disabled:false});}],
  ["stored disabled behavior",r=>{r.source.behaviors.push({_id:"behavior",disabled:true});}],
  ["missing behavior source",r=>{delete r.source.behaviors;}],
  ["missing prepared collection",r=>{delete r.behaviors;}],
  ["unresolved stored attachment",r=>{r.source.attachment.token="missingToken0000";}],
  ["prepared attachment",r=>{r.attachment.token={id:"attached"};}],
  ["missing stored attachment",r=>{delete r.source.attachment;}],
  ["missing prepared attachment",r=>{delete r.attachment;}],
  ["stored restriction",r=>{r.source.restriction.enabled=true;}],
  ["prepared restriction",r=>{r.restriction.enabled=true;}],
  ["stored shape constraints",r=>{r.source._shapeConstraints=[];}],
  ["wrong parent",r=>{r.parent={id:"foreign"};}],
  ["unknown class",r=>{r.constructor=class CustomRegion{};}],
  ["missing attachment set",(r,t)=>{delete t.attachments;}],
  ["nonempty attachment set",(r,t)=>{t.attachments.regions.add(r);}],
  ["fake attachment set",(r,t)=>{t.attachments.regions={size:0};}]
])test(`inert admission rejects ${name} before queries or writes`,async()=>{
  const {car,counter,payload}=await fixture(),region=new RegionDocument();scene.regions.push(region);change(region,counter);const before=worldSnapshot();await withQueries(async calls=>{await assert.rejects(command("move",car,payload),/unsupported/);assert.deepEqual(calls,[]);assert.deepEqual(worldSnapshot(),before);assert.equal(counter.y,500);});
});

for(const method of ["toObject","includedInLevel","_handleEvent"])test(`instance Region ${method} override rejects without invocation`,async()=>{
  const {counter,patch}=await fixture(),region=new RegionDocument();scene.regions.push(region);let calls=0;region[method]=()=>{calls++;};assert.throws(()=>verifyNativeTokenMovement(counter,patch),/unsupported/);assert.equal(calls,0);
});

test("all Regions must be inert, not just the first one",async()=>{
  const {counter,patch}=await fixture(),first=new RegionDocument(),second=new RegionDocument();scene.regions.push(first,second);second.source.behaviors.push({disabled:true});assert.throws(()=>verifyNativeTokenMovement(counter,patch),/unsupported/);
});

test("ordinary membership in an inert Region is distinct from attachment and remains allowed",async()=>{
  const {counter,patch}=await fixture(),region=new RegionDocument();scene.regions.push(region);counter.regions=new Set([region]);verifyNativeTokenMovement(counter,patch);assert.equal(counter.regions.has(region),true);
});

test("a Region becoming noninert during handling refresh blocks allowance and Token updates",async()=>{
  const {car,counter,payload}=await fixture(),region=new RegionDocument();scene.regions.push(region);Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});const original=car.update;let writes=0;car.update=async function(patch){writes++;const result=await original.call(this,patch);region.source.behaviors.push({disabled:true});return result;};try{await assert.rejects(command("move",car,payload),/unsupported/);assert.equal(writes,1);assert.equal(counter.y,500);assert.equal(car.system.turnState.spent,0);}finally{car.update=original;}
});

test("Preview consumer rechecks inertness before drawing",async()=>{
  const {car,counter,payload}=await fixture(),region=new RegionDocument();scene.regions.push(region);const Token=foundry.canvas.placeables.Token,original=Token.prototype.constrainMovementPath;Token.prototype.constrainMovementPath=function(path,options){region.source.restriction.enabled=true;return original.call(this,path,options);};try{await assert.rejects(previewMove(car,payload,gm),/unsupported/);assert.equal(counter.y,500);assert.equal(car.system.turnState.spent,0);}finally{Token.prototype.constrainMovementPath=original;}
});
