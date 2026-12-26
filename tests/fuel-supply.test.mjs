// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990) pp. 52 and 83: fuel burned on a trip, a refuel and a beam battery recharge (issue #28).
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test,beforeEach} from "node:test";
import {driver,vehicle,command,scene,token,resetGameplay} from "./support/gameplay-fixture.mjs";
import {tripFuel,fuelRange,drawFuel,refuel,batteryRecharge,engineMileage,usableTanks,workingBatteries,fuelSupplyView} from "../module/rules/fuel-supply.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";

beforeEach(resetGameplay);

test("a trip burns its miles over the mileage at that speed",()=>{
  // 28 mpg at 60 mph cruising (top speed 100): 56 miles is two gallons.
  assert.deepEqual(tripFuel({mpg:28,topSpeed:100,speed:60,miles:56}),{mpg:28,gallons:2});
  // Each full 10 mph faster takes a tenth of the base off, rounded down: 28 x 0.6 = 16.8, so 16.
  assert.deepEqual(tripFuel({mpg:28,topSpeed:100,speed:100,miles:16}),{mpg:16,gallons:1});
  // Slower is better, up to 120% of the base: 33 mpg.
  assert.equal(tripFuel({mpg:28,topSpeed:100,speed:30,miles:33}).mpg,33);
  // Rounded up to a hundredth of a gallon, and never nothing.
  assert.equal(tripFuel({mpg:28,topSpeed:100,speed:60,miles:1}).gallons,0.04);
  assert.equal(tripFuel({mpg:80,topSpeed:100,speed:60,miles:0.1}).gallons,0.01);
  assert.equal(fuelRange({fuel:2.5,mpg:28,topSpeed:100,speed:60}),70);
  assert.throws(()=>tripFuel({mpg:28,topSpeed:100,speed:105,miles:1}),/top speed or slower/);
  for(const bad of [0,-1,NaN,Infinity])assert.throws(()=>tripFuel({mpg:28,topSpeed:100,speed:60,miles:bad}));
});

test("fuel is drawn from the tanks in order and bought at $40 a gallon",()=>{
  const tanks=[{id:"a",gallons:10,fuel:1.5},{id:"b",gallons:5,fuel:5}];
  assert.deepEqual(drawFuel(tanks,2),[{id:"a",fuel:0},{id:"b",fuel:4.5}]);
  assert.deepEqual(drawFuel(tanks,0.25),[{id:"a",fuel:1.25}]);
  assert.throws(()=>drawFuel(tanks,6.51),/do not hold/);
  assert.deepEqual(refuel(tanks),{changes:[{id:"a",fuel:10}],gallons:8.5,cost:340});
  assert.deepEqual(refuel(tanks,0.35),{changes:[{id:"a",fuel:1.85}],gallons:0.35,cost:14});
  assert.deepEqual(refuel([{id:"a",gallons:10,fuel:9},{id:"b",gallons:5,fuel:0}],3),{changes:[{id:"a",fuel:10},{id:"b",fuel:2}],gallons:3,cost:120});
  assert.throws(()=>refuel(tanks,9),/room for 8.5 gallons/);
  assert.throws(()=>refuel([{id:"a",gallons:10,fuel:10}]),/full/);
  assert.throws(()=>refuel(tanks,0),/Gallons/);
  // Room is what each tank can take to the hundredth: a sliver under a hundredth is not room.
  assert.throws(()=>refuel([{id:"a",gallons:10,fuel:9.996},{id:"b",gallons:10,fuel:9.996}]),/full/);
});

test("a beam battery recharge is $10 and two minutes a battery",()=>{
  assert.deepEqual(batteryRecharge(1),{cost:10,minutes:2});assert.deepEqual(batteryRecharge(2),{cost:20,minutes:4});
  assert.throws(()=>batteryRecharge(0));
});

const part=async(car,name,system)=>{await car.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return car.items.at(-1);};
// A car with a 250 cubic inch engine (28 mpg), top speed 100 mph, and a 10-gallon tank.
async function gasCar({fuel=10,funds=500,battery=false,mods,engineDp=14}={}) {
  const p=driver("Driver"),a=vehicle("Gas car",p);game.actors.push(p,a);
  a.system.topSpeed=100;a.system.power={value:0,max:0};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  const engine=await part(a,"Engine",{kind:"plant",location:"frontPlant",durability:{value:engineDp,max:14},gas:{engine:"gas250",...(mods?{mods}:{})}});
  const tank=await part(a,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:8,max:8},gas:{tank:"armored",gallons:10,fuel,breached:false}});
  if(battery){await part(a,"Laser battery",{kind:"laserBattery",location:"equipment",durability:{value:1,max:1}});a.system.power={value:40,max:100};}
  if(funds)await command("adjustServiceFunds",a,{amount:funds,note:"Start"});
  const service=payload=>command("service",a,payload);
  return {p,a,engine,tank,left:()=>fundsBalance(a.system.service),trip:(miles,speed)=>service({operation:"trip",miles,speed}),refuel:gallons=>service({operation:"refuel",gallons}),recharge:()=>service({operation:"recharge"})};
}

test("a trip burns fuel and a refuel pays to fill the tank",async()=>{
  const f=await gasCar();
  assert.match(await f.trip(56,60),/56 miles at 60 mph, 2 gallons at 28 mpg; 8 of 10 gallons left, 56 minutes/);
  assert.equal(f.tank.system.gas.fuel,8);assert.equal(f.left(),500);assert.equal(f.a.system.service.minutes,0);
  assert.match(await f.refuel(0.5),/bought 0.5 gallons of fuel for \$20; 8.5 of 10 gallons aboard/);assert.equal(f.left(),480);
  assert.match(await f.refuel(""),/bought 1.5 gallons of fuel for \$60; 10 of 10 gallons aboard/);
  assert.equal(f.tank.system.gas.fuel,10);assert.equal(f.left(),420);assert.equal(f.a.system.service.minutes,0);
  assert.deepEqual(f.a.system.service.log.slice(-3).map(entry=>[entry.operation,entry.cost]),[["trip",0],["refuel",20],["refuel",60]]);
});

test("an engine's modifications change its mileage, and fuel comes from every usable tank",async()=>{
  const f=await gasCar({mods:["carburetor","supercharger"],fuel:1,funds:600});
  assert.equal(engineMileage(f.engine),25);
  const second=await part(f.a,"Second tank",{kind:"fuelTank",location:"equipment",durability:{value:2,max:4},gas:{tank:"baffled",gallons:5,fuel:3,breached:true}});
  await part(f.a,"Stowed tank",{kind:"fuelTank",location:"cargo",durability:{value:2,max:2},gas:{tank:"light",gallons:5,fuel:5,breached:false}});
  await part(f.a,"Lost tank",{kind:"fuelTank",location:"equipment",durability:{value:0,max:2},gas:{tank:"light",gallons:5,fuel:0,breached:true}});
  assert.deepEqual(usableTanks(f.a.items.contents).map(tank=>tank.fuel),[1,3]);
  assert.match(await f.trip(50,60),/2 gallons at 25 mpg; 2 of 15 gallons left/);
  assert.equal(f.tank.system.gas.fuel,0);assert.equal(second.system.gas.fuel,2);
  // A breached tank that still has DP can be filled; the stowed and the destroyed ones are left alone.
  assert.match(await f.refuel(),/bought 13 gallons of fuel for \$520/);
  assert.equal(second.system.gas.fuel,5);assert.equal(f.a.items.contents.at(-2).system.gas.fuel,5);assert.equal(f.a.items.contents.at(-1).system.gas.fuel,0);
});

test("a beam battery is recharged for a flat price",async()=>{
  const f=await gasCar({battery:true});
  assert.equal(workingBatteries(f.a.items.contents),1);
  assert.match(await f.recharge(),/recharged the laser battery \(60 power units\) for \$10 in 2 minutes/);
  assert.equal(f.a.system.power.value,100);assert.equal(f.left(),490);assert.equal(f.a.system.service.minutes,2);
  await assert.rejects(f.recharge(),/fully charged/);
});

for(const [name,options,act,reason] of [
  ["a trip past the fuel",{fuel:1},f=>f.trip(56,60),/needs 2 gallons and 1 are left: about 28 miles at 60 mph/],
  ["a trip above top speed",{},f=>f.trip(5,120),/top speed or slower/],
  ["a trip with no distance",{},f=>f.trip(0,50),/Miles/],
  ["a trip on a destroyed engine",{engineDp:0},f=>f.trip(5,50),/no working engine/],
  ["refuelling full tanks",{},f=>f.refuel(),/tanks are full/],
  ["more fuel than there is room for",{fuel:8},f=>f.refuel(3),/room for 2 gallons/],
  ["a refuel that is not a number",{fuel:8},f=>f.refuel("lots"),/Gallons/],
  ["a refuel without the money",{fuel:0,funds:399},f=>f.refuel(),/require \$400/],
  ["a recharge with no laser battery",{},f=>f.recharge(),/no working laser battery/]
])test(`refused: ${name}`,async()=>{const f=await gasCar(options),before=structuredClone(f.a.system),fuel=f.tank.system.gas.fuel;await assert.rejects(act(f),reason);assert.deepEqual(f.a.system,before);assert.equal(f.tank.system.gas.fuel,fuel);});

test("a stalled or ruined engine drives nowhere, but its tanks can still be filled",async()=>{
  const f=await gasCar({fuel:4});
  f.engine.system.gas.stalled=true;await assert.rejects(f.trip(5,50),/has stopped/);
  f.engine.system.gas.stalled=false;f.engine.system.gas.ruined=true;await assert.rejects(f.trip(5,50),/no working engine/);
  assert.match(await f.refuel(1),/5 of 10 gallons aboard/);
});

test("a destroyed battery cannot be recharged",async()=>{
  const f=await gasCar({battery:true});f.a.items.contents.at(-1).system.durability.value=0;
  await assert.rejects(f.recharge(),/no working laser battery/);assert.equal(f.a.system.power.value,40);
});

test("an electric vehicle takes no fuel and its recharge is unchanged",async()=>{
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);
  await part(a,"Plant",{kind:"plant",location:"frontPlant",durability:{value:10,max:10}});
  a.system.topSpeed=100;a.system.power={value:100,max:200};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  await command("adjustServiceFunds",a,{amount:100,note:"Start"});
  await assert.rejects(command("service",a,{operation:"refuel"}),/Only a combustion-engined vehicle/);
  assert.match(await command("service",a,{operation:"recharge"}),/recharged 100 power units for \$20 in 10 minutes/);
  assert.equal(fuelSupplyView(a.system,a.items.contents),null);
});

test("none of it can be done during an encounter",async()=>{
  const f=await gasCar({fuel:5,battery:true});token(f.a,0,0,0);canvas.scene=scene;await command("start");
  for(const act of [f.refuel(),f.trip(5,50),f.recharge()])await assert.rejects(act,/between encounters/);
  assert.equal(f.tank.system.gas.fuel,5);assert.equal(f.a.system.power.value,40);
});

test("a save that does not take is reported, not claimed",async()=>{
  const f=await gasCar({fuel:5}),update=f.a.update.bind(f.a);
  f.a.update=async()=>null;
  await assert.rejects(f.refuel(),/not confirmed|could not|refused/i);
  f.a.update=update;assert.equal(f.tank.system.gas.fuel,5);assert.equal(f.left(),500);
});

test("the vehicle sheet shows fuel, its price and the battery under Campaign service",async()=>{
  const f=await gasCar({fuel:4,battery:true});
  assert.deepEqual(fuelSupplyView(f.a.system,f.a.items.contents),{speed:100,cruising:60,mpg:28,fuel:4,capacity:10,room:6,full:false,tanks:1,refuelCost:240,canDrive:true,battery:{full:false,cost:10,minutes:2}});
  f.tank.system.gas.tank="unknown";
  assert.match(fuelSupplyView(f.a.system,f.a.items.contents).error,/cannot be read/);
  const sheet=readFileSync("templates/record-sheet.hbs","utf8");
  for(const name of ["refuelTanks","refuelGallons","data-fuel-supply","fuelSupply.battery"])assert.ok(sheet.includes(name),name);
});
