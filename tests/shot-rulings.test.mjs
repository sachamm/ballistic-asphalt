// SPDX-License-Identifier: GPL-3.0-only
// Sacha's rulings of 2026-12-25 on shots (issue #34, Classic pp. 26-28): head up behind cover, hazards in the phase
// and a cycle's rider as a target.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {attackModifiers} from "../module/rules/combat.mjs";
import {hazardRecord,hazardInPhase} from "../module/rules/handling.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const modifiersOf=report=>JSON.parse(/modifiers (\{[^}]*\})/.exec(report)[1]);

test("a person with their head up behind solid cover is shot at at -6 in all",async()=>{
  const p=driver("Gunner"),q=driver("Peeker"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary",cover:"peeking"};game.actors.push(p,q,a);
  const weapon=await gun(a),source=token(a,0,400,0),target=token(q,20,0,0);canvas.scene=scene;await command("start");
  const found=modifiersOf(await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,targetType:"pedestrian"}));
  assert.equal(found.location+found.other,-6);
});

test("the hazards of one phase add up and lapse with it",()=>{
  const first=hazardRecord({},"e:1:1",3);
  assert.deepEqual(first,{phase:"e:1:1",difficulty:3});
  assert.deepEqual(hazardRecord({hazard:first},"e:1:1",1),{phase:"e:1:1",difficulty:4});
  assert.deepEqual(hazardRecord({hazard:first},"e:1:2",1),{phase:"e:1:2",difficulty:1});
  assert.equal(hazardInPhase({phase:"e:1:1",hazard:first}),3);
  assert.equal(hazardInPhase({phase:"e:1:2",hazard:first}),0);
  for(const local of [{},undefined,{phase:"e:1:1"}])assert.equal(hazardInPhase(local),0);
  // It counts on top of a maneuver, and a phase without one shows nothing.
  const found=attackModifiers({range:4,maneuver:2,hazard:3});assert.deepEqual([found.maneuver,found.hazard],[-2,-3]);
  assert.equal("hazard" in attackModifiers({range:4}),false);
});

// A car, its driver and a passenger with a rifle, 4 inches from a parked target.
async function duel(body="midsize",heading=90) {
  const p=driver("Driver"),q=driver("Rider"),r=driver("Passenger"),a=vehicle("Car",p),b=vehicle("Target",q);
  a.system.crew.push({actorId:r.id,role:"passenger"});b.system.design.body=body;game.actors.push(p,q,r,a,b);
  const weapon=await gun(a);await command("setupPersonal",r,{preset:"rifle"});const rifle=r.items.at(-1);
  const source=token(a,0,400,0),target=token(b,0,0,heading);canvas.scene=scene;await command("start");
  return {p,q,r,a,b,weapon,rifle,source,target,fire:extra=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,...extra})};
}

test("a hazard met in the phase comes off a shot from that vehicle, and is gone in the next phase",async()=>{
  const f=await duel();
  await command("hazard",f.a,{difficulty:2});await command("hazard",f.a,{difficulty:1});
  assert.deepEqual(JSON.parse(JSON.stringify(f.a.system.turnState.hazard)),{phase:phaseKey(saved),difficulty:3});
  assert.equal(modifiersOf(await f.fire()).hazard,-3);
  await command("next");
  f.weapon.system.lastFired="";f.p.system.lastFired="";
  assert.equal(modifiersOf(await f.fire()).hazard,undefined);
});

test("rain adds to the hazard's difficulty, for the shot as for the control roll",async()=>{
  const f=await duel();f.a.system.conditions={weather:"lightRain"};
  await command("hazard",f.a,{difficulty:1});
  assert.equal(f.a.system.turnState.hazard.difficulty,2);
});

test("a hit queued for the phase's end leaves no hazard on that phase's shots",async()=>{
  for(const body of ["midsize","cycleHeavy"]) {
  resetGameplay();
  const f=await duel(body,180);f.q.system.bodyArmor.value=9;
  await f.fire({modifier:30});assert.equal(saved.pending.length,1);await command("next");
  assert.match(String(f.b.system.handling),/^-?\d+$/);assert.ok(f.b.system.handling<3,"the hit's own hazard still lowers handling");
  assert.equal(f.b.system.turnState?.hazard,undefined,body);
  }
});

test("the hazard also comes off a passenger's own shot",async()=>{
  const f=await duel();f.source.rotation=90;await command("hazard",f.a,{difficulty:2});
  const report=await command("personalAttack",f.r,{itemId:f.rifle.id,carrierTokenUuid:f.source.uuid,targetUuid:f.target.uuid,firingSide:"left"});
  assert.equal(modifiersOf(report).hazard,-2);
});

test("a cycle's rider is aimed at from the side at -3 and takes the hit, with no location roll",async()=>{
  const f=await duel("cycleHeavy",90);f.q.system.bodyArmor.value=1;
  const found=modifiersOf(await f.fire({targetType:"rider",side:"right",modifier:20}));
  assert.deepEqual([found.location,found.size],[-3,-2]);
  assert.equal(saved.pending[0].rider,true);
  const armor=JSON.stringify(f.b.system.armor),report=String(await command("next"));
  assert.match(report,/aimed at the rider hit driver/);assert.doesNotMatch(report,/side 2d6/);
  assert.ok(f.q.system.health.value<3);assert.equal(JSON.stringify(f.b.system.armor),armor,"no armor is struck");
});

test("a rider can't be aimed at from the front, on a car, or when nobody rides",async()=>{
  let f=await duel("cycleHeavy",180);
  await assert.rejects(f.fire({targetType:"rider",side:"front"}),/only from the side/);
  // Dead ahead or dead astern, naming a side doesn't make it a shot from the side.
  for(const heading of [0,180])for(const side of ["left","right"]) {
    f.target.rotation=heading;await assert.rejects(f.fire({targetType:"rider",side}),/not in that side's arc/);
  }
  resetGameplay();f=await duel("midsize",90);
  await assert.rejects(f.fire({targetType:"rider",side:"right"}),/Only a cycle's rider/);
  resetGameplay();f=await duel("cycleHeavy",90);f.b.system.crew=[];
  await assert.rejects(f.fire({targetType:"rider",side:"right"}),/Nobody is riding/);
  assert.equal(f.weapon.system.ammunition.value,20,"nothing is spent");
});

test("hand and tripod weapons can aim at the rider, who takes the full damage of a weapon that can't hurt a vehicle",async()=>{
  for(const path of ["hand","tripod"]) {
    resetGameplay();
    const p=driver("Walker"),q=driver("Rider"),b=vehicle("Cycle",q);b.system.design.body="cycleHeavy";p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
    token(p,0,400,0);const target=token(b,0,0,90);canvas.scene=scene;
    if(path==="hand")await command("setupPersonal",p,{preset:"heavyPistol"});else{await command("setupTripod",p,{preset:"gun"});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});}
    const weapon=p.items.at(-1);await command("start");
    const report=await command(path==="hand"?"personalAttack":"fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"rider",side:"right",modifier:20});
    assert.equal(modifiersOf(report).location,-3,path);
    if(path==="hand"){assert.equal(weapon.system.vehicleEffect??"none","none");assert.equal(saved.pending[0].amount,2);}
    assert.equal(saved.pending[0].rider,true,path);assert.ok(saved.pending[0].amount>=1,path);
  }
});
