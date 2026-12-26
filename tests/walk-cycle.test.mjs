// SPDX-License-Identifier: GPL-3.0-only
// Someone on foot walks a cycle forward or pushes it back from beside it (Sacha's house rule, 2026-12-25; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {walkShift,walkingPhase} from "../module/rules/walk-cycle.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay,roadDrawing,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A riderless cycle heading `rotation`, with a helper who isn't in its crew beside its left side.
async function beside({rotation=0,x=375,y=400}={}) {
  const p=driver("Rider"),q=driver("Helper"),a=vehicle("Bike",p);q.system.pedestrian={pace:"stationary"};game.actors.push(p,q,a);
  Object.assign(a.system.design,{body:"cycleMedium",wheels:2});a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));a.system.crew=[];
  const bike=token(a,400,400,rotation),foot=token(q,x,y,0);bike.width=bike.height=0.5;foot.width=foot.height=0.25;canvas.scene=scene;await command("start");
  Object.assign(foot,{x,y});
  return {p,q,a,bike,foot,walk:(direction="forward",person=q)=>command("walkCycle",person,{targetUuid:bike.uuid,direction})};
}
const at=token=>[token.x,token.y];
function edge(y,dir,x=0,end=1000) {
  scene.walls={contents:[{toObject:()=>({_id:"lip",c:[x,y,end,y],dir,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}})}]};
}
test("walking over a ledge starts a front drop and the walker falls separately",async()=>{
  const f=await beside();edge(395,2);f.foot.elevation=f.bike.elevation=15;
  const report=await f.walk();
  assert.match(report,/front end first/);
  assert.match(report,/Helper falls 15 ft/);
  assert.equal(f.a.system.turnState.falling.drop.kind,"front");
  assert.equal(f.a.system.turnState.falling.speed,2.5);
  assert.deepEqual([f.q.system.health.value,f.foot.elevation,f.q.system.pedestrian.prone],[2,0,true]);
});
test("a refused injury save leaves the cycle falling and retries only the walker's injury",async()=>{
  const f=await beside();edge(395,2);f.foot.elevation=f.bike.elevation=15;
  const settings=game.settings,set=settings.set;
  settings.set=function(scope,key,value){if(key==="encounter"&&value.pending.some(hit=>hit.climbFall))throw new Error("offline");return set.apply(this,arguments);};
  try{await assert.rejects(f.walk(),/will be retried/);}finally{settings.set=set;}
  assert.equal(f.a.system.turnState.falling.drop.kind,"front");
  assert.equal(f.q.system.pedestrian.fallDue.damage,1);
  assert.equal(f.q.system.health.value,3);
  await phases(1);
  assert.equal(f.q.system.health.value,2);
  assert.equal(f.q.system.pedestrian.fallDue,null);
});
test("a backwards push over a short edge drops the rear wheel alone",async()=>{
  const f=await beside();edge(460,1,400);
  await f.walk("back");
  assert.equal(f.a.system.turnState.falling.drop.kind,"rear");
  assert.equal(f.q.system.health.value,3);
});
const region=(kind,x,y,size=50,more={})=>{const made=new RegionDocument();made.name="Patch";Object.assign(made.source,{name:"Patch",shapes:[{type:"rectangle",x,y,width:size,height:size,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind,...more}}}});scene.regions.push(made);return made;};

test("one square is a quarter inch along the heading, in phase 1 only",()=>{
  assert.deepEqual(walkShift(0,"forward",100),{x:0,y:-25});assert.deepEqual(walkShift(0,"back",100),{x:0,y:25});
  assert.deepEqual(walkShift(90,"forward",100),{x:25,y:0});assert.deepEqual(walkShift(45,"back",100),{x:-18,y:18});
  assert.deepEqual([1,2,3,4,5].map(phase=>walkingPhase({phase})),[true,false,false,false,false]);
});

for(const [direction,dy,text] of [["forward",-25,/walked Bike one square forward/],["back",25,/pushed Bike one square back/]])
  test(`both counters move one square ${direction}, with no engine, fuel or crew place`,async()=>{
    const f=await beside();f.a.system.ignition={running:false};f.a.system.power.value=0;
    assert.match(await f.walk(direction),text);
    assert.deepEqual(at(f.bike),[400,400+dy]);assert.deepEqual(at(f.foot),[375,400+dy]);assert.equal(f.a.system.speed,0);assert.equal(saved.movementStarted,true);
  });

test("it is one square a turn, and the whole turn's movement and firing action",async()=>{
  const f=await beside();Object.assign(f.q.system.pedestrian,{pace:"run",speed:12.5});await f.walk();
  await assert.rejects(f.walk(),/firing action/);
  await assert.rejects(command("movePedestrian",f.q,{dx:-1,dy:0,tokenUuid:f.foot.uuid}),/No quarter-inch step/);
  await assert.rejects(command("board",f.q,{targetUuid:f.bike.uuid,side:"left",harness:false}));
  await phases(1);await assert.rejects(f.walk(),/firing action/);await assert.rejects(command("movePedestrian",f.q,{dx:-1,dy:0,tokenUuid:f.foot.uuid}),/No quarter-inch step/);await phases(4);
  await f.walk();assert.deepEqual(at(f.bike),[400,350]);assert.deepEqual(at(f.foot),[375,350]);
  await phases(1);f.q.system.lastFired="";f.q.system.pedestrian.movementTurn="";await assert.rejects(f.walk(),/in phase 1/);
});

test("the walker lets go without an action and gets on next turn as usual",async()=>{
  const f=await beside();f.a.system.crew=[{actorId:f.q.id,role:"driver"}];await f.walk();await phases(5);
  assert.match(await command("board",f.q,{targetUuid:f.bike.uuid,side:"left",harness:false}),/entering seat/);
});

test("two people can't walk one cycle twice in a turn",async()=>{
  const f=await beside();f.p.system.pedestrian={pace:"stationary"};f.p.system.onFoot=true;const other=token(f.p,450,400,0);other.width=other.height=0.25;
  saved.participants.push(f.p.uuid);await f.walk();Object.assign(other,{x:450,y:375});
  await assert.rejects(f.walk("back",f.p),/Helper has already walked this cycle/);
});

const REFUSED={
  "someone aboard":[f=>{f.a.system.crew=[{actorId:f.p.id,role:"driver"}];},/Rider is on the cycle/],
  "a car":[f=>{f.a.system.design.body="midsize";},/Only a cycle/],
  "a moving cycle":[f=>{f.a.system.speed=5;},/standing still/],
  "a fallen cycle":[f=>{f.a.system.turnState.fallenCycle={id:"a",at:1};},/fallen over/],
  "a cycle that rolled":[f=>{f.a.system.turnState.rolledTo={side:"wheels",drivable:false};},/cycle never can/],
  "a cycle without a wheel":[f=>{Object.assign(f.a.system.tires[0],{value:0,wheelLost:true});},/lost a wheel/],
  "a wreck":[f=>{f.a.system.destroyed=true;},/destroyed/],
  "a prone helper":[f=>{f.q.system.pedestrian.prone=true;},/Stand up/],
  "a stunned helper":[f=>{f.q.system.personalEffects={stunned:50};},/can't manage/],
  "an unconscious helper":[f=>{f.q.system.health.value=1;},/cannot act/],
  "a sprinter":[f=>{f.q.system.pedestrian.pace="sprint";},/than a sprint/],
  "one carrying an obstacle":[f=>{f.q.system.carriedObstacle={id:"crate",name:"Crate"};},/Put the obstacle down/],
  "one who fired":[f=>{f.q.system.lastFired=`${saved.id}:${saved.turn}`;},/firing action/],
  "one who moved":[f=>{Object.assign(f.q.system.pedestrian,{movementTurn:`${saved.id}:${saved.turn}`,turnMoved:0.25});},/already moved/],
  "one not beside it":[f=>{f.foot.x=325;},/beside the cycle/],
  "one in front of it":[f=>{f.foot.x=412;f.foot.y=374;},/beside the cycle/],
  "a car in the way":[f=>{const q=driver("Q"),b=vehicle("Van",q);token(b,400,310,0);},/Van is in the way/],
  "a person in the helper's way":[f=>{const q=driver("Bystander"),t=token(q,375,375,0);t.width=t.height=0.25;},/Bystander is in the way/],
  "rubble ahead of the cycle":[()=>region("rubble",400,340),/vehicles cannot enter rubble/],
  "a fixed obstacle ahead of the cycle":[()=>region("fixedObstacle",400,340,50,{dp:30}),/can't be walked through a fixed obstacle/],
  "a low arena wall ahead of the cycle":[()=>region("fixedObstacle",400,340,50,{dp:80,wall:"low"}),/can't be walked through a fixed obstacle/],
  "a crash barrier ahead of the cycle":[()=>region("crashBarrier",400,340),/can't be walked through a crash barrier/],
  "a bunker ahead of the cycle":[()=>region("bunker",400,340),/pedestrian bunker/],
  "a wide ditch ahead of the cycle":[()=>region("ditch",400,340,50,{widthFeet:2}),/ditch 2 ft wide/],
  "deep water ahead of the cycle":[()=>region("water",400,340,50,{depthFeet:4}),/water over 3 ft deep/],
  "deep water beside the cycle":[()=>region("water",330,350,50,{depthFeet:4}),/can't enter water over 3 ft deep/],
  "a heavy arena wall in the walker's path":[()=>region("fixedObstacle",350,350,50,{dp:80,wall:"heavy"}),/heavy wall/],
  "a solid obstacle in the walker's path":[()=>region("fixedObstacle",350,350,50,{dp:30}),/Patch is in the way/],
  "a bunker in the walker's path":[()=>region("bunker",350,350,50),/pedestrian bunker/]
};
for(const [name,[change,reason]] of Object.entries(REFUSED))
  test(`it is refused with ${name}, and nothing moves`,async()=>{
    const f=await beside();change(f);const before=[...at(f.bike),...at(f.foot)];
    await assert.rejects(f.walk(),reason);assert.deepEqual([...at(f.bike),...at(f.foot)],before);assert.equal(f.q.system.pedestrian.walkedCycle,undefined);
  });

test("paved, shoulder, ramp and climb terrain don't stop walking a cycle (#583, #598)",async()=>{
  for(const [kind,extra] of [["paved",{}],["shoulder",{}],["ramp",{angle:30}],["climb",{climb:"tree"}]]) {
    resetGameplay();
    const f=await beside();region(kind,300,300,200,extra);
    const report=await f.walk();assert.deepEqual(at(f.bike),[400,375],kind);
    if(kind==="shoulder")assert.equal(f.a.system.conditions.surface,"shoulder");
    if(kind==="ramp")assert.doesNotMatch(report,/jump|launch|airborne/i);
  }
});

test("walking a cycle resolves debris, loose obstacles, curbs, narrow ditches and shallow water (#598)",async()=>{
  // Debris on the cycle's path triggers tire rolls and D1 hazard; walker is unaffected.
  const d=await beside();region("debris",400,350,50);
  const debrisReport=await d.walk();
  assert.deepEqual(at(d.bike),[400,375]);assert.match(debrisReport,/Bike, Patch \(debris\):/);
  // Loose obstacle on the cycle's path triggers tire rolls and D3 hazard.
  resetGameplay();
  const o=await beside();region("obstacle",400,350,50);
  const obstacleReport=await o.walk();
  assert.deepEqual(at(o.bike),[400,375]);assert.match(obstacleReport,/Bike, Patch \(obstacle\):/);
  // Curb on the cycle's path resolves D3 hazard.
  resetGameplay();
  const c=await beside();region("curb",400,350,50);
  const curbReport=await c.walk();
  assert.deepEqual(at(c.bike),[400,375]);assert.match(curbReport,/Bike, Patch \(curb\): D3 hazard/);
  // Narrow ditch (< 2 ft) resolves crossing hazard for the cycle.
  resetGameplay();
  const n=await beside();region("ditch",400,350,50,{widthFeet:1.5});
  const ditchReport=await n.walk();
  assert.deepEqual(at(n.bike),[400,375]);assert.match(ditchReport,/Bike, Patch \(ditch\): D3 hazard/);
  // Shallow water (1 ft) ahead of both counters resolves cleanly.
  resetGameplay();
  const w=await beside();region("water",330,250,150,{depthFeet:1});
  const waterReport=await w.walk();
  assert.deepEqual(at(w.bike),[400,375]);assert.deepEqual(at(w.foot),[375,375]);
  assert.match(waterReport,/Bike, Patch \(water\): D2 hazard/);
});

test("walking a cycle into 2 ft water drowns a standard power plant, while off-road suspension stays dry (#598)",async()=>{
  const std=await beside();
  const [plant]=await std.a.createEmbeddedDocuments("Item",[{name:"Cycle engine",type:"component",system:{kind:"plant",location:"equipment",durability:{value:4,max:4}}}]);
  region("water",330,250,150,{depthFeet:2});
  const stdReport=await std.walk();
  assert.deepEqual(at(std.bike),[400,375]);
  assert.match(stdReport,/Helper waded through water \(Patch \(2 ft\)\)/);
  assert.match(stdReport,/drowns out/);
  assert.equal(plant.system.drowned?.wet,true);
  resetGameplay();
  const off=await beside();off.a.system.design.suspension="offroad";
  const [offPlant]=await off.a.createEmbeddedDocuments("Item",[{name:"Cycle engine",type:"component",system:{kind:"plant",location:"equipment",durability:{value:4,max:4}}}]);
  region("water",330,250,150,{depthFeet:2});
  const offReport=await off.walk();
  assert.deepEqual(at(off.bike),[400,375]);
  assert.doesNotMatch(offReport,/drowns out/);
  assert.notEqual(offPlant.system.drowned?.wet,true);
});

test("the walker can step through rubble or across a low arena wall beside the cycle, and must climb out of a wide ditch (#598)",async()=>{
  // Walker steps into rubble beside the cycle on the road.
  const r=await beside();region("rubble",350,350,50);
  const rubbleReport=await r.walk();
  assert.deepEqual(at(r.bike),[400,375]);assert.deepEqual(at(r.foot),[375,375]);
  assert.match(rubbleReport,/Helper walked through rubble \(Patch\)/);
  assert.equal(r.q.system.pedestrian.rubbleTurn,`${saved.id}:${saved.turn}`);
  // Walker crosses a low arena wall beside the cycle while the cycle stays clear of it.
  resetGameplay();
  const lw=await beside();region("fixedObstacle",350,350,50,{dp:80,wall:"low"});
  await lw.walk();assert.deepEqual(at(lw.bike),[400,375]);assert.deepEqual(at(lw.foot),[375,375]);
  // Walker starting in a 2 ft ditch beside the cycle cannot step out without climbing first, and can after climbing.
  resetGameplay();
  const dt=await beside();region("ditch",350,400,50,{widthFeet:2});
  await assert.rejects(dt.walk(),/Climbing out of a ditch 2 ft wide or more takes a full turn/);
  await command("climbDitch",dt.q,{tokenUuid:dt.foot.uuid});
  await phases(5);
  const climbedReport=await dt.walk();
  assert.deepEqual(at(dt.bike),[400,375]);assert.deepEqual(at(dt.foot),[375,375]);
  assert.match(climbedReport,/Helper climbed out of Patch/);
});

test("a faster mover goes first",async()=>{
  const f=await beside(),q=driver("Pilot"),b=vehicle("Van",q);game.actors.push(q,b);token(b,900,900,0);b.system.speed=50;saved.participants.push(b.uuid);
  await assert.rejects(f.walk(),/Van has faster movement/);
});

test("a move that isn't saved spends nothing; one saved for a single counter goes to the GM",async()=>{
  const f=await beside(),update=scene.updateEmbeddedDocuments,before=structuredClone(f.q.system.pedestrian);
  scene.updateEmbeddedDocuments=async()=>{};
  await assert.rejects(f.walk(),/did not move.*nothing was spent/);assert.deepEqual(f.q.system.pedestrian,before);assert.notEqual(f.q.system.lastFired,`${saved.id}:${saved.turn}`);
  scene.updateEmbeddedDocuments=async(type,updates)=>update(type,updates.slice(0,1));
  await assert.rejects(f.walk(),/GM reconciles/);assert.equal(f.q.system.pedestrian.turnMoved,0.25);assert.equal(saved.movementStarted,true);
});

test("a counter on another scene level isn't in the way",async()=>{
  const f=await beside(),b=vehicle("Van",driver("Q"));token(b,400,310,0).level="upperLevel000000";
  await f.walk();assert.deepEqual(at(f.bike),[400,375]);
});

test("a hazard on the way affects the cycle, and the walker beside it isn't hit by it",async()=>{
  const f=await beside();f.a.system.tires.forEach(tire=>{tire.value=1;});
  roadDrawing({x:405,y:345,rotation:0,shape:{width:40,height:40},flags:{"ballistic-asphalt":{hazard:{kind:"spikes",encounter:saved.id,created:0,checked:[],charges:1}}}});
  const report=await f.walk();assert.match(report,/Bike, tire spikes/);assert.doesNotMatch(report,/hits Helper|Bike, Helper/);assert.equal(f.q.system.health.value,3);
});
