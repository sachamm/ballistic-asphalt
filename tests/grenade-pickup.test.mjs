// SPDX-License-Identifier: GPL-3.0-only
// Picking up a live timed grenade and throwing it (Sacha's house rule of
// 2026-12-23, issue #17): only a person on foot, only a timed grenade, within
// the obstacle pick-up reach; one action, no roll to pick it up, a normal
// throw, and the original timer keeps running. A timer that runs out while it
// is held sets it off in the holder's hands.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {grenadeInReach,grenadePickupRefusal,timerEndsWhileHeld} from "../module/rules/grenade-pickup.mjs";
import {liveGrenadeRows} from "../module/sheets/grenade-availability.mjs";
import {liveGrenadeChoices} from "../module/services/gameplay.mjs";

beforeEach(resetGameplay);
const now=()=>(saved.turn-1)*5+saved.phase-1;
function landingDice(first,second) {
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=first+second;this.dice=[{results:[{result:first,active:true},{result:second,active:true}]}];}return this;}};
}
// Thrower A at (0.375, 4.625) throws a 3-second fragmentation grenade that lands
// exactly at `at`; picker B stands at (0.375, 1.625). Both are on foot.
async function liveGrenade(at={x:0.375,y:1.5},targetOffset=0) {
  const a=driver("Thrower"),b=driver("Picker");for(const p of [a,b])p.system.pedestrian={pace:"stationary"};
  game.actors.push(a,b);token(a,0,400,0);const bToken=token(b,0,100,0);canvas.scene=scene;
  await command("setupPersonal",a,{preset:"blastGrenade"});const item=a.items.at(-1);
  await command("setGrenadeTimer",a,{itemId:item.id,delay:3});
  await command("start");landingDice(6,6);
  await command("throwGrenade",a,{itemId:item.id,targetOffset,...at});await phases(5);
  const grenade=saved.grenades[0];assert.equal(grenade.status,"landed");assert.deepEqual(grenade.position,at);
  return {a,b,bToken,grenade};
}

test("a pedestrian in reach picks up a live timed grenade and throws it with one action; the timer keeps running",async()=>{
  const {a,b,grenade}=await liveGrenade(),timer=grenade.detonatesAt;
  const report=await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  assert.match(report,/^Picker: picked up the fragmentation grenade and threw it; landing roll in five phases; its timer keeps running\.$/);
  const flying=saved.grenades[0];
  assert.equal(flying.status,"flying");assert.equal(flying.actor,b.uuid);assert.equal(flying.detonatesAt,timer);assert.equal(flying.pickedUp,true);
  assert.deepEqual(flying.origin,{x:0.375,y:1.625});assert.equal(flying.activatedAt,now());assert.equal(flying.landsAt,now()+5);
  assert.equal(b.system.lastFired,`${saved.id}:${saved.turn}`);
  // One action a turn: a second pick-up is refused.
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5}),/firing action/);
  await phases(timer-now()+1);
  assert.equal(saved.grenades.length,0);assert.deepEqual(saved.grenadeHistory.at(-1).position,{x:0.375,y:4.5});
  assert.equal(b.system.health.value,3);assert.equal(a.system.health.value,0);
});

test("a hook-cancelled action write leaves the grenade where it lies",async()=>{
  const {b,grenade}=await liveGrenade(),before=structuredClone(saved.grenades[0]);
  b.update=async()=>undefined;
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5}),/cancelled before the action saved; nothing changed/);
  assert.deepEqual(saved.grenades[0],before);
});

test("a pick-up places the grenade without a landing roll in an adjacent square, as any on-foot throw",async()=>{
  const {b,grenade}=await liveGrenade();
  const report=await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.625,y:1.625});
  assert.match(report,/picked up the fragmentation grenade and placed it without a landing roll; its timer keeps running\./);
  assert.equal(saved.grenades[0].status,"landed");assert.deepEqual(saved.grenades[0].position,{x:0.625,y:1.625});
});

test("a grenade out of reach, in flight, inside a vehicle or for a seated character can't be picked up",async()=>{
  const {b,grenade}=await liveGrenade({x:0.375,y:1});
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5}),/out of reach/);
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:"none",x:0.375,y:4.5}),/live grenade lying on the ground/);
  assert.equal(b.system.lastFired,"");assert.equal(saved.grenades[0].actor,grenade.actor);
  saved.grenades[0].status="flying";
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5}),/in flight/);
  const d=driver("Seated"),car=vehicle("Car",d);d.system.onFoot=false;d.system.seatedVehicle=car.uuid;game.actors.push(d,car);
  await assert.rejects(command("pickUpGrenade",d,{grenadeId:grenade.id,x:0.375,y:4.5}),/Only a person on foot/);
});

test("a grenade picked up as its timer runs out goes off in the holder's hands with full effect, cover or not",async()=>{
  const {b,grenade}=await liveGrenade();
  await phases(grenade.detonatesAt-now());assert.equal(now(),grenade.detonatesAt);
  b.system.pedestrian={...b.system.pedestrian,cover:"safe"};
  const report=await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  assert.match(report,/its timer runs out at the end of this phase, before it can be thrown; it goes off in Picker's hands/);
  assert.equal(saved.grenades[0].heldBy,b.uuid);assert.deepEqual(saved.grenades[0].position,{x:0.375,y:1.625});
  // Nobody can take a held grenade from the holder, and no sheet offers it.
  const c=driver("Snatcher");c.system.pedestrian={pace:"stationary"};game.actors.push(c);const cToken=token(c,0,100,0);saved.participants.push(c.uuid);
  assert.deepEqual(liveGrenadeChoices(cToken,saved),[]);
  await assert.rejects(command("pickUpGrenade",c,{grenadeId:grenade.id,x:0.375,y:4.5}),/already in someone's hands/);
  assert.equal(saved.grenades[0].heldBy,b.uuid);
  await phases(1);
  assert.equal(saved.grenades.length,0);assert.deepEqual(saved.grenadeHistory.at(-1).position,{x:0.375,y:1.625});assert.equal(saved.grenadeHistory.at(-1).completedAt,grenade.detonatesAt);
  await phases(1);
  assert.equal(b.system.health.value,0);
});

test("a held grenade goes off where its holder is when the timer runs out",async()=>{
  const {b,bToken,grenade}=await liveGrenade();
  await phases(grenade.detonatesAt-now());
  await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  // Knocked back before the phase ends: it goes off at the counter, not where it was picked up.
  bToken.y=200;
  await phases(1);
  const at=saved.grenadeHistory.at(-1).position;assert.equal(at.x,0.375);assert.ok(at.y>1.625+0.4,`went off at ${JSON.stringify(at)}`);assert.equal(saved.grenadeHistory.at(-1).completedAt,grenade.detonatesAt);
  await phases(1);assert.equal(b.system.health.value,0);
});

test("a held grenade whose holder has no counter left goes off where it was picked up",async()=>{
  const {b,bToken,grenade}=await liveGrenade();
  await phases(grenade.detonatesAt-now());
  await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  await scene.deleteEmbeddedDocuments("Token",[bToken.id]);
  const report=await phases(1);
  assert.match(report,/its holder has no counter on its scene; it goes off where it was picked up/);
  assert.deepEqual(saved.grenadeHistory.at(-1).position,{x:0.375,y:1.625});
});

test("a holder who boards a vehicle before the timer runs out takes it inside that vehicle",async()=>{
  const {b,grenade}=await liveGrenade();
  const d=driver("Driver"),car=vehicle("Escape car",d);d.system.onFoot=false;d.system.seatedVehicle=car.uuid;game.actors.push(d,car);token(car,800,400,0);
  await phases(grenade.detonatesAt-now());
  await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  b.system.onFoot=false;b.system.seatedVehicle=car.uuid;car.system.crew.push({actorId:b.id,role:"passenger"});
  const report=await phases(1);
  assert.match(report,/went off inside Escape car/);assert.equal(saved.grenadeHistory.at(-1).insideVehicle,car.uuid);
  await phases(1);assert.equal(b.system.health.value,0);assert.equal(d.system.health.value,0);
});

test("a grenade thrown late in its timer comes down and goes off when the timer runs out",async()=>{
  const {b,grenade}=await liveGrenade(),timer=grenade.detonatesAt;
  await phases(timer-now()-2);
  const report=await command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5});
  assert.match(report,/threw it; its timer keeps running and runs out before it lands, so it comes down, with its landing roll, and goes off at the end of the phase 2 phases from now/);
  await phases(3);
  assert.equal(saved.grenades.length,0);assert.equal(saved.grenadeHistory.at(-1).completedAt,timer);assert.deepEqual(saved.grenadeHistory.at(-1).position,{x:0.375,y:4.5});
});

test("the sheet offers Pick up and throw for live grenades in reach, with the service's refusal",async()=>{
  const {b,bToken,grenade}=await liveGrenade();
  const rows=()=>liveGrenadeRows({sheetId:"s",person:b,state:saved,grenades:liveGrenadeChoices(bToken,saved)});
  const [row]=rows();
  assert.equal(row.id,grenade.id);assert.match(row.label,/^Live fragmentation grenade in reach; timer ends turn 4, phase 5$/);assert.equal(row.unavailable,"");
  b.system.lastFired=`${saved.id}:${saved.turn}`;
  assert.equal(rows()[0].unavailable,"This character has already used this turn's firing action.");
  await assert.rejects(command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5}),/already used this turn's firing action/);
  bToken.y=600;assert.deepEqual(rows(),[]);
});

test("the pick-up reach is the obstacle reach: strictly inside the 0.75-inch square centred on the pedestrian",()=>{
  const c={x:1.125,y:1.125};
  assert.deepEqual([[1.125,1.125],[1.49,1.49],[1.5,1.125],[0.76,0.76],[0.75,1]].map(([x,y])=>grenadeInReach(c,{x,y})),[true,true,false,true,false]);
  const base={status:"landed",fuse:"timer",scene:"s",position:{x:1,y:1},detonatesAt:9};
  const where={scene:"s",level:null,center:{x:1,y:1}};
  assert.equal(grenadePickupRefusal(base,where),null);
  assert.match(grenadePickupRefusal({...base,fuse:"impact"},where),/Only a timed grenade/);
  assert.match(grenadePickupRefusal({...base,insideVehicle:"Actor.v"},where),/inside a vehicle/);
  assert.match(grenadePickupRefusal({...base,level:"upper"},where),/scene and level/);
  assert.match(grenadePickupRefusal(base,{...where,scene:"t"}),/scene and level/);
  assert.deepEqual([timerEndsWhileHeld(base,8),timerEndsWhileHeld(base,9)],[false,true]);
});

test("pickup checks the landing elevation and the next throw sets its own destination",async()=>{
  const {b,bToken,grenade}=await liveGrenade(undefined,20);
  const toss=()=>command("pickUpGrenade",b,{grenadeId:grenade.id,x:0.375,y:4.5,targetOffset:-20});
  assert.equal(liveGrenadeChoices(bToken).length,0);
  await assert.rejects(toss(),/different elevation/);
  bToken.elevation=20;
  assert.equal(liveGrenadeChoices(bToken).length,1);
  await toss();
  assert.equal(saved.grenades[0].modifiers.height,-2);
  await phases(5);
  assert.equal(saved.grenades[0].elevation,0);
});

test("a grenade landing 45 feet up misses a walker directly below",async()=>{
  const {b,grenade}=await liveGrenade(undefined,45);
  assert.equal(grenade.elevation,45);
  await phases(grenade.detonatesAt-now()+1);
  assert.equal(b.system.health.value,3);
  assert.equal(saved.pending.some(hit=>hit.actorUuid===b.uuid),false);
});
