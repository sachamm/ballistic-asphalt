// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37: pedestrians move through rubble one square per turn, and
// only in phase 1.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {rubbleUnder,rubbleStepRefusal,RUBBLE_PHASE} from "../module/rules/pedestrian-rubble.mjs";
import {pedestrianAllowance,pedestrianCanMove} from "../module/rules/pedestrians.mjs";
import {resetGameplay,driver,token,command,scene,saved,RegionDocument} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const rect=(x,y,width,height,extra={})=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false,...extra});
function terrainRegion(name,terrain,shapes) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";
  Object.assign(region.source,{name,shapes,flags:{"ballistic-asphalt":{terrain}}});
  region.getFlag=(scope,key)=>region.source.flags?.[scope]?.[key];
  scene.regions.push(region);return region;
}
// 100 px per inch: the walker's square is 25 px. The rubble starts at its
// right edge, so the walker touches it without being in it.
async function walker({rotation=0}={}) {
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;
  await command("start");
  const x0=t.x;terrainRegion("Collapsed store",{kind:"rubble"},[rect(x0+25,t.y-100,100,300,rotation?{rotation}:{})]);
  return {p,t,x0,step:(dx,dy=0)=>command("movePedestrian",p,{dx,dy})};
}
const toPhase=async phase=>{while(saved.phase!==phase)await command("next");};
// Declines any movement left in each phase on the way.
const finishTo=async(p,phase)=>{do{await command("finishPedestrianMove",p);await command("next");}while(saved.phase!==phase);};

test("rubble Regions under a pedestrian's square need interior overlap",()=>{
  const region={kind:"rubble",name:"heap",points:[{x:1,y:0},{x:2,y:0},{x:2,y:1},{x:1,y:1}]};
  assert.deepEqual(rubbleUnder([region],[{x:0.875,y:0.5}]),[],"an edge touch is not being in rubble");
  assert.deepEqual(rubbleUnder([region],[{x:0.875,y:0.5},{x:1.125,y:0.5}]),[region]);
  assert.deepEqual(rubbleUnder([{...region,kind:"debris"}],[{x:1.5,y:0.5}]),[]);
});

test("a rubble step needs phase 1, no earlier movement this turn and a moving pace",()=>{
  assert.equal(RUBBLE_PHASE,1);
  assert.equal(rubbleStepRefusal({phase:1,movedThisTurn:0,canMove:true}),null);
  assert.match(rubbleStepRefusal({phase:2,movedThisTurn:0,canMove:true}),/only in phase 1/);
  assert.match(rubbleStepRefusal({phase:1,movedThisTurn:0.25,canMove:true}),/one square per turn/);
  assert.match(rubbleStepRefusal({phase:1,movedThisTurn:0,canMove:false}),/cannot move/);
});

test("entering rubble in phase 1 is the walker's whole turn of movement",async()=>{
  const {p,t,x0,step}=await walker();
  const report=await step(1);
  assert.match(report,/through rubble \(Collapsed store\); no further movement this turn/);
  assert.equal(t.x,x0+25);
  assert.equal(pedestrianAllowance(p.system,saved),0);
  for(const phase of [2,3,4,5]) {
    await toPhase(phase);
    await assert.rejects(step(1),/only in phase 1/);
  }
  assert.equal(t.x,x0+25);
  // The next turn's phase 1 allows the next square.
  await command("next");assert.equal(saved.phase,1);
  await step(1);assert.equal(t.x,x0+50);
  await assert.rejects(step(1),/one square per turn/);
});

// Sacha's ruling (2026-12-24): only a step whose destination square is in
// rubble is rubble movement; stepping out onto open ground is ordinary.
test("stepping out of rubble in a later phase is an ordinary step",async()=>{
  const {p,t,x0,step}=await walker();
  await step(1);await command("next");await toPhase(1);
  // Phase 1 of the next turn is declined, so the step out comes in phase 2.
  await finishTo(p,2);
  const report=await step(-1);
  assert.equal(t.x,x0);
  assert.doesNotMatch(report,/through rubble/);assert.match(report,/this phase/);
});

test("after a rubble square no open-ground step remains that turn",async()=>{
  const {t,x0,step}=await walker();
  await step(1);
  await assert.rejects(step(-1),/No quarter-inch step remains/);
  await command("next");await assert.rejects(step(-1),/No quarter-inch step remains/);
  assert.equal(t.x,x0+25);
});

test("a walker standing in rubble is refused a deeper step in phase 2",async()=>{
  const {p,t,x0,step}=await walker();
  await step(1);await command("next");await toPhase(1);
  // A fresh turn whose phase 1 is declined.
  await finishTo(p,2);
  await assert.rejects(step(1),/only in phase 1/);
  assert.equal(t.x,x0+25);
});

test("rubble to rubble takes the next turn's phase-1 square, once",async()=>{
  const {t,x0,step}=await walker();
  await step(1);await command("next");await toPhase(1);
  await step(1);assert.equal(t.x,x0+50);
  await assert.rejects(step(1),/one square per turn/);
});

test("declining phase-1 movement also gives up the rubble square",async()=>{
  const {t,x0,step}=await walker();
  await command("finishPedestrianMove",game.actors.at(-1));
  await assert.rejects(step(1),/already moved or finished moving/);
  assert.equal(t.x,x0);
});

test("stepping out of rubble in phase 1 does not use the rubble square",async()=>{
  const {p,t,x0,step}=await walker();
  await step(1);await command("next");await toPhase(1);
  const turn=`${saved.id}:${saved.turn}`;
  await step(-1);assert.equal(t.x,x0);
  assert.notEqual(p.system.pedestrian.rubbleTurn,turn);
  assert.equal(p.system.pedestrian.turnMoved,0.25);assert.ok(p.system.pedestrian.turnBudget>0.25);
  // Running normally moves a square in phase 2 as well; the turn goes on.
  await finishTo(p,2);assert.ok(pedestrianAllowance(p.system,saved)>0);
  await step(-1);assert.equal(t.x,x0-25);
});

test("a pedestrian who moved on open ground this turn cannot enter rubble until the next phase 1",async()=>{
  const {p,t,x0,step}=await walker();const y0=t.y;
  await step(0,1);assert.equal(t.y,y0+25);
  await assert.rejects(step(1),/already moved or finished moving/);
  await finishTo(p,2);
  await assert.rejects(step(1),/only in phase 1/);
  await finishTo(p,1);
  await step(1);assert.equal(t.x,x0+25);
});

test("walking along the rubble edge is ordinary movement",async()=>{
  const {p,t,step}=await walker();const y0=t.y;
  const report=await step(0,1);
  assert.doesNotMatch(report,/rubble/);assert.equal(t.y,y0+25);
  assert.equal(p.system.pedestrian.rubbleTurn,undefined);
});

test("a crawler may take its rubble square in phase 1; a stationary walker may not",async()=>{
  const {p,step}=await walker();
  await command("pedestrianPace",p,{pace:"stationary"});
  assert.equal(pedestrianCanMove(p.system,saved),false);
  await assert.rejects(step(1),/cannot move this turn/);
  await command("dropProne",p);await command("pedestrianPace",p,{pace:"crawl"});
  // Crawling normally moves only in phases 2 and 4.
  assert.equal(pedestrianAllowance(p.system,saved),0);
  await step(1);assert.equal(p.system.pedestrian.rubbleTurn,`${saved.id}:${saved.turn}`);
});

test("a rubble Region whose shape cannot be read is named in the step report",async()=>{
  const {t,x0,step}=await walker({rotation:45});
  const report=await step(1);
  assert.match(report,/Collapsed store: rubble ignored; Terrain rectangles must be unrotated/);
  assert.equal(t.x,x0+25);
});

test("a rubble step uses the whole turn's movement, so the walker cannot then strike in melee",async()=>{
  const {p,t,x0,step}=await walker();
  // Another walker stands adjacent to the square inside the rubble.
  const q=driver("Neighbour");q.system.pedestrian={pace:"stationary"};game.actors.push(q);const target=token(q,x0+50,t.y,0);saved.participants.push(q.uuid);
  await step(1);
  assert.equal(p.system.pedestrian.turnMoved,0.25);assert.equal(p.system.pedestrian.turnBudget,0.25);
  await assert.rejects(command("meleeAttack",p,{targetUuid:target.uuid}),/moved more than half the turn's movement allowance/);
  assert.equal(saved.pending.length,0);
});

test("one open-ground square leaves melee available, unlike a rubble square",async()=>{
  const {p,t,x0,step}=await walker();
  const q=driver("Neighbour");q.system.pedestrian={pace:"stationary"};game.actors.push(q);const target=token(q,x0-50,t.y,0);saved.participants.push(q.uuid);
  await step(0,-1);
  assert.ok(p.system.pedestrian.turnBudget>0.5);
  // The attack is admitted and resolved (hit or miss); it uses the firing action.
  const report=await command("meleeAttack",p,{targetUuid:target.uuid});
  assert.match(report,/vs \d+/);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
});

test("a crawler that declines phase-1 movement cannot then crawl into rubble",async()=>{
  const {p,t,x0,step}=await walker();
  await command("dropProne",p);await command("pedestrianPace",p,{pace:"crawl"});
  // Crawling allots nothing in phase 1, so declining spends nothing there.
  assert.equal(pedestrianAllowance(p.system,saved),0);
  await command("finishPedestrianMove",p);
  assert.equal(p.system.pedestrian.declinedTurn,`${saved.id}:${saved.turn}`);
  await assert.rejects(step(1),/already moved or finished moving/);
  assert.equal(t.x,x0);assert.equal(p.system.pedestrian.rubbleTurn,undefined);
});

// The square's corner path on a diagonal step sweeps past a Region corner
// between the sampled positions (every 0.05 inch): only positions about
// 46-48% of the way along overlap it.
const CLIP={x:0.24,y:-0.005};
test("rubble clipped at a corner between sampled positions is still entered",()=>{
  const region={kind:"rubble",name:"corner",points:[CLIP,{x:0.6,y:-0.005},{x:0.6,y:-0.5},{x:0.24,y:-0.5}]};
  const start={x:0,y:0,rotation:0},end={x:0.25,y:0.25,rotation:0};
  assert.deepEqual(rubbleUnder([region],[start]),[]);assert.deepEqual(rubbleUnder([region],[end]),[]);
  assert.deepEqual(rubbleUnder([region],[start,end]),[region]);
});

// Only the destination square counts (Sacha's ruling, 2026-12-24).
test("a diagonal step that only clips a rubble corner on the way is ordinary movement",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;
  await command("start");
  // Square centre in pixels; the Region's top-left corner sits at CLIP from it.
  const cx=t.x+12.5,cy=t.y+12.5;
  terrainRegion("Fallen wall",{kind:"rubble"},[rect(cx+CLIP.x*100,cy-50,60,50+CLIP.y*100)]);
  const report=await command("movePedestrian",p,{dx:1,dy:1});
  assert.doesNotMatch(report,/through rubble/);
  assert.equal(p.system.pedestrian.rubbleTurn,undefined);
});

test("a diagonal step out of rubble that clips another rubble Region is ordinary movement",async()=>{
  const p=driver("Walker");game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;
  await command("start");
  const x0=t.x,cx=t.x+12.5,cy=t.y+12.5;
  // The walker starts in a small heap inside its square; the step clips the
  // corner of a second heap and ends on open ground.
  terrainRegion("Heap",{kind:"rubble"},[rect(t.x+5,t.y+5,10,10)]);
  terrainRegion("Fallen wall",{kind:"rubble"},[rect(cx+CLIP.x*100,cy-50,60,50+CLIP.y*100)]);
  // Not limited to phase 1: phase 1 is declined and the step comes in phase 2.
  await finishTo(p,2);
  const report=await command("movePedestrian",p,{dx:1,dy:1});
  assert.doesNotMatch(report,/through rubble/);assert.match(report,/this phase/);
  assert.equal(t.x,x0+25);assert.equal(p.system.pedestrian.rubbleTurn,undefined);
});
