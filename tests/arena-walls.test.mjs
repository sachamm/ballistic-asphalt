// SPDX-License-Identifier: GPL-3.0-only
// Arena walls and pedestrian bunkers (Classic pp. 5, 22, 36; issue #12). Sacha's ruling of 2026-12-24 ("option b")
// covers low walls; the readings on crossing lines, blasts, peeking and wall damage are the coordinator's.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {lineCrossesPolygon,lineLeavesWall,wallStance,heavyWallStepRefusal,wallsOnLine,lowWallFireRefusal,heavyWallRefusal,lowWallBlastCover,arenaWallCrash,arenaWallHit,isArenaWall,inBunker,BUNKER_REFUSAL,ARENA_WALL_DP} from "../module/rules/arena-walls.mjs";
import {terrainRegionData} from "../module/rules/terrain-scene.mjs";
import {fixedObstacleCollision,selectFixedObstacleCollision,fixedObstacleChoices} from "../module/rules/fixed-obstacle-collision.mjs";
import {weaponUseRefusal} from "../module/rules/weapon-use.mjs";
import {terrainFormData,describeTerrain,terrainFormValues} from "../module/sheets/terrain-region-form.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {arenaWallRegions,wallBlocksSight,lowWallShields,tabletopScale} from "../module/services/scene-walls.mjs";
import {blastFixedObstacles} from "../module/services/grenade-obstacles.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

const box=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const wallRegion=(wall,points,name=`${wall} wall`)=>({id:name,name,kind:"fixedObstacle",dp:80,wall,points});

test("a fixed obstacle can be a low or heavy arena wall, and a bunker is its own Region kind",()=>{
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:80,wall:"low"}),{kind:"fixedObstacle",dp:80,wall:"low"});
  assert.deepEqual(terrainRegionData({kind:"fixedObstacle",dp:20,wall:""}),{kind:"fixedObstacle",dp:20});
  assert.throws(()=>terrainRegionData({kind:"fixedObstacle",dp:80,wall:"tall"}),/arena wall type/);
  assert.deepEqual(terrainRegionData({kind:"bunker"}),{kind:"bunker"});
  assert.equal(isArenaWall({kind:"fixedObstacle",dp:80,wall:"heavy"}),true);
  assert.equal(isArenaWall({kind:"fixedObstacle",dp:80}),false);
  // The form gives a wall the printed 80 DP when none is entered, and keeps an entered value.
  assert.equal(ARENA_WALL_DP,80);
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"",wall:"heavy"}),{kind:"fixedObstacle",dp:80,wall:"heavy"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"40",wall:"low"}),{kind:"fixedObstacle",dp:40,wall:"low"});
  assert.deepEqual(terrainFormData({kind:"fixedObstacle",dp:"",wall:""}),{kind:"fixedObstacle",dp:undefined});
  assert.equal(terrainFormValues({kind:"fixedObstacle",dp:80,wall:"low"}).wall,"low");
  assert.equal(describeTerrain({kind:"fixedObstacle",dp:80,wall:"low"}),"Arena low wall, 80 DP");
  const rated=terrainFormData({kind:"fixedObstacle",dp:"12",wall:"heavy",dm:"2"});
  assert.equal(terrainFormValues(rated).dm,"2");
  assert.equal(describeTerrain(rated),"Arena heavy wall, 12 DP, DM 2");
  assert.equal(describeTerrain({kind:"bunker"}),"Pedestrian bunker (the notch)");
  assert.match(fixedObstacleChoices([{id:"r",name:"North wall",shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,rotation:0,hole:false}],terrain:{kind:"fixedObstacle",dp:80,wall:"heavy"}}]).options[0].label,/North wall \(heavy wall, 80 DP\)/);
});

test("a line crosses a wall when it cuts through it, not when it stops short or runs beside it",()=>{
  const wall=box(0,2,4,0.25);
  assert.equal(lineCrossesPolygon({x:1,y:0},{x:1,y:4},wall),true);
  assert.equal(lineCrossesPolygon({x:1,y:0},{x:1,y:1.9},wall),false,"stops short");
  assert.equal(lineCrossesPolygon({x:5,y:0},{x:5,y:4},wall),false,"passes beside");
  assert.equal(lineCrossesPolygon({x:0,y:0},{x:4,y:4.5},wall),true,"a slanted line through it");
  assert.equal(lineCrossesPolygon({x:-1,y:1},{x:1,y:3},box(0,2,1,1)),true,"through a corner into the inside");
  assert.equal(lineCrossesPolygon({x:-1,y:3},{x:1,y:1},box(0,2,1,1)),false,"touching only a corner");
});

test("a low wall counts only between the two ends; a heavy wall counts whenever the line meets it",()=>{
  const low=wallRegion("low",box(0,2,4,0.25)),heavy=wallRegion("heavy",box(0,3,4,0.25)),tree={id:"t",name:"Tree",kind:"fixedObstacle",dp:20,points:box(0,1,4,0.25)};
  assert.deepEqual(wallsOnLine([low,heavy,tree],{x:1,y:0},{x:1,y:4}),{low:[{id:"low wall",name:"low wall"}],heavy:[{id:"heavy wall",name:"heavy wall"}]});
  // Someone crossing the low wall is on it, not behind it.
  assert.deepEqual(wallsOnLine([low],{x:1,y:2.125},{x:1,y:4}).low,[]);
  assert.deepEqual(wallsOnLine([low],{x:1,y:0},{x:1,y:1}).low,[]);
  // A line starting on the heavy wall's face and going away from it isn't blocked.
  assert.deepEqual(wallsOnLine([heavy],{x:1,y:3},{x:1,y:0}).heavy,[]);
  assert.equal(wallsOnLine([heavy],{x:1,y:3.2},{x:1,y:0}).heavy.length,1,"an end inside the wall, across its body");
  assert.equal(wallsOnLine([heavy],{x:1,y:3.1},{x:2,y:3.2}).heavy.length,1,"both ends inside the wall");
  assert.equal(heavyWallRefusal(wallsOnLine([heavy],{x:1,y:0},{x:1,y:4}).heavy),"The line of fire is blocked by the heavy wall heavy wall.");
  assert.equal(heavyWallRefusal([]),null);
});

// Our choice: a counter overlapping a heavy wall a little (a car resting against it after a crash) isn't walled in.
test("a line may leave the heavy wall one end is in through the nearest face, not through the wall's body",()=>{
  const points=box(0,3,4,1),heavy=wallRegion("heavy",points),inside={x:1,y:3.1};
  assert.equal(lineLeavesWall(inside,{x:1,y:0},points),true,"straight out of the near face");
  assert.equal(lineLeavesWall(inside,{x:3.5,y:2},points),true,"out of the near face at a slant");
  assert.equal(lineLeavesWall({x:3.5,y:2},inside,points),true,"and into it the same way");
  assert.equal(lineLeavesWall(inside,{x:1,y:6},points),false,"through the body to the far face");
  assert.equal(lineLeavesWall(inside,{x:-2,y:3.5},points),false,"out of a side face that isn't the nearest");
  assert.equal(lineLeavesWall(inside,{x:2,y:3.5},points),false,"both ends inside");
  assert.equal(lineLeavesWall({x:1,y:0},{x:1,y:6},points),false,"neither end inside");
  assert.deepEqual(wallsOnLine([heavy],inside,{x:1,y:0}).heavy,[]);
  assert.equal(wallsOnLine([heavy],inside,{x:1,y:6}).heavy.length,1);
  // Another heavy wall on the way out still blocks.
  assert.deepEqual(wallsOnLine([heavy,wallRegion("heavy",box(0,1,4,0.25),"Second wall")],inside,{x:1,y:0}).heavy,[{id:"Second wall",name:"Second wall"}]);
});

test("someone aboard a vehicle has no stance behind a wall; only a step that newly enters a heavy wall is refused",()=>{
  assert.deepEqual(wallStance({onFoot:true,pedestrian:{prone:true,cover:"peeking"}}),{pedestrian:true,prone:true,peeking:true});
  assert.deepEqual(wallStance({pedestrian:{prone:true}}),{pedestrian:true,prone:true,peeking:false});
  assert.deepEqual(wallStance({onFoot:false,pedestrian:{prone:true}}),{},"a stale posture on someone aboard");
  const walls=[wallRegion("heavy",box(0,0,1,1),"Outer wall")],yes=()=>true,no=()=>false;
  assert.equal(heavyWallStepRefusal(walls,yes),"A pedestrian can't climb the heavy wall Outer wall.");
  assert.equal(heavyWallStepRefusal(walls,yes,no),"A pedestrian can't climb the heavy wall Outer wall.");
  assert.equal(heavyWallStepRefusal(walls,yes,yes),null,"already overlapping it");
  assert.equal(heavyWallStepRefusal(walls,no,yes),null,"stepping out");
});

test("across a low wall: no tire shots, no hitting or firing while lying down unless peeking, no other cover",()=>{
  const low=[{id:"w",name:"Pit wall"}],prone={pedestrian:true,prone:true,peeking:false},peeking={...prone,peeking:true},standing={pedestrian:true,prone:false,peeking:false};
  assert.equal(lowWallFireRefusal({low:[],part:"tire",target:prone,firer:prone}),null,"no wall on the line");
  assert.equal(lowWallFireRefusal({low,part:"tire"}),"Tires can't be targeted across the low wall Pit wall (house rule).");
  assert.equal(lowWallFireRefusal({low,part:"body"}),null,"cars get no cover");
  assert.equal(lowWallFireRefusal({low,part:"pedestrian",target:standing}),null,"standing pedestrians get no cover");
  assert.match(lowWallFireRefusal({low,part:"pedestrian",target:prone}),/lying down behind the low wall Pit wall and can't be hit/);
  assert.equal(lowWallFireRefusal({low,part:"pedestrian",target:peeking}),null,"peeking: can be hit, at -6 in all");
  assert.match(lowWallFireRefusal({low,part:"body",firer:prone}),/lying down behind the low wall Pit wall can't fire over it/);
  assert.equal(lowWallFireRefusal({low,part:"body",firer:peeking}),null);
  assert.equal(lowWallFireRefusal({low,part:"body",firer:standing}),null);
  assert.equal(lowWallBlastCover({low,prone:true}),true);assert.equal(lowWallBlastCover({low,prone:false}),false);assert.equal(lowWallBlastCover({low:[],prone:true}),false);
});

test("a crash doesn't lower an arena wall's DP: one hit of its DP is a breach, twice its DP a break-through",()=>{
  assert.deepEqual(arenaWallCrash({damageGiven:30,dp:80}),{vehicleDamage:30,breach:false,breakThrough:false});
  assert.deepEqual(arenaWallCrash({damageGiven:80,dp:80}),{vehicleDamage:80,breach:true,breakThrough:false});
  assert.deepEqual(arenaWallCrash({damageGiven:200,dp:80}),{vehicleDamage:80,breach:true,breakThrough:true});
  assert.deepEqual(arenaWallHit({damage:79,dp:80}),{breach:false});assert.deepEqual(arenaWallHit({damage:80,dp:80}),{breach:true});
  assert.equal(selectFixedObstacleCollision({type:"head-on"},{speed:40,wall:"heavy"}).obstacleDm,1);
  assert.equal(selectFixedObstacleCollision({type:"head-on"},{speed:40}).obstacleDm,1,"a plain obstacle uses its own DM, 1 by default");
  const headOn=fixedObstacleCollision({type:"head-on",speed:40,weight:6000,dp:80,wall:"heavy",damageRoll:10});
  assert.deepEqual([headOn.vehicleDamage,headOn.objectDamage,headOn.remainingDp,headOn.destroyed,headOn.stopped,headOn.finalSpeed,headOn.breach],[10,0,80,false,true,0,false]);
  const hard=fixedObstacleCollision({type:"head-on",speed:40,weight:6000,dp:80,wall:"low",damageRoll:170});
  assert.deepEqual([hard.vehicleDamage,hard.remainingDp,hard.destroyed,hard.stopped,hard.breach,hard.breakThrough,hard.finalSpeed,hard.hazard],[80,80,false,false,true,true,20,2]);
  const swipe=fixedObstacleCollision({type:"sideswipe",speed:40,weight:6000,dp:80,wall:"heavy",damageRoll:4});
  assert.deepEqual([swipe.slides,swipe.finalSpeed,swipe.remainingDp],[true,40,80]);
});

// ---- Command path. 100 px per tabletop inch; every die rolls 3. ----
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function region(name,terrain,shape) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);return document;
}
const wall=(kind,shape,name=`${kind==="low"?"Pit":"Outer"} wall`,dp=80)=>region(name,{kind:"fixedObstacle",dp,wall:kind},shape);
const terrainOf=document=>document.source.flags["ballistic-asphalt"].terrain;
// Two cars facing each other up the scene, with room for a wall across y = 2 in.
async function duel() {
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  const ta=token(a,0,400,0),tb=token(b,0,0,180);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];
  const fire=(extra={})=>command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",modifier:10,...extra});
  return {a,b,ta,tb,weapon,fire};
}
const across=rect(-200,200,800,25);

test("vehicle fire: a heavy wall blocks the line by name; a low wall only protects tires",async()=>{
  let {fire,weapon}=await duel();wall("heavy",across);await command("start");
  await assert.rejects(fire({targetType:"tire",tire:0}),{message:"The line of fire is blocked by the heavy wall Outer wall."});
  assert.equal(weapon.system.ammunition.value,10,"no shot spent");
  resetGameplay();({fire,weapon}=await duel());wall("low",across);await command("start");
  await assert.rejects(fire({targetType:"tire",tire:0}),{message:"Tires can't be targeted across the low wall Pit wall (house rule)."});
  assert.equal(weapon.system.ammunition.value,10);
  // Without the wall the same tire shot is taken.
  resetGameplay();({fire,weapon}=await duel());await command("start");
  await fire({targetType:"tire",tire:0});assert.equal(weapon.system.ammunition.value,9);
});

// A shooter on foot at (0.125, 4.125) in and a target on foot at (0.125, 0.125) in.
async function footDuel({shooter={},target={}}={}) {
  const p=driver("Shooter"),q=driver("Target");p.system.pedestrian={pace:"stationary",...shooter};q.system.pedestrian={pace:"stationary",...target};game.actors.push(p,q);
  token(p,0,400,0);const there=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);
  const shoot=()=>command("personalAttack",p,{itemId:weapon.id,targetUuid:there.uuid,modifier:10});
  return {p,q,weapon,shoot};
}
test("personal fire across a low wall: standing people get no cover; lying down, neither hit nor fire unless peeking",async()=>{
  let f=await footDuel();wall("low",across);await command("start");
  await f.shoot();assert.equal(f.weapon.system.ammunition.value<f.weapon.system.ammunition.max,true,"standing target: the shot is taken");
  resetGameplay();f=await footDuel({target:{prone:true}});wall("low",across);await command("start");
  await assert.rejects(f.shoot(),/The target is lying down behind the low wall Pit wall and can't be hit from this side\./);
  resetGameplay();f=await footDuel({target:{prone:true,cover:"peeking"}});wall("low",across);await command("start");
  assert.match(await f.shoot(),/Target/,"peeking: can be hit");
  resetGameplay();f=await footDuel({shooter:{prone:true}});wall("low",across);await command("start");
  await assert.rejects(f.shoot(),/lying down behind the low wall Pit wall can't fire over it\. The GM sets peeking cover/);
  resetGameplay();f=await footDuel({shooter:{prone:true,cover:"peeking"}});wall("low",across);await command("start");
  await f.shoot();
  resetGameplay();f=await footDuel();wall("heavy",across);await command("start");
  await assert.rejects(f.shoot(),{message:"The line of fire is blocked by the heavy wall Outer wall."});
});

// A walker whose square is 25 px; a Region starting at its right edge touches without holding it.
async function walker() {
  const p=driver("Walker");p.system.pedestrian={pace:"run"};game.actors.push(p);const t=token(p,100,400,0);canvas.scene=scene;await command("start");
  return {p,t,x0:t.x,step:(dx,dy=0)=>command("movePedestrian",p,{dx,dy})};
}
const toPhase=async(p,phase)=>{do{await command("finishPedestrianMove",p);await command("next");}while(saved.phase!==phase);};

test("pedestrians cross a low wall without stopping and can't climb a heavy wall",async()=>{
  let {p,t,x0,step}=await walker();wall("low",rect(t.x+25,t.y-100,25,300));
  await step(1);await toPhase(p,2);await step(1);
  assert.equal(t.x,x0+50,"onto and over the low wall at the ordinary rate");
  resetGameplay();({p,t,x0,step}=await walker());wall("heavy",rect(t.x+25,t.y-100,25,300));
  await assert.rejects(step(1),{message:"A pedestrian can't climb the heavy wall Outer wall."});
  assert.equal(t.x,x0);
});

test("entering a bunker's notch makes a pedestrian safe but out of the event until the GM changes their cover",async()=>{
  const {p,t,x0,step}=await walker();region("Bunker B",{kind:"bunker"},rect(t.x+25,t.y-100,50,300));
  assert.match(await step(1),/entered the pedestrian bunker Bunker B: safe, but out of the event/);
  assert.equal(t.x,x0+25);assert.equal(p.system.pedestrian.cover,"safe");assert.equal(p.system.pedestrian.bunker,"Bunker B");
  assert.equal(inBunker(p.system),true);
  assert.equal(weaponUseRefusal(p.system),BUNKER_REFUSAL);
  await command("next");await command("next");
  await assert.rejects(step(1),{message:BUNKER_REFUSAL});
  for(const action of ["dropProne","finishPedestrianMove"])await assert.rejects(command(action,p),{message:BUNKER_REFUSAL});
  assert.match(await command("personalCover",p,{cover:"open"}),/open cover recorded; back in the event from the pedestrian bunker Bunker B/);
  assert.equal(p.system.pedestrian.bunker,null);assert.equal(weaponUseRefusal(p.system),null);
  // Back in the event, walking on inside the notch and out of it doesn't lock them out again; coming back in does.
  await step(1);assert.equal(t.x,x0+50);assert.equal(p.system.pedestrian.bunker,null);assert.equal(p.system.pedestrian.cover,"open");
  await command("next");await step(1);await command("next");await step(1);
  assert.equal(t.x,x0+100);assert.equal(inBunker(p.system),false);
  await command("next");await step(-1);await command("next");assert.match(await step(-1),/entered the pedestrian bunker Bunker B/);
  // Out of the event, no movement waits on them: phases advance without a Finish.
  await command("next");await command("next");assert.equal(inBunker(p.system),true);
});

test("a pedestrian already overlapping a heavy wall can step out of it, and can't step back in",async()=>{
  const {p,t,x0,step}=await walker();wall("heavy",rect(t.x-5,t.y-100,30,300));
  await step(1);assert.equal(t.x,x0+25,"out of the wall");
  await toPhase(p,2);
  await assert.rejects(step(-1),{message:"A pedestrian can't climb the heavy wall Outer wall."});
  assert.equal(t.x,x0+25);
});

// Car A at the bottom, facing up the scene; someone on foot at the top, with the low wall between.
async function carAtWalker(pedestrian={}) {
  const p=driver("A"),q=driver("Walker"),a=vehicle("A",p);q.system.pedestrian={pace:"stationary",...pedestrian};game.actors.push(p,q,a);
  const ta=token(a,0,400,0),tq=token(q,0,0,0);canvas.scene=scene;await command("preset",a,{preset:"spikeProjector"});const weapon=a.items[0];
  wall("low",across);await command("start");
  return {weapon,fire:()=>command("attack",a,{tokenUuid:ta.uuid,targetUuid:tq.uuid,itemId:weapon.id,person:p.id,targetType:"pedestrian",modifier:10})};
}
test("vehicle fire across a low wall: someone lying down can't be hit unless peeking; standing gives no cover",async()=>{
  let f=await carAtWalker({prone:true});
  await assert.rejects(f.fire(),{message:"The target is lying down behind the low wall Pit wall and can't be hit from this side."});
  assert.equal(f.weapon.system.ammunition.value,10,"no shot spent");
  resetGameplay();f=await carAtWalker({prone:true,cover:"peeking"});await f.fire();assert.equal(f.weapon.system.ammunition.value,9);
  resetGameplay();f=await carAtWalker();await f.fire();assert.equal(f.weapon.system.ammunition.value,9);
});

async function tripodAtWalker(pedestrian={},operatorStance={}) {
  const operator=driver("Tripod operator"),q=driver("Walker");
  operator.system.campaign={funds:3000,log:[]};operator.system.pedestrian={pace:"stationary",...operatorStance};q.system.pedestrian={pace:"stationary",...pedestrian};
  game.actors.push(operator,q);token(operator,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("buyTripod",operator,{preset:"gun"});const tripod=operator.items.at(-1);
  await command("changeTripod",operator,{itemId:tripod.id,mode:"laidDown"});
  wall("low",across);await command("start");
  return {tripod,fire:()=>command("fireTripod",operator,{itemId:tripod.id,targetUuid:target.uuid,modifier:10})};
}
test("tripod fire across a low wall: someone lying down can't be hit unless peeking; standing gives no cover",async()=>{
  let f=await tripodAtWalker({prone:true});const full=f.tripod.system.ammunition.value;
  await assert.rejects(f.fire(),/The target is lying down behind the low wall Pit wall and can't be hit from this side./);
  assert.equal(f.tripod.system.ammunition.value,full,"no shot spent");
  resetGameplay();f=await tripodAtWalker({prone:true,cover:"peeking"});await f.fire();assert.equal(f.tripod.system.ammunition.value,full-1);
  resetGameplay();f=await tripodAtWalker();await f.fire();assert.equal(f.tripod.system.ammunition.value,full-1);
});

test("a vehicle driving over a bunker's notch is not affected by it",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,0,800,0);canvas.scene=scene;await command("start");Object.assign(car.system,{speed:40,handling:3});
  region("Bunker B",{kind:"bunker"},rect(-200,600,600,150));
  const before=structuredClone(pilot.system.pedestrian??null),y=counter.y;
  const report=await command("move",car,{tokenUuid:counter.uuid,kind:"straight",distance:1});
  assert.doesNotMatch(report,/bunker/i);
  assert.equal(counter.y,y-100,"an inch up the scene, onto the notch");
  assert.equal(car.system.speed,40);assert.deepEqual(pilot.system.pedestrian??null,before);
  assert.equal(inBunker(pilot.system),false);assert.equal(weaponUseRefusal(pilot.system),null);
});

// The counter's front edge is at y = 500 px; the wall sits flush against it.
async function crash({speed=40,dp=80,kind="heavy"}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0),barrier=wall(kind,rect(100,480,200,20),"Outer wall",dp);
  canvas.scene=scene;await command("start");car.system.speed=speed;car.system.handling=6;
  const collide=payload=>command("obstacleCollision",car,{tokenUuid:counter.uuid,regionId:barrier.id,phase:phaseKey(saved),...payload});
  return {car,barrier,collide};
}
test("a crash into an arena wall stops the car, damages it and leaves the wall's Region and DP alone",async()=>{
  const {car,barrier,collide}=await crash(),front=car.system.armor.front.value;
  const report=await collide({type:"head-on"});
  assert.match(report,/head-on with Outer wall \(heavy wall\)/);
  assert.match(report,/The heavy wall Outer wall is unharmed: damage under its 80 DP has no effect and isn't tracked \(Classic p\. 36\)\. The vehicle stops\. Final speed 0 mph/);
  assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:80,wall:"heavy"});
  assert.equal(car.system.speed,0);
  await command("next");assert.ok(car.system.armor.front.value<front,"the car takes the damage it gave");
});

test("a vetoed opening cannot be reported as a successful breakthrough",async()=>{
  const {barrier,collide}=await crash({dp:3});
  barrier.update=async()=>barrier;
  await assert.rejects(collide({type:"head-on"}),/opening did not save/);
  assert.equal(terrainOf(barrier).breaches,undefined);
});

test("a ram saves one or two breaches and only a double breach carries on at temporary speed",async()=>{
  let {car,barrier,collide}=await crash({dp:6}),report=await collide({type:"head-on"});
  assert.match(report,/quarter-inch opening/);
  assert.equal(car.system.speed,0);
  assert.equal(terrainOf(barrier).dp,6);
  assert.equal(terrainOf(barrier).breaches[0].width,25);
  const sight=x=>wallBlocksSight({scene,level:"defaultLevel0000"},{x,y:550},{x,y:425});
  assert.equal(sight(175),false);
  assert.equal(sight(150),true);
  resetGameplay();({car,barrier,collide}=await crash({dp:3,kind:"low"}));report=await collide({type:"head-on"});
  assert.match(report,/The vehicle breaks through. Final speed 20 mph, D2 hazard/);
  assert.equal(car.system.speed,20);
  assert.equal(terrainOf(barrier).dp,3);
  assert.equal(terrainOf(barrier).breaches[0].width,50);
});

// ---- Grenades. A grenadier (counter centre 1.25, 3.5 in) throws an impact grenade into the next square, at
// (1.25, 3.75), where it goes off. A wall across y = 4.0 to 4.2 in stands between the blast and Near. ----
function onFoot(name,x,y,pedestrian={}) {
  const person=driver(name);person.system.pedestrian={pace:"stationary",...pedestrian};game.actors.push(person);token(person,x,y,0);return person;
}
async function blast(preset,{kind=null,near={},night=false}={}) {
  const g=onFoot("Grenadier",100,300);g.system.bodyArmor={value:100,max:100};canvas.scene=scene;
  const victim=onFoot("Near",100,450,near);
  if(kind)wall(kind,rect(-300,400,900,20));
  await command("setupPersonal",g,{preset,impactFuse:true});
  if(night)await command("setNightCombat",null,{enabled:true});
  await command("start");
  const report=await command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:3.75});
  return {report,victim};
}
test("a heavy wall shields from a grenade's blast, gives +5 against a concussion and blocks a flash",async()=>{
  assert.match((await blast("blastGrenade")).report,/Near: \d+ personal damage queued/,"no wall: hit");
  resetGameplay();assert.doesNotMatch((await blast("blastGrenade",{kind:"heavy"})).report,/Near/);
  resetGameplay();assert.match((await blast("concussionGrenade")).report,/Near: effect 1d6 \[3\] = 3: unconscious/);
  resetGameplay();assert.match((await blast("concussionGrenade",{kind:"heavy"})).report,/Near: effect 1d6 \[3\] = 3 \+5 for solid cover: no effect/);
  resetGameplay();assert.match((await blast("flashGrenade",{night:true})).report,/Near: blinded/);
  resetGameplay();assert.doesNotMatch((await blast("flashGrenade",{kind:"heavy",night:true})).report,/Near/);
});

test("a heavy wall keeps foam off a car's windows",async()=>{
  // A car 0.45 in from the blast, its near edge at y 4.2 in, just past the wall.
  const foamed=async kind=>{
    const owner=driver("Owner"),parked=vehicle("Parked",owner);game.actors.push(owner,parked);token(parked,100,420,0);
    return (await blast("foamGrenade",{kind})).report;
  };
  assert.match(await foamed(null),/windows foamed \(-2 to hit through turn 4\): Parked/);
  resetGameplay();assert.doesNotMatch(await foamed("heavy"),/Parked/);
});
test("a low wall shields only someone lying down from a grenade's blast",async()=>{
  assert.match((await blast("blastGrenade",{kind:"low"})).report,/Near: \d+ personal damage queued/,"standing: no cover");
  resetGameplay();assert.doesNotMatch((await blast("blastGrenade",{kind:"low",near:{prone:true}})).report,/Near/);
  resetGameplay();assert.match((await blast("blastGrenade",{near:{prone:true}})).report,/Near: \d+ personal damage queued/,"lying down with no wall: hit");
});

// The coordinator's reading: the low wall is solid cover in full for someone lying down, unless they are peeking.
test("lying down behind a low wall: the concussion +5 and no line to a flash; peeking cancels both",async()=>{
  const prone={prone:true},peeking={prone:true,cover:"peeking"};
  assert.match((await blast("concussionGrenade",{kind:"low",near:prone})).report,/Near: effect 1d6 \[3\] = 3 \+5 for solid cover: no effect/);
  resetGameplay();assert.match((await blast("concussionGrenade",{kind:"low"})).report,/Near: effect 1d6 \[3\] = 3: unconscious/,"standing: no bonus");
  resetGameplay();assert.match((await blast("concussionGrenade",{kind:"low",near:peeking})).report,/Near: effect 1d6 \[3\] = 3 \+3 for an opening, peeking cover or breached armor/,"peeking: the peeking +3 only");
  resetGameplay();assert.doesNotMatch((await blast("flashGrenade",{kind:"low",near:prone,night:true})).report,/Near/);
  resetGameplay();assert.match((await blast("flashGrenade",{kind:"low",night:true})).report,/Near: blinded/,"standing: sees it");
  resetGameplay();assert.match((await blast("flashGrenade",{kind:"low",near:peeking,night:true})).report,/Near: blinded/,"peeking: sees it");
  resetGameplay();assert.match((await blast("flashGrenade",{near:prone,night:true})).report,/Near: blinded/,"lying down with no wall: sees it");
});

// The coordinator's reading: the ruling on lying down behind a low wall is about firing, so a grenade may be thrown over it.
test("a grenade can be thrown over a low wall while lying down behind it",async()=>{
  const g=onFoot("Grenadier",100,300,{prone:true});canvas.scene=scene;onFoot("Near",100,600);
  wall("low",rect(-300,400,900,20));
  await command("setupPersonal",g,{preset:"blastGrenade",impactFuse:true});await command("start");
  const report=await command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:5.75});
  assert.match(report,/Grenadier: .* thrown/);assert.doesNotMatch(report,/low wall/);
  for(let i=0;i<5;i++)await command("next");
  assert.ok(saved.grenadeHistory[0].position.y>4.2,`lands beyond the wall (y ${saved.grenadeHistory[0].position.y})`);
});

test("a scene with no arena wall is settled before any Region is copied or outlined; a read error is marked",()=>{
  let copies=0;
  const plain={id:"t",name:"Tree",flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20}}},toObject(){copies++;return {name:"Tree",shapes:[],flags:this.flags};}};
  assert.deepEqual(arenaWallRegions({scene:{regions:{contents:[plain,{id:"u",name:"Untagged",flags:{},toObject(){copies++;return {};}}]}}}),[]);
  assert.equal(copies,0);
  const broken={name:"Arena",get regions(){throw new Error("regions unavailable");}};
  assert.throws(()=>wallBlocksSight({scene:broken,level:null},{x:0,y:0},{x:1,y:1}),error=>error.wallsUnreadable===true&&/arena walls.*can't be read: regions unavailable/.test(error.message));
});

test("the low-wall shield reads the pedestrian's own level and the caller's scale when given, and never covers a peeker or a passenger",()=>{
  const low=wall("low",rect(-300,400,900,20));canvas.scene=scene;
  const origin={x:1,y:3},pose={x:1,y:5},prone={pedestrian:{prone:true}};
  assert.equal(lowWallShields(null,[],origin,pose,{pedestrian:{prone:false}}),false,"settled before the scene is read");
  assert.equal(tabletopScale(scene),100);
  assert.equal(lowWallShields(scene,[],origin,pose,prone),true);
  assert.equal(lowWallShields(scene,[],origin,pose,prone,{where:{scene,level:null,elevation:null},scale:100}),true);
  assert.equal(lowWallShields(scene,[],origin,pose,prone,{scale:10}),false,"the caller's scale places the line");
  assert.equal(lowWallShields(scene,[],origin,pose,{pedestrian:{prone:true,cover:"peeking"}}),false);
  assert.equal(lowWallShields(scene,[],origin,pose,{onFoot:false,pedestrian:{prone:true}}),false);
  assert.equal(lowWallShields(scene,[],origin,pose,{pedestrian:{prone:false}}),false);
  // A wall on another elevation isn't between them.
  low.source.elevation={bottom:10,top:20};
  assert.equal(lowWallShields(scene,[],origin,pose,prone,{where:{scene,level:null,elevation:15},scale:100}),true);
  assert.equal(lowWallShields(scene,[],origin,pose,prone,{where:{scene,level:null,elevation:0},scale:100}),false);
});

test("grenades at an end cap and inside a previous gap only open the struck neighbourhood",async()=>{
  canvas.scene=scene;
  const barrier=wall("heavy",rect(100,100,400,20),"Long wall",3);
  const hit=(x,y)=>blastFixedObstacles({id:"blast"+x,type:"fragmentation",position:{x,y}},scene,4,{scale:100});
  const blocked=x=>wallsOnLine(arenaWallRegions({scene}),{x,y:75},{x,y:150}).heavy.length>0;
  await hit(0.9,1.1);
  assert.deepEqual([105,150,300,480].map(blocked),[false,true,true,true]);
  await hit(3,0.9);
  assert.deepEqual([150,280,300,320,480].map(blocked),[true,true,false,true,true]);
  await hit(3.10,1.1);
  assert.deepEqual([150,280,300,320,380,480].map(blocked),[true,true,false,false,true,true]);
  assert.equal(terrainOf(barrier).breaches.length,3);
});

test("a grenade cuts through a narrow surviving piece using the original wall thickness",async()=>{
  canvas.scene=scene;
  const barrier=wall("heavy",rect(0,100,400,60),"Thick wall",3);
  const hit=x=>blastFixedObstacles({id:"hit"+x,type:"fragmentation",position:{x,y:0.8}},scene,4,{scale:100});
  await hit(1);await hit(1.55);
  const blocked=x=>wallsOnLine(arenaWallRegions({scene}),{x,y:80},{x,y:180}).heavy.length>0;
  assert.ok(blocked(127.5));
  await hit(1.275);
  assert.equal(terrainOf(barrier).breaches.length,3);
  assert.deepEqual([114,127.5,141].map(blocked),[true,false,true]);
});

test("two queued blasts at one spot report a single opening",async()=>{
  canvas.scene=scene;
  const barrier=wall("heavy",rect(0,100,600,20),"Long wall",3);
  const hit=id=>blastFixedObstacles({id,type:"fragmentation",position:{x:3,y:0.75}},scene,4,{scale:100});
  const reports=await Promise.all([hit("first"),hit("second")]);
  assert.equal(terrainOf(barrier).breaches.length,1);
  assert.match(reports.flat().join(" "),/opening already made/);
});

test("queued blasts keep their own point when the first cut changes the section order",async()=>{
  canvas.scene=scene;
  const barrier=wall("heavy",rect(0,100,600,20),"Long wall",3);
  const hit=x=>blastFixedObstacles({id:"blast"+x,type:"fragmentation",position:{x,y:0.75}},scene,4,{scale:100});
  await hit(3);
  await Promise.all([hit(1),hit(2),hit(4),hit(5)]);
  assert.deepEqual(terrainOf(barrier).breaches.map(cut=>Math.round(cut.x)).sort(),[100,200,300,400,500]);
});

test("the grenade record and opening survive a retry together, leaving intact wall on either side",async()=>{
  canvas.scene=scene;const barrier=wall("heavy",rect(100,100,100,20),"Pit wall",3);
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:0.75}};
  const blast=()=>blastFixedObstacles(grenade,scene,4,{scale:100});
  assert.match((await blast())[0],/quarter-inch breach/);
  assert.match((await blast())[0],/already applied/);
  assert.equal(terrainOf(barrier).breaches.length,1);
  const blocked=x=>wallsOnLine(arenaWallRegions({scene}),{x,y:75},{x,y:150}).heavy.length>0;
  assert.deepEqual([110,125,140].map(blocked),[true,false,true]);
  await blastFixedObstacles({...grenade,id:"g2",position:{x:1.75,y:0.75}},scene,4,{scale:100});
  assert.equal(terrainOf(barrier).breaches.length,2);
  assert.deepEqual([125,150,175].map(blocked),[false,true,false]);
});

// The grenadier stands at (0.125, 4.125) in and throws up the scene at (0.375, 2.5).
for(const [label,shape] of [["a thin heavy wall across the flight",rect(-100,340,300,10)],["a heavy wall whose area holds the target",rect(-100,200,300,150)]])
  for(const fuse of ["timer","impact"])test(`a ${fuse} grenade meets ${label}: it bursts or bounces at the wall's face`,async()=>{
    const p=onFoot("Wall grenadier",0,400);canvas.scene=scene;wall("heavy",shape,"Flight wall");
    await command("setupPersonal",p,{preset:"smokeGrenade",impactFuse:fuse==="impact"});const item=p.items.at(-1);await command("start");
    await command("throwGrenade",p,{itemId:item.id,x:0.375,y:2.5});
    for(let i=0;i<(fuse==="impact"?5:10);i++)await command("next");
    const record=saved.grenadeHistory[0];
    assert.match(record.landingReport,fuse==="impact"?/solid-object impact at Flight wall$/:/bounce/);
    assert.ok(record.position.y>=3.5-1e-9,`ends on the thrower's side of the wall (y ${record.position.y})`);
  });

// A rocket bursts on car B's front; a pedestrian stands beside it at (1.125, 3.625) in, with a wall strip between.
for(const [label,kind,prone,hit] of [["no wall",null,false,true],["a low wall and a standing pedestrian","low",false,true],["a low wall and a pedestrian lying down","low",true,false],["a heavy wall","heavy",false,false]])
  test(`a weapon burst with ${label} ${hit?"reaches":"does not reach"} the pedestrian`,async()=>{
    const p=driver("A"),q=driver("B"),r=driver("Nearby pedestrian"),a=vehicle("A",p),b=vehicle("B",q);r.system.pedestrian={pace:"stationary",prone};game.actors.push(p,q,r,a,b);
    token(a,0,600,0);const target=token(b,0,200,180);token(r,100,350,0);canvas.scene=scene;
    if(kind)wall(kind,rect(60,250,20,300));
    await command("preset",a,{preset:"rocket"});const weapon=a.items.at(-1);await command("build",a);await command("start");
    await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10});
    assert.equal(saved.pending.filter(entry=>entry.personalBurst).length,hit?1:0);
  });

test("a blast leaves the wall DP unchanged and saves an opening only at the threshold",async()=>{
  const thrown=async(dp,kind="low")=>{
    const g=onFoot("Grenadier",100,300);g.system.bodyArmor={value:100,max:100};canvas.scene=scene;
    const barrier=wall(kind,rect(100,400,75,75),"Pit wall",dp);
    await command("setupPersonal",g,{preset:"blastGrenade",impactFuse:true});await command("start");
    return {barrier,report:await command("throwGrenade",g,{itemId:g.items.find(entry=>entry.system.kind==="personalGrenade").id,x:1.25,y:3.75})};
  };
  let {barrier,report}=await thrown(80);
  assert.match(report,/Pit wall: an arena wall, unharmed \(damage under its DP has no effect and isn't tracked\)/);
  assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:80,wall:"low"});
  resetGameplay();({barrier,report}=await thrown(3));
  assert.match(report,/Pit wall: an arena wall, quarter-inch breach/);
  assert.equal(terrainOf(barrier).dp,3);
  assert.equal(terrainOf(barrier).breaches.length,1);
  resetGameplay();assert.match((await thrown(3,"heavy")).report,/Pit wall: an arena wall, quarter-inch breach/,"a heavy wall's own outline doesn't shield it");
});
