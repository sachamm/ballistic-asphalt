// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  grenadeSkill,
  grenadeRangeModifier,
  grenadeFuseConfig,
  grenadeTimerSetting,
  grenadeSchedule,
  grenadePhaseStatus,
  grenadeDeviation,
  grenadeDirection,
  grenadeSquares,
  grenadePlacement,
  grenadeLanding,
  grenadeBounce,
  grenadeClampBehindThrower,
  grenadeFirstImpact,
  vehicleVelocityVector,
  vehicleGrenadeThrow,
  vehicleGrenadeLanding,
  grenadeFlightSegment,
  recordGrenadeFlightObstacles,
  resolveGrenadeFlightHistory,
  evaluateGrenadeRetrieval
} from "../module/rules/grenades.mjs";
test("untrained grenade throwing has no aimed-handgun penalty but injury still applies",()=>{
  const system={health:{value:3},campaign:{skills:[]}};assert.equal(grenadeSkill(system),0);
  system.campaign.skills=[{key:"handgunner",level:2}];assert.equal(grenadeSkill(system),2);system.health.value=2;assert.equal(grenadeSkill(system),0);
});
test("grenades fly for five phases, timers detonate at the ending turn and impact fuses on arrival",()=>{
  assert.deepEqual(grenadeSchedule({turn:1,phase:3}),{activatedAt:2,landsAt:7,detonatesAt:9});
  assert.equal(grenadeSchedule({turn:1,phase:5},{delay:5}).detonatesAt,29);
  assert.equal(grenadeSchedule({turn:2,phase:4},{fuse:"impact"}).detonatesAt,13);
  assert.equal(grenadeSchedule({turn:2,phase:4},{placed:true}).landsAt,8);
  assert.throws(()=>grenadeSchedule({turn:1,phase:1},{delay:0}),/delay/);
});
test("natural landing dice and each miss distance use the distinct grenade profiles",()=>{
  assert.equal(grenadeDeviation({dice:12,total:0}).exact,true);
  assert.equal(grenadeDeviation({dice:3,total:30,fromVehicle:true}).disaster,true);
  assert.equal(grenadeDeviation({dice:3,total:3}).disaster,false);
  const expected=[[9,"1d6-3",0],[8,"1d6-1",1],[7,"1d6+1",0],[6,"2d6-2",1],[5,"2d6+3",0],[4,"2d6+3",0],[3,"3d6",8]];
  for(const [total,formula,minimum]of expected){const profile=grenadeDeviation({dice:6,total});assert.equal(profile.formula,formula);assert.equal(profile.minimum,minimum);}
  assert.equal(grenadeSquares(grenadeDeviation({dice:9,total:9}),-2),0);
  assert.equal(grenadeSquares(grenadeDeviation({dice:8,total:8}),0),1);
  assert.equal(grenadeSquares(grenadeDeviation({dice:2,total:2}),3),8);
});
test("deviation uses the throw's axes, independent distances and close/behind restrictions",()=>{
  const direction=grenadeDirection(5,5);assert.deepEqual(direction,{across:1,along:-1});
  assert.deepEqual(grenadeLanding({x:0,y:0},{x:0,y:-2},{...direction,acrossSquares:1,alongSquares:2}),{x:0.25,y:-1.5});
  assert.deepEqual(grenadeLanding({x:0,y:0},{x:0,y:-0.75},{...direction,acrossSquares:9,alongSquares:9}),{x:0.5,y:-0.25});
  assert.deepEqual(grenadeLanding({x:0,y:0},{x:0,y:-0.25},{...direction,acrossSquares:2,alongSquares:2}),{x:0,y:0});
  const diagonal=grenadeLanding({x:0,y:0},{x:2,y:2},{along:1,alongSquares:4});assert(Math.abs(diagonal.x-(2+Math.SQRT1_2))<1e-12);assert.equal(diagonal.x,diagonal.y);
  assert.equal(grenadePlacement({x:0,y:0},{x:0.25,y:0.25}),true);assert.equal(grenadePlacement({x:0,y:0},{x:0.25,y:0.25},{fromVehicle:true}),false);
});
test("solid-object bounces reflect the incoming angle and impact fuses stay at contact",()=>{
  const impact={x:2,y:0};assert.deepEqual(grenadeBounce(impact,{incoming:{x:1,y:0},normal:{x:-1,y:0},distanceDie:5}),{x:1,y:0});
  const glancing=grenadeBounce(impact,{incoming:{x:1,y:1},normal:{x:-1,y:0},distanceDie:5});assert(Math.abs(glancing.x-(2-Math.SQRT1_2))<1e-12);assert(Math.abs(glancing.y-Math.SQRT1_2)<1e-12);
  assert.deepEqual(grenadeBounce(impact,{incoming:{x:1,y:0},normal:{x:-1,y:0},distanceDie:1}),impact);
  assert.deepEqual(grenadeBounce(impact,{incoming:{x:1,y:0},normal:{x:-1,y:0},distanceDie:6,fuse:"impact"}),impact);
});
test("flight collision selects the first actual segment and ignores surfaces behind the thrower",()=>{
  const origin={x:0,y:0},target={x:4,y:0},segments=[-1,3,2].map(x=>({id:`wall${x}`,a:{x,y:-1},b:{x,y:1}}));
  const first=grenadeFirstImpact(origin,target,segments);assert.equal(first.id,"wall2");assert.deepEqual(first.point,{x:2,y:0});assert.equal(first.fraction,0.5);
  assert.equal(grenadeFirstImpact(origin,{x:0,y:2},segments),null);
});
test("grenade range modifiers enforce the five-inch thrown limit and close bonus",()=>{
  assert.equal(grenadeRangeModifier(0.25),4);
  assert.equal(grenadeRangeModifier(0.99),4);
  assert.equal(grenadeRangeModifier(1),0);
  assert.equal(grenadeRangeModifier(3.75),0);
  assert.equal(grenadeRangeModifier(4),-1);
  assert.equal(grenadeRangeModifier(5),-1);
  assert.throws(()=>grenadeRangeModifier(5.25),/five inches/);
  assert.throws(()=>grenadeRangeModifier(-0.25),/Grenade range/);
});
test("grenade fuse configuration prices impact fuses and timer setting takes five phases",()=>{
  assert.deepEqual(grenadeFuseConfig({fuse:"timer",delay:3,baseCost:25}),{fuse:"timer",delay:3,impactFuseCost:0,totalCost:25});
  assert.deepEqual(grenadeFuseConfig({fuse:"impact",delay:1,baseCost:25}),{fuse:"impact",delay:1,impactFuseCost:50,totalCost:75});
  assert.throws(()=>grenadeFuseConfig({fuse:"remote"}),/grenade fuse/);
  assert.deepEqual(grenadeTimerSetting({turn:1,phase:2},{fuse:"timer",delay:4,currentDelay:1}),{startedAt:1,completesAt:6,delay:4,previous:1,unchanged:false});
  assert.equal(grenadeTimerSetting({turn:1,phase:2},{fuse:"timer",delay:2,currentDelay:2}).unchanged,true);
  assert.throws(()=>grenadeTimerSetting({turn:1,phase:2},{fuse:"impact",delay:3}),/impact fuse replaces the timer/);
});
test("grenade phase status separates flight, impact landing, and phase-end timer detonation",()=>{
  const timed={status:"flying",fuse:"timer",...grenadeSchedule({turn:1,phase:3},{delay:1,fuse:"timer"})};
  assert.deepEqual(grenadePhaseStatus(timed,{turn:2,phase:2}),{now:6,shouldLand:false,shouldDetonate:false,phasesUntilLanding:1,phasesUntilDetonation:3});
  assert.deepEqual(grenadePhaseStatus(timed,{turn:2,phase:3}),{now:7,shouldLand:true,shouldDetonate:false,phasesUntilLanding:0,phasesUntilDetonation:2});
  const landedTimed={...timed,status:"landed"};
  assert.equal(grenadePhaseStatus(landedTimed,{turn:2,phase:5},{endPhase:false}).shouldDetonate,false);
  assert.equal(grenadePhaseStatus(landedTimed,{turn:2,phase:5},{endPhase:true}).shouldDetonate,true);
  const impact={status:"flying",fuse:"impact",...grenadeSchedule({turn:1,phase:3},{fuse:"impact"})};
  assert.deepEqual(grenadePhaseStatus(impact,{turn:2,phase:3}),{now:7,shouldLand:true,shouldDetonate:true,phasesUntilLanding:0,phasesUntilDetonation:0});
});
test("bounces or scatter behind the thrower clamp to the thrower's feet",()=>{
  assert.deepEqual(grenadeClampBehindThrower({x:2,y:2},{x:4,y:2},{x:3,y:2}),{x:3,y:2});
  assert.deepEqual(grenadeClampBehindThrower({x:2,y:2},{x:4,y:2},{x:1,y:2}),{x:2,y:2});
  assert.deepEqual(grenadeClampBehindThrower({x:2,y:2},{x:4,y:2},{x:2,y:3}),{x:2,y:3});
});
test("moving-vehicle grenade throws contribute velocity to relative range, modifiers and scatter",()=>{
  assert.deepEqual(vehicleVelocityVector(0,20),{x:0,y:-2,distance:2});
  assert.deepEqual(vehicleVelocityVector(90,30),{x:3,y:0,distance:3});
  assert.deepEqual(vehicleVelocityVector(0,-10),{x:0,y:1,distance:-1});
  assert.deepEqual(vehicleVelocityVector(0,20,2),{x:0,y:-0.8,distance:0.8});
  assert.equal(Object.is(vehicleVelocityVector(0,-10,0).distance,0),true);

  const stationary=vehicleGrenadeThrow({x:0,y:0},{x:0.25,y:0},{rotation:0,speed:0});
  assert.equal(stationary.moving,false);
  assert.equal(stationary.placementAllowed,false);
  assert.deepEqual(stationary.modifiers,{range:4,vehicle:0});
  assert.equal(stationary.inRange,true);

  // Mid-range [1", 4") returns positive 0 (not -0) for range modifier.
  const midRange=vehicleGrenadeThrow({x:0,y:0},{x:0,y:-4},{rotation:0,speed:20});
  assert.equal(midRange.relativeRange,2);
  assert.equal(Object.is(midRange.modifiers.range,0),true);
  assert.deepEqual(midRange.modifiers,{range:0,vehicle:-2});

  // Floating-point boundary at 1" and 4" relative range brackets consistently with inRange epsilon.
  const boundary1=vehicleGrenadeThrow({x:1.1,y:0},{x:4.1,y:0},{rotation:90,speed:20});
  assert.equal(boundary1.modifiers.range,0);
  const boundary4=vehicleGrenadeThrow({x:1.1,y:0},{x:7.1,y:0},{rotation:90,speed:20});
  assert.equal(boundary4.modifiers.range,-1);

  const forward=vehicleGrenadeThrow({x:0,y:0},{x:0,y:-6},{rotation:0,speed:20});
  assert.equal(forward.moving,true);
  assert.deepEqual(forward.velocity,{x:0,y:-2});
  assert.deepEqual(forward.carriedOrigin,{x:0,y:-2});
  assert.equal(forward.groundRange,6);
  assert.equal(forward.relativeRange,4);
  assert.equal(forward.inRange,true);
  assert.deepEqual(forward.modifiers,{range:-1,vehicle:-2});
  assert.equal(forward.totalModifier,-3);

  const rearward=vehicleGrenadeThrow({x:0,y:0},{x:0,y:4},{rotation:0,speed:20});
  assert.equal(rearward.relativeRange,6);
  assert.equal(rearward.inRange,false);

  const noVelocity=vehicleGrenadeThrow({x:0,y:0},{x:0,y:4},{rotation:0,speed:20,applyVelocity:false});
  assert.equal(noVelocity.effectiveRange,4);
  assert.equal(noVelocity.inRange,true);
  assert.equal(noVelocity.modifiers.vehicle,-2);

  const fumble=vehicleGrenadeLanding({x:0,y:0},{x:3,y:-2},{rotation:0,speed:20,dice:3,total:15});
  assert.equal(fumble.disaster,true);
  assert.equal(fumble.insideVehicle,true);
  assert.deepEqual(fumble.position,{x:0,y:-2});

  const exact=vehicleGrenadeLanding({x:0,y:0},{x:3,y:-2},{rotation:0,speed:20,dice:12,total:10});
  assert.equal(exact.exact,true);
  assert.deepEqual(exact.position,{x:3,y:-2});

  const scattered=vehicleGrenadeLanding({x:0,y:0},{x:3,y:-2},{rotation:0,speed:20,dice:7,total:7,along:1,alongSquares:2});
  assert.equal(scattered.disaster,false);
  assert.deepEqual(scattered.position,{x:3.5,y:-2});

  const shortClamp=vehicleGrenadeLanding({x:0,y:0},{x:3,y:-2},{rotation:0,speed:20,dice:6,total:5,along:-1,alongSquares:20});
  assert.deepEqual(shortClamp.position,{x:0,y:-2});

  // Dropping onto carriedOrigin keeps scatter origin at carriedOrigin instead of falling back to launch origin.
  const carriedDrop=vehicleGrenadeLanding({x:0,y:0},{x:3,y:0},{rotation:90,speed:30,dice:6,total:5,along:-1,alongSquares:20});
  assert.equal(carriedDrop.disaster,false);
  assert.deepEqual(carriedDrop.position,{x:3,y:0});
});
test("in-flight solid-object history tracks obstacles across flight phases and resolves earliest deflection",()=>{
  const origin={x:0,y:0},target={x:5,y:0},schedule={activatedAt:0,landsAt:5};
  assert.equal(grenadeFlightSegment(origin,target,schedule,0).active,false);
  assert.deepEqual(grenadeFlightSegment(origin,target,schedule,1),{start:{x:0,y:0},end:{x:1,y:0},startFraction:0,endFraction:0.2,active:true});
  assert.deepEqual(grenadeFlightSegment(origin,target,schedule,5),{start:{x:4,y:0},end:{x:5,y:0},startFraction:0.8,endFraction:1,active:true});
  assert.equal(grenadeFlightSegment(origin,target,schedule,6).active,false);
  assert.equal(grenadeFlightSegment(origin,target,{activatedAt:3,landsAt:3},3).active,true);

  let history=[];
  // Phase 1: open road (0..1)
  const phase1=recordGrenadeFlightObstacles(history,{stamp:1,origin,target,...schedule,segments:[]});
  assert.equal(phase1.recorded.length,0);
  history=phase1.history;

  // Phase 2: moving vehicle occupies x=1.5..2.0 with two crossed edges; only earliest edge per vehicle is kept.
  const carSegments=[
    {id:"car-1",kind:"vehicle",a:{x:1.5,y:-0.5},b:{x:1.5,y:0.5}},
    {id:"car-1",kind:"vehicle",a:{x:2.0,y:-0.5},b:{x:2.0,y:0.5}}
  ];
  const phase2=recordGrenadeFlightObstacles(history,{stamp:2,origin,target,...schedule,segments:carSegments});
  assert.equal(phase2.recorded.length,1);
  assert.equal(phase2.recorded[0].id,"car-1");
  assert.equal(phase2.recorded[0].kind,"vehicle");
  assert.deepEqual(phase2.recorded[0].point,{x:1.5,y:0});
  assert(Math.abs(phase2.recorded[0].fraction-0.3)<1e-12);
  assert.equal(history.length,0); // original array stays immutable
  history=phase2.history;

  // Phase 4: wall at x=3.5 crossed later
  const wallSegments=[{id:"wall-1",kind:"wall",a:{x:3.5,y:-1},b:{x:3.5,y:1}}];
  const phase4=recordGrenadeFlightObstacles(history,{stamp:4,origin,target,...schedule,segments:wallSegments});
  assert.equal(phase4.recorded.length,1);
  history=phase4.history;

  // Resolve timer bounce from earliest recorded impact (car-1 at x=1.5), even if passed out of order.
  const bounced=resolveGrenadeFlightHistory(origin,target,[...history].reverse(),{distanceDie:5,fuse:"timer"});
  assert.equal(bounced.impacted,true);
  assert.equal(bounced.bounced,true);
  assert.equal(bounced.impact.id,"car-1");
  assert.deepEqual(bounced.position,{x:0.5,y:0});
  assert.deepEqual(bounced.crossedIds,["car-1","wall-1"]);

  // Impact fuse stops at contact point without bouncing.
  const impactDetonation=resolveGrenadeFlightHistory(origin,target,history,{distanceDie:5,fuse:"impact"});
  assert.equal(impactDetonation.impacted,true);
  assert.equal(impactDetonation.bounced,false);
  assert.deepEqual(impactDetonation.position,{x:1.5,y:0});

  // Close-obstacle historical bounce clamps to thrower origin instead of landing behind the thrower.
  const closeWall=recordGrenadeFlightObstacles([],{stamp:1,origin,target,...schedule,segments:[{id:"close-wall",kind:"wall",a:{x:0.25,y:-1},b:{x:0.25,y:1}}]});
  const clampedBounce=resolveGrenadeFlightHistory(origin,target,closeWall.history,{distanceDie:6,fuse:"timer"});
  assert.equal(clampedBounce.impacted,true);
  assert.equal(clampedBounce.bounced,true);
  assert.deepEqual(clampedBounce.position,{x:0,y:0});

  // Mixing per-phase history (stamp 2, fraction 0.3) with fullPath static terrain (stamp 5, fraction 0.1) picks the nearer wall first.
  const mixedHistory=recordGrenadeFlightObstacles(phase2.history,{stamp:5,origin,target,segments:[{id:"near-wall",kind:"wall",a:{x:0.5,y:-1},b:{x:0.5,y:1}}],fullPath:true}).history;
  const mixedResolved=resolveGrenadeFlightHistory(origin,target,mixedHistory,{distanceDie:1,fuse:"timer"});
  assert.equal(mixedResolved.impact.id,"near-wall");
  assert.deepEqual(mixedResolved.crossedIds,["near-wall","car-1"]);
  assert.ok(mixedResolved.coverOrigin);
  assert.throws(()=>resolveGrenadeFlightHistory(origin,target,[{id:"bad",point:{x:1,y:0},normal:{x:-1,y:0},fraction:NaN,stamp:1}]),/Impact fraction/);
  assert.throws(()=>resolveGrenadeFlightHistory(origin,target,[{id:"bad",point:{x:1,y:0},normal:{x:-1,y:0},fraction:0.2,stamp:NaN}]),/Impact stamp/);

  // Rotated obstacle edge passing through target (final phase and fullPath) clamps fraction <= 1 and resolves cleanly.
  const targetEdge=[{id:"target-wall",kind:"wall",a:{x:4.7,y:-0.4},b:{x:5.3,y:0.4}}];
  const finalPhaseHit=recordGrenadeFlightObstacles([],{stamp:5,origin,target,...schedule,segments:targetEdge});
  assert.equal(finalPhaseHit.recorded.length,1);
  assert(finalPhaseHit.recorded[0].fraction<=1);
  assert.equal(resolveGrenadeFlightHistory(origin,target,finalPhaseHit.history,{distanceDie:1,fuse:"timer"}).impact.id,"target-wall");
  const fullPathTargetHit=recordGrenadeFlightObstacles([],{stamp:5,origin,target,segments:targetEdge,fullPath:true});
  assert.equal(fullPathTargetHit.recorded.length,1);
  assert(fullPathTargetHit.recorded[0].fraction<=1);
  assert.equal(resolveGrenadeFlightHistory(origin,target,fullPathTargetHit.history,{distanceDie:1,fuse:"timer"}).impact.id,"target-wall");

  // Obstacle sitting directly on a phase boundary (x = 1 between phase 1 and phase 2) is recorded once without duplication.
  const boundarySeg=[{id:"boundary-wall",kind:"wall",a:{x:1,y:-1},b:{x:1,y:1}}];
  const bPhase1=recordGrenadeFlightObstacles([],{stamp:1,origin,target,...schedule,segments:boundarySeg});
  const bPhase2=recordGrenadeFlightObstacles(bPhase1.history,{stamp:2,origin,target,...schedule,segments:boundarySeg});
  assert.equal(bPhase1.recorded.length,1);
  assert.equal(bPhase2.recorded.length,0);
  assert.equal(bPhase2.history.length,1);

  // Empty history leaves target landing unchanged.
  const clear=resolveGrenadeFlightHistory(origin,target,[]);
  assert.deepEqual(clear,{impacted:false,impact:null,position:{x:5,y:0},bounced:false,crossedIds:[]});
});
test("unexploded grenade retrieval validates reach, obstacles, action cost and fuse safety",()=>{
  // Delay-2 grenade thrown on turn 1 phase 1 -> lands turn 2 phase 1 (stamp 5), detonates turn 3 phase 5 (stamp 14).
  const safeGrenade={status:"landed",type:"fragmentation",fuse:"timer",position:{x:1.25,y:1},detonatesAt:14};
  const ok=evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2});
  assert.equal(ok.allowed,true);
  assert.equal(ok.safe,true);
  assert.equal(ok.risk,"safe");
  assert.deepEqual(ok.actionCost,{firingAction:true,phases:1,pace:"stationary",completesAt:7});
  assert.equal(ok.fuseCheck.remainingPhases,8);

  // Same-turn detonation (delay-1 grenade detonates turn 2 phase 5 = stamp 9) cannot be safely rethrown after spending turn 2's firing action.
  const hotGrenade={status:"landed",type:"fragmentation",fuse:"timer",position:{x:1,y:1},detonatesAt:9};
  const unsafeTurn=evaluateGrenadeRetrieval({x:1,y:1},hotGrenade,{turn:2,phase:2});
  assert.equal(unsafeTurn.allowed,false);
  assert.equal(unsafeTurn.safe,false);
  assert.equal(unsafeTurn.risk,"detonates-before-rethrow");

  // Detonates during retrieval (turn 2 phase 5 = stamp 9 vs stamp 8 with 1-phase pickup).
  const detonatingNow=evaluateGrenadeRetrieval({x:1,y:1},hotGrenade,{turn:2,phase:4});
  assert.equal(detonatingNow.allowed,false);
  assert.equal(detonatingNow.risk,"detonates-during-retrieval");
  assert.equal(detonatingNow.fuseCheck.detonatesBeforeCompletion,true);

  // Explicit unsafe override permits retrieval while preserving risk metadata.
  const forced=evaluateGrenadeRetrieval({x:1,y:1},hotGrenade,{turn:2,phase:2},{allowUnsafe:true});
  assert.equal(forced.allowed,true);
  assert.equal(forced.safe,false);
  assert.equal(forced.risk,"detonates-before-rethrow");

  // Inert grenade is safe to retrieve even on its final turn before expiry.
  const inert=evaluateGrenadeRetrieval({x:1,y:1},{status:"landed",type:"inert",fuse:"timer",position:{x:1,y:1},detonatesAt:9},{turn:2,phase:4});
  assert.equal(inert.allowed,true);
  assert.equal(inert.safe,true);
  assert.equal(inert.risk,"inert");

  // Reach, wall obstruction, action limits, carry capacity, impact fuse and non-landed checks.
  assert.equal(evaluateGrenadeRetrieval({x:0,y:0},safeGrenade,{turn:2,phase:2}).allowed,false);
  const walled=evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{segments:[{id:"wall-a",a:{x:1.1,y:0},b:{x:1.1,y:2}}]});
  assert.equal(walled.allowed,false);
  assert.equal(walled.reach.blockedBy,"wall-a");
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{onFoot:false}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{controlsReady:false}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{firingActionUsed:true}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{carryRemaining:0}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},safeGrenade,{turn:2,phase:2},{carryRemaining:-1}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},{...safeGrenade,status:"flying"},{turn:2,phase:2}).allowed,false);
  // Real in-flight encounter grenade records omit position until landing.
  const flyingNoPos=evaluateGrenadeRetrieval({x:1,y:1},{status:"flying",type:"fragmentation",fuse:"timer",detonatesAt:14},{turn:2,phase:2});
  assert.equal(flyingNoPos.allowed,false);
  assert.deepEqual(flyingNoPos.reach,{distance:null,maxReach:0.25,withinReach:false,blockedBy:null});
  // Zero-distance wall bounce (distanceDie === 1) uses coverOrigin so thrower side is unobstructed while far side stays blocked.
  const wallSeg=[{id:"wall-face",kind:"wall",a:{x:1.25,y:0},b:{x:1.25,y:2}}];
  const wallHit=recordGrenadeFlightObstacles([],{stamp:3,origin:{x:0,y:1},target:{x:3,y:1},activatedAt:0,landsAt:5,segments:wallSeg});
  const wallRest=resolveGrenadeFlightHistory({x:0,y:1},{x:3,y:1},wallHit.history,{distanceDie:1,fuse:"timer"});
  assert.equal(wallRest.impacted,true);
  assert.deepEqual(wallRest.position,{x:1.25,y:1});
  assert.ok(wallRest.coverOrigin);
  const restingGrenade={status:"landed",type:"fragmentation",fuse:"timer",position:wallRest.position,coverOrigin:wallRest.coverOrigin,detonatesAt:14};
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},restingGrenade,{turn:2,phase:2},{segments:wallSeg}).allowed,true);
  const farSide=evaluateGrenadeRetrieval({x:1.5,y:1},restingGrenade,{turn:2,phase:2},{segments:wallSeg});
  assert.equal(farSide.allowed,false);
  assert.equal(farSide.reach.blockedBy,"wall-face");
  const impactRetrieval=evaluateGrenadeRetrieval({x:1,y:1},{...safeGrenade,fuse:"impact"},{turn:2,phase:2});
  assert.equal(impactRetrieval.allowed,false);
  assert.equal(impactRetrieval.safe,false);
  assert.equal(impactRetrieval.risk,"impact-fuse");
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},{...safeGrenade,fuse:"impact"},{turn:2,phase:2},{allowUnsafe:true}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},{...safeGrenade,detonatesAt:6},{turn:2,phase:2}).allowed,false);
  assert.equal(evaluateGrenadeRetrieval({x:1,y:1},{...safeGrenade,detonatesAt:6},{turn:2,phase:2},{allowUnsafe:true}).allowed,false);
  const forcedDuring=evaluateGrenadeRetrieval({x:1,y:1},hotGrenade,{turn:2,phase:4},{allowUnsafe:true});
  assert.equal(forcedDuring.allowed,true);
  assert.equal(forcedDuring.risk,"detonates-during-retrieval");
});
