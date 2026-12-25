// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: what a moving vehicle does once its driver is killed or knocked unconscious.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {lostCycleDrivers} from "../module/services/gameplay.mjs";
import {crashResult,LOST_DRIVER_CRASH_MODIFIER,LOST_DRIVER_DIFFICULTY} from "../module/rules/handling.mjs";

beforeEach(resetGameplay);

// A cycle at 10 mph, which moves only in phase 1; the ride starts in phase 2.
async function ride({body="cycleMedium",speed=10,design={},system={}}={}) {
  const p=driver("Rider"),a=vehicle("Bike",p);game.actors.push(p,a);
  Object.assign(a.system.design,{body,wheels:2,...design});a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));Object.assign(a.system,system);
  token(a,400,1200,90);canvas.scene=scene;await command("start");await phases(1);a.system.speed=speed;
  return {p,a};
}
const report=/its driver is out, so it goes to Crash Table 1 at \+4/;

test("the roll is 2d6 +4 with only the speed modifier, no difficulty and no skill",()=>{
  const plain=crashResult({table:1,dice:7,speed:10,difficulty:LOST_DRIVER_DIFFICULTY}).total;
  assert.equal(crashResult({table:1,dice:7,speed:10,difficulty:LOST_DRIVER_DIFFICULTY,modifier:LOST_DRIVER_CRASH_MODIFIER}).total,plain+4);
  assert.equal(crashResult({table:1,dice:7,speed:40,difficulty:LOST_DRIVER_DIFFICULTY}).total-crashResult({table:1,dice:7,speed:20,difficulty:LOST_DRIVER_DIFFICULTY}).total,2);
});

for(const [name,wound] of [["killed",p=>{p.system.health.value=0;}],["knocked unconscious",p=>{p.system.health.value=1;}],["gassed unconscious",p=>{p.system.personalEffects={unconscious:50};}]])
  test(`a cycle whose driver is ${name} goes to the crash table once`,async()=>{
    const {p,a}=await ride();p.system.cyclist=3;wound(p);
    assert.match(await phases(1),report);
    const crash=structuredClone(a.system.turnState.crash);
    assert.equal(a.system.turnState.driverLost,p.id);assert.equal(crash.notBefore,2);assert.equal(crash.travelHeading,90);
    // The fixture's 2d6 is 6: +4, and the speed modifier.
    assert.equal(crash.total,crashResult({table:1,dice:6,speed:10,difficulty:3,modifier:4}).total);
    // Still moving, on into the next turn: the same loss is not rolled again.
    assert.doesNotMatch(await phases(1),report);assert.doesNotMatch(await phases(1),report);assert.doesNotMatch(await phases(1),report);
    assert.equal(saved.turn,2);assert.equal(a.system.speed,5);assert.equal(a.system.turnState.driverLost,p.id);assert.deepEqual(a.system.turnState.crash,crash);
  });

for(const [name,options,wound] of [
  ["a car",{body:"midsize"},p=>{p.system.health.value=0;}],
  ["a stopped cycle",{speed:0},p=>{p.system.health.value=0;}],
  ["a cycle being pushed backward",{speed:-2.5},p=>{p.system.health.value=0;}],
  ["a cycle with a stunned driver",{},p=>{p.system.personalEffects={stunned:50};}],
  ["a cycle with a wounded driver",{},p=>{p.system.health.value=2;}],
  ["a cycle in flight",{},(p,a)=>{p.system.health.value=0;a.system.turnState.airborne={distance:1};}]
])test(`${name} makes no crash roll`,async()=>{
  const {p,a}=await ride(options);wound(p,a);
  if(a.system.turnState.airborne){const list=[];await lostCycleDrivers(saved,list);assert.deepEqual(list,[]);}
  else assert.doesNotMatch(await phases(1),report);
  assert.equal(a.system.turnState.crash??null,null);
});

test("a sidecar keeps the cycle upright until it is gone",async()=>{
  const {p,a}=await ride({design:{sidecar:"light"},system:{sidecar:{attached:true}}});p.system.health.value=0;
  
  const list=[];await lostCycleDrivers(saved,list);assert.deepEqual(list,[]);
  a.system.sidecar.attached=false;await lostCycleDrivers(saved,list);assert.match(list.join(),report);
});

test("a worse crash already pending stays, and the roll is still marked",async()=>{
  const {p,a}=await ride();p.system.health.value=0;
  a.system.turnState.crash={kind:"roll",total:14,angle:90,notBefore:9,travelHeading:90,direction:1};
  assert.match(await phases(1),/next movement roll retained over/);
  assert.equal(a.system.turnState.crash.total,14);assert.equal(a.system.turnState.driverLost,p.id);
});

test("a driver who comes round and is lost again is rolled for again",async()=>{
  const {p,a}=await ride();p.system.health.value=1;await phases(1);
  a.system.turnState.crash=null;a.system.speed=0;p.system.health.value=3;await phases(1);assert.equal(a.system.turnState.driverLost,null);
  p.system.health.value=1;a.system.speed=10;
  const list=[];await lostCycleDrivers(saved,list);assert.match(list.join(),report);
});

test("a driver knocked out by the end-of-turn fire is rolled for at that phase end",async()=>{
  const {p,a}=await ride();await phases(3);assert.equal(saved.phase,5);
  p.system.health.value=2;a.system.burning=true;
  assert.match(await phases(1),report);assert.equal(p.system.health.value,1);assert.equal(a.system.turnState.driverLost,p.id);assert.equal(saved.phase,1);
});
