// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {oversizedDesign,LUXURY_BUS_PASSENGER_SPACES,LUXURY_BUS_PASSENGER_WEIGHT,LUXURY_BUS_PASSENGER_COST} from "../module/rules/oversized.mjs";
import {
  TRUCK_STOP_PUBLICATION,TRUCK_STOP_RECHARGE_MINUTES,TRUCK_STOP_RECHARGE_PRICES,
  truckStopRechargeClass,truckStopRechargeCost,
  massiveCollisionOutcome,massiveCollisionNote,
  FIXED_ARTILLERY,artilleryCooldownReady,artilleryTargetNumber
} from "../module/rules/truck-stop.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute,encounter,designFor,collisionPreview} from "../module/services/gameplay.mjs";
import {vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,setSaved} from "./support/gameplay-fixture.mjs";

const queueRolls=totals=>{
  const queue=[...totals];
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const total=queue.length?queue.shift():6;
      this.total=total;
      this.dice=[{results:[{result:total,active:true}]}];
      return this;
    }
  };
};

const allowTruckStop=on=>{
  const orig=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey(TRUCK_STOP_PUBLICATION)?on:orig(scope,key);
};

beforeEach(()=>{resetGameplay();});

// --- Sec. 3: Luxury bus seating ---

test("luxury bus seating adds 3 spaces, 200 lb and $500 per passenger on buses only",()=>{
  const base=construction({body:"bus30",plant:"truckMedium",tire:"standard",crew:1,passengers:0,luxuryPassengers:0});
  const lux=construction({body:"bus30",plant:"truckMedium",tire:"standard",crew:1,passengers:2,luxuryPassengers:4});
  assert.equal(LUXURY_BUS_PASSENGER_SPACES,3);
  assert.equal(LUXURY_BUS_PASSENGER_WEIGHT,200);
  assert.equal(LUXURY_BUS_PASSENGER_COST,500);
  assert.equal(lux.valid,true);
  assert.equal(lux.usedSpaces-base.usedSpaces,2*2+4*3);
  assert.equal(lux.weight-base.weight,(2+4)*200);
  assert.equal(lux.cost-base.cost,4*500);

  const over=oversizedDesign({body:"bus40",plant:"truckRegular",tire:"standard",crew:1,passengers:5,luxuryPassengers:3});
  assert.equal(over.valid,true);
  assert.equal(over.usedSpaces,10+2+5*2+3*3);

  const car=construction({body:"midsize",plant:"car3",crew:1,luxuryPassengers:1});
  assert.equal(car.valid,false);
  assert.ok(car.errors.includes("Luxury bus seating fits only a bus."));

  const cab=oversizedDesign({body:"cabOverEngine",plant:"truckSmall",crew:1,luxuryPassengers:1});
  assert.equal(cab.valid,false);
  assert.ok(cab.errors.includes("Luxury bus seating fits only a bus."));
});

test("building a bus with luxury seating is gated on Truck Stop (1983)",async()=>{
  const d=driver("Coach Driver"),bus=vehicle("Coach",d);
  Object.assign(bus.system.design,{body:"bus30",plant:"truckMedium",tire:"standard",wheels:10,luxuryPassengers:3});
  game.actors.push(d,bus);
  await assert.rejects(command("build",bus),/Truck Stop \(1983\)/);
  allowTruckStop(true);
  await command("build",bus);
  assert.equal(bus.system.initialized,true);
  const stats=designFor(bus);
  assert.equal(stats.valid,true);
  assert.ok(stats.cost>=5000+10000+1500+1500);
  // Locked against non-GM hand edits after build.
  assert.ok(vehicleUpdateRefusal(bus,{"system.design.luxuryPassengers":0},owner));
  assert.equal(vehicleUpdateRefusal(bus,{"system.design.luxuryPassengers":0},gm),null);

  // Assigned passenger actors fill installed luxury seats without double-counting space or weight.
  const baseWeight=stats.weight,baseSpaces=stats.usedSpaces;
  const p1=driver("VIP 1"),p2=driver("VIP 2"),p3=driver("VIP 3"),p4=driver("Coach 4");
  game.actors.push(p1,p2,p3,p4);
  bus.system.crew.push({actorId:p1.id,role:"passenger"},{actorId:p2.id,role:"passenger"},{actorId:p3.id,role:"passenger"});
  assert.equal(designFor(bus).weight,baseWeight);
  assert.equal(designFor(bus).usedSpaces,baseSpaces);
  // A 4th passenger beyond the 3 luxury seats uses one ordinary bus seat (+2 spaces, +200 lb).
  bus.system.crew.push({actorId:p4.id,role:"passenger"});
  assert.equal(designFor(bus).weight,baseWeight+200);
  assert.equal(designFor(bus).usedSpaces,baseSpaces+2);
});

// --- Sec. 10: Recharging prices by vehicle size ---

test("Truck Stop recharging rates map cycles ($20), cars ($50) and oversized vehicles ($100) for 10 minutes",()=>{
  assert.equal(TRUCK_STOP_RECHARGE_MINUTES,10);
  assert.deepEqual(TRUCK_STOP_RECHARGE_PRICES,{cycle:20,car:50,oversized:100});
  assert.deepEqual(truckStopRechargeCost("cycleMedium"),{vehicleClass:"cycle",cost:20,minutes:10});
  assert.deepEqual(truckStopRechargeCost("trikeHeavy"),{vehicleClass:"cycle",cost:20,minutes:10});
  assert.deepEqual(truckStopRechargeCost("midsize"),{vehicleClass:"car",cost:50,minutes:10});
  assert.deepEqual(truckStopRechargeCost("van"),{vehicleClass:"car",cost:50,minutes:10});
  assert.deepEqual(truckStopRechargeCost("bus30"),{vehicleClass:"oversized",cost:100,minutes:10});
  assert.equal(truckStopRechargeClass("cabOverEngine"),"oversized");
});

test("powerService supports Truck Stop flat-rate recharge when enabled while preserving Classic default",async()=>{
  const d=driver("Rider"),bike=vehicle("Bike",d),car=vehicle("Sedan",d),bus=vehicle("Bus",d);
  Object.assign(bike.system.design,{body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2});
  for(const f of ["left","right","top","underbody"])bike.system.armor[f]={value:0,max:0,metal:0,metalMax:0};
  for(const f of ["front","rear"])bike.system.armor[f]={value:5,max:5,metal:0,metalMax:0};
  Object.assign(car.system.design,{body:"midsize",plant:"car3"});
  Object.assign(bus.system.design,{body:"bus30",plant:"truckMedium",tire:"standard",wheels:10});
  game.actors.push(d,bike,car,bus);
  for(const v of [bike,car,bus]) {
    await command("build",v);
    v.system.service={fundsBase:500,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
    v.system.power.value=Math.max(0,v.system.power.max-100);
  }

  // Hidden by default.
  await assert.rejects(command("service",car,{operation:"recharge",pricing:"truckStop"}),/Truck Stop \(1983\)/);

  // Classic default remains $1 per 5 units ($20 for 100 missing units on car3).
  const classicText=await command("service",car,{operation:"recharge"});
  assert.match(classicText,/for \$20 in 10 minutes\./);

  allowTruckStop(true);
  car.system.power.value=car.system.power.max-100;
  const bikeText=await command("service",bike,{operation:"recharge",pricing:"truckStop"});
  const carText=await command("service",car,{operation:"recharge",pricing:"truckStop"});
  const busText=await command("service",bus,{operation:"recharge",pricing:"truckStop"});
  assert.match(bikeText,/for \$20 in 10 minutes \(Truck Stop cycle flat rate\)/);
  assert.match(carText,/for \$50 in 10 minutes \(Truck Stop car flat rate\)/);
  assert.match(busText,/for \$100 in 10 minutes \(Truck Stop oversized flat rate\)/);

  // Extra power cells and high-output cells retain their recharge-time multipliers under Truck Stop flat pricing.
  assert.deepEqual(truckStopRechargeCost("cycleHeavy",{cells:true,highOutput:false}),{vehicleClass:"cycle",cost:20,minutes:20});
  assert.deepEqual(truckStopRechargeCost("cycleHeavy",{cells:true,highOutput:true}),{vehicleClass:"cycle",cost:20,minutes:40});
  bike.system.design.extraCells=true;
  bike.system.design.highOutputCells=true;
  bike.system.power.value=0;
  const boostedText=await command("service",bike,{operation:"recharge",pricing:"truckStop"});
  assert.match(boostedText,/for \$20 in 40 minutes \(Truck Stop cycle flat rate\)/);
});

// --- Sec. 7: >5x mass collision placement, speeds and hazards ---

test("over-5x mass collision rules cover all seven cases and ignore <=5x ratios",()=>{
  assert.equal(massiveCollisionOutcome({type:"head-on",weightA:5000,weightB:1000,speedA:50,speedB:40}).applies,false);

  // 1. Head-on: H keeps speed (D4), L loses 50 mph + 3" drop (D4)
  const ho=massiveCollisionOutcome({type:"head-on",weightA:12000,weightB:1500,speedA:50,speedB:70});
  assert.equal(ho.applies,true);
  assert.equal(ho.speedA,50);assert.equal(ho.speedB,20);
  assert.equal(ho.hazardA,4);assert.equal(ho.hazardB,4);
  assert.equal(ho.dropHeightInches,3);assert.equal(ho.placement,"dropped-in-front");

  // 2. Light rear-ends Heavy (A is rammer = light, B is heavy)
  const lReH=massiveCollisionOutcome({type:"rear-end",rammer:"A",weightA:1200,weightB:12000,speedA:80,speedB:40});
  assert.equal(lReH.speedA,40);assert.equal(lReH.speedB,40);
  assert.equal(lReH.hazardA,4);assert.equal(lReH.hazardB,2);
  assert.equal(lReH.placement,"stopped-behind");

  // 3. Heavy rear-ends Light (A is rammer = heavy)
  const hReL=massiveCollisionOutcome({type:"rear-end",rammer:"A",weightA:12000,weightB:1200,speedA:60,speedB:20});
  assert.equal(hReL.speedA,60);assert.equal(hReL.speedB,60);
  assert.equal(hReL.hazardA,2);assert.equal(hReL.hazardB,4);
  assert.equal(hReL.placement,"pushed-ahead");assert.equal(hReL.push,true);

  // 4. Heavy sideswipes Light
  const hSsL=massiveCollisionOutcome({type:"sideswipe",mover:"A",weightA:12000,weightB:1200,speedA:50,speedB:40});
  assert.equal(hSsL.speedA,50);assert.equal(hSsL.speedB,40);
  assert.equal(hSsL.hazardA,1);assert.equal(hSsL.hazardB,4);
  assert.equal(hSsL.placement,"pushed-aside");assert.equal(hSsL.heavyFinishes,true);

  // 5. Light sideswipes Heavy
  const lSsH=massiveCollisionOutcome({type:"sideswipe",mover:"A",weightA:1200,weightB:12000,speedA:50,speedB:40});
  assert.equal(lSsH.speedA,50);assert.equal(lSsH.speedB,40);
  assert.equal(lSsH.hazardA,4);assert.equal(lSsH.hazardB,1);
  assert.equal(lSsH.placement,"lateral-stop");assert.equal(lSsH.heavyFinishes,false);

  // 6. Heavy T-bones Light (same as head-on)
  const hTbL=massiveCollisionOutcome({type:"t-bone",rammer:"A",weightA:12000,weightB:1200,speedA:45,speedB:30});
  assert.equal(hTbL.speedA,45);assert.equal(hTbL.speedB,0);
  assert.equal(hTbL.hazardA,4);assert.equal(hTbL.hazardB,4);
  assert.equal(hTbL.dropHeightInches,3);assert.equal(hTbL.placement,"dropped-in-front");

  // 7a. Light T-bones Heavy at <= 20 mph: H unaffected (0 hazard), L stops
  const lTbHSlow=massiveCollisionOutcome({type:"t-bone",rammer:"A",weightA:1200,weightB:12000,speedA:20,speedB:50});
  assert.equal(lTbHSlow.speedA,0);assert.equal(lTbHSlow.speedB,50);
  assert.equal(lTbHSlow.hazardB,0);assert.equal(lTbHSlow.dropHeightInches,0);
  assert.equal(lTbHSlow.placement,"stopped-against-heavy");

  // 7b. Light T-bones Heavy at >= 25 mph: H unaffected (0 hazard), L dropped from 3" and loses 50 mph
  const lTbHFast=massiveCollisionOutcome({type:"t-bone",rammer:"A",weightA:1200,weightB:12000,speedA:60,speedB:50});
  assert.equal(lTbHFast.speedA,10);assert.equal(lTbHFast.speedB,50);
  assert.equal(lTbHFast.hazardA,4);assert.equal(lTbHFast.hazardB,0);
  assert.equal(lTbHFast.dropHeightInches,3);assert.equal(lTbHFast.placement,"dropped-from-height");
  assert.match(massiveCollisionNote(lTbHFast,"Cycle","Bus"),/Over-5x mass rule/);

  // Symmetric rammer="B" checks for rear-end and t-bone
  const hReLB=massiveCollisionOutcome({type:"rear-end",rammer:"B",weightA:1200,weightB:12000,speedA:20,speedB:60});
  assert.equal(hReLB.placement,"pushed-ahead");assert.equal(hReLB.speedA,60);assert.equal(hReLB.speedB,60);
  const lTbHB=massiveCollisionOutcome({type:"t-bone",rammer:"B",weightA:12000,weightB:1200,speedA:50,speedB:15});
  assert.equal(lTbHB.placement,"stopped-against-heavy");assert.equal(lTbHB.speedA,50);assert.equal(lTbHB.speedB,0);assert.equal(lTbHB.hazardA,0);
});

test("collide and collisionPreview apply Truck Stop >5x mass rule across head-on, sideswipe and T-bone",async()=>{
  const d1=driver("Bus Driver"),d2=driver("Biker");
  const bus=vehicle("Coach",d1),bike=vehicle("Bike",d2);
  Object.assign(bus.system.design,{body:"bus30",plant:"truckMedium",tire:"standard",wheels:10});
  Object.assign(bike.system.design,{body:"cycleLight",plant:"cycle1",tire:"standard",wheels:2});
  for(const f of ["left","right","top","underbody"])bike.system.armor[f]={value:0,max:0,metal:0,metalMax:0};
  for(const f of ["front","rear"])bike.system.armor[f]={value:5,max:5,metal:0,metalMax:0};
  game.actors.push(d1,d2,bus,bike);
  await command("build",bus);await command("build",bike);
  assert.ok(designFor(bus).weight>5*designFor(bike).weight);
  const tBus=token(bus,100,100,0);tBus.width=0.5;tBus.height=2;
  const tBike=token(bike,50,120,90);tBike.width=0.5;tBike.height=0.5;
  bus.system.speed=50;bike.system.speed=60;
  await command("start",bus,{participants:[bus.uuid,bike.uuid]});

  allowTruckStop(true);
  const preview=collisionPreview(bike,{tokenUuid:tBike.uuid,targetUuid:tBus.uuid,type:"t-bone",sideA:"front",sideB:"left",override:true});
  assert.equal(preview.ready,true);
  assert.match(preview.text,/Over-5x mass rule \(Truck Stop sec\. 7\)/);

  // Light bike T-bones heavy bus at 60 mph: bus unaffected (50 mph, 0 hazard), bike drops from 3" to 10 mph.
  queueRolls([2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2]);
  const text=await command("collision",bike,{tokenUuid:tBike.uuid,targetUuid:tBus.uuid,type:"t-bone",sideA:"front",sideB:"left",override:true});
  assert.match(text,/Over-5x mass rule \(Truck Stop sec\. 7\)/);
  assert.equal(bus.system.speed,50);
  assert.equal(bike.system.speed,10);

  // Head-on in a fresh encounter (run-over roll misses with 6): bus keeps 50 mph, bike drops by 50 mph.
  resetGameplay();allowTruckStop(true);
  const d3=driver("Bus2"),d4=driver("Biker2"),bus2=vehicle("Coach2",d3),bike2=vehicle("Bike2",d4);
  Object.assign(bus2.system.design,{body:"bus30",plant:"truckMedium",tire:"standard",wheels:10});
  Object.assign(bike2.system.design,{body:"cycleLight",plant:"cycle1",tire:"standard",wheels:2});
  for(const f of ["left","right","top","underbody"])bike2.system.armor[f]={value:0,max:0,metal:0,metalMax:0};
  for(const f of ["front","rear"])bike2.system.armor[f]={value:5,max:5,metal:0,metalMax:0};
  game.actors.push(d3,d4,bus2,bike2);
  await command("build",bus2);await command("build",bike2);
  const tb2=token(bus2,100,100,0);tb2.width=0.5;tb2.height=2;
  const tk2=token(bike2,100,50,180);tk2.width=0.5;tk2.height=0.5;
  bus2.system.speed=50;bike2.system.speed=60;
  await command("start",bus2,{participants:[bus2.uuid,bike2.uuid]});
  queueRolls([2,1,2,2,2,2,2,2,2,2,2,2]);
  const hoText=await command("collision",bus2,{tokenUuid:tb2.uuid,targetUuid:tk2.uuid,type:"head-on",sideA:"front",sideB:"front",override:true});
  assert.match(hoText,/Over-5x mass rule \(Truck Stop sec\. 7\)/);
  assert.equal(bus2.system.speed,50);
  assert.equal(bike2.system.speed,10);
});

// --- Sec. 10: Fixed artillery piece ---

test("fixed artillery pure rules enforce 10-turn cooldown, 12-mile range, and spotter sustained-fire floors",()=>{
  assert.equal(FIXED_ARTILLERY.cooldownTurns,10);
  assert.equal(FIXED_ARTILLERY.directDamage,"8d6");
  assert.equal(FIXED_ARTILLERY.burstDamage,"3d6");
  assert.equal(FIXED_ARTILLERY.burstRadiusInches,3);
  assert.equal(FIXED_ARTILLERY.shellWeight,30);
  assert.equal(FIXED_ARTILLERY.shellCost,150);

  assert.deepEqual(artilleryCooldownReady({lastFiredTurn:null,currentTurn:1}),{ready:true,nextTurn:1});
  assert.deepEqual(artilleryCooldownReady({lastFiredTurn:1,currentTurn:10}),{ready:false,nextTurn:11});
  assert.deepEqual(artilleryCooldownReady({lastFiredTurn:1,currentTurn:11}),{ready:true,nextTurn:11});

  assert.throws(()=>artilleryTargetNumber({rangeMiles:13}),/12 miles/);

  // Unspotted: base 13 regardless of consecutive shots
  assert.equal(artilleryTargetNumber({spotted:false,consecutiveShots:5,targetSpeed:0}).needed,13);
  // Stationary spotted: 13 -> 12 -> ... -> floor 6
  assert.equal(artilleryTargetNumber({spotted:true,consecutiveShots:0,targetSpeed:0}).needed,13);
  assert.equal(artilleryTargetNumber({spotted:true,consecutiveShots:3,targetSpeed:0}).needed,10);
  assert.equal(artilleryTargetNumber({spotted:true,consecutiveShots:10,targetSpeed:0}).needed,6);
  // Moving <= 30 mph spotted: floor 9
  assert.equal(artilleryTargetNumber({spotted:true,consecutiveShots:2,targetSpeed:30}).needed,11);
  assert.equal(artilleryTargetNumber({spotted:true,consecutiveShots:8,targetSpeed:25}).needed,9);
  // Moving > 30 mph: blind luck only (no spotter bonus)
  const fast=artilleryTargetNumber({spotted:true,consecutiveShots:5,targetSpeed:35});
  assert.equal(fast.spottedEffective,false);
  assert.equal(fast.needed,13);
});

test("fireArtillery service gates on GM + Truck Stop, tracks 10-turn reload and sustained spotter fire",async()=>{
  const d=driver("Target Driver"),car=vehicle("Target",d,{body:"midsize",plant:"car3"});
  game.actors.push(d,car);
  await command("build",car);
  car.system.speed=0;
  await command("start",car,{participants:[car.uuid]});

  await assert.rejects(execute({action:"fireArtillery",actorUuid:car.uuid,payload:{spotted:true}},owner),/Only the GM/);
  await assert.rejects(execute({action:"fireArtillery",actorUuid:car.uuid,payload:{spotted:true}},gm),/Truck Stop \(1983\)/);

  allowTruckStop(true);
  queueRolls([12,10]); // 2d6=12 vs 13 (miss), burst 3d6=10
  const shot1=await execute({action:"fireArtillery",actorUuid:car.uuid,payload:{batteryId:"north-gun",spotted:true,rangeMiles:8}},gm);
  assert.match(shot1,/vs 13 — miss/);
  assert.match(shot1,/Ready again on turn 11/);

  // Reloading before turn 11 is refused.
  setSaved({...encounter(),turn:10});
  await assert.rejects(execute({action:"fireArtillery",actorUuid:car.uuid,payload:{batteryId:"north-gun",spotted:true}},gm),/until turn 11/);

  // Turn 11: sustained spotter bonus lowers needed from 13 to 12 -> roll 12 hits!
  setSaved({...encounter(),turn:11});
  queueRolls([12,28,11]); // 2d6=12 vs 12 (hit), 8d6=28 direct, 3d6=11 burst
  const shot2=await execute({action:"fireArtillery",actorUuid:car.uuid,payload:{batteryId:"north-gun",spotted:true}},gm);
  assert.match(shot2,/vs 12 — direct hit for .*= 28/);
  assert.match(shot2,/3" radius\) deals .*= 11/);

  // Turn 21: target moving above 30 mph receives blind fire only (needed 13, no spotter bonus).
  setSaved({...encounter(),turn:21});
  car.system.speed=40;
  queueRolls([12,9]);
  const shot3=await execute({action:"fireArtillery",actorUuid:car.uuid,payload:{batteryId:"north-gun",spotted:true}},gm);
  assert.match(shot3,/target above 30 mph \(blind fire only\)/);
  assert.match(shot3,/vs 13 — miss/);
});
