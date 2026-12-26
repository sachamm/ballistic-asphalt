// SPDX-License-Identifier: GPL-3.0-only
// A falling vehicle hits what its path and height meet, and nothing else (#37; Sacha's ruling of 2026-12-25). Heights
// follow Classic p. 16's fall table. Moves are pressed on the sheet by the vehicle's owner, as in the live game.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fallHeightFeet,jumpHeightFeet,heightMeetsRange,heightsMeet,splitTravel,vaultHeightFeet,vehicleMet} from "../module/rules/fall-contact.mjs";
import {fallImpactDue,fallStartRecord,landingLevel} from "../module/rules/falls.mjs";
import {airborneRemaining,flightAtSpeed,readAirborne} from "../module/rules/airborne.mjs";
import {airborneSummary} from "../module/sheets/airborne-status.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {fallProfile} from "../module/rules/jumping.mjs";
import {encounter,previewMove,movementPreviewFeedback,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,gmNotices,Collection,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
import {press} from "./support/sheet-press.mjs";

beforeEach(()=>{resetGameplay();scene.walls=new Collection();});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} is not ${expected}`);

test("a vehicle's height after each phase is the fall table's",()=>{
  // The table's 1/4, 1/2, 3/4 and 1 inch falls take 2, 3, 4 and 5 phases.
  [[0,15],[1,15],[2,11.25],[3,7.5],[4,3.75],[4.5,1.875],[5,0],[9,0]].forEach(([elapsed,feet])=>near(fallHeightFeet(1,elapsed),feet));
  for(let height=0.25;height<=100;height+=0.25) {
    const {phases}=fallProfile(height);let last=height*15;
    near(fallHeightFeet(height,0),last);near(fallHeightFeet(height,phases),0);assert.ok(fallHeightFeet(height,phases-0.5)>0,`${height} is still up just before it lands`);
    for(let elapsed=0;elapsed<=phases;elapsed+=0.5){const feet=fallHeightFeet(height,elapsed);assert.ok(feet<=last+1e-9);last=feet;}
  }
});

test("heights meet between the ground a counter stands on and its top",()=>{
  // Each mover is given a 3 ft height, so these check the geometry and not a body's height.
  const faller=feet=>({elevation:0,dropFeet:15,feet,height:3});
  // Same saved elevation: the other counter is on the ground below.
  assert.equal(heightsMeet(faller(3),{elevation:0},3),false);assert.equal(heightsMeet(faller(2.9),{elevation:0},3),true);assert.equal(heightsMeet(faller(4),{elevation:0},5),true);
  // Saved elevations: the vehicle fell from 30 ft to ground at 15 ft.
  const high={elevation:30,dropFeet:15,feet:6,height:3};
  assert.equal(heightsMeet(high,{elevation:15},3),false);assert.equal(heightsMeet(high,{elevation:20},3),true);assert.equal(heightsMeet(high,{elevation:24},3),false);
  // Both falling, and one on the ground passing under one that falls.
  assert.equal(heightsMeet(faller(9),{elevation:0,dropFeet:15,feet:10},3),true);assert.equal(heightsMeet({elevation:0,height:3},{elevation:0,dropFeet:15,feet:3},3),false);
  // With no height given, a mover is as tall as the lowest class of vehicle, 3.75 ft.
  assert.equal(heightsMeet({elevation:0},{elevation:0,dropFeet:15,feet:3},3),true);assert.equal(heightsMeet({elevation:0},{elevation:0,dropFeet:15,feet:3.75},3),false);
  // A Region's range; no saved top is unknown until the vehicle is down to its foot.
  assert.equal(heightMeetsRange(faller(9),{bottom:0,top:10}),true);assert.equal(heightMeetsRange(faller(10),{bottom:0,top:10}),false);
  assert.equal(heightMeetsRange(faller(2),{bottom:null,top:null}),null);
  // No saved bottom: nothing to measure the top from, so a 6 ft top is not "hit" from 15 ft up.
  assert.equal(heightMeetsRange(faller(15),{bottom:null,top:6}),null);assert.equal(heightMeetsRange(faller(0),{bottom:null,top:6}),true);assert.equal(heightMeetsRange(faller(0),{}),true);
  assert.equal(heightMeetsRange(high,{bottom:24,top:40}),false);assert.equal(heightMeetsRange(high,{bottom:15,top:22}),true);
});

test("a move over an edge is on the ground up to the drop and falling after it",()=>{
  const path=Array.from({length:21},(_,index)=>({x:0,y:-index/20,rotation:0})),edge={id:"e",height:1,a:{x:-2,y:-1},b:{x:2,y:-1},normal:{x:0,y:-1}};
  const input={path,support:{edges:[edge],family:"car",reversed:false,off:{}},stamp:0,allowance:1,distance:1,length:1,width:0.5};
  const split=splitTravel(input);near(split.ground.at(-1).y,-0.55);assert.deepEqual(split.air[0],split.ground.at(-1));near(split.air.at(-1).y,-1);
  assert.equal(split.fall.dropFeet,15);near(split.fall.feetAt(0),15);
  const below={pose:{x:0,y:-1.6,rotation:0},length:1,width:0.5};
  assert.equal(vehicleMet(split,{length:1,width:0.5},[below]),null);
  assert.equal(vehicleMet(splitTravel({...input,support:null}),{length:1,width:0.5},[below]),below);
  // Two edges of different heights are the GM's drop, so the move stays an ordinary one.
  assert.equal(splitTravel({...input,support:{...input.support,edges:[{...edge,b:{x:0,y:-1}},{...edge,id:"f",height:2,a:{x:0,y:-1}}]}}).air,null);
});

const CORNERS=["front-left","front-right","rear-left","rear-right"];
// A 1" by 0.5" car heading north at 50 mph, an inch a phase, centred at (0.25", 8.5").
async function rig({speed=50}={}) {
  const pilot=driver("Pilot"),car=vehicle("Faller",pilot);
  car.system.tires=CORNERS.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:20,max:20,missing:false,wheelLost:false}));
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  game.actors.push(pilot,car);const counter=token(car,0,800,0);canvas.scene=scene;Object.assign(car.system,{speed,handling:3});
  return {car,counter};
}
// Counters centred at the given inches, added before the encounter starts.
function walker(y,name="Walker"){const ped=driver(name);ped.system.pedestrian={pace:"stationary"};ped.system.health={value:60,max:60};game.actors.push(ped);const counter=token(ped,12.5,y*100-12.5,0);counter.width=counter.height=0.25;return {ped,counter,hurt:()=>60-ped.system.health.value};}
function parked(y,name="Parked"){const other=driver(`${name} driver`),car=vehicle(name,other);car.system.speed=0;game.actors.push(other,car);return {car,counter:token(car,0,y*100-50,0)};}
function region(name,y,height,terrain,elevation) {
  const area=new RegionDocument();area.name=name;area.documentName="Region";
  Object.assign(area.source,{name,shapes:[{type:"rectangle",x:-100,y:y*100,width:300,height:height*100,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],...(elevation?{elevation}:{}),flags:{"ballistic-asphalt":{terrain}}});
  area.uuid=`Scene.scene.Region.${area.id}`;area.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(area.source,path,value);return area;};
  area.unsetFlag=async(scope,key)=>{delete area.source.flags?.[scope]?.[key];return area;};
  scene.regions.push(area);return area;
}
const straight=(distance=1)=>({maneuver:"straight",distance});
const next=async car=>{await command("skipMovement",car).catch(()=>{});await command("next");};
// Starts a 1" fall in phase 1 and drives an inch a phase: after n moves the car is centred at 8.5 - n.
async function fall(car,moves,height=1) {
  await command("start");await command("fallStart",car,{height});const out=[];
  for(let count=0;count<moves;count++){if(count)await next(car);out.push(await press(car,"move",straight()));}
  return out;
}

test("people the fall clears are untouched, and one at its height is hit on the way down",async()=>{
  const {car,counter}=await rig(),cleared=walker(6.9,"Cleared"),hit=walker(4.6,"Hit");
  const moves=await fall(car,3);
  for(const move of moves){assert.equal(move.status,"complete",move.text);assert.doesNotMatch(move.text,/hits/);}
  assert.equal(cleared.hurt()+hit.hurt(),0);
  await next(car);const down=await press(car,"move",straight());
  assert.equal(down.status,"complete",down.text);assert.match(down.text,/Faller hits Hit: t-bone on the front at 50 mph.*D3 hazard/);
  assert.ok(hit.hurt()>0);assert.equal(cleared.hurt(),0);assert.equal(counter.y,400);assert.equal(car.system.speed,50);
  assert.equal(encounter().collisionContacts.length,1);
  // Staying over the same person is not a new collision, in the air or on landing.
  const once=hit.hurt();await next(car);await press(car,"move",straight());await next(car);await command("fallImpact",car);assert.equal(hit.hurt(),once);
});

test("a vehicle under the fall is cleared while it is higher, then blocks the move at its own height",async()=>{
  const {car,counter}=await rig();parked(6,"Cleared");const low=parked(3,"Low");
  const moves=await fall(car,4);for(const move of moves)assert.equal(move.status,"complete",move.text);
  await next(car);const blocked=await press(car,"move",straight());
  assert.equal(blocked.status,"failed");assert.match(blocked.text,/Movement contacts Low; resolve the collision instead/);assert.equal(counter.y,400);
  // The GM puts the counter at contact and resolves the collision.
  counter.y=350;
  const report=await command("collision",car,{targetUuid:low.counter.uuid,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  // Sacha's ruling: it goes on at the speed the collision left it and lands when and as it would have.
  const record=structuredClone(car.system.turnState.falling),speed=car.system.speed;
  assert.match(report,/50 mph impact/);assert.ok(speed<50);
  assert.match(report,new RegExp(`Faller is still falling: it ${speed?`goes on at ${speed} mph`:"comes straight down where it is"} and lands in turn 2, phase 1, as before, with the same landing damage\\.`));
  assert.doesNotMatch(report,/Low is still/);assert.deepEqual(car.system.turnState.falling,record);
  low.car.system.speed=0;await next(car);assert.match((await press(car,"move",straight(0.25))).text,/The fall is over; the GM must resolve the impact/);
  assert.match(await command("fallImpact",car),/1" fall impact, 1d6/);
});

test("a car on the ground passes under one falling, until that one is down to its height",async()=>{
  const {car}=await rig(),faller=parked(7.5,"Above"),{turn,phase}={turn:1,phase:1};
  await command("start");
  faller.car.system.turnState.falling=fallStartRecord({heightInches:1,speed:0,at:{turn,phase},id:"above"});
  assert.equal((await press(car,"move",straight(0.5))).status,"complete");
  faller.car.system.turnState.falling=fallStartRecord({heightInches:0.25,speed:0,at:{turn,phase},id:"above"});
  await next(car);await next(car);
  const met=await press(car,"move",straight());assert.equal(met.status,"failed");assert.match(met.text,/Movement contacts Above/);
  faller.car.system.turnState.falling={kind:"fall"};
  assert.match((await press(car,"move",straight())).text,/Above's saved fall record is unsupported/);
});

test("a wall is hit by its saved height and the game resolves the crash; one with no saved top is left to the GM",async()=>{
  const {car,counter}=await rig();region("Low wall",6.6,0.2,{kind:"fixedObstacle",dp:20},{bottom:0,top:6});region("Plain wall",5.8,0.2,{kind:"fixedObstacle",dp:20});
  const tower=region("Tower",5.2,0.1,{kind:"fixedObstacle",dp:20},{bottom:0,top:60}),past=walker(4.2,"Past");
  const [first,second,third,fourth]=await fall(car,4);
  assert.doesNotMatch(first.text,/wall|Tower/i);assert.doesNotMatch(second.text,/wall|Tower/i);
  assert.match(third.text,/Plain wall: the falling vehicle passes over it [\d.]+ ft up, and it has no height saved/);
  // The owner pressed the move (issue #22): the crash is resolved as on the ground, and the fall goes on.
  assert.match(third.text,/Tower: the falling vehicle hits it [\d.]+ ft above the ground below; Faller, Tower: met at 90 degrees to its face, head-on; the counter is placed where it met the obstacle/);
  assert.match(third.text,/Faller, head-on with Tower: 50 mph impact on the front .*Tower has 10 DP left; the vehicle stops\. Final speed 0 mph/);
  assert.match(third.text,/Faller is still falling: it comes straight down where it is and lands in turn/);
  assert.doesNotMatch(third.text,/collision tools|The GM positions the counter|The GM places the counter/);
  // Its front is on the tower's near face (y = 5.3 in.), and it stays there: stopped, it meets nothing farther on.
  assert.ok(Math.abs(counter.y-530)<=1,String(counter.y));assert.equal(car.system.speed,0);
  assert.equal(tower.source.flags["ballistic-asphalt"].terrain.dp,10);
  assert.doesNotMatch(fourth.text,/Tower|Past/);assert.equal(past.hurt(),0);assert.ok(car.system.turnState.falling);
});

test("a falling vehicle that breaks what it hits ends its move there and goes on slower",async()=>{
  const {car,counter}=await rig(),post=region("Post",7.3,0.1,{kind:"fixedObstacle",dp:2},{bottom:0,top:60});
  const [first]=await fall(car,1);
  assert.match(first.text,/Post: the falling vehicle hits it [\d.]+ ft above the ground below/);
  assert.match(first.text,/Post is destroyed and its fixed-obstacle tag is removed/);
  assert.equal(post.source.flags["ballistic-asphalt"].terrain,undefined);
  assert.ok(Math.abs(counter.y-740)<=1,String(counter.y));assert.ok(car.system.speed>0&&car.system.speed<50);
});

test("a falling vehicle that scrapes a wall that holds is turned along it and slides on",async()=>{
  const {car,counter}=await rig();counter.rotation=70;
  region("Side wall",7.9,0.1,{kind:"fixedObstacle",dp:30},{bottom:0,top:60});
  const [first]=await fall(car,1);
  assert.match(first.text,/Faller, Side wall: met at 20 degrees to its face, a scrape/);
  assert.match(first.text,/Faller is turned along Side wall and slides [\d.]+ in\. along it/);
  assert.equal(counter.rotation,90);assert.equal(car.system.speed,50);
});

test("an airborne breakthrough stops at the surviving divider without a second impact",async()=>{
  const {car,counter}=await rig({speed:60});
  const divider=region("Divider",3.5,4,{kind:"fixedObstacle",wall:"heavy",dp:2},{bottom:0,top:60});
  Object.assign(divider.source.shapes[0],{x:15,width:20});
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid});
  const move=await press(car,"move",straight());
  assert.equal(move.text.match(/head-on with Divider/g)?.length,1);
  assert.equal(counter.y,725,move.text);
  assert.equal(divider.source.flags["ballistic-asphalt"].terrain.breaches.length,1);
});

test("a jumping car that breaks through a high arena wall continues its flight",async()=>{
  const {car,counter}=await rig({speed:60}),wall=region("High wall",7.5,0.1,{kind:"fixedObstacle",wall:"heavy",dp:2},{bottom:0,top:60});
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid});
  const move=await press(car,"move",straight());
  assert.match(move.text,/breaks through/);
  assert.match(move.text,/continues .* through the opening/);
  assert.ok(counter.y<760);
  assert.ok(car.system.speed>0&&car.system.speed<60);
  assert.equal(wall.source.flags["ballistic-asphalt"].terrain.breaches[0].width,50);
});

test("a jumping vehicle that hits a wall at its height has the crash resolved and stays in flight",async()=>{
  const {car,counter}=await rig({speed:60}),wall=region("High wall",7.5,0.1,{kind:"fixedObstacle",dp:40},{bottom:0,top:60});
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid});
  const move=await press(car,"move",straight());
  assert.match(move.text,/High wall: the jumping vehicle hits it [\d.]+ ft above the ground below; Faller, High wall: met at 90 degrees to its face, head-on/);
  assert.match(move.text,/Faller, head-on with High wall: 60 mph impact on the front .*the vehicle stops\. Final speed 0 mph/);
  assert.match(move.text,/Faller is still in flight: it comes straight down where it is; the GM resolves the landing/);
  assert.doesNotMatch(move.text,/collision tools/);
  assert.ok(Math.abs(counter.y-760)<=1,String(counter.y));assert.ok(wall.source.flags["ballistic-asphalt"].terrain.dp<40);
});

test("a vaulting vehicle that scrapes a wall is not turned along it: the crash is resolved and the move ends there",async()=>{
  const crash={kind:"vault",total:15,distance:"1d6",remaining:4,tireDamage:"0",occupantDamage:0,firePenalty:null,direction:1,travelHeading:70,notBefore:0};
  const {car,counter}=await rig({speed:50});counter.rotation=70;
  region("Side wall",7.9,0.1,{kind:"fixedObstacle",dp:30},{bottom:0,top:60});
  await command("start");car.system.turnState.crash=structuredClone(crash);
  const report=await command("crash",car,{tokenUuid:counter.uuid});
  assert.match(report,/Side wall: the vaulting vehicle hits it [\d.]+ ft above the ground below; Faller, Side wall: met at 20 degrees to its face, a scrape/);
  assert.match(report,/Faller, sideswipe with Side wall/);assert.doesNotMatch(report,/is turned along|collision tools/);
  assert.match(report,/Faller is tumbling out of control, so it is not turned along Side wall: its move ends there/);
  assert.equal(counter.rotation,70);
});

const debris=()=>region("Scrap",-50,100,{kind:"debris"});
const tires=car=>car.system.tires.map(tire=>tire.value);
test("the ground does nothing to a falling vehicle, at phase ends either, and is a fresh contact when it lands",async()=>{
  const {car}=await rig();debris();const under=walker(3.5,"Under");region("Pond",-50,100,{kind:"water",depthFeet:1});
  const moves=await fall(car,3);for(const move of moves){assert.equal(move.status,"complete",move.text);assert.doesNotMatch(move.text,/Scrap|Pond/);}
  assert.deepEqual(tires(car),[20,20,20,20]);assert.equal(car.system.speed,50);
  await next(car);await next(car);await next(car);
  const landed=await command("fallImpact",car);
  assert.match(landed,/1" fall impact/);assert.match(landed,/Scrap \(debris\): tire 1 /);assert.match(landed,/Pond \(water\)/);assert.equal(car.system.turnState.falling,null);assert.equal(under.hurt(),0);
});

test("landing on someone hits them, and landing on a vehicle is the GM's to resolve",async()=>{
  // It never moves in the last phases, so it comes straight down on both.
  const {car,counter}=await rig(),under=walker(5.5,"Under");parked(6.2,"Below");
  await fall(car,3);await next(car);await next(car);await next(car);assert.equal(under.hurt(),0);assert.equal(counter.y,500);
  const landed=await command("fallImpact",car);
  assert.match(landed,/Faller comes down on Below; the GM resolves it with the collision control/);assert.match(landed,/Faller hits Under: t-bone on the front at 50 mph/);
  const once=under.hurt();assert.ok(once>0);await assert.rejects(command("fallImpact",car),/No fall is recorded/);assert.equal(under.hurt(),once);
});

test("driving over an edge clears what stands just below it, and the drop is still recorded",async()=>{
  const {car,counter}=await rig();parked(6.7,"Below");const below=walker(6.9,"Under");
  const source={_id:"w1",c:[-100,750,200,750],dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:4}}};
  scene.walls.push({id:"w1",toObject:()=>structuredClone(source)});await command("start");
  globalThis.PIXI={Graphics:class{lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){}}};canvas.controls={addChild(){}};
  await previewMove(car,{tokenUuid:counter.uuid,kind:"straight",distance:1,phase:phaseKey(encounter())},gm);assert.deepEqual([...movementPreviewFeedback(car.uuid).pedestrians],[]);
  const move=await press(car,"move",straight());
  assert.equal(move.status,"complete",move.text);assert.match(move.text,/went over the edge front end first/);assert.ok(car.system.turnState.falling);assert.equal(below.hurt(),0);
});

test("someone in cover on the way down is left to the GM",async()=>{
  const {car}=await rig(),hidden=walker(4.6,"Hidden");hidden.ped.system.pedestrian.cover="safe";
  const moves=await fall(car,4);assert.match(moves[3].text,/Hidden: the path crosses a pedestrian in cover; not applied/);assert.equal(hidden.hurt(),0);
});

test("a jump follows the arc of its ramp: it clears what is under its middle and hits what it comes down on",async()=>{
  // 50 mph from a 30 degree ramp: 3 inches, 5.8 ft up after one inch and after two. A cycle (3.75 ft tall, half an
  // inch long) under the middle is cleared: the car is at least 4.9 ft up while over it.
  const {car,counter}=await rig();const crossed=parked(7,"Crossed");crossed.car.system.design.body="cycleMedium";Object.assign(crossed.counter,{height:0.5,y:675});const person=walker(5.6,"Walker");
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  const first=await press(car,"move",straight());assert.equal(first.status,"complete",first.text);
  await next(car);const second=await press(car,"move",straight());assert.equal(second.status,"complete",second.text);
  for(const move of [first,second])assert.doesNotMatch(move.text,/hits|crosses|contacts/);
  assert.equal(person.hurt(),0);
  await next(car);
  // The preview names who the move will hit, as on the ground.
  globalThis.PIXI={Graphics:class{lineStyle(){}beginFill(){}drawPolygon(){}endFill(){}destroy(){}}};canvas.controls={addChild(){}};
  await previewMove(car,{tokenUuid:counter.uuid,kind:"straight",distance:1,phase:phaseKey(encounter())},gm);assert.deepEqual([...movementPreviewFeedback(car.uuid).pedestrians],["Walker"]);
  const third=await press(car,"move",straight());
  assert.match(third.text,/Faller hits Walker: t-bone on the front at 50 mph/);assert.ok(person.hurt()>0);
});

test("a jump a hit in the air has changed has no known height: what it crosses is named for the GM once",async()=>{
  const {car,counter}=await rig();parked(6.6,"Crossed");const person=walker(5.6,"Walker");
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  car.system.turnState.airborne={...car.system.turnState.airborne,reach:3,reachSpeed:50};
  const first=await press(car,"move",straight());assert.equal(first.status,"complete",first.text);
  assert.match(first.text,/the jump crosses Crossed\. No height is known for it here, so the GM decides what is hit/);
  // Still over the same car: it is not named again.
  await next(car);const second=await press(car,"move",straight());assert.doesNotMatch(second.text,/crosses/);
  await next(car);const third=await press(car,"move",straight());assert.match(third.text,/the jump crosses Walker\./);assert.equal(person.hurt(),0);
});

test("after a hit in the air a jump covers ground in proportion to its new speed, and a stopped one comes down where it is",async()=>{
  const flight={kind:"jump",angle:30,speed:60,feet:60,inches:4,flownInches:1,takeoff:{turn:1,phase:1},id:"f"};
  assert.equal(flightAtSpeed(flight,60),flight);assert.equal(flightAtSpeed(flight,-60),flight);
  const slowed=flightAtSpeed(flight,30);assert.deepEqual([slowed.reach,slowed.reachSpeed,airborneRemaining(slowed)],[2.5,30,1.5]);
  // Counted once: the same speed again changes nothing, and a second hit scales what is left.
  assert.equal(flightAtSpeed(slowed,30),slowed);assert.equal(airborneRemaining(flightAtSpeed(slowed,10)),0.5);
  assert.equal(airborneRemaining(flightAtSpeed(flight,0)),0);assert.deepEqual(readAirborne(slowed),slowed);
  for(const bad of [{reach:2},{reachSpeed:30},{reach:0.5,reachSpeed:30},{reach:2.5,reachSpeed:-1}])assert.throws(()=>readAirborne({...flight,...bad}),/unsupported/);
  assert.match(airborneSummary(flight,30),/1 of 2\.5 inches flown \(changed by a hit in the air\), 1\.5" remain/);assert.match(airborneSummary(flight),/1 of 4 inches flown, 3" remain/);

  const {car,counter}=await rig({speed:60});const other=parked(6.5,"Parked");
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  await press(car,"move",straight());counter.y=700;
  const report=await command("collision",car,{targetUuid:other.counter.uuid,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"}),speed=car.system.speed;
  assert.ok(speed<60);const left=Math.round(3*speed/60*1e6)/1e6;
  assert.match(report,speed?new RegExp(`Faller is still in flight: it goes on at ${speed} mph, with ${left}" of its jump left, in proportion to its speed`):/Faller is still in flight: it comes straight down where it is; the GM resolves the landing/);
  // Stopped, it comes down where it is.
  other.car.system.speed=0;car.system.speed=0;
  const landed=await command("jumpLanding",car,{slope:"level",flight:car.system.turnState.airborne.id});
  assert.match(landed,/landing hazard/);assert.equal(car.system.turnState.airborne??null,null);
});
test("the move after a hit in the air saves the jump's new length and stops at it",async()=>{
  const {car,counter}=await rig({speed:60});await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid});
  await press(car,"move",straight());
  // A collision left it at half its takeoff speed: half of the 3" it had left remain.
  car.system.speed=30;
  let moved;for(let tries=0;tries<6;tries++){moved=await press(car,"move",straight(0.5));if(moved.status==="complete")break;await next(car);}
  assert.equal(moved.status,"complete",moved.text);assert.match(moved.text,/in flight, 1\.5\/2\.5 inches flown/);
  const flight=car.system.turnState.airborne;assert.deepEqual([flight.reach,flight.reachSpeed,flight.flownInches],[2.5,30,1.5]);
  let last;for(let tries=0;tries<12&&car.system.turnState.airborne.flownInches<2.5;tries++){last=await press(car,"move",straight(0.5));await next(car);}
  assert.match(last.text,/jump distance complete; the GM resolves the landing/);
  assert.match((await press(car,"move",straight(0.5))).text,/The jump distance is complete/);
});
test("settling a jump's new length after a hit in the air saves its arc with it",async()=>{
  const {settleFlightReach}=await import("../module/services/jumping.mjs");
  const {car,counter}=await rig({speed:60});await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid});
  await press(car,"move",straight());car.system.speed=30;
  await settleFlightReach(car);
  // Hit 1" into a 4" jump: the 3" left become 1.5", and the arc goes on from where it was.
  const flight=car.system.turnState.airborne;assert.deepEqual([flight.reach,flight.reachSpeed,flight.reachFrom,flight.reachArc],[2.5,30,1,1]);
  assert.notEqual(jumpHeightFeet(readAirborne(flight),1.5),null);
});

test("a vault rises and falls along a 45 degree arc: it clears a person in mid-vault and hits one near its start",async()=>{
  [[2,0,0],[2,1,7.5],[2,2,0],[6,3,22.5],[1,0.5,3.75]].forEach(([inches,flown,feet])=>near(vaultHeightFeet(inches,flown),feet));
  const crash={kind:"vault",total:15,distance:"1d6",remaining:4,tireDamage:"0",occupantDamage:0,firePenalty:null,direction:1,travelHeading:0,notBefore:0};
  const {car,counter}=await rig({speed:50}),low=walker(7.8,"Low"),cleared=walker(6.5,"Cleared");
  await command("start");car.system.turnState.crash=structuredClone(crash);
  const first=await command("crash",car,{tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  assert.match(first,/Faller hits Low: t-bone on the front at 50 mph/);assert.doesNotMatch(first,/D3 hazard/);assert.ok(low.hurt()>0);
  await next(car);const second=await command("crash",car,{tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  assert.doesNotMatch(second,/Cleared/);assert.equal(cleared.hurt(),0);
  // One saved before its inches were kept has no arc: what it crosses is named for the GM.
  resetGameplay();scene.walls=new Collection();const old=await rig({speed:50}),person=walker(7.5,"Crossed");
  await command("start");old.car.system.turnState.crash={...structuredClone(crash),started:true};
  assert.match(await command("crash",old.car,{tokenUuid:old.counter.uuid}),/the vault crosses Crossed\. No height is known for it here/);assert.equal(person.hurt(),0);
});

const edge=(c,height=1)=>{const source={_id:"w1",c,dir:2,levels:[],move:0,sight:0,light:0,sound:0,flags:{"ballistic-asphalt":{edge:height}}};scene.walls.push({id:"w1",toObject:()=>structuredClone(source)});};
test("landing with the rear still over the edge: it stays put, and that edge is ignored until it has driven clear",async()=>{
  // 10 mph moves an inch only in phase 1 of the turn, so the 1/4" fall ends with the car across the edge.
  const {car,counter}=await rig({speed:10});edge([-100,750,200,750],0.25);await command("start");
  const over=await press(car,"move",straight(0.75));assert.match(over.text,/went over the edge front end first/);assert.equal(counter.y,725);
  while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  const landed=await command("fallImpact",car);
  assert.match(landed,/part of it is still over the edge it fell from \(Wall w1\)\. It stays where it landed, and that edge is ignored until it has driven clear of it/);
  assert.deepEqual(car.system.turnState.edgesBehind,["w1"]);assert.equal(counter.y,725);
  while(saved.phase!==1)await next(car);
  car.system.speed=10;const on=await press(car,"move",straight());
  assert.equal(on.status,"complete",on.text);assert.doesNotMatch(on.text,/went over/);assert.match(on.text,/clear of the edge it fell from \(Wall w1\), which counts again from now/);
  assert.equal(car.system.turnState.falling??null,null);assert.equal(car.system.turnState.edgesBehind,null);
});
test("a landing clear of its edge records nothing, and without this ruling's record the rear would drop again",async()=>{
  const {car}=await rig({speed:50});edge([-100,750,200,750],1);await fallOver(car);
  assert.doesNotMatch(await command("fallImpact",car),/still over the edge/);assert.equal(car.system.turnState.edgesBehind,undefined);
});
async function fallOver(car){await command("start");await press(car,"move",straight());while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt)){await press(car,"move",straight());await next(car);}}

test("a sideways stop under way at the drop is left as it is, and the GM is told what to do",async()=>{
  const {car}=await rig();edge([-100,750,200,750],4);await command("start");
  car.system.turnState.special={kind:"tStop",direction:1,initialSpeed:50,lost:0,difficulty:5,notBefore:0,travelHeading:0};
  const move=await press(car,"continueSpecial");
  const special=structuredClone(car.system.turnState.special);
  assert.match(move.text,/went over the edge/);
  assert.ok(special);assert.match(move.text,/its sideways stop is not finished and does nothing more while it falls: the GM waives the movement it cannot make, and decides how the maneuver ends once the vehicle has landed/);
  await next(car);
  const refused=await press(car,"continueSpecial");
  assert.match(refused.text,/A falling vehicle cannot continue a special maneuver until it lands; the GM waives its movement now and decides how the maneuver ends after the landing\./);
  assert.deepEqual(car.system.turnState.special,special);
});

test("a vehicle slowed in the air can have its impact resolved from its landing phase",()=>{
  // 30 mph, a 1/2" fall begun in phase 1: it lands in phase 4 and, at 30 mph, next moves in phase 5.
  const record=fallStartRecord({heightInches:0.5,speed:30,at:{turn:1,phase:1},id:"slowed"});
  assert.ok(phaseStamp(record.landing)<phaseStamp(record.impactAt));
  assert.equal(fallImpactDue(record,record.landing),false);assert.equal(fallImpactDue(record,record.landing,30),false);
  assert.equal(fallImpactDue(record,record.landing,20),true);assert.equal(fallImpactDue(record,record.departure,20),false);
  assert.equal(fallImpactDue(record,record.impactAt),true);
});

test("a person hit just past the edge is hit in the air: the road left behind adds nothing to the hazard",async()=>{
  const {car}=await rig(),person=walker(7.1,"Below");edge([-100,750,200,750],0.25);await command("start");
  car.system.conditions={...(car.system.conditions??{}),surface:"gravel"};car.system.handling=0;
  const over=await press(car,"move",straight(1));
  // D3 from handling 0, with nothing added for the gravel it has left.
  assert.match(over.text,/Faller hits Below.*D3 hazard.*handling -3;/);assert.ok(person.hurt()>0);
});

test("reversing alone does not bring the impact forward",()=>{
  const record=fallStartRecord({heightInches:0.5,speed:30,at:{turn:1,phase:1},id:"reverse"});
  assert.equal(fallImpactDue(record,record.landing,-30),false);assert.equal(fallImpactDue(record,record.landing,-20),true);
});

test("the collision controls reach a wall a falling vehicle passes on the way down",async()=>{
  const {collisionRegionSources,terrainRegionSources}=await import("../module/services/terrain-regions.mjs");
  const {car,counter}=await rig();region("Below",6,0.2,{kind:"fixedObstacle",dp:20},{bottom:15,top:25});region("Far below",5,0.2,{kind:"fixedObstacle",dp:20},{bottom:0,top:10});
  counter.elevation=30;const names=list=>list.map(source=>source.name);
  assert.deepEqual(names(terrainRegionSources(scene,counter)),[]);assert.deepEqual(names(collisionRegionSources(scene,counter)),[]);
  // A 1" fall from 30 ft ends on ground at 15 ft: the wall from 15 to 25 ft is passed, the one under that ground is not.
  car.system.turnState.falling=fallStartRecord({heightInches:1,speed:50,at:{turn:1,phase:1},id:"past"});
  assert.deepEqual(names(collisionRegionSources(scene,counter)),["Below"]);assert.deepEqual(names(terrainRegionSources(scene,counter)),[]);
});

test("coming straight down onto a wall is reported at the landing, since no move swept it",async()=>{
  // As above, it does not move in its last phases: the low wall under where it stops is met only on the way down.
  // The counter is saved 30 ft up and falls 15 ft to ground at 15 ft: the wall from 17 to 20 ft is above that ground.
  const {car,counter}=await rig();counter.elevation=30;region("Under wall",5.3,0.3,{kind:"fixedObstacle",dp:20},{bottom:17,top:20});region("Deep wall",5.7,0.2,{kind:"fixedObstacle",dp:20},{bottom:0,top:10});
  const moves=await fall(car,3);for(const move of moves)assert.doesNotMatch(move.text,/Under wall/);
  await next(car);await next(car);await next(car);assert.equal(counter.y,500);
  const landed=await command("fallImpact",car);
  assert.match(landed,/Faller, Under wall: the vehicle came down onto it\. It is not at the elevation the counter landed at, so the collision controls do not offer it/);
  assert.doesNotMatch(landed,/Deep wall/);
});

// Sacha's ruling of 2026-12-25 (#37): the landing lowers the counter's saved elevation by the fall's height.
test("the landing lowers the counter to the ground it fell to, and what is there is read at that height",async()=>{
  const {terrainRegionSources}=await import("../module/services/terrain-regions.mjs");
  // Saved 30 ft up, falling 15 ft. A wall standing on the ground it lands on (15 to 22 ft) is under where it stops.
  const {car,counter}=await rig();counter.elevation=30;region("Ground wall",5.3,0.3,{kind:"fixedObstacle",dp:20},{bottom:15,top:22});
  await fall(car,3);await next(car);await next(car);await next(car);
  const id=car.system.turnState.falling.id,names=()=>terrainRegionSources(scene,counter).map(source=>source.name);
  assert.deepEqual(names(),[]);
  const landed=await command("fallImpact",car);
  assert.equal(counter.elevation,15);assert.deepEqual(counter.flags["ballistic-asphalt"].landedFall,{id,feet:15});assert.equal(car.system.turnState.falling,null);
  assert.match(landed,/its counter is lowered from 30 ft to 15 ft elevation, the ground it fell to/);
  assert.doesNotMatch(landed,/still saved at|not at the elevation the counter landed at/);
  // The wall is now at the counter's own elevation: the collision controls offer it.
  assert.deepEqual(names(),["Ground wall"]);
});

test("a landing does not lower the counter below the lowest floor of the scene",async()=>{
  // No elevations saved: the counter is on the scene's floor, where the ground below the drop already is.
  const flat=await rig();await fall(flat.car,1);while(phaseStamp(saved)<phaseStamp(flat.car.system.turnState.falling.impactAt))await next(flat.car);
  const landed=await command("fallImpact",flat.car);
  assert.equal(flat.counter.elevation,0);assert.equal(flat.counter.flags?.["ballistic-asphalt"]?.landedFall,undefined);assert.doesNotMatch(landed,/lowered|elevation/);
});

test("a landing that would pass the scene's lowest floor stops there and tells the GM",async()=>{
  // Saved 10 ft up in a scene whose floor is 0, falling 15 ft.
  const {car,counter}=await rig();counter.elevation=10;
  await fall(car,1);while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  const landed=await command("fallImpact",car);
  assert.equal(counter.elevation,0);assert.equal(counter.flags["ballistic-asphalt"].landedFall.feet,10);
  assert.match(landed,/its counter is lowered from 10 ft to 0 ft elevation, the lowest floor of the scene; the fall ends 5 ft lower, so if the ground there is below that floor the GM sets the counter's elevation/);
});

test("a counter already below the scene's floor is lowered as far as it fell",async()=>{
  const {car,counter}=await rig();counter.elevation=-5;
  await fall(car,1);while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  assert.match(await command("fallImpact",car),/its counter is lowered from -5 ft to -20 ft elevation, the ground it fell to\./);assert.equal(counter.elevation,-20);
});

test("the highest floor at or below the landing wins, keeping a tied current level",()=>{
  const floors=new Map([["deck",30],["a",10],["bottom",-15],["b",10]]);
  assert.equal(landingLevel(floors,30,"a"),"deck");
  assert.equal(landingLevel(floors,15,"deck"),"a");
  assert.equal(landingLevel(floors,15,"b"),"b");
  assert.equal(landingLevel(floors,-5,"b"),"bottom");
  assert.equal(landingLevel(floors,-20,"b"),"b");
  assert.equal(landingLevel(new Map(),0,null),null);
});

test("a fall from Deck changes elevation and scene level in one update (#186 part 6)",async()=>{
  const {car,counter}=await rig();scene.levels.set("upperLevel000000",{elevation:{bottom:30}});counter.level="upperLevel000000";counter.elevation=30;
  await fall(car,1);while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  const patches=[],update=counter.update.bind(counter);
  counter.update=async data=>{if("elevation" in data||"level" in data)patches.push(data);return update(data);};
  const landed=await command("fallImpact",car);
  assert.deepEqual([counter.elevation,counter.level],[15,"defaultLevel0000"]);
  assert.deepEqual(patches.map(p=>[p.elevation,p.level,p["flags.ballistic-asphalt.landedFall"].feet]),[[15,"defaultLevel0000",15]]);
  assert.match(landed,/its counter is lowered from 30 ft to 15 ft elevation, the ground it fell to, on level defaultLevel0000/);
});

test("a stripped level change restores the old elevation and removes the mark before retry",async()=>{
  const {car,counter}=await rig();scene.levels.set("deck",{elevation:{bottom:30}});counter.level="deck";counter.elevation=30;
  await fall(car,1);while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  const update=counter.update.bind(counter);
  counter.update=({level,...rest})=>update(rest);
  await assert.rejects(command("fallImpact",car),/landing was not applied/);
  assert.deepEqual([counter.elevation,counter.level,counter.flags["ballistic-asphalt"].landedFall],[30,"deck",null]);
  const queued=saved.pending.length;counter.update=update;
  await command("fallImpact",car);
  assert.deepEqual([counter.elevation,counter.level,saved.pending.length],[15,"defaultLevel0000",queued]);
});

test("a landing whose counter cannot be lowered is not applied, and a repeat lowers it once",async()=>{
  const {car,counter}=await rig();counter.elevation=30;
  scene.levels.set("deck",{elevation:{bottom:30}});counter.level="deck";
  await fall(car,1);while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  const gm=gmNotices(),move=counter.update;
  counter.update=async data=>{if("elevation" in data)throw new Error("token lost");return move.call(counter,data);};
  await assert.rejects(command("fallImpact",car),/counter's elevation was not lowered to the ground it fell to, so the landing was not applied and the fall stays recorded.*the GM has the reason/);
  assert.ok(gm.some(text=>text.includes("token lost")));assert.equal(counter.elevation,30);assert.notEqual(car.system.turnState.falling,null);
  counter.update=move;const queued=saved.pending.length;

  // Now the counter lowers but the fall record's removal is lost: the counter goes back up with the fall recorded.
  const write=car.update.bind(car);
  car.update=async data=>"system.turnState.falling" in data?car:write(data);
  await assert.rejects(command("fallImpact",car),/record could not be removed/);
  assert.equal(counter.level,"deck");
  assert.equal(counter.elevation,30);assert.equal(counter.flags?.["ballistic-asphalt"]?.landedFall??null,null);assert.notEqual(car.system.turnState.falling,null);

  // It cannot be put back either: it stays lowered and marked, and the repeat does not lower it again.
  let writes=0;counter.update=async data=>{if(writes++)throw new Error("token lost again");return move.call(counter,data);};
  await assert.rejects(command("fallImpact",car),/record could not be removed.*The counter stays lowered to 15 ft elevation although the landing was not applied; resolving the impact again does not lower it twice/);
  assert.equal(counter.elevation,15);
  car.update=write;counter.update=move;
  const landed=await command("fallImpact",car);
  assert.equal(counter.level,"defaultLevel0000");
  assert.equal(counter.elevation,15);assert.equal(car.system.turnState.falling,null);assert.equal(saved.pending.length,queued);
  assert.doesNotMatch(landed,/is lowered from/);
});

test("the collision controls reach a raised wall a jump or a vault can rise to, and the preview names who a jump will hit",async()=>{
  const {collisionRegionSources}=await import("../module/services/terrain-regions.mjs");
  const {car,counter}=await rig();region("Raised",6,0.2,{kind:"fixedObstacle",dp:20},{bottom:5,top:10});region("High",5,0.2,{kind:"fixedObstacle",dp:20},{bottom:40,top:50});
  const names=()=>collisionRegionSources(scene,counter).map(source=>source.name);
  assert.deepEqual(names(),[]);
  const person=walker(5.6,"Walker");
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  // A 3" jump from 30 degrees peaks 6.5 ft up, and the vehicle is 5.6 ft high.
  assert.deepEqual(names(),["Raised"]);
  car.system.turnState.airborne=null;car.system.turnState.crash={kind:"vault",started:true,inches:2,remaining:1};
  assert.deepEqual(names(),["Raised"]);car.system.turnState.crash=null;assert.deepEqual(names(),[]);
  // Falling on its side it is as high as its counter is wide (7.5 ft), not as its body (5.6 ft).
  counter.elevation=30;region("Side high",4,0.2,{kind:"fixedObstacle",dp:20},{bottom:36,top:40});
  car.system.turnState.falling=fallStartRecord({heightInches:1,speed:50,at:{turn:1,phase:1},id:"side"});
  assert.deepEqual(names(),[]);car.system.turnState.rolledTo={side:"left side"};assert.deepEqual(names(),["Side high"]);
  car.system.turnState.rolledTo=null;car.system.turnState.falling=null;counter.elevation=0;
  assert.equal(person.hurt(),0);
});

test("a special maneuver stage carried out in a jump flight passes over people on the ground",async()=>{
  const {car,counter}=await rig();const person=walker(7.4,"Under");
  await command("start");await command("jumpTakeoff",car,{angle:30,tokenUuid:counter.uuid,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto"});
  car.system.turnState.special={kind:"tStop",direction:1,initialSpeed:50,lost:0,difficulty:5,notBefore:0,travelHeading:0};
  const stage=await press(car,"continueSpecial");
  assert.equal(stage.status,"complete",stage.text);assert.doesNotMatch(stage.text,/hits Under/);assert.match(stage.text,/the jump crosses Under\. No height is known for it here/);
  assert.equal(person.hurt(),0);
});

test("coming straight down past someone on a ledge hits them, though they are above the ground it lands on",async()=>{
  // Saved 30 ft up, falling 15 ft; the person stands at 20 ft, 5 ft above the landing ground.
  // It moves over them once, still high above, and the GM waives the rest of its movement before it lands.
  const {car,counter}=await rig({speed:30});counter.elevation=30;const ledge=walker(7.5,"Ledge");ledge.counter.elevation=20;
  const [over]=await fall(car,1);assert.doesNotMatch(over.text,/hits/);assert.equal(counter.y,700);
  while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  assert.equal(ledge.hurt(),0);
  assert.match(await command("fallImpact",car),/Faller hits Ledge/);assert.ok(ledge.hurt()>0);
});

test("the landing checks only the descent since the last move: someone it was already below is not hit",async()=>{
  // Saved 30 ft up, falling 15 ft and moving every phase: it reaches its last spot 3.75 ft above the ground, its
  // roof (5.6 ft more) always below someone standing at 28 ft.
  const {car,counter}=await rig();counter.elevation=30;const high=walker(4.5,"High");high.counter.elevation=28;
  await fall(car,5);assert.equal(counter.y,300);assert.equal(high.hurt(),0);
  while(phaseStamp(saved)<phaseStamp(car.system.turnState.falling.impactAt))await next(car);
  assert.doesNotMatch(await command("fallImpact",car),/hits High/);assert.equal(high.hurt(),0);
});

test("a tag height without native elevations clears a low barrier and hits a taller object",async()=>{
  const {car}=await rig();
  region("Low",7.6,0.1,{kind:"crashBarrier",heightFeet:2});
  const post=region("High",7.3,0.1,{kind:"fixedObstacle",dp:20,heightFeet:60});
  const [first]=await fall(car,1);
  assert.doesNotMatch(first.text,/Low|no height saved/);
  assert.match(first.text,/High: the falling vehicle hits it/);
  assert.deepEqual(post.source.flags["ballistic-asphalt"].terrain,{kind:"fixedObstacle",dp:10,heightFeet:60});
});
