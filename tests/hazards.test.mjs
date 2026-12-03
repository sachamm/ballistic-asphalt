import {test} from "node:test";
import assert from "node:assert/strict";
import {zoneContact,zoneEffect,cloudDistance,hazardTiming,hazardState,phaseStamp,tirePoint,zoneDistance} from "../module/rules/hazards.mjs";
import {counterCorners,rayIntersection} from "../module/rules/geometry.mjs";
test("road contact detects crossings even when both endpoints are outside",()=>{
  const zone={pose:{x:0,y:0,rotation:0},length:0.5,width:0.5};
  assert(zoneContact([{x:-2,y:0,rotation:90},{x:2,y:0,rotation:90}],1,0.5,zone));
  assert(!zoneContact([{x:-2,y:3,rotation:90},{x:2,y:3,rotation:90}],1,0.5,zone));
});

test("wheel positions rotate with the counter and blast range measures from zone edges",()=>{
  assert.deepEqual(tirePoint({x:0,y:0,rotation:0},"front-left",1,0.5),{x:-0.25,y:-0.5,rotation:0});
  const point=tirePoint({x:0,y:0,rotation:90},"front-left",1,0.5);
  assert(Math.abs(point.x-0.5)<1e-9);assert(Math.abs(point.y+0.25)<1e-9);
  const zone={pose:{x:0,y:0,rotation:90},length:1,width:0.5};
  assert.equal(zoneDistance({x:1.5,y:0},zone),1);assert.equal(zoneDistance({x:0,y:0},zone),0);
});

test("improved mines keep the ordinary trigger but trade tire damage for underbody damage",()=>{
  const hit=zoneEffect("improvedMine",{roll:4});
  assert.equal(hit.tireDamage,"1d6-3");assert.equal(hit.underbodyDamage,"2d6+3");assert.equal(hit.consumed,true);
  assert.equal(zoneEffect("improvedMine",{roll:3,adjacent:true}).consumed,false);
  const oil=zoneEffect("burningOil");assert.equal(oil.fireModifier,3);assert.equal(oil.burnDuration,2);
});

test("burning oil ignites next phase, burns for 25 phases and leaves one minute of smoke",()=>{
  const dropped={turn:1,phase:5},data={kind:"burningOil",...hazardTiming("burningOil",dropped)};
  assert.equal(phaseStamp(dropped),4);
  assert.equal(hazardState(data,dropped).kind,"oil");
  assert.equal(hazardState(data,{turn:2,phase:1}).kind,"burningOil");
  assert.equal(hazardState(data,{turn:6,phase:5}).kind,"burningOil");
  const smoke=hazardState(data,{turn:7,phase:1});assert.equal(smoke.kind,"smoke");
  assert.equal(hazardState(smoke,{turn:66,phase:5}).kind,"smoke");
  assert.equal(hazardState(smoke,{turn:67,phase:1}),null);
});

test("ordinary cloud timers preserve phase precision and legacy drawing expirations",()=>{
  const smoke={kind:"smoke",...hazardTiming("smoke",{turn:3,phase:2})};
  assert(hazardState(smoke,{turn:63,phase:1}));assert.equal(hazardState(smoke,{turn:63,phase:2}),null);
  const paint={kind:"paint",...hazardTiming("paint",{turn:3,phase:2})};
  assert(hazardState(paint,{turn:4,phase:5}));assert.equal(hazardState(paint,{turn:5,phase:1}),null);
  assert(hazardState({kind:"oil"},{turn:999,phase:1}));
  assert.equal(hazardState({kind:"paint",expires:2},{turn:3,phase:1}),null);
});
test("mine, spike and oil mechanics keep distinct trigger and damage effects",()=>{
  assert.equal(zoneEffect("mine",{roll:4}).underbodyDamage,"2d6");
  assert.equal(zoneEffect("mine",{roll:3,adjacent:true}).consumed,false);
  assert.equal(zoneEffect("spikes",{roll:2,solid:true}).tireHalf,true);
  assert.equal(zoneEffect("oil").hazard,0);assert.equal(zoneEffect("oil").road,2);
  assert.equal(zoneEffect("paint").painted,true);
});
test("visibility uses cloud length and does not double-count overlapping clouds",()=>{
  const first=counterCorners({x:0,y:0,rotation:0},1,1),second=counterCorners({x:0.25,y:0,rotation:0},1,1);
  assert.equal(cloudDistance({x:-2,y:0},{x:2,y:0},[first]),1);
  assert.equal(cloudDistance({x:-2,y:0},{x:2,y:0},[first,second]),1.25);
  assert.equal(rayIntersection({x:0,y:3,rotation:0},first),2.5);
});
