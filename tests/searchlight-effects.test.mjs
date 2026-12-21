// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 59 searchlight effects on area sweeps, tripods, melee and a
// blinded driver's maneuvers, through the real commands.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {blindedManeuverDifficulty,SEARCHLIGHT_BLINDED_MANEUVER} from "../module/rules/searchlights.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const visibilityOf=report=>Number(/"visibility":(-?\d+)/.exec(report)[1]);

test("a blinded driver's maneuvers are at +D3; straight movement is not a maneuver",()=>{
  assert.equal(SEARCHLIGHT_BLINDED_MANEUVER,3);
  assert.equal(blindedManeuverDifficulty({blinded:true,maneuver:true}),3);
  assert.equal(blindedManeuverDifficulty({blinded:true,maneuver:false}),0);
  assert.equal(blindedManeuverDifficulty({blinded:false,maneuver:true}),0);
  const snapshot=blinded=>({speed:30,body:"midsize",phase:1,stamp:1,local:{spent:0,maneuvered:false},geometry:{pose:{x:0,y:0,rotation:0},length:1,width:0.5},conditions:{},driverBlinded:blinded});
  const bend={kind:"bend",angle:15,distance:1};
  assert.equal(planVehicleMove(snapshot(false),bend).difficulty,1);
  assert.equal(planVehicleMove(snapshot(true),bend).difficulty,4);
  assert.equal(planVehicleMove(snapshot(true),{kind:"straight",distance:1}).difficulty,0);
});

// A lamp car and a second vehicle three inches apart, at night.
async function lamps({speedB=0}={}) {
  const p=driver("Spotter"),q=driver("Dark driver"),a=vehicle("Lamp car",p),b=vehicle("Dark car",q);
  game.actors.push(p,q,a,b);canvas.scene=scene;
  const lampToken=token(a,0,400,0),darkToken=token(b,0,0,180);
  await command("preset",a,{preset:"searchlight"});
  const lamp=a.items.at(-1);
  await command("setNightCombat",null,{enabled:true});
  b.system.speed=speedB;
  await command("start");
  return {p,q,a,b,lamp,lampToken,darkToken};
}

test("a blinded driver's bend is at +D3 and is recorded as that maneuver",async()=>{
  const {p,a,b,lamp,darkToken}=await lamps({speedB:30});
  await command("move",b,{tokenUuid:darkToken.uuid,kind:"straight",distance:1});
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:darkToken.uuid});
  assert.equal(lamp.system.searchlightState.blinded,true);
  await command("next");await command("next");
  const report=await command("move",b,{tokenUuid:darkToken.uuid,kind:"bend",angle:15,distance:1});
  assert.match(report,/blinded driver, maneuver at \+D3/);
  // D1 bend + D3.
  assert.equal(b.system.turnState.maneuver,4);
});

test("a tracked (not blinded) driver's bend keeps its normal difficulty",async()=>{
  const {p,a,b,lamp,darkToken}=await lamps({speedB:30});
  await command("move",b,{tokenUuid:darkToken.uuid,kind:"straight",distance:1});
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:darkToken.uuid});
  await command("next");await command("next");
  const report=await command("move",b,{tokenUuid:darkToken.uuid,kind:"bend",angle:15,distance:1});
  assert.doesNotMatch(report,/blinded/);
  assert.equal(b.system.turnState.maneuver,1);
});

test("a blinded driver's braking is a deceleration maneuver at +D3",async()=>{
  const {p,a,b,lamp,darkToken}=await lamps({speedB:30});
  await command("move",b,{tokenUuid:darkToken.uuid,kind:"straight",distance:1});
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"blind",person:p.id,targetUuid:darkToken.uuid});
  await command("next");
  // 30 to 10 mph is a 20 mph deceleration: D2, plus D3.
  const report=await command("speed",b,{speed:10});
  assert.match(report,/blinded driver, D2\+3/);
  assert.equal(b.system.turnState.maneuver,5);
});

test("on-foot tripod fire at a tracked target takes no night penalty",async()=>{
  const {p,a,lamp,darkToken}=await lamps();
  // An on-foot tripod gunner three inches from the dark car.
  const foot=driver("Tripod gunner");foot.system.pedestrian={pace:"stationary"};game.actors.push(foot);
  await command("end");token(foot,300,0,0);await command("setupTripod",foot,{preset:"gun"});
  await command("changeTripod",foot,{itemId:foot.items.at(-1).id,mode:"laidDown"});await command("start");
  const tripod=foot.items.at(-1);
  // Untracked: the ordinary night entry.
  assert.equal(visibilityOf(await command("fireTripod",foot,{itemId:tripod.id,targetUuid:darkToken.uuid,modifier:10})),-3);
  for(let i=0;i<5;i++)await command("next");
  await command("operateSearchlight",a,{itemId:lamp.id,mode:"track",person:p.id,targetUuid:darkToken.uuid});
  assert.equal(visibilityOf(await command("fireTripod",foot,{itemId:tripod.id,targetUuid:darkToken.uuid,modifier:10})),0);
});

test("a tripod gunner in a blinded van fires at -10 on top of the night penalty",async()=>{
  const drv=driver("Van driver"),gunner=driver("Tripod gunner"),spot=driver("Spotter");
  const van=vehicle("Van",drv),lampCar=vehicle("Lamp car",spot);
  van.system.design.body="van";van.system.crew.push({actorId:gunner.id,role:"tripodGunner"});
  gunner.system.onFoot=false;gunner.system.seatedVehicle=van.uuid;
  game.actors.push(drv,gunner,spot,van,lampCar);
  const vanToken=token(van,0,400,0),lampToken=token(lampCar,400,400,0);
  canvas.scene=scene;
  await command("setupTripod",gunner,{preset:"gun"});const tripod=gunner.items.at(-1);
  await command("preset",lampCar,{preset:"searchlight"});const lamp=lampCar.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");
  await command("operateSearchlight",lampCar,{itemId:lamp.id,mode:"blind",person:spot.id,targetUuid:vanToken.uuid});
  assert.equal(lamp.system.searchlightState.blinded,true);
  // The blinding light also tracks the van, not the lamp car: night -3, blinded -10.
  const report=await command("fireTripod",gunner,{itemId:tripod.id,targetUuid:lampToken.uuid,firingSide:"right",modifier:10});
  assert.equal(visibilityOf(report),-13);
});

test("melee at a tracked pedestrian takes no night penalty",async()=>{
  const spot=driver("Spotter"),lampCar=vehicle("Lamp car",spot),fighter=driver("Fighter"),victim=driver("Victim");
  fighter.system.pedestrian=victim.system.pedestrian={pace:"stationary"};victim.system.bodyArmor.value=10;
  game.actors.push(spot,lampCar,fighter,victim);
  token(lampCar,0,800,0);const foot=token(fighter,0,400,0),target=token(victim,25,400,0);
  canvas.scene=scene;
  await command("preset",lampCar,{preset:"searchlight"});const lamp=lampCar.items.at(-1);
  await command("setNightCombat",null,{enabled:true});await command("start");target.x=foot.x+25;target.y=foot.y;
  assert.equal(visibilityOf(await command("meleeAttack",fighter,{targetUuid:target.uuid})),-3);
  // Untrained melee is one strike a turn; track the victim next turn.
  for(let i=0;i<5;i++)await command("next");
  await command("operateSearchlight",lampCar,{itemId:lamp.id,mode:"track",person:spot.id,targetUuid:target.uuid});
  assert.equal(visibilityOf(await command("meleeAttack",fighter,{targetUuid:target.uuid})),0);
});

// Fixture dice are 2d6 = 6 against the laser's 6. A stationary sweep at a
// pedestrian three inches away is +1 +1 -3 before visibility, so +1 makes an
// untracked night target miss by three and a tracked one hit exactly.
const SWEEP_OFFSET=1;

// An area sweep from the lamp car at two adjacent pedestrians.
async function sweepScene() {
  const gunner=driver("Sweeper"),other=driver("Other spotter"),p1=driver("Ped 1"),p2=driver("Ped 2");
  for(const ped of [p1,p2]) {ped.system.pedestrian={pace:"stationary"};ped.system.bodyArmor={value:20,max:20};}
  const car=vehicle("Laser car",gunner),otherCar=vehicle("Other lamp car",other);
  car.system.power={value:50,max:50};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}},structuredClone(PRESETS.laser),structuredClone(PRESETS.searchlight)]);
  await otherCar.createEmbeddedDocuments("Item",[structuredClone(PRESETS.searchlight)]);
  game.actors.push(gunner,other,p1,p2,car,otherCar);
  const carToken=token(car,0,500,0);token(otherCar,400,500,0);
  const t1=token(p1,0,200,0),t2=token(p2,30,200,0);
  canvas.scene=scene;
  await command("setNightCombat",null,{enabled:true});await command("start");
  const laser=car.items.find(item=>item.system.kind==="laser"),lamp=car.items.find(item=>item.system.kind==="searchlight"),otherLamp=otherCar.items.find(item=>item.system.kind==="searchlight");
  return {gunner,other,car,otherCar,carToken,t1,t2,laser,lamp,otherLamp};
}

test("an area sweep drops the night penalty only for the tracked pedestrian",async()=>{
  const {gunner,car,t1,t2,laser,lamp}=await sweepScene();
  await command("operateSearchlight",car,{itemId:lamp.id,mode:"track",person:gunner.id,targetUuid:t1.uuid});
  const report=await command("areaSweep",car,{itemId:laser.id,person:gunner.id,targetUuids:[t1.uuid,t2.uuid],modifier:SWEEP_OFFSET});
  assert.match(report,/1\/2 hits/);
});

test("an area sweep from a blinded vehicle takes -10",async()=>{
  const {gunner,other,car,otherCar,carToken,t1,t2,laser,otherLamp}=await sweepScene();
  await command("operateSearchlight",otherCar,{itemId:otherLamp.id,mode:"blind",person:other.id,targetUuid:carToken.uuid});
  assert.equal(otherLamp.system.searchlightState.blinded,true);
  // Untracked targets: night -3 and blinded -10. +12 more than the base offset leaves both a point short.
  const report=await command("areaSweep",car,{itemId:laser.id,person:gunner.id,targetUuids:[t1.uuid,t2.uuid],modifier:SWEEP_OFFSET+12});
  assert.match(report,/0 hits/);
});
