// SPDX-License-Identifier: GPL-3.0-only
// Buses on the move (issue #28; Compendium 1990 pp. 8, 9 and 61). The designer does not offer a bus yet, so these
// tests put one body in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {busBodyRow} from "../module/rules/oversized.mjs";
import {damageHazard} from "../module/rules/handling.mjs";
import {specialManeuver} from "../module/rules/special-movement.mjs";
import {zoneEffect} from "../module/rules/hazards.mjs";
import {ownLimits} from "../module/services/engine-boost.mjs";

BODIES.bus40=busBodyRow("bus40");
after(()=>{delete BODIES.bus40;});

test("fire on a bus is a hazard only from 13 points",()=>{
  for(const [damage,hazard] of [[0,0],[5,0],[12,0],[13,2],[21,2],[22,3],[60,3]])assert.equal(damageHazard(damage,{oversized:true}),hazard,`${damage} points`);
  // A car's hazards are as they were.
  for(const [damage,hazard] of [[0,0],[1,1],[5,1],[6,2],[9,2],[10,3],[13,3]])assert.equal(damageHazard(damage),hazard,`${damage} points`);
});

test("a bus cannot use a bootlegger reversal, and can use a sideways stop",()=>{
  const turn={speed:30,turnStartSpeed:30,angle:1};
  assert.throws(()=>specialManeuver({...turn,kind:"bootlegger",body:"bus40"}),/bus or a truck cannot/);
  assert.throws(()=>specialManeuver({...turn,kind:"bootlegger",body:"cabOverEngine"}),/bus or a truck cannot/);
  assert.equal(specialManeuver({...turn,kind:"tStop",body:"bus40"}).difficulty,3);
  assert.equal(specialManeuver({...turn,kind:"bootlegger",body:"midsize"}).difficulty,7);
});

test("solid and plastic-core truck tires take nothing from spikes",()=>{
  for(const tire of [{solid:true},{plasticCore:true}]) {
    assert.equal(zoneEffect("spikes",{roll:1,truck:true,...tire}).tireDamage,"0");
    assert.equal(zoneEffect("spikes",{roll:1,truck:true,load:"explosive",...tire}).tireDamage,"0");
    assert.equal(zoneEffect("spikes",{roll:1,truck:true,...tire}).tireHalf,false);
    // Explosive spikes are still used up.
    assert.equal(zoneEffect("spikes",{roll:1,truck:true,load:"explosive",...tire}).consumed,true);
    // The same tire on a car takes half.
    assert.equal(zoneEffect("spikes",{roll:1,...tire}).tireDamage,"1d6");assert.equal(zoneEffect("spikes",{roll:1,...tire}).tireHalf,true);
    // A mine is not spikes.
    assert.deepEqual(zoneEffect("mine",{roll:1,truck:true,...tire}),zoneEffect("mine",{roll:1,...tire}));
  }
  assert.deepEqual(zoneEffect("spikes",{roll:1,truck:true}),zoneEffect("spikes",{roll:1}));
});

test("a bus gains 2.5 mph a turn below 25 mph and 5 mph a turn from there",()=>{
  const actor=(body,speed,acceleration=2.5)=>({system:{design:{body},speed,acceleration,topSpeed:150,turnState:{}},items:{contents:[]}});
  const state={id:"e",turn:1};
  for(const [speed,gain] of [[0,2.5],[22.5,2.5],[25,5],[80,5],[-10,2.5],[-25,5]])assert.equal(ownLimits(actor("bus40",speed),state).acceleration,gain,`${speed} mph`);
  // A bus that cannot move stays unable to, and a car keeps its own figure.
  assert.equal(ownLimits(actor("bus40",40,0),state).acceleration,0);
  assert.equal(ownLimits(actor("midsize",40,10),state).acceleration,10);
});

test("in play a bus speeds up by its own steps",async()=>{
  const {resetGameplay,driver,vehicle,token,command}=await import("./support/gameplay-fixture.mjs");
  resetGameplay();
  const coach=async(name,speed,y)=>{
    const person=driver(`${name} driver`),bus=vehicle(name,person);
    Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
    Object.assign(bus.system,{acceleration:2.5,topSpeed:150,handlingClass:1,handling:1,speed});
    await bus.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:20,max:20}}}]);
    game.actors.push(person,bus);token(bus,1000,y,0).height=8/3;
    return bus;
  };
  const slow=await coach("Slow coach",0,1000),fast=await coach("Fast coach",25,2000);
  await command("start");
  await assert.rejects(command("speed",slow,{speed:5}),/Acceleration limit exceeded/);
  await command("speed",slow,{speed:2.5});
  assert.equal(slow.system.speed,2.5);
  await assert.rejects(command("speed",fast,{speed:32.5}),/Acceleration limit exceeded/);
  await command("speed",fast,{speed:30});
  assert.equal(fast.system.speed,30);
});

test("in play 12 points of fire leave a bus's handling alone and 13 take two off it",async()=>{
  const {resetGameplay,driver,vehicle,token,command}=await import("./support/gameplay-fixture.mjs");
  const {LONG_FACINGS}=await import("../module/rules/armor-locations.mjs");
  resetGameplay();
  const person=driver("Coach driver"),bus=vehicle("Coach",person);
  Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  bus.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:60,max:60,metal:0,metalMax:0}]));
  game.actors.push(person,bus);token(bus,1000,1000,0).height=8/3;
  await command("start");
  const before=bus.system.handling;
  assert.doesNotMatch(await command("damage",bus,{side:"left",amount:12}),/handling/);
  assert.equal(bus.system.handling,before);
  assert.match(await command("damage",bus,{side:"leftBack",amount:13}),/handling/);
  assert.equal(bus.system.handling,before-2);
});
