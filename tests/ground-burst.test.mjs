// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 27: a burst weapon aimed at a square on the ground, to reach the people near it with its burst,
// takes the ground's bonus; a miss lands astray by the grenade tables (pp. 34-35). Issue #574. The fixture's dice
// show 3 unless a test sets them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,saved,driver,vehicle,token,command,scene,gun} from "./support/gameplay-fixture.mjs";
import {counterTargetSpeed} from "../module/rules/combat.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

// The next dice, in order: a total for each roll.
function dice(...totals) {
  const Base=Roll;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();if(totals.length){this.total=totals.shift();this.dice=[{results:[{result:this.total,active:true}]}];}return this;}};
  return totals;
}
// A rocket car's front is at (4.25, 12) inches and it aims at a square 3 inches ahead. Someone stands beside that square,
// another 5 inches off.
async function rocketCar({preset="rocket",setup=()=>{}}={}) {
  const p=driver("Pilot"),walker=driver("Walker"),far=driver("Far walker"),a=vehicle("Rocket car",p);
  for(const person of [walker,far])person.system.pedestrian={pace:"stationary"};
  game.actors.push(p,walker,far,a);const source=token(a,400,1200,0),near=token(walker,450,890,0);token(far,400,380,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);await setup({walker,near});await command("build",a);await command("start");
  return {a,p,walker,far,near,weapon,fire:(extra={})=>command("attack",a,{tokenUuid:source.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:4.25,groundY:9,modifier:0,...extra})};
}
const bursts=()=>saved.pending.filter(hit=>hit.personalBurst).map(hit=>[hit.actorUuid,hit.amount]);

test("in play a burst weapon that hits a ground square bursts there, on the people in reach, with the ground's bonus",async()=>{
  const f=await rocketCar(),rounds=f.weapon.system.ammunition.value,report=String(await f.fire({modifier:10}));
  assert.match(report,/Rocket car, Heavy rocket → ground \(4\.25, 9\): 2d6 6, total 22 vs 9: hit/);
  assert.match(report,/"location":4/,"the ground's +4");
  assert.match(report,/it bursts on the square: Walker: burst 1d6 \[3\] = 3; queued for phase end\./);
  assert.doesNotMatch(report,/Far walker/);
  assert.deepEqual(bursts(),[[f.walker.uuid,3]]);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
  assert.equal(scene.drawings.length,0,"nothing is left on the scene");
  await command("next");
  assert.equal(f.walker.system.health.value,0);assert.equal(f.far.system.health.value,3);
});

test("in play a wall between the square and a person shelters them from the burst",async()=>{
  const f=await rocketCar();f.near.x=650;f.near.y=880;
  const wall=CONFIG.Canvas.polygonBackends.sight.testCollision;CONFIG.Canvas.polygonBackends.sight.testCollision=(from,to)=>to.x>500;
  try {
    const report=String(await f.fire({modifier:10}));
    assert.match(report,/it bursts on the square: nobody on foot is in reach\./);
    assert.deepEqual(bursts(),[]);
  } finally {CONFIG.Canvas.polygonBackends.sight.testCollision=wall;}
});

test("in play a burst weapon that misses its square strays by the grenade tables and bursts where it comes down",async()=>{
  // 3 with +6 (the ground, and both cars still) less 1 is 8 against 9, a miss by one. Right, long; two squares, then three.
  const f=await rocketCar(),rounds=f.weapon.system.ammunition.value;f.near.x=440;f.near.y=810;
  const left=dice(3,5,2,2,3),report=String(await f.fire({modifier:-1}));
  assert.equal(left.length,0);
  assert.match(report,/2d6 3, total 8 vs 9: miss/);
  assert.match(report,/direction 5, long\/short die 2; across 1d6-1 \[2\] = 2; along 1d6-1 \[3\] = 3 quarter-inch squares; it comes down at \(4\.75, 8\.25\) and bursts: Walker: burst 1d6 \[3\] = 3; queued for phase end\./);
  assert.deepEqual(bursts(),[[f.walker.uuid,3]]);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
});

test("in play a burst that strays into a vehicle or a wall goes off against it; off the scene it bursts where it lands",async()=>{
  let f=await rocketCar({setup:()=>{const q=driver("Owner"),b=vehicle("Parked",q);game.actors.push(q,b);token(b,450,800,0);}});
  dice(3,5,2,2,3);
  assert.match(String(await f.fire({modifier:-1})),/quarter-inch squares; it goes off against Parked at \(4\.6\d*, 9\.\d+\) and bursts: Walker: burst 1d6 \[3\] = 3/);
  resetGameplay();f=await rocketCar();
  const wall=CONFIG.Canvas.polygonBackends.sight.testCollision;CONFIG.Canvas.polygonBackends.sight.testCollision=(from,to)=>to.y<850;dice(3,4,3);
  try {
    const report=String(await f.fire({modifier:-1})),[,y]=report.match(/goes off against a wall at \([\d.]+, ([\d.]+)\)/)??[];
    assert.ok(Number(y)>=8.5&&Number(y)<8.52,`a hair short of the wall: ${report}`);
  } finally {CONFIG.Canvas.polygonBackends.sight.testCollision=wall;}
  resetGameplay();f=await rocketCar();dice(3,2,18);
  assert.match(String(await f.fire({modifier:-1})),/direction 2; across 1d6-1 \[18\] = 18 quarter-inch squares; it comes down at \(-0\.25, 9\), off the scene, and bursts: nobody on foot is in reach\./);
});

test("a weapon with no burst, or a gun's explosive rounds, still cannot be aimed at the ground",async()=>{
  const p=driver("Pilot"),a=vehicle("Gun car",p);game.actors.push(p,a);const source=token(a,400,1200,0);canvas.scene=scene;
  const weapon=await gun(a);await command("start");
  await assert.rejects(command("attack",a,{tokenUuid:source.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:4.25,groundY:9,modifier:0}),/no supported ground effect/);
  resetGameplay();const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);const f=await rocketCar({preset:"gunExplosiveRounds"});
  await assert.rejects(f.fire(),/no supported ground effect/);
});

test("a guided missile or a laser-guided rocket is not aimed at the ground",async()=>{
  const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);};
  allow();let f=await rocketCar({preset:"wireMissile"});
  await assert.rejects(f.fire({modifier:10}),/A guided missile is fired at a vehicle, not at a part of it, a pedestrian or the ground/);
  resetGameplay();allow();f=await rocketCar({setup:async()=>{}});f.weapon.system.laserGuided=true;
  await assert.rejects(f.fire({modifier:10}),/no supported ground effect/);
});

test("in play a square past the weapon's range is missed and the shot reaches nothing",async()=>{
  const f=await rocketCar();f.weapon.system.maxRange=2;const rounds=f.weapon.system.ammunition.value;
  const report=String(await f.fire({modifier:10}));
  assert.match(report,/: miss; .*it is out of range and reaches nothing\./);
  assert.deepEqual(bursts(),[]);assert.equal(f.weapon.system.ammunition.value,rounds-1);
});

test("a variable pod bursts once per declared rocket on a ground square",async()=>{
  const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  const f=await rocketCar({preset:"variablePod"});
  const report=await f.fire({salvo:3,modifier:10});
  assert.match(report,/salvo -2, total 20 vs 9: hit/);
  assert.equal(bursts().length,3);
  assert.equal(f.weapon.system.ammunition.value,27);
});

test("in play each rocket of a pod aimed at the ground bursts by itself",async()=>{
  const f=await rocketCar({preset:"rocketPod"}),report=String(await f.fire({modifier:10}));
  const shots=(report.match(/2d6 \d+, total \d+ vs \d+: hit/g)??[]).length;
  assert.ok(shots>1,report);
  assert.equal(bursts().length,shots,"one burst on the walker for each rocket");
});

test("defender uses the best movement cell across either counter, including the boundary",()=>{
  const car=(x,y,rotation=0,length=1,width=0.5)=>({pose:{x,y,rotation},length,width});
  const firer=car(0,0);
  assert.equal(counterTargetSpeed(firer,car(0,-5),40,60),10);
  // The firer straddles the target's rear and side. Its center alone gives 10.
  assert.equal(counterTargetSpeed(firer,car(4.5,-5),40,60),60);
  assert.equal(counterTargetSpeed(firer,car(4.25,-5),40,60),60);
  assert.equal(counterTargetSpeed(firer,car(4.24,-5),40,60),10);
  // Only the target spans arcs. Seen from the front of the firer, its side gives half speed.
  assert.equal(counterTargetSpeed(car(0,0,0,0.1,0.1),car(4.5,-5),40,60),30);
  assert.equal(counterTargetSpeed(car(0,0,45),car(5,0,45),40,60),60);
});

test("a ground burst uses a named moving vehicle's speed but still bursts at the square",async()=>{
  let car;
  const f=await rocketCar({setup:()=>{
    const owner=driver("Reference driver"),b=vehicle("Crossing",owner);
    game.actors.push(owner,b);car=token(b,200,650,90);b.system.speed=60;
  }});
  await command("move",car.actor,{kind:"straight",distance:1});
  await command("move",car.actor,{kind:"straight",distance:1});
  const rounds=f.weapon.system.ammunition.value;
  await assert.rejects(f.fire({burstReference:true,targetUuid:f.near.uuid}),/visible vehicle/);
  await assert.rejects(f.fire({burstReference:true}),/visible vehicle/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
  const report=String(await f.fire({targetUuid:car.uuid,burstReference:true,modifier:10}));
  assert.match(report,/"speed":-4/);
  assert.match(report,/"stationaryTarget":0/);
  assert.match(report,/"location":4/);
  assert.match(report,/bursts on the square: Walker/);
  assert.deepEqual(bursts(),[[f.walker.uuid,3]]);
});
