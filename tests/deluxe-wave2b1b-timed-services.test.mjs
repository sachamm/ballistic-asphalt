// SPDX-License-Identifier: GPL-3.0-only
// Focused tests for Deluxe 1985 Wave 2B-1b (#875): 10-phase service timing and Deluxe ruleset dispatch.
import test from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,gm,owner,scene} from "./support/gameplay-fixture.mjs";
import {DELUXE_RULESET,CLASSIC_RULESET} from "../module/rules/ruleset.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {takeMagazineFromBox} from "../module/services/ammo-box.mjs";
import {moveConvertible} from "../module/services/convertible-top.mjs";
import {operateSunroof} from "../module/services/sunroof.mjs";
import {boardingAction,finishIgnition} from "../module/services/boarding.mjs";
import {afflictionUpdate,personalEffectAction} from "../module/services/personal-effects.mjs";
import {beginPersonalReload} from "../module/services/personal-reload.mjs";
import {settleJammer} from "../module/services/radar-jammer.mjs";
import {rollRamConcussion} from "../module/services/ram-concussion.mjs";
import {tearGasExposures} from "../module/services/tear-gas.mjs";
import {interceptWindShell} from "../module/services/wind-shell.mjs";
import {planFallStart,planFallImpact} from "../module/services/falls.mjs";
import {planJumpTakeoff} from "../module/services/jumping.mjs";
import {boardMovingVehicle} from "../module/services/moving-boarding.mjs";
import {vehicleSkillChoice,skillVehicleOptions} from "../module/services/vehicle-skill.mjs";
import {advanceNeedleDrugs,applyNeedleHit,clearEncounterNeedleDrugs} from "../module/services/cfh-personal-weapons.mjs";
import {controlsAvailable} from "../module/rules/personal-effects.mjs";
import {fireGyroslugger} from "../module/services/gyrosluggers.mjs";

const enc=(ruleset,{id="enc-1",turn=1,phase=1,participants=[]}={})=>({active:true,id,turn,phase,movementStarted:false,pending:[],participants,rules:{ruleset}});
function poseOf(tok) {
  const scale=scene.grid.size*15/scene.grid.distance,length=(tok.height*scene.grid.distance)/15,width=(tok.width*scene.grid.distance)/15;
  return {scale,length,width,pose:{x:tok.x/scale+width/2,y:tok.y/scale+length/2,rotation:tok.rotation??0}};
}

test("ammo-box: takeMagazineFromBox schedules 10 phases in Deluxe vs 5 in Classic",async()=>{
  for(const [ruleset,delta] of [[DELUXE_RULESET,10],[CLASSIC_RULESET,5]]) {
    resetGameplay({ruleset});
    const person=driver("Test Driver"),car=vehicle("Van",person);
    person.system.onFoot=false;person.system.seatedVehicle=car.uuid;game.actors.push(person,car);
    await car.createEmbeddedDocuments("Item",[{name:"Ammo Box",type:"component",system:{kind:"ammoBox",location:"internal",durability:{value:1,max:1},ammoStore:{box:true,mode:"hand",weapon:"",rounds:[],magazines:[{profile:"heavyPistol",clipType:"standard",count:1}]},cost:50,weight:10}}]);
    const box=car.items.contents.find(i=>i.system.kind==="ammoBox"),state=enc(ruleset,{turn:2,phase:3,participants:[car.uuid,person.uuid]});
    const report=await takeMagazineFromBox(person,{phase:`${state.id}:2:3`,vehicleUuid:car.uuid,itemId:box.id,profile:"heavyPistol",clipType:"standard"},state,owner,{assertMovementComplete:async()=>{}});
    assert.equal(person.system.personalOperation.at,phaseStamp(state,ruleset)+delta);
    assert.match(report,delta===10?/in 10 phases/:/in five phases/);
  }
});

test("convertible-top: moveConvertible schedules 10 phases in Deluxe vs 5 in Classic",async()=>{
  for(const [ruleset,delta] of [[DELUXE_RULESET,10],[CLASSIC_RULESET,5]]) {
    resetGameplay({ruleset});
    const person=driver("Ace"),car=vehicle("Roadster",person);
    car.system.armor.top={value:0,max:0,metal:0,metalMax:0};
    await car.createEmbeddedDocuments("Item",[{name:"Convertible Top",type:"component",system:{kind:"convertibleTop",location:"body",durability:{value:1,max:1},topMove:{}}}]);
    const state=enc(ruleset,{turn:2,phase:4,participants:[car.uuid]});
    await moveConvertible(car,{down:true},state,person);
    assert.equal(car.items.contents.find(i=>i.system.kind==="convertibleTop").system.topMove.due,phaseStamp(state,ruleset)+delta);
  }
});

test("sunroof: operateSunroof schedules due using 10-phase stamp in Deluxe",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Spotter"),car=vehicle("Sedan",person);
  await car.createEmbeddedDocuments("Item",[{name:"Sunroof",type:"component",system:{kind:"sunroof",mount:"top",location:"body",durability:{value:1,max:1},sunroofMove:{}}}]);
  await operateSunroof(car,{operation:"open"},enc(DELUXE_RULESET,{turn:2,phase:3,participants:[car.uuid]}),person,[person]);
  assert.equal(car.items.contents.find(i=>i.system.kind==="sunroof").system.sunroofMove.due,13);
});

test("boarding: door and ignition scale to 10-phase clock in Deluxe",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Driver"),car=vehicle("Test Car",person);
  person.system.onFoot=false;car.system.speed=0;car.system.ignition={running:false,operation:{}};car.system.power={value:100,max:200};
  await car.createEmbeddedDocuments("Item",[{name:"Medium Plant",type:"component",system:{kind:"plant",location:"internal",durability:{value:10,max:10}}}]);
  const carTok=token(car,200,200,0),state=enc(DELUXE_RULESET,{turn:1,phase:2,participants:[car.uuid]});
  const helpers={tokenPose:poseOf,saveEncounter:async()=>{},answerIntrusion:async()=>"",occupants:()=>[person]};
  const startMsg=await boardingAction(person,"startVehicle",{phase:`${state.id}:1:2`,targetUuid:carTok.uuid,side:"left"},state,owner,helpers);
  assert.equal(car.system.ignition.operation.at,31);assert.match(startMsg,/30 phases/);
  assert.equal(await finishIgnition(car,{...state,turn:2,phase:10}),"");
  assert.match(await finishIgnition(car,{...state,turn:4,phase:2}),/power unit running/);
  const doorMsg=await boardingAction(person,"door",{phase:`${state.id}:1:2`,targetUuid:carTok.uuid,side:"left",open:true},state,owner,helpers);
  assert.equal(person.system.boarding.at,11);assert.match(doorMsg,/10 phases/);
});

test("personal-effects: Deluxe uses tenth-second elapse steps and 10-phase formatting",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Ped");
  person.system.personalEffects={unconscious:0,stunned:20,blind:0,gasSevere:0,gasMild:0};
  assert.match(afflictionUpdate(person,{stunned:20},{cause:"test",ruleset:DELUXE_RULESET}).report,/2 seconds/);
  const inactive={active:false,id:"",turn:1,phase:1,rules:{ruleset:DELUXE_RULESET}};
  assert.match(await personalEffectAction(person,"elapsePersonalEffects",{seconds:0.1},inactive,gm,async()=>({total:3,dice:[3]})),/0\.1 seconds recorded/);
  assert.equal(person.system.personalEffects.stunned,19);
  const active=enc(DELUXE_RULESET,{turn:1,phase:1,participants:[person.uuid]});
  await personalEffectAction(person,"personalEffect",{phase:`${active.id}:1:1`,kind:"concussion",cover:"open"},active,gm,async()=>({total:4,dice:[4]}));
  assert.equal(person.system.personalEffects.stunned,1300);
});

test("personal-reload: Deluxe 10-phase reload duration and stunned controlsAvailable",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Gunner");person.system.onFoot=true;
  person.system.personalEffects={unconscious:0,stunned:10,blind:0,gasSevere:0,gasMild:0};
  await person.createEmbeddedDocuments("Item",[
    {name:"Pistol",type:"weapon",system:{personal:true,kind:"personalWeapon",personalProfile:"heavyPistol",durability:{value:1,max:1},ammunition:{value:0,max:8},clipType:"standard",ge:1}},
    {name:"Pistol Clip",type:"component",system:{personal:true,kind:"personalClip",personalProfile:"heavyPistol",durability:{value:1,max:1},ammunition:{value:8,max:8},clipType:"standard",ge:1}}
  ]);
  const [weapon,clip]=person.items.contents,state=enc(DELUXE_RULESET,{turn:1,phase:2,participants:[person.uuid]});
  const report=await beginPersonalReload(person,{phase:`${state.id}:1:2`,itemId:weapon.id,clipId:clip.id},state,owner,{assertMovementComplete:async()=>{},tokenPose:poseOf});
  assert.equal(person.system.personalOperation.at,11);assert.match(report,/completes in 10 phases/);
});

test("radar-jammer: settleJammer uses 10-phase stamp and 600-phase minute in Deluxe",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const car=vehicle("JammerCar",driver("EW"));car.system.power={value:50,max:200};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"internal",durability:{value:10,max:10}}},{name:"Radar Jammer",type:"component",system:{kind:"radarJammer",location:"internal",durability:{value:2,max:2}}}]);
  const state=enc(DELUXE_RULESET,{turn:2,phase:3,participants:[car.uuid]});
  car.system.turnState.jammer={encounter:state.id,on:true};car.system.turnState.jammerUse={encounter:state.id,through:11,phases:599};
  const reports=await settleJammer(car,state);
  assert.equal(car.system.turnState.jammerUse.through,12);assert.equal(car.system.turnState.jammerUse.phases,0);assert.equal(car.system.power.value,49);
  assert.match(reports[0],/one power unit/);
});

test("ram-concussion: rollRamConcussion computes 10-phase remaining-turn stun in Deluxe",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const origGet=game.settings.get;game.settings.get=(scope,key)=>(key==="ramConcussion"?true:origGet(scope,key));
  const person=driver("Rammer"),car=vehicle("RamCar",person),state=enc(DELUXE_RULESET,{turn:1,phase:2,participants:[car.uuid]});
  const out=await rollRamConcussion({vehicle:car,people:[person],driverId:person.id,sidecarRider:null,change:40,phase:2,roll:async()=>({total:3,dice:[1,2]}),state});
  assert.equal(out.entries[0].phases,9);
});

test("tear-gas: tearGasExposures uses 10-phase stamp for insideGas expiration in Deluxe",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Passenger"),car=vehicle("GassedCar",person);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;game.actors.push(person,car);token(car,200,200,0);
  const deps={roll:async()=>({total:4,dice:[4]}),tokenPose:poseOf,roadZones:()=>[],scenes:()=>[scene]};
  const s1=enc(DELUXE_RULESET,{turn:2,phase:5,participants:[car.uuid,person.uuid]});s1.insideGas=[{vehicle:car.uuid,expiresPhase:15}];
  assert.equal((await tearGasExposures(s1,deps)).length,1);assert.equal(s1.pending.length,1);
  const s2=enc(DELUXE_RULESET,{turn:2,phase:6,participants:[car.uuid,person.uuid]});s2.insideGas=[{vehicle:car.uuid,expiresPhase:15}];
  assert.equal((await tearGasExposures(s2,deps)).length,0);assert.equal(s2.insideGas,undefined);
});

test("wind-shell: interceptWindShell threads Deluxe ruleset into fireTakes",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const cycle=vehicle("ShellCycle",driver("Rider"));
  Object.assign(cycle.system.design,{body:"cycleHeavy",armorType:"reflective",windShell:"standard",windShellState:{open:false,motion:"",damage:0,lost:false}});
  const res=await interceptWindShell(cycle,{weapon:true,side:"left",amount:1,laser:true,fireModifier:2,burnDuration:1},enc(DELUXE_RULESET,{participants:[cycle.uuid]}),null,{refreshPerformance:async()=>{},encounterCounter:()=>null,tokenPose:poseOf});
  assert.equal(res.absorbed,1);assert.equal(cycle.system.turnState?.fireEffects?.length??0,0);
});

test("falls: planFallStart and planFallImpact use Deluxe 10-phase fall table",()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const car=vehicle("DropCar",driver("Stunt"));car.system.speed=30;
  const startState=enc(DELUXE_RULESET,{participants:[car.uuid]}),record=planFallStart(car,{height:2},startState);
  assert.deepEqual(record.landing,{turn:2,phase:5});car.system.turnState.falling=record;
  assert.throws(()=>planFallImpact(car,{},{...startState,turn:2,phase:5}),/still falling/);
  assert.equal(planFallImpact(car,{},{...startState,turn:2,phase:6}).id,record.id);
});

test("jumping: planJumpTakeoff uses Deluxe 10-phase movement chart for expectedLanding",()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const car=vehicle("RampCar",driver("Jumper"));car.system.speed=60;
  const d=planJumpTakeoff(car,{angle:30},{spent:0},enc(DELUXE_RULESET,{participants:[car.uuid]}));
  const c=planJumpTakeoff(car,{angle:30},{spent:0},enc(CLASSIC_RULESET,{participants:[car.uuid]}));
  assert.equal(d.inches,c.inches);assert.notDeepEqual(d.expectedLanding,c.expectedLanding);
});

test("moving-boarding: Deluxe rooftop 1 sq/turn move succeeds automatically on phase 10",async()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  game.settings.set("ballistic-asphalt","pubCompendium2e1990",true);
  const person=driver("Boarder"),truck=vehicle("Hauler",driver("Trucker"));
  person.system.onFoot=true;truck.system.design.body="pickup";truck.system.speed=20;
  const truckTok=token(truck,200,200,0),footTok=token(person,200,200,0),state=enc(DELUXE_RULESET,{turn:1,phase:10,participants:[truck.uuid,person.uuid]});
  person.system.pedestrian={encounter:state.id,pace:"stationary",prone:false,climb:{encounter:state.id,region:`roof:${truckTok.uuid}`,name:truck.name,height:10,top:10,roof:{vehicle:truckTok.uuid,foot:footTok.uuid,forward:0,right:0,noticed:true,readyAt:0}}};
  const report=await boardMovingVehicle(person,{phase:`${state.id}:1:10`,mode:"moveOnTop",squaresPerTurn:1,dForward:1,dRight:0,tokenUuid:footTok.uuid},state,owner,{tokenFor:async()=>footTok,tokenPose:poseOf,updatePose:async()=>{},roll:async()=>({total:7,dice:[3,4]}),saveEncounter:async()=>{},occupants:()=>[]});
  assert.match(report,/safe \(1 sq\/turn, phase 10\)/);
});

test("vehicle-skill: vehicleSkillChoice and skillVehicleOptions work in Deluxe encounter",()=>{
  resetGameplay({ruleset:DELUXE_RULESET});
  const person=driver("Pilot"),car=vehicle("Test Vehicle",person);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;car.system.handlingClass=3;car.system.turnState.driverPenalty=0;
  game.actors.push(person,car);
  const state=enc(DELUXE_RULESET,{participants:[car.uuid]});
  assert.equal(vehicleSkillChoice(person,"driving",null,state).modifier,1);
  assert.equal(skillVehicleOptions(person,state)[0].modifier,"+1");
});

test("Deluxe needle failure blocks equipment independently of concussion until the next check or cleanup",async()=>{
  const ruleset=DELUXE_RULESET;
  resetGameplay({ruleset});
  const person=driver("Shooter"),state=enc(ruleset,{participants:[person.uuid]});
  person.system.health={value:5,max:5};
  person.system.personalEffects={stunned:30};
  const hit={needleDrug:"soporific"};
  await applyNeedleHit(person,hit,state);
  const check=total=>advanceNeedleDrugs(state,{roll:async()=>({total})});
  assert.match((await check(7))[0],/cannot act this turn/);
  person.system.onFoot=true;
  const [weapon]=await person.createEmbeddedDocuments("Item",[{name:"GS1",type:"weapon",system:{
    personal:true,kind:"personalGyroslugger",personalProfile:"gyroslugger",toHit:8,
    durability:{value:1,max:1},ammunition:{value:1,max:2},rounds:["smoke"],ge:2
  }}]);
  const tok=token(person,200,200,0),placed=[];
  scene.createEmbeddedDocuments=async(_type,docs)=>{placed.push(...docs);return docs;};
  const shot={phase:"enc-1:1:1",itemId:weapon.id,ground:true,preset:true,x:3,y:2,tokenUuid:tok.uuid};
  const deps={tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{},
    roll:async()=>({total:7,dice:[3,4]}),saveEncounter:async()=>{}};
  await assert.rejects(fireGyroslugger(person,shot,state,owner,deps),/cannot act/);
  assert.equal(weapon.system.ammunition.value,1);
  assert.equal(placed.length,0);
  await applyNeedleHit(person,hit,state);
  assert.deepEqual(await check(12),[]);
  assert.equal(controlsAvailable(person.system,{ruleset}),false);
  state.turn++;
  assert.match((await check(12))[0],/may act this turn/);
  assert.equal(controlsAvailable(person.system,{ruleset}),true);
  await applyNeedleHit(person,hit,state);
  assert.deepEqual(await check(7),[]);
  state.turn++;
  await check(7);
  assert.equal(controlsAvailable(person.system,{ruleset}),false);
  await clearEncounterNeedleDrugs([person],state);
  assert.equal(controlsAvailable(person.system,{ruleset}),true);
});

test("gyrosluggers: fireGyroslugger smoke cloud placement sets 600-phase Deluxe vs 300-phase Classic expiry",async()=>{
  for(const [ruleset,duration] of [[DELUXE_RULESET,600],[CLASSIC_RULESET,300]]) {
    resetGameplay({ruleset});
    const person=driver("Shooter");person.system.onFoot=true;
    await person.createEmbeddedDocuments("Item",[{name:"GS1",type:"weapon",system:{personal:true,kind:"personalGyroslugger",personalProfile:"gyroslugger",toHit:8,durability:{value:1,max:1},ammunition:{value:1,max:2},rounds:["smoke"],ge:2}}]);
    const weapon=person.items.contents[0],tok=token(person,200,200,0),state=enc(ruleset,{turn:2,phase:3,participants:[person.uuid]});
    const placed=[];scene.createEmbeddedDocuments=async(_t,docs)=>{placed.push(...docs);return docs;};
    const report=await fireGyroslugger(person,{phase:`${state.id}:2:3`,itemId:weapon.id,ground:true,preset:true,x:3,y:2,tokenUuid:tok.uuid},state,owner,{tokenFor:async()=>tok,tokenPose:poseOf,assertMovementComplete:async()=>{},roll:async()=>({total:7,dice:[3,4]}),saveEncounter:async()=>{}});
    assert.match(report,/smoke cloud placed/);
    assert.equal(placed.length,1);
    assert.equal(placed[0].flags["ballistic-asphalt"].hazard.expiresPhase,phaseStamp(state,ruleset)+duration);
  }
});
