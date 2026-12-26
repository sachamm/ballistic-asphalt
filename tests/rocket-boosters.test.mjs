// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {driver,vehicle,token,scene,command,resetGameplay,saved,observer,owner} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey,designFor} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {boosterErrors,frameRisk,impulse,rocketDesign,selectRockets,unevenThrust,volatileBooster} from "../module/rules/rocket-boosters.mjs";
import {itemUpdateRefusal,vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {podEjectionRefusal} from "../module/rules/weapon-pods.mjs";
import {jetFlight} from "../module/rules/jet-flight.mjs";
import {catalogAltitude,catalogTakeoff,catalogLanding,readCatalogFlight} from "../module/rules/catalog-airborne.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});

test("fixed charge, minimum thrust, fractional hazard and chassis boundaries",()=>{
  const design=rocketDesign({weight:110,burn:55,mount:"rear"});
  assert.deepEqual([design.cost,design.spaces,design.durability.max],[550,2,2]);
  assert.throws(()=>rocketDesign({weight:110,burn:60,mount:"rear"}),/equal/);
  const thrust=burn=>impulse({weight:5000,burn,mount:"front"});
  assert.throws(()=>thrust(49),/at least/);
  assert.equal(thrust(50).delta,-10);
  assert.equal(thrust(75).hazard,2);
  for(const [kind,safe] of Object.entries({light:10,standard:20,heavy:30,extraHeavy:40})) {
    assert.deepEqual([0,10,20,21].map(n=>frameRisk(kind,safe+n)),safe<=20?[0,3,6,6]:[0,2,3,6]);
  }
});

test("level launch, steep pitch and frozen rotation in a saved flight",()=>{
  const plan=(mount,pitch=0,ground=false)=>impulse({weight:5000,burn:200,mount,pitch,ground});
  assert.equal(plan("underbody",0,true).climb,0.5);
  assert.equal(plan("top",45).climb,-1);
  assert.equal(plan("underbody",60).delta,-40);
  assert.equal(plan("rear",-60).climb,-1);
  const at={turn:1,phase:1},base=catalogTakeoff({at,angle:30,speed:100});
  const record=jetFlight(base,{at:{...at,phase:4},change:0.5});
  assert.equal(catalogAltitude(record,3),catalogAltitude(base,3));
  assert.equal(catalogAltitude(record,4),catalogAltitude(base,4)+0.5);
  assert.equal(catalogLanding(readCatalogFlight(record)).pitch,15);
  assert.throws(()=>readCatalogFlight({...record,phases:10+record.phases}),/unsupported/);
});

test("paired pods require matching charges, fire together, block ejection and triple uneven hazard",()=>{
  const pod=mount=>({type:"component",system:{kind:"weaponPod",mount,ejector:true,durability:{value:1}}});
  const unit=podSide=>({type:"component",id:podSide,system:{kind:"rocketBooster",...rocketDesign({weight:200,burn:100,mount:"rear",podSide})}});
  const a=pod("left"),b=pod("right"),l=unit("left"),r=unit("right"),items=[a,b,l,r];
  assert.deepEqual(boosterErrors(items),[]);
  assert.match(boosterErrors([a,b,l]).join(" "),/Match/);
  assert.deepEqual(selectRockets(items,["left"]),[l,r]);
  l.system.rocketSpent=100;
  assert.match(podEjectionRefusal(items),/burn out/);
  b.system.durability.value=0;
  assert.equal(unevenThrust(items,[l]),true);
  assert.equal(impulse({weight:5000,burn:100,mount:"rear",uneven:true}).hazard,6);
  l.system.rocketSpent=200;
  assert.equal(podEjectionRefusal(items),"");
});

async function rig({mount="rear",weight=100,burn=50,chassis="extraHeavy",start=true}={}) {
  const p=driver("One"),a=vehicle("Test",p),q=driver("Two"),b=vehicle("Other",q);
  a.system.design.chassis=chassis;
  game.actors.push(p,q,a,b);
  token(a,100,400,0);token(b,900,300,90);canvas.scene=scene;
  await command("preset",a,{preset:"rocketBooster"});
  const unit=a.items.at(-1);
  const config={itemId:unit.id,mount,weight,burn};
  await command("configureRocket",a,config);
  if(start) {
    for(const car of [a,b])await command("build",car);
    await command("start");
  }
  const fire=()=>command("fireRockets",a,{ids:[unit.id],person:p.id});
  return {a,p,unit,fire,config};
}

test("a selected burn spends one action, leaves normal acceleration and repeats in the same phase",async()=>{
  const {a,p,unit,fire,config}=await rig();
  await assert.rejects(command("configureRocket",a,config),/before building/);
  const boost=impulse({weight:designFor(a).weight,burn:50,mount:"rear"});
  await command("next");
  await fire();
  assert.equal(a.system.speed,boost.delta);
  assert.equal(unit.system.rocketSpent,50);
  assert.ok(p.system.lastFired);
  await assert.rejects(fire(),/already acted/);
  await command("speed",a,{speed:a.system.speed+2.5});
  for(let n=0;n<5;n++) {
    assert.equal(unit.system.rocketSpent,50);
    await command("skipMovement",a);
    await command("next");
  }
  assert.equal(unit.system.rocketSpent,100);
  assert.equal(a.system.speed,2*boost.delta+2.5);
  assert.equal(volatileBooster(unit),false);
  await assert.rejects(fire(),/unused/);
});

test("underbody launch keeps the hazard for a real landing",async()=>{
  const {a,fire}=await rig({mount:"underbody",weight:140,burn:140});
  await assert.rejects(fire(),/Catalog jumps/);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>["publication-catalog-from-hell-1992","catalogJumps"].includes(key)||get(scope,key);
  await fire();
  const flight=readCatalogFlight(a.system.turnState.airborne);
  assert.equal(flight.angle,0);
  assert.ok(flight.phases>1);
  assert.ok(a.system.turnState.airDifficulty.total>0);
  for(let i=1;i<flight.phases;i++)await command("next");
  await command("jumpLanding",a,{flight:flight.id});
  assert.equal(a.system.turnState.airborne,null);
});

test("ownership, stale phase and failed write cannot consume the charge or the action",async()=>{
  const {a,p,unit,fire}=await rig();
  const payload={phase:phaseKey(saved),ids:[unit.id]};
  await assert.rejects(execute({actorUuid:a.uuid,action:"fireRockets",payload},observer),/own/i);
  await assert.rejects(command("fireRockets",a,{...payload,phase:"old"}),/phase/);
  const update=a.update.bind(a);
  a.update=patch=>patch["system.turnState.boost"]?undefined:update(patch);
  await assert.rejects(fire(),/cancelled/);
  assert.equal(unit.system.rocketSpent,0);
  assert.equal(a.system.speed,0);
  assert.ok(!p.system.lastFired);
});

test("an overload beyond the frame table permanently removes steering and power",async()=>{
  const {a,fire}=await rig({weight:150,burn:150,chassis:"standard"});
  await fire();
  assert.equal(a.system.rocketFrameBent,true);
  assert.equal(a.system.handlingClass,-6);
  await assert.rejects(command("speed",a,{speed:0}),/bent frame/);
});

test("after construction a player cannot rewrite the burn, refill the charge or straighten the frame",async()=>{
  const {a,unit,fire}=await rig();
  for(const field of ["rocketBurn","rocketSpent","rocketEncounter","rocketPhase","podSide"])
    assert.ok(itemUpdateRefusal(unit,{["system."+field]:0},owner));
  assert.ok(vehicleUpdateRefusal(a,{"system.rocketFrameBent":false},owner));
  assert.ok(vehicleUpdateRefusal(a,{"system.turnState.boost":null},owner));
  await fire();
  await command("end");
  assert.equal(unit.system.rocketSpent,unit.system.weight);
});

test("facing space is shared with weapons and firing a charge twice is refused",async()=>{
  const {a,unit}=await rig({start:false});
  await command("configureRocket",a,{itemId:unit.id,mount:"rear",weight:500,burn:100});
  assert.match(designFor(a).errors.join(" "),/one third/);
  await assert.rejects(command("build",a),/one third/);
  await command("configureRocket",a,{itemId:unit.id,mount:"rear",weight:100,burn:50});
  await command("build",a);
  await command("start");
  await assert.rejects(command("fireRockets",a,{ids:[unit.id,unit.id]}),/Select unused/);
  assert.equal(unit.system.rocketSpent,0);
});

test("a refused continuing burn warns the GM without replaying phase effects",async()=>{
  const {a,unit,fire}=await rig();
  await fire();
  const update=a.update.bind(a);
  a.update=patch=>patch["system.turnState.boost"]?undefined:update(patch);
  let report;
  for(let n=0;n<5;n++) {
    await command("skipMovement",a);
    report=await command("next");
  }
  assert.match(report,/verify this phase's rocket burn/);
  assert.equal(unit.system.rocketSpent,50);
  assert.equal(saved.turn,2);
});

test("a failed exhaustion write can be retried after encounter cleanup",async()=>{
  const {a,unit,fire}=await rig();
  await fire();
  const update=a.updateEmbeddedDocuments.bind(a);
  a.updateEmbeddedDocuments=()=>undefined;
  await assert.rejects(command("end"),/remaining rocket fuel/);
  assert.equal(saved.active,false);
  assert.equal(unit.system.rocketSpent,50);
  a.updateEmbeddedDocuments=update;
  await command("end");
  assert.equal(unit.system.rocketSpent,100);
});

test("a continuing vertical burn extends the same saved flight",async()=>{
  const get=game.settings.get;
  game.settings.get=(scope,key)=>["publication-catalog-from-hell-1992","catalogJumps"].includes(key)||get(scope,key);
  const {a,fire}=await rig({mount:"underbody",weight:300,burn:150});
  await fire();
  const initial=readCatalogFlight(a.system.turnState.airborne);
  for(let i=0;i<5;i++)await command("next");
  const flight=readCatalogFlight(a.system.turnState.airborne);
  assert.equal(flight.id,initial.id);
  assert.equal(flight.jets.length,2);
  assert.ok(flight.phases>initial.phases);
});

test("each side-pod ignition includes just its match and leaves other pairs in reserve",()=>{
  const pod=mount=>({type:"component",system:{kind:"weaponPod",mount,durability:{value:1}}});
  const unit=(id,podSide,burn,mount="rear")=>({type:"component",id,system:{kind:"rocketBooster",
    ...rocketDesign({weight:100,burn,mount,podSide})}});
  const l1=unit("l1","left",50),r1=unit("r1","right",50);
  const l2=unit("l2","left",50),r2=unit("r2","right",50);
  const l3=unit("l3","left",100),r3=unit("r3","right",100);
  const items=[pod("left"),pod("right"),l1,l2,l3,r3,r1,r2];
  assert.deepEqual(boosterErrors(items),[]);
  assert.deepEqual(selectRockets(items,["l2"]),[l2,r2]);
  assert.deepEqual(selectRockets(items,["r3"]),[r3,l3]);
  assert.deepEqual(selectRockets(items,["l1","r1"]),[l1,r1]);
  r1.system.durability.value=0;
  assert.throws(()=>selectRockets(items,["l1"]),/both members/i);
  assert.deepEqual(selectRockets(items,["l2"]),[l2,r2]);
  l1.system.rocketSpent=r1.system.rocketSpent=100;
  assert.deepEqual(selectRockets(items,["r2"]),[r2,l2]);
  // The general pod construction rule separately disallows mixed directions.
  const front=[unit("lf","left",50,"front"),unit("rf","right",50,"front")];
  assert.deepEqual(selectRockets([...items,...front],["lf"]),front);
});

test("a lit pair with different durations finishes even below ignition thrust",async()=>{
  const {a,unit}=await rig({start:false,burn:100});
  await command("preset",a,{preset:"rocketBooster"});
  const long=a.items.at(-1);
  await command("configureRocket",a,{itemId:long.id,mount:"rear",weight:20,burn:10});
  await command("build",a);
  await command("start");
  await assert.rejects(command("fireRockets",a,{ids:[long.id]}),/at least 10/);
  await command("fireRockets",a,{ids:[unit.id,long.id]});
  assert.equal(long.system.rocketSpent,10);
  const before=a.system.speed;
  for(let i=0;i<5;i++) {
    await command("skipMovement",a);
    await command("next");
  }
  assert.equal(long.system.rocketSpent,20);
  assert.equal(a.system.speed,before+2.5);
  assert.equal(a.system.turnState.boost.hazard,1);
});

test("a penetrating hit on a body booster interrupts its remaining burn",async()=>{
  const {a,unit,fire}=await rig();
  await fire();
  a.system.armor.rear.value=0;
  saved.pending.push({actorUuid:a.uuid,weapon:true,side:"rear",amount:1,travelHeading:0});
  for(let i=0;i<5;i++) {
    await command("skipMovement",a);
    await command("next");
  }
  assert.equal(unit.system.durability.value,0);
  assert.equal(unit.system.rocketSpent,50);
});

test("Classic flight thrust ignores the road surface below",async()=>{
  const {a,fire}=await rig({burn:100});
  a.system.speed=50;
  await command("jumpTakeoff",a,{angle:30});
  a.system.conditions={surface:"gravel",weather:"dry",bank:"flat"};
  const before=a.system.handling;
  await fire();
  assert.equal(a.system.handling,before-a.system.turnState.boost.hazard);
});

test("surface changes cannot improve a bent frame",async()=>{
  const {a,fire}=await rig({chassis:"standard",weight:150,burn:150});
  const surface=value=>command("conditions",a,{surface:value,weather:"dry",bank:"flat"});
  await surface("offroad");
  await fire();
  assert.equal(a.system.rocketFrameBent,true);
  await surface("paved");
  assert.deepEqual([a.system.handling,a.system.handlingClass],[-6,-6]);
});

for(const mount of ["top","underbody"])test("a penetrating "+mount+" hit reaches the jet on that face",async()=>{
  const {a,unit}=await rig({mount});
  a.system.armor[mount].value=0;
  saved.pending.push({actorUuid:a.uuid,weapon:true,side:mount,amount:1,travelHeading:0});
  await command("next");
  assert.equal(unit.system.durability.value,0);
});

test("a direct turret hit draws its component only from turret weapons, never a roof jet",async()=>{
  const {a,unit}=await rig({mount:"top",start:false});
  await command("preset",a,{preset:"turret1"});
  await command("preset",a,{preset:"gun"});
  const gun=a.items.at(-1);
  gun.system.mount="turret";
  await command("build",a);
  await command("start");
  const before=gun.system.durability.value;
  await command("damage",a,{side:"top",turret:true,amount:a.system.armor.top.value+1});
  assert.equal(gun.system.durability.value,before-1);
  assert.equal(unit.system.durability.value,1);
});
