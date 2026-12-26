// SPDX-License-Identifier: GPL-3.0-only
// Issue #225 (Sacha, 2026-12-23): lines of fire are traced in 3D through smoke, paint and burning-oil clouds, with
// the heights Sacha ruled (#37): a weapon at half its vehicle's height, a turret weapon at its roof, a person's at
// 5 ft above the counter; clouds from their level's floor up 10 ft.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {CLOUD_DEPTH_FT,cloudLineDistance,cloudVolumes,firingHeight,targetHeight} from "../module/rules/cloud-lines.mjs";
import {cloudDistance} from "../module/rules/hazards.mjs";
import {sceneCloudVolumes} from "../module/services/cloud-lines.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A square cloud footprint between y0 and y1 inches, across the line x = 0.
const square=(y0,y1)=>[{x:-1,y:y0},{x:1,y:y0},{x:1,y:y1},{x:-1,y:y1}];
const ground=polygon=>({polygon,bottom:0,top:CLOUD_DEPTH_FT});
// A 10-inch line from y = 0 to y = 10 at x = 0, from height z0 to z1 (feet).
const line=(z0,z1,volumes)=>cloudLineDistance({x:0,y:0,z:z0},{x:0,y:10,z:z1},volumes);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} is not ${expected}`);

const bodied=body=>({system:{design:{body}}});
test("heights follow the vehicle's body: half its height for a mount, its roof for a turret, 5 ft for a person",()=>{
  const van=bodied("van"),sedan=bodied("sedan");
  assert.deepEqual([firingHeight({mount:"front",vehicle:van}),firingHeight({mount:"rear",vehicle:sedan}),firingHeight({mount:"turret",vehicle:van}),firingHeight({mount:"turret",vehicle:sedan}),firingHeight({pedestrian:true,vehicle:van})],[3.75,2.8125,7.5,5.625,5]);
  assert.deepEqual([targetHeight({part:"body",vehicle:van}),targetHeight({part:"tire",vehicle:sedan}),targetHeight({part:"turret",vehicle:van}),targetHeight({pedestrian:true}),targetHeight({ground:true,vehicle:van})],[3.75,2.8125,7.5,5,0]);
  // With no vehicle named, the lowest class of body.
  assert.deepEqual([firingHeight({mount:"front"}),firingHeight({mount:"turret"}),targetHeight({part:"body"}),targetHeight({part:"turret"})],[1.875,3.75,1.875,3.75]);
});

test("a same-level line measures exactly as the flat check: it stays below the 10 ft top",()=>{
  const clouds=[square(2,4),square(6,7)];
  for(const [z0,z1] of [[3,3],[5,3],[3,5],[5,5]])close(line(z0,z1,clouds.map(ground)),cloudDistance({x:0,y:0},{x:0,y:10},clouds));
  close(line(3,3,clouds.map(ground)),3);
  // Counters on a raised level with floor 30 ft see that level's clouds the same way.
  close(line(33,35,clouds.map(polygon=>({polygon,bottom:30,top:40}))),3);
});

test("firing down from an overpass counts only the smoke near the target, below its top",()=>{
  // From 33 ft (a body mount on a 30 ft overpass) to 3 ft: the line is below 10 ft for t >= 23/30.
  close(line(33,3,[ground(square(7,10))]),10*(1-23/30));
  close(line(33,3,[ground(square(9,10))]),1);
});

test("firing up out of smoke counts only the stretch before the line climbs out",()=>{
  // From 3 ft up to 33 ft: the line is below 10 ft for t <= 7/30.
  close(line(3,33,[ground(square(0,3))]),10*7/30);
  close(line(3,33,[ground(square(0,1))]),1);
});

test("a line passing over a cloud near the firer does not count it",()=>{
  assert.equal(line(33,3,[ground(square(0,3))]),0);
  // The same cloud on the overpass's own level does count there.
  close(line(33,3,[{polygon:square(0,3),bottom:30,top:40}]),10*(1/10));
});

test("a turret can fire over a cloud that blocks a body mount at the same counter",()=>{
  // A van stands 6 ft up a ramp: its body mount is inside the cloud near it, its turret 3.5 ft above the top.
  const van=bodied("van"),clouds=[ground(square(0,3))],target=6+targetHeight({part:"body",vehicle:van});
  close(line(6+firingHeight({mount:"front",vehicle:van}),target,clouds),3);
  assert.equal(line(6+firingHeight({mount:"turret",vehicle:van}),target,clouds),0);
});

test("pedestrians fire and are aimed at from 5 ft",()=>{
  const pedestrian=firingHeight({pedestrian:true});
  // A pedestrian on a 30 ft overpass shooting a pedestrian on the ground through smoke around the target.
  const height=30+pedestrian,low=targetHeight({pedestrian:true});
  // Below 10 ft for t >= (35-10)/30.
  close(line(height,low,[ground(square(5,10))]),10*(1-25/30));
  close(line(pedestrian,low,[ground(square(5,10))]),5);
});

test("cloud volumes start at their level's floor; no level or every level starts at 0",()=>{
  const floors=new Map([["ground",0],["deck",30]]),polygon=square(0,1);
  assert.deepEqual(cloudVolumes([{polygon,levels:[]}],floors),[{polygon,bottom:0,top:10}]);
  assert.deepEqual(cloudVolumes([{polygon,levels:["ground","deck"]}],floors),[{polygon,bottom:0,top:10}]);
  assert.deepEqual(cloudVolumes([{polygon,levels:["deck"]}],floors),[{polygon,bottom:30,top:40}]);
  assert.deepEqual(cloudVolumes([{polygon,levels:["gone"]}],floors),[{polygon,bottom:0,top:10}]);
  assert.deepEqual(cloudVolumes([{polygon,levels:["deck"]}],new Map([["ground",0],["deck",30],["roof",60]])),[{polygon,bottom:30,top:40}]);
  assert.deepEqual(cloudVolumes([{polygon,levels:["deck","roof"]}],new Map([["ground",0],["deck",30],["roof",60]])).map(volume=>volume.bottom),[30,60]);
  // A one-level scene's cloud stays on that level's floor.
  assert.deepEqual(cloudVolumes([{polygon,levels:["deck"]}],new Map([["deck",30]])),[{polygon,bottom:30,top:40}]);
});

test("a line touching a cloud only where its height band meets the footprint's edge crosses none of it",()=>{
  // From 33 ft to 3 ft, the line drops below 10 ft at t = 23/30; a footprint ending there is only touched.
  assert.equal(line(33,3,[ground(square(0,10*23/30))]),0);
});

// Through the real attack command: the fixture grid is 100 px to the inch. The firer's counter is centred at
// y 4.5 in and the target's at y 0.5 in, so the 4-inch line runs down the x = 0.25 in column.
const UPPER="upperLevel000000";
async function shot(cloud,{firerElevation=0,targetElevation=0}={}) {
  resetGameplay();
  scene.levels.set(UPPER,{elevation:{bottom:30}});
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Firer",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  await gun(a);const weapon=a.items.at(-1);
  const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  Object.assign(source,firerElevation?{elevation:firerElevation,level:UPPER}:{});
  Object.assign(target,targetElevation?{elevation:targetElevation,level:UPPER}:{});
  await command("start");
  roadDrawing({x:0,y:cloud.y,rotation:0,levels:[cloud.level??"defaultLevel0000"],shape:{width:50,height:cloud.height},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  const report=await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0});
  return Number(/"visibility":(-?\d+)/.exec(report)[1]);
}

test("a same-level shot through smoke takes the same penalty as before",async()=>{
  // Smoke from y 2 to 3 in: 1 inch of the line, two half-inch steps.
  assert.equal(await shot({y:200,height:100}),-2);
});

test("a shot down from an overpass counts the ground smoke near the target, not near the firer",async()=>{
  // 33 ft to 3 ft over the 3.5 in from the front at y 4: below 10 ft from t = 23/30, i.e. y < 1.32 in; smoke from y 1 to 2 gives 0.32 in.
  assert.equal(await shot({y:100,height:100},{firerElevation:30}),-1);
  assert.equal(await shot({y:300,height:100},{firerElevation:30}),0);
});

test("a shot up to an overpass counts the ground smoke it starts in",async()=>{
  // 3 ft to 33 ft: below 10 ft until y 3.18 in; smoke from y 3 to 4 gives 0.82 in.
  assert.equal(await shot({y:300,height:100},{targetElevation:30}),-2);
  // Smoke recorded on the overpass level fills 30-40 ft, which the climbing line reaches only near the target.
  assert.equal(await shot({y:300,height:100,level:UPPER},{targetElevation:30}),0);
});

test("the scene reader takes level ids from a Foundry collection that iterates its values",()=>{
  // Foundry's Collection extends Map but yields its documents, not [id, document] pairs, when iterated.
  class Collection extends Map {*[Symbol.iterator](){yield* this.values();}}
  const levels=new Collection([["ground",{elevation:{bottom:0}}],["deck",{elevation:{bottom:30}}]]);
  const zone=(id,levelIds)=>({data:{kind:"smoke"},levels:levelIds,pose:{x:0,y:0,rotation:0},length:1,width:1,id});
  const volumes=sceneCloudVolumes({levels},1,()=>[zone("a",["deck"]),zone("b",[]),{data:{kind:"oil"},levels:[],pose:{x:0,y:0,rotation:0},length:1,width:1}]);
  assert.deepEqual(volumes.map(volume=>[volume.bottom,volume.top]),[[30,40],[0,10]]);
});
