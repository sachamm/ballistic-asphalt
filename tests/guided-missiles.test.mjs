// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 77 and 90: the guided missiles, the radar jammer and the radar detector
// (#27 step 10). Numbers were read from the page images. The fixture's dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {MISSILE_SOURCE,JAMMER_SOURCE,MISSILE_SPEED,MISSILE_PHASES,closePenalty,missileModifiers,missileStep,missileSpent,firerMoved,guidedMissile,jammerBlocks,jammerRefusal,jammerRecordOn,jammerFitted,detectorFitted} from "../module/rules/guided-missiles.mjs";
import {settleJammer,jammerOn} from "../module/services/radar-jammer.mjs";
import {radarBearing,jammerTick} from "../module/rules/guided-missiles.mjs";
import {vehicleSensors} from "../module/rules/vehicle-sensors.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {dependentDestructions} from "../module/rules/equipment.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {gunnerWeapon} from "../module/rules/computer-gunner.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);

test("the missiles, the jammer and the detector as printed",()=>{
  assert.deepEqual([MISSILE_SOURCE,JAMMER_SOURCE],[{publication:BOOK,page:77},{publication:BOOK,page:90}]);
  const row=key=>{const {toHit,damage,cost,weight,spaces,durability,ammunition,burst,missileGuidance}=PRESETS[key].system;return [toHit,damage,cost,weight,spaces,durability.max,ammunition.max,burst,missileGuidance,PRESETS[key].flags["ballistic-asphalt"].source.page];};
  assert.deepEqual(row("radarMissile"),[7,"3d6",3000,100,1,1,1,true,"radar",77]);
  assert.deepEqual(row("wireMissile"),[6,"3d6",2000,100,1,2,1,true,"wire",77]);
  const part=key=>{const {kind,cost,weight,spaces,requiresPlant}=PRESETS[key].system;return [kind,cost,weight,spaces,requiresPlant,PRESETS[key].flags["ballistic-asphalt"].source.page];};
  assert.deepEqual(part("radarJammer"),["radarJammer",3000,0,0,true,90]);
  assert.deepEqual(part("radarDetector"),["radarDetector",300,0,0,true,90]);
  assert.deepEqual([MISSILE_SPEED,MISSILE_PHASES],[4,25]);
  // The 2-inch burst radius is on the weapon list, p. 34.
  for(const key of ["radarMissile","wireMissile"]){assert.equal(burstSpecification(PRESETS[key].system).radius,2);assert.equal(PRESETS[key].flags["ballistic-asphalt"].supplementalSources[0].page,34);}
  // A computer gunner is not joined to a guided missile.
  assert.equal(gunnerWeapon({type:"weapon",system:{...structuredClone(PRESETS.radarMissile.system),location:"equipment"}}),false);
  assert.deepEqual(equipmentGateFor("radarJammer").readyActions,["switchJammer"]);
  assert.deepEqual(equipmentGateFor("radarDetector").readyActions,["passive"]);
  assert.deepEqual([guidedMissile(PRESETS.radarMissile.system),guidedMissile(PRESETS.wireMissile.system),guidedMissile(PRESETS.rocket.system)],["radar","wire",null]);
});

test("a missile's roll: the firing distance counts, not the range; radar ignores sight and skill, wire keeps them",()=>{
  assert.deepEqual([24,30,23.9,20.1,20,4,3.9,0].map(closePenalty),[0,0,0,0,-1,-5,-5,-6]);
  const shot={range:-2,stationaryFirer:1,stationaryTarget:1,speed:-1,skill:2,computer:1,maneuver:-3,sustained:1,location:0,size:0,visibility:-3,other:0};
  assert.deepEqual(missileModifiers(shot,{kind:"radar",penalty:-2,bonus:3}),{stationaryTarget:1,speed:-1,location:0,size:0,visibility:0,other:0,closeRange:-2});
  assert.deepEqual(missileModifiers(shot,{kind:"wire",penalty:0,bonus:3}),{stationaryTarget:1,speed:-1,location:0,size:0,visibility:-3,other:0,closeRange:0,guidance:3});
  assert.throws(()=>missileModifiers(shot,{kind:"laser"}),/guidance/);
});

test("a missile's flight: 4 inches a phase, arriving within one phase's flight, for 25 phases",()=>{
  assert.deepEqual(missileStep({x:0,y:0},{x:0,y:10}),{arrived:false,distance:10,x:0,y:4});
  assert.deepEqual(missileStep({x:0,y:6},{x:0,y:10}),{arrived:true,distance:4,x:0,y:6});
  const diagonal=missileStep({x:0,y:0},{x:30,y:40});
  assert.deepEqual([diagonal.x,diagonal.y].map(value=>Number(value.toFixed(6))),[2.4,3.2]);
  assert.deepEqual([0,24,25,26].map(missileSpent),[false,false,true,true]);
  const then={x:1,y:2,rotation:90};
  assert.deepEqual([firerMoved(then,{x:1,y:2,rotation:90}),firerMoved(then,{x:1,y:2,rotation:450}),firerMoved(then,{x:1.5,y:2,rotation:90}),firerMoved(then,{x:1,y:2,rotation:105}),firerMoved(null,then)],[false,false,true,true,true]);
});

test("the jammer blocks on 1 to 4, and switches only when fitted and not already that way",()=>{
  assert.deepEqual([1,4,5,6].map(jammerBlocks),[true,true,false,false]);
  assert.match(jammerRefusal({fitted:false,on:false,wanted:true}),/no working radar jammer/);
  assert.match(jammerRefusal({fitted:true,on:true,wanted:true}),/already on/);
  assert.equal(jammerRefusal({fitted:true,on:false,wanted:true}),"");
  assert.deepEqual([jammerRecordOn({encounter:"e",on:true},"e"),jammerRecordOn({encounter:"e",on:true},"f"),jammerRecordOn(null,"e")],[true,false,false]);
  const part=(kind,extra={})=>({type:"component",system:{kind,location:"equipment",durability:{value:1,max:1},...extra}});
  assert.deepEqual([jammerFitted([part("radarJammer")]),jammerFitted([part("radarJammer",{location:"cargo"})]),jammerFitted([part("radarJammer",{durability:{value:0,max:1}})]),detectorFitted([part("radarDetector")])],[true,false,false,true]);
  // Both are lost with the power unit.
  const lost=[{id:"p",system:{kind:"plant",location:"equipment",durability:{value:0,max:5}}},{id:"j",system:structuredClone(PRESETS.radarJammer.system)},{id:"d",system:structuredClone(PRESETS.radarDetector.system)}];
  assert.deepEqual(dependentDestructions(lost).sort(),["d","j"]);
  // Its own radar does not work while the jammer is on.
  const plant={type:"component",system:{kind:"powerPlant",location:"equipment",durability:{value:5,max:5}}},radar=part("radar");
  assert.equal(vehicleSensors([plant,radar],{jamming:true}).radar,false);
});

// A shooter at the bottom of the scene and a target `inches` straight ahead of it, each with one crew member.
async function field(preset,inches,{targetParts=[],ownParts=[]}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,3000-inches*100,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);weapon.system.mount="front";
  for(const part of ownParts)await command("preset",a,{preset:part});
  for(const part of targetParts)await command("preset",b,{preset:part});
  await command("build",a);await command("build",b);
  await command("start");
  const fire=()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"});
  return {p,q,a,b,weapon,source,target,fire};
}

test("in play a radar-guided missile is not rolled for at firing; it flies 4 inches a phase and is rolled for on arrival",async()=>{
  const f=await field("radarMissile",25);
  f.p.system.gunnery=3;f.weapon.system.toHit=6;
  const away=String(await f.fire());
  assert.match(away,/the missile is away/);assert.doesNotMatch(away,/2d6/);
  assert.equal(f.weapon.system.ammunition.value,0);
  assert.equal(encounter().missiles.length,1);
  assert.deepEqual([encounter().missiles[0].kind,encounter().missiles[0].penalty,encounter().missiles[0].bonus,encounter().missiles[0].radius,encounter().pending.length],["radar",0,0,2,0]);
  await assert.rejects(f.fire(),/already|empty/);
  // 25 inches: six phases of flight, then it is within one phase's flight.
  let report="";
  for(let i=0;i<6;i++){report=String(await phases(1));assert.match(report,/flies on/);}
  assert.equal(encounter().missiles[0].flown,6);
  // From the middle of the firer's front, at 30, toward the target's center, at 5.5.
  assert.equal(Number(encounter().missiles[0].pose.y.toFixed(3)),6);
  report=String(await phases(1));
  assert.match(report,/reaches Target/);
  // Dice 6, a stationary target +1, a car from the rear -1, no range, no skill, no computer: 6 against the 6 set above.
  assert.deepEqual(modifiers(report),{stationaryTarget:1,speed:0,location:0,size:-1,visibility:0,other:0,closeRange:0});
  assert.match(report,/total 6 vs 6: hit/);
  const credited=encounter().fight.now;
  assert.deepEqual(credited.vehicles.find(entry=>entry.key===f.b.uuid).foe??credited.origins[0],{vehicle:f.a.uuid,person:f.p.uuid,skill:"gunnery",hand:false,...(credited.origins.length?{}:{aboard:[f.q.uuid]})},"the launcher is credited (issue #590)");
  assert.equal(encounter().missiles.length,0);
  assert.equal(f.weapon.system.ammunition.value,0,"nothing more is spent on arrival");
});

for(const kind of ["radarMissile","wireMissile"])test(`a ${kind} arrival resolves without writing the launcher again`,async()=>{
  const f=await field(kind,10);
  f.weapon.system.toHit=2;
  await f.fire();
  assert.equal(f.weapon.system.ammunition.value,0);
  const update=f.a.update;
  let attempts=0;
  f.a.update=async function(patch,...args){
    // Foundry 14.371 returns undefined for an update that changes nothing.
    if(patch.items?.some(item=>item._id===f.weapon.id)){attempts++;return undefined;}
    return update.call(this,patch,...args);
  };
  const before=f.b.system.armor.rear.value;
  const report=String(await phases(3));
  assert.equal(attempts,0);
  assert.match(report,/reaches Target.*: hit/);
  assert.ok(f.b.system.armor.rear.value<before);
  assert.equal(encounter().missiles.length,0);
});

test("in play a near target costs the roll one for each full 4 inches short of 24, and a miss bursts on the ground",async()=>{
  const f=await field("radarMissile",10);
  assert.match(String(await f.fire()),/-3 for a target this near/);
  assert.match(String(await phases(1)),/flies on: 5\.5 inches/);
  assert.match(String(await phases(1)),/flies on: 1\.5 inches/);
  const report=String(await phases(1));
  assert.equal(modifiers(report).closeRange,-3);
  assert.match(report,/total 3 vs 7: miss/);assert.match(report,/hits the ground and bursts/);
  assert.equal(encounter().missiles.length,0);
});

test("in play a wire-guided missile has its firer's skill, and is lost when the firer moves",async()=>{
  const f=await field("wireMissile",25);
  f.p.system.gunnery=2;
  await f.fire();
  assert.equal(encounter().missiles[0].bonus,2);
  await phases(1);
  f.source.x+=50;
  const report=String(await phases(1));
  assert.match(report,/its firer moved; it comes down at \(4\.25, 26\) and bursts/);
  assert.equal(encounter().missiles.length,0);
});

test("in play a jammer on the target has its die when a radar-guided missile is fired, and a detector sounds",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer","radarDetector"]});
  assert.match(String(await f.fire()),/the missile is away\..*radar detector sounds: a missile's homing radar, 24\.5 inches away, bearing 180 degrees clockwise from north/);
  assert.doesNotMatch(String(await phases(5)),/jammer/);
  // The target's crew switches the jammer on: a firing action.
  await assert.rejects(command("switchJammer",f.b,{person:f.q.id,on:false}),/already off/);
  assert.match(String(await command("switchJammer",f.b,{person:f.q.id,on:true})),/switches the radar jammer on \(firing action\)/);
  await assert.rejects(command("switchJammer",f.b,{person:f.q.id,on:false}),/already used/);
  assert.equal(f.b.system.turnState.jammer.on,true);
  await phases(5);
  assert.match(String(await command("switchJammer",f.b,{person:f.q.id,on:false})),/switches the radar jammer off/);
  assert.equal(f.b.system.turnState.jammer,null);
});

test("in play a vehicle with its own jammer on fires no radar-guided missile, and its detector is silent",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer","radarDetector"],ownParts:["radarJammer"]});
  f.a.system.turnState={...(f.a.system.turnState??{}),jammer:{encounter:encounter().id,on:true}};
  await assert.rejects(f.fire(),/radar jammer is on/);
  assert.equal(f.weapon.system.ammunition.value,1);
  f.a.system.turnState.jammer=null;
  // The target's jammer is on and its die would block; a detector behind a working jammer hears nothing either way.
  f.b.system.turnState={...(f.b.system.turnState??{}),jammer:{encounter:encounter().id,on:true}};
  assert.doesNotMatch(String(await f.fire()),/radar detector sounds/);
});

test("in play a jammed radar-guided missile stays on its launcher and the firing action is used; a jamming vehicle fires none",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer"]});
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  // The fixture's die shows 3: blocked.
  const report=String(await f.fire());
  assert.match(report,/radar jammer: 1d6 3, the missile's radar finds nothing\. It is not fired; the firing action is used/);
  assert.equal(f.weapon.system.ammunition.value,1);
  assert.equal((encounter().missiles??[]).length,0);
  await assert.rejects(f.fire(),/already/);
});

test("the detector measures clockwise from north and has no bearing at its own position",()=>{
  const from={x:3,y:5};
  assert.deepEqual([{x:3,y:4},{x:4,y:5},{x:2,y:5},from].map(to=>radarBearing(from,to)),[0,90,270,null]);
});

test("a minute of active phases costs one unit even across pauses and phase retries",async()=>{
  let meter;
  for(let i=0;i<299;i++){
    const state={id:"fight",turn:1+Math.floor(i/5),phase:i%5+1};
    const tick=jammerTick(meter,state);
    assert.equal(tick.cost,0);
    meter=tick.meter;
    assert.equal(jammerTick(meter,state),null);
  }
  assert.equal(jammerTick(meter,{id:"other",turn:1,phase:1}).meter.phases,1);
  const f=await field("radarMissile",25,{targetParts:["radarJammer"]});
  const toggle=on=>command("switchJammer",f.b,{person:f.q.id,on});
  await toggle(true);
  await phases(5);
  await toggle(false);
  await phases(5);
  assert.equal(f.b.system.turnState.jammerUse.phases,5);
  await toggle(true);
  f.b.system.turnState.jammerUse.phases=meter.phases;
  f.b.system.power.value=2;
  f.b.system.powerCredit=0.5;
  const state=encounter();
  assert.match(String(await phases(1)),/jammer used one power unit/);
  assert.deepEqual(await settleJammer(f.b,state),[]);
  assert.deepEqual([f.b.system.power.value,f.b.system.powerCredit,f.b.system.turnState.jammerUse.phases],[1,0.5,0]);
  f.b.system.turnState.jammerUse.phases=299;
  assert.match(String(await phases(1)),/jammer shut down/);
  assert.equal(f.b.system.power.value,0);
  assert.equal(f.b.system.turnState.jammer,null);
});

test("an unpowered jammer cannot take a firing action or block radar",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer"]});
  const start=()=>command("switchJammer",f.b,{person:f.q.id,on:true});
  f.b.system.power.value=0;
  await assert.rejects(start(),/needs power/);
  f.b.system.power.value=0.5;
  await assert.rejects(start(),/needs power/);
  f.b.system.power.value=10;
  const plant=f.b.items.contents.find(item=>item.system.kind==="plant");
  plant.system.gas={engine:"gas200"};
  await assert.rejects(start(),/laser battery/);
  await f.b.createEmbeddedDocuments("Item",[{name:"Battery",type:"component",system:{kind:"laserBattery",location:"equipment",durability:{value:1,max:1}}}]);
  await start();
  assert.equal(jammerOn(f.b,encounter()),true);
  f.b.items.at(-1).system.durability.value=0;
  assert.equal(jammerOn(f.b,encounter()),false);
  assert.match(String(await f.fire()),/the missile is away/);
});

test("a refused meter update calls for manual correction without replaying phase effects",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer"]});
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  const update=f.b.update;
  f.b.update=async function(patch,...args){
    if(patch["system.turnState.jammerUse"])return null;
    return update.call(this,patch,...args);
  };
  assert.match(String(await phases(1)),/check jammer use with the GM/);
  assert.equal(encounter().phase,2);
  f.b.items.contents.find(item=>item.system.kind==="radarJammer").system.durability.value=0;
  assert.match(String(await phases(1)),/device is out of service/);
});

test("a cancelled jammer debit leaves the minute available to retry",async()=>{
  const f=await field("radarMissile",25,{targetParts:["radarJammer"]});
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  const state=encounter(),before=f.b.system.power.value,update=f.b.update;
  f.b.system.turnState.jammerUse={encounter:state.id,through:-1,phases:299};
  f.b.update=async()=>null;
  await assert.rejects(settleJammer(f.b,state),/not confirmed saved/);
  f.b.update=update;
  await settleJammer(f.b,state);
  await settleJammer(f.b,state);
  assert.equal(f.b.system.power.value,before-1);
});

test("in play a wire-guided missile is not stopped by a jammer",async()=>{
  const f=await field("wireMissile",25,{targetParts:["radarJammer"]});
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  const report=String(await f.fire());
  assert.match(report,/the missile is away/);assert.doesNotMatch(report,/jammer/);
});

test("in play a guided missile is fired at a vehicle's body only",async()=>{
  const f=await field("radarMissile",25);
  await assert.rejects(command("attack",f.a,{itemId:f.weapon.id,tokenUuid:f.source.uuid,targetUuid:f.target.uuid,person:f.p.id,side:"rear",targetType:"tire",tire:0}),/not at a part of it/);
  assert.equal(f.weapon.system.ammunition.value,1);
});
