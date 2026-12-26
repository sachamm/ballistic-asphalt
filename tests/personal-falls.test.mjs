// SPDX-License-Identifier: GPL-3.0-only
// People falling: over a scene edge, jumping down from a climb, or from a height the GM gives (#15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {encounter,execute} from "../module/services/gameplay.mjs";
import {roofCheck} from "../module/rules/roof-landing.mjs";
import {queueFall} from "../module/services/personal-falls.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,owner,phases,gmNotices,RegionDocument,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

let rolled;
const rolls=total=>{rolled=[];globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolled.push(this.formula);this.total=total;this.dice=[{results:[{active:true,result:total}]}];return this;}};};
const phaseNow=()=>`${encounter().id}:${encounter().turn}:${encounter().phase}`;
function person(name,x=400,y=400,health=3) {
  const p=driver(name);p.system.pedestrian={pace:"run",speed:12.5};p.system.health={value:health,max:3};p.system.bodyArmor={value:10,max:10};game.actors.push(p);
  return {p,foot:Object.assign(token(p,x,y,0),{width:0.25,height:0.25})};
}
// An edge Wall across the scene at this height on the map, whose drop side is below it (greater y).
const edge=(y,inches,dir=1)=>{const source={_id:"cliff",c:[0,y,2000,y],dir,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:inches}}};scene.walls={contents:[{id:"cliff",toObject:()=>source}]};};
const step=(f,dx,dy)=>command("movePedestrian",f.p,{dx,dy,tokenUuid:f.foot.uuid});
const aloft=({p},height,top=30)=>{p.system.pedestrian.climb={encounter:encounter().id,region:"gone",name:"Tower",height,top};};
const jump=({p},user=owner)=>execute({action:"climb",actorUuid:p.uuid,payload:{direction:"jump",phase:phaseNow()}},user);
const drop=({p},feet,user)=>user?execute({action:"fallPerson",actorUuid:p.uuid,payload:{feet,phase:phaseNow()}},user):command("fallPerson",p,{feet});

test("roof targets depend on the body, speed magnitude and weather",()=>{
  const check=(body,speed=0,weather="clear",bed="",forward=0)=>roofCheck({body,speed,weather,bed,forward,length:1.5},8);
  assert.deepEqual(["bus30","cabOverEngine","pickup","van","midsize","compact","subcompact"].map(body=>check(body).target),[4,5,6,6,7,8,8]);
  assert.equal(check("cabLongHood",0,"clear","tank").target,6);
  assert.equal(check("cabLongHood",0,"clear","box",0.5).target,5);
  assert.equal(check("midsize",-20).success,true);
  assert.equal(check("midsize",30,"rain").success,false);
  assert.equal(check("midsize",35).penalty,3);
  assert.equal(check("midsize",45).penalty,5);
});

async function aboveCar() {
  canvas.scene=scene;
  const f=person("Climber"),driverActor=driver("Driver"),car=vehicle("Sedan",driverActor);
  game.actors.push(driverActor,car);
  const auto=token(car,400,375,0);
  f.p.system.pedestrian.pace="stationary";
  await command("start");aloft(f,15);
  return {...f,auto,car};
}
test("a jump lands prone on a vehicle and follows its translation and rotation until jumping off",async()=>{
  const f=await aboveCar();rolls(7);
  assert.match(await jump(f),/lands prone on Sedan/);
  assert.deepEqual(rolled,["2d6"]);
  assert.equal(f.p.system.pedestrian.climb.height,5.625);
  assert.equal(f.p.system.pedestrian.prone,true);
  await assert.rejects(step(f,0,1),/on a vehicle/);
  scene.levels.set("bridge",{elevation:{bottom:15}});
  await f.auto.update({x:500,y:475,rotation:90,level:"bridge",elevation:15});
  await command("standUp",f.p);
  assert.deepEqual([f.foot.x,f.foot.y],[525,500]);
  assert.deepEqual([f.foot.level,f.foot.elevation],["bridge",15]);
  rolls(3);
  await phases(5);
  rolls(1);
  assert.match(await jump(f),/jumps down/);
  assert.equal(f.p.system.pedestrian.climb,null);
  assert.ok(f.foot.x<500);
});
test("jumping off a moving roof uses current speed and requires standing",async()=>{
  const f=await aboveCar();rolls(7);await jump(f);rolls(3);
  await phases(5);
  await assert.rejects(jump(f),/Stand up/);
  await command("standUp",f.p);await phases(5);
  f.car.system.speed=60;rolls(2);
  assert.match(await jump(f),/jump at 60 mph, impact at 50 mph.*2 damage/);
  assert.deepEqual(rolled,["5d6"]);
  assert.deepEqual([f.p.system.health.value,f.p.system.pedestrian.climb],[1,null]);
});
test("a missed jump puts the person behind the vehicle and uses the full height without body armor",async()=>{
  const f=await aboveCar();rolls(2);
  assert.match(await jump(f),/misses Sedan.*lands prone.*2 damage/);
  assert.deepEqual(rolled,["2d6","1d6-2"]);
  assert.deepEqual([f.foot.y,f.p.system.pedestrian.climb,f.p.system.health.value,f.p.system.bodyArmor.value],[475,null,1,10]);
});
test("a step over an edge can drop onto the roof below instead of colliding with the vehicle",async()=>{
  const f=await aboveCar();f.p.system.pedestrian.climb=null;f.foot.elevation=15;
  await command("pedestrianPace",f.p,{pace:"run",speed:12.5});
  edge(425,1);rolls(8);
  assert.match(await step(f,0,1),/lands prone on Sedan/);
  assert.deepEqual([f.foot.elevation,f.p.system.pedestrian.climb.roof.vehicle,f.p.system.health.value],[0,f.auto.uuid,3]);
  assert.deepEqual(rolled,["2d6"]);
});

for(const matching of [true,false])test(`a drop from Deck checks a roof on the destination level only (matching: ${matching})`,async()=>{
  const f=await aboveCar();f.p.system.pedestrian.climb=null;
  scene.levels.set("deck",{elevation:{bottom:30}});scene.levels.set("middle",{elevation:{bottom:15}});
  f.foot.elevation=30;f.foot.level="deck";f.auto.elevation=15;
  if(matching)f.auto.level="middle";
  await command("pedestrianPace",f.p,{pace:"run",speed:12.5});
  edge(425,1);rolls(matching?8:1);
  await step(f,0,1);
  assert.deepEqual([f.foot.level,f.foot.elevation],["middle",15]);
  assert.equal(f.p.system.pedestrian.climb?.roof?.vehicle,matching?f.auto.uuid:undefined);
  assert.deepEqual(rolled,[matching?"2d6":"1d6-2"]);
});

test("a pedestrian stepping off Deck also changes scene level",async()=>{
  canvas.scene=scene;const f=person("Walker");
  scene.levels.set("deck",{elevation:{bottom:30}});f.foot.elevation=30;f.foot.level="deck";
  await command("start");edge(425,1);rolls(1);
  assert.match(await step(f,0,1),/lowered from 30 ft to 15 ft elevation, on level defaultLevel0000/);
  assert.deepEqual([f.foot.level,f.foot.elevation],["defaultLevel0000",15]);
});

test("a step over an edge is a fall by its height: prone, lower and done moving",async()=>{
  canvas.scene=scene;const f=person("Walker");f.foot.elevation=15;await command("start");edge(425,1);rolls(1);
  const report=await step(f,0,1);
  assert.match(report,/Walker: steps over an edge, falls 15 ft and lands prone; 1d6-2.*1 damage.*lowered from 15 ft to 0 ft/);assert.deepEqual(rolled,["1d6-2"]);
  assert.deepEqual([f.foot.y,f.foot.elevation,f.p.system.pedestrian.prone,f.p.system.health.value,f.p.system.bodyArmor.value,encounter().pending.length],[425,0,true,2,10,0]);
  await assert.rejects(step(f,0,1));await phases(1);assert.equal(f.p.system.health.value,2,"applied once");
  await command("pedestrianPace",f.p,{pace:"crawl"});const turn=encounter().turn;
  while(encounter().turn===turn){await assert.rejects(step(f,0,1),/No quarter-inch step/);await phases(1);}
  assert.equal(f.foot.y,425,"no crawling on in the same turn");
});

test("a later save of the same state cannot persist a fall receipt without its injury",async()=>{
  canvas.scene=scene;const f=person("Walker");f.p.system.pedestrian.pace="stationary";await command("start");
  const state=encounter();state.climbFalls=["older"];
  f.p.system.pedestrian.fallDue={id:"due",encounter:state.id,damage:1,cause:"a fall",movement:true};
  await assert.rejects(queueFall(f.p,1,"Walker falls",state,"a fall",{
    ensureHitStore:async()=>{},headStarted:()=>false,encounter,saveEncounter:async()=>{throw new Error("offline");}
  }),/will be retried/);
  await game.settings.set("ballistic-asphalt","encounter",state);
  assert.deepEqual(encounter().climbFalls,["older"]);
  assert.equal(encounter().pending.length,0);
  await phases(2);
  assert.equal(f.p.system.health.value,2);
});

test("where they landed counts even when the fall's injury can't be saved",async()=>{
  canvas.scene=scene;const f=person("Walker");await command("start");edge(425,1);rolls(1);
  scene.drawings.push(roadDrawing({x:380,y:426,rotation:0,shape:{width:60,height:60},flags:{"ballistic-asphalt":{hazard:{kind:"oil",created:1,checked:[]}}}}));
  const settings=game.settings,set=settings.set;let refused=0;settings.set=function(scope,key,value){if(key==="encounter"&&!refused++)throw new Error("offline");return set.apply(this,arguments);};
  try{await assert.rejects(step(f,0,1),/1 damage.*The fall is recorded, but the injury will be retried/);}finally{settings.set=set;}
  assert.deepEqual([f.p.system.pedestrian.oilSteps,encounter().movementStarted,encounter().pending.length,f.p.system.health.value],[1,true,0,3]);
  assert.equal(f.p.system.pedestrian.fallDue.damage,1);
  await phases(2);
  assert.equal(f.p.system.health.value,2);
  assert.deepEqual(rolled,["1d6-2"]);
});

test("a step along an edge or up over it from below is no fall",async()=>{
  canvas.scene=scene;const f=person("Walker");await command("start");edge(425,1);rolls(1);
  assert.doesNotMatch(await step(f,1,0),/falls/);
  resetGameplay();canvas.scene=scene;const g=person("Climber up",400,425);await command("start");edge(425,1);rolls(1);
  assert.doesNotMatch(await step(g,0,-1),/falls/);assert.deepEqual([g.p.system.health.value,rolled],[3,[]]);
});

test("a graded edge can be climbed from below and the step over its lip raises the counter",async()=>{
  canvas.scene=scene;const f=person("Walker",400,425);f.foot.elevation=5;await command("start");edge(425,0.25);
  scene.walls.contents[0].toObject().flags["ballistic-asphalt"].edgeClimb="fence";
  await assert.rejects(step(f,0,-1),/Climb the edge/);
  await command("pedestrianPace",f.p,{pace:"stationary"});rolls(12);
  assert.match(await command("climb",f.p,{direction:"up"}),/at the top/);
  assert.equal(f.p.system.pedestrian.climb.height,3.75);
  await phases(5);await command("pedestrianPace",f.p,{pace:"run",speed:12.5});
  const update=f.foot.update;f.foot.update=async()=>undefined;
  await assert.rejects(step(f,0,-1));f.foot.update=update;
  assert.equal(f.p.system.pedestrian.climb.height,3.75);
  assert.match(await step(f,0,-1),/ledge at 8.75 ft/);
  assert.deepEqual([f.foot.y,f.foot.elevation,f.p.system.pedestrian.climb],[400,8.75,null]);
});

test("a step at the top of a climb ignores the ground's edges",async()=>{
  canvas.scene=scene;const f=person("Lookout");await command("start");edge(425,1);rolls(1);aloft(f,30);
  const tower=new RegionDocument();tower.id=tower.name="Tower";
  Object.assign(tower.source,{_id:"Tower",name:"Tower",shapes:[{type:"rectangle",x:300,y:300,width:300,height:300,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"climb",climb:"building3",climbFeet:30}}}});scene.regions.push(tower);
  assert.doesNotMatch(await step(f,0,1),/falls/);assert.deepEqual([rolled,f.p.system.health.value,f.p.system.pedestrian.prone??false],[[],3,false]);
});

test("an edge fall that can't move the counter changes nothing, and one that can't save its hit tells the GM the amount",async()=>{
  canvas.scene=scene;const f=person("Walker");await command("start");edge(425,1);rolls(1);
  const update=f.foot.update;f.foot.update=async()=>undefined;
  await assert.rejects(step(f,0,1));assert.deepEqual([f.p.system.pedestrian.prone??false,f.p.system.health.value,encounter().pending.length],[false,3,0]);f.foot.update=update;
  const settings=game.settings,set=settings.set;settings.set=function(scope,key,value){if(key==="encounter")throw new Error("offline");return set.apply(this,arguments);};
  try{await assert.rejects(step(f,0,1),/falls 15 ft and lands prone; 1d6-2.*1 damage\. The fall is recorded, but the injury will be retried on the next command\. \(offline\) What is on the ground where they landed was not all applied: the GM checks/);}finally{settings.set=set;}
  assert.deepEqual([f.p.system.pedestrian.prone,f.p.system.health.value],[true,3]);
});

test("a jump's roll survives a failed encounter save and a refused cleanup without a second injury",async()=>{
  canvas.scene=scene;const f=person("Climber");f.p.system.pedestrian.pace="stationary";await command("start");aloft(f,15);rolls(1);
  const settings=game.settings,set=settings.set,update=f.p.update;
  settings.set=function(scope,key,value){if(key==="encounter")throw new Error("offline");return set.apply(this,arguments);};
  try{await assert.rejects(jump(f),/injury will be retried/);}finally{settings.set=set;}
  const id=f.p.system.pedestrian.fallDue.id;
  f.p.update=function(patch){if("system.pedestrian.fallDue" in patch)return;return update.call(this,patch);};
  await phases(2);
  assert.ok(encounter().climbFalls.includes(id));
  assert.equal(f.p.system.health.value,2);
  assert.deepEqual(rolled,["1d6-2"]);
});

test("a climber jumps down without a check, lands standing and is hurt by the height",async()=>{
  canvas.scene=scene;const f=person("Climber");f.p.system.pedestrian.pace="stationary";await command("start");
  await assert.rejects(jump(f),/on the ground/);aloft(f,15);rolls(1);
  assert.match(await jump(f),/Climber jumps down 15 ft from Tower and lands standing; 1d6-2.*1 damage.*No further movement or firing this turn/);
  assert.deepEqual(rolled,["1d6-2"]);assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.pedestrian.prone??false,f.p.system.health.value],[null,false,2]);
  assert.equal(f.p.system.lastFired,`${encounter().id}:${encounter().turn}`);await phases(5);await command("pedestrianPace",f.p,{pace:"run",speed:12.5});
  resetGameplay();canvas.scene=scene;const g=person("Low");g.p.system.pedestrian.pace="stationary";await command("start");aloft(g,3.75);rolls(5);
  assert.match(await jump(g),/no injury from that height/);assert.deepEqual([rolled,g.p.system.health.value],[[],3]);
});

test("a jump down onto someone lands in their space, and either steps clear",async()=>{
  canvas.scene=scene;const f=person("Climber"),below=person("Below");f.p.system.pedestrian.pace="stationary";await command("start");aloft(f,15);rolls(1);
  assert.match(await jump(f),/jumps down 15 ft .*lands standing.*Below is in the same space there; the climber may step clear once on the ground/);
  assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.health.value,below.p.system.health.value],[null,2,3]);
  await step(below,0,1);assert.equal(below.foot.y,425);
});

test("a climber whose climb is gone from the map is told to jump down, and can",async()=>{
  canvas.scene=scene;const f=person("Climber");f.p.system.pedestrian.pace="stationary";await command("start");aloft(f,3.75);rolls(1);
  await assert.rejects(execute({action:"climb",actorUuid:f.p.uuid,payload:{direction:"down",phase:phaseNow()}},owner),/Tower can no longer be climbed from here\. Jump down instead/);
  await jump(f);assert.equal(f.p.system.pedestrian.climb,null);
});

test("the GM's fall rolls the damage for a height, in an encounter and between them",async()=>{
  canvas.scene=scene;const f=person("Faller");rolls(1);
  assert.match(await drop(f,30),/Faller falls 30 ft; 1d6 .*1 damage/);assert.deepEqual([f.p.system.health.value,f.p.system.pedestrian.prone??false],[2,false]);
  await command("start");aloft(f,15);assert.match(await drop(f,15),/falls 15 ft, from 15 of 30 ft up Tower, and lands prone; 1d6-2/);
  assert.deepEqual([f.p.system.health.value,f.p.system.pedestrian.prone,f.p.system.pedestrian.climb,encounter().pending.length],[1,true,null,0]);
  assert.equal(encounter().movementStarted??false,false,"the GM's fall is nobody's movement");
  await assert.rejects(drop(f,15,owner),/Only the GM/);
  for(const feet of [0,-1,"",1501])await assert.rejects(drop(f,feet));
  const q=driver("Pilot"),car=vehicle("Car",q);q.system.onFoot=false;game.actors.push(q,car);
  const state=encounter();state.participants.push(q.uuid);await game.settings.set("ballistic-asphalt","encounter",state);await assert.rejects(drop({p:q},15),/aboard a vehicle/);
});

test("a GM fall that can't be saved on the person applies no damage",async()=>{
  canvas.scene=scene;const f=person("Faller");await command("start");rolls(1);gmNotices();const update=f.p.update;
  f.p.update=async()=>undefined;await assert.rejects(drop(f,15),/could not be saved, so its damage was not applied/);f.p.update=update;
  assert.deepEqual([f.p.system.health.value,encounter().pending.length],[3,0]);
});
