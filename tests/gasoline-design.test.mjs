// SPDX-License-Identifier: GPL-3.0-only
// Designing and building a vehicle with a combustion engine (Compendium 1990 pp. 52-53, 55, 83; issue #28, step 4).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner} from "./support/gameplay-fixture.mjs";
import {construction,isPlantKey,plantPrice} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {beamBatteryPart,fuelTankPart,gasEngineOf,gasPerformance,tankState} from "../module/rules/gasoline.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const base={body:"midsize",chassis:"standard",suspension:"heavy",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const tank=(type="light",gallons=15,extra={})=>{const part=fuelTankPart(type,gallons);return {...part,system:{...part.system,...extra}};};
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};

test("a combustion engine prices, weighs and powers the design by its own table",()=>{
  // Body 1,600 + engine 480 + four 30 lb tires + 50 armor points at 8 lb + driver 150 + 15 lb of tank + 90 lb of fuel.
  const car=construction({...base,plant:"gas200",items:[tank()]});
  assert.deepEqual(car.errors,[]);
  assert.equal(car.weight,1600+480+120+400+150+15+90);
  // Body 600 with heavy suspension x2.5, engine 5,500, tires 200, armor 800, tank 15 x $2, fuel 15 x $40.
  assert.equal(car.cost,600*2.5+5500+200+800+30+600);
  // Engine 4 spaces, driver 2, and a 15-gallon tank's one space.
  assert.equal(car.usedSpaces,7);assert.equal(car.plantDP,12);assert.equal(car.power,2500);
  assert.deepEqual({acceleration:car.acceleration,topSpeed:car.topSpeed},gasPerformance(2500,car.weight));
  assert.equal(car.topSpeed,110);
  assert.deepEqual(car.engine,{mods:[],mpg:35,laggedAcceleration:0,tankGallons:15});
  // No battery, no power units for beam weapons; each battery gives 100.
  assert.equal(car.powerCapacity,0);
  assert.equal(construction({...base,plant:"gas200",items:[tank(),beamBatteryPart(),beamBatteryPart()]}).powerCapacity,200);
  // An electric design is unchanged and reports no engine.
  const electric=construction({...base,plant:"car3"});
  assert.equal(electric.engine,undefined);assert.equal(electric.powerCapacity,250);assert.equal(electric.topSpeed,137.5);
});

test("tanks share their space: none to 5 gallons, then one for each 10 gallons or part",()=>{
  const spaces=items=>construction({...base,plant:"gas200",items}).usedSpaces-6;
  assert.equal(spaces([tank("light",5)]),0);
  assert.equal(spaces([tank("light",6)]),1);
  assert.equal(spaces([tank("light",15)]),1);
  assert.equal(spaces([tank("light",16)]),2);
  // Two tanks count together: 5 + 5 gallons take one space, not none.
  assert.equal(spaces([tank("light",5),tank("armored",5)]),1);
});

test("engine modifications change the engine's price, power and acceleration in the design",()=>{
  const plain=construction({...base,plant:"gas200",items:[tank()]}),blown=construction({...base,plant:"gas200",engineMods:["supercharger"],items:[tank()]});
  // +40% power, $3,000 and $1 for each added power factor, a fifth more engine weight, one more space.
  assert.equal(blown.power,3500);assert.equal(blown.cost-plain.cost,3000+1000);assert.equal(blown.weight-plain.weight,96);assert.equal(blown.usedSpaces-plain.usedSpaces,1);
  // The supercharger's 5 mph always applies; a plain turbocharger's waits for turbo lag and is only reported.
  assert.equal(blown.acceleration,gasPerformance(3500,blown.weight).acceleration+5);
  const turbo=construction({...base,plant:"gas200",engineMods:["turbo"],items:[tank()]});
  assert.equal(turbo.acceleration,gasPerformance(turbo.power,turbo.weight).acceleration);assert.equal(turbo.engine.laggedAcceleration,5);
  assert.equal(plantPrice("gas200",["supercharger"]),5500+3000+1000);assert.equal(plantPrice("car3"),PLANTS.car3[0]);
  assert.equal(isPlantKey("gas200"),true);assert.equal(isPlantKey("car3"),true);assert.equal(isPlantKey("gas999"),false);
});

test("the design refuses what the engine rules refuse",()=>{
  const errors=design=>construction({...base,...design}).errors;
  assert.deepEqual(errors({plant:"gas200"}),["A combustion engine needs an installed fuel tank."]);
  assert.deepEqual(errors({plant:"gas200",items:[tank("light",15,{location:"cargo"})]}),["Install a fuel tank in the vehicle, not in cargo.","A combustion engine needs an installed fuel tank."]);
  assert.deepEqual(errors({plant:"car3",items:[tank("light",100,{location:"cargo"})]}),["Install a fuel tank in the vehicle, not in cargo."]);
  // An electric plant reads no modifications: a list left from an engine the design no longer names changes nothing.
  assert.deepEqual(construction({...base,plant:"car3",engineMods:["headers"]}),construction({...base,plant:"car3"}));
  assert.ok(errors({plant:"gas100",engineMods:["supercharger"],items:[tank()]}).includes("A supercharger needs an engine of at least 150 cubic inches."));
  assert.ok(errors({plant:"gas200",engineMods:["turbo","variableTurbo"],items:[tank()]}).includes("Fit only one turbocharger system."));
  assert.ok(errors({plant:"gas200",items:[{...tank(),system:{...tank().system,gas:{tank:"light"}}}]}).includes("A fuel tank needs a type and a whole number of gallons."));
  assert.ok(errors({plant:"gas200",items:[tank(),{...beamBatteryPart(),system:{...beamBatteryPart().system,location:"cargo"}}]}).includes("Install a laser battery in the vehicle, not in cargo."));
  assert.throws(()=>construction({...base,plant:"gas999"}),/plant/);
  assert.ok(construction({body:"cycleHeavy",chassis:"standard",suspension:"heavy",tire:"standard",plant:"gas50",sidecar:"lightSidecar",armor:{front:5,rear:5},items:[tank("light",5),tank("light",5,{onSidecar:true})]}).errors.includes("Install fuel tanks and laser batteries in the main vehicle, not on a sidecar."));
  assert.throws(()=>construction({...base,plant:"gas200",engineMods:["wings"],items:[tank()]}),/engine modification/);
  // A cycle may take an engine that fits it.
  assert.deepEqual(construction({body:"cycleHeavy",chassis:"standard",suspension:"heavy",tire:"standard",plant:"gas50",armor:{front:5,rear:5},items:[tank("light",5)]}).errors,[]);
});

test("new tank and battery parts carry their publication and page",()=>{
  const part=fuelTankPart("armored",10);
  assert.equal(part.name,"Armored fuel tank, 10 gal");
  assert.deepEqual(tankState(part),{type:"armored",gallons:10,dp:8,breached:false,fuel:10});
  assert.equal(validSource(part.flags["ballistic-asphalt"].source),true);assert.equal(part.flags["ballistic-asphalt"].source.page,52);
  assert.equal(beamBatteryPart().flags["ballistic-asphalt"].source.page,83);
  assert.throws(()=>fuelTankPart("glass",10),/fuel tank/);assert.throws(()=>fuelTankPart("light",2.5),/Tank capacity/);assert.throws(()=>fuelTankPart("light","10"),/Tank capacity/);
});

test("a combustion-engined car is designed and built only where the GM allows the publication",async()=>{
  const person=driver("Driver"),car=vehicle("Gas car",person);game.actors.push(person,car);
  car.system.initialized=false;car.system.design.plant="gas200";car.system.design.engineMods=["headers"];
  for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.plant="car3";allow(true);
  await assert.rejects(command("fuelTank",car,{tank:"light",gallons:15}),/Choose a combustion engine as the design's power unit first/);
  await assert.rejects(command("beamBattery",car),/Choose a combustion engine/);
  car.system.design.plant="gas200";allow(false);
  await assert.rejects(command("fuelTank",car,{tank:"light",gallons:15}),/which this world does not allow/);
  await assert.rejects(command("beamBattery",car),/which this world does not allow/);
  await assert.rejects(command("build",car),/A combustion engine comes from Compendium, second edition \(1990\), which this world does not allow/);
  allow(true);
  await assert.rejects(command("build",car),/needs an installed fuel tank/);
  assert.match(await command("fuelTank",car,{tank:"light",gallons:15}),/Light fuel tank, 15 gal installed on Gas car, full/);
  await command("beamBattery",car);
  assert.match(await command("build",car),/Initialized Gas car/);
  const engine=gasEngineOf(car.items.contents);
  assert.deepEqual(engine.system.gas,{engine:"gas200",mods:["headers"]});assert.equal(engine.system.durability.max,12);
  assert.equal(car.system.power.max,100);assert.equal(car.system.installedPlant,"gas200");
  assert.equal(car.system.topSpeed,construction({...car.system.design,armor:Object.fromEntries(Object.entries(car.system.armor).map(([face,value])=>[face,value.max])),items:car.items.contents}).topSpeed);
  // Hiding the publication later leaves the built car working: it rebuilds without complaint.
  allow(false);
  assert.match(await command("build",car),/Recalculated Gas car/);
  // After the first build parts are added only through the paid services.
  allow(true);game.user=owner;
  await assert.rejects(command("fuelTank",car,{tank:"light",gallons:5}),/paid|purchase|GM/i);
});

test("a built engine keeps its modifications unless a paid engine change sets others",async()=>{
  const {plantPurchaseRequest}=await import("../module/services/purchases.mjs");
  const person=driver("Driver"),car=vehicle("Gas car",person);game.actors.push(person,car);
  car.system.initialized=false;car.system.design.plant="gas200";car.system.design.engineMods=["headers"];
  for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  allow(true);
  await command("fuelTank",car,{tank:"light",gallons:15});await command("build",car);
  car.system.design.engineMods=["headers","blueprinting"];
  await assert.rejects(command("build",car),/Engine modifications are fixed once the vehicle is built/);
  car.system.design.engineMods=["headers"];
  assert.match(await command("build",car),/Recalculated/);
  // With the engine out, a replacement is offered with the design's modifications (tests/engine-purchase.test.mjs).
  const engine=gasEngineOf(car.items.contents);car.items.splice(car.items.indexOf(engine),1);
  assert.deepEqual(plantPurchaseRequest(car).part.system.gas,{engine:"gas200",mods:["headers"]});
});

test("a damaged tank's repair is priced from the tank, and an engine's from the engine with its modifications",async()=>{
  const {fuelTankPrice}=await import("../module/rules/gasoline.mjs");
  // An armored 10-gallon tank costs $250 empty; its item carries no price of its own.
  const part=fuelTankPart("armored",10);
  assert.equal(part.system.cost,0);assert.equal(fuelTankPrice(part),250);
  assert.throws(()=>fuelTankPrice({system:{kind:"fuelTank",gas:{}}}),/fuel tank/);
  // Both repair paths read these prices rather than the item's empty cost field.
  const {readFileSync}=await import("node:fs");
  for(const file of ["../module/rules/service-readiness.mjs","../module/services/maintenance.mjs"]) {
    const source=readFileSync(new URL(file,import.meta.url),"utf8");
    assert.match(source,/fuelTankItem\(item\)\?fuelTankPrice\(item\)/,file);assert.match(source,/plantPrice\([a-z.]*system\.design\.plant,/,file);
  }
});

test("fitting a power unit sets the design's engine modifications to that unit's: none for an electric one",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../module/services/inventory-service.mjs",import.meta.url),"utf8");
  assert.match(source,/plantType\?\{\.\.\.originalEngineRecord\(actor\),"system\.design\.engineMods":plantMods\(stock\),"system\.design\.plant":plantType/);
  assert.match(source,/const plantMods=stock=>isGasEngine\(plantTypeOf\(stock\)\)&&/);
});
