// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {grenadeSkill,grenadeSchedule,grenadeDeviation,grenadeDirection,grenadeSquares,grenadePlacement,grenadeLanding,grenadeBounce,grenadeFirstImpact} from "../module/rules/grenades.mjs";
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
