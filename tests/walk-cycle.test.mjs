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
  "rubble ahead":[()=>region("rubble",400,340),/Patch is in the way/],
  "water beside it":[()=>region("water",330,350,50,{depthFeet:1}),/Patch is in the way/]
};
for(const [name,[change,reason]] of Object.entries(REFUSED))
  test(`it is refused with ${name}, and nothing moves`,async()=>{
    const f=await beside();change(f);const before=[...at(f.bike),...at(f.foot)];
    await assert.rejects(f.walk(),reason);assert.deepEqual([...at(f.bike),...at(f.foot)],before);assert.equal(f.q.system.pedestrian.walkedCycle,undefined);
  });

test("paved ground doesn't stop it",async()=>{
  const f=await beside();region("paved",300,300,200);await f.walk();assert.deepEqual(at(f.bike),[400,375]);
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
