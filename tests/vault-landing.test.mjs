// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 18: a vault turns two sides an inch, lands on the side that gives, and rolls on.
import assert from "node:assert/strict";
import {test,beforeEach} from "node:test";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {rolledSide,vaultQuarters,vaultTire,flipTire,flipsEndOverEnd} from "../module/rules/crash-endings.mjs";
import {vehicleSpeedBlocker} from "../module/rules/movement-readiness.mjs";
import {movementSchedule} from "../module/rules/movement.mjs";

beforeEach(resetGameplay);
const corners=["front-left","front-right","back-left","back-right"];

test("an odd flight lands on the roof and an even one on the wheels, whichever side it goes over",()=>{
  for(const direction of [1,-1])assert.deepEqual([1,2,3,4,5,6].map(inches=>rolledSide(vaultQuarters(inches),direction)),["roof","wheels","roof","wheels","roof","wheels"]);
  assert.equal(vaultQuarters(undefined),null);
});

test("only the tires on the side it goes over vault it",()=>{
  const which=(direction,names)=>names.filter(corner=>vaultTire(direction)({corner}));
  assert.deepEqual(which(1,corners),["front-right","back-right"]);assert.deepEqual(which(-1,corners),["front-left","back-left"]);
  assert.deepEqual(which(1,["front","rear"]),["front","rear"]);assert.deepEqual(which(-1,["front","rear-left","rear-right"]),["front","rear-left"]);
});

// 2d6 = 6 and 1d6 = 3 in the fixture; 3d6 is set to 9 here.
async function vaulting({inches,direction=1,speed=60,tire=30}) {
  const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="3d6")this.total=9;return this;}};
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);a.system.tires=corners.map(corner=>({label:corner,corner,value:tire,max:tire}));
  const counter=token(a,0,2000,0);canvas.scene=scene;await command("start");a.system.speed=speed;a.system.turnState.turnStartSpeed=speed;
  a.system.turnState.crash={kind:"vault",total:15,distance:"1d6",remaining:inches,tireDamage:"3d6",occupantDamage:1,firePenalty:null,direction,travelHeading:0,notBefore:0};
  const fly=()=>command("crash",a,{tokenUuid:counter.uuid});
  // On to the next phase in which it moves.
  const next=async()=>{do{a.system.turnState.spent=99;a.system.turnState.phase=`${saved.id}:${saved.turn}:${saved.phase}`;await phases(1);}while(!movementSchedule(a.system.speed)[saved.phase-1]);};
  return {p,a,counter,fly,next,tires:()=>a.system.tires.map(entry=>entry.value)};
}

test("a one-inch vault damages its right tires, lands on its roof and rolls on to its left side",async()=>{
  const f=await vaulting({inches:1});const report=await f.fly();
  assert.match(report,/landing on its roof for \d+ damage/);assert.deepEqual(f.tires(),[30,21,30,21]);assert.ok(f.a.system.armor.top.value<20);
  assert.equal(f.p.system.health.value,2);assert.equal(f.a.system.turnState.crash.kind,"roll");assert.equal(f.a.system.turnState.rollSide,2);
  const left=f.a.system.armor.left.value;await f.next();await f.fly();assert.equal(f.a.system.armor.left.value,left-3);assert.equal(f.a.system.turnState.rollSide,3);
});

test("a two-inch vault lands on its wheels at the speed it began at, and each tire takes the damage",async()=>{
  const run=async slowed=>{
    resetGameplay();const f=await vaulting({inches:2,direction:-1});await f.fly();assert.deepEqual(f.tires(),[21,30,21,30]);
    assert.equal(f.a.system.turnState.crash.remaining,1);assert.equal(f.a.system.turnState.crash.launchSpeed,60);
    await assert.rejects(command("speed",f.a,{speed:55}),/vaulting vehicle is out of the driver's control/);
    assert.match(vehicleSpeedBlocker({vehicle:f.a.system,items:f.a.items.contents,driver:f.p,vehicleUuid:f.a.uuid,state:saved}).reason,/vaulting vehicle/);
    if(slowed)f.a.system.speed=30;await f.next();const report=await f.fly(),damage=Number(report.match(/on its wheels for (\d+) damage to each tire/)[1]);
    assert.ok(damage>0);assert.deepEqual(f.tires(),[21,30,21,30].map(value=>value-damage));assert.equal(f.a.system.armor.top.value,20);assert.equal(f.a.system.armor.underbody.value,20);assert.equal(f.a.system.turnState.rollSide,4);
    return damage;
  };
  assert.equal(await run(true),await run(false));
});

test("with no tires left the underbody takes a landing on the wheels",async()=>{
  const f=await vaulting({inches:2,tire:9});f.a.system.tires.forEach(tire=>{tire.value=0;});await f.fly();
  if(f.a.system.turnState.crash.kind!=="vault")assert.fail(f.a.system.turnState.crash.kind);
  await f.next();assert.match(await f.fly(),/on its wheels for \d+ damage to the underbody/);assert.ok(f.a.system.armor.underbody.value<20);assert.equal(f.a.system.armor.top.value,20);
});

test("the driver can't brake before a vault that is already due, and one that has stopped is over",async()=>{
  const f=await vaulting({inches:1});await assert.rejects(command("speed",f.a,{speed:40}),/vaulting vehicle/);
  f.a.system.speed=0;assert.match(await phases(1),/its vault is over/);assert.equal(f.a.system.turnState.crash,null);assert.equal(f.a.system.turnState.rollSide,0);
});

test("a bend of 60 degrees or a swerve of 45 flips the vehicle end over end",()=>{
  const flips=(kind,angle)=>flipsEndOverEnd({kind,angle});
  assert.deepEqual([45,60,-60,90].map(angle=>flips("bend",angle)),[false,true,true,true]);assert.deepEqual([30,45,-45].map(angle=>flips("swerve",angle)),[false,true,true]);
  assert.equal(flips("controlledSkid",45),false);assert.equal(flips("controlledSkid",60),true);assert.equal(flips("controlledSwerve",45),true);
  for(const kind of ["straight","drift","pivot"])assert.equal(flips(kind,90),false);
  const which=(reverse,names)=>names.filter(corner=>flipTire(reverse)({corner}));
  assert.deepEqual(which(false,corners),["front-left","front-right"]);assert.deepEqual(which(true,corners),["back-left","back-right"]);assert.deepEqual(which(false,["front","rear-left","rear-right"]),["front"]);
});

test("a vault end over end damages the front tires, or the back ones in reverse",async()=>{
  for(const [speed,expected] of [[60,[21,21,30,30]],[-60,[30,30,21,21]]]) {
    resetGameplay();const f=await vaulting({inches:2,speed});f.a.system.turnState.crash.flip=true;await f.fly();
    assert.deepEqual(f.tires(),expected);assert.equal(f.a.system.turnState.crash.flip,true);
  }
});

test("only a vault from the tight maneuver itself is end over end",async()=>{
  for(const [angle,dice,kind,flip] of [[60,12,"vault",true],[45,12,"vault",undefined],[60,2,undefined,undefined]]) {
    resetGameplay();const f=await vaulting({inches:1,speed:120}),Base=globalThis.Roll;f.a.system.turnState.crash=null;f.a.system.handling=-6;
    globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=dice;return this;}};
    await command("move",f.a,{tokenUuid:f.counter.uuid,kind:"bend",angle,distance:1});const crash=f.a.system.turnState.crash;
    if(kind)assert.equal(crash.kind,kind);else assert.notEqual(crash.kind,"vault");assert.equal(crash.flip,flip);
  }
});
