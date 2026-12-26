// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {pedestrianSpeed,pedestrianAllowance,pedestrianStep,choosePace,tickPedestrian,resting,pedestrianSize,pedestrianTarget} from "../module/rules/pedestrians.mjs";
const state={id:"test",active:true,turn:1,phase:1};
const person={health:{value:3},onFoot:true,pedestrian:{pace:"run"},campaign:{skills:[]}};
test("pedestrian targeting distinguishes prone, rubble, peeking and complete protection",()=>{
  assert.deepEqual(pedestrianTarget({pedestrian:{prone:true}}),{blocked:false,rubble:false,modifier:-1});
  assert.equal(pedestrianTarget({pedestrian:{prone:true,cover:"rubble"}}).modifier,-5);
  assert.equal(pedestrianTarget({pedestrian:{cover:"peeking"}}).modifier,-3);
  assert.equal(pedestrianTarget({pedestrian:{cover:"safe"}}).blocked,true);
});
test("pedestrian movement uses the four-times-speed line and quarter-inch steps",()=>{
  assert.equal(pedestrianSpeed(person),12.5);assert.deepEqual([1,2,3,4,5].map(phase=>pedestrianAllowance(person,{...state,phase})),[0.25,0.25,0.25,0.25,0.25]);
  const trained={...person,campaign:{skills:[{key:"running",level:2}]}};
  assert.equal(pedestrianSpeed(trained),17.5);assert.deepEqual([1,2,3,4,5].map(phase=>pedestrianAllowance(trained,{...state,phase})),[0.5,0.25,0.5,0.25,0.25]);
  assert.equal(pedestrianSpeed({...person,pedestrian:{pace:"sprint"},campaign:{skills:[{key:"running",level:5}]}}),25);
  assert.deepEqual(pedestrianStep({x:1,y:1},1,-1),{x:1.25,y:0.75});assert.throws(()=>pedestrianStep({x:1,y:1},0,0),/adjacent/);
  assert.deepEqual(pedestrianSize(30),{width:0.125,height:0.125});
});
test("prone crawling is limited to phases two and four, and firing ends movement",()=>{
  const crawling={...person,pedestrian:{pace:"crawl",prone:true}};
  assert.deepEqual([1,2,3,4,5].map(phase=>pedestrianAllowance(crawling,{...state,phase})),[0,0.25,0,0.25,0]);
  assert.equal(pedestrianAllowance({...person,lastFired:"test:1"},state),0);
  assert.equal(pedestrianAllowance({...person,pedestrian:{pace:"run",standingUntil:5}},state),0);
  assert.equal(pedestrianAllowance({...person,health:{value:1}},state),0);
});
test("severe irritant exposure uses the distinct three-square crawling limit and unconsciousness removes movement",()=>{
  const exposed={...person,personalEffects:{gasSevere:10},pedestrian:{pace:"crawl",prone:true}};
  assert.deepEqual([1,2,3,4,5].map(phase=>pedestrianAllowance(exposed,{...state,phase})),[0.25,0,0.25,0,0.25]);
  assert.throws(()=>choosePace(exposed,{pace:"run",speed:10},state),/only crawling/);
  assert.equal(pedestrianSpeed({...exposed,personalEffects:{unconscious:10}}),0);
});
test("sprinting lasts ten seconds, permits ten seconds running and requires proportional rest",()=>{
  const sprint=tickPedestrian({pace:"sprint"},50);assert.equal(sprint.pace,"run");assert.equal(sprint.sprintPhases,50);
  const debt=tickPedestrian(sprint,50);assert.equal(debt.pace,"rest");assert(resting(debt));
  const almost=tickPedestrian(debt,24);assert(resting(almost));
  const rested=tickPedestrian(almost);assert(!resting(rested));assert.equal(rested.sprintPhases,0);
  const short=tickPedestrian({pace:"sprint"},30),early={...short,pace:"rest",restPhases:0};
  assert(resting(tickPedestrian(early,14)));assert(!resting(tickPedestrian(early,15)));
  assert(resting({pace:"rest",sprintPhases:5,restPhases:2}));assert(!resting({pace:"rest",sprintPhases:5,restPhases:3}));
  assert.equal(tickPedestrian({pace:"stationary",sprintedPhase:true},1).sprintPhases,1);
});
test("pace changes cannot cancel mandatory rest or turn a prone character into a runner",()=>{
  assert.throws(()=>choosePace({...person,pedestrian:{pace:"rest",sprintPhases:10,restPhases:4}},{pace:"run",speed:12.5},state),/required rest/);
  assert.throws(()=>choosePace({...person,pedestrian:{prone:true}},{pace:"run",speed:12.5},state),/Stand up/);
  assert.throws(()=>choosePace(person,{pace:"crawl"},state),/Drop prone/);
  assert.throws(()=>choosePace(person,{pace:"run",speed:15},state),/Running speed/);
  assert.throws(()=>choosePace({...person,pedestrian:{phase:"test:1:1",spent:0.25}},{pace:"sprint"},state),/before moving/);
});
