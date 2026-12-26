// SPDX-License-Identifier: GPL-3.0-only
// Collisions with a long counter, and a big vehicle running a small one over (issue #22; Compendium 1990 pp. 9, 19
// and 63). The designer does not offer a bus yet, so these tests put one body in the body table for this process.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {busBodyRow} from "../module/rules/oversized.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {longCollisionPlace,counterCollisionGeometry,selectCollision} from "../module/rules/collision-contact.mjs";
import {runOverHazard,runOverChance,runOverRoll,runOverShares} from "../module/rules/run-over.mjs";
import {longSideHalf} from "../module/rules/fixed-obstacle-collision.mjs";
import {facePoints,collisionPlanText} from "../module/rules/collision-preview.mjs";
import {collisionResult} from "../module/rules/collision.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
import {collisionPreview,phaseKey,registerGameplay,serialGM} from "../module/services/gameplay.mjs";

BODIES.bus40=busBodyRow("bus40");
after(()=>{delete BODIES.bus40;});

// A 40-foot counter heading north (up the table), centred on the origin: its front is at y -4/3.
const bus={pose:{x:0,y:0,rotation:0},length:8/3,width:0.5};
const car=(x,y,rotation)=>({pose:{x,y,rotation},length:1,width:0.5});

test("the contact point names the half of a long side; the front and the back have none",()=>{
  assert.equal(longCollisionPlace("left",bus,{x:-0.25,y:0.5}),"leftBack");
  assert.equal(longCollisionPlace("left",bus,{x:-0.25,y:-0.5}),"left");
  assert.equal(longCollisionPlace("right",bus,{x:0.25,y:1}),"rightBack");
  // Exactly at the middle counts as the front half.
  assert.equal(longCollisionPlace("right",bus,{x:0.25,y:0}),"right");
  assert.equal(longCollisionPlace("front",bus,{x:0,y:-4/3}),"front");
  assert.equal(longCollisionPlace("rear",bus,{x:0,y:4/3}),"rear");
  // A turned counter: heading east, its back half lies to the west.
  const east={...bus,pose:{x:0,y:0,rotation:90}};
  assert.equal(longCollisionPlace("left",east,{x:-1,y:-0.25}),"leftBack");
  assert.equal(longCollisionPlace("left",east,{x:1,y:-0.25}),"left");
});

test("a car driven into a bus's side is a T-bone on the half it meets",()=>{
  // Heading east, nose on the bus's left edge, level with the back half and then the front half.
  const back=counterCollisionGeometry(car(-0.75,0.7,90),bus,{speedA:20,speedB:0,longB:true});
  assert.deepEqual([back.type,back.faceA,back.faceB,back.rammer],["t-bone","front","leftBack","A"]);
  const front=counterCollisionGeometry(car(-0.75,-0.7,90),bus,{speedA:20,speedB:0,longB:true});
  assert.deepEqual([front.type,front.faceB],["t-bone","left"]);
  // Without the long mark nothing changes: a car's side is one place.
  assert.equal(counterCollisionGeometry(car(-0.75,0.7,90),bus,{speedA:20,speedB:0}).faceB,"left");
  // The bus as the first vehicle, struck from the other side.
  assert.equal(counterCollisionGeometry(bus,car(0.75,0.7,270),{speedA:0,speedB:20,longA:true}).faceA,"rightBack");
  // A car hitting the long counter's front or back still meets a head-on or a rear-end.
  assert.equal(counterCollisionGeometry(car(0,-4/3-0.5,180),bus,{speedA:20,speedB:20,longB:true}).type,"head-on");
  assert.equal(counterCollisionGeometry(car(0,4/3+0.5,0),bus,{speedA:40,speedB:20,longB:true}).type,"rear-end");
});

test("the GM may name a back half only on a long vehicle",()=>{
  const geometry=counterCollisionGeometry(car(-0.75,0.7,90),bus,{speedA:20,speedB:0,longB:true});
  assert.equal(selectCollision({type:"auto",sideA:"auto",sideB:"auto"},geometry,{longB:true}).sideB,"leftBack");
  const chosen=selectCollision({type:"t-bone",sideA:"front",sideB:"left"},geometry,{longB:true});
  assert.equal(chosen.sideB,"left");
  assert.deepEqual(chosen.differences,[{field:"sideB",selected:"left",geometry:"leftBack"}]);
  assert.equal(selectCollision({type:"t-bone",sideA:"front",sideB:"rightBack"},geometry,{longB:true}).sideB,"rightBack");
  assert.throws(()=>selectCollision({type:"t-bone",sideA:"front",sideB:"leftBack"},geometry),/Second collision facing/);
  assert.throws(()=>selectCollision({type:"t-bone",sideA:"leftBack",sideB:"left"},geometry,{longB:true}),/First collision facing/);
});

test("the half of a long side nearer a fixed obstacle is the one that scrapes it",()=>{
  const wall=(top,bottom)=>[{x:-1,y:top},{x:-0.25,y:top},{x:-0.25,y:bottom},{x:-1,y:bottom}];
  assert.equal(longSideHalf(bus,"left",wall(0.5,1)),"back");
  assert.equal(longSideHalf(bus,"left",wall(-1,-0.5)),"front");
  // Along the whole side, or across the middle: the front half.
  assert.equal(longSideHalf(bus,"left",wall(-2,2)),"front");
  assert.equal(longSideHalf(bus,"left",wall(-0.2,0.2)),"front");
  // A wall the front half lies inside, reaching just past the middle: still the front half.
  assert.equal(longSideHalf(bus,"left",[{x:-1,y:-2},{x:0.2,y:-2},{x:0.2,y:0.2},{x:-1,y:0.2}]),"front");
  // Rubble all around the counter, its edge nearest the back: both halves are in it, so the front half.
  assert.equal(longSideHalf(bus,"left",[{x:-5,y:-9},{x:5,y:-9},{x:5,y:1.4},{x:-5,y:1.4}]),"front");
  // Only the back half reaches into the obstacle.
  assert.equal(longSideHalf(bus,"left",[{x:-1,y:0.3},{x:0.2,y:0.3},{x:0.2,y:3},{x:-1,y:3}]),"back");
  const right=[{x:0.25,y:0.6},{x:1,y:0.6},{x:1,y:1},{x:0.25,y:1}];
  assert.equal(longSideHalf(bus,"right",right),"back");
  assert.throws(()=>longSideHalf(bus,"front",right),/counter side/);
});

test("a long side is drawn as the half that is struck",()=>{
  const round=points=>points.map(point=>[Math.round(point.x*1000)/1000,Math.round(point.y*1000)/1000]);
  assert.deepEqual(round(facePoints(bus,"left",true)),[[-0.25,-1.333],[-0.25,0]]);
  assert.deepEqual(round(facePoints(bus,"leftBack",true)),[[-0.25,0],[-0.25,1.333]]);
  assert.deepEqual(round(facePoints(bus,"right",true)),[[0.25,-1.333],[0.25,0]]);
  assert.deepEqual(round(facePoints(bus,"rightBack",true)),[[0.25,0],[0.25,1.333]]);
  // Any other counter's side is the whole edge, as before.
  assert.deepEqual(round(facePoints(bus,"left")),[[-0.25,-1.333],[-0.25,1.333]]);
  assert.equal(facePoints(bus,"front",true).length,2);
  assert.equal(facePoints(bus,"top",true).length,4);
});

test("which vehicles can run which over, and the hazard it adds (pp. 9, 19)",()=>{
  for(const big of ["minibus","bus30","bus40"]) {
    assert.equal(runOverHazard(big,"cycleLight"),1);
    assert.equal(runOverHazard(big,"cycleHeavy"),1);
    for(const small of ["subcompact","compact","trikeLight","trikeMedium"])assert.equal(runOverHazard(big,small),3);
    for(const other of ["midsize","sedan","luxury","stationWagon","pickup","van","trikeHeavy","bus30"])assert.equal(runOverHazard(big,other),0);
  }
  // A ten-wheel truck runs over cycles only.
  assert.equal(runOverHazard("cabOverEngine","cycleMedium"),1);
  assert.equal(runOverHazard("cabOverEngine","compact"),0);
  assert.equal(runOverHazard("van","cycleMedium"),0);
  assert.equal(runOverHazard("luxury","subcompact"),0);
});

test("no sideswipe runs anything over, and in a rear-end or T-bone only the rammer can",()=>{
  assert.equal(runOverChance({type:"sideswipe",bodyA:"bus40",bodyB:"cycleMedium"}),null);
  assert.deepEqual(runOverChance({type:"head-on",bodyA:"bus40",bodyB:"cycleMedium"}),{over:"B",hazard:1});
  assert.deepEqual(runOverChance({type:"head-on",bodyA:"compact",bodyB:"bus30"}),{over:"A",hazard:3});
  assert.deepEqual(runOverChance({type:"rear-end",bodyA:"bus40",bodyB:"trikeLight"}),{over:"B",hazard:3});
  assert.deepEqual(runOverChance({type:"t-bone",bodyA:"minibus",bodyB:"subcompact"}),{over:"B",hazard:3});
  // The small vehicle rammed the bus: nothing is run over.
  assert.equal(runOverChance({type:"rear-end",bodyA:"cycleMedium",bodyB:"bus40"}),null);
  assert.equal(runOverChance({type:"t-bone",bodyA:"compact",bodyB:"bus40"}),null);
  assert.equal(runOverChance({type:"head-on",bodyA:"midsize",bodyB:"bus40"}),null);
  assert.throws(()=>runOverChance({type:"bump",bodyA:"bus40",bodyB:"compact"}),/collision type/);
});

test("the die runs the small vehicle over on 3 to 6",()=>{
  assert.deepEqual([1,2,3,4,5,6].map(runOverRoll),[false,false,true,true,true,true]);
  assert.throws(()=>runOverRoll(0),/Run-over die/);
  assert.throws(()=>runOverRoll(7),/Run-over die/);
});

test("twice the damage is shared evenly over the vehicle's places",()=>{
  const places=["front","rear","left","right","top","underbody"];
  assert.deepEqual(runOverShares(9,places).map(share=>share.amount),[3,3,3,3,3,3]);
  // 2 x 10 = 20 over six places: two get one more.
  assert.deepEqual(runOverShares(10,places),[{place:"front",amount:4},{place:"rear",amount:4},{place:"left",amount:3},{place:"right",amount:3},{place:"top",amount:3},{place:"underbody",amount:3}]);
  // Fewer points than places: no empty shares.
  assert.deepEqual(runOverShares(1,places),[{place:"front",amount:1},{place:"rear",amount:1}]);
  assert.deepEqual(runOverShares(0,places),[]);
  assert.throws(()=>runOverShares(3,[]),/places/);
  assert.throws(()=>runOverShares(-1,places),/Collision damage/);
});

test("the plan says when a die will decide a run-over",()=>{
  const input={type:"head-on",speedA:30,speedB:20,weightA:11050,weightB:3000},result=collisionResult(input);
  const text=runOver=>collisionPlanText({nameA:"Coach",nameB:"Hatchback",selected:{type:"head-on",derived:[],differences:[]},result,sideA:"front",sideB:"front",finalSpeedA:30,finalSpeedB:0,runOver});
  assert.match(text({over:"B",hazard:3}),/One die decides whether Coach runs Hatchback over: on 3 to 6 Hatchback stops, takes twice its damage shared over the whole vehicle, and Coach drives over its counter with a D3 hazard added/);
  assert.match(text({over:"A",hazard:1}),/whether Hatchback runs Coach over/);
  assert.doesNotMatch(text(null),/One die decides/);
});

// A coach heading north with its counter's top-left corner at (1000, 1000): 50 px wide and 267 px long.
function coach() {
  const person=driver("Coach driver"),coachRecord=vehicle("Coach",person);
  Object.assign(coachRecord.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  coachRecord.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:30,max:30,metal:0,metalMax:0}]));
  game.actors.push(person,coachRecord);
  const counter=token(coachRecord,1000,1000,0);counter.height=8/3;
  return {record:coachRecord,counter};
}
function small(name,body,x,y,rotation) {
  const person=driver(`${name} driver`),record=vehicle(name,person);
  if(body)Object.assign(record.system.design,{body});
  game.actors.push(person,record);
  return {record,counter:token(record,x,y,rotation)};
}
const armor=record=>Object.fromEntries(Object.entries(record.system.armor).map(([place,value])=>[place,value.value]));

test("a car that rams the back half of a bus's side damages that half's armor",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),ram=small("Rammer",null,925,1150,90);
  await command("build",big.record);await command("build",ram.record);await command("start");
  ram.record.system.speed=40;
  const before=armor(big.record);
  assert.match(collisionPreview(ram.record,{tokenUuid:ram.counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"}).text,/Rammer's front against Coach's back left/);
  const report=await command("collision",ram.record,{tokenUuid:ram.counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^t-bone: 40 mph impact on facings front\/back left/);
  // A mid-size car against a bus is no run-over, so no die is reported.
  assert.doesNotMatch(report,/Run-over die/);
  const after=armor(big.record);
  assert.ok(after.leftBack<before.leftBack);
  await assert.rejects(command("collision",ram.record,{tokenUuid:ram.counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"}),/not a new collision/);
  for(const place of LONG_FACINGS.filter(place=>place!=="leftBack"))assert.equal(after[place],before[place],place);
});

test("a bus that meets a compact head-on runs it over on a 3: it stops, and twice its damage is shared out",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),runabout=small("Hatchback","compact",1000,900,180);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=30;runabout.record.system.speed=20;
  const before=armor(runabout.record),busBefore=armor(big.record);
  assert.match(collisionPreview(big.record,{tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"}).text,/One die decides whether Coach runs Hatchback over/);
  // The fixture's dice all show 3.
  const report=await command("collision",big.record,{tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^head-on: 50 mph impact on facings front\/front/);
  assert.match(report,/Run-over die 3: Hatchback is run over\. It stops and takes twice its damage/);
  assert.match(report,/Coach drives on over its counter with a D3 hazard added/);
  assert.match(report,/The counters are left as they are/);
  assert.equal(runabout.record.system.speed,0);
  // Every place of the small car was hit, not only its front.
  const after=armor(runabout.record);
  for(const place of ["front","rear","left","right","top","underbody"])assert.ok(after[place]<before[place]||before[place]===0,place);
  // The bus takes its one ordinary hit on the front.
  const busAfter=armor(big.record);
  for(const place of LONG_FACINGS.filter(place=>place!=="front"))assert.equal(busAfter[place],busBefore[place],place);
});

test("on a 1 or 2 the same collision is an ordinary one",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),runabout=small("Hatchback","compact",1000,900,180);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=30;runabout.record.system.speed=20;
  const Dice=globalThis.Roll;
  globalThis.Roll=class extends Dice{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=2;this.dice=[{results:[{result:2,active:true}]}];}return this;}};
  const before=armor(runabout.record);
  let report;
  try{report=await command("collision",big.record,{tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"});}
  finally{globalThis.Roll=Dice;}
  assert.match(report,/Run-over die 2: not run over; an ordinary collision/);
  assert.match(report,/Coach may finish this move, pushing/);
  const after=armor(runabout.record);
  // One hit on the front; what gets through may reach the rear, but never the sides, the top or the underbody.
  for(const place of ["left","right","top","underbody"])assert.equal(after[place],before[place],place);
  assert.notEqual(runabout.record.system.speed,20);
});

test("a sideswipe between a bus and a compact rolls no run-over die",async()=>{
  resetGameplay();canvas.scene=scene;
  // Side by side, both heading north: the compact's right edge on the coach's left edge, level with its front half.
  const big=coach(),runabout=small("Hatchback","compact",950,1010,0);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=40;runabout.record.system.speed=20;
  const report=await command("collision",big.record,{tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^sideswipe \(same direction\): .* on facings front left\/right/);
  assert.doesNotMatch(report,/Run-over die/);
});

// A wall drawn flush against the coach's left edge (x = 1000 px), from `top` to `bottom`.
function wallBeside(top,bottom) {
  const document=new RegionDocument();
  document.name="Wall";document.documentName="Region";document.uuid=`Scene.scene.Region.${document.id}`;
  Object.assign(document.source,{name:"Wall",shapes:[{type:"rectangle",x:980,y:top,width:20,height:bottom-top,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:40}}}});
  document.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(document.source,path,value);return document;};
  document.unsetFlag=async(scope,key)=>{delete document.source.flags?.[scope]?.[key];return document;};
  scene.regions.push(document);return document;
}
test("a bus that scrapes a wall with the back of its left side damages the back left armor",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),wall=wallBeside(1180,1260);
  await command("build",big.record);await command("start");
  big.record.system.speed=40;big.record.system.handling=6;
  const before=armor(big.record);
  const report=await command("obstacleCollision",big.record,{tokenUuid:big.counter.uuid,phase:phaseKey(saved),regionId:wall.id,type:"sideswipe",side:"left"});
  assert.match(report,/impact on the back left/);
  const after=armor(big.record);
  assert.ok(after.leftBack<before.leftBack);
  assert.equal(after.left,before.left);
});
test("the same scrape level with the front half damages the front left armor",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),wall=wallBeside(1010,1090);
  await command("build",big.record);await command("start");
  big.record.system.speed=40;big.record.system.handling=6;
  const before=armor(big.record);
  assert.match(await command("obstacleCollision",big.record,{tokenUuid:big.counter.uuid,phase:phaseKey(saved),regionId:wall.id,type:"sideswipe",side:"left"}),/impact on the front left;/);
  const after=armor(big.record);
  assert.ok(after.left<before.left);
  assert.equal(after.leftBack,before.leftBack);
});

test("a person on foot touching the back of a bus's left side is a hit on its back left place",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),walker=driver("Walker");
  walker.system.pedestrian={pace:"stationary"};walker.system.health={value:30,max:30};game.actors.push(walker);
  // A quarter-inch square against the coach's left edge, level with its back half and then its front half.
  const stand=y=>{const counter=token(walker,975,y,0);counter.width=0.25;counter.height=0.25;return counter;};
  const back=stand(1200);
  await command("build",big.record);await command("start");
  big.record.system.speed=20;
  const payload=target=>({tokenUuid:big.counter.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  assert.match(collisionPreview(big.record,payload(back)).text,/a pedestrian: sideswipe on the back left facing/);
  back.y=1050;
  assert.match(collisionPreview(big.record,payload(back)).text,/a pedestrian: sideswipe on the front left facing/);
  // The GM may name the back half outright.
  assert.match(collisionPreview(big.record,{...payload(back),sideA:"leftBack"}).text,/on the back left facing/);
});

test("a compact that drives head-on into a parked bus is not run over",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),runabout=small("Hatchback","compact",1000,900,180);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  runabout.record.system.speed=20;
  const payload={tokenUuid:runabout.counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"};
  assert.doesNotMatch(collisionPreview(runabout.record,payload).text,/One die decides/);
  assert.doesNotMatch(await command("collision",runabout.record,payload),/Run-over die/);
});

test("resolved from the small car's record, a moving bus still runs it over",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),runabout=small("Hatchback","compact",1000,900,180);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=30;runabout.record.system.speed=20;
  const report=await command("collision",runabout.record,{tokenUuid:runabout.counter.uuid,targetUuid:big.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/Run-over die 3: Hatchback is run over/);
  assert.match(report,/Coach drives on over its counter with a D3 hazard added/);
  assert.equal(runabout.record.system.speed,0);
});

test("no run-over die is rolled for a bus that is falling",async()=>{
  resetGameplay();canvas.scene=scene;
  const big=coach(),runabout=small("Hatchback","compact",1000,900,180);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=30;runabout.record.system.speed=20;
  // An unreadable fall record counts as in the air.
  big.record.system.turnState={...(big.record.system.turnState??{}),falling:{broken:true}};
  assert.doesNotMatch(collisionPreview(big.record,{tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"}).text,/One die decides/);
});

test("a bus touching the back of a compact at the same speed has no impact, so no run-over die",async()=>{
  resetGameplay();canvas.scene=scene;
  // The compact heads north just ahead of the coach's front.
  const big=coach(),runabout=small("Hatchback","compact",1000,900,0);
  await command("build",big.record);await command("build",runabout.record);await command("start");
  big.record.system.speed=20;runabout.record.system.speed=20;
  const payload={tokenUuid:big.counter.uuid,targetUuid:runabout.counter.uuid,type:"rear-end",sideA:"front",sideB:"rear"};
  const preview=collisionPreview(big.record,payload).text;
  assert.match(preview,/Impact 0 mph: no ram damage/);assert.doesNotMatch(preview,/One die decides/);
  assert.doesNotMatch(await command("collision",big.record,payload),/Run-over die/);
  assert.equal(runabout.record.system.speed,20);
});

for(const [speed,distance] of [[5,0.5],[20,1]])test("a bus drives over a stopped compact in phase 3 at "+distance+" inch without another impact (#186)",async()=>{
  resetGameplay();canvas.scene=scene;registerGameplay();
  const big=coach(),car=small("Clean Car","compact",700,500,180);
  Object.assign(big.counter,{x:700,y:600});
  await command("build",big.record);await command("build",car.record);await command("start");
  big.record.system.speed=30;car.record.system.speed=speed;
  big.record.system.handling=6;
  const pair={tokenUuid:big.counter.uuid,targetUuid:car.counter.uuid,type:"auto",sideA:"auto",sideB:"auto"};
  assert.match(await command("collision",big.record,pair),/Run-over die 3/);
  assert.equal(car.record.system.speed,0);assert.equal(big.record.system.speed,20);
  await command("skipMovement",big.record);await command("next");await command("next");
  assert.equal(saved.phase,3);
  // Isolate the contact as in the live retest, without generated debris.
  scene.regions.length=0;
  const before=armor(car.record);
  const move=()=>serialGM(()=>command("move",big.record,{tokenUuid:big.counter.uuid,kind:"straight",distance}));
  await move();await serialGM(()=>{});
  assert.equal(big.counter.y,600-100*distance);
  assert.equal(car.counter.y,500);
  await assert.rejects(command("collision",big.record,pair),/not a new collision/);
  if(distance===0.5){await move();await serialGM(()=>{});}
  assert.equal(big.counter.y,500);assert.deepEqual(armor(car.record),before);
  assert.equal(saved.collisionContacts.length,1);
  assert.deepEqual(saved.vehicleMeetings??[],[]);
});
