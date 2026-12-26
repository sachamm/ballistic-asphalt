// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37 (with the to-hit table and p. 38): fire at a pedestrian in
// rubble is at -4 (-5 prone), and a pedestrian firing from rubble is braced
// (+1). Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {pedestrianTarget,rubbleBraced} from "../module/rules/pedestrians.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,gun,RegionDocument} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function rubble(name,shape,extra={}) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain:{kind:"rubble"}}},...extra});
  scene.regions.push(region);return region;
}
// The target stands centred at (0.25, 0.5) in, the firer at (0.25, 4.5) in.
const AT_TARGET=rect(0,0,100,100),AT_FIRER=rect(0,400,100,100);
async function duel({targetCover="open",firerCover="open"}={}) {
  const p=driver("Firer"),q=driver("Target");
  p.system.pedestrian={pace:"stationary",cover:firerCover};q.system.pedestrian={pace:"stationary",cover:targetCover};q.system.bodyArmor.value=30;
  game.actors.push(p,q);token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"rifle"});const weapon=p.items[0];
  await command("start");
  return {p,q,target,fire:()=>command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10})};
}

test("the rules: -4 standing and -5 prone in rubble, GM cover first, melee without the -4, and +1 braced",()=>{
  const at=(pedestrian,options)=>pedestrianTarget({pedestrian},options).modifier;
  assert.equal(at({},{inRubble:true}),-4);
  assert.equal(at({cover:"rubble"}),-4,"the GM's rubble cover counts too");
  assert.equal(at({prone:true},{inRubble:true}),-5);
  assert.equal(at({prone:true}),-1);
  assert.equal(at({cover:"peeking"},{inRubble:true}),-3,"the GM's other cover choices keep their own effect");
  assert.equal(at({cover:"peeking",prone:true}),-3,"head up behind cover is -6 in all, lying down or not");
  assert.equal(at({cover:"peeking"},{fire:false}),-2,"a melee strike is not a shot");
  assert.equal(pedestrianTarget({pedestrian:{cover:"safe"}},{inRubble:true}).blocked,true);
  assert.equal(at({},{inRubble:true,fire:false}),0,"melee is not being fired on");
  assert.equal(at({prone:true},{inRubble:true,fire:false}),-5);
  assert.equal(rubbleBraced({pedestrian:{}},{inRubble:true}),1);
  assert.equal(rubbleBraced({pedestrian:{cover:"rubble"}}),1);
  assert.equal(rubbleBraced({pedestrian:{cover:"peeking"}},{inRubble:true}),0);
  assert.equal(rubbleBraced({pedestrian:{}}),0);
});

test("hand-weapon fire at a pedestrian standing in a rubble Region is at -4",async()=>{
  const {fire}=await duel();
  rubble("Collapsed store",AT_TARGET);
  const report=await fire();
  assert.match(report,/"other":6[,}]/);
  assert.doesNotMatch(report,/"braced"/);
});

test("the same shot at a pedestrian outside rubble, or in rubble on another floor, has no rubble penalty",async()=>{
  const {fire}=await duel();
  rubble("Upper floor rubble",AT_TARGET,{elevation:{bottom:20,top:30}});
  assert.match(await fire(),/"other":10[,}]/);
});

test("a pedestrian firing from a rubble Region is braced (+1)",async()=>{
  const {fire}=await duel();
  rubble("Fallen wall",AT_FIRER);
  const report=await fire();
  assert.match(report,/"braced":1/);
  assert.match(report,/"other":10[,}]/,"the firer's rubble does not penalise the target");
});

test("the GM's rubble cover alone applies both effects",async()=>{
  const {fire}=await duel({targetCover:"rubble",firerCover:"rubble"});
  const report=await fire();
  assert.match(report,/"other":6[,}]/);
  assert.match(report,/"braced":1/);
});

test("vehicle gunfire at a pedestrian standing in rubble is at -4",async()=>{
  const p=driver("Driver"),q=driver("Pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=30;
  game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;const weapon=await gun(a);
  await command("start");
  rubble("Collapsed store",AT_TARGET);
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});
  assert.match(report,/"other":6[,}]/);
  assert.doesNotMatch(report,/"braced"/,"a vehicle gunner is not a braced pedestrian");
});

test("melee: prone in a rubble Region is -5, standing in it adds nothing",async()=>{
  for(const [prone,expected] of [[true,/"other":-5[,}]/],[false,/"other":0[,}]/]]) {
    resetGameplay();
    const p=driver("Brawler"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary",prone};q.system.bodyArmor.value=10;
    game.actors.push(p,q);const foot=token(p,0,400,0),target=token(q,25,400,0);canvas.scene=scene;
    await command("start");target.x=foot.x+25;target.y=foot.y;
    rubble("Rubble heap",rect(target.x,target.y,50,100));
    assert.match(await command("meleeAttack",p,{targetUuid:target.uuid}),expected);
  }
});

test("a tripod operator firing from a rubble Region is braced (+1)",async()=>{
  const operator=driver("Tripod operator"),far=driver("Far target");
  operator.system.campaign={funds:3000,log:[]};operator.system.pedestrian={pace:"stationary"};far.system.pedestrian={pace:"stationary"};far.system.bodyArmor={value:20,max:20};
  game.actors.push(operator,far);token(operator,0,3000,0);const target=token(far,0,0,0);canvas.scene=scene;
  await command("buyTripod",operator,{preset:"gun"});const tripod=operator.items.at(-1);
  await command("changeTripod",operator,{itemId:tripod.id,mode:"laidDown"});
  await command("start");
  rubble("Fallen wall",rect(0,3000,100,100));
  const report=await command("fireTripod",operator,{itemId:tripod.id,targetUuid:target.uuid,modifier:10});
  assert.match(report,/"braced":1/);
  assert.match(report,/"other":10[,}]/);
});
