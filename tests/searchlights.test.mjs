// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import {DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {attackModifiers,headingsApproaching} from "../module/rules/combat.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {searchlightStatus,validSearchlightRecord,searchlightAttempt,searchlightRecord,searchlightEffects,searchlightVisibility,searchlightDamage,workingSearchlight,SEARCHLIGHT_REQUIRED} from "../module/rules/searchlights.mjs";
import {targetSearchlight,installedLights} from "../module/services/searchlights.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene,roadDrawing,gmNotices} from "./support/gameplay-fixture.mjs";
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
    // Not on the repair list: campaign retrofits install at Easy, the salvage difficulty for unnamed parts (Sacha, 2026-12-23).
    const quote=partPurchaseQuote(structuredClone(PRESETS[preset]),{design:{body:"midsize",armorType:"plastic"},armor:{front:10}});
    assert.deepEqual([quote.base,quote.weight,quote.installSupported,quote.installDifficulty],[cost,weight,true,"easy"]);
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

test("Deluxe mounted searchlights include the operator's stun penalty",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const {p,a,target,lamp}=await duel();
  p.system.personalEffects={stunned:10};
  const report=await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid});
  assert.match(report,/"visibility":-3/);
});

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

// A third car with a clear line to the dark car, for follow-up attacks after a retry.
async function trio() {
  const setup=await duel(),r=driver("Second gunner"),c=vehicle("Second car",r);game.actors.push(r,c);
  await command("end");token(c,-300,400,45);const gunC=await gun(c);await command("start");
  return {...setup,r,c,gunC};
}
const visibilityOf=report=>Number(/"visibility":(-?\d+)/.exec(report)[1]);

test("a cancelled save has no effect and does not block a retry",async()=>{
  const {p,a,target,lamp,gunA,r,c,gunC}=await trio();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  lamp.update=async()=>undefined;
  await assert.rejects(command("operateSearchlight",a,args),/not recorded because the update was cancelled\. It has no effect, and the light may be used again/);
  assert.deepEqual(lamp.system.searchlightState??{},{});
  assert.equal(visibilityOf(await command("attack",a,{itemId:gunA.id,person:p.id,targetUuid:target.uuid,side:"front"})),-3);
  lamp.update=original;
  assert.match(await command("operateSearchlight",a,args),/is lit for attackers/);
  assert.equal(visibilityOf(await command("attack",c,{itemId:gunC.id,person:r.id,targetUuid:target.uuid})),0);
});

test("a save a hook changed is unrecorded everywhere: no effect, and a retry is allowed",async()=>{
  const {p,a,target,lamp,gunA,r,c,gunC}=await trio();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  // The hook keeps "tracked" true but changes a written field, so the digest no longer matches.
  lamp.update=async update=>{await original(update);lamp.system.searchlightState.targetName="Someone else";return lamp;};
  await assert.rejects(command("operateSearchlight",a,args),/not recorded because the saved record was changed/);
  assert.equal(lamp.system.searchlightState.tracked,true);
  assert.equal(visibilityOf(await command("attack",a,{itemId:gunA.id,person:p.id,targetUuid:target.uuid,side:"front"})),-3);
  lamp.update=original;
  assert.match(await command("operateSearchlight",a,args),/is lit for attackers/);
  assert.equal(visibilityOf(await command("attack",c,{itemId:gunC.id,person:r.id,targetUuid:target.uuid})),0);
});

test("an unrelated field a hook adds still counts as recorded and the light applies",async()=>{
  const {p,a,target,lamp,gunA}=await trio();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  lamp.update=async update=>{await original(update);lamp.system.searchlightState.note="logged by a module";return lamp;};
  assert.match(await command("operateSearchlight",a,args),/is lit for attackers/);
  assert.equal(visibilityOf(await command("attack",a,{itemId:gunA.id,person:p.id,targetUuid:target.uuid,side:"front"})),0);
  await assert.rejects(command("operateSearchlight",a,args),/already been used this turn/);
});

test("a different valid saved record is reported as the outcome that applies",async()=>{
  const {p,a,b,target,lamp,gunA}=await trio();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  lamp.update=async update=>{await original(update);lamp.system.searchlightState=searchlightRecord({attempt:searchlightAttempt({mode:"track",dice:2,night:true}),turn:`${saved.id}:1`,operatorId:p.id,targetActorUuid:b.uuid,targetName:b.name});return lamp;};
  assert.match(await command("operateSearchlight",a,args),/differs from this roll and applies instead: no effect on Dark car/);
  assert.equal(visibilityOf(await command("attack",a,{itemId:gunA.id,person:p.id,targetUuid:target.uuid,side:"front"})),-3);
  await assert.rejects(command("operateSearchlight",a,args),/already been used this turn/);
});

test("a throw after saving is confirmed by re-reading; a refused write is not recorded",async()=>{
  const {p,a,target,lamp}=await duel();
  const original=lamp.update.bind(lamp),args={itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid};
  lamp.update=async()=>{throw new Error("database refused");};
  // The GM's error notice gets the reason; the chat card does not (issue #190).
  await assert.rejects(command("operateSearchlight",a,args),error=>/update failed \(database refused\)/.test(error.message)&&/update failed \(the GM has the reason\)/.test(error.publicMessage)&&!/database refused/.test(error.publicMessage));
  lamp.update=async update=>{await original(update);throw new Error("render hook failed");};
  const gm=gmNotices(),report=await command("operateSearchlight",a,args);
  assert.match(report,/error after saving \(the GM has the reason\); the saved record matches/);
  assert.doesNotMatch(report,/render hook failed/);assert.ok(gm.some(text=>/render hook failed/.test(text)),gm.join("\n"));
  assert.equal(lamp.system.searchlightState.tracked,true);
});

test("blinded occupants take -10 with hand weapons, but their fixed automatic fire is exempt",async()=>{
  const {p,q,a,b,target,lamp,gunB,source}=await duel();
  await command("end");await command("setupPersonal",q,{preset:"heavyPistol"});const pistol=q.items.at(-1);
  gunB.system.automatic=true;gunB.system.mount="right";target.rotation=90;canvas.scene=scene;await command("start");
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:target.uuid});
  // Night -3 plus blinded -10 for the driver's own hand weapon.
  assert.equal(visibilityOf(await command("personalAttack",q,{itemId:pistol.id,targetUuid:source.uuid,firingSide:"right",modifier:10})),-13);
  // At the end of phase 5 the fixed automatic gun fires on its own: night applies, blinding does not.
  for(let i=0;i<4;i++)await command("next");
  const report=await command("next");
  assert.match(report,/Dark car, Test gun → Lamp car[^;]*;[^]*?"visibility":-3/);
});
test("automatic fire under a blinding searchlight keeps its number, even with a gunner also blind from a flash",async()=>{
  const {p,q,a,target,lamp,gunB}=await duel();
  await command("end");gunB.system.automatic=true;gunB.system.mount="right";target.rotation=90;canvas.scene=scene;await command("start");
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:target.uuid});
  q.system.personalEffects={unconscious:0,stunned:0,blind:50,gasSevere:0,gasMild:0};
  for(let i=0;i<4;i++)await command("next");
  // Night -3 only: automatic fire ignores both kinds of blindness, as before.
  assert.match(await command("next"),/Dark car, Test gun → Lamp car[^;]*;[^]*?"visibility":-3/);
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
  const front=b.system.armor.front.value;assert.equal(b.system.handling,3);
  const resolved=await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.armor.front.value,front);
  // Three points of enemy fire is a D1 hazard to the vehicle (p. 15), even though only the light took it.
  assert.equal(b.system.handling,2);assert.match(resolved,/took 3 of 3 damage/);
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

test("a cancelled or failed damage write to a light keeps the hit pending; one that saved is not applied twice",async()=>{
  const p=driver("Shooter"),q=driver("Lamp driver"),a=vehicle("Gun car",p),b=vehicle("Lamp car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,0,0,180);const weapon=await gun(a);
  await command("preset",b,{preset:"armoredSearchlight"});const lamp=b.items.at(-1);await command("start");
  await command("attack",a,{itemId:weapon.id,targetUuid:target.uuid,person:p.id,targetType:"searchlight",side:"front",modifier:10});
  // The light's DP is saved through its vehicle's update, with the hit's marker.
  const original=b.update.bind(b);
  b.update=async()=>undefined;
  await assert.rejects(command("next"),/Armored searchlight damage was cancelled before it saved.*The hit stays pending/);
  // No hazard is applied for damage that was not recorded.
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);assert.equal(saved.phase,1);
  b.update=async()=>{throw new Error("database refused");};
  await assert.rejects(command("next"),/database refused/);assert.equal(saved.pending.length,1);assert.equal(lamp.system.durability.value,5);
  b.update=async update=>{await original(update);throw new Error("render hook failed");};
  await assert.rejects(command("next"),/render hook failed/);assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,1);
  b.update=original;
  assert.match(await command("next"),/damage was already recorded \(DP 2\)/);
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.handling,2,"the hazard applies once");assert.equal(saved.pending.length,0);assert.equal(saved.phase,2);
});

test("headings approach only when they differ by more than 90° the short way round",()=>{
  for(const [first,second,expected]of [[0,10,false],[0,350,false],[10,0,false],[350,0,false],[0,90,false],[0,270,false],[0,91,true],[0,269,true],[0,180,true],[350,170,true],[10,190,true],[-10,10,false],[720,10,false]])
    assert.equal(headingsApproaching(first,second),expected,`${first} vs ${second}`);
});

// Side-by-side cars at equal speed: with mirrored small heading differences the
// effective target speed is the difference (0), never the full target speed.
for(const heading of [10,350])test(`mirrored heading ${heading}° gives the same speed modifier for the light and for vehicle fire`,async()=>{
  const p=driver("Spotter"),q=driver("Target driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);game.actors.push(p,q,a,b);
  token(a,0,400,0);const target=token(b,400,400,heading);const weapon=await gun(a);weapon.system.mount="right";
  await command("preset",a,{preset:"searchlight"});const lamp=a.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");
  a.system.speed=40;b.system.speed=40;await command("skipMovement",a);await command("skipMovement",b);
  const light=await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid});
  assert.match(light,/"speed":0/);
  assert.match(await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"left"}),/"speed":0/);
});

test("a bootlegger or sideways-stop aiming lock blocks the light until the vehicle stops, before any roll",async()=>{
  const {p,a,target,lamp}=await duel();
  a.system.speed=20;await command("skipMovement",a);a.system.turnState.specialAimBlocked=true;
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/maneuver prevents aimed use until the vehicle stops/);
  assert.deepEqual(formulas,[]);assert.deepEqual(lamp.system.searchlightState??{},{});
  a.system.speed=0;
  assert.match(await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/is lit for attackers/);
});

test("an operator who cannot act is refused before any roll",async()=>{
  const {p,a,target,lamp}=await duel();
  p.system.personalEffects={unconscious:3};
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  await assert.rejects(command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid}),/cannot act|cannot operate/);
  assert.deepEqual(formulas,[]);assert.deepEqual(lamp.system.searchlightState??{},{});
});

test("records outside a 2-12 roll or without a target are invalid, and the sheet status uses the same rule",()=>{
  const make=(attempt,target="Actor.b")=>searchlightRecord({attempt,turn:"e:1",operatorId:"p",targetActorUuid:target,targetName:"B"});
  const good=make(searchlightAttempt({mode:"track",dice:8,night:true}));
  assert.equal(validSearchlightRecord(good,"e:1"),true);
  for(const dice of [1,13])assert.equal(validSearchlightRecord(make({mode:"track",dice,total:dice,required:3,tracked:dice>=3,blinded:false}),"e:1"),false,String(dice));
  assert.equal(validSearchlightRecord({...good,targetActorUuid:""},"e:1"),false);
  assert.equal(searchlightStatus(good,{active:true,turn:"e:1"}),"lit B (this turn)");
  assert.equal(searchlightStatus({...good,targetName:"B",dice:9},{active:true,turn:"e:1"}),"lit B (not recorded)");
  assert.equal(searchlightStatus(good,{active:true,turn:"e:2"}),"lit B (lapsed)");
  assert.equal(searchlightStatus(good,{active:false,turn:"e:1"}),"lit B (lapsed)");
  assert.equal(searchlightStatus({},{active:true,turn:"e:1"}),"");
});
