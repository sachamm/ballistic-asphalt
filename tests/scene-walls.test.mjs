// SPDX-License-Identifier: GPL-3.0-only
// Issue #218: wall checks and counter lookups read the encounter's own scene (and the counter's level), not the scene
// the resolving GM's canvas shows. Commands still refuse while the GM views another scene (#215): native movement
// needs the canvas Token placeable, which exists only for the viewed scene.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,resetGameplay,saved} from "./support/gameplay-fixture.mjs";
import {wallBlocksSight,wallsAt} from "../module/services/scene-walls.mjs";
import {countersOn,encounterCounters} from "../module/services/encounter-scene.mjs";
import {encounter} from "../module/services/gameplay.mjs";

let calls;
beforeEach(()=>{
  resetGameplay();calls=[];
  CONFIG.Canvas.polygonBackends.sight.testCollision=(origin,destination,options)=>{calls.push({origin,destination,options});return false;};
});
// resetGameplay rebuilds everything these tests patch (canvas, CONFIG, game, the scene, ui, Roll); run it after each
// test too, so nothing patched here outlives the test.
afterEach(resetGameplay);
// Another scene with its own level, standing for the one the GM's canvas shows.
const elsewhere=()=>({id:"other",name:"Other scene",levels:new Map([["otherLevel",{id:"otherLevel"}]]),tokens:{get:()=>undefined}});

test("a wall check reads the counter's own scene level after building that scene's edges, not the viewed level",()=>{
  const p=driver("Walker"),foot=token(p,0,0,0);
  let built=0;scene.initializeEdges=()=>{built++;};
  canvas.scene=elsewhere();
  assert.equal(wallBlocksSight(wallsAt(foot),{x:0,y:0},{x:10,y:0}),false);
  assert.equal(built,1);
  assert.equal(calls.length,1);
  assert.equal(calls[0].options.level,scene.levels.get("defaultLevel0000"));
  assert.deepEqual([calls[0].options.type,calls[0].options.mode],["sight","any"]);
  // A recorded pose names its scene by id and its level, as the backpack and tripod reach checks pass them.
  game.scenes={get:id=>id==="scene"?scene:undefined};
  wallBlocksSight({scene:"scene",level:"defaultLevel0000"},{x:0,y:0},{x:1,y:1});
  assert.equal(calls[1].options.level,scene.levels.get("defaultLevel0000"));
});

test("with no level to read, a wall check uses the viewed level only on the viewed scene and otherwise says why",()=>{
  canvas.scene=scene;
  wallBlocksSight({scene,level:null},{x:0,y:0},{x:1,y:0});
  assert.equal("level" in calls[0].options,false);
  canvas.scene=elsewhere();
  assert.throws(()=>wallBlocksSight({scene,level:null},{x:0,y:0},{x:1,y:0}),/can't be read for a counter with no scene level while the GM views another scene/);
  assert.throws(()=>wallBlocksSight({scene:"gone",level:"defaultLevel0000"},{x:0,y:0},{x:1,y:0}),/scene can't be found/);
  assert.equal(calls.length,1);
});

test("a level that is named but missing is refused, on the viewed scene too, rather than reading the viewed level",()=>{
  canvas.scene=scene;
  assert.throws(()=>wallBlocksSight({scene,level:"deletedLevel0000"},{x:0,y:0},{x:1,y:0}),/The counter's level can't be found on .*, so its walls can't be checked\./);
  assert.equal(calls.length,0);
});

test("a burst whose cover can't be checked for one pedestrian resolves for the rest and leaves that one to the GM",async()=>{
  // A contact mine laid behind a car, then crossed by another (as in the road-field tests); the walls can't be read
  // between the burst and one of the two bystanders. The same burst code runs at phase end (processZones).
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"mine"});
  const layer=a.items.find(item=>item.system.kind==="mine"||item.system.mineTrigger);
  await command("start");
  await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});t.y=0;
  const q=driver("Crosser driver"),b=vehicle("Crosser",q);game.actors.push(q,b);const u=token(b,0,600,0);saved.participants.push(b.uuid);b.system.speed=10;
  const walkers={};
  for(const [name,x] of [["Clear walker",60],["Unchecked walker",-60]]){const w=driver(name);w.system.pedestrian={pace:"stationary"};game.actors.push(w);walkers[name]=token(w,x,520,0);saved.participants.push(w.uuid);}
  // The Unchecked walker's level isn't on the scene, so their walls can't be read; the field records no level, so it
  // reaches every level (as a field laid before levels were recorded does).
  walkers["Unchecked walker"].level="deletedLevel0000";scene.drawings[0].levels=new Set();
  const notices=[];ui.notifications.warn=text=>notices.push(text);
  saved.turn+=1;saved.phase=1;
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice[0].results[0].result=1;}return this;}};
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/detonated/);
  assert.match(report,/Crosser: 6 damage to underbody/);
  assert.match(report,/Unchecked walker: the burst's cover could not be checked; the GM decides whether it hits/);
  assert.doesNotMatch(report,/level can't be found/,"the reason stays out of the public report");
  assert.match(report,/Clear walker: burst 1d6 \[1\] = 1/);
  assert.match(report,/mine field removed/);
  assert.deepEqual(notices,["Unchecked walker: the burst's cover could not be checked (The counter's level can't be found on its scene, so its walls can't be checked)."]);
  assert.equal(walkers["Unchecked walker"].actor.system.health.value,3);
  // Only the Clear walker's burst hit is queued.
  assert.deepEqual(saved.pending.filter(hit=>hit.personalBurst).map(hit=>hit.actorUuid),[walkers["Clear walker"].actor.uuid]);
});

test("a counter lookup reads the encounter's recorded scene even when Foundry's canvas read finds nothing",()=>{
  const counter={id:"c1",parent:scene};
  const sceneTokens={get:id=>id==="c1"?counter:undefined};
  const recorded={...scene,id:"recorded",tokens:sceneTokens};
  game.scenes={get:id=>id==="recorded"?recorded:undefined};
  // Foundry's getActiveTokens returns nothing for a scene the canvas doesn't show; getDependentTokens reads any scene.
  const actor={getActiveTokens:()=>[],getDependentTokens:({scenes})=>scenes===recorded?[counter]:[]};
  canvas.scene=elsewhere();
  assert.deepEqual(encounterCounters(actor,{active:true,scene:"recorded"}),[counter]);
  // A recorded scene that is gone gives no counter rather than the viewed scene's.
  assert.deepEqual(encounterCounters(actor,{active:true,scene:"deleted"}),[]);
  // Without a recorded scene the encounter runs on the viewed one, as before.
  assert.deepEqual(encounterCounters(actor,{active:true}),[]);
  // A copy no longer in the scene's collection is not a counter there.
  assert.deepEqual(countersOn({getDependentTokens:()=>[{id:"stale"}]},recorded),[]);
});

test("aimed fire tests its line of fire in the firing counter's level",async()=>{
  const pilot=driver("Gunner"),target=driver("Target"),car=vehicle("Firing car",pilot),other=vehicle("Target car",target);
  game.actors.push(pilot,target,car,other);
  const weapon=await gun(car);
  const source=token(car,0,400,0),aimed=token(other,0,0,180);canvas.scene=scene;await command("start");
  assert.equal(encounter().scene,"scene");
  Object.assign(car.system,{equipmentHandling:-1,handlingClass:3,handling:3});
  await command("attack",car,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:aimed.uuid,person:pilot.id,side:"front",modifier:10});
  assert.ok(calls.length>=1);
  assert.ok(calls.every(call=>call.options.level===scene.levels.get("defaultLevel0000")));
});
