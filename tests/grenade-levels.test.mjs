// SPDX-License-Identifier: GPL-3.0-only
// Issue #206: a grenade blast affects only targets on the scene level it goes
// off on; a grenade recorded without a level reaches every level. Through the real commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {blastLevels,levelsMeet} from "../module/rules/field-levels.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const GROUND="defaultLevel0000",UPPER="upperLevel000000";
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function obstacle(name,dp,shape,levels=[]) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;region.levels=new Set(levels);
  Object.assign(region.source,{name,shapes:[shape],levels:[...levels],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp}}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
const dpOf=region=>region.source.flags["ballistic-asphalt"]?.terrain?.dp;
// A grenadier on the ground level; an impact-fused grenade thrown at (1.25, 3.75) bursts on landing.
async function grenadier(preset="blastGrenade",{level=GROUND}={}) {
  scene.levels.set(UPPER,{});
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p);
  const t=token(p,100,300,0);t.level=level;canvas.scene=scene;
  await command("setupPersonal",p,{preset,impactFuse:true});
  return {p,item:()=>p.items.find(entry=>entry.system.kind==="personalGrenade")};
}
// A car and a pedestrian beside the landing point, on `level`.
function bystanders(name,level) {
  const q=driver(`${name} driver`),car=vehicle(`${name} car`,q);game.actors.push(q,car);token(car,150,350,0).level=level;
  const w=driver(`${name} walker`);w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,110,380,0).level=level;
  return {car,walker:w};
}
const throwAt=async (p,item)=>command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});

test("the rule: a blast's level set, and level sets that meet",()=>{
  assert.deepEqual(blastLevels(GROUND),[GROUND]);assert.deepEqual(blastLevels(null),[]);assert.deepEqual(blastLevels(undefined),[]);
  assert.equal(levelsMeet([GROUND],new Set([GROUND,UPPER])),true);
  assert.equal(levelsMeet([GROUND],[UPPER]),false);
  assert.equal(levelsMeet([GROUND],[]),true,"a document on every level");
  assert.equal(levelsMeet([],[UPPER]),true,"a blast recorded without a level");
});

test("a thrown grenade records the thrower's level, and its blast hits only counters on that level",async()=>{
  const {p,item}=await grenadier();
  const ground=bystanders("Ground",GROUND),upper=bystanders("Upper",UPPER);
  for(const actor of [ground.car,ground.walker,upper.car,upper.walker])saved.participants?.push(actor.uuid);
  await command("start");
  const report=await throwAt(p,item());
  assert.equal(saved.grenadeHistory.at(-1).level,GROUND);
  assert.match(report,/Ground car, \w+: \d+ queued/);assert.match(report,/Ground walker: \d+ personal damage queued/);
  assert.doesNotMatch(report,/Upper car/);assert.doesNotMatch(report,/Upper walker/);
  assert.equal(saved.pending.some(hit=>[upper.car.uuid,upper.walker.uuid].includes(hit.actorUuid)),false);
});

test("a blast damages a fixed obstacle on its level or on every level, not one on another level",async()=>{
  const {p,item}=await grenadier();
  const upper=obstacle("Upper block",10,rect(100,350,75,75),[UPPER]);
  const ground=obstacle("Ground block",10,rect(100,350,75,75),[GROUND]);
  const every=obstacle("Every-level block",10,rect(100,350,75,75));
  await command("start");
  const report=await throwAt(p,item());
  assert.doesNotMatch(report,/Upper block/);assert.equal(dpOf(upper),10);
  assert.match(report,/Ground block: 3 structural damage, DP 10 to 7/);assert.equal(dpOf(ground),7);
  assert.match(report,/Every-level block: 3 structural damage/);assert.equal(dpOf(every),7);
});

test("a vehicle on another level neither shields a target nor deflects the grenade",async()=>{
  const {p,item}=await grenadier();
  // An upper-level car lies across the line from the burst to the ground walker.
  const r=driver("Shield driver"),shield=vehicle("Shield",r);game.actors.push(r,shield);token(shield,125,330,90).level=UPPER;
  const w=driver("Ground walker");w.system.pedestrian={pace:"stationary"};game.actors.push(w);token(w,110,300,0);
  await command("start");
  const report=await throwAt(p,item());
  assert.match(report,/Ground walker: \d+ personal damage queued/);
  assert.doesNotMatch(report,/Shield/);
});

test("a grenade's smoke or paint cloud records its level",async()=>{
  const {p,item}=await grenadier("smokeGrenade");
  await command("start");
  await throwAt(p,item());
  const cloud=scene.drawings.at(-1);
  assert.equal(cloud.getFlag("ballistic-asphalt","hazard").kind,"smoke");
  assert.deepEqual([...cloud.levels],[GROUND]);
});

test("a grenade recorded without a level still reaches every level",async()=>{
  const {p,item}=await grenadier("blastGrenade",{level:null});
  const upper=bystanders("Upper",UPPER);const block=obstacle("Upper block",10,rect(100,350,75,75),[UPPER]);
  await command("start");
  const report=await throwAt(p,item());
  assert.equal(saved.grenadeHistory.at(-1).level,undefined);
  assert.match(report,/Upper car, \w+: \d+ queued/);assert.match(report,/Upper walker: \d+ personal damage queued/);
  assert.match(report,/Upper block: 3 structural damage/);void block;
});
