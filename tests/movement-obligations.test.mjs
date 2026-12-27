// SPDX-License-Identifier: GPL-3.0-only
// Unit and behavioral tests for canonical shared movement-obligation projection
// across encounter-readiness, phase-obligations, movePedestrian, walkCycle,
// and encounter-actions (issue #869 Slice 1B).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  HIDDEN_MOVER_NOTICE,
  effectiveParticipantSpeed,
  pedestrianMovedOn,
  projectParticipantMovement,
  projectPhaseObligations
} from "../module/rules/movement-obligations.mjs";
import {nextPhaseBlocker,participantMovementLeft} from "../module/rules/encounter-readiness.mjs";
import {mayHoldMovement,orderSpeed,ownObligationText,phaseObligationLines,phaseObligations} from "../module/rules/phase-obligations.mjs";
import {
  HIDDEN_MOVER_NOTICE as VIEW_HIDDEN_MOVER_NOTICE,
  pedestrianMovedOn as viewPedestrianMovedOn,
  projectParticipantMovement as viewProjectParticipantMovement,
  projectPhaseObligations as viewProjectPhaseObligations
} from "../module/sheets/view-models/encounter-actions.mjs";
import {CYCLE_PUSH_SPEED} from "../module/rules/cycles-trikes.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,scene,saved} from "./support/gameplay-fixture.mjs";

const sendAs=(user,action,actor,payload={})=>execute({action,actorUuid:actor?.uuid,payload:{phase:phaseKey(encounter()),...payload}},user);

function enableCompendium() {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")||get(scope,key);
}

const makeHeliTurnState=(extra={})=>({
  airborne:true,altitude:2,diveSpeed:0,flightPhase:"airborne",warmedUp:true,
  mainRotorDP:5,mainRotorMaxDP:5,tailRotorDP:3,tailRotorMaxDP:3,
  rotorsDamaged:false,rotorsFailed:false,tailRotorLost:false,
  skidDPs:[8,8],pontoonDPs:[0,0],onWater:false,pontoonSinkTurnsLeft:null,
  gearState:"none",gearTurnsLeft:0,bombBayState:"closed",bombBayTurnsLeft:0,
  winchCableDP:10,dustingActive:false,...extra
});

// Pure unit fixtures
const pedRecord=(uuid,name,extra={})=>({
  uuid,name,type:"driver",
  system:{
    onFoot:true,
    health:{value:3,max:3},
    pedestrian:{encounter:"e1",stamp:0,phase:"e1:1:1",spent:0,pace:"run",speed:12.5,...(extra.pedestrian??{})},
    campaign:{skills:extra.skills??[]},
    ...(extra.system??{})
  },
  ...(extra.fields??{})
});

const vehRecord=(uuid,name,speed,extra={})=>({
  uuid,name,type:"vehicle",
  system:{
    speed,
    destroyed:false,
    design:{body:"midsize",...(extra.design??{})},
    turnState:{phase:"e1:1:1",spent:0,...(extra.turnState??{})},
    ...(extra.system??{})
  },
  ...(extra.fields??{})
});

test("pure projection covers weighted pedestrians, portable flamethrowers, powered sleds, pre-resolved fields and advanced pedestrians",()=>{
  const p1={active:true,id:"e1",turn:1,phase:1};
  const p2={active:true,id:"e1",turn:1,phase:2};

  // Weighted pedestrian (-5 mph encumbrance: 12.5 -> 7.5 mph; 7.5*4 = 30 mph schedule [1,0,1,0,1]/4 = [0.25,0,0.25,0,0.25]).
  const weighted=pedRecord("Actor.w1","Loaded",{fields:{pedestrianAllowanceOptions:{weightPenaltyMph:5}}});
  const projW=projectParticipantMovement(weighted,p1);
  assert.deepEqual([projW.speed,projW.allowance,projW.remaining],[7.5,0.25,0.25]);
  assert.equal(projectParticipantMovement(weighted,p2).remaining,0);
  assert.equal(orderSpeed(weighted,p1),7.5);

  // Portable flamethrower (halved: 12.5 -> 5 mph; 5*4 = 20 mph schedule [1,0,1,0,0]/4 = [0.25,0,0.25,0,0]).
  const pft=pedRecord("Actor.pft","Flamer",{fields:{pedestrianAllowanceOptions:{halved:true}}});
  const projPft=projectParticipantMovement(pft,p1);
  assert.deepEqual([projPft.speed,projPft.allowance,projPft.remaining],[5,0.25,0.25]);
  assert.equal(projectParticipantMovement(pft,p2).remaining,0);

  // Powered sled (towing at 15 mph -> [1,0,0.5,0,0] / 4 = [0.25,0,0.125...] wait: 15*4=60 -> [2,1,1,1,1]/4 = [0.5,0.25,0.25,0.25,0.25]).
  const sledRunner=pedRecord("Actor.sled","Diver",{fields:{pedestrianAllowanceOptions:{towing:true,swimSpeed:15}}});
  const projSled=projectParticipantMovement(sledRunner,p1);
  assert.deepEqual([projSled.speed,projSled.allowance,projSled.remaining],[15,0.5,0.5]);

  // Crawling pedestrian ignores sled throttle for speed & crawl schedule (phase 1 = 0, phase 2 = 0.25).
  const sledCrawler=pedRecord("Actor.crawl","Crawler",{pedestrian:{pace:"crawl",prone:true},fields:{pedestrianAllowanceOptions:{towing:true,swimSpeed:15}}});
  assert.equal(effectiveParticipantSpeed(sledCrawler,p1),5);
  assert.equal(projectParticipantMovement(sledCrawler,p1).remaining,0);
  assert.equal(projectParticipantMovement(sledCrawler,p2).remaining,0.25);

  // Explicit pre-resolved footSpeed and footAllowance override options cleanly.
  const custom=pedRecord("Actor.custom","Custom",{fields:{footSpeed:17.5,footAllowance:0.5}});
  const projCustom=projectParticipantMovement(custom,p1);
  assert.deepEqual([projCustom.speed,projCustom.allowance,projCustom.remaining],[17.5,0.5,0.5]);

  // Already-advanced pedestrian (stamp 1 > phaseStamp(p1)=0) owes 0 in phase 1, then owes movement in phase 2.
  const advanced=pedRecord("Actor.adv","MovedOn",{pedestrian:{encounter:"e1",stamp:1,phase:"e1:1:2",spent:0,pace:"run",speed:12.5}});
  assert.equal(pedestrianMovedOn(advanced,p1),true);
  assert.equal(pedestrianMovedOn(advanced,p2),false);
  assert.deepEqual([projectParticipantMovement(advanced,p1).remaining,projectParticipantMovement(advanced,p1).advancedOn],[0,true]);
  assert.equal(projectParticipantMovement(advanced,p2).remaining,0.25);
});

test("encounter-readiness, phase-obligations and encounter-actions share the same projection and hidden redaction",()=>{
  const state={active:true,id:"e1",turn:1,phase:1};
  const heliDone=vehRecord("Actor.h1","ClimbDone",20,{design:{body:"heliSmall"},turnState:{phase:"e1:1:1",spent:0,heli:{climbTurn:"e1:1",climbDeductions:[1,0,0,0,0]}}});
  const heliPartial=vehRecord("Actor.h2","StealthChopper",20,{design:{body:"heliSmall"},turnState:{phase:"e1:1:1",spent:0,heli:{climbTurn:"e1:1",climbDeductions:[0.5,0,0,0,0]}},fields:{hidden:true}});
  const towed=vehRecord("Actor.t1","Trailer",60,{fields:{towed:true}});
  const carried=vehRecord("Actor.c1","Stowed",60,{fields:{carried:true}});
  const advPed=pedRecord("Actor.a1","AlreadyOn",{pedestrian:{encounter:"e1",stamp:1,phase:"e1:1:2",spent:0}});
  const walker=pedRecord("Actor.w1","Walker");

  // encounter-readiness skips climb-exhausted heli, towed, carried, and already-advanced pedestrian.
  for(const exempt of [heliDone,towed,carried,advPed])assert.equal(participantMovementLeft(exempt,state),0);
  assert.equal(nextPhaseBlocker({user:gm,state,participants:[heliDone,towed,carried,advPed]}),null);
  assert.match(nextPhaseBlocker({user:gm,state,participants:[heliDone,towed,carried,advPed,walker]}).reason,/Walker still has movement/);

  // phase-obligations delegates and redacts hidden movers for non-GM viewers.
  const playerOb=phaseObligations({state,participants:[heliDone,heliPartial,towed,carried,advPed,walker],viewerIsGM:false});
  assert.equal(playerOb.hiddenBlocking,true);
  assert.equal(playerOb.hiddenNotice,HIDDEN_MOVER_NOTICE);
  assert.deepEqual(playerOb.movers.map(m=>m.name),["Walker"]);
  assert.equal(playerOb.movers[0].waitsForHidden,true);
  assert.match(ownObligationText(playerOb,{uuid:"Actor.w1",type:"driver",destroyed:false,participant:true}),new RegExp(HIDDEN_MOVER_NOTICE.replace(".","\\.")));
  const lines=phaseObligationLines(playerOb,{gm:false});
  assert.equal(lines.filter(line=>line===HIDDEN_MOVER_NOTICE).length,1);
  assert(!lines.join(" ").includes("StealthChopper"));
  assert.equal(mayHoldMovement(playerOb,"Actor.w1"),false);

  // When only hidden movers remain, the generic notice is emitted exactly once (no duplicate readiness line).
  const hiddenOnlyOb=phaseObligations({state,participants:[heliPartial],viewerIsGM:false});
  const hiddenOnlyLines=phaseObligationLines(hiddenOnlyOb,{gm:false});
  assert.deepEqual(hiddenOnlyLines,[HIDDEN_MOVER_NOTICE]);

  // GM view sees the hidden mover normally.
  const gmOb=phaseObligations({state,participants:[heliPartial,walker],viewerIsGM:true});
  assert.equal(gmOb.hiddenBlocking,false);
  assert.deepEqual(gmOb.movers.map(m=>m.name),["StealthChopper","Walker"]);

  // encounter-actions re-exports delegate identically.
  assert.equal(VIEW_HIDDEN_MOVER_NOTICE,HIDDEN_MOVER_NOTICE);
  assert.equal(viewPedestrianMovedOn(advPed,state),true);
  assert.deepEqual(viewProjectParticipantMovement(heliPartial,state),projectParticipantMovement(heliPartial,state));
  const proj=projectPhaseObligations({state,participants:[heliPartial,walker],viewerIsGM:false});
  const viewProj=viewProjectPhaseObligations({state,participants:[heliPartial,walker],viewerIsGM:false});
  assert.deepEqual(viewProj.orderRefusalFor("Actor.w1"),proj.orderRefusalFor("Actor.w1"));
  assert.equal(proj.orderRefusalFor("Actor.w1").message,HIDDEN_MOVER_NOTICE);
  assert.equal(proj.orderRefusalFor("Actor.w1",{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true}).message,HIDDEN_MOVER_NOTICE);
});

// Shared gameplay fixture helpers for movePedestrian and walkCycle matrices.
async function setupPedestrianAndBike() {
  resetGameplay();
  enableCompendium();
  const walker=driver("Walker");
  walker.system.pedestrian={pace:"run",speed:12.5};
  const helper=driver("Helper");
  helper.system.pedestrian={pace:"stationary"};
  const bike=vehicle("Bike",driver("NoRider"));
  Object.assign(bike.system.design,{body:"cycleMedium",wheels:2});
  bike.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));
  bike.system.crew=[];
  game.actors.push(walker,helper,bike);
  const walkerTok=token(walker,150,400,0);
  walkerTok.width=walkerTok.height=0.25;
  const bikeTok=token(bike,400,400,0);
  bikeTok.width=bikeTok.height=0.5;
  const helperTok=token(helper,375,400,0);
  helperTok.width=helperTok.height=0.25;
  canvas.scene=scene;
  return {walker,walkerTok,helper,helperTok,bike,bikeTok};
}

async function addAirborneHelicopter(name,speed=20,{hidden=false,x=800,y=800}={}) {
  const pilot=driver(`${name} Pilot`);
  pilot.system.campaign={skills:[{key:"helicopterPilot",level:1}]};
  const heli=vehicle(name,pilot);
  Object.assign(heli.system.design,{body:"heliSmall",plant:"heliSmall",wheels:0});
  for(const face of ["front","rear","left","right","top","underbody"])heli.system.armor[face]={value:10,max:10,metal:0,metalMax:0};
  Object.assign(pilot.system,{onFoot:false,seatedVehicle:heli.uuid});
  game.actors.push(pilot,heli);
  await command("build",heli);
  heli.system.speed=speed;
  heli.system.turnState={heli:makeHeliTurnState()};
  const heliTok=token(heli,x,y,0);
  heliTok.hidden=hidden;
  return {heli,pilot,heliTok};
}

function addTowedRig({speed=60}={}) {
  const pilot=driver("Tow Pilot");
  const tow=vehicle("Hauler",pilot);
  tow.system.design.hitch="heavy";
  tow.system.speed=0;
  const trailer=vehicle("Box Trailer",driver("TrailerGhost"));
  Object.assign(trailer.system,{
    speed,
    crew:[],
    design:{...trailer.system.design,body:"trailer10Van",plant:"",wheels:2},
    tow:{towedBy:tow.uuid,tongueDP:10,tongueMax:10,tongueBroken:false,loose:false}
  });
  tow.system.tow={trailerUuid:trailer.uuid,hitch:"heavy",hitchDP:10,hitchMax:10,hitchBroken:false};
  Object.assign(pilot.system,{onFoot:false,seatedVehicle:tow.uuid});
  game.actors.push(pilot,tow,trailer);
  token(tow,700,200,0);
  token(trailer,700,320,0);
  return {tow,trailer};
}

function addCarriedVehicle({speed=60}={}) {
  const carrierPilot=driver("Carrier Pilot");
  const carrier=vehicle("Carrier Bus",carrierPilot);
  carrier.system.speed=0;
  const stowed=vehicle("Stowed Car",driver("StowedGhost"));
  stowed.system.speed=speed;
  stowed.system.crew=[];
  stowed.system.tow={carriedBy:carrier.uuid};
  carrier.system.tow={carriedVehicles:[{uuid:stowed.uuid,spaces:23,weight:1000}]};
  Object.assign(carrierPilot.system,{onFoot:false,seatedVehicle:carrier.uuid});
  game.actors.push(carrierPilot,carrier,stowed);
  token(carrier,700,500,0);
  const stowedTok=token(stowed,700,500,0);
  stowedTok.hidden=true;
  return {carrier,stowed,stowedTok};
}

// =========================================================================
// Positive matrix for BOTH movePedestrian AND walkCycle
// =========================================================================

test("positive matrix (movePedestrian & walkCycle): faster helicopter allowance consumed by climb alone",async()=>{
  const f=await setupPedestrianAndBike();
  const {heli}=await addAirborneHelicopter("Kestrel",20);
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});
  // Phase 1 allowance at 20 mph is 1.0". Climbing 0.5" deducts 1.0" in phase 1 (no GM skipMovement needed).
  await command("heliAltitude",heli,{mode:"climb",amount:0.5});
  assert.equal(projectParticipantMovement(heli,encounter()).remaining,0);

  const pedReport=await sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid});
  assert.match(pedReport,/Walker: moved one quarter-inch square/);

  const walkReport=await sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"});
  assert.match(walkReport,/walked Bike one square forward/);
});

test("positive matrix (movePedestrian & walkCycle): faster helicopter allowance consumed by climb plus forward movement",async()=>{
  const f=await setupPedestrianAndBike();
  const {heli}=await addAirborneHelicopter("Osprey",20);
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});
  // Climbing 0.25" deducts 0.5" of the 1.0" phase-1 allowance; moving 0.5" forward spends the rest.
  await command("heliAltitude",heli,{mode:"climb",amount:0.25});
  await command("move",heli,{kind:"straight",distance:0.5});
  assert.equal(projectParticipantMovement(heli,encounter()).remaining,0);

  const pedReport=await sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid});
  assert.match(pedReport,/Walker: moved one quarter-inch square/);

  const walkReport=await sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"});
  assert.match(walkReport,/walked Bike one square forward/);
});

test("positive matrix (movePedestrian & walkCycle): only faster vehicle is towed",async()=>{
  const f=await setupPedestrianAndBike();
  addTowedRig({speed:60});
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});

  const pedReport=await sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid});
  assert.match(pedReport,/Walker: moved one quarter-inch square/);

  const walkReport=await sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"});
  assert.match(walkReport,/walked Bike one square forward/);
});

test("positive matrix (movePedestrian & walkCycle): only faster vehicle is carried",async()=>{
  const f=await setupPedestrianAndBike();
  addCarriedVehicle({speed:60});
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});

  const pedReport=await sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid});
  assert.match(pedReport,/Walker: moved one quarter-inch square/);

  const walkReport=await sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"});
  assert.match(walkReport,/walked Bike one square forward/);
});

// =========================================================================
// Negative controls for BOTH movePedestrian AND walkCycle
// =========================================================================

test("negative control (movePedestrian & walkCycle): faster vehicle with genuine outstanding movement refuses both",async()=>{
  const f=await setupPedestrianAndBike();
  const racerPilot=driver("Racer Pilot");
  const racer=vehicle("Speedster",racerPilot);
  racer.system.speed=50;
  Object.assign(racerPilot.system,{onFoot:false,seatedVehicle:racer.uuid});
  game.actors.push(racerPilot,racer);
  token(racer,850,850,0);
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});

  await assert.rejects(
    sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid}),
    /Speedster has faster movement to resolve first\./
  );
  await assert.rejects(
    sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"}),
    /Speedster has faster movement to resolve first\./
  );
});

test("negative control (movePedestrian & walkCycle): faster helicopter with partial climb retaining 0.5 in forward movement refuses both",async()=>{
  const f=await setupPedestrianAndBike();
  const {heli}=await addAirborneHelicopter("LiftChopper",20);
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});
  // Climbing 0.25" deducts 0.5", leaving 0.5" of forward movement in phase 1.
  await command("heliAltitude",heli,{mode:"climb",amount:0.25});
  assert.equal(projectParticipantMovement(heli,encounter()).remaining,0.5);

  await assert.rejects(
    sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid}),
    /LiftChopper has faster movement to resolve first\./
  );
  await assert.rejects(
    sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"}),
    /LiftChopper has faster movement to resolve first\./
  );
});

test("negative control & redaction (movePedestrian & walkCycle): hidden partial-climb helicopter refuses non-GM without name leak",async()=>{
  const f=await setupPedestrianAndBike();
  const {heli}=await addAirborneHelicopter("PhantomHeli",20,{hidden:true});
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});
  await command("heliAltitude",heli,{mode:"climb",amount:0.25});
  assert.equal(projectParticipantMovement(heli,encounter()).remaining,0.5);

  // Non-GM caller gets generic notice with zero name leak.
  await assert.rejects(
    sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid}),
    err=>{
      assert.equal(err.message,HIDDEN_MOVER_NOTICE);
      assert(!err.message.includes("PhantomHeli"));
      return true;
    }
  );
  await assert.rejects(
    sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"}),
    err=>{
      assert.equal(err.message,HIDDEN_MOVER_NOTICE);
      assert(!err.message.includes("PhantomHeli"));
      return true;
    }
  );

  // GM caller still receives the specific participant name.
  await assert.rejects(
    sendAs(gm,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid}),
    /PhantomHeli has faster movement to resolve first\./
  );
  await assert.rejects(
    sendAs(gm,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"}),
    /PhantomHeli has faster movement to resolve first\./
  );
});

// =========================================================================
// Audit Watchpoints 1 & 4: walk-cycle.mjs lines 80-81 hidden-participant redaction
// =========================================================================

test("walkCycle redacts hidden participant who already walked or is busy boarding the cycle (Audit Watchpoints 1 & 4)",async()=>{
  // Case 1: hidden participant already walked this cycle this turn.
  const f1=await setupPedestrianAndBike();
  const spy1=driver("ShadowWalker");
  spy1.system.pedestrian={pace:"stationary"};
  game.actors.push(spy1);
  const spyTok1=token(spy1,450,400,0);
  spyTok1.width=spyTok1.height=0.25;
  spyTok1.hidden=true;
  await command("start");
  Object.assign(f1.helperTok,{x:375,y:400});
  spy1.system.pedestrian.walkedCycle={turn:`${saved.id}:${saved.turn}`,vehicle:f1.bike.uuid};

  await assert.rejects(
    sendAs(owner,"walkCycle",f1.helper,{targetUuid:f1.bikeTok.uuid,direction:"forward"}),
    err=>{
      assert.equal(err.message,HIDDEN_MOVER_NOTICE);
      assert(!err.message.includes("ShadowWalker"));
      return true;
    }
  );
  await assert.rejects(
    sendAs(gm,"walkCycle",f1.helper,{targetUuid:f1.bikeTok.uuid,direction:"forward"}),
    /ShadowWalker has already walked this cycle this turn\./
  );

  // Case 2: hidden participant is busy boarding this cycle.
  const f2=await setupPedestrianAndBike();
  const spy2=driver("ShadowBoarder");
  spy2.system.pedestrian={pace:"stationary"};
  game.actors.push(spy2);
  const spyTok2=token(spy2,450,400,0);
  spyTok2.width=spyTok2.height=0.25;
  spyTok2.hidden=true;
  await command("start");
  Object.assign(f2.helperTok,{x:375,y:400});
  spy2.system.boarding={encounter:saved.id,vehicle:f2.bike.uuid,action:"enter",at:5};

  await assert.rejects(
    sendAs(owner,"walkCycle",f2.helper,{targetUuid:f2.bikeTok.uuid,direction:"forward"}),
    err=>{
      assert.equal(err.message,HIDDEN_MOVER_NOTICE);
      assert(!err.message.includes("ShadowBoarder"));
      return true;
    }
  );
  await assert.rejects(
    sendAs(gm,"walkCycle",f2.helper,{targetUuid:f2.bikeTok.uuid,direction:"forward"}),
    /ShadowBoarder is busy with this cycle\./
  );
});

test("already-advanced faster pedestrian does not block movePedestrian or walkCycle",async()=>{
  const f=await setupPedestrianAndBike();
  const fastPed=driver("Sprinter");
  fastPed.system.pedestrian={pace:"sprint",speed:17.5};
  game.actors.push(fastPed);
  const fastTok=token(fastPed,600,400,0);
  fastTok.width=fastTok.height=0.25;
  await command("start");
  Object.assign(f.helperTok,{x:375,y:400});
  // Simulate Sprinter already moved on to phase 2 during an interrupted advance.
  fastPed.system.pedestrian.stamp=1;
  fastPed.system.pedestrian.phase=`${saved.id}:1:2`;

  assert.match(await sendAs(owner,"movePedestrian",f.walker,{dx:1,dy:0,tokenUuid:f.walkerTok.uuid}),/Walker: moved one quarter-inch square/);
  assert.match(await sendAs(owner,"walkCycle",f.helper,{targetUuid:f.bikeTok.uuid,direction:"forward"}),/walked Bike one square forward/);
});
