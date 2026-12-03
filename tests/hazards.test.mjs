import {test} from "node:test";
import assert from "node:assert/strict";
import {zoneContact,zoneEffect,cloudDistance} from "../module/rules/hazards.mjs";
import {counterCorners,rayIntersection} from "../module/rules/geometry.mjs";
test("road contact detects crossings even when both endpoints are outside",()=>{
  const zone={pose:{x:0,y:0,rotation:0},length:0.5,width:0.5};
  assert(zoneContact([{x:-2,y:0,rotation:90},{x:2,y:0,rotation:90}],1,0.5,zone));
  assert(!zoneContact([{x:-2,y:3,rotation:90},{x:2,y:3,rotation:90}],1,0.5,zone));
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
