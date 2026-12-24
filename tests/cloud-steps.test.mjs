// SPDX-License-Identifier: GPL-3.0-only
// Issue #231: an in-cloud length a hair over a whole half-inch step from floating-point noise counts as that step.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {beamThroughCloud,cloudSteps} from "../module/rules/combat.mjs";
import {cloudDistance} from "../module/rules/hazards.mjs";
import {cloudLineDistance,CLOUD_DEPTH_FT} from "../module/rules/cloud-lines.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The #229 placement: a 3.5-inch line from y 5.5 to 2 in, through a cloud from y 3 to 4 in.
const from={x:0.25,y:5.5},to={x:0.25,y:2},cloud=[{x:0,y:3},{x:0.5,y:3},{x:0.5,y:4},{x:0,y:4}];

test("the y 3-4 in placement measures a hair over one inch on both paths, and counts as two steps",()=>{
  const flat=cloudDistance(from,to,[cloud]),line=cloudLineDistance({...from,z:3},{...to,z:3},[{polygon:cloud,bottom:0,top:CLOUD_DEPTH_FT}]);
  assert.ok(flat>1&&flat-1<1e-12,"the flat check carries the noise");
  assert.ok(line>1&&line-1<1e-12,"the 3D check carries the noise");
  assert.equal(Math.ceil(flat/0.5),3,"rounding the raw length gives the wrong step count");
  assert.equal(cloudSteps(flat),2);assert.equal(cloudSteps(line),2);
  assert.deepEqual(beamThroughCloud({distance:flat,infrared:true,damage:10,dice:2}),{blocked:false,reduction:4,damage:6});
});

test("cloud steps round a real excess up and leave exact steps alone",()=>{
  assert.deepEqual([0,1e-10,0.25,0.5,0.5000000000000001,0.51,1,1.01,2.5].map(cloudSteps),[0,0,1,1,1,2,2,3,5]);
  assert.throws(()=>cloudSteps(-1),/Cloud distance/);
});

test("a shot through smoke at the y 3-4 in placement takes -2, not -3",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Firer",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  await gun(a);const weapon=a.items.at(-1);
  // Counters centred at y 5.5 in and y 2 in (100 px to the inch).
  const source=token(a,0,500,0),target=token(b,0,150,180);canvas.scene=scene;
  await command("start");
  roadDrawing({x:0,y:300,rotation:0,levels:["defaultLevel0000"],shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  const report=await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0});
  assert.match(report,/"visibility":-2[,}]/);
});

test("a grenade launched through smoke at the y 3-4 in placement takes -2, not -3",async()=>{
  const {PRESETS}=await import("../module/data/equipment.mjs"),{encounter}=await import("../module/services/gameplay.mjs");
  const p=driver("Launcher gunner"),car=vehicle("Launcher car",p);game.actors.push(p,car);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);
  const launcher=car.items.find(item=>item.system.kind==="grenadeLauncher");
  token(car,0,500,0);canvas.scene=scene;
  await command("loadGrenadeLauncher",car,{itemId:launcher.id,rounds:["fragmentation"]});
  await command("start");
  roadDrawing({x:0,y:300,rotation:0,levels:["defaultLevel0000"],shape:{width:50,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  await command("fireGrenadeLauncher",car,{itemId:launcher.id,x:0.25,y:2});
  assert.equal(encounter().grenades.at(-1).modifiers.visibility,-2);
});
