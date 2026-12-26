// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 27: a shot at the ground that misses lands astray by the grenade tables (Sacha's ruling of 2026-12-25,
// issue #34).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {groundShotDeviation} from "../module/rules/grenades.mjs";
import {resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

test("how far a missed ground shot strays depends on how much it missed by, and a natural 2 is always a miss",()=>{
  const formula=(total,required=7)=>groundShotDeviation({total,required}).formula;
  assert.deepEqual([6,5,4,3,2,1].map(total=>formula(total)),["1d6-1","1d6+1","2d6-2","2d6+3","2d6+3","3d6"]);
  assert.equal(formula(15),"1d6-1");
  assert.equal(groundShotDeviation({total:15,required:7}).disaster,false,"nothing is dropped inside the vehicle");
});

// The next dice, in order: a total for each roll.
function dice(...totals) {
  const Base=Roll;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();if(totals.length){this.total=totals.shift();this.dice=[{results:[{result:this.total,active:true}]}];}return this;}};
  return totals;
}
// The projector's front is at (4.25, 12) inches and it aims at a square 3 inches ahead.
async function projector(setup=()=>{}) {
  const p=driver("Pilot"),a=vehicle("Projector car",p);game.actors.push(p,a);const source=token(a,400,1200,0);canvas.scene=scene;
  await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];await setup();await command("start");
  return {weapon,fire:(extra={})=>command("attack",a,{tokenUuid:source.uuid,itemId:weapon.id,person:p.id,targetType:"ground",groundX:4.25,groundY:9,modifier:0,...extra})};
}
const centers=()=>[...scene.drawings].map(drawing=>[(drawing.x+25)/100,(drawing.y+25)/100]);

test("spikes that miss land to the side and long or short, one distance roll for each",async()=>{
  // 3 with +6 for the ground and two parked cars is 9 against 7: lower it to miss by one. Right, long; two squares, then three.
  const f=await projector(),left=dice(3,5,2,2,3),report=await f.fire({modifier:-3});
  assert.equal(left.length,0);assert.match(report,/miss/);
  assert.deepEqual(centers(),[[4.75,8.25]]);
  assert.match(report,/direction 5, long\/short die 2; across 1d6-1 \[2\] = 2; along 1d6-1 \[3\] = 3 quarter-inch squares; spike counter placed at \(4\.75, 8\.25\)/);
  assert.equal(f.weapon.system.ammunition.value,9);
});

test("a roll under the table's minimum says what it counts as",async()=>{
  const f=await projector();dice(3,4,0);
  assert.match(await f.fire({modifier:-3}),/along 1d6-1 \[0\] = 0, counted as 1 quarter-inch squares/);
  assert.deepEqual(centers(),[[4.25,8.75]]);
});

test("a hit still lands on its square and rolls nothing more",async()=>{
  const f=await projector(),left=dice(10,6);await f.fire();
  assert.deepEqual(centers(),[[4.25,9]]);assert.equal(left.length,1);
});

test("spikes going astray into another car, a wall or off the scene leave no counter, and the shot is spent",async()=>{
  const place=()=>{const q=driver("Bystander"),b=vehicle("Parked",q);game.actors.push(q,b);token(b,450,800,0);};
  let f=await projector(place);dice(3,5,2,2,3);
  assert.match(await f.fire({modifier:-3}),/no counter placed: someone or something is in the way/);
  assert.equal(scene.drawings.length,0);assert.equal(f.weapon.system.ammunition.value,9);
  resetGameplay();f=await projector();const wall=CONFIG.Canvas.polygonBackends.sight.testCollision;
  CONFIG.Canvas.polygonBackends.sight.testCollision=(from,to)=>to.y<850;dice(3,4,3);
  try{assert.match(await f.fire({modifier:-3}),/no counter placed: a wall is in the way/);}finally{CONFIG.Canvas.polygonBackends.sight.testCollision=wall;}
  resetGameplay();f=await projector();dice(3,2,18);
  assert.match(await f.fire({modifier:-3}),/no counter placed: it would lie off the scene/);
  assert.equal(scene.drawings.length,0);
});

test("automatic spikes that miss their set distance land astray too",async()=>{
  const f=await projector();f.weapon.system.automatic=true;f.weapon.system.automaticGroundRange=3;f.weapon.system.toHit=13;
  const report=String(await phases(5));
  assert.match(report,/quarter-inch squares; spike counter placed at/);assert.equal(scene.drawings.length,1);
  assert.equal(f.weapon.system.ammunition.value,9);
});
