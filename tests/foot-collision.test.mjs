// SPDX-License-Identifier: GPL-3.0-only
// Two people on foot colliding (Classic p. 45; Sacha's rulings of 2026-12-25; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {footCollisionDamage,footCollisionDice,footImpact,movingPerson} from "../module/rules/foot-collision.mjs";
import {phaseStamp as phaseStampOf} from "../module/rules/hazards.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases,gmNotices,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const north={dx:0,dy:-1,speed:12.5};
test("head-on adds the speeds, from behind subtracts them, anything else is the runner's alone",()=>{
  const speed=(dx,dy,other=12.5,runner=north)=>footImpact(runner,{dx,dy,speed:other});
  assert.deepEqual(speed(0,1),{type:"head-on",speed:25});assert.deepEqual(speed(1,1),{type:"head-on",speed:25});
  assert.deepEqual(speed(0,-1,5),{type:"from behind",speed:7.5});assert.deepEqual(speed(-1,-1,17.5),{type:"from behind",speed:0});
  assert.deepEqual(speed(1,0),{type:"from the side",speed:12.5});assert.deepEqual(footImpact(north),{type:"standing",speed:12.5});
});
test("each takes a fifth of the one roll, rounded down",()=>{
  assert.deepEqual([-3,0].map(footCollisionDamage),[0,0]);assert.deepEqual([4,5,6].map(footCollisionDamage),[0,1,1]);assert.deepEqual([7,10,12].map(footCollisionDamage),[1,2,2]);
  assert.deepEqual(footCollisionDice(25),{count:1,modifier:0});assert.deepEqual(footCollisionDice(35),{count:2,modifier:0});
});
test("a person is on the move for five phases after a step, unless they stopped or fired",()=>{
  const state={id:"duel",turn:2,phase:3},now=phaseStampOf(state),system={health:{value:3,max:3},onFoot:true,skills:{},pedestrian:{pace:"run",speed:10,lastStep:{encounter:"duel",turn:1,at:now-4,dx:1,dy:0}}};
  assert.deepEqual(movingPerson(system,state),{speed:10,dx:1,dy:0});
  const slow=structuredClone(system);slow.pedestrian.lastStep.rubble=true;assert.equal(movingPerson(slow,state).speed,2.5);
  // Stopped in the turn of that step, the one before this.
  for(const change of [s=>{s.lastFired="duel:1";},s=>{s.pedestrian.stoppedTurn="duel:1";},s=>{s.pedestrian.declinedTurn="duel:1";},s=>{s.pedestrian.ditchClimb={encounter:"duel",until:now+2};},s=>{s.pedestrian.lastStep.at=now-5;},s=>{s.pedestrian.lastStep.encounter="old";},s=>{s.pedestrian.pace="stationary";},s=>{s.lastFired="duel:2";},s=>{s.pedestrian.stoppedTurn="duel:2";},s=>{s.pedestrian.declinedTurn="duel:2";},s=>{delete s.pedestrian.lastStep;},
    s=>{s.health.value=0;},s=>{s.pedestrian.standingUntil=now+2;},s=>{s.boarding={encounter:"duel"};},s=>{s.personalOperation={encounter:"duel"};},s=>{Object.assign(s.pedestrian,{pace:"rest",restSeconds:2});}]) {
    const other=structuredClone(system);change(other);assert.equal(movingPerson(other,state),null);
  }
});

const rolls=total=>{globalThis.Roll=class{constructor(formula){this.formula=formula;rolls.last=formula;}async evaluate(){this.total=total;this.dice=[{results:[{active:true,result:total}]}];return this;}};};
const at=token=>[token.x,token.y];
const ground=(terrain,height=50)=>{const made=new RegionDocument();Object.assign(made.source,{name:"Ground",shapes:[{type:"rectangle",x:375,y:350,width:75,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});scene.regions.push(made);};
// Two people in adjacent squares, the second one north of the runner.
async function pair({pace="run",speed=12.5,other={pace:"stationary"},armor=null}={}) {
  const a=driver("Runner"),b=driver("Other");
  a.system.pedestrian={pace,speed,prone:pace==="crawl"};b.system.pedestrian={...other};if(armor)Object.assign(b.system,armor);
  game.actors.push(a,b);const from=token(a,400,400,0),to=token(b,400,375,0);for(const foot of [from,to])foot.width=foot.height=0.25;
  canvas.scene=scene;await command("start");Object.assign(from,{x:400,y:400});Object.assign(to,{x:400,y:375});
  return {a,b,from,to,step:(person=a,counter=from,dx=0,dy=-1)=>command("movePedestrian",person,{dx,dy,tokenUuid:counter.uuid})};
}

test("a runner's step into someone's square hurts both and stops the runner for the turn",async()=>{
  const f=await pair();rolls(6);
  const report=await f.step();
  assert.match(report,/Runner runs into Other at 12\.5 mph.*1 damage to each.*moves no more this turn/);assert.equal(rolls.last,"1d6-1");
  assert.deepEqual([f.a.system.health.value,f.b.system.health.value],[2,2]);assert.deepEqual(at(f.from),[400,400]);assert.equal(f.a.system.pedestrian.prone??false,false);assert.equal(f.b.system.pedestrian.prone??false,false);
  assert.equal(encounter().pending.length,0);assert.equal(encounter().movementStarted,true);
  for(let phase=2;phase<=5;phase++){await phases(1);await assert.rejects(f.step(f.a,f.from,1,0),/No quarter-inch step/);}
  await phases(1);await f.step(f.a,f.from,1,0);assert.deepEqual(at(f.from),[425,400]);
});

test("while they stay in contact there is no second collision; after they part there is",async()=>{
  const f=await pair();rolls(1);await f.step();await phases(5);
  await assert.rejects(f.step(),/have been in contact since their collision/);
  await f.step(f.a,f.from,0,1);await phases(1);
  await f.step(f.a,f.from,0,-1);await phases(1);assert.match(await f.step(),/runs into Other/);
});

test("two runners meeting add their speeds; the other's own step this turn gives the direction",async()=>{
  const f=await pair({other:{pace:"run",speed:12.5}});rolls(5);f.to.y=350;
  await f.step(f.b,f.to,0,1);
  assert.match(await f.step(),/head-on at 25 mph/);assert.deepEqual([f.a.system.health.value,f.b.system.health.value],[2,2]);
});

test("catching someone up subtracts, and one as fast is no collision",async()=>{
  const f=await pair({pace:"sprint",other:{pace:"run",speed:5}}),away=()=>{f.b.system.pedestrian.lastStep={encounter:encounter().id,at:phaseStampOf(encounter()),dx:0,dy:-1};};
  rolls(1);away();assert.match(await f.step(),/from behind at 12\.5 mph/);
  resetGameplay();const g=await pair({other:{pace:"run",speed:12.5}});g.b.system.pedestrian.lastStep={encounter:encounter().id,at:phaseStampOf(encounter()),dx:0,dy:-1};
  await assert.rejects(g.step(),/at least as fast/);assert.equal(g.a.system.pedestrian.stoppedTurn,undefined);
});

test("body armor doesn't help and impact armor halves it, then takes the rest",async()=>{
  const plain=await pair({armor:{bodyArmor:{value:6,max:6}}});rolls(12);await plain.step();
  assert.deepEqual([plain.b.system.health.value,plain.b.system.bodyArmor.value],[1,6]);
  resetGameplay();const f=await pair({armor:{bodyArmor:{value:6,max:6},bodyArmorType:"impact"}});rolls(12);await f.step();
  assert.deepEqual([f.a.system.health.value,f.b.system.health.value,f.b.system.bodyArmor.value],[1,3,5]);
});

const REFUSED={
  "a crawler":[f=>{Object.assign(f.a.system.pedestrian,{pace:"crawl",prone:true});},1],
  "someone carrying an obstacle":[f=>{f.a.system.carriedObstacle={id:"crate",name:"Crate"};}],
  "a body":[f=>{f.b.system.medical={dead:true};f.b.system.health.value=-1;}],
  "someone in complete cover":[f=>{f.b.system.pedestrian.cover="safe";}],
  "a step through rubble":[()=>ground({kind:"rubble"})]
};
for(const [name,[change,later=0]] of Object.entries(REFUSED))
  test(`the step stays refused for ${name}`,async()=>{
    const f=await pair();change(f);await phases(later);rolls(6);
    await assert.rejects(f.step(),/The step enters Other/);assert.equal(f.a.system.health.value,3);assert.equal(f.a.system.pedestrian.stoppedTurn,undefined);
  });

test("a vehicle in the way is not run into",async()=>{
  const f=await pair();const q=driver("Q"),car=vehicle("Van",q);token(car,375,300,0);rolls(6);
  await assert.rejects(f.step(),/The step enters Van/);assert.equal(f.b.system.health.value,3);
});

test("if the stop or the collision can't be saved, nobody is hurt",async()=>{
  const f=await pair();rolls(6);const update=f.a.update;f.a.update=async()=>{};
  await assert.rejects(f.step(),/could not be recorded; nobody was hurt/);f.a.update=update;
  gmNotices();const set=game.settings.set;let fail=true;
  game.settings.set=async(scope,key,value)=>{if(fail&&value?.collisionContacts?.length)throw new Error("disconnected");return set(scope,key,value);};
  await assert.rejects(f.step(),/could not be recorded.*nothing of it was applied/);
  assert.deepEqual([f.a.system.health.value,f.b.system.health.value],[3,3]);assert.equal(f.a.system.pedestrian.stoppedTurn,undefined);
  fail=false;assert.match(await f.step(),/runs into Other/);assert.deepEqual([f.a.system.health.value,f.b.system.health.value],[2,2]);
});

test("someone who changed while the dice were out stops it",async()=>{
  const f=await pair();rolls(6);const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){f.to.x+=50;return super.evaluate();}};
  await assert.rejects(f.step(),/changed while it was rolled/);assert.equal(f.a.system.health.value,3);
});

test("while another hit is unfinished the injuries wait behind it and its record is kept",async()=>{
  const f=await pair();rolls(6);
  const state=encounter();state.pending=[{actorUuid:f.b.uuid,amount:0,dice:[]}];state.hitStarted="started";await game.settings.set("ballistic-asphalt","encounter",state);
  const kept=JSON.stringify(encounter().pending[0]);
  assert.match(await f.step(),/another hit is unfinished, so these apply at phase end/);
  assert.equal(encounter().pending.length,3);assert.equal(JSON.stringify(encounter().pending[0]),kept);assert.equal(encounter().hitStarted,"started");
  assert.deepEqual([f.a.system.health.value,f.b.system.health.value],[3,3]);
});

test("someone on another scene level is neither hit nor in the way",async()=>{
  const f=await pair();f.to.level="upperLevel000000";rolls(6);await f.step();assert.deepEqual(at(f.from),[400,375]);assert.equal(f.b.system.health.value,3);
});

test("someone knocked out just after a step is standing still, not running on",async()=>{
  const f=await pair({other:{pace:"run",speed:12.5}});rolls(1);
  f.b.system.pedestrian.lastStep={encounter:encounter().id,turn:encounter().turn,at:phaseStampOf(encounter()),dx:0,dy:-1};f.b.system.health.value=0;
  assert.match(await f.step(),/runs into Other at 12\.5 mph/);
});

test("a second counter of the runner's own is in the way, not hit",async()=>{
  const f=await pair();f.to.actor=f.a;rolls(6);
  await assert.rejects(f.step(),/The step enters/);assert.equal(f.a.system.health.value,3);
});

test("a sprint is spent by its collision",async()=>{
  const f=await pair({pace:"sprint"});rolls(1);await f.step();
  assert.equal(f.a.system.pedestrian.sprintedPhase,true);await assert.rejects(f.step(f.a,f.from,1,0),/No quarter-inch step/);
});

test("deep water halves the speeds counted",async()=>{
  const f=await pair();ground({kind:"water",depthFeet:3},100);rolls(1);
  assert.match(await f.step(),/at 5 mph/);
});
