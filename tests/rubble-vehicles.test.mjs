// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37: vehicles cannot enter rubble. Sacha's decision of 2026-12-23
// (issue #13): planned moves into rubble are refused before any write; forced
// moves stop at the rubble's edge and the GM resolves a collision with an
// immovable object that never breaks.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {rubbleCollision,rubbleStop,rubbleEntered,rubbleFootprint,rubbleChoices,selectRubbleCollision,vehicleRubbleRefusal,NO_RUBBLE,RUBBLE_SIDESWIPE_SIDE,STATIONARY_RUBBLE} from "../module/rules/rubble-vehicles.mjs";
import {damageModifier,ramDice} from "../module/rules/collision.mjs";
import {counterCorners,sweptPoses} from "../module/rules/geometry.mjs";
import {polygonsOverlapInterior} from "../module/rules/terrain.mjs";
import {counterTouchesPolygon,savedPositionTolerance} from "../module/rules/fixed-obstacle-collision.mjs";
import {readContacts} from "../module/rules/collision-contact.mjs";
import {phaseKey,registerGameplay,fixedObstaclePreview} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

// Pure rules, in tabletop inches.
const heap={id:"h",name:"Heap",kind:"rubble",points:[{x:0,y:-3},{x:1,y:-3},{x:1,y:-2},{x:0,y:-2}]};
const car={length:1,width:0.5,scale:100};
const at=y=>({x:0.5,y,rotation:0});

test("a rubble collision never breaks the rubble: the vehicle takes all it gives, and a head-on stops it",()=>{
  const head=rubbleCollision({type:"head-on",speed:40,weight:4000,damageRoll:9});
  assert.deepEqual(head.dice,ramDice(40));
  assert.equal(head.vehicleDamage,Math.floor(9*damageModifier(4000)));
  assert.equal(head.damageGiven,head.vehicleDamage);
  assert.equal(head.objectDamage,0);assert.equal(head.destroyed,false);assert.equal(head.remainingDp,null);
  assert.equal(head.finalSpeed,0);assert.equal(head.stopped,true);assert.equal(head.hazard,4);
  const swipe=rubbleCollision({type:"sideswipe",speed:40,weight:4000,damageRoll:2});
  assert.equal(swipe.collisionSpeed,10,"a quarter of 40 mph, rounded up to 5");
  assert.deepEqual(swipe.dice,ramDice(10));
  assert.equal(swipe.finalSpeed,40);assert.equal(swipe.slides,true);assert.equal(swipe.hazard,1);
  assert.equal(rubbleCollision({type:"head-on",speed:10,weight:4000,damageRoll:-2}).vehicleDamage,0,"a negative modified roll does no damage");
  assert.throws(()=>rubbleCollision({type:"head-on",speed:0,weight:4000}),{message:STATIONARY_RUBBLE});
});

test("the GM's selection: head-on takes the leading face, sideswipe needs a side, and no DM is asked for",()=>{
  assert.equal(selectRubbleCollision({type:"head-on"},{speed:30}).side,"front");
  assert.equal(selectRubbleCollision({type:"head-on"},{speed:-10}).side,"rear");
  assert.equal(selectRubbleCollision({type:"sideswipe",side:"left"},{speed:30}).side,"left");
  assert.throws(()=>selectRubbleCollision({type:"sideswipe"},{speed:30}),{message:RUBBLE_SIDESWIPE_SIDE});
  assert.throws(()=>selectRubbleCollision({type:"head-on"},{speed:0}),{message:STATIONARY_RUBBLE});
  const view=rubbleChoices([{id:"r1",name:"Heap",terrain:{kind:"rubble"},shapes:[{type:"rectangle",x:0,y:0,width:10,height:10,rotation:0}]},{id:"t1",name:"Tree",terrain:{kind:"fixedObstacle",dp:20}}]);
  assert.deepEqual(view.options,[{value:"r1",label:"Heap"}]);
  assert.equal(rubbleChoices([]).status,NO_RUBBLE);
});

test("a forced move stops with the counter against the rubble's edge, not in it",()=>{
  // The counter's front edge starts at y -1 and the rubble's near edge is at y -2.
  const path=sweptPoses(at(-0.5),at(-2.5));
  const stop=rubbleStop(path,car,[heap]);
  assert.equal(stop.region.id,"h");assert.equal(stop.moved,true);
  assert.ok(Math.abs(stop.pose.y-(-1.5))<1e-6,"the front edge rests on the rubble's edge");
  assert.equal(polygonsOverlapInterior(counterCorners(stop.pose,1,0.5),heap.points),false);
  assert.ok(counterTouchesPolygon({pose:stop.pose,length:1,width:0.5},heap.points,{tolerance:savedPositionTolerance(100)}));
  assert.deepEqual(stop.path.at(-1),stop.pose);
  assert.ok(stop.path.every(pose=>pose.y>=stop.pose.y-1e-9),"the cut path never passes the stop");
  assert.equal(rubbleStop(sweptPoses(at(-0.5),at(-1)),car,[heap]),null,"a move that stays clear is not cut");
  assert.equal(rubbleStop(path,car,[{...heap,kind:"debris"}]),null);
  // Already against the edge: the forced move goes nowhere.
  const again=rubbleStop(sweptPoses(stop.pose,at(-2.5)),car,[heap]);
  assert.equal(again.moved,false);assert.ok(Math.hypot(again.pose.x-stop.pose.x,again.pose.y-stop.pose.y)<1e-6);
});

test("a counter saved a rounding gap into the rubble, or leaving one arm of it, is stopped at its real entry, not at its start (pre-review)",()=>{
  // Wide rubble: the counter starts half a pixel into its near edge, slides along it, then turns in.
  const wide={...heap,points:[{x:0,y:-3},{x:4,y:-3},{x:4,y:-2},{x:0,y:-2}]},sliver={x:0.5,y:-1.505,rotation:0};
  const slide=rubbleStop([sliver,{...sliver,x:3},{x:3,y:-2.5,rotation:0}],car,[wide]);
  assert.equal(slide.moved,true);assert.equal(slide.inside,false);
  assert.ok(Math.abs(slide.pose.x-3)<1e-6&&slide.pose.y<=-1.5+1e-6&&slide.pose.y>=sliver.y-1e-9,`stopped at the turn-in, no deeper than it started (${JSON.stringify(slide.pose)})`);
  // Pressing straight in from that sliver: the counter goes no deeper than it started.
  const press=rubbleStop(sweptPoses(sliver,{...sliver,y:-2.5}),car,[wide]);
  assert.equal(press.moved,false);assert.equal(press.inside,false);
  assert.ok(press.pose.y>=sliver.y-1e-9&&press.pose.y<=sliver.y+1e-6,`held at its start (${press.pose.y})`);
  // A U-shaped rubble Region: the counter starts in its lower arm, leaves it and meets the upper arm.
  const cup={...heap,points:[{x:0,y:-6},{x:1,y:-6},{x:1,y:0},{x:0,y:0},{x:0,y:-0.2},{x:0.9,y:-0.2},{x:0.9,y:-5.8},{x:0,y:-5.8}]};
  const out=rubbleStop(sweptPoses({x:0.3,y:-0.4,rotation:0},{x:0.3,y:-5.5,rotation:0}),{length:1,width:0.5,scale:100},[cup]);
  assert.equal(out.inside,false);assert.equal(out.moved,true);
  assert.ok(Math.abs(out.pose.y-(-5.3))<1e-6,`the front edge rests on the upper arm (${out.pose.y})`);
  // Starting in rubble and staying in it: the counter stays where it is, with a one-pose path.
  const stay=rubbleStop(sweptPoses(at(-2.5),at(-2.7)),car,[heap]);
  assert.equal(stay.inside,true);assert.equal(stay.moved,false);assert.deepEqual(stay.path,[at(-2.5)]);
});

test("a counter saved a rounding gap into the rubble is not in it, and only real entry refuses a planned move",()=>{
  const margin=savedPositionTolerance(100),footprint=rubbleFootprint(car);
  assert.ok(Math.abs(footprint.length-(1-2*margin))<1e-12);
  // The saved stop pose overlaps the rubble by half a pixel.
  const sliver=at(-1.5-0.005);
  assert.deepEqual(rubbleEntered([sliver,{...sliver,x:1.5}],car,[heap]),[],"sliding sideways off the edge is allowed");
  assert.deepEqual(rubbleEntered(sweptPoses(sliver,at(-0.5)),car,[heap]),[],"backing away is allowed");
  assert.deepEqual(rubbleEntered(sweptPoses(sliver,at(-1.75)),car,[heap]),[{id:"h",name:"Heap"}]);
  assert.deepEqual(rubbleEntered(sweptPoses(at(-0.5),at(-2.5)),car,[heap]),[{id:"h",name:"Heap"}]);
  // A counter the GM placed in rubble may drive out of it, but not stay in it.
  assert.deepEqual(rubbleEntered(sweptPoses(at(-2.5),at(-0.5)),car,[heap]),[]);
  assert.deepEqual(rubbleEntered(sweptPoses(at(-2.5),at(-2.6)),car,[heap]),[{id:"h",name:"Heap"}]);
  assert.match(vehicleRubbleRefusal(["Heap"]),/^Vehicles cannot enter rubble \(Classic p\. 37\), and this move would enter Heap\./);
});

// Command path. The fixture scene has 100 px per tabletop inch and every die
// rolls 3. The counter's front edge is at y = 500 px; it moves toward y = 0.
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function region(name,terrain,shape) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain}}});
  document.getFlag=(scope,key)=>document.source.flags?.[scope]?.[key];
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  scene.regions.push(document);return document;
}
// The rubble's near edge is at y = 480 px, a fifth of an inch ahead.
async function setup({speed=60,shape=rect(160,460,30,20)}={}) {
  const pilot=driver("Pilot"),vehicleActor=vehicle("Car",pilot);game.actors.push(pilot,vehicleActor);
  const counter=token(vehicleActor,150,500,0),rubble=region("Heap",{kind:"rubble"},shape);
  canvas.scene=scene;await command("start");vehicleActor.system.speed=speed;vehicleActor.system.handling=6;
  const skid=(distance=0.5)=>{vehicleActor.system.turnState.crash={kind:"skid",total:7,distance,deceleration:5,tireDamage:"0",firePenalty:null,followup:0,travelHeading:0,direction:1};return command("crash",vehicleActor,{tokenUuid:counter.uuid});};
  const collide=(selection={type:"head-on"})=>command("rubbleCollision",vehicleActor,{tokenUuid:counter.uuid,regionId:rubble.id,phase:phaseKey(saved),...selection});
  return {car:vehicleActor,counter,rubble,skid,collide};
}

test("a planned move into rubble is refused before anything is written",async()=>{
  // The rubble's near edge is at y = 460 px here, 0.4 in ahead.
  const {car,counter}=await setup({speed:10,shape:rect(160,440,30,20)});
  const before=JSON.stringify(car.system);
  await assert.rejects(command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)}),/Vehicles cannot enter rubble \(Classic p\. 37\), and this move would enter Heap/);
  assert.equal(counter.y,500);assert.equal(counter.x,150);
  assert.equal(JSON.stringify(car.system),before);assert.equal(saved.movementStarted,false);
  // A move that stops short of the rubble is not affected.
  await command("move",car,{kind:"straight",distance:0.25,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.equal(counter.y,475);
});

test("a skid into rubble stops at its edge and offers the GM the rubble collision",async()=>{
  const {car,counter,rubble,skid,collide}=await setup();
  const terrain=structuredClone(rubble.source.flags);
  const report=await skid();
  assert.ok(Math.abs(counter.y-480)<=1,`the counter stops against the rubble (y ${counter.y})`);
  assert.match(report,/Car, Heap \(rubble\): vehicles cannot enter rubble, so the vehicle stops at its edge\. Resolve the collision with the rubble collision control in the GM adjudication panel \(Head-On or Sideswipe; the rubble does not break\)/);
  assert.doesNotMatch(report,/GM repositions/);
  assert.equal(car.system.speed,55,"the skid's own slowdown still applies");
  assert.match(fixedObstaclePreview(car,{tokenUuid:counter.uuid,mode:"rubble",regionId:rubble.id,type:"head-on"}).text,/^Ready: head-on collision with Heap \(rubble, does not break\) on the front facing at 55 mph; impact damage .*, rolled when resolved\.$/);
  assert.match(fixedObstaclePreview(car,{tokenUuid:counter.uuid,mode:"rubble",regionId:rubble.id,type:"sideswipe"}).text,/Select the side \(left or right\) that scrapes the rubble/);
  const front=car.system.armor.front.value;
  const result=await collide();
  // 55 mph: the fixture's dice all roll 3.
  const dice=ramDice(55),roll=dice.count*3+dice.modifier,damage=Math.floor(roll*damageModifier(Number(/Mass input (\d+) lb/.exec(result)[1])));
  assert.match(result,/^Car, head-on with Heap \(rubble\): 55 mph impact on the front \(leading face\); impact .*; \d+ damage taken, all the ram damage it gives \(the rubble does not break\)\. The vehicle stops against the rubble\. Final speed 0 mph, D6 hazard\./);
  assert.equal(car.system.armor.front.value,Math.max(0,front-damage));
  assert.equal(car.system.speed,0);
  assert.deepEqual(rubble.source.flags,terrain,"the rubble Region is not written");
  const [record]=readContacts(saved.collisionContacts);
  assert.equal(record.status,"applied");assert.equal(record.region,rubble.id);
});

test("repeated contact with the same rubble is not a new collision while the counter stays against it",async()=>{
  const {car,counter,skid,collide}=await setup();registerGameplay();
  await skid();
  // A sideswipe keeps the vehicle's speed, so its forced movement can press on.
  const swipe=await collide({type:"sideswipe",side:"left"});
  assert.match(swipe,/The vehicle finishes the phase sliding along the rubble\. Final speed 55 mph/);
  const y=counter.y;
  await assert.rejects(collide({type:"sideswipe",side:"left"}),/has stayed in contact with Heap/);
  await command("skipMovement",car,{tokenUuid:counter.uuid,phase:phaseKey(saved)});
  await command("next");assert.equal(readContacts(saved.collisionContacts).length,1,"still against the rubble");
  const again=await skid(0.25);
  assert.equal(counter.y,y,"the counter does not move into the rubble");
  assert.match(again,/Car, Heap \(rubble\): vehicles cannot enter rubble, so the vehicle stays against its edge\. It has stayed in contact since the collision recorded in turn \d+, phase 1, so this is not a new collision/);
  assert.doesNotMatch(again,/Resolve the collision/);
  await assert.rejects(collide({type:"head-on"}),/has stayed in contact with Heap/);
  // Clear of the rubble, a phase end drops the record, so a later meeting is new.
  await command("skipMovement",car,{tokenUuid:counter.uuid,phase:phaseKey(saved)});
  counter.y=800;await command("next");assert.deepEqual(saved.collisionContacts,[]);
});

test("a forced move that starts in rubble stays put with one report, not a second terrain stop (pre-review)",async()=>{
  const {counter,skid}=await setup({shape:rect(140,450,70,200)});
  const report=await skid();
  assert.equal(counter.y,500);
  assert.match(report,/Car, Heap \(rubble\): the vehicle is in the rubble, and vehicles cannot move through rubble, so it stays where it is\. Resolve the collision with the rubble collision control in the GM adjudication panel, or reposition the counter/);
  assert.equal(report.match(/Heap \(rubble\)/g).length,1,"one report for the rubble");
  assert.doesNotMatch(report,/Automation stopped earlier/);
});

test("a counter in rubble that already collided with it is told so, not offered a second collision (pre-review)",async()=>{
  const {car,counter,skid,collide}=await setup({shape:rect(140,450,70,200)});registerGameplay();
  await skid();
  await collide({type:"sideswipe",side:"left"});
  await command("skipMovement",car,{tokenUuid:counter.uuid,phase:phaseKey(saved)});
  await command("next");
  const again=await skid(0.25);
  assert.equal(counter.y,500);
  assert.match(again,/Car, Heap \(rubble\): the vehicle is in the rubble, and vehicles cannot move through rubble, so it stays where it is\. It has stayed in contact since the collision recorded in turn \d+, phase 1, so this is not a new collision; reposition the counter/);
  assert.doesNotMatch(again,/Resolve the collision/);
});

test("the rubble collision is refused for a counter not at the rubble, or for another kind of Region",async()=>{
  const {car,counter,skid,collide}=await setup();
  await assert.rejects(collide(),/Position the counter at actual contact with Heap/);
  await skid();
  const wall=region("Wall",{kind:"fixedObstacle",dp:20},rect(100,480,30,20));
  await assert.rejects(command("rubbleCollision",car,{tokenUuid:counter.uuid,regionId:wall.id,type:"head-on",phase:phaseKey(saved)}),/Choose a rubble Region/);
  await assert.rejects(collide({type:"sideswipe"}),/Select the side \(left or right\) that scrapes the rubble/);
});

test("pedestrians still move through rubble on their own rule",async()=>{
  const walker=driver("Walker");game.actors.push(walker);const feet=token(walker,100,400,0);canvas.scene=scene;
  await command("start");
  const x0=feet.x;region("Collapsed store",{kind:"rubble"},rect(x0+25,feet.y-100,100,300));
  const report=await command("movePedestrian",walker,{dx:1,dy:0});
  assert.match(report,/through rubble \(Collapsed store\); no further movement this turn/);
  assert.doesNotMatch(report,/Vehicles cannot enter rubble/);
  assert.equal(feet.x,x0+25);
});
