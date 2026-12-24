// SPDX-License-Identifier: GPL-3.0-only
// Issue #229: grenade throws and launches and searchlight beams follow the 3D cloud line rule of #225 (Sacha,
// 2026-12-23): firers from 3 ft (a body mount, or a throw from inside a vehicle) or 5 ft (a turret or a pedestrian),
// grenades aimed at a square at the firer's elevation, and clouds from their level's floor up 10 ft.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {firingHeight} from "../module/rules/cloud-lines.mjs";
import {cloudDistance} from "../module/rules/hazards.mjs";
import {groundTargetCloudDistance} from "../module/services/cloud-lines.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} is not ${expected}`);

const GROUND="defaultLevel0000",UPPER="upperLevel000000";
const smoke=(y,height,level=GROUND)=>roadDrawing({x:0,y,rotation:0,levels:[level],shape:{width:50,height},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});

// A fake field reader with one cloud zone, and a counter at `elevation`.
function flight(levelIds,{elevation=0,height}) {
  const zone={data:{kind:"smoke"},levels:levelIds,pose:{x:0,y:5,rotation:0},length:2,width:2};
  const levels=new Map([["ground",{elevation:{bottom:0}}],["deck",{elevation:{bottom:30}}]]);
  return groundTargetCloudDistance({scene:{levels},scale:1,roadZones:()=>[zone],state:{},token:{elevation},origin:{x:0,y:0},target:{x:0,y:10},height});
}

test("a grenade line on one level measures as the flat check, for a pedestrian or from inside a vehicle",()=>{
  const flat=cloudDistance({x:0,y:0},{x:0,y:10},[[{x:-1,y:4},{x:1,y:4},{x:1,y:6},{x:-1,y:6}]]);
  close(flat,2);
  close(flight(["ground"],{height:firingHeight({pedestrian:true})}),flat);
  close(flight(["ground"],{height:firingHeight({})}),flat);
  // Thrown on a 30 ft deck, at a square on that deck: the deck's own cloud counts, a ground cloud does not.
  close(flight(["deck"],{elevation:30,height:firingHeight({pedestrian:true})}),flat);
  assert.equal(flight(["ground"],{elevation:30,height:firingHeight({pedestrian:true})}),0);
  // Without a field reader there are no clouds to cross.
  assert.equal(groundTargetCloudDistance({scene:{},scale:1,state:{},token:{},origin:{x:0,y:0},target:{x:0,y:10},height:5}),0);
});

// A launcher car centred at (0.25, 5.5) in facing north, firing at the square (0.25, 2) in.
async function launch(cloud,{elevation=0}={}) {
  resetGameplay();scene.levels.set(UPPER,{elevation:{bottom:30}});
  const p=driver("Launcher gunner"),car=vehicle("Launcher car",p);game.actors.push(p,car);
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);
  const launcher=car.items.find(item=>item.system.kind==="grenadeLauncher");
  const source=token(car,0,500,0);if(elevation)Object.assign(source,{elevation,level:UPPER});canvas.scene=scene;
  await command("loadGrenadeLauncher",car,{itemId:launcher.id,rounds:["fragmentation"]});
  await command("start");
  if(cloud)smoke(cloud.y,cloud.height,cloud.level);
  await command("fireGrenadeLauncher",car,{itemId:launcher.id,x:0.25,y:2});
  return encounter().grenades.at(-1).modifiers.visibility;
}

test("a vehicle launcher's line through ground smoke keeps its penalty on one level",async()=>{
  // Smoke from y 2.5 to 3.5 in lies on the line: 1 inch, two half-inch steps.
  assert.equal(await launch(null),0);
  assert.equal(await launch({y:250,height:100}),-2);
});

test("a launcher on a 30 ft deck aims at a square on the deck: ground smoke below no longer counts",async()=>{
  assert.equal(await launch({y:250,height:100},{elevation:30}),0);
  assert.equal(await launch({y:250,height:100,level:UPPER},{elevation:30}),-2);
});

// A lamp car centred at y 4.5 in lighting a car centred at y 0.5 in.
async function track(cloud,{elevation=0}={}) {
  resetGameplay();scene.levels.set(UPPER,{elevation:{bottom:30}});
  const p=driver("Spotter"),q=driver("Target driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);game.actors.push(p,q,a,b);
  const source=token(a,0,400,0),target=token(b,0,0,180);if(elevation)Object.assign(source,{elevation,level:UPPER});
  await command("preset",a,{preset:"searchlight"});const lamp=a.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");
  smoke(cloud.y,cloud.height,cloud.level);
  const report=await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:target.uuid});
  return Number(/"visibility":(-?\d+)/.exec(report)?.[1]??0);
}

test("a searchlight beam on one level takes the same smoke penalty as before",async()=>{
  assert.equal(await track({y:200,height:100}),-2);
});

test("a searchlight on a deck lights through ground smoke only where the beam comes down into it",async()=>{
  // From 33 ft to 3 ft over 4 in, the beam is below 10 ft only for y < 1.43 in: smoke from y 1 to 2 gives 0.43 in.
  assert.equal(await track({y:100,height:100},{elevation:30}),-1);
  assert.equal(await track({y:300,height:100},{elevation:30}),0);
});
