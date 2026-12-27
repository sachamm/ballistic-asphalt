// SPDX-License-Identifier: GPL-3.0-only
// A climber's lowest point decides what reaches them, and one knocked out part way up falls (Sacha, 2026-12-25; #15).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {bodiesMeet,bodyGap} from "../module/rules/climbing.mjs";
import {vehicleHeightFeet} from "../module/rules/cloud-lines.mjs";
import {pedestrianControlsContext} from "../module/sheets/pedestrian-availability.mjs";
import {levelWith} from "../module/services/missed-shots.mjs";
import {climbRange,heightsTouch,inWayOfClimb,reachTo} from "../module/services/climb-height.mjs";
import {encounter,execute} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,owner,phases,gun,gmNotices,roadDrawing,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

let rolled;
const rolls=total=>{rolled=[];globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolled.push(this.formula);this.total=total;this.dice=[{results:[{active:true,result:total}]}];return this;}};};
const region=(name,terrain,x,y,width=50,height=50)=>{const made=new RegionDocument();made.id=name;made.name=name;Object.assign(made.source,{_id:name,name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});scene.regions.push(made);return made;};
const field=(kind,extra={})=>roadDrawing({x:350,y:350,rotation:0,shape:{width:100,height:100},flags:{"ballistic-asphalt":{hazard:{kind,created:1,checked:[],...extra}}}});
const save=change=>{const state=encounter();change(state);return game.settings.set("ballistic-asphalt","encounter",state);};
const TOP=30,TALL=vehicleHeightFeet(vehicle("Any",driver("Anyone")));
// The climber stands at (400, 400), beside a tower on their right.
async function climber({setup=()=>{}}={}) {
  const p=driver("Climber");p.system.pedestrian={pace:"stationary"};p.system.campaign={general:0,funds:0,months:0,skillPoints:[],skills:[{key:"climbing",level:2}],log:[]};
  game.actors.push(p);const foot=token(p,400,400,0);foot.width=foot.height=0.25;canvas.scene=scene;region("Tower",{kind:"climb",climb:"tree",climbFeet:TOP},425,400);
  const extra=await setup();await command("start");Object.assign(foot,{x:400,y:400});
  const aloft=(height,top=TOP)=>{p.system.pedestrian.climb={encounter:encounter().id,region:"Tower",name:"Tower",height,top};};
  const act=direction=>execute({action:"climb",actorUuid:p.uuid,payload:{direction,phase:`${encounter().id}:${encounter().turn}:${encounter().phase}`}},owner);
  return {p,foot,aloft,act,extra};
}
async function other(name,x,y,pace="run") {
  const p=driver(name);p.system.pedestrian={pace,speed:12.5};game.actors.push(p);const foot=token(p,x,y,0);foot.width=foot.height=0.25;
  await save(state=>state.participants.push(p.uuid));return {p,foot,step:(dx,dy)=>command("movePedestrian",p,{dx,dy,tokenUuid:foot.uuid})};
}

test("two bodies meet only where their heights overlap",()=>{
  assert.equal(bodiesMeet(0,5,3.75,5),true);assert.equal(bodiesMeet(0,3.75,3.75,5),false,"feet level with the roof");assert.equal(bodiesMeet(15,5,0,3),false);
  assert.deepEqual([bodyGap(0,0,15,5),bodyGap(15,0,0,5),bodyGap(0,10,7.5,5)],[15,10,0]);
});

test("a runner hits a climber whose feet are below the runner's 5 ft, and passes under a higher one",async()=>{
  for(const [height,hit] of [[3.75,true],[7.5,false]]) {
    resetGameplay();const f=await climber(),r=await other("Runner",400,425);f.aloft(height);rolls(6);
    const report=await r.step(0,-1);
    if(hit){assert.match(report,/runs into Climber/);assert.equal(f.p.system.health.value,2);assert.equal(f.p.system.pedestrian.climb.height,height,"a hit alone doesn't shake them off");}
    else {assert.doesNotMatch(report,/runs into/);assert.deepEqual([r.foot.y,f.p.system.health.value],[400,3]);}
  }
});

test("a vehicle hits a climber only if their feet are below its top",async()=>{
  for(const [height,hit] of [[TALL-0.5,true],[TALL,false]]) {
    resetGameplay();const f=await climber(),q=driver("Pilot"),car=vehicle("Car",q);game.actors.push(q,car);const counter=token(car,385,500,0);
    await save(state=>state.participants.push(car.uuid));car.system.speed=50;f.aloft(height);scene.regions.length=0;rolls(6);
    const report=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid});
    if(hit){assert.match(report,/Car hits Climber/);assert.ok(f.p.system.health.value<3);}
    else {assert.match(report,new RegExp(`Car passes under Climber, ${height} of ${TOP} ft up Tower`));assert.equal(f.p.system.health.value,3);}
  }
});

test("someone below never stops a climb down, and either can step clear afterwards",async()=>{
  const f=await climber(),r=await other("Runner",400,400,"stationary");f.aloft(7.5);rolls(9);
  assert.match(await f.act("down"),/now 3\.75 of .*Runner is in the same space there; the climber may step clear once on the ground/);
  assert.equal(f.p.system.pedestrian.climb.height,3.75);assert.equal(r.p.system.health.value,3);assert.deepEqual(rolled,["2d6"]);
  r.p.system.pedestrian.pace="run";f.p.system.pedestrian.climb=null;await r.step(0,1);assert.equal(r.foot.y,425);
});

test("range to a climber is straight to their feet, and the height penalty counts",async()=>{
  const f=await climber({setup:async()=>{const q=driver("Gunner"),car=vehicle("Car",q);game.actors.push(q,car);await gun(car);const counter=token(car,375,700,0);return {q,car,counter,weapon:car.items.at(-1)};}});
  const {q,car,counter,weapon}=f.extra,target=f.foot;
  assert.equal(climbRange(counter,target,3),3);f.aloft(15);assert.equal(climbRange(counter,target,3),Math.hypot(3,1));
  const fire=()=>command("attack",car,{itemId:weapon.id,tokenUuid:counter.uuid,targetUuid:target.uuid,person:q.id,side:"front",modifier:0});
  assert.match(await fire(),/"height":-1/);
});

test("a blast on the ground reaches a climber only within its reach of their feet",async()=>{
  const f=await climber();
  assert.equal(reachTo(f.foot,0),0);f.aloft(15);assert.equal(reachTo(f.foot,0),1);assert.equal(reachTo(f.foot,1),Math.SQRT2);
  assert.equal(reachTo(f.foot,0,{feet:15}),0,"a burst on the climber");assert.equal(reachTo(f.foot,0,{height:10}),1/3,"a cloud 10 ft deep");
  for(const [height,hurt] of [[15,true],[TOP,false]]) {
    resetGameplay();const thrower=driver("Thrower");
    const g=await climber({setup:async()=>{thrower.system.pedestrian={pace:"stationary"};game.actors.push(thrower);Object.assign(token(thrower,325,400,0),{width:0.25,height:0.25});await command("setupPersonal",thrower,{preset:"blastGrenade",impactFuse:true});}});
    // A person is reached within two inches: 15 ft up is one of them and 30 ft is two, and the square is half an inch off.
    g.aloft(height);await command("throwGrenade",thrower,{itemId:thrower.items.find(item=>item.system.kind==="personalGrenade").id,x:3.5,y:4.125});
    assert.equal(encounter().pending.some(hit=>hit.actorUuid===g.p.uuid),hurt,`${height} ft`);
  }
});

test("burning oil, flame clouds and tear gas reach 10 ft up, and nothing on the ground does",async()=>{
  for(const [height,reached] of [[7.5,true],[11.25,false]]) {
    resetGameplay();const f=await climber();field("burningOil");field("irritant");f.aloft(height);rolls(6);
    await phases(5);assert.equal(f.p.system.health.value,reached?2:3,`${height} ft`);assert.equal((f.p.system.personalEffects?.gasMild??0)>0,reached);
  }
});

test("a step at the top meets fire that reaches it, but no oil, spikes or water",async()=>{
  const f=await climber();field("oil");field("spikes");region("Lake",{kind:"water",depthFeet:9},300,300,400,400);f.aloft(7.5,7.5);f.p.system.pedestrian.pace="run";rolls(2);
  const steps=async()=>{for(;;)try{return await command("movePedestrian",f.p,{dx:1,dy:0,tokenUuid:f.foot.uuid});}catch(error){if(!/No quarter-inch step/.test(error.message))throw error;await phases(1);}};
  assert.doesNotMatch(await steps(),/oil footing|spikes|half speed/);assert.deepEqual(rolled,[]);
  rolls(1);field("flameCloud",{sourceKind:"flameCloud",ignites:0,burnsOut:1000,expiresPhase:2000}).x=455;
  assert.match(await steps(),/flame cloud/);
});

test("at the top nobody steps along the outside, or onto a heavy arena wall",async()=>{
  const f=await climber();f.aloft(TOP);f.p.system.pedestrian.pace="run";const step=(dx,dy)=>command("movePedestrian",f.p,{dx,dy,tokenUuid:f.foot.uuid});
  await assert.rejects(step(0,1),/goes along the outside of Tower\. Step onto it first/);assert.equal(f.foot.y,400);
  region("Rampart",{kind:"fixedObstacle",dp:40,wall:"heavy"},425,390,25,40);
  await assert.rejects(step(1,0),/can't climb the heavy wall Rampart/);
  scene.regions.pop();await step(1,0);assert.equal(f.foot.x,425);
});

test("part of the way up there is no pace to set, and the sheet says why",async()=>{
  const f=await climber();f.aloft(7.5);
  await assert.rejects(command("pedestrianPace",f.p,{pace:"run",speed:12.5}),/7\.5 of 30 ft up Tower; climb down first/);assert.equal(f.p.system.pedestrian.pace,"stationary");
  assert.match(pedestrianControlsContext({sheetId:"s",person:f.p,state:encounter()}).pedestrianHelp.pace.text,/climb down first/);
  f.aloft(TOP);await command("pedestrianPace",f.p,{pace:"run",speed:12.5});assert.equal(f.p.system.pedestrian.pace,"run");
});

test("someone knocked out part way up falls from there; at the top, or only stunned, they stay",async()=>{
  const f=await climber();f.aloft(11.25);f.p.system.personalEffects={unconscious:50};rolls(5);
  assert.match(await phases(1),/Climber, knocked out 11\.25 of 30 ft up Tower, falls 11\.25 ft and lands prone; 1d6-4.*5 damage/);
  assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.pedestrian.prone,encounter().pending.length],[null,true,0]);assert.equal(rolled.filter(formula=>formula==="1d6-4").length,1);assert.ok(f.p.system.health.value<=0);
  assert.doesNotMatch(await phases(1),/knocked out/);
  for(const change of [g=>{g.aloft(TOP);g.p.system.personalEffects={unconscious:50};},g=>{g.aloft(7.5);g.p.system.personalEffects={stunned:50};}]) {
    resetGameplay();const g=await climber();change(g);assert.doesNotMatch(String(await phases(1)),/falls/);assert.ok(g.p.system.pedestrian.climb);
  }
});

test("the dead land without a roll",async()=>{
  const f=await climber();f.aloft(15);f.p.system.health.value=-1;rolls(5);
  assert.match(await phases(1),/falls 15 ft and lands prone\./);assert.ok(!rolled.includes("1d6-2"));assert.equal(f.p.system.health.value,-1);
});

test("a fall that can't be written is tried again without a second roll or injury",async()=>{
  const f=await climber();f.aloft(11.25);f.p.system.health.value=1;rolls(1);const notices=gmNotices(),update=f.p.update;
  f.p.update=async function(change,...rest){if(change["system.pedestrian"]?.value?.climb===null)throw new Error("offline");return update.call(this,change,...rest);};
  assert.match(await phases(1),/The fall is recorded, but not all of it was applied/);assert.ok(notices.some(text=>/offline/.test(text)));assert.equal(encounter().pending.length,1);
  f.p.update=update;assert.match(await phases(1),/falls 11\.25 ft and lands prone/);
  assert.equal(rolled.filter(formula=>formula==="1d6-4").length,1);assert.deepEqual([f.p.system.health.value,f.p.system.pedestrian.climb,encounter().pending.length],[0,null,0]);
});

test("two climbers knocked out together each fall and are hurt once",async()=>{
  const f=await climber(),g=await other("Second",475,400,"stationary");f.aloft(11.25);
  g.p.system.pedestrian.climb={encounter:encounter().id,region:"Tower",name:"Tower",height:11.25,top:TOP};for(const {p} of [f,g])p.system.health.value=1;rolls(1);
  assert.match(await phases(1),/Climber, knocked out.*Second, knocked out/);assert.deepEqual([f.p.system.health.value,g.p.system.health.value,encounter().pending.length],[0,0,0]);
});

test("a climber who comes down onto a vehicle can step clear of it",async()=>{
  const f=await climber(),car=vehicle("Car",driver("Pilot"));game.actors.push(car);token(car,410,375,0);
  f.p.system.pedestrian.pace="run";await command("movePedestrian",f.p,{dx:-1,dy:0,tokenUuid:f.foot.uuid});assert.equal(f.foot.x,375);await phases(1);
  await assert.rejects(command("movePedestrian",f.p,{dx:1,dy:0,tokenUuid:f.foot.uuid}),/The step enters Car/);
});

test("a grenade from up a climb is thrown, not set down, and one held up there bursts at that height",async()=>{
  const setup=async()=>{const p=game.actors.find(actor=>actor.name==="Climber");await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});};
  const f=await climber({setup}),item=f.p.items.find(entry=>entry.system.kind==="personalGrenade");f.aloft(15);
  assert.match(await command("throwGrenade",f.p,{itemId:item.id,x:4.125,y:4.375}),/thrown/);
  const thrown=(encounter().grenades??[]).at(-1);assert.equal(thrown.modifiers.height,-1);assert.deepEqual([thrown.placed,thrown.modifiers.range],[false,0],"an inch down is not point-blank");
  for(const [height,hurt] of [[15,true],[45,false]]) {
    resetGameplay();const g=await climber(),r=await other("Below",400,475,"stationary");g.aloft(height,60);rolls(6);const at={x:4.125,y:4.125};
    await save(state=>{state.grenades=[{id:"held",actor:g.p.uuid,scene:"scene",type:"fragmentation",required:7,fuse:"timer",origin:at,target:at,position:at,placed:true,heldBy:g.p.uuid,modifiers:{},activatedAt:0,landsAt:0,detonatesAt:0,status:"landed"}];});
    const report=await phases(1);assert.match(report,/Climber: 6 personal damage/);assert.equal(/Below: 6 personal damage/.test(report),hurt,`${height} ft`);
  }
});

test("blows reach only someone whose height meets the attacker's",async()=>{
  for(const [height,reached] of [[3.75,true],[7.5,false]]) {
    resetGameplay();const f=await climber(),r=await other("Puncher",375,400,"stationary");f.aloft(height);
    const strike=command("meleeAttack",r.p,{tokenUuid:r.foot.uuid,targetUuid:f.foot.uuid,mode:"fist"});
    if(reached)assert.match(await strike,/melee 2d6/);else await assert.rejects(strike,/up a climb, out of the other's reach/);
  }
});

test("someone in the middle of a vehicle walks out of it, never further in",async()=>{
  const f=await climber(),car=vehicle("Car",driver("Pilot"));game.actors.push(car);token(car,387.5,362.5,0);f.p.system.pedestrian.pace="run";
  // The car's middle is the climber's own square, so any step heads out and the way back is refused.
  const step=dx=>command("movePedestrian",f.p,{dx,dy:0,tokenUuid:f.foot.uuid});
  await step(-1);assert.equal(f.foot.x,375);await phases(1);await assert.rejects(step(1),/The step enters Car/);await step(-1);assert.equal(f.foot.x,350);
});

test("a recorded fall still lands someone who came round before it was written",async()=>{
  const f=await climber();f.aloft(11.25);f.p.system.personalEffects={unconscious:50};rolls(0);const update=f.p.update;gmNotices();
  f.p.update=async function(change,...rest){if(change["system.pedestrian"]?.value?.climb===null)throw new Error("offline");return update.call(this,change,...rest);};
  await phases(1);assert.equal(encounter().climbFalls.length,1);f.p.update=update;f.p.system.personalEffects={};
  await phases(1);assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.pedestrian.prone,f.p.system.health.value],[null,true,3]);
});

test("a vehicle's blades pass under a climber above them, and a miss carries on only at the same height",async()=>{
  for(const [height,cut] of [[TALL-0.5,true],[TALL,false]]) {
    resetGameplay();const p=driver("Pilot"),car=vehicle("Bladed",p),f={};await command("preset",car,{preset:"bodyBlades"});car.system.speed=60;game.actors.push(p,car);
    const counter=token(car,200,500,0);Object.assign(f,await climber());await save(state=>{if(!state.participants.includes(car.uuid))state.participants.push(car.uuid);});
    Object.assign(f.foot,{x:250,y:350});f.aloft(height);scene.regions.length=0;
    for(let i=0;i<2;i++)await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid});
    const pass=command("cycleBladePass",car,{tokenUuid:counter.uuid,targetUuid:f.foot.uuid});
    if(cut)assert.match(await pass,/body blades -> /);else await assert.rejects(pass,/climb/);
    assert.equal(levelWith(counter)(f.foot),false);f.aloft(0);assert.equal(levelWith(counter)(f.foot),true);
  }
});

test("contact with a climber counts both counters' saved elevations",async()=>{
  const f=await climber(),r=await other("Runner",400,425);f.aloft(3.75);f.foot.elevation=30;rolls(6);
  assert.equal(heightsTouch(r.foot,f.foot),false);assert.doesNotMatch(await r.step(0,-1),/runs into/);assert.equal(f.p.system.health.value,3);
  r.foot.elevation=30;assert.equal(heightsTouch(r.foot,f.foot),true);
  // Someone on a ledge 20 ft up blocks the climb where they stand, not at the ground below them.
  const poses={tokenPose:token=>({pose:{x:token.x/100+0.125,y:token.y/100+0.125,rotation:0},length:0.25,width:0.25})};
  f.foot.elevation=0;r.foot.elevation=20;assert.equal(inWayOfClimb(f.foot,0,16,poses),r.foot);assert.equal(inWayOfClimb(f.foot,7.5,0,poses),null);
});

test("a blast counts the elevation of the ground it goes off on",async()=>{
  // 3.75 ft up a climb whose counter stands at 60 ft: out of a street-level burst's two inches, within one beside it.
  for(const [thrown,hurt] of [[0,false],[60,true]]) {
    resetGameplay();const thrower=driver("Thrower");let foot;
    const f=await climber({setup:async()=>{thrower.system.pedestrian={pace:"stationary"};game.actors.push(thrower);foot=Object.assign(token(thrower,325,400,0),{width:0.25,height:0.25,elevation:thrown});await command("setupPersonal",thrower,{preset:"blastGrenade",impactFuse:true});}});
    f.aloft(3.75);f.foot.elevation=60;await command("throwGrenade",thrower,{itemId:thrower.items.find(item=>item.system.kind==="personalGrenade").id,x:3.5,y:4.125});
    assert.equal(encounter().pending.some(hit=>hit.actorUuid===f.p.uuid),hurt,`thrown at ${thrown} ft`);
  }
});

test("someone whose last phase unconscious ends as the phase does still falls",async()=>{
  const f=await climber();f.aloft(11.25);f.p.system.personalEffects={unconscious:1};rolls(1);
  assert.match(await phases(1),/Climber, knocked out 11\.25 of 30 ft up Tower, falls/);assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.pedestrian.prone,f.p.system.health.value],[null,true,2]);
  assert.doesNotMatch(await phases(1),/falls/);assert.equal(encounter().climbDue,undefined);
});

test("fire on the ground doesn't reach a climb that starts on a rooftop",async()=>{
  for(const [elevation,floor,burnt] of [[0,null,true],[30,null,false],[30,30,true]]) {
    resetGameplay();const f=await climber();field("burningOil");f.aloft(3.75);f.foot.elevation=elevation;rolls(6);
    if(floor!==null){scene.levels=new Map([["roof",{elevation:{bottom:floor}}]]);f.foot.level="roof";scene.drawings.contents.at(-1).levels=new Set(["roof"]);}
    try{await phases(5);assert.equal(f.p.system.health.value,burnt?2:3,`${elevation} ft, floor ${floor}`);}finally{delete scene.levels;}
  }
});

test("a fall noted before its climber woke outlasts failed saves, and nobody climbs on meanwhile",async()=>{
  const f=await climber();f.aloft(11.25);f.p.system.personalEffects={unconscious:1};rolls(1);gmNotices();const settings=game.settings,set=settings.set;
  settings.set=function(scope,key,value){if(key==="encounter"&&value?.climbFalls)throw new Error("offline");return set.apply(this,arguments);};
  try{assert.match(await phases(1),/could not be recorded/);assert.equal(f.p.system.personalEffects.unconscious,0);await phases(1);assert.equal(encounter().climbDue.length,1);await assert.rejects(f.act("up"),/has fallen from here/);}finally{settings.set=set;}
  assert.match(await phases(1),/falls 11\.25 ft and lands prone/);assert.deepEqual([f.p.system.pedestrian.climb,f.p.system.health.value],[null,2]);
  await phases(1);assert.equal(encounter().climbDue,undefined);
});

test("a mine set off by a vehicle bursts from the road, not from the vehicle's saved elevation",async()=>{
  for(const [height,hurt] of [[3.75,true],[26.25,false]]) {
    resetGameplay();const f=await climber(),car=vehicle("Car",driver("Pilot"));game.actors.push(car);const counter=token(car,325,500,0);counter.elevation=30;
    await save(state=>state.participants.push(car.uuid));car.system.speed=50;f.aloft(height);field("mine");rolls(1);
    assert.match(await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid}),/underbody/);
    assert.equal(encounter().pending.some(hit=>hit.actorUuid===f.p.uuid),hurt,`${height} ft`);
  }
});

test("a grenade held up a climb spares tires out of its reach, and flashes over smoke on the street",async()=>{
  const at={x:4.125,y:4.125},hold=(p,type)=>save(state=>{state.grenades=[{id:"held",actor:p.uuid,scene:"scene",type,elevation:0,required:7,fuse:"timer",origin:at,target:at,position:at,placed:true,heldBy:p.uuid,modifiers:{},activatedAt:0,landsAt:0,detonatesAt:0,status:"landed"}];});
  for(const [elevation,hit] of [[0,true],[3.75,false]]) {
    resetGameplay();const f=await climber(),car=vehicle("Car",driver("Pilot"));game.actors.push(car);token(car,430,400,0).elevation=0;
    f.aloft(3.75);f.foot.elevation=elevation;const tires=car.system.tires.map(tire=>tire.value);rolls(6);await hold(f.p,"fragmentation");
    await phases(1);assert.equal(car.system.tires.some((tire,index)=>tire.value<tires[index]),hit,`${elevation} ft`);
  }
  for(const [elevation,seen] of [[0,false],[60,true]]) {
    resetGameplay();const f=await climber(),r=await other("Watcher",400,475,"stationary");f.aloft(3.75);f.foot.elevation=r.foot.elevation=elevation;field("smoke");rolls(6);await save(state=>{state.nightCombat=true;});await hold(f.p,"flash");
    await phases(1);assert.equal((r.p.system.personalEffects?.blind??0)>0,seen,`${elevation} ft`);
  }
});

test("a vehicle rolling or on its side meets a climber by the side that is up",async()=>{
  // The car is 5.625 ft tall on its wheels or roof and 7.5 ft on its side. A roll makes its next quarter turn as it moves.
  const HIGH=6;
  for(const [rollSide,hit] of [[0,true],[1,false],[2,true],[3,false]]) {
    resetGameplay();const f=await climber(),q=driver("Pilot"),car=vehicle("Car",q);game.actors.push(q,car);const counter=token(car,385,500,0);
    await save(state=>state.participants.push(car.uuid));car.system.speed=60;f.aloft(HIGH);scene.regions.length=0;rolls(6);
    Object.assign(car.system.turnState??={},{rollSide,crash:{kind:"roll",total:12,damage:"1d6",travelHeading:0,direction:1,started:true,firePenalty:null}});
    const report=await command("crash",car,{tokenUuid:counter.uuid});
    if(hit)assert.match(report,/Car hits Climber/,`${rollSide}`);else assert.match(report,/Car passes under Climber/,`${rollSide}`);
  }
  resetGameplay();const f=await climber(),car=vehicle("Car",driver("Pilot"));game.actors.push(car);const counter=token(car,385,350,0);f.aloft(HIGH);
  assert.equal(heightsTouch(counter,f.foot),false);car.system.turnState={rolledTo:{side:"left side",drivable:false}};assert.equal(heightsTouch(counter,f.foot),true);
  car.system.turnState={rolledTo:{side:"roof",drivable:false}};assert.equal(heightsTouch(counter,f.foot),false);
  // One on its side is in the way of the last step down to 6 ft.
  const poses={tokenPose:token=>({pose:{x:token.x/100+token.width/2,y:token.y/100+token.height/2,rotation:0},length:token.height,width:token.width})};
  assert.equal(inWayOfClimb(f.foot,9.75,HIGH,poses),null);car.system.turnState={rolledTo:{side:"left side",drivable:false}};assert.equal(inWayOfClimb(f.foot,9.75,HIGH,poses),counter);
});
