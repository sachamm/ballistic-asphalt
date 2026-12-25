// SPDX-License-Identifier: GPL-3.0-only
// Issue #218: wall checks and counter lookups read the encounter's own scene (and the counter's level), not the scene
// the resolving GM's canvas shows. Commands still refuse while the GM views another scene (#215): native movement
// needs the canvas Token placeable, which exists only for the viewed scene.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {wallBlocksSight,wallsAt} from "../module/services/scene-walls.mjs";
import {countersOn,encounterCounters} from "../module/services/encounter-scene.mjs";
import {encounter} from "../module/services/gameplay.mjs";

let calls;
beforeEach(()=>{
  resetGameplay();calls=[];
  CONFIG.Canvas.polygonBackends.sight.testCollision=(origin,destination,options)=>{calls.push({origin,destination,options});return false;};
});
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
