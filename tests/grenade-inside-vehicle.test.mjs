// SPDX-License-Identifier: GPL-3.0-only
// A grenade dropped inside the vehicle it was thrown from (Classic p. 35,
// natural 2 or 3), as Sacha decided on 2026-12-23: an impact grenade goes off
// at once; a timed one can be thrown out by an occupant, else it goes off
// inside. Inside, occupants take its personal damage past the vehicle's armor
// (body armor still counts) and, for blast payloads, every interior component
// takes the full roll.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,gun,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {interiorBlastPayload,interiorComponents,interiorComponentDamage} from "../module/rules/grenade-interior.mjs";
import {grenadePhaseStatus} from "../module/rules/grenades.mjs";
import {insideGrenadeRows} from "../module/sheets/grenade-availability.mjs";

beforeEach(resetGameplay);

// Force the landing 2d6 to a chosen pair of dice; other rolls keep the fixture's 3s.
function landingDice(first,second) {
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=first+second;this.dice=[{results:[{result:first,active:true},{result:second,active:true}]}];}return this;}};
}
// A seated thrower and a seated gunner in a car whose counter centre sits at (4.25, 4.5), heading north, with a front gun (DP 3).
async function grenadeCar(preset,{impactFuse=false,delay=null}={}) {
  const p=driver("Thrower"),a=vehicle("Grenade car",p),g=driver("Gunner");
  for(const person of [p,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  a.system.crew.push({actorId:g.id,role:"gunner"});
  globalThis.game.actors.push(p,a,g);token(a,400,400,0);globalThis.canvas.scene=scene;
  await command("setupPersonal",p,{preset,impactFuse});const item=p.items.at(-1);
  if(delay)await command("setGrenadeTimer",p,{itemId:item.id,delay});
  await gun(a);return {p,g,a,item,weapon:a.items.at(-1)};
}
const now=()=>(saved.turn-1)*5+saved.phase-1;

test("an impact blast grenade dropped inside goes off at once: occupants past the vehicle armor, every interior component the full roll",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("blastGrenade",{impactFuse:true});
  g.system.bodyArmor={value:2,max:2};
  await command("start");landingDice(1,1);
  const armor=structuredClone(a.system.armor);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  const report=await phases(5);
  const record=saved.grenadeHistory[0];
  assert.equal(record.insideVehicle,a.uuid);assert.equal(record.blastRoll,3);assert.equal(scene.drawings.length,0);
  assert.match(report,/went off inside Grenade car: 1d6 \[3\] = 3; Thrower: 3 personal damage queued, no vehicle armor; Gunner: 3 personal damage queued, no vehicle armor; Grenade car: 3 to every interior component queued/);
  assert.deepEqual(saved.pending.map(hit=>[hit.actorUuid,hit.amount,Boolean(hit.personalBurst),Boolean(hit.interior)]),[[p.uuid,3,true,false],[g.uuid,3,true,false],[a.uuid,3,false,true]]);
  await phases(1);
  // The fixture's dice are all 3: the unarmored thrower loses 3 health, the gunner's body armor takes 2 and health 1.
  assert.equal(p.system.health.value,0);
  assert.equal(g.system.bodyArmor.value,0);assert.equal(g.system.health.value,2);
  assert.equal(weapon.system.durability.value,0);
  assert.deepEqual(a.system.armor,armor);
  assert.equal(saved.pending.length,0);
});

test("a cancelled or failed interior write keeps the hit pending; one that saved is applied once",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("blastGrenade",{impactFuse:true});
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  // The two occupants' hits come first; the vehicle's interior hit is last.
  const original=a.update.bind(a);
  // The thrower was driving: their injury's hazard (p. 30) is a write of its own.
  a.update=async update=>update.items?undefined:original(update);
  await assert.rejects(command("next"),/interior blast damage was cancelled before it saved.*The hit stays pending/);
  assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);assert.equal(saved.pending[0].interior,true);
  a.update=async update=>{await original(update);if(update.items)throw new Error("render hook failed");};
  await assert.rejects(command("next"),/render hook failed/);assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,1);
  a.update=original;
  assert.match(await command("next"),/interior blast damage was already recorded \(1 component\)/);
  assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,0);
  assert.equal(p.system.health.value,0);assert.equal(g.system.health.value,0);
});

test("a needle grenade inside is a blast payload: occupants take its damage and the components the full roll",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("needleGrenade",{impactFuse:true});
  await command("start");landingDice(1,2);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(6);
  assert.equal(p.system.health.value,0);assert.equal(g.system.health.value,0);assert.equal(weapon.system.durability.value,0);
});

test("a payload with no blast damage goes off inside without damage, cloud or queued hits",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("smokeGrenade",{impactFuse:true});
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  const report=await phases(5);
  assert.match(report,/smoke grenade went off inside Grenade car; it does no blast damage/);
  assert.equal(scene.drawings.length,0);assert.equal(saved.pending.length,0);
  assert.equal(p.system.health.value,3);assert.equal(g.system.health.value,3);assert.equal(weapon.system.durability.value,3);
});

test("a timed grenade left inside goes off there when its timer runs out",async()=>{
  const {p,g,item,weapon}=await grenadeCar("blastGrenade");
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  const landing=await phases(5);
  assert.match(landing,/dropped inside the throwing vehicle; an occupant may throw it out before its timer runs out/);
  assert.equal(saved.grenades.length,1);assert.equal(g.system.health.value,3);assert.equal(weapon.system.durability.value,3);
  const left=saved.grenades[0].detonatesAt-now();
  await phases(left+1);
  assert.equal(saved.grenades.length,0);assert.equal(saved.grenadeHistory[0].insideVehicle!==undefined,true);
  assert.equal(p.system.health.value,0);assert.equal(g.system.health.value,0);assert.equal(weapon.system.durability.value,0);
});

test("an occupant throws a live timed grenade out with one action and no roll; its timer keeps running and it goes off outside",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("blastGrenade",{delay:2});
  const q=driver("Outsider"),b=vehicle("Other car",q);q.system.onFoot=false;q.system.seatedVehicle=b.uuid;game.actors.push(q,b);token(b,1200,400,0);
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  const inside=saved.grenades[0],timer=inside.detonatesAt;assert.equal(inside.insideVehicle,a.uuid);
  await assert.rejects(command("throwOutGrenade",q,{grenadeId:inside.id,x:2.25,y:4.5,firingSide:"left"}),/occupant of the vehicle it lies in/);
  await assert.rejects(command("throwOutGrenade",g,{grenadeId:inside.id,x:4.25,y:4.5,firingSide:"right"}),/side arc/);
  await assert.rejects(command("throwOutGrenade",g,{grenadeId:"none",x:2.25,y:4.5,firingSide:"left"}),/live grenade lying inside a vehicle/);
  assert.equal(g.system.lastFired,"");
  landingDice(6,6);
  const report=await command("throwOutGrenade",g,{grenadeId:inside.id,x:2.25,y:4.5,firingSide:"left"});
  assert.match(report,/Gunner: grabbed the fragmentation grenade inside Grenade car and threw it out; landing roll in five phases; its timer keeps running\./);
  const flying=saved.grenades[0];
  assert.equal(flying.status,"flying");assert.equal(flying.insideVehicle,undefined);assert.equal(flying.actor,g.uuid);assert.equal(flying.detonatesAt,timer);
  assert.deepEqual(flying.origin,{x:4.25,y:4.5});assert.equal(flying.modifiers.range,0);assert.equal(g.system.lastFired,`${saved.id}:${saved.turn}`);
  // One action a turn: the thrower, who has not acted this turn, may still act, but the gunner may not throw again.
  await assert.rejects(command("throwOutGrenade",g,{grenadeId:inside.id,x:2.25,y:4.5,firingSide:"left"}),/live grenade lying inside a vehicle|firing action/);
  await phases(timer-now()+1);
  const record=saved.grenadeHistory[0];
  assert.deepEqual(record.position,{x:2.25,y:4.5});assert.equal(record.insideVehicle,undefined);
  assert.equal(p.system.health.value,3);assert.equal(g.system.health.value,3);assert.equal(weapon.system.durability.value,3);
});

test("a grenade thrown out late in its timer comes down and goes off when the timer runs out",async()=>{
  const {p,g,a,item}=await grenadeCar("blastGrenade");
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  const timer=saved.grenades[0].detonatesAt;landingDice(6,6);
  const report=await command("throwOutGrenade",g,{grenadeId:saved.grenades[0].id,x:2.25,y:4.5,firingSide:"left"});
  assert.match(report,/runs out before it lands, so it comes down and goes off at the end of the phase \d phases? from now/);
  assert.ok(saved.grenades[0].landsAt>timer);
  await phases(timer-now()+1);
  assert.equal(saved.grenades.length,0);assert.deepEqual(saved.grenadeHistory[0].position,{x:2.25,y:4.5});
  assert.equal(saved.grenadeHistory[0].completedAt,timer);
  assert.equal(g.system.health.value,3);assert.equal(a.items.at(-1).system.durability.value,3);
});

test("a grenade thrown out can drop inside again on a natural 2 or 3 and then goes off there",async()=>{
  const {p,g,a,item,weapon}=await grenadeCar("blastGrenade",{delay:2});
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});await phases(5);
  const timer=saved.grenades[0].detonatesAt;
  await command("throwOutGrenade",g,{grenadeId:saved.grenades[0].id,x:2.25,y:4.5,firingSide:"left"});
  await phases(5);
  assert.equal(saved.grenades[0].insideVehicle,a.uuid);assert.equal(saved.grenades[0].detonatesAt,timer);assert.equal(weapon.system.durability.value,3);
  await phases(timer-now()+1);
  assert.equal(saved.grenades.length,0);assert.equal(weapon.system.durability.value,0);assert.equal(g.system.health.value,0);
});

test("the sheet lists a live grenade inside the occupied vehicle with Throw grenade out's explanation",async()=>{
  const {p,g,a,item}=await grenadeCar("blastGrenade",{delay:2});
  const q=driver("Outsider"),b=vehicle("Other car",q);q.system.onFoot=false;q.system.seatedVehicle=b.uuid;game.actors.push(q,b);token(b,1200,400,0);
  await command("start");landingDice(1,1);
  await command("throwGrenade",p,{itemId:item.id,x:2.25,y:4.5,firingSide:"left"});
  const rows=person=>insideGrenadeRows({sheetId:"sheet",person,state:saved,actors:game.actors});
  assert.deepEqual(rows(g),[]);
  await phases(5);
  const [row]=rows(g),id=saved.grenades[0].id;
  assert.equal(row.id,id);assert.match(row.label,/^Live fragmentation grenade inside Grenade car; timer ends turn \d+, phase 5$/);assert.equal(row.unavailable,"");
  assert.deepEqual(rows(q),[]);
  g.system.lastFired=`${saved.id}:${saved.turn}`;
  assert.equal(rows(g)[0].unavailable,"This character has already used this turn's firing action.");
  await assert.rejects(command("throwOutGrenade",g,{grenadeId:id,x:2.25,y:4.5,firingSide:"left"}),/already used this turn's firing action/);
  landingDice(6,6);await command("throwOutGrenade",p,{grenadeId:id,x:2.25,y:4.5,firingSide:"left"});
  assert.deepEqual(rows(g),[]);assert.deepEqual(rows(p),[]);
});

test("interior components are the body's weapons, plants and cargo; each loses the full roll and pods lose two rockets per DP",()=>{
  const item=(id,type,system)=>({id,name:id,type,system:{durability:{value:3,max:3},location:"equipment",...system}});
  const items=[item("gun","weapon",{mount:"front"}),item("turretGun","weapon",{mount:"turret"}),item("plant","component",{kind:"plant",durability:{value:10,max:10}}),item("rear","component",{kind:"plant",location:"rearPlant",durability:{value:10,max:10}}),item("crate","component",{location:"cargo"}),item("sidecarGun","weapon",{mount:"front",onSidecar:true}),item("armor","component",{kind:"fireproof"}),item("pod","weapon",{mount:"left",rocketPod:true,rockets:6}),item("wreck","weapon",{mount:"back",durability:{value:0,max:3}})];
  const reached=interiorComponents(items);
  assert.deepEqual(reached.map(entry=>entry.id),["gun","plant","rear","crate","pod","wreck"]);
  assert.deepEqual(interiorComponentDamage(reached,2).map(({id,from,to})=>[id,from,to]),[["gun",{durability:3},{durability:1}],["plant",{durability:10},{durability:8}],["rear",{durability:10},{durability:8}],["crate",{durability:3},{durability:1}],["pod",{durability:3,rockets:6},{durability:1,rockets:2}]]);
  assert.throws(()=>interiorComponentDamage(reached,0),/Die/);
  assert.deepEqual(["fragmentation","needles","thermal","smokeFire","smoke","paint","burningOil","inert"].map(interiorBlastPayload),[true,true,true,true,false,false,false,false]);
});

test("a timer running out in flight brings the grenade down at that phase end only",()=>{
  const state=phase=>({turn:2,phase,id:"e"});const grenade={status:"flying",fuse:"timer",landsAt:12,detonatesAt:9};
  assert.equal(grenadePhaseStatus(grenade,state(5)).shouldLand,false);
  assert.deepEqual([grenadePhaseStatus(grenade,state(5),{endPhase:true}).shouldLand,grenadePhaseStatus(grenade,state(5),{endPhase:true}).shouldDetonate],[true,true]);
  assert.equal(grenadePhaseStatus({...grenade,fuse:"impact",detonatesAt:12},state(5),{endPhase:true}).shouldLand,false);
});
