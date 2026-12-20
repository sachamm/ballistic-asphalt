// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {searchlightAttempt,searchlightRecord,searchlightEffects,searchlightVisibility,searchlightDamage,workingSearchlight,SEARCHLIGHT_REQUIRED} from "../module/rules/searchlights.mjs";
import {targetSearchlight,installedLights} from "../module/services/searchlights.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const light=(preset="searchlight",extra={})=>({type:"component",system:{...structuredClone(PRESETS[preset].system),location:"equipment",...extra}});

// Classic p. 59: $200/50 lb/1 space/1 DP; armored $500/75 lb/1 space/5 DP.
test("both searchlights add their price, weight and one space, and differ only in DP",()=>{
  for(const [preset,cost,weight,dp]of [["searchlight",200,50,1],["armoredSearchlight",500,75,5]]) {
    const design={body:"midsize",armor:{front:10}},bare=construction(design),fitted=construction({...design,items:[light(preset)]});
    assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[cost,weight,1]);
    assert.deepEqual(fitted.errors,bare.errors);
    assert.deepEqual(PRESETS[preset].system.durability,{value:dp,max:dp});
    assert.equal(PRESETS[preset].system.kind,"searchlight");
    assert.deepEqual(equipmentGateFor(preset).readyActions,["operateSearchlight"]);
    // No verified installation roll, so campaign retrofits are quoted but refused.
    const quote=partPurchaseQuote(structuredClone(PRESETS[preset]),{design:{body:"midsize",armorType:"plastic"},armor:{front:10}});
    assert.deepEqual([quote.base,quote.weight,quote.installSupported],[cost,weight,false]);
  }
});

test("the operator roll needs 3 to track and 6 to blind, with no lesser effect for a missed blinding",()=>{
  assert.deepEqual(SEARCHLIGHT_REQUIRED,{track:3,blind:6});
  const track=searchlightAttempt({mode:"track",dice:4,modifiers:{range:-1},night:true});
  assert.deepEqual([track.total,track.success,track.tracked,track.blinded],[3,true,true,false]);
  assert.equal(searchlightAttempt({mode:"track",dice:3,modifiers:{range:-1},night:true}).tracked,false);
  // A natural 2 always misses, whatever the modifiers.
  assert.equal(searchlightAttempt({mode:"track",dice:2,modifiers:{range:4},night:true}).tracked,false);
  const blind=searchlightAttempt({mode:"blind",dice:6,modifiers:{},night:true});
  assert.deepEqual([blind.tracked,blind.blinded],[true,true]);
  const missed=searchlightAttempt({mode:"blind",dice:5,modifiers:{},night:true});
  assert.deepEqual([missed.tracked,missed.blinded],[false,false]);
  assert.throws(()=>searchlightAttempt({mode:"track",dice:7,night:false}),/daylight/);
  assert.throws(()=>searchlightAttempt({mode:"blind",dice:12,night:true,smokeBetween:true}),/through smoke/);
  // Smoke still allows tracking; its normal penalty is part of the modifiers.
  assert.equal(searchlightAttempt({mode:"track",dice:12,modifiers:{visibility:-2},night:true,smokeBetween:true}).tracked,true);
  assert.throws(()=>searchlightAttempt({mode:"dazzle",dice:7,night:true}),/searchlight use/);
});

test("only a working installed light's record for the current turn has any effect",()=>{
  const record=(mode,dice)=>searchlightRecord({attempt:searchlightAttempt({mode,dice,night:true}),turn:"e:2",operatorId:"p",targetActorUuid:"Actor.b",targetName:"B"});
  const lit={system:{...light().system,searchlightState:record("blind",8)}};
  assert.deepEqual(searchlightEffects([lit],{turn:"e:2",targetActorUuid:"Actor.b",firerVehicleUuid:"Actor.b"}),{tracked:true,blinded:true});
  assert.deepEqual(searchlightEffects([lit],{turn:"e:3",targetActorUuid:"Actor.b",firerVehicleUuid:"Actor.b"}),{tracked:false,blinded:false});
  assert.deepEqual(searchlightEffects([lit],{turn:"e:2",targetActorUuid:"Actor.c",firerVehicleUuid:"Actor.c"}),{tracked:false,blinded:false});
  const tracked={system:{...light().system,searchlightState:record("track",8)}};
  assert.deepEqual(searchlightEffects([tracked],{turn:"e:2",targetActorUuid:"Actor.b",firerVehicleUuid:"Actor.b"}),{tracked:true,blinded:false});
  const missed={system:{...light().system,searchlightState:record("track",2)}};
  assert.deepEqual(searchlightEffects([missed],{turn:"e:2",targetActorUuid:"Actor.b"}),{tracked:false,blinded:false});
  const broken={system:{...lit.system,durability:{value:0,max:1}}},packed={system:{...lit.system,location:"cargo"}};
  assert.equal(workingSearchlight(broken),false);assert.equal(workingSearchlight(packed),false);
  assert.deepEqual(searchlightEffects([broken,packed],{turn:"e:2",targetActorUuid:"Actor.b",firerVehicleUuid:"Actor.b"}),{tracked:false,blinded:false});
});

test("a lit target removes the whole night entry; blinding is -10 except for automatic fire",()=>{
  assert.deepEqual(searchlightVisibility({night:-3,tracked:true}),{night:0,blinded:0});
  assert.deepEqual(searchlightVisibility({night:-1,tracked:true}),{night:0,blinded:0});
  assert.deepEqual(searchlightVisibility({night:-3,blinded:true}),{night:-3,blinded:-10});
  assert.deepEqual(searchlightVisibility({night:-3,blinded:true,automatic:true}),{night:-3,blinded:0});
});

test("a targeted light is -3 to hit and its DP absorbs the hit without passing excess on",()=>{
  assert.equal(attackModifiers({range:2,target:"searchlight"}).location,-3);
  assert.deepEqual(searchlightDamage({durability:5,amount:7}),{value:0,absorbed:5,excess:2,destroyed:true});
  assert.deepEqual(searchlightDamage({durability:5,amount:3}),{value:2,absorbed:3,excess:0,destroyed:false});
  assert.deepEqual(searchlightDamage({durability:0,amount:3}),{value:0,absorbed:0,excess:3,destroyed:false});
});

async function duel({night=true}={}) {
  const p=driver("Spotter"),q=driver("Target driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);
  const gunA=await gun(a),gunB=await gun(b);
  await command("preset",a,{preset:"searchlight"});const lamp=a.items.at(-1);
  if(night)await command("setNightCombat",null,{enabled:true});
  await command("start");
  return {p,q,a,b,target,lamp,gunA,gunB,source:scene.tokens[0]};
}

test("tracking lights the target for attackers this turn with one write to the light",async()=>{
  const {p,q,a,b,target,lamp,gunA,gunB,source}=await duel();
  const report=await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid});
  assert.match(report,/2d6 6, total \d+ vs 3: success; .*Dark car is lit/);
  assert.equal(lamp.system.searchlightState.turn,`${saved.id}:1`);assert.equal(lamp.system.searchlightState.targetActorUuid,b.uuid);
  assert.equal(lamp.system.searchlightState.blinded,false);
  // Operating the light is not recorded as the crewman's shot.
  assert.equal(p.system.lastFired,"");
  assert.match(await command("attack",a,{itemId:gunA.id,person:p.id,targetUuid:target.uuid,side:"front"}),/"visibility":0/);
  assert.match(await command("attack",b,{itemId:gunB.id,person:q.id,targetUuid:source.uuid,side:"front"}),/"visibility":-3/);
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:target.uuid}),/already been used this turn/);
});

test("blinding gives the target vehicle's crew -10, lapses next turn and is refused in daylight or by passengers",async()=>{
  const {p,q,a,target,lamp,gunB,source}=await duel();
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:target.uuid});
  assert.equal(lamp.system.searchlightState.blinded,true);
  assert.match(await command("attack",target.actor,{itemId:gunB.id,person:q.id,targetUuid:source.uuid,side:"front"}),/"visibility":-13/);
  for(let i=0;i<5;i++)await command("next");
  assert.match(await command("attack",target.actor,{itemId:gunB.id,person:q.id,targetUuid:source.uuid,side:"front"}),/"visibility":-3/);
  a.system.crew[0].role="passenger";
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/Passengers/);
});

test("searchlights are refused in daylight and when destroyed",async()=>{
  const {p,a,target,lamp}=await duel({night:false});
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/daylight/);
  await command("setNightCombat",null,{enabled:true});lamp.system.durability.value=0;
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/destroyed/);
  assert.deepEqual(lamp.system.searchlightState??{},{});
});

test("a cancelled or adjusted write is reported as not recorded; a throw after saving is confirmed by re-reading",async()=>{
  const {p,a,target,lamp}=await duel();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  lamp.update=async()=>undefined;
  await assert.rejects(command("operateSearchlight",a,args),/not recorded because the update was cancelled/);
  assert.deepEqual(lamp.system.searchlightState??{},{});
  lamp.update=async update=>{await original(update);lamp.system.searchlightState.tracked=false;return lamp;};
  await assert.rejects(command("operateSearchlight",a,args),/saved record differs/);
  lamp.system.searchlightState={};
  lamp.update=async update=>{await original(update);throw new Error("render hook failed");};
  assert.match(await command("operateSearchlight",a,args),/error after saving \(render hook failed\); the saved record matches/);
  assert.equal(lamp.system.searchlightState.tracked,true);
  lamp.system.searchlightState={};
  lamp.update=async()=>{throw new Error("database refused");};
  await assert.rejects(command("operateSearchlight",a,args),/update failed \(database refused\)/);
});

test("a vehicle's searchlight can be shot at -3 and takes the damage itself at phase end",async()=>{
  const p=driver("Shooter"),q=driver("Lamp driver"),a=vehicle("Gun car",p),b=vehicle("Lamp car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);const weapon=await gun(a);
  await command("start");
  const attack={itemId:weapon.id,targetUuid:target.uuid,person:p.id,targetType:"searchlight",side:"front",modifier:10};
  await assert.rejects(command("attack",a,attack),/no working installed searchlight/);
  await command("end");
  await command("preset",b,{preset:"armoredSearchlight"});const lamp=b.items.at(-1);
  await command("start");
  const report=await command("attack",a,attack);
  assert.match(report,/"location":-3/);assert.equal(saved.pending[0].searchlight,lamp.id);assert.equal(saved.pending[0].turret,false);
  const front=b.system.armor.front.value;
  await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.armor.front.value,front);
});

test("blinding through smoke is refused before any roll, while tracking still rolls with the smoke penalty",async()=>{
  const {p,a,target,lamp}=await duel();
  roadDrawing({x:0,y:200,rotation:0,shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:target.uuid}),/cannot blind through smoke/);
  assert.deepEqual(formulas,[]);assert.deepEqual(lamp.system.searchlightState??{},{});
  assert.match(await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/"visibility":-\d/);
  assert.deepEqual(formulas,["2d6"]);
});

test("a painted vehicle and the sheet's extra modifier both reach the operator roll",async()=>{
  const {p,a,target,lamp}=await duel();
  a.system.turnState={...a.system.turnState,phase:`${saved.id}:1:1`,paintedUntil:1};
  const report=await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid,modifier:-1});
  assert.match(report,/"other":-3/);
});

test("hand weapons also lose the darkness penalty against a lit target",async()=>{
  const {p,a,target,lamp}=await duel();
  const walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,300,400,0);
  await command("end");await command("setupPersonal",walker,{preset:"heavyPistol"});const pistol=walker.items.at(-1);canvas.scene=scene;await command("start");
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid});
  assert.match(await command("personalAttack",walker,{itemId:pistol.id,targetUuid:target.uuid,modifier:10}),/"visibility":0/);
});

test("searchlight targets are chosen by installed position, and detached sidecar lights are excluded",()=>{
  const item=(id,extra={})=>({id,system:{...light().system,...extra}});
  const actor=(items,attached=true)=>({system:{design:{sidecar:true},sidecar:{attached}},items:{contents:items}});
  const lights=[item("one",{durability:{value:0,max:1}}),item("two"),item("three")];
  assert.throws(()=>targetSearchlight(actor(lights)),/Choose which searchlight/);
  assert.equal(targetSearchlight(actor(lights),{index:1}).id,"two");
  assert.equal(targetSearchlight(actor(lights),{id:"three"}).id,"three");
  assert.throws(()=>targetSearchlight(actor(lights),{index:0}),/not a working/);
  assert.throws(()=>targetSearchlight(actor(lights),{index:3}),/searchlight number/);
  const side=[item("side",{onSidecar:true}),item("main")];
  assert.equal(targetSearchlight(actor(side,false)).id,"main");
  // The sheet lists and numbers the same lights the service targets.
  assert.deepEqual(installedLights(actor(side,false)).map(light=>light.id),["main"]);
  assert.deepEqual(installedLights(actor(side,true)).map(light=>light.id),["side","main"]);
  assert.deepEqual(installedLights(actor([item("spare",{location:"cargo"}),item("main")])).map(light=>light.id),["main"]);
  assert.throws(()=>targetSearchlight(actor([item("side",{onSidecar:true})],false)),/no working/);
});
