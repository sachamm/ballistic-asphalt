// SPDX-License-Identifier: GPL-3.0-only
// Issue #9: every flamethrower shot leaves a 1 by 1/2 inch smoke cloud along the line of fire (Classic pp. 32, 56),
// from the firer's edge 1 inch toward the target (Sacha, 2026-12-25).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {flameSmoke,makesFlameSmoke} from "../module/rules/flame-smoke.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const near=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-6,`${label}: ${actual}, expected ${expected}`);
const field=(index=0)=>{const drawing=scene.drawings[index],{width,height}=drawing.shape;return {x:(drawing.x+width/2)/100,y:(drawing.y+height/2)/100,rotation:drawing.rotation,width,height,hazard:drawing.flags["ballistic-asphalt"].hazard,levels:drawing.levels};};
// A car facing north, its counter x 0-0.5, y 4-5 in, so its center is (0.25, 4.5) and its front edge y = 4.
async function shooter(preset="flame") {
  const p=driver("Gunner"),a=vehicle("Flame car",p);game.actors.push(p,a);const own=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const weapon=a.items.at(-1);
  return {p,a,own,weapon};
}
function victim(x,y,name="Target") {const q=driver(`${name} driver`),b=vehicle(name,q);game.actors.push(q,b);return token(b,x,y,0);}
const fire=(car,target,extra={})=>command("attack",car.a,{itemId:car.weapon.id,person:car.p.id,targetUuid:target.uuid,...extra});

test("the cloud starts at the firing counter's edge and runs 1 inch along the bearing",()=>{
  const counter={pose:{x:5,y:5,rotation:0},length:1,width:0.5};
  let smoke=flameSmoke(counter,{x:5,y:0});
  assert.equal(smoke.bearing,0);near(smoke.center.x,5,"x");near(smoke.center.y,4,"y: half an inch past the front edge");
  smoke=flameSmoke(counter,{x:9,y:5});
  assert.equal(smoke.bearing,90);near(smoke.center.x,5.75,"half an inch past the side");near(smoke.center.y,5,"y");
  smoke=flameSmoke(counter,{x:5,y:5});
  assert.equal(smoke.bearing,0,"no direction: straight ahead");
});

test("only flamethrowers make this cloud",()=>{
  for(const key of ["flame","heavyFlame","lightFlame"])assert.equal(makesFlameSmoke(PRESETS[key].system),true,key);
  for(const key of ["gun","burningOil","flameStreamer","laser","smoke"])assert.equal(makesFlameSmoke(PRESETS[key].system),false,key);
});

for(const modifier of [20,-20])test(`a ${modifier>0?"hit":"miss"} leaves one minute of ordinary smoke along the line of fire`,async()=>{
  const car=await shooter(),target=victim(0,0);await command("start");
  const report=await fire(car,target,{modifier});
  assert.match(report,modifier>0?/: hit/:/: miss/);assert.match(report,/Its smoke cloud lies along the line of fire\.$/);
  assert.equal(scene.drawings.length,1);
  const smoke=field();
  near(smoke.x,0.25,"x");near(smoke.y,3.5,"y");near(smoke.rotation,0,"rotation");
  assert.deepEqual([smoke.width,smoke.height],[50,100]);
  assert.deepEqual([smoke.hazard.kind,smoke.hazard.expiresPhase],["smoke",300]);
  assert.deepEqual([...smoke.levels],["defaultLevel0000"]);
});

test("the shot that makes the cloud is not hampered by it; the next one through it is",async()=>{
  const car=await shooter(),target=victim(0,0);await command("start");
  const visibility=report=>Number(/"visibility":(-?\d+)/.exec(report)?.[1]??0);
  const first=visibility(await fire(car,target));
  for(let i=0;i<5;i++)await command("next");
  assert.equal(visibility(await fire(car,target)),first-2,"one inch of cloud: two half-inch steps");
});

test("a shot that is refused leaves no cloud",async()=>{
  const car=await shooter(),target=victim(0,900);await command("start");
  await assert.rejects(fire(car,target),/firing arc/);
  assert.equal(scene.drawings.length,0);assert.equal(car.weapon.system.ammunition.value,10);
});

test("a cloud the scene refuses is reported for the GM, and the shot stands",async()=>{
  const car=await shooter(),target=victim(0,0);await command("start");
  scene.createEmbeddedDocuments=async()=>[];
  await assert.rejects(fire(car,target),/Its smoke cloud could not be placed\..*place the smoke field at \(0\.25, 3\.5\) by hand/);
  assert.equal(car.weapon.system.ammunition.value,9);
});

test("an automatic flamethrower smokes along its fixed line whether or not anything crosses it",async()=>{
  for(const hit of [true,false]) {
    resetGameplay();
    const car=await shooter();if(hit)victim(0,0);
    car.weapon.system.automatic=true;await command("start");
    let report="";for(let i=0;i<5;i++)report=await command("next");
    assert.match(report,hit?/Its smoke cloud lies/:/unaimed shot spent;.*Its smoke cloud lies/);
    assert.equal(scene.drawings.length,1,String(hit));near(field().x,0.25,"x");near(field().y,3.5,"y");
  }
});

test("an area sweep is one shot: one cloud, toward the middle of the group",async()=>{
  const car=await shooter();
  const walkers=[0,40].map((x,index)=>{const q=driver(`Walker ${index}`);q.system.pedestrian={pace:"stationary"};game.actors.push(q);return token(q,x,100,0);});
  await command("start");
  const report=await command("areaSweep",car.a,{itemId:car.weapon.id,targetUuids:walkers.map(entry=>entry.uuid),modifier:10});
  assert.match(report,/Its smoke cloud lies along the line of fire\.$/);
  assert.equal(scene.drawings.length,1);
  const center=(entry,axis,size)=>(entry[axis]+entry[size]*50)/100,middle=(axis,size)=>walkers.reduce((sum,entry)=>sum+center(entry,axis,size),0)/walkers.length;
  const right=middle("x","width")-0.25,ahead=4.5-middle("y","height");
  assert.ok(right>0.1);near(field().rotation,Math.atan2(right,ahead)*180/Math.PI,"rotation");
});

test("a flamethrower on a tripod smokes from its operator's edge",async()=>{
  const operator=driver("Operator");operator.system.pedestrian={pace:"stationary"};
  game.actors.push(operator);const own=token(operator,0,400,0);canvas.scene=scene;
  const target=victim(0,0);
  await command("setupTripod",operator,{preset:"flame",initialMode:"laidDown"});const tripod=operator.items.at(-1);
  await command("start");
  const report=await command("fireTripod",operator,{itemId:tripod.id,targetUuid:target.uuid,modifier:10});
  assert.match(report,/Its smoke cloud lies along the line of fire\.$/);
  const edge=own.y/100,smoke=field();
  assert.equal(scene.drawings.length,1);assert.equal(smoke.hazard.kind,"smoke");
  assert.ok(Math.abs(Math.hypot(smoke.x-(own.x/100+own.width/2),smoke.y-(edge+own.height/2))-(0.5+own.height/2))<0.03,"half an inch past the operator's edge");
});
