// SPDX-License-Identifier: GPL-3.0-only
// Optional scenario tools from the road atlases (issue #311):
// endless road & oncoming traffic (Atlas 2, p. 27), reinforcement clock (Atlas 6, p. 46),
// uncontrolled/bystander drivers (Atlas 4, p. 53), and optional Jousting/Tag event scoreboard
// (Atlas 1, p. 21; Atlas 3, p. 46). All gated off by default behind the Road Atlases world setting.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {ROAD_ATLAS_PUBLICATION} from "../module/rules/atlas-terrain.mjs";
import {
  ROAD_SECTIONS,CIVILIAN_TRAFFIC_PRESETS,JOUST_POINTS,
  rollRoadSection,oncomingTrafficCount,trafficVehicleType,generateRoadSection,
  newReinforcementClock,reinforcementBonus,reinforcementCheckDue,evaluateReinforcementCheck,
  bystanderDriverAction,nextBystanderSpeed,
  newScoreboard,recordScoreEvent,markTagParticipant,tagDamageTransfer,recordTagExit,scoreboardStandings
} from "../module/rules/atlas-scenarios.mjs";
import {construction} from "../module/rules/construction.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,gun,command,scene,saved,gm,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const withRolls=totals=>{
  const queue=[...totals];
  const Original=globalThis.Roll;
  globalThis.Roll=class {
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const total=queue.length?queue.shift():6;
      const count=Number(/^(\d+)d6/.exec(this.formula)?.[1]??1);
      const base=Math.floor(total/count),rem=total-base*count;
      const results=Array.from({length:count},(_,i)=>({active:true,result:base+(i<rem?1:0)}));
      this.total=total;this.dice=[{results}];
      return this;
    }
  };
  return ()=>{globalThis.Roll=Original;};
};

// --- Pure rules tests ---

test("endless road & oncoming traffic tables match Road Atlas 2 p. 27, SVG tiles exist, and civilian presets build cleanly",()=>{
  assert.equal(rollRoadSection(2).key,"sharpRight");
  assert.equal(rollRoadSection(3).key,"sharpRight");
  assert.equal(rollRoadSection(4).key,"right");
  assert.equal(rollRoadSection(5).key,"right");
  assert.equal(rollRoadSection(6).key,"straight");
  assert.equal(rollRoadSection(7).key,"straight");
  assert.equal(rollRoadSection(8).key,"straight");
  assert.equal(rollRoadSection(9).key,"left");
  assert.equal(rollRoadSection(10).key,"left");
  assert.equal(rollRoadSection(11).key,"sharpLeft");
  assert.equal(rollRoadSection(12).key,"sharpLeft");
  assert.throws(()=>rollRoadSection(1));
  assert.throws(()=>rollRoadSection(13));

  for(let r=2;r<=9;r++)assert.equal(oncomingTrafficCount(r),0);
  assert.equal(oncomingTrafficCount(10),1);
  assert.equal(oncomingTrafficCount(11),2);
  assert.equal(oncomingTrafficCount(12),3);

  assert.deepEqual([1,2,3,4,5,6].map(d=>trafficVehicleType(d).key),["compact","midsize","luxury","van","pickup","tractorTrailer"]);

  // Every road section points to an existing original SVG asset in assets/.
  for(const section of Object.values(ROAD_SECTIONS)) {
    const rel=section.tile.replace(/^systems\/ballistic-asphalt\//,"");
    const abs=fileURLToPath(new URL(`../${rel}`,import.meta.url));
    assert.ok(existsSync(abs),`missing SVG tile ${rel}`);
  }

  // Every buildable original civilian traffic preset validates cleanly under construction().
  for(const preset of Object.values(CIVILIAN_TRAFFIC_PRESETS).filter(entry=>entry.buildable)) {
    const built=construction({design:preset.design,armor:preset.armor,crew:preset.crew,items:preset.items});
    assert.deepEqual(built.errors,[],`civilian preset ${preset.key} should build without errors`);
  }

  const gen=generateRoadSection({sectionRoll:10,trafficCountRoll:11,vehicleRolls:[1,5]});
  assert.equal(gen.section.key,"left");
  assert.equal(gen.trafficCount,2);
  assert.deepEqual(gen.traffic.map(entry=>entry.key),["compact","pickup"]);
});

test("reinforcement clock matches Road Atlas 6 p. 46 default cadence and supports p. 47 variant cadence",()=>{
  // Default Atlas 6 p. 46: startTurn=1 -> 30s elapsed is turn 31 (+3, needs 12); 40s is turn 41 (+4, needs 11); 120s is turn 121 (+12, needs 3).
  const clock=newReinforcementClock({startTurn:1,label:"Highway Patrol"});
  assert.equal(reinforcementCheckDue(clock,30),false);
  assert.equal(reinforcementCheckDue(clock,31),true);
  assert.equal(reinforcementBonus(clock,31),3);
  assert.equal(reinforcementCheckDue(clock,35),false);
  assert.equal(reinforcementCheckDue(clock,41),true);
  assert.equal(reinforcementBonus(clock,41),4);
  assert.equal(reinforcementBonus(clock,121),12);

  // Turn 31: roll 11 + 3 = 14 (< 15) -> does not arrive, marks turn 31 checked so it won't re-roll that turn.
  const miss=evaluateReinforcementCheck(clock,{turn:31,dice2d6:11});
  assert.equal(miss.arrived,false);
  assert.equal(miss.total,14);
  assert.equal(reinforcementCheckDue(miss.clock,31),false);
  // Turn 41: roll 11 + 4 = 15 (>= 15) -> arrives!
  const hit=evaluateReinforcementCheck(miss.clock,{turn:41,dice2d6:11});
  assert.equal(hit.arrived,true);
  assert.equal(hit.clock.active,false);
  assert.equal(hit.clock.arrivedTurn,41);

  // Atlas 6 p. 47 variant: every turn, +1 per 5 turns, arrives on 10+.
  const fast=newReinforcementClock({startTurn:1,delayTurns:1,intervalTurns:1,bonusStepTurns:5,target:10});
  assert.equal(reinforcementCheckDue(fast,2),true);
  assert.equal(reinforcementBonus(fast,6),1);
  assert.equal(evaluateReinforcementCheck(fast,{turn:6,dice2d6:9}).arrived,true);
});

test("uncontrolled bystander driver table matches Road Atlas 4 p. 53 (2d6) and speed updates clamp cleanly",()=>{
  assert.equal(bystanderDriverAction(2).key,"accelerate");
  assert.equal(bystanderDriverAction(4).key,"accelerate");
  assert.equal(bystanderDriverAction(5).key,"swerveRight");
  assert.equal(bystanderDriverAction(6).key,"swerveRight");
  assert.equal(bystanderDriverAction(7).key,"brake");
  assert.equal(bystanderDriverAction(8).key,"swerveLeft");
  assert.equal(bystanderDriverAction(9).key,"swerveLeft");
  assert.equal(bystanderDriverAction(10).key,"continue");
  assert.equal(bystanderDriverAction(11).key,"continue");
  assert.equal(bystanderDriverAction(12).key,"abandon");
  assert.equal(nextBystanderSpeed(30,2.5,{topSpeed:60}),32.5);
  assert.equal(nextBystanderSpeed(60,2.5,{topSpeed:60}),60);
  // Braking from above current topSpeed reduces by exactly 10 mph instead of clamping to topSpeed.
  assert.equal(nextBystanderSpeed(70,-10,{topSpeed:40}),60);
  assert.equal(nextBystanderSpeed(5,-10,{topSpeed:60}),0);
  assert.equal(nextBystanderSpeed(-15,-10,{topSpeed:60}),-5);
  assert.equal(nextBystanderSpeed(0,2.5,{topSpeed:60}),2.5);
});

test("event scoreboard supports Jousting (Atlas 1 p. 21) and Tag (Atlas 3 p. 46) pure rules",()=>{
  assert.deepEqual(JOUST_POINTS,{kill:50,surrender:30,leaveBounds:-2,dividerBreach:-10});
  let joust=newScoreboard({mode:"joust",participants:[{participant:"A",name:"Alpha"},{participant:"B",name:"Beta"}]});
  joust=recordScoreEvent(joust,{participant:"A",event:"kill"}).board;
  joust=recordScoreEvent(joust,{participant:"A",event:"dividerBreach"}).board;
  joust=recordScoreEvent(joust,{participant:"B",event:"surrender"}).board;
  joust=recordScoreEvent(joust,{participant:"B",event:"leaveBounds"}).board;
  const order=scoreboardStandings(joust);
  assert.deepEqual(order.map(e=>[e.name,e.points]),[["Alpha",40],["Beta",28]]);

  let tag=newScoreboard({mode:"tag",marked:{participant:"A",name:"Alpha"}});
  // Self-damage or 0 damage does not transfer "it".
  assert.equal(tagDamageTransfer(tag,{attackerUuid:"A",attackerName:"Alpha",targetUuid:"A",damage:5}).transferred,false);
  assert.equal(tagDamageTransfer(tag,{attackerUuid:"B",attackerName:"Beta",targetUuid:"A",damage:0}).transferred,false);
  // Valid damage from B passes "it" to B.
  const moved=tagDamageTransfer(tag,{attackerUuid:"B",attackerName:"Beta",targetUuid:"A",damage:3});
  assert.equal(moved.transferred,true);
  assert.equal(moved.board.marked.participant,"B");
  // Non-"it" exiting does not win; "it" exiting wins!
  assert.equal(recordTagExit(moved.board,{participant:"A",name:"Alpha"}).won,false);
  const won=recordTagExit(moved.board,{participant:"B",name:"Beta"});
  assert.equal(won.won,true);
  assert.equal(won.board.winner.participant,"B");
  assert.equal(won.board.active,false);
});

// --- Gameplay integration tests ---

test("road-atlas scenario tools are refused when Road Atlases is off or caller is not GM",async()=>{
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);
  token(car,200,500,0);canvas.scene=scene;await command("start");
  const phase=phaseKey(saved);
  await assert.rejects(command("atlasRoadSection",null,{phase},gm),/Road Atlases.*does not allow/);
  await assert.rejects(command("reinforcementClock",null,{phase,operation:"start"},gm),/Road Atlases.*does not allow/);
  await assert.rejects(command("bystanderDriver",car,{phase},gm),/Road Atlases.*does not allow/);
  await assert.rejects(command("eventScoreboard",null,{phase,operation:"start",mode:"joust"},gm),/Road Atlases.*does not allow/);

  allow(ROAD_ATLAS_PUBLICATION);
  await assert.rejects(execute({action:"atlasRoadSection",payload:{phase}},owner),/GM|gamemaster/i);
  await assert.rejects(execute({action:"reinforcementClock",payload:{phase,operation:"start"}},owner),/GM|gamemaster/i);
  await assert.rejects(execute({action:"bystanderDriver",actorUuid:car.uuid,payload:{phase}},owner),/GM|gamemaster/i);
  await assert.rejects(execute({action:"eventScoreboard",payload:{phase,operation:"start",mode:"joust"}},owner),/GM|gamemaster/i);
});

test("atlasRoadSection generates road sections, oncoming traffic, and records history (#311)",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);
  token(car,200,500,0);canvas.scene=scene;await command("start");
  const restore=withRolls([3,11,1,6,7]);
  try {
    const first=await command("atlasRoadSection",null,{phase:phaseKey(saved)},gm);
    assert.match(first,/Sharp right.*road-sharp-right\.svg.*oncoming traffic.*\(2\).*Town Commuter.*Highway Freight Rig/);
    assert.equal(saved.atlasRoad.length,1);
    assert.equal(saved.atlasRoad[0].traffic.length,2);
    const second=await command("atlasRoadSection",null,{phase:phaseKey(saved),withTraffic:false},gm);
    assert.match(second,/Endless road #2.*Straight.*road-straight\.svg/);
    assert.equal(saved.atlasRoad.length,2);
    assert.equal(saved.atlasRoad[1].traffic.length,0);
  } finally {restore();}
});

test("reinforcementClock checks automatically on due turn start in advancePhase and stops on arrival (#311)",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p=driver("Pilot"),car=vehicle("Car",p);game.actors.push(p,car);car.system.speed=0;
  token(car,200,500,0);canvas.scene=scene;await command("start");
  await assert.rejects(command("reinforcementClock",null,{phase:phaseKey(saved),operation:"start",delayTurns:""},gm),/must be a number/);
  const started=await command("reinforcementClock",null,{phase:phaseKey(saved),operation:"start",label:"State Patrol",delayTurns:30,intervalTurns:10,bonusStepTurns:10,target:15},gm);
  assert.match(started,/Reinforcement clock started \(State Patrol\)/);
  // Jump to end of turn 30 (phase 5 -> advancing enters turn 31 phase 1, 30s elapsed -> +3 bonus).
  saved.turn=30;saved.phase=5;
  // End-of-turn fire check rolls 2d6 + 1d6 + 1d6 before turn 31 starts; supply 12 for the reinforcement 2d6.
  const restore=withRolls([6,3,3,12]);
  try {
    const report=await command("next",null,{phase:phaseKey(saved)});
    assert.match(report,/State Patrol check \(turn 31, 30s elapsed\): 2d6 = 12 \+ 3 = 15 vs 15\+ — reinforcements arrive!/);
    assert.equal(saved.reinforcementClock.arrived,true);
    assert.equal(saved.reinforcementClock.active,false);
  } finally {restore();}
});

test("bystanderDriver rolls 2d6 and applies speed changes, swerves, and abandonment (#311)",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p=driver("Civ"),car=vehicle("Sedan",p);game.actors.push(p,car);car.system.speed=30;
  token(car,200,500,0);canvas.scene=scene;await command("start");
  const restore=withRolls([3,7,5,12]);
  try {
    const accel=await command("bystanderDriver",car,{phase:phaseKey(saved)},gm);
    assert.match(accel,/Accelerate \+2\.5 mph.*30 -> 32\.5 mph/);
    assert.equal(car.system.speed,32.5);
    const brake=await command("bystanderDriver",car,{phase:phaseKey(saved)},gm);
    assert.match(brake,/Brake -10 mph.*32\.5 -> 22\.5 mph/);
    assert.equal(car.system.speed,22.5);
    const swerve=await command("bystanderDriver",car,{phase:phaseKey(saved)},gm);
    assert.match(swerve,/Swerve right \(same speed\) at 22\.5 mph/);
    const abandon=await command("bystanderDriver",car,{phase:phaseKey(saved)},gm);
    assert.match(abandon,/Crew abandons vehicle/);
    assert.equal(car.system.turnState.bystanderAbandoned,true);
    await assert.rejects(command("bystanderDriver",car,{phase:phaseKey(saved)},gm),/already abandoned/);
  } finally {restore();}
});

test("eventScoreboard runs Jousting scoring and Tag automatic damage mark transfer through combat (#311)",async()=>{
  allow(ROAD_ATLAS_PUBLICATION);
  const p1=driver("P1"),p2=driver("P2"),a=vehicle("Alpha",p1),b=vehicle("Beta",p2);
  game.actors.push(p1,p2,a,b);
  a.system.speed=0;b.system.speed=0;
  const mg=await gun(a);
  const tA=token(a,200,600,0),tB=token(b,200,300,180);
  canvas.scene=scene;await command("start");

  // Jousting scoreboard lifecycle.
  await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"start",mode:"joust"},gm);
  const k=await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"score",participantUuid:a.uuid,event:"kill"},gm);
  assert.match(k,/Alpha \+50 \(kill \(\+50\); total 50\)/);
  const br=await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"score",participantUuid:a.uuid,event:"dividerBreach"},gm);
  assert.match(br,/Alpha -10 \(divider breach \(-10\); total 40\)/);
  const stopped=await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"stop"},gm);
  assert.match(stopped,/Final scores: Alpha: 40; Beta: 0/);

  // Tag scoreboard: mark Beta as "it", Alpha shoots and damages Beta -> "it" transfers automatically on phase end!
  await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"start",mode:"tag",markedUuid:b.uuid},gm);
  assert.equal(saved.scoreboard.marked.participant,b.uuid);
  await command("attack",a,{tokenUuid:tA.uuid,targetUuid:tB.uuid,itemId:mg.id,person:p1.id});
  const phaseReport=await command("next",null,{phase:phaseKey(saved)},gm);
  assert.match(phaseReport,/Tag: Alpha is now "it" \(damaged Beta\)/);
  assert.equal(saved.scoreboard.marked.participant,a.uuid);
  // Beta exiting does not win; Alpha exiting while "it" wins!
  const nope=await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"exit",participantUuid:b.uuid},gm);
  assert.match(nope,/is not "it"/);
  const win=await command("eventScoreboard",null,{phase:phaseKey(saved),operation:"exit",participantUuid:a.uuid},gm);
  assert.match(win,/Alpha exits the arena while "it" and wins!/);
  assert.equal(saved.scoreboard.winner.participant,a.uuid);
});
