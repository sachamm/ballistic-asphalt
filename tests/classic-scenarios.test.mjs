// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) scenario rules of issue #37: races over a set course (p. 5), a pursuer's debris (pp. 5-6) and the open
// roll with Luck for what no skill covers (pp. 38, 41).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {newRace,raceStep,raceStandings,correctLaps,areaReached,MAX_CHECKPOINTS} from "../module/rules/race-laps.mjs";
import {forkRolls,forkResult,pursuitScatter,PURSUIT_AHEAD,PURSUIT_CLEARANCE} from "../module/rules/pursuit.mjs";
import {counterGap} from "../module/rules/explosion-blast.mjs";
import {catchAllRoll} from "../module/rules/characters.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {raceView} from "../module/services/race-laps.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,RegionDocument,Collection,documents} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const ID="ballistic-asphalt";
const box=(x0,y0,x1,y1)=>[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
// The line is at y 5 and the race runs north; the course turns round to the east and comes back up the west side.
const LINE=box(0,4.8,10,5.2);
const race=(options={})=>newRace({scene:"scene",region:"line",name:"Line",points:LINE,heading:0,laps:1,...options});
const course=[{region:"north",name:"North bend",points:box(0,0,10,1)},{region:"south",name:"South bend",points:box(0,9,30,10)}];
const at=(x,y,key="a",name="Ace")=>({key,name,x,y});
function run(start,steps) {
  let current=start;const said=[];
  steps.forEach((positions,index)=>{const result=raceStep(current,positions,{turn:1,phase:index+1});current=result.race;said.push(...result.reports);});
  return {race:current,said};
}

test("a path's first share inside an area is found, from outside, inside and across",()=>{
  const area={outline:[0,0,10,0,10,1,0,1]};
  assert.ok(Math.abs(areaReached(area,{x:5,y:2},{x:5,y:0})-0.5)<1e-9);
  assert.equal(areaReached(area,{x:5,y:0.5},{x:5,y:3}),0);
  assert.equal(areaReached(area,{x:5,y:3},{x:5,y:2}),null);
  // A whole crossing within one phase counts, however thin the area.
  assert.ok(Math.abs(areaReached(area,{x:5,y:3},{x:5,y:-3})-1/3)<1e-9);
  assert.equal(areaReached(area,{x:5,y:2},{x:5,y:-3},0.9),null);
});

test("a lap counts only after its checkpoints are passed in order",()=>{
  const start=race({checkpoints:course});
  // Over the line, then straight round without the north bend: not counted.
  const cut=run(start,[[at(5,6)],[at(5,4.5)],[at(12,4.5)],[at(12,8)],[at(5,8)],[at(5,4.5)]]);
  assert.equal(cut.race.entries[0].place,null);
  assert.equal(cut.said.at(-1),"Ace crosses the line without passing North bend, so the lap does not count yet");
  assert.match(raceStandings(cut.race)[0].label,/lap 1 of 1, 0 of 2 checkpoints passed/);
  // Backing over the line and forward again earns nothing.
  const back=run(cut.race,[[at(5,6)],[at(5,4.5)]]);
  assert.equal(back.race.entries[0].crossings,1);assert.equal(back.race.entries[0].place,null);
  // The whole course finishes the race.
  const whole=run(cut.race,[[at(5,0.5)],[at(12,0.5)],[at(12,9.5)],[at(5,9.5)],[at(5,4.5)]]);
  assert.equal(whole.said.at(-1),"Ace finishes 1st");
  // South before north does not count for either lap leg.
  const wrong=run(start,[[at(5,6)],[at(5,4.5)],[at(12,4.5)],[at(12,9.5)],[at(5,9.5)],[at(5,4.5)]]);
  assert.equal(wrong.race.entries[0].place,null);
});

test("a counted lap backed out of is counted again without another trip round",()=>{
  const lap=[[at(5,0.5)],[at(12,0.5)],[at(12,9.5)],[at(5,9.5)],[at(5,4.5)]];
  const {race:one}=run(race({laps:2,checkpoints:course}),[[at(5,6)],[at(5,4.5)],...lap]);
  assert.equal(one.entries[0].crossings,2);assert.equal(one.entries[0].passed,0);
  const {race:again}=run(one,[[at(5,6)],[at(5,4.5)]]);
  assert.equal(again.entries[0].crossings,2);assert.equal(again.entries[0].passed,0);
  assert.equal(correctLaps(one,"a","1",{turn:1,phase:1}).race.entries[0].passed,0);
});

test("a checkpoint reached later in the phase of an uncounted or undone crossing still counts",()=>{
  // One checkpoint just past the line, passed right through within the phase.
  const near={region:"near",name:"Near",points:[{x:0,y:3},{x:10,y:3},{x:10,y:3.2},{x:0,y:3.2}]};
  const started=run(race({checkpoints:[near]}),[[at(5,6)],[at(5,4.5)],[at(12,4.5)],[at(12,6)],[at(5,6)]]).race;
  assert.equal(started.entries[0].crossings,1);assert.equal(started.entries[0].passed??0,0);
  const uncounted=run(started,[[at(5,2)]]);
  assert.match(uncounted.said.at(-1),/without passing Near/);
  assert.deepEqual([uncounted.race.entries[0].crossings,uncounted.race.entries[0].missed,uncounted.race.entries[0].passed],[1,1,1]);
  // Backed over the line again, on the far side of a checkpoint behind it.
  const behind={region:"behind",name:"Behind",points:[{x:0,y:7},{x:10,y:7},{x:10,y:7.2},{x:0,y:7.2}]};
  const missed=run(race({checkpoints:[behind]}),[[at(5,6)],[at(5,4.5)],[at(12,4.5)],[at(12,6)],[at(5,6)],[at(5,4.5)]]).race;
  assert.equal(missed.entries[0].missed,1);
  const undone=run(missed,[[at(5,8)]]).race.entries[0];
  assert.deepEqual([undone.crossings,undone.missed,undone.passed],[1,0,1]);
});

test("a race refuses a bad course and an older saved race runs without one",()=>{
  assert.throws(()=>race({checkpoints:[{region:"line",points:LINE}]}),/cannot also be a checkpoint/);
  assert.throws(()=>race({checkpoints:[course[0],course[0]]}),/different Regions/);
  assert.throws(()=>race({checkpoints:[{region:"x",points:[]}]}),/needs an area/);
  assert.throws(()=>race({checkpoints:Array.from({length:MAX_CHECKPOINTS+1},(_,i)=>({region:`r${i}`,points:LINE}))}),/at most 8/);
  const plain=race();assert.equal("checkpoints" in plain,false);assert.equal("tieBreak" in plain,false);
  assert.equal(run(plain,[[at(5,6)],[at(5,4.5)],[at(12,4.5)],[at(12,6)],[at(5,6)],[at(5,4.5)]]).race.entries[0].place,1);
});

test("same-phase finishers are level unless the race separates them by who reached the line first",()=>{
  const ready=(tieBreak)=>run(race({tieBreak}),[["a","b","c"].map((key,i)=>at(2+i*3,6,key,key.toUpperCase())),["a","b","c"].map((key,i)=>at(2+i*3,4.5,key)),["a","b","c"].map((key,i)=>at(12,4.5,key)),["a","b","c"].map((key,i)=>at(12,6,key))]).race;
  const line=[at(2,7,"a","A"),at(5,5.5,"b","B"),at(8,7,"c","C")],over=[at(2,4,"a","A"),at(5,4,"b","B"),at(8,4,"c","C")];
  const places=result=>Object.fromEntries(result.race.entries.map(entry=>[entry.key,entry.place]));
  const level=run(ready(false),[line,over]);
  assert.deepEqual(places(level),{a:1,b:1,c:1});
  // B had the shortest way to go; A and C reach the line together and stay level.
  const split=run(ready(true),[line,over]);
  assert.deepEqual(places(split),{a:2,b:1,c:2});
  assert.deepEqual(split.said.slice(-2),["B finishes 1st","A and C finish level in 2nd place in the same phase; the GM separates them"]);
});

test("in play a race takes its checkpoints and tie-break from the GM, with no other book allowed",async()=>{
  const p=driver("A"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,0,0);canvas.scene=scene;
  await command("start");
  const area=(name,y,height)=>{const region=new RegionDocument();region.name=name;region.documentName="Region";
    Object.assign(region.source,{name,shapes:[{type:"rectangle",x:0,y,width:1000,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}]});scene.regions.push(region);return region;};
  const line=area("Line",480,40),bend=area("Bend",900,100);
  const report=await command("startRace",a,{regionId:line.id,laps:1,heading:0,checkpoints:[bend.id,""],tieBreak:true});
  assert.match(report,/Each lap passes Bend\. Vehicles finishing in the same phase are placed/);
  assert.equal(saved.race.checkpoints.length,1);assert.equal(saved.race.tieBreak,true);
  assert.equal(raceView(encounter(),a.uuid).line,"Line, passing Bend");
  await command("endRace",a);
  await assert.rejects(command("startRace",a,{regionId:line.id,laps:1,heading:0,checkpoints:["gone"]}),/Region of checkpoint 1/);
});

test("a road fork: the die picks the way under 90 degrees, and a 6 allows debris",()=>{
  assert.equal(forkRolls(89),true);assert.equal(forkRolls(90),false);assert.equal(forkRolls(120),false);
  assert.deepEqual([1,2,3,4,5,6].map(value=>forkResult(value).way),["right","right","left","left","choice","choice"]);
  assert.deepEqual([1,2,3,4,5,6].map(value=>forkResult(value).debris),[false,false,false,false,false,true]);
  assert.throws(()=>forkResult(7),RangeError);
});

const seeded=(seed=7)=>{let state=seed;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32;};};
test("pursuit debris lands ahead of the lead car and never closer than 6 inches",()=>{
  const lead={pose:{x:20,y:40,rotation:0},length:1,width:0.5};
  for(let seed=1;seed<40;seed++) {
    const {center,placed}=pursuitScatter({lead,ahead:PURSUIT_CLEARANCE,uniform:seeded(seed)});
    assert.deepEqual([center.x,center.y],[20,33.5]);
    assert.equal(placed.length,6);
    for(const pose of placed)if(pose)assert.ok(counterGap(lead,{pose,length:0.5,width:0.25})>=PURSUIT_CLEARANCE-1e-9);
  }
  // A first drop 18 inches back from the aim point is past the car and clear of it by over 6, but it is behind the
  // car, so it is made again: the next draw, near the aim point, is the one kept.
  const back=1-Math.exp(-18),draws=[back,0,0.5,0];let calls=0;const near=seeded(5);
  const {placed:[first]}=pursuitScatter({lead,uniform:()=>calls<4?draws[calls++]:near()});
  assert.equal(calls,4);assert.ok(first.y<39.5,`kept at ${first.y}`);
  assert.throws(()=>pursuitScatter({lead,ahead:5,uniform:Math.random}),RangeError);
  // With no room on the board none is placed, and the scatter still ends.
  assert.deepEqual(pursuitScatter({lead,bounds:{x:0,y:39,width:40,height:4},uniform:seeded()}).placed,[null,null,null,null,null,null]);
});

async function chase() {
  const p=driver("Lead"),a=vehicle("Lead car",p);game.actors.push(p,a);token(a,1000,2000,0);canvas.scene=scene;
  await command("start");return a;
}
const debris=()=>[...scene.regions].filter(region=>region.toObject().flags?.[ID]?.producedBy?.placement==="pursuit");

test("in play the GM drops six debris Regions ahead of the lead car, the way it is going",async()=>{
  const a=await chase();CONFIG.Dice={randomUniform:seeded(3)};
  const report=await command("pursuitDebris",a,{ahead:PURSUIT_AHEAD});
  assert.match(report,/6 debris counters dropped ahead of Lead car, none closer than 6 inches/);
  assert.equal(debris().length,6);
  const ys=debris().flatMap(region=>region.toObject().shapes[0].points.filter((_,i)=>i%2===1));
  assert.ok(Math.max(...ys)<2000,"all north of a car heading north");
  for(const region of debris())assert.deepEqual(region.toObject().flags[ID].terrain,{kind:"debris"});
  // In reverse, ahead is behind its front. The second drop avoids nothing of the first by chance alone.
  a.system.speed=-20;
  await command("pursuitDebris",a,{ahead:PURSUIT_AHEAD});
  assert.equal(debris().length,12);
  assert.ok(Math.min(...debris().slice(6).flatMap(region=>region.toObject().shapes[0].points.filter((_,i)=>i%2===1)))>2100);
});

test("the debris falls ahead of the counter on the encounter's scene, never on another scene",async()=>{
  const a=await chase(),here=scene.tokens[0],there=token(a,400,400,0);CONFIG.Dice={randomUniform:seeded(3)};
  const other={id:"other",name:"Elsewhere",grid:scene.grid,tokens:new Collection(),drawings:new Collection(),regions:new Collection(),levels:scene.levels,createEmbeddedDocuments:async()=>assert.fail("nothing is dropped on another scene")};
  scene.tokens.splice(scene.tokens.indexOf(there),1);other.tokens.push(there);there.parent=other;
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(entry=>entry.id===id)};
  await command("pursuitDebris",a,{ahead:PURSUIT_AHEAD});
  assert.equal(debris().length,6);
  // Named, or left as its only counter, the one elsewhere is refused.
  await assert.rejects(command("pursuitDebris",a,{ahead:PURSUIT_AHEAD,tokenUuid:there.uuid}),/running on another scene/);
  scene.tokens.splice(scene.tokens.indexOf(here),1);documents.delete(here.uuid);
  await assert.rejects(command("pursuitDebris",a,{ahead:PURSUIT_AHEAD}),/running on another scene/);
  assert.equal(debris().length,6);
});

test("only the GM runs the chase, and a Region that was not saved is reported",async()=>{
  const a=await chase();CONFIG.Dice={randomUniform:seeded(3)};
  for(const action of ["pursuitDebris","roadFork"])await assert.rejects(execute({action,actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),angle:45,ahead:9}},owner),/GM/);
  assert.match(await command("roadFork",a,{angle:120}),/no roll, it takes the straighter road/);
  assert.match(await command("roadFork",a,{angle:45}),/rolls \d: it (takes the road to the (right|left)|may take either road)/);
  await assert.rejects(command("pursuitDebris",a,{ahead:2}),/Distance ahead/);
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async()=>[];
  try{await assert.rejects(command("pursuitDebris",a,{ahead:9}),/0 of 6 debris counters were confirmed/);}
  finally{scene.createEmbeddedDocuments=create;}
});

test("the open roll adds Luck and has no target to beat",()=>{
  for(const [luck,bonus] of [[-1,0],[0,1],[1,2],[2,3]]) {
    assert.deepEqual(catchAllRoll({dice:7,luck}),{dice:7,bonus,total:7+bonus});
  }
  assert.deepEqual(catchAllRoll({dice:7,luck:0,modifier:-2}),{dice:7,bonus:1,total:6});
  assert.equal(catchAllRoll({dice:7}).total,7,"untrained takes nothing off");
  assert.throws(()=>catchAllRoll({dice:13}),RangeError);
});

test("in play a character rolls with Luck, less 2 while wounded, and nothing is saved",async()=>{
  const p=driver("Ada");game.actors.push(p);p.system.campaign={skills:[{key:"luck",level:2}],log:[]};
  const before=JSON.stringify(p.system);
  const total=text=>Number(/total (-?\d+)/.exec(text)[1]),dice=text=>Number(/2d6 (\d+)/.exec(text)[1]);
  const healthy=await command("luckRoll",p,{modifier:1});
  assert.match(healthy,/2d6 6 \[3, 3\], Luck \+3, additional modifier 1, total 10/);
  assert.equal(total(healthy),dice(healthy)+4);assert.match(healthy,/Luck \+3.*Higher is better/);assert.doesNotMatch(healthy,/success|failure/);
  assert.equal(JSON.stringify(p.system),before);
  p.system.health.value=2;
  const wounded=await command("luckRoll",p);
  assert.equal(total(wounded),dice(wounded)+1);
  p.system.health.value=0;
  await assert.rejects(command("luckRoll",p),/unconscious/);
  // A character who never learned Luck may still roll.
  p.system.health.value=3;p.system.campaign={skills:[],log:[]};
  const untrained=await command("luckRoll",p);
  assert.match(untrained,/Luck \+0/);assert.equal(total(untrained),dice(untrained));
});
