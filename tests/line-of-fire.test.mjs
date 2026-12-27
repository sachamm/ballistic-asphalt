// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 25: a line of fire starts at the weapon's own side and may end at any part of the target's counter
// (Sacha's ruling of 2026-12-25, issue #34).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,outOfArc,reachesCounter} from "../module/rules/line-of-fire.mjs";
import {firstBlocking} from "../module/rules/shot-conditions.mjs";
import {flameSmoke} from "../module/rules/flame-smoke.mjs";
import {counterCorners} from "../module/rules/geometry.mjs";
import {pointInPolygon} from "../module/rules/terrain.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene,phases} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const round=({x,y})=>[Number(x.toFixed(4)),Number(y.toFixed(4))];
const modifiersOf=report=>JSON.parse(/modifiers (\{[^}]*\})/.exec(report)[1]);

test("a weapon fires from the middle of its own side, a turret and a person on foot from the middle of the counter",()=>{
  const car={pose:{x:10,y:10,rotation:0},length:1,width:0.5},from=(mount,options)=>round(firingPoint(car,mount,options));
  assert.deepEqual(["front","rear","left","right","turret",""].map(mount=>from(mount)),[[10,9.5],[10,10.5],[9.75,10],[10.25,10],[10,10],[10,10]]);
  // Facing east, its left side is to the north.
  assert.deepEqual(round(firingPoint({...car,pose:{x:10,y:10,rotation:90}},"left")),[10,9.75]);
  // Each half of a long vehicle's side has its own middle.
  const bus={pose:{x:10,y:10,rotation:0},length:4,width:0.5};
  assert.deepEqual(["front","left","leftBack","right","rightBack"].map(mount=>round(firingPoint(bus,mount,{long:true}))),[[10,8],[9.75,9],[9.75,11],[10.25,9],[10.25,11]]);
});

test("the parts of a counter start with its middle, reach its corners and all lie on it",()=>{
  const car={pose:{x:3,y:4,rotation:30},length:1,width:0.5},parts=counterParts(car),corners=counterCorners(car.pose,1,0.5);
  assert.deepEqual(parts[0],{x:3,y:4});assert.equal(parts.length,15);
  assert.ok(parts.every(part=>pointInPolygon(part,corners)));
  for(const corner of corners)assert.ok(parts.some(part=>Math.hypot(part.x-corner.x,part.y-corner.y)<0.001));
});

test("the first free line is taken, a line that costs something only when none is free, and otherwise the best reason is given",()=>{
  const line=(...answers)=>chooseLine(answers.map((_,index)=>index),index=>{const answer=answers[index];if(answer instanceof Error)throw answer;return answer;});
  const free={at:"free",worse:false},costly={at:"costly",worse:true},blocked=new Error("blocked"),arc=outOfArc("arc");
  assert.equal(line({at:"dear",worse:2},{at:"cheap",worse:1},blocked).at,"cheap");
  assert.equal(line(blocked,costly,free),free);assert.equal(line(costly,blocked),costly);
  assert.throws(()=>line(arc,blocked,arc),/blocked/);assert.throws(()=>line(arc,arc),/arc/);
  const unread=Object.assign(new Error("walls"),{wallsUnreadable:true});assert.throws(()=>line(unread,free),/walls/);
});

test("a vehicle touching the firing side blocks, and one that touches it elsewhere or ends at the line's end does not",()=>{
  const ray={x:0,y:9.5,rotation:0},car=(x,y)=>({pose:{x,y,rotation:0},length:1,width:0.5}),blocks=counter=>Boolean(firstBlocking({ray,range:5,counters:[counter],source:car(0,10),target:car(0,4.5)}));
  assert.equal(blocks(car(0,9)),true);assert.equal(blocks(car(0.5,10)),false);assert.equal(blocks(car(0,4)),false);
  // It blocks even when the line would end within its own counter.
  assert.equal(Boolean(firstBlocking({ray,range:0.6,counters:[car(0,9)],source:car(0,10)})),true);
});

test("a line meets a counter that touches its start at no distance, on the near side",()=>{
  const car=(x,y,rotation=0)=>({pose:{x,y,rotation},length:1,width:0.5});
  assert.equal(reachesCounter({x:0,y:9.5,rotation:0},car(0,9)),0);
  assert.equal(reachesCounter({x:0,y:9.5,rotation:0},car(0,9.2)),0,"already over the start");
  assert.equal(Number(reachesCounter({x:0,y:9.5,rotation:0},car(0,7)).toFixed(6)),2);
  assert.equal(reachesCounter({x:0,y:9.5,rotation:0},car(3,7)),Infinity);
});

test("a flamethrower's cloud starts at the weapon's side and runs along the line of fire",()=>{
  const counter={pose:{x:5,y:5,rotation:0},length:1,width:0.5},smoke=flameSmoke(counter,{x:8,y:1.5},{x:5,y:4.5});
  assert.equal(Number(smoke.bearing.toFixed(6)),45);
  assert.deepEqual(round(smoke.center),[5.3536,4.1464]);
  // At a target touching a rear weapon's side the point gives no direction: the line's own heading does.
  assert.deepEqual(round(flameSmoke(counter,{x:5,y:5.5},{x:5,y:5.5},180).center),[5,6]);
});

// The gunner's car at (4.25, 12.5) inches faces up the scene; the target's middle is 4 inches ahead, or `x` to the right.
async function duel({x=400,y=800,mount="front",setup=()=>{}}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.mount=mount;
  if(mount==="turret")await a.createEmbeddedDocuments("Item",[{name:"Turret",type:"component",system:{kind:"turret",durability:{value:1,max:1}}}]);
  const source=token(a,400,1200,0),target=token(b,x,y,0);canvas.scene=scene;
  const f={p,q,a,b,weapon,source,target};await setup(f);await command("start");
  return {...f,fire:(extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,...extra})};
}
const block=(f,name,x,y)=>{const pilot=driver(`${name} pilot`),car=vehicle(name,pilot);game.actors.push(pilot,car);return token(car,x,y,0);};

test("range runs from the front of the car for a front weapon and from its middle for a turret",async()=>{
  assert.equal(modifiersOf(await (await duel()).fire()).range,0,"three and a half inches");
  resetGameplay();
  assert.equal(modifiersOf(await (await duel({mount:"turret"})).fire()).range,-1,"four inches");
});

test("a car half behind another can still be fired on; one wholly hidden cannot, and nothing is spent",async()=>{
  // The blocker covers the line to the target's middle, but its right side shows.
  let f=await duel({setup:f=>{block(f,"Cover",370,1000);}});
  assert.match(await f.fire(),/→ Target/);
  resetGameplay();
  f=await duel({setup:f=>{block(f,"Cover",400,1050);}});
  await assert.rejects(f.fire(),/Cover blocks the firing line/);
  assert.equal(f.weapon.system.ammunition.value,20);assert.equal(saved.pending.length,0);
});

test("a target whose corner is in the arc can be fired on though its middle is not",async()=>{
  // Middle at ~30 degrees off the bow (outside the 1"x0.5" ±26.565° front diagonal), nearest corner inside; further round nothing is (issue #839).
  let f=await duel({x:630,y:800});assert.match(await f.fire(),/→ Target/);
  resetGameplay();f=await duel({x:670,y:800});await assert.rejects(f.fire(),/outside the weapon's firing arc/);
});

test("a turret fires past a low vehicle at the part that shows rather than over it at -2",async()=>{
  const f=await duel({mount:"turret",setup:f=>{f.a.system.design.body="van";f.b.system.design.body="van";const low=block(f,"Low",370,1000);low.actor.system.design.body="compact";}});
  assert.equal(modifiersOf(await f.fire()).shootOver,undefined);
});

test("an unaimed shot meets a car touching the weapon's side at no distance",async()=>{
  const f=await duel({y:1100});f.weapon.system.automatic=true;
  const report=await phases(5);
  assert.match(String(report),/Shooter, Test gun → Target/);assert.equal(modifiersOf(String(report)).range,4);
});

test("a hand weapon fired from aboard starts at the side fired through",async()=>{
  const p=driver("Driver"),r=driver("Passenger"),q=driver("Target pilot"),a=vehicle("Car",p),b=vehicle("Target",q);game.actors.push(p,q,r,a,b);
  a.system.crew.push({actorId:r.id,role:"passenger"});
  await command("setupPersonal",r,{preset:"rifle"});const rifle=r.items.at(-1);
  // Middles 4.1 inches apart: 3.85 from the left side.
  const source=token(a,810,400,0),target=token(b,400,400,0);canvas.scene=scene;await command("start");
  const report=await command("personalAttack",r,{itemId:rifle.id,carrierTokenUuid:source.uuid,targetUuid:target.uuid,firingSide:"left"});
  assert.equal(modifiersOf(report).range,0);
});

test("a vehicle's grenade launcher fires from its own side",async()=>{
  const p=driver("Launcher crew"),a=vehicle("Launch car",p);game.actors.push(p,a);const source=token(a,400,1200,0);canvas.scene=scene;
  await command("preset",a,{preset:"grenadeLauncher"});const launcher=a.items.at(-1);launcher.system.mount="front";await command("loadGrenadeLauncher",a,{itemId:launcher.id,rounds:["fragmentation"]});await command("start");
  await command("fireGrenadeLauncher",a,{itemId:launcher.id,tokenUuid:source.uuid,person:p.id,x:4.25,y:8.1});
  assert.deepEqual(round(saved.grenades[0].origin),[4.25,12]);assert.equal(Math.abs(saved.grenades[0].modifiers.range),0,"3.9 inches");
});

test("a shot at a target beyond the weapon's range still goes off, and misses",async()=>{
  const f=await duel();f.weapon.system.maxRange=2;
  assert.match(await f.fire({modifier:20}),/: miss/);
});

test("a target wholly on the wrong side is refused for its arc, even when part of it is also out of range",async()=>{
  const p=driver("Driver"),r=driver("Passenger"),q=driver("Target pilot"),a=vehicle("Car",p),b=vehicle("Target",q);game.actors.push(p,q,r,a,b);
  a.system.crew.push({actorId:r.id,role:"passenger"});
  await command("setupPersonal",r,{preset:"rifle"});const rifle=r.items.at(-1);
  // To the right, its middle 19.75 inches from the car's left side and its far edge at 20.
  const source=token(a,400,400,0),target=token(b,2345,400,0);canvas.scene=scene;await command("start");
  const fire=firingSide=>command("personalAttack",r,{itemId:rifle.id,carrierTokenUuid:source.uuid,targetUuid:target.uuid,firingSide});
  await assert.rejects(fire("left"),/selected vehicle side arc/);
  assert.match(await fire("right"),/→ Target/);
});

test("an edge exactly at maximum range, or a corner exactly on the arc's edge, can be hit",async()=>{
  // The near edge is three inches from the front of the car.
  let f=await duel();f.weapon.system.maxRange=3;assert.match(await f.fire({modifier:20}),/: hit/);
  resetGameplay();f=await duel();f.weapon.system.maxRange=2.99;assert.match(await f.fire({modifier:20}),/: miss/);
  // Its far left corner is 4.5 inches ahead and 2.25 to the right (exact 1"x0.5" corner diagonal), then a hundredth further round (issue #839).
  resetGameplay();f=await duel({x:650});assert.match(await f.fire(),/→ Target/);
  resetGameplay();f=await duel({x:651});await assert.rejects(f.fire(),/outside the weapon's firing arc/);
});

test("range goes by the edge itself at any heading, and the line ends inside the counter",()=>{
  for(const rotation of [0,30,90,217]) {
    const pose={x:3,y:4,rotation},parts=counterParts({pose,length:1,width:0.5});
    assert.equal(lineLength(pose,parts.reduce((far,part)=>lineLength(pose,part)>lineLength(pose,far)?part:far)),lineLength({x:0,y:0},{x:0.5,y:0.25}));
    assert.ok(parts.every(part=>pointInPolygon(justInside(part,pose),counterCorners(pose,0.9995,0.49975))));
  }
  assert.deepEqual(justInside({x:3,y:4},{x:3,y:4}),{x:3,y:4});
});

test("a fault in the program is not taken for a refused line",()=>{
  assert.throws(()=>chooseLine([1,2],point=>{if(point===1)throw new TypeError("fault");return {};}),/fault/);
});
