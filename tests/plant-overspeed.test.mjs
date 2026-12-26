// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,gun} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {plantStrain,strainDamage,adjacentWeapons} from "../module/rules/plant-overspeed.mjs";
import {strainAtTurnEnd,plantBlast} from "../module/services/plant-overspeed.mjs";
beforeEach(resetGameplay);

async function setup({allow=true,gas=false,dp=10,weapons=false,stealth=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?allow:get(scope,key);
  const pilot=driver("Pat"),car=vehicle("Test car",pilot);
  game.actors.push(pilot,car);
  pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;
  token(car,400,400,0);canvas.scene=scene;
  const part=async(kind,extra)=>{await car.createEmbeddedDocuments("Item",[{name:kind,type:"component",system:{kind,location:"equipment",quantity:1,durability:{value:dp,max:dp},...extra}}]);return car.items.at(-1);};
  let front,rear;
  if(weapons){front=await gun(car);await gun(car);rear=car.items.at(-1);rear.system.mount="rear";}
  const plant=await part("plant",{location:"frontPlant",...(gas?{gas:{engine:"gas250"}}:{})});
  if(gas)await part("fuelTank",{gas:{tank:"armored",gallons:10,fuel:10,breached:false},durability:{value:8,max:8}});
  if(stealth)await command("preset",car,{preset:"stealthCar"});
  await command("start");
  Object.assign(car.system,{speed:100,acceleration:10,topSpeed:100});
  const set=(speed,pushPlant=true)=>command("speed",car,{speed,pushPlant});
  const next=async()=>{await command("skipMovement",car);return command("next");};
  const turn=async()=>{let report;do{report=await next();}while(encounter().phase!==1);return report;};
  return {pilot,car,plant,set,turn,next,front,rear};
}

test("electric damage bands start before the full 10 mph charge bands",()=>{
  assert.equal(plantStrain(100,100,false,false),null);
  assert.deepEqual([102.5,110,112.5,120].map(speed=>plantStrain(speed,100,false,false)),[
    {dice:1,power:0,modifier:0},{dice:1,power:1,modifier:0},{dice:2,power:1,modifier:0},{dice:2,power:2,modifier:0}
  ]);
  assert.equal(strainDamage([1,2,3,4,5,6]),4);
  assert.deepEqual(plantStrain(120,100,false,true),{dice:0,power:2,modifier:0});
  assert.deepEqual(plantStrain(120,100,true,false),{dice:0,power:0,modifier:6});
  assert.equal(plantStrain(122.5,100,true,false).modifier,7);
  assert.equal(plantStrain(122.5,100,true,true).modifier,0);
});

test("the option requires the book and does not bypass acceleration, reverse or stealth limits",async()=>{
  let f=await setup({allow:false});
  await assert.rejects(f.set(105),/does not allow/);
  resetGameplay();f=await setup({stealth:true});
  await assert.rejects(f.set(105,false),/powered limit/);
  await assert.rejects(f.set(105,"true"),/powered limit/);
  await assert.rejects(f.set(115),/Acceleration limit/);
  f.car.system.speed=-20;
  await assert.rejects(f.set(-25),/powered limit/);
  f.car.system.speed=50;
  f.car.system.turnState.stealth=encounter().id;
  await assert.rejects(f.set(55),/Switch off stealth/);
  assert.equal(f.plant.system.durability.value,10);
});

test("an explicit push persists while holding, slowing skips damage and returning to the limit ends it",async()=>{
  const {car,plant,set,turn}=await setup();
  const charge=car.system.power.value;
  assert.match(await set(110),/Plant strain/);
  await assert.rejects(set(115),/already changed/);
  assert.match(await turn(),/1 plant damage/);
  assert.equal(plant.system.durability.value,9);
  assert.equal(car.system.power.value,charge-1);
  await turn();
  assert.equal(plant.system.durability.value,8);
  await set(120);
  await turn();
  assert.equal(plant.system.durability.value,6);
  await set(115,false);
  assert.match(await turn(),/slowing, no strain roll/);
  assert.equal(plant.system.durability.value,6);
  assert.equal(car.system.power.value,charge-5);
  await set(100,false);
  await turn();
  assert.equal(car.system.turnState.overwork,null);
  assert.equal(plant.system.durability.value,6);
});

test("a passive excess speed does not opt the driver in",async()=>{
  const {car,plant,turn}=await setup();
  car.system.speed=115;
  const charge=car.system.power.value;
  await turn();
  assert.equal(plant.system.durability.value,10);
  assert.equal(car.system.power.value,charge);
});

test("a combustion engine gets a single fault roll using current speed and never spends beam charge",async()=>{
  const {car,plant,turn,set}=await setup({gas:true});
  const charge=car.system.power.value;
  await set(105);
  assert.match(await turn(),/fault table 2d6 6 \+ 6 = 12/);
  assert.equal(plant.system.durability.value,10);
  assert.equal(plant.system.gas.faults[0].key,"breakdown");
  assert.equal(car.system.power.value,charge);
});

test("only reducing a working plant to zero by strain sets up a local explosion for phase one",async()=>{
  const {car,pilot,plant,set,next,front,rear}=await setup({dp:1,weapons:true});
  await set(105);
  for(let i=0;i<4;i++)await next();
  assert.equal(plant.system.durability.value,1);
  assert.equal(car.system.burning,false);
  const report=await next();
  assert.match(report,/overworked plant explodes/);
  assert.equal(encounter().turn,2);assert.equal(encounter().phase,1);
  assert.equal(plant.system.durability.value,0);
  assert.equal(front.system.durability.value,2);
  assert.equal(rear.system.durability.value,3);
  assert.equal(pilot.system.health.value,2);
  assert.equal(car.system.burning,true);
  assert.equal(car.system.destroyed,false);
  assert.equal(car.system.turnState.plantBlast,null);
  assert.deepEqual(await plantBlast(car,encounter(),{}),[]);
  assert.deepEqual(adjacentWeapons([front,rear],{system:{location:"rearPlant"}}),[rear]);
});

test("a turn stamp protects the debit on retry and a refused save cannot report damage",async()=>{
  const {car,plant,set}=await setup();
  await set(110);
  const charge=car.system.power.value,update=car.update;
  car.update=async()=>null;
  const settle=()=>strainAtTurnEnd(car,encounter(),async()=>({total:4}));
  await assert.rejects(settle(),/not confirmed saved/);
  car.update=update;
  await settle();
  assert.deepEqual(await settle(),[]);
  assert.equal(car.system.power.value,charge-1);
  assert.equal(plant.system.durability.value,9);
});
