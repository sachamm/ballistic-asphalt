// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import { movementSchedule, nextPhase, braking, changeSpeed, maneuverDifficulty, consumeMovement } from "../module/rules/movement.mjs";
import { controlTarget, controlCheck, crashResult, recoverHandling, reflexBonus } from "../module/rules/handling.mjs";
import { movementPreview, counterCorners, overlaps, inArc } from "../module/rules/geometry.mjs";
import {specialManeuver,specialPreview,specialStep} from "../module/rules/special-movement.mjs";

test("special maneuvers require the turn-start speed, direction and eligible family",()=>{
  const data={kind:"bootlegger",speed:30,turnStartSpeed:30,body:"midsize",angle:-15};
  assert.equal(specialManeuver(data).difficulty,7);assert.equal(specialManeuver(data).direction,-1);
  assert.throws(()=>specialManeuver({...data,turnStartSpeed:40}),/starting the turn/);
  assert.throws(()=>specialManeuver({...data,speed:15}),/20–35/);
  assert.throws(()=>specialManeuver({...data,body:"cycleHeavy"}),/Cycles/);
  assert.throws(()=>specialManeuver({...data,angle:0}),/direction/);
  const stop=specialManeuver({...data,kind:"tStop",speed:35});assert.equal(stop.difficulty,4);assert.equal(stop.crashModifier,2);
});
for(const direction of [-1,1])test(`special maneuver geometry follows the ${direction<0?"left":"right"} diagram alignment`,()=>{
  const origin={x:0,y:0,rotation:0};
  const first=specialPreview(origin,{kind:"bootlegger",direction});
  assert.equal(first.x,0);assert.equal(first.y,-1.25);assert.equal(first.rotation,direction<0?270:90);
  const last=specialPreview(first,{kind:"bootlegger",direction,continuing:true,travelHeading:0});
  assert.equal(last.x,-direction*0.5);assert.equal(last.y,-2.5);assert.equal(last.rotation,180);
  const stop=specialPreview(origin,{kind:"tStop",direction});assert.equal(stop.y,-1.75);assert.equal(stop.x,0);
  const slide=specialPreview(stop,{kind:"tStop",direction,continuing:true,travelHeading:0,distance:0.5});assert.equal(slide.y,-2.25);assert.equal(slide.rotation,stop.rotation);
});
test("sideways stops lose twenty mph per inch and wear only full twenty-mph totals",()=>{
  const operation={kind:"tStop",initialSpeed:35,lost:0};
  const first=specialStep(operation,35);assert.deepEqual(first,{speed:15,wear:1,lost:20,complete:false});
  const second=specialStep({...operation,lost:first.lost},15,0.5);assert.deepEqual(second,{speed:5,wear:0,lost:30,complete:false});
  assert.deepEqual(specialStep({...operation,lost:30},5,0.25),{speed:0,wear:0,lost:35,complete:true});
});

test("Classic movement timing and total distance for every supported speed", () => {
  assert.deepEqual(movementSchedule(30), [1,0,1,0,1]);
  assert.deepEqual(movementSchedule(35), [1,0.5,1,0,1]);
  assert.deepEqual(movementSchedule(65), [2,1,1.5,1,1]);
  assert.deepEqual(movementSchedule(12.5), [1,0,0.25,0,0]);
  for (let speed = -300; speed <= 300; speed += 2.5) assert.equal(movementSchedule(speed).reduce((a,b) => a+b), Math.abs(speed)/10);
  assert.throws(() => movementSchedule(NaN)); assert.throws(() => movementSchedule(301));
});
test("phase rolls into the next second, never phase six", () => {
  assert.deepEqual(nextPhase({turn: 4,phase: 5}), {turn: 5,phase: 1});
  assert.throws(() => nextPhase({turn: 1,phase: 0}));
});
test("speed and maneuver budgets enforce per-turn and fractional restrictions", () => {
  assert.deepEqual(braking(30), {difficulty: 5,tireDamage: "0"});
  assert.equal(braking(45).difficulty, 11);
  assert.throws(() => changeSpeed({speed: 30,target: 40,acceleration: 5,topSpeed: 100}));
  assert.throws(() => changeSpeed({speed: 0,target: -5,acceleration: 5,topSpeed: 100}));
  assert.equal(maneuverDifficulty({kind: "bend",angle: -31,reverse: true}), 4);
  assert.equal(maneuverDifficulty({kind: "drift",distance: 1,drift: -0.5}), 3);
  assert.equal(maneuverDifficulty({kind:"controlledSkid",angle:30,skid:0.75}),5);
  assert.throws(()=>maneuverDifficulty({kind:"controlledSkid",angle:30,skid:0.6}));
  assert.equal(consumeMovement({allowance:0.5},{distance:0.25,kind:"pivot",speed:5}).spent,0.5);
  assert.throws(()=>changeSpeed({speed:0,target:5,acceleration:5,topSpeed:100,previousDirection:-1}));
  assert.throws(() => consumeMovement({allowance: 1.5,spent: 1}, {distance: 1,kind: "bend",speed: 65}));
  assert.throws(() => consumeMovement({allowance: 2,spent: 1,maneuvered: true}, {distance: 1,kind: "bend",speed: 60}));
});
test("control uses updated handling and one die; impossible outcomes do not become successes", () => {
  assert.equal(controlTarget(60, -2), 2); assert.equal(controlTarget(60, -3), 3);
  assert.equal(controlTarget(300, 6), 3); assert.equal(controlTarget(300, 1), 7);
  assert.equal(controlCheck({speed: 60,handling: 1,difficulty: 3,roll: 1}).success, false);
  assert.equal(controlCheck({speed: 60,handling: 1,difficulty: 3,roll: 2}).success, true);
  assert.equal(controlCheck({speed: 90,handling: -6,difficulty: 1,roll: 6}).success, false);
  assert.equal(recoverHandling({handling: -6,handlingClass: 2,skill: 1}), -3);
  assert.equal(reflexBonus(5, 1), 2);
});
test("crashes retain mechanical effects without publisher narratives", () => {
  assert.equal(crashResult({dice: 2,speed: 40,difficulty: 3}).distance, 0.25);
  assert.equal(crashResult({dice: 8,speed: 40,difficulty: 3}).kind, "skid");
  assert.equal(crashResult({dice: 12,speed: 150,difficulty: 6}).kind, "vault");
  assert.equal(crashResult({table: 2,dice: 9,speed: 40,difficulty: 3}).followup, true);
});
test("geometry preserves physical counter shape and turning corner", () => {
  const origin = {x: 0,y: 0,rotation: 0};
  assert.deepEqual(movementPreview(origin, {distance: 1}), {x: 0,y: -1,rotation: 0});
  assert.deepEqual(movementPreview(origin, {kind: "drift",distance: 1,drift: -0.5}), {x: -0.5,y: -1,rotation: 0});
  const bend = movementPreview(origin, {kind: "bend",angle: 90});
  assert.equal(bend.rotation, 90); assert(Math.abs(bend.x - 0.75) < 1e-9); assert(Math.abs(bend.y + 0.75) < 1e-9);
  assert(overlaps(counterCorners(origin), counterCorners({x: 0.4,y: 0,rotation: 90})));
  assert(!overlaps(counterCorners(origin), counterCorners({x: 3,y: 0,rotation: 90})));
  assert(inArc(origin, {x: 0,y: -5}, "front")); assert(!inArc(origin, {x: 0,y: -5}, "rear"));
});
