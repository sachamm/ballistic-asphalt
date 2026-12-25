// SPDX-License-Identifier: GPL-3.0-only
// Issue #95: a plan made from saved data alone against what the document
// adapter saves, including each write failing. Expected values are written by hand.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,owner,observer,roadDrawing,RegionDocument} from "./support/gameplay-fixture.mjs";
import {capture,worldSnapshot} from "./support/architecture-capture.mjs";
import {shadowPreview} from "./support/shadow-movement.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {planShadowMovement,shadowPrefix,verifyShadowMovement} from "../experiments/architecture/shadow-movement.mjs";
import {prepareRecovery,createRecoveryStore,runRecovery} from "../experiments/architecture/recovery-v2.mjs";

beforeEach(resetGameplay);

async function setup({speed=10,angle=0,size=100,distance=1}={}) {
  const pilot=driver("First"),other=driver("Second"),car=vehicle("A",pilot),later=vehicle("B",other);
  game.actors.push(pilot,other,car,later);
  car.system.speed=speed;
  await gun(car);await gun(later);
  const source=token(car,0,400,angle),obstacle=token(later,0,0,180);
  scene.grid.size=size;
  canvas.scene=scene;
  await command("start");
  const payload={kind:"straight",distance,phase:phaseKey(saved),tokenUuid:source.uuid};
  return {car,source,pilot,obstacle,later,payload,move:()=>execute({action:"move",actorUuid:car.uuid,payload},owner)};
}

// The encounter writer gives each save a new random writeId. Check that it changed
// only with a save, then compare everything else with the plan.
const withPlannedId=(plan,encounter)=>{
  const before=plan.initial.Encounter;
  assert.equal(encounter.writeId!==before.writeId,encounter.revision!==before.revision);
  return {...encounter,writeId:before.writeId};
};
const savedWorld=plan=>{const world=worldSnapshot();return {...world,Encounter:withPlannedId(plan,world.Encounter)};};

// One inch is one grid square here. Counter: whole pixels from (0,400).
// 33 degrees: 0.25 in is 22.75 px, so x +12.39 and y -19.08.
const cases={
  "one inch north":{options:{},at:[0,300,0],turn:{spent:1,allowance:1,maneuver:0}},
  "a quarter inch at an angle":{options:{angle:33,size:91,distance:.25},at:[12,381,33],turn:{spent:.25,allowance:1,maneuver:0}},
  "reversing":{options:{speed:-10},at:[0,500,0],turn:{spent:1,allowance:1,maneuver:0}},
  "a later step of the same phase":{options:{speed:60,distance:.5},at:[0,350,0],turn:{spent:.75,allowance:2,maneuver:2,marker:"keep"},
    prepare:({car,payload})=>{saved.movementStarted=true;Object.assign(car.system.turnState,{phase:payload.phase,spent:.25,maneuver:2,trace:[{x:1,y:2,rotation:0}],marker:"keep"});}},
  "the first step after another phase":{options:{},at:[0,300,0],turn:{spent:1,allowance:1,maneuver:0,maneuvered:false},
    prepare:({car})=>Object.assign(car.system.turnState,{phase:"prior:1:1",spent:1,maneuvered:true,maneuver:3})}
};
for(const [name,{options,at,turn,prepare=()=>{}}] of Object.entries(cases))test(`the plan predicts every saved write: ${name}`,async()=>{
  const f=await setup(options);prepare(f);
  const {car,source,payload,move}=f,before=worldSnapshot(),earlier=before[car.uuid].system.turnState.trace??[];
  // Planning writes nothing, rolls nothing and needs only the saved input.
  let plan;
  const observed=await capture("observe",async()=>{plan=await shadowPreview(car,payload,owner);return "plan";});
  assert.deepEqual([observed.plan.effects,observed.plan.random],[[],[]]);
  assert.deepEqual(worldSnapshot(),before);
  assert.deepEqual(planShadowMovement(JSON.parse(plan.readSet)),plan);
  assert(Object.isFrozen(plan.effects[0].after.system.turnState.trace));

  const [actorEffect,tokenEffect,encounterEffect]=plan.effects,after=actorEffect.after.system.turnState;
  assert.deepEqual(plan.effects.map(effect=>effect.target),[car.uuid,source.uuid,"Encounter"]);
  assert.deepEqual([tokenEffect.after.x,tokenEffect.after.y,tokenEffect.after.rotation],at);
  for(const [key,value] of Object.entries({phase:payload.phase,heading:options.angle??0,...turn}))if(key!=="allowance")assert.deepEqual(after[key],value,key);
  assert.equal(plan.result.spent.allowance,turn.allowance);
  assert.deepEqual(after.trace.slice(0,earlier.length),earlier);
  const end=after.trace.at(-1),scale=options.size??100;
  assert.deepEqual([end.x*scale,end.y*scale,end.rotation].map(value=>Math.round(value*1e6)/1e6),[at[0]+scale/4,at[1]+scale/2,at[2]]);
  assert.equal(encounterEffect.after.movementStarted,true);
  assert.equal(encounterEffect.after.revision,encounterEffect.before.revision+1);

  // The real command saves exactly the planned writes, in the same order.
  const actual=await capture("actual",move);
  assert.deepEqual(actual.plan.initial,plan.initial);
  assert.deepEqual(actual.plan.effects.map(({id,...effect})=>effect.target==="Encounter"?{...effect,after:withPlannedId(plan,effect.after)}:effect),plan.effects);
  assert.deepEqual(actual.plan.random,plan.random);
  assert.deepEqual(savedWorld(plan),shadowPrefix(plan,3));
});

// What the adapter leaves saved when one write fails (#98), as the number of
// planned effects still in place. "lost" saves the write and then rejects.
const failures=[
  {write:"Actor",fault:"cancel",kept:0,error:/nothing was spent and the counter was not moved\. Try the move again/},
  {write:"Actor",fault:"reject",kept:0,error:/nothing was spent and the counter was not moved\. Try the move again/},
  {write:"Actor",fault:"lost",kept:3},
  {write:"Token",fault:"cancel",kept:0,error:/the counter did not move .*nothing was spent\. Try the move again/},
  {write:"Token",fault:"reject",kept:0,error:/the counter did not move .*nothing was spent\. Try the move again/},
  {write:"Token",fault:"lost",kept:3},
  {write:"Encounter",fault:"cancel",kept:2,error:/the move is saved .*Do not repeat the move/},
  {write:"Encounter",fault:"reject",kept:2,error:/the move is saved .*Do not repeat the move/},
  {write:"Encounter",fault:"lost",kept:3}
];
// Applies one fault to the first write of that document, then steps aside.
function inject(owner,method,fault) {
  const original=owner[method];
  owner[method]=async function(...args) {
    owner[method]=original;
    if(fault==="lost")await original.apply(this,args);
    if(fault!=="cancel")throw new Error("injected write failure");
  };
}
for(const {write,fault,kept,error} of failures)test(`an interrupted move leaves a planned state: ${write} ${fault}`,async()=>{
  const {car,source,payload,move}=await setup(),plan=await shadowPreview(car,payload,owner);
  if(write==="Encounter")inject(game.settings,"set",fault);
  else inject(write==="Actor"?car:source,"update",fault);
  if(error)await assert.rejects(move(),error);
  else assert.match(await move(),/moved 1 inches/);
  assert.deepEqual(savedWorld(plan),shadowPrefix(plan,kept));
  if(kept===0) {
    // Nothing was saved, so the same plan is still current and the retry meets it.
    assert.deepEqual(await shadowPreview(car,payload,owner,plan),plan);
    await move();
    assert.deepEqual(savedWorld(plan),shadowPrefix(plan,3));
  } else {
    // The allowance is spent: neither the plan nor the command can run again.
    await assert.rejects(shadowPreview(car,payload,owner,plan),/insufficient movement/i);
    await assert.rejects(move(),/insufficient movement/i);
    assert.deepEqual(savedWorld(plan),shadowPrefix(plan,kept));
  }
});

test("after a lost encounter record, movement left in the phase is a further move, never the same one again",async()=>{
  const {car,source,payload,move}=await setup({speed:60,distance:.5}),plan=await shadowPreview(car,payload,owner);
  inject(game.settings,"set","cancel");
  await assert.rejects(move(),/Do not repeat the move/);
  assert.deepEqual(savedWorld(plan),shadowPrefix(plan,2));
  await assert.rejects(shadowPreview(car,payload,owner,plan),/Shadow movement changed/);
  await move();
  assert.deepEqual([car.system.turnState.spent,source.y,saved.movementStarted],[1,300,true]);
});

test("the plan replays through the #35 recovery store after every interruption to the adapter's saved state",async()=>{
  const {car,payload,move}=await setup(),shadow=await shadowPreview(car,payload,owner),{readSet,initial,effects,random,result}=shadow;
  await move();
  const final=savedWorld(shadow),values=store=>Object.fromEntries(Object.entries(store.records).map(([target,row])=>[target,row.value]));
  const plan=prepareRecovery({scope:{world:"fixture",authority:"gm",encounter:initial.Encounter.id,requester:owner.id,actionId:"move-1"},
    intent:{action:"move",inputs:JSON.parse(readSet)},initial,effects,random,result});
  // Saved effects when the interruption lands before or after write i.
  for(let index=0;index<3;index++)for(const [boundary,saved] of [["before-write",index],["after-write",index+1],["before-save",index+1]]) {
    const store=createRecoveryStore(plan);
    const stopped=runRecovery(store,plan,{fault(event,at){if(event===boundary&&at===index)throw new Error("simulated interruption");}});
    assert.equal(stopped.reason,"simulated interruption");
    const reopened=JSON.parse(JSON.stringify(store));
    assert.deepEqual(values(reopened),shadowPrefix({initial,effects},saved));
    // An ordinary retry stops; only an explicit reconciliation continues.
    assert.equal(runRecovery(reopened,plan).reason,"explicit-reconciliation");
    assert.deepEqual(reopened,store);
    for(let run=0;run<2;run++) {
      assert.equal(runRecovery(reopened,plan,{reconcile:true}).status,"complete");
      assert.deepEqual(values(reopened),final);
      assert.deepEqual(Object.values(reopened.records).map(row=>row.revision).reduce((a,b)=>a+b,0),3);
    }
  }
});

// Each change is refused as a stale plan. With `first`, it is also refused
// when no earlier plan exists, for that reason.
const changes={
  permission:{change:f=>f.car.testUserPermission=()=>false,first:/permission changed/},
  authority:{change:()=>game.users.activeGM=null,first:/permission changed/},
  phase:{change:()=>saved.phase++,first:/earlier phase/},
  "missing participant":{change:()=>saved.participants.push("Actor.missing"),first:/missing participant/},
  "saved schema":{change:f=>f.car.system.rules={schemaVersion:3},first:/Unsupported saved schema/},
  "private mode":{change:()=>saved.rules.informationMode="private",first:/Private-information/},
  "faster participant":{change:f=>f.later.system.speed=60,first:/movement to resolve first/},
  contact:{change:f=>f.obstacle.y=250,first:/contacts/},
  "handling refresh":{change:f=>f.car.system.equipmentHandling=-1,first:/Handling refresh/},
  "driver out":{change:f=>f.pilot.system.health.value=0,first:/follow-on/},
  "Region behavior":{change:()=>{const region=new RegionDocument();region.behaviors.push({});scene.regions.push(region);},first:/native movement context/,stale:/Shadow movement changed/},
  "native constraint":{change:f=>f.source.object.constraint=[[],true],first:/native movement constraint/},
  "scene wall":{change:()=>scene.walls={size:1},first:/Unsupported scene/},
  "unmarked ground":{change:()=>scene.flags={"ballistic-asphalt":{unmarkedGround:"offroad"}},first:/follow-on/},
  "road field":{change:()=>roadDrawing({x:600,y:650,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}}),first:/follow-on/},
  "wheels on two surfaces":{change:f=>f.car.system.straddling=true,first:/follow-on/},
  sidecar:{change:f=>f.car.system.design.sidecar=true,first:/follow-on/},
  "corner over an edge":{change:f=>f.car.system.turnState.edgeCorner={corner:"front-left",edge:"w",scene:"scene"},first:/follow-on/},
  "obstacle position":{change:f=>f.obstacle.x+=20},
  "counter position":{change:f=>f.source.y++},
  "grid size":{change:()=>scene.grid.size++},
  "queued hit":{change:()=>saved.pending.push({id:"new"})},
  "item durability":{change:f=>f.car.items[0].system.durability.value--}
};
for(const [name,{change,first,stale=first}] of Object.entries(changes))test(`a plan is refused after a change: ${name}`,async()=>{
  const f=await setup(),prior=await shadowPreview(f.car,f.payload,owner);
  change(f);
  const before=worldSnapshot();
  if(first)await assert.rejects(shadowPreview(f.car,f.payload,owner),first);
  else await shadowPreview(f.car,f.payload,owner);
  await assert.rejects(shadowPreview(f.car,f.payload,owner,prior),stale??/Shadow movement changed/);
  assert.deepEqual(worldSnapshot(),before);
});

test("a change during gathering, or to the request, is not planned over",async()=>{
  const {car,payload,obstacle}=await setup();
  const pending=shadowPreview(car,payload,owner);
  obstacle.x++;
  await assert.rejects(pending,/changed during capture/);
  const again=shadowPreview(car,payload,owner);
  const requested={...payload};
  Object.assign(payload,{distance:.5,tokenUuid:obstacle.uuid});
  const plan=await again;
  assert.deepEqual(JSON.parse(plan.readSet).payload,requested);
  assert.equal(plan.result.spent.spent,1);
  payload.tokenUuid=requested.tokenUuid;
  await assert.rejects(shadowPreview(car,payload,owner,plan),/Shadow movement changed/);
});

test("unsupported requests, altered inputs and altered effects are refused",async()=>{
  const {car,payload}=await setup(),plan=await shadowPreview(car,payload,owner);
  await assert.rejects(shadowPreview(car,payload,observer),/permission changed/);
  for(const [change,reason] of [[{distance:2},/insufficient movement/i],[{kind:"bend",angle:15},/straight step/],[{tokenUuid:""},/source/],[{other:true},/straight step/]])
    await assert.rejects(shadowPreview(car,{...payload,...change},owner),reason);
  for(const [change,reason] of [
    [x=>x.snapshot.positionProjection.offsetX++,/counter projection/],
    [x=>x.snapshot.local.spent++,/vehicle preparation/],
    [x=>x.snapshot.driverBusy=true,/follow-on/],
    [x=>x.snapshot.driverBlinded=true,/follow-on/],
    [x=>x.snapshot.wheelDisabled=true,/follow-on/],
    [x=>x.snapshot.terrainRegions.push({}),/follow-on/],
    [x=>x.snapshot.local.airborne=x.initial[x.actorUuid].system.turnState.airborne={},/follow-on|vehicle preparation/],
    [x=>x.initial.Encounter.active=false,/encounter or phase/],
    [x=>x.version++,/Unsupported shadow snapshot/],
    [x=>{delete x.context;x.other=true;},/Unsupported shadow snapshot/],
    [x=>x.payload.distance=NaN,/invalid-number/]
  ]) {
    const input=JSON.parse(plan.readSet);change(input);
    assert.throws(()=>planShadowMovement(input),reason);
  }
  // The comparison notices a missing write and a cost charged twice.
  const input=JSON.parse(plan.readSet);
  for(const alter of [x=>x.effects.pop(),x=>x.effects[0].after.system.turnState.spent=2]) {
    const changed=structuredClone(plan);alter(changed);
    assert.throws(()=>verifyShadowMovement(changed,input),/does not match/);
  }
});

test("runtime modules never import the shadow planner",async()=>{
  const {readdir,readFile}=await import("node:fs/promises"),root=new URL("../",import.meta.url);
  const files=["ballistic-asphalt.mjs",...(await readdir(new URL("module/",root),{recursive:true})).filter(name=>name.endsWith(".mjs")).map(name=>`module/${name.replaceAll("\\","/")}`)];
  assert(files.length>50);
  for(const file of files)assert.doesNotMatch(await readFile(new URL(file,root),"utf8"),/shadow-movement/,file);
});
