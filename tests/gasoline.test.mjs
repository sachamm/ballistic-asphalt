// SPDX-License-Identifier: GPL-3.0-only
// Combustion engines, fuel tanks and engine modifications (Compendium 1990, pp. 32, 52-53, 55, 83; issue #28).
import {test} from "node:test";
import assert from "node:assert/strict";
import {GAS_ENGINES,FUEL_TANKS,ENGINE_MODS,ENGINE_FAULTS,NITROUS,LASER_BATTERY,isGasEngine,gasEngineSize,tankSpaces,fuelTank,gasEngine,gasPerformance,mileage,range,
  tankDamage,tankBreaches,engineFireChance,tankFireChance,gasExtinguisherChance,gasExplosionChance,engineFaultModifier,engineFault,seizeCheck,transmissionLoss,
  ENGINE_HIT_FIRE_MODIFIER,TANK_BREACH_FIRE_MODIFIER,FUEL_FAULT_FIRE_CHANCE} from "../module/rules/gasoline.mjs";
import {performance} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";

test("the engine table has the thirteen printed rows",()=>{
  assert.deepEqual(GAS_ENGINES,{
    gas10:[400,60,1,1,300,80],gas30:[750,115,1,2,500,70],gas50:[1250,150,1,3,700,60],gas100:[2500,265,2,6,1300,50],
    gas150:[4000,375,3,9,1900,45],gas200:[5500,480,4,12,2500,35],gas250:[6500,715,5,14,3200,28],gas300:[7800,825,6,16,4000,22],
    gas350:[9500,975,7,19,5000,18],gas400:[10500,1050,8,22,6300,15],gas450:[11700,1125,9,24,7800,13],gas500:[13000,1200,10,26,9500,12],
    gas700:[19000,1275,14,30,13000,10]});
  assert.equal(isGasEngine("gas250"),true);assert.equal(isGasEngine("car3"),false);assert.equal(isGasEngine("toString"),false);
  assert.equal(gasEngineSize("gas150"),150);assert.throws(()=>gasEngineSize("car3"),/combustion engine/);
  // No key collides with an electric plant, and the Classic plant table is untouched.
  assert.equal(Object.keys(GAS_ENGINES).some(key=>key in PLANTS),false);
  assert.deepEqual(PLANTS.car3,[2000,900,5,10,2000]);
});

test("tanks: DP, weight and price by the gallon, and shared spaces",()=>{
  assert.deepEqual(FUEL_TANKS,{light:[2,1,2,20],reinforced:[4,2,5,20],baffled:[4,5,10,5],armored:[8,10,25,5]});
  assert.deepEqual([0,1,5,6,15,16,25,26,35,36].map(tankSpaces),[0,0,0,1,1,2,2,3,3,4]);
  assert.throws(()=>tankSpaces(2.5),/integer/);
  assert.deepEqual(fuelTank("light",1),{dp:2,weight:1,cost:2,fuelWeight:6,fuelCost:40});
  assert.deepEqual(fuelTank("armored",10),{dp:8,weight:100,cost:250,fuelWeight:60,fuelCost:400});
  assert.deepEqual(fuelTank("baffled",15,0),{dp:4,weight:75,cost:150,fuelWeight:0,fuelCost:0});
  assert.throws(()=>fuelTank("light",0),/Tank capacity/);assert.throws(()=>fuelTank("light",5,6),/Fuel/);assert.throws(()=>fuelTank("steel",5),/fuel tank/);
});

test("an unmodified engine keeps its table values",()=>{
  assert.deepEqual(gasEngine("gas250"),{key:"gas250",mods:[],cost:6500,weight:715,spaces:5,dp:14,basePower:3200,power:3200,mpg:28,acceleration:0,laggedAcceleration:0,topSpeed:0,errors:[]});
});

test("modifications add their power changes together and price by engine cost or added power",()=>{
  // Single carburetor: a quarter off the price, 15% less power, 2 mpg less.
  let engine=gasEngine("gas100",["carburetor"]);
  assert.deepEqual([engine.cost,engine.power,engine.mpg],[1875,1105,48]);
  engine=gasEngine("gas100",["multibarrel"]);
  assert.deepEqual([engine.cost,engine.power,engine.mpg],[2125,1170,49]);
  engine=gasEngine("gas100",["headers"]);
  assert.deepEqual([engine.cost,engine.power,engine.mpg],[3000,1365,50]);
  engine=gasEngine("gas100",["blueprinting"]);
  assert.deepEqual([engine.cost,engine.power],[3750,1430]);
  // Turbocharger: $1,000 plus $1 for each of the 325 added power factors; its acceleration waits for the lag.
  engine=gasEngine("gas100",["turbo"]);
  assert.deepEqual([engine.cost,engine.power,engine.acceleration,engine.laggedAcceleration,engine.weight,engine.spaces],[3825,1625,0,5,265,2]);
  engine=gasEngine("gas100",["variableTurbo"]);
  assert.deepEqual([engine.cost,engine.power,engine.acceleration,engine.laggedAcceleration],[4825,1625,0,0]);
  // Supercharger: $3,000 plus $1 for each of 760 added factors, a fifth of the engine's weight, a space, 1 mpg.
  engine=gasEngine("gas150",["supercharger"]);
  assert.deepEqual([engine.cost,engine.power,engine.acceleration,engine.weight,engine.spaces,engine.mpg,engine.errors],[7760,2660,5,450,4,44,[]]);
  // The printed example: blueprinting, headers, a variable turbocharger and a supercharger give +80%.
  engine=gasEngine("gas200",["blueprinting","headers","variableTurbo","supercharger"]);
  assert.equal(engine.power,4500);
  assert.equal(engine.cost,5500+2750+1100+(2000+625)+(3000+1000));
  // A carburetor's loss is added with the gains; it earns no per-factor charge of its own.
  engine=gasEngine("gas200",["carburetor","turbo"]);
  assert.deepEqual([engine.power,engine.cost],[2750,5500-1375+1000+625]);
});

test("modification limits are reported",()=>{
  assert.match(gasEngine("gas100",["carburetor","multibarrel"]).errors[0],/one carburetor/);
  assert.match(gasEngine("gas100",["turbo","variableTurbo"]).errors[0],/one turbocharger/);
  assert.match(gasEngine("gas100",["supercharger"]).errors[0],/150 cubic inches/);
  assert.deepEqual(gasEngine("gas150",["supercharger"]).errors,[]);
  assert.throws(()=>gasEngine("gas100",["turbo","turbo"]),/once/);
  assert.throws(()=>gasEngine("gas100",["warp"]),/engine modification/);
  assert.throws(()=>gasEngine("car3"),/combustion engine/);
  assert.deepEqual(Object.keys(ENGINE_MODS),["carburetor","multibarrel","headers","blueprinting","turbo","variableTurbo","supercharger","turboSupercharger","truckTurbo"]);
});

test("acceleration follows the electric steps and top speed uses 240",()=>{
  // The printed example: 3,200 power factors moving 5,500 lb reaches 87.5 mph.
  assert.deepEqual(gasPerformance(3200,5500),{acceleration:10,topSpeed:87.5});
  assert.equal(performance(3200,5500).acceleration,gasPerformance(3200,5500).acceleration);
  assert.equal(gasPerformance(1000,3001).acceleration,0);
  assert.equal(gasPerformance(1000,3000).acceleration,5);
  assert.equal(gasPerformance(1000,2000).acceleration,10);
  assert.equal(gasPerformance(1000,1000).acceleration,15);
  assert.equal(gasPerformance(1000,1000).topSpeed,120);
  assert.throws(()=>gasPerformance(1000,0),/Weight/);
});

test("mileage holds at cruising speed, falls above it and rises to 120% below it",()=>{
  // Top speed 100: cruising is 60.
  assert.equal(mileage(28,100,60),28);
  assert.equal(mileage(28,100,69.9),28);
  assert.equal(mileage(28,100,70),25);   // 90% of 28 is 25.2
  assert.equal(mileage(28,100,100),16);  // 60% of 28 is 16.8
  assert.equal(mileage(28,100,50),30);   // 110% of 28 is 30.8
  assert.equal(mileage(28,100,40),33);   // 120% of 28 is 33.6
  assert.equal(mileage(28,100,0),33);
  assert.equal(mileage(10,100,300),0);
  // Top speed 87.5: cruising is 52.5, so the first step down is at 62.5.
  assert.equal(mileage(50,87.5,62.4),50);assert.equal(mileage(50,87.5,62.5),45);
  assert.equal(range(28,100,60,15),420);
  assert.throws(()=>mileage(28,0,10),/Top speed/);
});

test("a tank takes damage, then breaches, leaks and carries on at half DP",()=>{
  const full={dp:8,breached:false,fuel:10};
  assert.deepEqual(tankDamage("armored",10,full,5),{dp:3,breached:false,fuel:10,destroyed:false,newBreach:false,leaked:0,absorbed:5,needsLeakRoll:false});
  assert.equal(tankBreaches("armored",full,7),false);assert.equal(tankBreaches("armored",full,8),true);
  assert.throws(()=>tankDamage("armored",10,full,8),/leak die/);
  // A baffled or armored tank loses 5% of its capacity per pip; the others lose 20%.
  let hit=tankDamage("armored",10,full,9,4);
  assert.deepEqual(hit,{dp:4,breached:true,fuel:8,destroyed:false,newBreach:true,leaked:2,absorbed:8,needsLeakRoll:true});
  assert.deepEqual(tankDamage("light",10,{dp:2,breached:false,fuel:10},2,3),{dp:1,breached:true,fuel:4,destroyed:false,newBreach:true,leaked:6,absorbed:2,needsLeakRoll:true});
  assert.equal(tankDamage("reinforced",20,{dp:4,breached:false,fuel:20},4,1).dp,2);
  assert.equal(tankDamage("baffled",20,{dp:4,breached:false,fuel:20},4,6).fuel,14);
  // A second loss of all DP destroys it and the rest of the fuel is gone.
  assert.equal(tankBreaches("armored",hit,4),false);
  assert.deepEqual(tankDamage("armored",10,hit,3),{dp:1,breached:true,fuel:8,destroyed:false,newBreach:false,leaked:0,absorbed:3,needsLeakRoll:false});
  assert.deepEqual(tankDamage("armored",10,hit,6),{dp:0,breached:true,fuel:0,destroyed:true,newBreach:false,leaked:8,absorbed:4,needsLeakRoll:false});
  assert.deepEqual(tankDamage("armored",10,{dp:0,breached:true,fuel:0},6),{dp:0,breached:true,fuel:0,destroyed:true,newBreach:false,leaked:0,absorbed:0,needsLeakRoll:false});
});

test("a leak never takes more fuel than the tank holds, and an emptied tank is finished",()=>{
  // 5 or 6 on a light tank is 100% or 120% of capacity.
  for(const roll of [5,6])assert.deepEqual(tankDamage("light",10,{dp:2,breached:false,fuel:10},2,roll),{dp:0,breached:true,fuel:0,destroyed:true,newBreach:true,leaked:10,absorbed:2,needsLeakRoll:true});
  // The leak is a share of capacity, so a part-full tank can empty on a lower roll.
  assert.equal(tankDamage("light",10,{dp:2,breached:false,fuel:4},2,2).destroyed,true);
  assert.equal(tankDamage("light",10,{dp:2,breached:false,fuel:4},2,1).fuel,2);
  assert.equal(tankDamage("light",10,{dp:2,breached:false,fuel:10},0).absorbed,0);
  assert.throws(()=>tankDamage("light",10,{dp:3,breached:false,fuel:10},1),/Tank DP/);
  assert.throws(()=>tankDamage("light",10,{dp:2,breached:false,fuel:11},1),/Fuel/);
  assert.throws(()=>tankDamage("light",10,{dp:2,breached:false,fuel:10},2,7),/Die/);
});

test("fire chances for a gasoline vehicle",()=>{
  assert.equal(engineFireChance({damageThisTurn:4,dp:14}),0);
  assert.equal(engineFireChance({damageThisTurn:5,dp:14}),1);
  assert.equal(engineFireChance({damageThisTurn:7,dp:14}),1);   // exactly half is not more than half
  assert.equal(engineFireChance({damageThisTurn:8,dp:14}),2);
  assert.equal(engineFireChance({damageThisTurn:2,dp:3}),2);    // a small engine: more than half without 5 points
  assert.equal(engineFireChance({damageThisTurn:8,dp:14,hot:true}),3);
  assert.equal(engineFireChance({damageThisTurn:1,dp:14,hot:true}),0);
  assert.deepEqual(["light","reinforced","baffled","armored"].map(type=>tankFireChance(type)),[3,3,2,2]);
  assert.equal(tankFireChance("light",{hot:true}),4);assert.equal(tankFireChance("armored",{hot:true}),3);
  assert.deepEqual([ENGINE_HIT_FIRE_MODIFIER,TANK_BREACH_FIRE_MODIFIER,FUEL_FAULT_FIRE_CHANCE],[2,3,2]);
  // Suppressants: 3 becomes 2, the improved 4 becomes 3, a hand-held one is 1.
  assert.deepEqual([gasExtinguisherChance(3),gasExtinguisherChance(4),gasExtinguisherChance(0),gasExtinguisherChance(3,{portable:true})],[2,3,0,1]);
  assert.deepEqual([gasExplosionChance(),gasExplosionChance(true)],[1,2]);
});

test("the fault table reads two dice plus one per full 5 points of the hit",()=>{
  assert.deepEqual([0,4,5,9,10,23].map(engineFaultModifier),[0,0,1,1,2,4]);
  const keys=roll=>engineFault(roll).key;
  assert.deepEqual([2,3,4,5,6,8,9,10,11,12].map(keys),["smoke","wearHour","wearTenMinutes","wearTwoMinutes","wearHalfMinute","transmission","cooling","oil","fuel","breakdown"]);
  assert.equal(engineFault(12,{modifier:1}).key,"breakdownFire");
  assert.equal(engineFault(12,{modifier:4}).key,"breakdownFire");
  // A boost bottle's roll is at -3, and the timed rechecks are at their own modifiers.
  assert.equal(engineFault(4,{modifier:NITROUS.faultModifier}).key,"smoke");
  assert.equal(engineFault(12,{modifier:ENGINE_FAULTS.wearHour.recheck.modifier}).key,"transmission");
  assert.deepEqual(Object.entries(ENGINE_FAULTS).filter(([,fault])=>fault.recheck).map(([key,fault])=>[key,fault.recheck.seconds,fault.recheck.modifier]),
    [["wearHour",3600,-4],["wearTenMinutes",600,-3],["wearTwoMinutes",120,-1],["wearHalfMinute",30,-2]]);
  assert.deepEqual([ENGINE_FAULTS.wearHour.repair,ENGINE_FAULTS.wearTenMinutes.repair,ENGINE_FAULTS.transmission.repair,ENGINE_FAULTS.breakdown.repair],["easy","medium","hard","replace"]);
  assert.throws(()=>engineFault(13),/Fault roll/);assert.throws(()=>engineFault(7,{reroll:1}),/Fault reroll/);
});

test("a grinding result rolls once more and keeps only something worse",()=>{
  assert.deepEqual(engineFault(7),{total:7,key:"grinding",fault:ENGINE_FAULTS.grinding,needsReroll:true});
  assert.equal(engineFault(5,{modifier:2}).needsReroll,true);
  for(const reroll of [2,6,7])assert.deepEqual(engineFault(7,{reroll}),{total:7,key:"grinding",fault:ENGINE_FAULTS.grinding,reroll,needsReroll:false});
  assert.equal(engineFault(7,{reroll:8}).key,"transmission");
  assert.equal(engineFault(7,{reroll:12}).key,"breakdown");
  assert.equal(engineFault(7,{reroll:12}).viaGrinding,true);
  // The reroll is ignored for any other result.
  assert.equal(engineFault(9,{reroll:12}).key,"cooling");
});

test("cooling and oil faults seize the engine only after their grace period",()=>{
  assert.deepEqual(seizeCheck("cooling",{seconds:10}),{due:false,seized:false});
  assert.deepEqual(seizeCheck("cooling",{seconds:11}),{due:true,seized:false,needsRoll:true});
  assert.deepEqual(seizeCheck("cooling",{seconds:11,roll:5}),{due:true,seized:false});
  assert.deepEqual(seizeCheck("cooling",{seconds:11,roll:6}),{due:true,seized:true});
  assert.equal(seizeCheck("cooling",{seconds:11,roll:5,turbo:true}).seized,false);
  assert.deepEqual(seizeCheck("oil",{seconds:3,roll:6}),{due:false,seized:false});
  assert.equal(seizeCheck("oil",{seconds:4,roll:5}).seized,false);
  assert.equal(seizeCheck("oil",{seconds:4,roll:5,turbo:true}).seized,true);
  assert.equal(seizeCheck("oil",{seconds:4,roll:6}).seized,true);
  assert.throws(()=>seizeCheck("fuel",{seconds:4}),/seizing fault/);
  assert.deepEqual([ENGINE_FAULTS.oil.warningSeconds,ENGINE_FAULTS.oil.repairShare,ENGINE_FAULTS.fuel.stopsAfter,ENGINE_FAULTS.breakdown.slowing,ENGINE_FAULTS.breakdown.floorSpeed,ENGINE_FAULTS.breakdown.lastSeconds],
    [5,0.1,{dice:1,plus:3},15,20,5]);
  assert.equal(ENGINE_FAULTS.breakdownFire.fire,true);
});

test("a transmission fault takes 5 mph of acceleration and 10 mph of top speed each turn",()=>{
  assert.deepEqual(transmissionLoss({acceleration:10,topSpeed:87.5,turns:0}),{acceleration:10,topSpeed:87.5});
  assert.deepEqual(transmissionLoss({acceleration:10,topSpeed:87.5,turns:1}),{acceleration:5,topSpeed:77.5});
  assert.deepEqual(transmissionLoss({acceleration:10,topSpeed:87.5,turns:3}),{acceleration:0,topSpeed:57.5});
  assert.deepEqual(transmissionLoss({acceleration:10,topSpeed:87.5,turns:20}),{acceleration:0,topSpeed:0});
});

test("the boost bottle and the beam battery carry their printed values",()=>{
  assert.deepEqual(NITROUS,{cost:500,weight:20,spaces:1,acceleration:10,topSpeedFactor:1.5,turns:5,fuel:1,faultModifier:-3,slowing:10});
  assert.deepEqual(LASER_BATTERY,{cost:500,weight:100,spaces:1,dp:1,powerUnits:100,rechargeCost:10,rechargeSeconds:120});
});
