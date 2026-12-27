// SPDX-License-Identifier: GPL-3.0-only
// A move that drives into a fixed obstacle is resolved by the game (issue #22; Classic p. 22 and Sacha's rulings of
// 2026-12-25): head-on at 45 degrees or steeper, a scrape when shallower; the move ends at an object met head-on or
// broken; a scrape along a face that holds turns the vehicle along it.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {obstacleImpact,slideAlongFace,GLANCING_BELOW} from "../module/rules/fixed-obstacle-collision.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,RegionDocument,mergePath,Collection} from "./support/gameplay-fixture.mjs";
import {press} from "./support/sheet-press.mjs";

beforeEach(resetGameplay);

// A wall across the table north of y = 0, and a counter one inch long and half an inch wide.
const wall=[{x:-3,y:-1},{x:3,y:-1},{x:3,y:0},{x:-3,y:0}];
const counter=(x,y,rotation)=>({pose:{x,y,rotation},length:1,width:0.5});
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-6,`${value} is not ${expected}`);

test("45 degrees or steeper to the face is head-on; shallower is a scrape",()=>{
  assert.equal(GLANCING_BELOW,45);
  const square=obstacleImpact(counter(0,0.5,0),0,wall);
  assert.deepEqual([square.type,square.side],["head-on",null]);near(square.angle,90);
  // Heading 30 degrees east of north meets the face at 60 degrees: head-on.
  assert.equal(obstacleImpact(counter(0,0.6,30),30,wall).type,"head-on");
  assert.equal(obstacleImpact(counter(0,0.6,45),45,wall).type,"head-on");
  assert.equal(obstacleImpact(counter(0,0.6,46),46,wall).type,"sideswipe");
  const east=obstacleImpact(counter(0,0.6,70),70,wall);
  assert.deepEqual([east.type,east.side],["sideswipe","left"]);near(east.angle,20);near(east.along,90);
  const west=obstacleImpact(counter(0,0.6,290),290,wall);
  assert.deepEqual([west.type,west.side],["sideswipe","right"]);near(west.along,270);
  assert.deepEqual(east.normal,{x:0,y:1});
});

test("a vehicle backing into a face is judged by the way it travels",()=>{
  // Facing south-south-west and reversing: it travels 20 degrees east of north... toward the wall.
  const backing=obstacleImpact(counter(0,0.6,200),20,wall);
  assert.equal(backing.type,"head-on");
  // Facing west-south-west and reversing east-north-east: a scrape, with the wall on the counter's own right.
  const scrape=obstacleImpact(counter(0,0.6,250),70,wall);
  assert.deepEqual([scrape.type,scrape.side],["sideswipe","right"]);
});

test("the face met is the one driven at, whichever way the outline was drawn and even a hair inside it",()=>{
  const post=[{x:-0.15,y:-0.2},{x:0.15,y:-0.2},{x:0.15,y:0},{x:-0.15,y:0}];
  for(const outline of [post,[...post].reverse()])for(const y of [0.5,0.49,0.51])assert.equal(obstacleImpact(counter(0,y,0),0,outline).type,"head-on");
  assert.throws(()=>obstacleImpact(counter(0,0.5,0),0,[{x:0,y:0},{x:1,y:0}]),/outline/);
});

test("a scrape leaves the counter flush beside the face, heading along it, and carries it the rest of the move",()=>{
  const body=counter(0.2,0.6,70),impact=obstacleImpact(body,70,wall);
  const [start,end]=slideAlongFace(body,impact,0.5,{clearance:0.01});
  near(start.x,0.2);near(start.y,0.26);assert.equal(start.rotation,90);
  near(end.x,0.7);near(end.y,0.26);assert.equal(end.rotation,90);
  // Backing up, the counter faces the other way along the same line.
  assert.equal(slideAlongFace(body,impact,0.5,{reversing:true})[1].rotation,270);
  assert.throws(()=>slideAlongFace(body,impact,-1),/Slide distance/);
});

function region(name,terrain,x,y,width,height) {
  const document=new RegionDocument();
  document.name=name;document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name,shapes:[{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);return document;
}
// A car with its counter's top-left corner at (150, 500) px on a 100 px inch.
async function moving({speed=40,rotation=0}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,rotation);canvas.scene=scene;await command("start");
  car.system.speed=speed;car.system.handling=6;
  return {car,counter,move:(distance=1,user)=>command("move",car,{kind:"straight",distance,tokenUuid:counter.uuid,phase:phaseKey(saved)},user)};
}
const terrainOf=document=>document.source.flags["ballistic-asphalt"]?.terrain;

test("head-on into a wall that holds: the car stops at the wall and both take the damage",async()=>{
  const {car,counter,move}=await moving();
  const barrier=region("Wall",{kind:"fixedObstacle",dp:30},0,440,600,20);
  // A player's own move resolves it, wall damage included; no GM click is needed.
  const front=car.system.armor.front.value,report=await move(1,owner);
  assert.match(report,/Car, Wall: met at 90 degrees to its face, head-on; the counter is placed where it met the obstacle/);
  // The fixture's dice all show 3: three dice at 40 mph give 9, times a damage modifier of 2/3.
  assert.match(report,/Car, head-on with Wall: 40 mph impact on the front \(leading face\); impact 3d6 \[3, 3, 3\] = 9; 6 damage given, 6 taken by each\. Wall has 24 DP left; the vehicle stops\. Final speed 0 mph, D4 hazard/);
  assert.doesNotMatch(report,/collision tools|The GM positions the counter/);
  // The counter's front edge is on the wall's near face (y = 460 px), not through it.
  assert.deepEqual([counter.x,counter.y,counter.rotation],[150,460,0]);
  assert.equal(car.system.speed,0);assert.equal(car.system.armor.front.value,front-6);
  assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:24});
  assert.deepEqual(saved.collisionContacts.map(record=>[record.region,record.status]),[[barrier.id,"applied"]]);
});

test("a ram through an arena wall finishes its move and a later car can use the gap",async()=>{
  const {car,counter,move}=await moving();
  const barrier=region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3},0,440,600,20);
  const front=car.system.armor.front.value,report=await move(1,owner);
  assert.match(report,/breaks through/);
  assert.match(report,/continues 0.6 in/);
  assert.deepEqual([counter.x,counter.y,car.system.speed,car.system.armor.front.value],[150,400,20,front-3]);
  assert.equal(terrainOf(barrier).breaches.length,1);
  const retained=structuredClone(terrainOf(barrier));
  resetGameplay();
  const next=await moving();
  region("Outer wall",retained,0,440,600,20);
  assert.doesNotMatch(await next.move(1,owner),/collision|impact|contact/);
  assert.equal(next.counter.y,400);
  assert.equal(next.car.system.speed,40);
});

test("a northbound ram widens an earlier diagonal cut at the front face",async()=>{
  const {counter,move}=await moving();
  const barrier=region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3,breaches:[{x:200,y:460,width:50,angle:Math.PI/4}]},0,440,600,20);
  const report=await move(1,owner);
  assert.match(report,/continues 0.6 in/);
  assert.equal(terrainOf(barrier).breaches[1].x,175);
  assert.equal(counter.y,400);
});

test("a ram widens a gap through the full depth of a thick wall with narrow remnants",async()=>{
  const {counter,move}=await moving();
  const barrier=region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3,breaches:[{x:175,y:460,width:25,angle:0}]},137.5,385,75,75);
  const report=await move(1,owner);
  assert.equal(counter.y,400,report);
  assert.equal(terrainOf(barrier).breaches.length,2);
});

test("a double breach widens a centred quarter-inch gap on both sides of the car",async()=>{
  const {counter,move}=await moving();
  const barrier=region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3,breaches:[{x:175,y:460,width:25,angle:0}]},0,440,600,20);
  const report=await move(1,owner);
  assert.match(report,/continues 0.6 in/);
  assert.equal(terrainOf(barrier).breaches[1].x,175);
  assert.equal(counter.y,400);
});

test("a car hitting the end of a narrow wall cannot drive down the whole wall",async()=>{
  const {counter,move}=await moving();
  const barrier=region("Divider",{kind:"fixedObstacle",wall:"heavy",dp:3},165,60,20,400);
  const report=await move(1,owner);
  assert.equal(terrainOf(barrier).breaches.length,1);
  assert.match(report,/still touches Divider/);
  assert.doesNotMatch(report,/resolve it with the collision tools/);
  assert.ok(counter.y>=434&&counter.y<=436,String(counter.y));
});

test("a second impact beyond a breach uses the reduced speed and ends at the next obstacle",async()=>{
  const {car,counter,move}=await moving();
  region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3},0,440,600,20);
  const post=region("Post",{kind:"fixedObstacle",dp:20},0,400,600,20);
  const report=await move(1,owner);
  assert.match(report,/head-on with Post: 20 mph/);
  assert.doesNotMatch(report,/not applied|collision tools/);
  assert.equal(counter.y,420);
  assert.equal(car.system.speed,0);
  assert.ok(terrainOf(post).dp<20);
});

test("head-on through a post that breaks: the move ends where it stood and the car goes on slower",async()=>{
  const {car,counter,move}=await moving();
  const post=region("Post",{kind:"fixedObstacle",dp:2},160,440,30,20);
  const report=await move(1,owner);
  assert.match(report,/6 damage given, 2 taken by each\. Post is destroyed and its fixed-obstacle tag is removed; the vehicle continues at its Temporary Speed against obstacle DM 1\. Final speed 20 mph, D2 hazard/);
  assert.deepEqual([counter.x,counter.y],[150,460]);
  assert.equal(car.system.speed,20);assert.equal(terrainOf(post),undefined);
  // Next phase it drives on over where the post stood (its speed is set back up so that phase has movement).
  await command("next");car.system.speed=40;
  assert.doesNotMatch(await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)}),/Post/);
  assert.ok(counter.y<460);
});

test("a shallow hit on a wall that holds: the car keeps its speed, is turned along the wall and slides on",async()=>{
  const {car,counter,move}=await moving({rotation:70});
  const barrier=region("Wall",{kind:"fixedObstacle",dp:30},0,480,900,20);
  const report=await move(1);
  assert.match(report,/Car, Wall: met at 20 degrees to its face, a scrape/);
  // A scrape counts a quarter of the speed: 10 mph, one die less two.
  assert.match(report,/Car, sideswipe with Wall: 10 mph impact on the left; impact 1d6-2 \[3\] = 1; .*the vehicle finishes the phase sliding along it\. Final speed 40 mph, D1 hazard/);
  assert.match(report,/Car is turned along Wall and slides 0\.72 in\. along it/);
  // Heading east now, lying beside the wall's near face (y = 500 px) with a pixel to spare.
  assert.equal(counter.rotation,90);assert.equal(car.system.speed,40);
  assert.equal(counter.y+50-25,501);
  assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:30});
  // Driving on along the wall next phase is no new crash.
  await command("next");
  const next=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.doesNotMatch(next,/Wall/);assert.equal(car.system.speed,40);
});

test("a breaching sideswipe slides along the wall that remains",async()=>{
  const {car,counter,move}=await moving({speed:80,rotation:50});
  const wall=region("Wall",{kind:"fixedObstacle",wall:"heavy",dp:1,breaches:[{x:184,y:490,width:25,angle:0}]},0,470,900,20);
  const report=await move(1);
  assert.equal(terrainOf(wall).breaches.length,2);
  assert.match(report,/is turned along Wall and slides/);
  assert.equal(counter.rotation,90);
  assert.equal(car.system.speed,80);
});

test("a shallow hit that breaks the object: the car keeps its speed and its heading, and the move ends there",async()=>{
  const {car,counter,move}=await moving({rotation:70});
  const rail=region("Rail",{kind:"fixedObstacle",dp:1},0,480,900,20);
  // One die less two must give at least 1 to break a 1 DP rail: the fixture's 3 gives 1, times 2/3, rounded down, is 0.
  const Dice=globalThis.Roll;
  globalThis.Roll=class extends Dice{async evaluate(){await super.evaluate();if(this.formula==="1d6-2"){this.total=4;this.dice=[{results:[{result:6,active:true}]}];}return this;}};
  let report;try{report=await move(1);}finally{globalThis.Roll=Dice;}
  assert.match(report,/Rail is destroyed/);assert.doesNotMatch(report,/is turned along/);
  assert.equal(counter.rotation,70);assert.equal(car.system.speed,40);assert.equal(terrainOf(rail),undefined);
});

test("driving on into the same wall is continued contact: the counter stays at the wall and nothing is charged",async()=>{
  const {car,counter,move}=await moving();
  const barrier=region("Wall",{kind:"fixedObstacle",dp:30},0,440,600,20);
  await move(1);
  // Still against the wall next phase, driving at it again at a crawl: continued contact, not a second crash.
  await command("next");car.system.speed=40;
  const report=await command("move",car,{kind:"straight",distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/the counter is placed where it met the obstacle; .*Continued contact is not a new collision/);
  assert.deepEqual([counter.x,counter.y],[150,460]);
  assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:24});assert.equal(car.system.speed,40);
});

test("a counter running along a long wall scrapes the face it touches, not the wall's far end",()=>{
  // Heading east with its left side on the wall's south face; the wall's west end, far behind, faces its travel.
  const graze=obstacleImpact(counter(1,0.25,90),90,wall);
  assert.deepEqual([graze.type,graze.side],["sideswipe","left"]);near(graze.angle,0);
  // Heading west along it, the same face is on its right.
  assert.deepEqual(obstacleImpact(counter(1,0.25,270),270,wall).side,"right");
});

test("a drift into a wall beside the car is judged by the way the car travels, and scrapes",async()=>{
  // Facing north; a wall along its right side, a quarter inch away. A drift of a quarter inch to the right over one
  // inch forward travels 14 degrees off the wall's face.
  const {car,counter,move}=await moving();
  region("Wall",{kind:"fixedObstacle",dp:30},215,0,20,900);
  const report=await command("move",car,{kind:"drift",drift:0.25,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/Car, Wall: met at \d+ degrees to its face, a scrape/);
  assert.match(report,/Car, sideswipe with Wall: 10 mph impact on the right/);
  assert.equal(car.system.speed,40);assert.equal(counter.rotation,0);
  // Beside the wall's west face (x = 215 px) with a pixel to spare.
  assert.equal(counter.x+50,214);
});

// A wall along the north, open country under the place where the car meets it, and optionally a car parked beside the
// wall farther east: clear of the planned move, but in the way of the slide.
async function scrapeOnField({parked=false}={}) {
  const {car,counter,move}=await moving({speed:80,rotation:70});
  region("Wall",{kind:"fixedObstacle",dp:30},0,480,900,20);region("Field",{kind:"offroad"},190,300,700,400);
  if(parked){const other=driver("Other"),stopped=vehicle("Parked",other);game.actors.push(other,stopped);token(stopped,415,476,90);}
  return {car,counter,report:await move(2)};
}

test("a finished scrape settles the surface where the slide ended",async()=>{
  const {report}=await scrapeOnField();
  assert.match(report,/Car is turned along Wall and slides 1\.72 in\. along it/);
  assert.match(report,/road surface Paved to Open country/);
});

test("a slide another vehicle blocks stops short of it, and the surface is settled where the counter stopped",async()=>{
  const {car,counter,report}=await scrapeOnField({parked:true});
  assert.match(report,/Car, sideswipe with Wall: 20 mph impact on the left/);
  assert.match(report,/Car is turned along Wall and slides 1\.39 in\. along it, stopping short: Parked is in the way\. The GM may move the counter/);
  assert.doesNotMatch(report,/the GM places the counter|collision tools/);assert.match(report,/road surface Paved to Open country/);
  // Turned along the wall, its front just short of the parked car's back (x = 390 px), at its own speed.
  assert.equal(counter.rotation,90);assert.equal(car.system.speed,80);
  const front=counter.x+25+50;assert.ok(front<=390&&front>=386,String(front));
});

test("a car that lost control in the maneuver still has its crash at the wall resolved, and is not turned along it",async()=>{
  const {car,counter}=await moving({rotation:60});
  region("Wall",{kind:"fixedObstacle",dp:30},0,480,900,20);car.system.handling=-6;
  const report=await command("move",car,{kind:"bend",angle:15,distance:1,tokenUuid:counter.uuid,phase:phaseKey(saved)});
  assert.match(report,/with Wall/);assert.doesNotMatch(report,/collision tools|is turned along/);
  assert.match(report,/Car is out of control, so it is not turned along Wall: its move ends there/);
  assert.ok(car.system.turnState.crash);
});

test("the owning player's own move on the sheet resolves the crash, the wall's damage included",async()=>{
  const {car,counter}=await moving();
  const barrier=region("Wall",{kind:"fixedObstacle",dp:30},0,440,600,20);
  const move=await press(car,"move",{maneuver:"straight",distance:1});
  assert.equal(move.status,"complete",move.text);
  assert.match(move.text,/Car, head-on with Wall: 40 mph impact on the front/);assert.doesNotMatch(move.text,/Only a GM|interrupted/);
  assert.equal(car.system.speed,0);assert.equal(counter.y,460);assert.deepEqual(terrainOf(barrier),{kind:"fixedObstacle",dp:24});
});

test("a special maneuver stopped by a crash at an obstacle is not begun",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  const counter=token(car,150,500,0);car.system.speed=30;canvas.scene=scene;await command("start");car.system.handling=10;
  region("Wall",{kind:"fixedObstacle",dp:60},0,440,600,20);
  const report=await command("move",car,{kind:"bootlegger",angle:15,distance:1,tokenUuid:counter.uuid});
  assert.match(report,/with Wall/);assert.match(report,/Car: the crash at Wall ends the maneuver; it is not carried on/);
  assert.equal(car.system.turnState.special??null,null);
});

test("a breakthrough before a drop resumes the airborne leg and checks high obstacles",async()=>{
  for(const tower of [false,true]) {
    resetGameplay();
    const {car,counter,move}=await moving();
    region("Wall",{kind:"fixedObstacle",wall:"heavy",dp:3},0,440,600,20);
    const source={_id:"w1",c:[0,430,600,430],dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}};
    scene.walls=new Collection();scene.walls.push({id:"w1",toObject:()=>structuredClone(source)});
    if(tower)region("Tower",{kind:"fixedObstacle",dp:40},0,405,600,10).source.elevation={bottom:0,top:60};
    const report=await move(1);
    assert.match(report,/breaks through/);
    assert.equal(counter.y,tower?415:400,report);
    if(tower)assert.match(report,/head-on with Tower: 20 mph/);
    else assert.ok(car.system.turnState.falling);
  }
});

test("a second breach short of a blocking car does not resume the drop beyond it",async()=>{
  const {car,counter,move}=await moving();
  const first=region("First",{kind:"fixedObstacle",wall:"heavy",dp:3},0,480,600,10);
  region("Second",{kind:"fixedObstacle",wall:"heavy",dp:1},0,460,600,10);
  const source={_id:"w1",c:[0,430,600,430],dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}};
  scene.walls=new Collection();scene.walls.push({id:"w1",toObject:()=>structuredClone(source)});
  const pilot=driver("Other"),stopped=vehicle("Parked",pilot);
  // The lane was clear during admission. A parked car enters it before the continuation.
  game.actors.push(pilot,stopped);
  const parked=token(stopped,900,350,0),save=first.update;
  first.update=async patch=>{const result=await save(patch);parked.x=150;return result;};
  const report=await move(1);
  assert.equal(report.match(/breaks through/g)?.length,2,report);
  assert.ok(counter.y>=450&&counter.y<455,report);
  assert.equal(car.system.turnState.falling??null,null);
});

test("a wall that stops the car short of a drop: the edge beyond it is not gone over",async()=>{
  const {car,counter,move}=await moving();
  region("Wall",{kind:"fixedObstacle",dp:60},0,440,600,20);
  const source={_id:"w1",c:[0,430,600,430],dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:1}}};
  scene.walls=new Collection();scene.walls.push({id:"w1",toObject:()=>structuredClone(source)});
  region("Field",{kind:"offroad"},0,300,600,400);
  const report=await move(1);
  assert.match(report,/Car, head-on with Wall/);assert.doesNotMatch(report,/edge|fall/i);
  // The move had a drop planned after its ground leg; ended by the crash, it is a ground move and settles its surface.
  assert.match(report,/road surface Paved to Open country/);
  assert.equal(counter.y,460);assert.equal(car.system.turnState.falling??null,null);
});

async function crashInto({car,counter},details) {
  car.system.turnState.crash={kind:"skid",total:9,notBefore:0,distance:0.5,direction:1,travelHeading:0,deceleration:10,tireDamage:"0",firePenalty:null,...details};
  return command("crash",car,{tokenUuid:counter.uuid},owner);
}

test("a skid can breach a height-rated arena wall using the speed at contact",async()=>{
  const rig=await moving(),wall=region("Divider",{kind:"fixedObstacle",wall:"heavy",dp:5,heightFeet:8},0,440,600,20);
  const report=await crashInto(rig,{deceleration:40});
  assert.match(report,/head-on with Divider \(heavy wall\): 40 mph impact/);
  assert.match(report,/quarter-inch opening/);
  assert.equal(terrainOf(wall).heightFeet,8);
  assert.equal(terrainOf(wall).dp,5);
  assert.equal(terrainOf(wall).breaches[0].width,25);
  assert.equal(rig.counter.y,460);
  assert.equal(rig.car.system.speed,0);
});

test("contact during a skid uses the original speed even when the skid leaves none",async()=>{
  const rig=await moving(),wall=region("Wall",{kind:"fixedObstacle",dp:30,heightFeet:8},0,440,600,20);
  const report=await crashInto(rig,{deceleration:40});
  assert.match(report,/head-on with Wall: 40 mph impact/);
  assert.doesNotMatch(report,/collision tools/);
  assert.deepEqual(terrainOf(wall),{kind:"fixedObstacle",dp:24,heightFeet:8});
  assert.equal(rig.counter.y,460);assert.equal(rig.car.system.speed,0);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("after turning the skid corner a crash barrier takes the ordinary heading and reduced speed",async()=>{
  const rig=await moving();
  region("Barrier",{kind:"crashBarrier"},0,440,600,20);
  const report=await crashInto(rig,{travelHeading:90,distance:0.5});
  assert.match(report,/met at 90 degrees to its face, head-on/);
  assert.match(report,/head-on with Barrier \(crash barrier\): 30 mph impact/);
  assert.equal(rig.counter.y,460);assert.equal(rig.car.system.speed,0);
});

test("a skid scraping a wall keeps its slowdown and does not turn along the wall",async()=>{
  const rig=await moving({rotation:70});
  region("Wall",{kind:"fixedObstacle",dp:30},0,480,900,20);
  const report=await crashInto(rig,{travelHeading:70});
  assert.match(report,/sideswipe with Wall: 10 mph impact/);
  assert.match(report,/not turned along Wall/);assert.doesNotMatch(report,/finishes the phase sliding|collision tools/);
  assert.equal(rig.counter.rotation,70);assert.equal(rig.car.system.speed,30);
});

for(const kind of ["spin","roll"])test(kind+" stops at the first obstacle and keeps a stronger follow-up",async()=>{
  const rig=await moving(),wall=region("Wall",{kind:"fixedObstacle",dp:30},0,440,600,20);
  const past=region("Past",{kind:"fixedObstacle",dp:30},0,390,600,20);
  rig.car.system.handling=-6;
  const report=await crashInto(rig,{kind,started:true,total:12,...(kind==="roll"?{damage:"1d6"}:{})});
  assert.match(report,/head-on with Wall: 40 mph impact/);
  assert.equal(terrainOf(wall).dp,24);assert.equal(terrainOf(past).dp,30);
  assert.equal(rig.car.system.turnState.crash.kind,kind);
  assert.equal(rig.car.system.turnState.crash.notBefore,1);
  assert.equal(rig.car.system.speed,0);
});

test("a harder impact replaces a pending skid follow-up at the heading of travel",async()=>{
  const rig=await moving({speed:60,rotation:90});
  region("Wall",{kind:"fixedObstacle",dp:40},0,460,600,20);
  rig.car.system.handling=-6;
  const report=await crashInto(rig,{total:1,followup:0.25,travelHeading:0,deceleration:60});
  assert.match(report,/head-on with Wall: 60 mph impact/);
  const next=rig.car.system.turnState.crash;
  assert.ok(next.total>1);
  assert.equal(next.travelHeading,0);
  assert.equal(next.notBefore,1);
  assert.equal(rig.car.system.speed,0);
});

test("a reversing skid hits with the rear and retains the sign of its remaining speed",async()=>{
  const rig=await moving({speed:-40});
  region("Post",{kind:"fixedObstacle",dp:2},0,640,600,20);
  const report=await crashInto(rig,{travelHeading:180});
  assert.match(report,/40 mph impact on the rear/);
  assert.ok(rig.car.system.speed<0);
});

test("crash movement away from an object in continued contact is free to leave",async()=>{
  const rig=await moving();
  const wall=region("Wall",{kind:"fixedObstacle",dp:30},0,440,600,20);
  await rig.move(1);await command("next");rig.car.system.speed=-40;
  const report=await crashInto(rig,{travelHeading:180});
  assert.doesNotMatch(report,/continued contact|head-on with Wall/i);
  assert.equal(terrainOf(wall).dp,24);
  assert.equal(rig.counter.y,560);
});

test("a skid that spends the last 10 mph stops short of an obstacle beyond its slide",async()=>{
  const rig=await moving({speed:10});
  const wall=region("Wall",{kind:"fixedObstacle",dp:30},0,390,600,20);
  const report=await crashInto(rig,{distance:0.75,deceleration:10});
  assert.doesNotMatch(report,/Wall|collision tools/);
  assert.equal(rig.counter.y,425);
  assert.equal(rig.car.system.speed,0);
  assert.equal(terrainOf(wall).dp,30);
});

test("a double breach by ram counts toward collapse, stopping at new rubble",async()=>{
  const {car,move}=await moving();
  const store=region("Store",{kind:"fixedObstacle",wall:"heavy",dp:3,collapseAt:2,breaches:[],heightFeet:10},0,240,600,220);
  const report=await move();
  assert.match(report,/Building collapsed/);
  assert.deepEqual(terrainOf(store),{kind:"rubble"});
  assert.equal(car.system.speed,0);
});

test("an angled ram opens both sides of a shared wall",async()=>{
  const {move,counter,car}=await moving({rotation:30});
  const room=()=>({kind:"fixedObstacle",wall:"heavy",dp:3,collapseAt:5,breaches:[],heightFeet:10});
  const store=region("Store",room(),0,240,600,220),garage=region("Garage",room(),0,460,600,400);
  await move();
  const [a,b]=[store,garage].map(r=>terrainOf(r).breaches[0]);
  assert.ok(a.double&&b.double);near(a.x,b.x);near(a.angle,b.angle);
  assert.equal(a.width,50);
  assert.deepEqual([counter.x,counter.y],[200,413]);
  for(let i=0;i<2;i++){await command("skipMovement",car);await command("next");}
  assert.doesNotMatch(await move(),/impact|still touches/);
  assert.deepEqual([counter.x,counter.y,car.system.speed],[250,326,20]);
});

test("an angled ram still catches the lip two pixels off centre",async()=>{
  const {counter,move}=await moving({rotation:30});
  const wall=region("Outer wall",{kind:"fixedObstacle",wall:"heavy",dp:3},0,440,600,20);
  await move();
  assert.deepEqual([counter.x,counter.y],[200,413]);
  const retained=structuredClone(terrainOf(wall));
  resetGameplay();
  const next=await moving({rotation:30});
  next.counter.x+=2;
  region("Outer wall",retained,0,440,600,20);
  assert.match(await next.move(),/40 mph impact/);
});
