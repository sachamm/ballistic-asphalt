// SPDX-License-Identifier: GPL-3.0-only
// Turbo lag, the boost bottle and the combined turbocharger and supercharger (issue #28; Compendium 1990 pp. 52-53,
// 2036 Catalog Update p. 37, Dueltrack p. 7 for the refill).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {NITROUS,engineFaults,gasEngine} from "../module/rules/gasoline.mjs";
import {boostBottlePart,boostPhase,boostRefusal,boostSlowing,boostedLimits,bottleSpent,fullAcceleration,fullBottles,turboSpooled} from "../module/rules/engine-boost.mjs";
import {boostEndTurn} from "../module/services/engine-boost.mjs";
import {enginePartRequest} from "../module/services/purchases.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const COMPENDIUM="compendium-2e-1990",DUELTRACK="dueltrack-1986",CATALOG="catalog-2036-1986";
function dice(script) {
  const BaseRoll=Roll,queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const next=queues[this.formula]?.shift();if(next!==undefined){this.total=next;this.dice=[{results:[{result:next,active:true}]}];}return this;}};
}
const part=async(car,name,system)=>{await car.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return car.items.at(-1);};
// A car in an encounter with a 250 cubic inch engine, a full 10-gallon tank, acceleration 10 and top speed 100.
async function gasCar({mods=[],bottles=0}={}) {
  const person=driver("Driver"),car=vehicle("Gas car",person);game.actors.push(person,car);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;car.system.power={value:0,max:0};car.system.ignition={running:true,operation:{}};
  Object.assign(car.system,{acceleration:10,topSpeed:100,speed:0});
  const engine=await part(car,"Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},gas:{engine:"gas250",mods,faults:[]}});
  const tank=await part(car,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:8,max:8},gas:{tank:"armored",gallons:10,fuel:10,breached:false}});
  const fitted=[];for(let i=0;i<bottles;i++){await car.createEmbeddedDocuments("Item",[boostBottlePart()]);fitted.push(car.items.at(-1));}
  token(car,400,400,0);canvas.scene=scene;
  return {person,car,engine,tank,bottles:fitted};
}
// A whole turn passes with the car standing still, then it is put back at `speed`.
const nextTurn=async(car,speed)=>{car.system.speed=0;await phases(5);car.system.speed=speed;};

test("the rules: lag, the boost's five turns, what each adds, and the slowing afterwards",()=>{
  assert.equal(turboSpooled({encounter:"e",turn:3},{encounter:"e",turn:4}),true);
  for(const [record,now] of [[{encounter:"e",turn:2},{encounter:"e",turn:4}],[{encounter:"x",turn:3},{encounter:"e",turn:4}],[null,{encounter:"e",turn:1}],[{encounter:"e",turn:4},{encounter:"e",turn:4}]])assert.equal(turboSpooled(record,now),false);
  const record={encounter:"e",opened:3};
  assert.deepEqual([3,7,8].map(turn=>boostPhase(record,{encounter:"e",turn})),["active","active","over"]);
  assert.equal(boostPhase(record,{encounter:"x",turn:3}),"none");assert.equal(boostPhase(undefined,{encounter:"e",turn:3}),"none");
  const own={acceleration:10,topSpeed:100};
  assert.deepEqual(boostedLimits({...own,mods:["turbo"]}),{acceleration:10,topSpeed:100,notes:[]});
  assert.equal(boostedLimits({...own,mods:["turbo"],spooled:true}).acceleration,15);
  // The variable turbocharger and the supercharger have no lag to wait for; a spooled record adds nothing to them.
  assert.equal(boostedLimits({...own,mods:["variableTurbo","supercharger"],spooled:true}).acceleration,10);
  assert.equal(boostedLimits({...own,mods:["turboSupercharger"],speed:35}).acceleration,10);
  assert.equal(boostedLimits({...own,mods:["turboSupercharger"],speed:40}).acceleration,15);
  assert.equal(boostedLimits({...own,mods:["turboSupercharger"],speed:-40}).acceleration,15);
  assert.deepEqual(boostedLimits({...own,boosting:true}),{acceleration:20,topSpeed:150,notes:["boost bottle +10 mph"]});
  assert.deepEqual(boostedLimits({...own,mods:["turbo"],spooled:true,boosting:true}).acceleration,25);
  // An engine that cannot accelerate gains nothing but the top speed.
  assert.deepEqual(boostedLimits({acceleration:0,topSpeed:100,mods:["turbo"],spooled:true,boosting:true}),{acceleration:0,topSpeed:150,notes:[]});
  assert.equal(fullAcceleration({speed:20,target:30,...own}),true);
  assert.equal(fullAcceleration({speed:20,target:25,...own}),false);
  assert.equal(fullAcceleration({speed:20,target:20,...own}),false);
  assert.equal(fullAcceleration({speed:30,target:20,...own}),false);
  // The last step up to top speed counts, though it is smaller.
  assert.equal(fullAcceleration({speed:95,target:100,...own}),true);
  assert.equal(boostSlowing({speed:130,topSpeed:100}),120);assert.equal(boostSlowing({speed:105,topSpeed:100}),95);
  assert.equal(boostSlowing({speed:100,topSpeed:100}),null);
  // In reverse the top speed is a fifth: 20 mph for a 100 mph car.
  assert.equal(boostSlowing({speed:-30,topSpeed:100}),-20);assert.equal(boostSlowing({speed:-20,topSpeed:100}),null);
  assert.match(boostRefusal({bottles:0,phase:"none",fuel:5,running:true}),/no full boost bottle/);
  assert.match(boostRefusal({bottles:1,phase:"active",fuel:5,running:true}),/already open/);
  assert.match(boostRefusal({bottles:1,phase:"over",fuel:5,running:false}),/must be running/);
  assert.match(boostRefusal({bottles:1,phase:"none",fuel:0.5,running:true}),/burns 1 gallon/);
  assert.equal(boostRefusal({bottles:1,phase:"over",fuel:1,running:true}),"");
  const bottle=boostBottlePart();
  assert.deepEqual([bottle.system.kind,bottle.system.cost,bottle.system.weight,bottle.system.spaces],["boostBottle",NITROUS.cost,20,1]);
  assert.equal(fullBottles([bottle,{system:{...bottle.system,gas:{spent:true}}},{system:{...bottle.system,location:"cargo"}}]).length,1);
});

test("the combined unit: its price, weight and spaces, no power, and it is fitted alone",()=>{
  // A 250 cubic inch engine: $6,500, 715 lb, 5 spaces, 3,200 power factors.
  const engine=gasEngine("gas250",["turboSupercharger"]);
  assert.deepEqual([engine.cost,engine.weight,engine.spaces,engine.power,engine.mpg,engine.acceleration,engine.laggedAcceleration,engine.topSpeed],[10000,893.75,7,3200,28,5,0,20]);
  assert.deepEqual(engine.errors,[]);
  for(const other of ["turbo","variableTurbo","supercharger"])assert.match(gasEngine("gas250",["turboSupercharger",other]).errors.join(" "),/fit it alone/);
  assert.deepEqual(gasEngine("gas250",["turboSupercharger","headers","blueprinting"]).errors,[]);
});

test("a turbocharger adds its 5 mph only on the turn after one at full acceleration",async()=>{
  const {car}=await gasCar({mods:["turbo"]});
  await command("start");
  await assert.rejects(command("speed",car,{speed:15}),/Acceleration limit exceeded/);
  assert.match(await command("speed",car,{speed:10}),/speed 10 mph\./);
  assert.equal(car.system.turnState.turbo.turn>=0,true);
  await nextTurn(car,10);
  assert.match(await command("speed",car,{speed:25}),/speed 25 mph \(turbocharger \+5 mph\)/);
  // Easing off, even by 5 mph, loses it: the next turn is back to 10.
  await nextTurn(car,25);
  await command("speed",car,{speed:35});
  await nextTurn(car,35);
  await assert.rejects(command("speed",car,{speed:50}),/Acceleration limit exceeded/);
  await command("speed",car,{speed:45});
  await nextTurn(car,45);
  await command("speed",car,{speed:60});
  assert.equal(car.system.speed,60);
});

test("an engine without a plain turbocharger keeps no lag record",async()=>{
  const {car}=await gasCar({mods:["variableTurbo"]});
  await command("start");
  await command("speed",car,{speed:10});
  assert.equal(car.system.turnState.turbo,undefined);
  await nextTurn(car,10);
  await assert.rejects(command("speed",car,{speed:25}),/Acceleration limit exceeded/);
});

test("the combined unit gives 5 mph more from 40 mph",async()=>{
  const {car}=await gasCar({mods:["turboSupercharger"]});
  await command("start");
  car.system.speed=35;
  await assert.rejects(command("speed",car,{speed:50}),/Acceleration limit exceeded/);
  car.system.speed=40;
  assert.match(await command("speed",car,{speed:55}),/combined unit at 40 mph or more \+5 mph/);
});

test("opening a bottle uses a firing action, a gallon and the bottle, rolls a fault at -3, and lifts the limits",async()=>{
  const {car,person,engine,tank,bottles}=await gasCar({bottles:2});
  await command("start");
  // Two dice 9, at -3: the 6 row, a wear fault checked every 30 seconds.
  dice({"2d6":[9]});
  const report=await command("openBoostBottle",car,{person:person.id});
  assert.match(report,/Driver opens a boost bottle \(firing action\)\. For 5 turns, this one included: 10 mph more acceleration and a top speed of 150 mph\. 1 gallon of fuel used\./);
  assert.match(report,/fault table 2d6 9 - 3 = 6/);
  assert.equal(bottleSpent(bottles[0]),true);assert.equal(bottleSpent(bottles[1]),false);
  assert.equal(tank.system.gas.fuel,9);
  assert.deepEqual(engineFaults(engine).map(fault=>fault.key),["wearHalfMinute"]);
  assert.equal(typeof person.system.lastFired,"string");
  assert.equal(car.system.turnState.boost.encounter.length>0,true);
  assert.doesNotMatch(report,/cannot accelerate|no acceleration left/);
  await assert.rejects(command("openBoostBottle",car,{person:person.id}),/already used this turn's firing action/);
  // 20 mph in one turn, and past the engine's own top speed.
  await assert.rejects(command("speed",car,{speed:25}),/Acceleration limit exceeded/);
  assert.match(await command("speed",car,{speed:20}),/boost bottle \+10 mph/);
  await nextTurn(car,0);
  await assert.rejects(command("openBoostBottle",car,{person:person.id}),/already open; only one works at a time/);
  car.system.speed=100;
  await command("speed",car,{speed:120});
  assert.equal(car.system.speed,120);
});

test("a bottle that brings on a breakdown says the engine cannot accelerate",async()=>{
  const {car,person,engine}=await gasCar({bottles:1});
  await command("start");
  // Two sixes less 3: the 9 row would be cooling; 12 + 3 for the top row needs more, so script a grinding reroll.
  dice({"2d6":[10,12]});
  const report=await command("openBoostBottle",car,{person:person.id});
  assert.match(report,/fault table 2d6 10 - 3 = 7, grinding; second roll 2d6 12/);
  assert.match(report,/The engine is breaking down and cannot accelerate\./);
  assert.deepEqual(engineFaults(engine).map(fault=>fault.key),["breakdown"]);
  await assert.rejects(command("speed",car,{speed:10}),/breaking down and can no longer accelerate/);
});

test("a bottle is refused without fuel, without a running engine or without a full bottle",async()=>{
  const {car,person,tank,bottles}=await gasCar({bottles:1});
  await command("start");
  tank.system.gas.fuel=0.5;
  await assert.rejects(command("openBoostBottle",car,{person:person.id}),/must be running|burns 1 gallon/);
  tank.system.gas.fuel=5;car.system.ignition.running=false;
  await assert.rejects(command("openBoostBottle",car,{person:person.id}),/must be running/);
  car.system.ignition.running=true;bottles[0].system.gas.spent=true;
  await assert.rejects(command("openBoostBottle",car,{person:person.id}),/no full boost bottle/);
  assert.equal(person.system.lastFired||"","");assert.equal(tank.system.gas.fuel,5);
});

test("after the fifth turn the car loses 10 mph a turn until it is back at its top speed",async()=>{
  const {car}=await gasCar();
  car.system.turnState.boost={encounter:"duel",opened:3};car.system.speed=125;
  // Turns 3 to 7 are boosted; nothing happens at the end of turn 6.
  let update={};
  assert.deepEqual(boostEndTurn(car,{id:"duel",turn:6},update),[]);assert.deepEqual(update,{});
  update={};
  assert.match(boostEndTurn(car,{id:"duel",turn:7},update)[0],/the boost is over; it slows to 115 mph, toward its top speed of 100 mph \(no braking hazard\)/);
  assert.equal(update["system.speed"],115);
  // A greater slowing already in the update stands, and is not added to.
  update={"system.speed":95};assert.deepEqual(boostEndTurn(car,{id:"duel",turn:8},update),[]);assert.equal(update["system.speed"],95);
  assert.equal(update["system.turnState.boost"],null);
  // The step that brings it back under clears the record in the same update.
  car.system.speed=105;update={};boostEndTurn(car,{id:"duel",turn:9},update);assert.deepEqual(update,{"system.turnState.boost":null,"system.speed":95});
  car.system.speed=95;update={};assert.deepEqual(boostEndTurn(car,{id:"duel",turn:10},update),[]);assert.deepEqual(update,{"system.turnState.boost":null});
  // Reversing at 30 mph, over the 20 mph a 100 mph car may reverse at.
  car.system.speed=-30;update={};
  assert.match(boostEndTurn(car,{id:"duel",turn:8},update)[0],/slows to 20 mph, toward its top speed of 20 mph in reverse/);
  assert.deepEqual(update,{"system.turnState.boost":null,"system.speed":-20});
  // Another encounter's record is cleared too.
  car.system.speed=125;update={};boostEndTurn(car,{id:"other",turn:1},update);assert.deepEqual(update,{"system.turnState.boost":null});
});

// A built car with a 200 cubic inch engine and a 10-gallon tank, between encounters.
async function builtCar({funds=5000,mods=[],extra=async()=>{}}={}) {
  const p=driver("Mechanic"),a=vehicle("Gas car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.initialized=false;a.system.design.plant="gas200";a.system.design.engineMods=mods;
  for(const item of [...a.items])a.items.splice(a.items.indexOf(item),1);
  await command("fuelTank",a,{tank:"armored",gallons:10});await extra(a);await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a};
}

test("a bottle is added to a combustion design, bought through the services and refilled with Dueltrack",async()=>{
  allow(COMPENDIUM);
  const {a,p}=await builtCar({extra:car=>command("boostBottle",car)});
  const bottle=a.items.find(item=>item.system.kind==="boostBottle");
  assert.equal(bottle.name,"Boost bottle");
  // $500 and the 10% retrofit charge for a part the original design did not have in this number.
  const {quote}=enginePartRequest(a,{part:"boostBottle"});
  assert.equal(quote.base,500);
  assert.match(await command("purchaseEnginePart",a,{part:"boostBottle",person:p.id,tools:"garage"}),/Boost bottle/);
  bottle.system.gas.spent=true;
  await assert.rejects(command("service",a,{operation:"refillBoost"}),/Dueltrack/);
  allow(COMPENDIUM,DUELTRACK);
  const before=fundsBalance(a.system.service);
  assert.match(await command("service",a,{operation:"refillBoost"}),/refilled 1 boost bottle for \$200/);
  assert.equal(bottleSpent(bottle),false);assert.equal(fundsBalance(a.system.service),before-200);
  await assert.rejects(command("service",a,{operation:"refillBoost"}),/no used boost bottle/);
});

test("a bottle and the combined unit need their publications, and a bottle needs a combustion engine",async()=>{
  allow();
  const p=driver("Owner"),electric=vehicle("Electric car",p);game.actors.push(p,electric);electric.system.initialized=false;
  await assert.rejects(command("boostBottle",electric),/combustion engine as the design's power unit/);
  allow(COMPENDIUM);
  await assert.rejects(builtCar({mods:["turboSupercharger"]}),/2036 Catalog Update/);
  allow(COMPENDIUM,CATALOG);
  const {a}=await builtCar({mods:["turboSupercharger"]});
  assert.equal(a.system.initialized,true);
  // 20 mph over the same car without it.
  const plain=await builtCar();
  assert.equal(a.system.topSpeed>plain.a.system.topSpeed,true);
});
