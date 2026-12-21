// SPDX-License-Identifier: GPL-3.0-only
// Application admission characterization; no source-rule outcome oracle.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,documents,saved,scene,driver,vehicle,token,gun,command,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function fixture(action,mode="single") {
  const pilot=driver("Original checkpoint pilot"),otherPilot=driver("Original checkpoint target pilot"),car=vehicle("Original checkpoint car",pilot),other=vehicle("Original checkpoint target",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);car.system.speed=action==="move"?10:0;
  const weapon=await gun(car),source=token(car,0,400,0),target=token(other,action==="move"?800:0,0,180);canvas.scene=scene;await command("start");
  if(mode==="drop"){weapon.system.kind="mine";weapon.system.mount="rear";}
  Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});
  return {pilot,car,other,weapon,source,target,action,payload:{phase:phaseKey(saved),tokenUuid:source.uuid,targetUuid:target.uuid,person:pilot.id,itemId:weapon.id,side:"front",modifier:10,kind:"straight",distance:1}};
}
const snapshot=()=>JSON.stringify({actors:game.actors.map(a=>({...a.toObject(),items:a.items.map(i=>i.toObject())})),tokens:scene.tokens.map(t=>({id:t.id,...t.toObject()})),drawings:scene.drawings,state:saved});
function observe() {
  const writes=[],rolls=[],restore=[];
  for(const d of new Set(documents.values()))for(const method of ["update","createEmbeddedDocuments","updateEmbeddedDocuments","deleteEmbeddedDocuments"])if(typeof d[method]==="function"){
    const original=d[method];d[method]=async function(...args){writes.push({id:d.id,method,keys:method==="update"?Object.keys(args[0]):[]});return original.apply(this,args);};restore.push(()=>d[method]=original);
  }
  for(const [object,method]of [[game.settings,"set"],[scene,"createEmbeddedDocuments"],[scene,"deleteEmbeddedDocuments"]]){const original=object[method];object[method]=async function(...args){writes.push({method});return original.apply(this,args);};restore.push(()=>object[method]=original);}
  const original=Roll.prototype.evaluate;Roll.prototype.evaluate=async function(...args){rolls.push(this.formula);return original.apply(this,args);};restore.push(()=>Roll.prototype.evaluate=original);
  return {writes,rolls,stop:()=>restore.reverse().forEach(fn=>fn())};
}
const changes=[
  ["phase",()=>{saved.phase=2;},/encounter changed|earlier phase/],
  ["same-phase pending damage",()=>{saved.pending.push({actorUuid:"Actor.external",side:"front",amount:2});},/encounter changed/],
  ["same-phase movement state",()=>{saved.movementStarted=true;},/encounter changed/],
  ["primary GM",()=>{game.users.activeGM={id:"other-gm",isGM:true};},/active GM/],
  ["requester removal",()=>{game.users.get=()=>undefined;},/authenticated requesting user/],
  ["vehicle ownership",f=>{f.car.testUserPermission=()=>false;},/own/],
  ["source Token ownership",f=>{f.source.testUserPermission=()=>false;},/owned scene token/],
  ["source Token replacement",f=>{const replacement={...f.source};documents.set(f.source.uuid,replacement);scene.tokens[scene.tokens.indexOf(f.source)]=replacement;},/owned scene token/],
  ["vehicle replacement",f=>{documents.set(f.car.uuid,{...f.car});},/acting vehicle changed/],
  ["source rules",f=>{f.car.system.rules={schemaVersion:99};},/schema/]
];
async function rejection(action,stage,change,reason,mode="single") {
  const f=await fixture(action,mode),trace=observe(),resolve=fromUuid,update=f.car.update;let calls=0,injected=false,afterInjection;
  const inject=()=>{assert.equal(injected,false);injected=true;change(f);afterInjection=snapshot();};
  if(stage==="refresh")f.car.update=async function(patch,...args){const value=await update.call(this,patch,...args);if(Object.hasOwn(patch,"system.equipmentHandling"))inject();return value;};
  else globalThis.fromUuid=async uuid=>{if(uuid===f.source.uuid&&++calls===({early:1,prepared:2,effect:3}[stage])){await Promise.resolve();inject();}return resolve(uuid);};
  try{
    await assert.rejects(execute({action,actorUuid:f.car.uuid,payload:f.payload},owner),reason);assert(injected,"injection reached");
    assert.deepEqual(trace.rolls,[]);assert.equal(snapshot(),afterInjection,"no game state changed after injected admission loss");
    assert.equal(trace.writes.length,stage==="early"?0:1);if(trace.writes.length){assert.equal(trace.writes[0].id,f.car.id);assert(trace.writes[0].keys.includes("system.equipmentHandling"));}
    assert.equal(f.weapon.system.ammunition.value,20);assert.equal(f.pilot.system.lastFired,"");assert.equal(scene.drawings.length,0);assert.equal(f.source.y,400);
  }finally{globalThis.fromUuid=resolve;f.car.update=update;trace.stop();}
}
for(const action of ["move","attack"])for(const stage of action==="move"?["early","refresh","prepared"]:["early","refresh","prepared","effect"])for(const [name,change,reason]of changes)
  test(`${action}: ${name} change during ${stage} stops further effects`,()=>rejection(action,stage,change,reason));

for(const [name,change,reason]of changes.filter(([name])=>["phase","primary GM","vehicle ownership","source Token replacement","source rules"].includes(name)))
  test(`dropped first effect: ${name} change stops Drawing creation and expenditure`,()=>rejection("attack","effect",change,reason,"drop"));

for(const action of ["move","attack"])for(const [name,change]of [
  ["crew",f=>{f.pilot.system.rules={schemaVersion:99};}],
  ["equipment",f=>{f.weapon.system.rules={schemaVersion:99};}],
  ["participant",f=>{f.other.system.rules={schemaVersion:99};}]
])test(`${action}: newly unsupported ${name} rejects before handling refresh`,()=>rejection(action,"early",change,/schema/));

for(const action of ["move","attack"])test(`unchanged ${action} retains its normal effects`,async()=>{
  const f=await fixture(action),trace=observe();try{await execute({action,actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.car.system.handlingClass,4);if(action==="move"){assert.equal(f.source.y,300);assert.equal(saved.movementStarted,true);assert.deepEqual(trace.rolls,[]);}else{assert.equal(f.weapon.system.ammunition.value,19);assert.equal(saved.pending.length,1);assert.deepEqual(trace.rolls,["2d6","1d6"]);}}finally{trace.stop();}
});
test("a linked volley allows its own pending damage changes after the first effect",async()=>{
  const f=await fixture("attack");await gun(f.car);const second=f.car.items.at(-1);f.weapon.system.link=second.system.link="original-checkpoint-link";
  await execute({action:"attack",actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.weapon.system.ammunition.value,19);assert.equal(second.system.ammunition.value,19);assert.equal(saved.pending.length,2);assert.equal(f.pilot.system.lastFired,"duel:1");
});

test("a same-id replacement requester is checked instead of the retained author object",()=>rejection("attack","effect",f=>{
  f.car.testUserPermission=user=>user===owner;
  game.users.get=id=>id===owner.id?{...owner}:undefined;
},/own/));
test("a Token removed only from its scene collection cannot start firing",()=>rejection("attack","effect",f=>{
  scene.tokens.splice(scene.tokens.indexOf(f.source),1);
},/owned scene token/));

for(const change of ["phase","target metadata"])test(`a ${change} change in the final target lookup stops the first roll`,async()=>{
  const f=await fixture("attack"),trace=observe(),resolve=fromUuid;let sourceLookups=0,injected=false,afterInjection;
  saved.participants=saved.participants.filter(uuid=>uuid!==f.other.uuid);
  globalThis.fromUuid=async uuid=>{
    if(uuid===f.source.uuid)sourceLookups++;
    if(uuid===f.target.uuid&&sourceLookups===3){await Promise.resolve();if(change==="phase")saved.phase=2;else f.other.system.rules={schemaVersion:99};injected=true;afterInjection=snapshot();}
    return resolve(uuid);
  };
  try{await assert.rejects(execute({action:"attack",actorUuid:f.car.uuid,payload:f.payload},owner),change==="phase"?/encounter changed/:/schema/);assert(injected);assert.deepEqual(trace.rolls,[]);assert.equal(trace.writes.length,1);assert.equal(snapshot(),afterInjection);}
  finally{globalThis.fromUuid=resolve;trace.stop();}
});

for(const crossing of [false,true])test(`a first unaimed member ${crossing?"with":"without"} a crossing retains complete linked expenditure`,async()=>{
  const f=await fixture("attack");await gun(f.car);const second=f.car.items.at(-1);second.system.damage="2d6";f.weapon.system.mount=crossing?"front":"rear";
  await f.car.createEmbeddedDocuments("Item",[{name:"Original mixed checkpoint link",type:"component",system:{kind:"smartLink",durability:{value:1},linkMembers:[f.weapon.id,second.id],linkAimedWeapon:second.id}}]);f.payload.itemId=f.car.items.at(-1).id;
  const trace=observe();try{await execute({action:"attack",actorUuid:f.car.uuid,payload:f.payload},owner);assert.equal(f.weapon.system.ammunition.value,19);assert.equal(second.system.ammunition.value,19);assert.equal(saved.pending.length,crossing?2:1);assert.equal(f.pilot.system.lastFired,"duel:1");assert.deepEqual(trace.rolls,crossing?["2d6","1d6","2d6","2d6"]:["2d6","2d6"]);}finally{trace.stop();}
});

for(const action of ["move","attack"])test(`${action}: an omitted source is pinned to the only counter`,async()=>{
  const f=await fixture(action),payload={...f.payload};delete payload.tokenUuid;const original=JSON.stringify(payload),resolve=fromUuid,lookups=[];let selections=0;
  f.car.getActiveTokens=()=>(++selections,[f.source]);
  globalThis.fromUuid=async uuid=>{lookups.push(uuid);return resolve(uuid);};
  try{await execute({action,actorUuid:f.car.uuid,payload},owner);assert.equal(JSON.stringify(payload),original);assert.equal(selections,1);assert(lookups.filter(uuid=>uuid===f.source.uuid).length>=2);if(action==="move")assert.equal(f.source.y,300);else{assert.equal(f.weapon.system.ammunition.value,19);assert.equal(saved.pending.length,1);}}
  finally{globalThis.fromUuid=resolve;}
});

for(const action of ["move","attack"])test(`${action}: with two counters an unnamed source is refused and a named one acts`,async()=>{
  const f=await fixture(action),second=token(f.car,action==="move"?600:50,400,0),payload={...f.payload};delete payload.tokenUuid;
  const trace=observe();
  try{await assert.rejects(execute({action,actorUuid:f.car.uuid,payload},owner),/^Error: This record has 2 counters on one scene, so the command can't tell which one acts\. Select the counter that should act on its scene, then send the command again\.$/);assert.deepEqual(trace.rolls,[]);assert.equal(trace.writes.length,0);}finally{trace.stop();}
  assert.equal(f.source.y,400);assert.equal(second.y,400);assert.equal(f.weapon?.system.ammunition.value??20,20);
  await execute({action,actorUuid:f.car.uuid,payload:{...payload,tokenUuid:f.source.uuid}},owner);
  if(action==="move"){assert.equal(f.source.y,300);assert.equal(second.y,400,"the other counter stays");}else{assert.equal(f.weapon.system.ammunition.value,19);assert.equal(saved.pending.length,1);}
});
