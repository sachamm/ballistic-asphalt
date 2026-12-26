// SPDX-License-Identifier: GPL-3.0-only
// Truck combustion engines and the truck turbocharger (issue #28; Compendium 1990 p. 61). The designer does not
// offer a bus yet, so these tests put one body in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction,BOTTLE_NOT_FOR_TRUCK_ENGINE} from "../module/rules/construction.mjs";
import {busBodyRow,busDesignerChoices,oversizedAcceleration,oversizedDesign,TRUCK_ENGINES} from "../module/rules/oversized.mjs";
import {ENGINE_MODS,GAS_ENGINES,TRUCK_ENGINE_MODS,TRUCK_GAS_ENGINES,engineTakesMod,fuelTankPart,gasEngine,gasEngineName,gasEngineSource,isCarEngine,isGasEngine,isTruckEngine} from "../module/rules/gasoline.mjs";
import {engineModChange} from "../module/rules/engine-mod-change.mjs";
import {engineMileage} from "../module/rules/fuel-supply.mjs";
import {partPurchaseQuote,purchasedPlantPart} from "../module/rules/purchases.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {ownLimits} from "../module/services/engine-boost.mjs";

BODIES.bus40=busBodyRow("bus40");
after(()=>{delete BODIES.bus40;});
const ten=points=>Object.fromEntries(LONG_FACINGS.map(place=>[place,points]));
const tank=(gallons=20)=>fuelTankPart("light",gallons);
const bus=(extra={})=>construction({body:"bus40",plant:"truckGasLarge",tire:"standard",armor:ten(10),crew:1,passengers:10,items:[tank()],...extra});

test("the page's four truck engines, apart from the car engines",()=>{
  assert.deepEqual(TRUCK_GAS_ENGINES,{truckGasSmall:[12000,1500,6,18,18000,12],truckGasMedium:[18000,3000,8,24,25000,10],truckGasLarge:[27500,4000,12,32,60000,8],truckGasSuper:[35000,6500,14,38,90000,5]});
  assert.equal(TRUCK_ENGINES,TRUCK_GAS_ENGINES);
  for(const key of Object.keys(TRUCK_GAS_ENGINES)){assert.equal(isTruckEngine(key),true);assert.equal(isGasEngine(key),true);assert.equal(isCarEngine(key),false);assert.equal(Object.hasOwn(GAS_ENGINES,key),false);}
  assert.equal(isTruckEngine("gas150"),false);assert.equal(isGasEngine("gas150"),true);assert.equal(isGasEngine("truckRegular"),false);
  assert.equal(gasEngineName("truckGasSuper"),"truck engine, super");assert.equal(gasEngineName("gas150"),"combustion engine, 150 cu in");
  assert.deepEqual(gasEngineSource("truckGasSmall"),{publication:"compendium-2e-1990",page:61});assert.equal(gasEngineSource("gas150").page,52);
});

test("a truck engine is rated by load, and its changes of power change that load",()=>{
  const plain=gasEngine("truckGasMedium");
  assert.deepEqual({cost:plain.cost,weight:plain.weight,spaces:plain.spaces,dp:plain.dp,load:plain.load,mpg:plain.mpg,power:plain.power,errors:plain.errors},{cost:18000,weight:3000,spaces:8,dp:24,load:25000,mpg:10,power:0,errors:[]});
  // Tuned exhaust +5% for a fifth of the price; hand-balanced build +10% for half of it.
  const tuned=gasEngine("truckGasMedium",["headers","blueprinting"]);
  assert.equal(tuned.load,28750);assert.equal(tuned.cost,18000+3600+9000);assert.equal(tuned.weight,3000);
  // A single carburetor: 15% less load, a quarter off the price, 2 mpg less; 1 mpg less on an engine under 10 mpg.
  const carb=gasEngine("truckGasMedium",["carburetor"]);
  assert.equal(carb.load,21250);assert.equal(carb.cost,13500);assert.equal(carb.mpg,8);
  assert.equal(gasEngine("truckGasLarge",["carburetor"]).mpg,7);assert.equal(gasEngine("truckGasLarge",["multibarrel"]).mpg,7);
  // The truck turbocharger: $2,000, 50 lb, one space, no change of load.
  const turbo=gasEngine("truckGasMedium",["truckTurbo"]);
  assert.deepEqual({cost:turbo.cost,weight:turbo.weight,spaces:turbo.spaces,load:turbo.load,acceleration:turbo.acceleration,laggedAcceleration:turbo.laggedAcceleration},{cost:20000,weight:3050,spaces:9,load:25000,acceleration:0,laggedAcceleration:0});
  // A car engine has no rated load.
  assert.equal(Object.hasOwn(gasEngine("gas150"),"load"),false);
});

test("a truck engine takes its own short list of modifications, and a car engine no truck turbocharger",()=>{
  assert.deepEqual(TRUCK_ENGINE_MODS,["carburetor","multibarrel","headers","blueprinting","truckTurbo"]);
  for(const mod of Object.keys(ENGINE_MODS))assert.equal(engineTakesMod("truckGasSmall",mod),TRUCK_ENGINE_MODS.includes(mod),mod);
  for(const mod of ["turbo","variableTurbo","supercharger","turboSupercharger"])assert.match(gasEngine("truckGasSuper",[mod]).errors.join(" "),/A truck engine takes a carburetor, the tuned exhaust, the hand-balanced build and the truck turbocharger only/);
  assert.deepEqual(gasEngine("gas150",["truckTurbo"]).errors,["The truck turbocharger fits only a truck engine."]);
  assert.deepEqual(gasEngine("truckGasSmall",["carburetor","multibarrel"]).errors,["Fit one carburetor system, not both."]);
  // Fitted or taken off as a single paid job, like any other modification.
  const fit=engineModChange({engine:"truckGasMedium",mods:[],mod:"truckTurbo"});
  assert.deepEqual({mods:fit.mods,base:fit.base,surcharge:fit.surcharge,difficulty:fit.difficulty},{mods:["truckTurbo"],base:2000,surcharge:200,difficulty:"hard"});
  assert.throws(()=>engineModChange({engine:"gas150",mods:[],mod:"truckTurbo"}),/fits only a truck engine/);
  assert.throws(()=>engineModChange({engine:"truckGasMedium",mods:[],mod:"supercharger"}),/A truck engine takes/);
});

test("a truck's acceleration steps: plain, and with the truck turbocharger",()=>{
  for(const [speed,gain] of [[0,2.5],[22.5,2.5],[25,5],[40,5],[120,5]])assert.equal(oversizedAcceleration(speed),gain,`${speed} mph`);
  for(const [speed,gain] of [[0,2.5],[7.5,2.5],[10,5],[37.5,5],[40,10],[120,10]])assert.equal(oversizedAcceleration(speed,{turbo:true}),gain,`${speed} mph with the turbocharger`);
});

test("a bus with a truck engine is summed from the engine, its tank and its fuel",()=>{
  const built=bus();
  assert.deepEqual(built.errors,[]);
  // Body 7,000 + engine 27,500 + ten tires 1,500 + 100 points at $40 + a 20-gallon light tank $40 + fuel $800.
  assert.equal(built.cost,7000+27500+1500+4000+40+800);
  // Body 5,500 + engine 4,000 + tires 600 + armor 1,800 + driver 150 + passengers 2,000 + tank 20 + fuel 120.
  assert.equal(built.weight,14190);
  // Engine 12, driver 2, ten passengers at 2, and two spaces for 20 gallons of tank.
  assert.equal(built.usedSpaces,36);
  assert.equal(built.plantLoad,60000);assert.equal(built.plantDP,32);assert.equal(built.power,0);
  // 200 x 60,000 / 74,190 = 161.7, kept to a 2.5 mph step.
  assert.equal(built.topSpeed,160);assert.equal(built.acceleration,2.5);
  assert.deepEqual(built.engine,{mods:[],mpg:8,laggedAcceleration:0,tankGallons:20});
  // No plant to draw power units from: beam weapons need a beam battery, as in any combustion-engined vehicle.
  assert.equal(built.powerCapacity,0);
});

test("the engine's modifications change the bus's sums",()=>{
  const built=bus({engineMods:["blueprinting","truckTurbo"]});
  assert.deepEqual(built.errors,[]);
  assert.equal(built.plantLoad,66000);assert.equal(built.usedSpaces,37);assert.equal(built.weight,14240);
  assert.equal(built.cost,7000+27500+13750+2000+1500+4000+840);
  assert.deepEqual(built.engine.mods,["blueprinting","truckTurbo"]);
  // The pure truck sums take an engine too.
  const pure=oversizedDesign({body:"minibus",plant:"truckGasSmall",engineMods:["headers"]});
  assert.equal(pure.plantLoad,18900);assert.equal(pure.mpg,12);assert.deepEqual(pure.errors,[]);
  assert.match(oversizedDesign({body:"minibus",plant:"truckGasSmall",engineMods:["supercharger"]}).errors.join(" "),/A truck engine takes/);
});

test("what a design with the wrong engine is told",()=>{
  assert.deepEqual(bus({items:[]}).errors,["A combustion engine needs an installed fuel tank."]);
  // A car engine in a bus: summed without an engine, and listed.
  const carEngine=bus({plant:"gas150"});
  assert.equal(carEngine.errors.includes("A bus takes a truck power plant or a truck engine."),true);assert.equal(carEngine.topSpeed,0);
  // A truck engine in a car: summed without an engine, and listed.
  const inCar=construction({body:"midsize",plant:"truckGasSmall",items:[tank()]});
  assert.equal(inCar.errors.includes("A truck engine fits only a bus."),true);assert.equal(inCar.acceleration,0);assert.equal(inCar.engine,undefined);
  // A bus too heavy for its engine's rated load does not move.
  assert.match(bus({plant:"truckGasSmall",engineMods:["carburetor"],passengers:10,armor:ten(60)}).errors.join(" "),/Insufficient power/);
  // The boost bottle is not for a truck engine; a modification a truck engine cannot take is listed.
  const bottle={type:"component",system:{kind:"boostBottle",location:"equipment",cost:500,weight:20,spaces:1,durability:{value:1,max:1}}};
  assert.equal(bus({items:[tank(),bottle]}).errors.includes(BOTTLE_NOT_FOR_TRUCK_ENGINE),true);
  assert.match(bus({engineMods:["turbo"]}).errors.join(" "),/A truck engine takes/);
  // Plant options and surge capacitors stay with electric plants.
  assert.match(bus({items:[tank(),{type:"component",system:{kind:"capacitor",location:"equipment",cost:0,weight:0,spaces:0}}]}).errors.join(" "),/acceleration capacitor works only with an electric/);
});

test("the designer lists the truck engines for a bus, and a replacement engine is priced",()=>{
  const coach={body:"bus40",plant:"truckGasLarge",tire:"standard",wheels:10,chassis:"standard",suspension:"heavy",engineMods:["truckTurbo"]};
  assert.deepEqual(busDesignerChoices(coach).plant,["truckSmall","truckMedium","truckRegular","truckLarge","truckSuper","truckGasSmall","truckGasMedium","truckGasLarge","truckGasSuper"]);
  const part=purchasedPlantPart(coach,"truckGasLarge",["truckTurbo"]);
  assert.equal(part.name,"Engine (truck engine, large)");assert.deepEqual(part.system.gas,{engine:"truckGasLarge",mods:["truckTurbo"]});assert.equal(part.system.durability.max,32);
  assert.deepEqual(part.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:61});
  assert.equal(partPurchaseQuote(part,{design:coach}).base,29500);
  assert.equal(engineMileage(part),8);
  // A car engine is not quoted for a bus, nor a truck engine for a car.
  assert.throws(()=>partPurchaseQuote(purchasedPlantPart(coach,"gas150"),{design:coach}),/A bus takes a truck power plant or a truck engine/);
  assert.throws(()=>partPurchaseQuote(part,{design:{...coach,body:"midsize",wheels:4}}),/fits only a bus/);
});

test("in play the truck turbocharger changes a bus's acceleration while its engine works",()=>{
  const engine=(mods,value=32)=>({type:"component",system:{kind:"plant",location:"frontPlant",durability:{value,max:32},gas:{engine:"truckGasLarge",mods}}});
  const actor=(speed,items,body="bus40")=>({system:{design:{body},speed,acceleration:2.5,topSpeed:150,turnState:{}},items:{contents:items}});
  const state={id:"e",turn:1};
  for(const [speed,gain] of [[0,2.5],[10,5],[37.5,5],[40,10],[-40,10]])assert.equal(ownLimits(actor(speed,[engine(["truckTurbo"])]),state).acceleration,gain,`${speed} mph`);
  // Without the part, with the engine destroyed, or with an electric plant, the plain steps hold.
  for(const items of [[engine([])],[engine(["truckTurbo"],0)],[{type:"component",system:{kind:"plant",durability:{value:20,max:20}}}]])assert.equal(ownLimits(actor(40,items),state).acceleration,5);
});

test("a transmission fault takes its loss off the step the bus has reached",()=>{
  const engine=(mods,turns)=>({type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:32,max:32},gas:{engine:"truckGasLarge",mods,faults:[{key:"transmission",turns}]}}});
  // The record's own acceleration is the standing-start 2.5 less the fault's 5 a turn: nothing.
  const actor=(speed,items)=>({system:{design:{body:"bus40"},speed,acceleration:0,topSpeed:140,turnState:{}},items:{contents:items}});
  const state={id:"e",turn:1},gain=(speed,mods,turns)=>ownLimits(actor(speed,[engine(mods,turns)]),state).acceleration;
  // One turn of the fault: the turbocharger's 10 mph step keeps 5; every smaller step is gone.
  assert.equal(gain(40,["truckTurbo"],1),5);assert.equal(gain(10,["truckTurbo"],1),0);assert.equal(gain(0,["truckTurbo"],1),0);
  assert.equal(gain(40,[],1),0);assert.equal(gain(40,["truckTurbo"],2),0);
});
