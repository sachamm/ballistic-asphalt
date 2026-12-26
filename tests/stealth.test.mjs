// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {stealthRefusal,stealthLimits,stealthOn} from "../module/rules/stealth.mjs";
import {speedLimits,surgeEndTurn,boostEndTurn} from "../module/services/engine-boost.mjs";
import {resetGameplay,vehicle,driver,token,command,scene,saved,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const carKit=PRESETS.stealthCar,smallKit=PRESETS.stealthCycle;
test("stealth sets are body-specific, installed once on the powered vehicle",()=>{
  for(const key of ["stealthCar","stealthCycle"])assert.deepEqual(equipmentGateFor(key).readyActions,["switchStealth"]);
  for(const body of ["midsize","van","pickup","formulaOne"])assert.equal(stealthRefusal([carKit],body),"");
  for(const body of ["cycleLight","trikeHeavy"]) {
    assert.equal(stealthRefusal([smallKit],body),"");
    assert.match(stealthRefusal([carKit],body),/body type/);
  }
  for(const body of ["bus30","cabOverEngine"])assert.match(stealthRefusal([carKit],body),/Oversized/);
  assert.match(stealthRefusal([{...smallKit.system,onSidecar:true}],"cycleHeavy"),/vehicle itself/);
  assert.match(stealthRefusal([{...carKit.system,quantity:2}],"luxury"),/only one/);
  assert.ok(construction({body:"luxury",items:[smallKit]}).errors.some(error=>error.includes("stealth equipment")));
  assert.equal(stealthRefusal([carKit,{...carKit.system,location:"cargo"}],"luxury"),"");
  assert.deepEqual(stealthLimits({topSpeed:105,acceleration:5}),{topSpeed:52.5,acceleration:2.5});
});

async function ready(...extras) {
  const p=driver("Pilot"),car=vehicle("Car",p);
  game.actors.push(p,car);p.system.seatedVehicle=car.uuid;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
  for(const preset of ["stealthCar",...extras])await command("preset",car,{preset});
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",quantity:1,durability:{value:10,max:10}}}]);
  Object.assign(car.system,{acceleration:10,topSpeed:100,speed:0});
  const counter=token(car,400,900,0);canvas.scene=scene;
  await command("start");
  return {p,car,counter,flip:on=>command("switchStealth",car,{on})};
}

test("switching stealth changes powered limits without spending a firing action or changing the build",async()=>{
  const {p,car,flip}=await ready();
  await assert.rejects(flip("on"),/Choose whether/);
  car.system.speed=52.5;
  await assert.rejects(flip(true),/Slow/);
  car.system.speed=-12.5;
  await assert.rejects(flip(true),/Slow/);
  car.system.speed=45;
  assert.match(await flip(true),/Top speed 50 mph, acceleration 5 mph.*2 inches.*closed door/);
  assert.equal(p.system.lastFired,"");
  assert.deepEqual([car.system.topSpeed,car.system.acceleration],[100,10]);
  await assert.rejects(flip(true),/already/);
  await assert.rejects(command("speed",car,{speed:52.5}),/powered limit/);
  await command("speed",car,{speed:50});
  assert.equal(car.system.speed,50);
  await flip(false);
  assert.equal(speedLimits(car,saved).topSpeed,100);
});

test("stealth carries across turns only for this encounter while the set works",async()=>{
  const {car,p,flip}=await ready();
  p.system.health.value=0;
  await assert.rejects(flip(true),/driver/);
  p.system.health.value=3;
  await flip(true);
  await phases(5);
  assert.equal(stealthOn(car,saved),true);
  assert.equal(stealthOn(car,{id:"another"}),false);
  await assert.rejects(command("speed",car,{speed:7.5}),/Acceleration limit/);
  car.items[0].system.durability.value=0;
  assert.equal(stealthOn(car,saved),false);
  await assert.rejects(flip(true),/no working/);
  await command("speed",car,{speed:10});
});

test("the switch checks that its document change was saved",async()=>{
  const {car,flip}=await ready();
  car.update=async()=>null;
  await assert.rejects(flip(true),/not saved/);
  assert.equal(stealthOn(car,saved),false);
});

test("stealth halves overdrive and temporary surge limits after their bonuses",async()=>{
  const {car,p,flip}=await ready("overdrive","capacitor");
  await flip(true);
  assert.match(await command("switchOverdrive",car,{on:true,person:p.id}),/Top speed 60 mph, acceleration 2.5 mph/);
  await phases(5);
  assert.match(await command("triggerCapacitors",car,{person:p.id}),/top speed of 70 mph/);
  assert.equal(speedLimits(car,saved).acceleration,5);
  car.system.speed=70;
  const patch={};surgeEndTurn(car,{...saved,turn:saved.turn+3},patch);
  assert.equal(patch["system.speed"],60);
});

test("a boost bottle and turbocharger add their gains before stealth, including the slowing after boost",async()=>{
  const {car,flip}=await ready();
  const engine=car.items.find(item=>item.system.kind==="plant");
  await engine.update({"system.gas":{engine:"gas250",mods:["turbo"],faults:[]}});
  await flip(true);
  car.system.turnState.boost={encounter:saved.id,opened:1};
  car.system.turnState.turbo={encounter:saved.id,turn:1};
  const limits=speedLimits(car,{...saved,turn:2});
  assert.deepEqual([limits.topSpeed,limits.acceleration],[75,12.5]);
  car.system.speed=60;
  const patch={};boostEndTurn(car,{...saved,turn:6},patch);
  assert.equal(patch["system.speed"],50);
});

test("tire noise follows the actual D of hazards and maneuvers",async()=>{
  const {car,counter,flip}=await ready();
  car.system.speed=20;
  await flip(true);
  assert.match(await command("hazard",car,{difficulty:3}),/tire noise carries 3 inches/);
  assert.match(await command("move",car,{kind:"bend",angle:15,distance:1,tokenUuid:counter.uuid}),/tire noise carries 1 inch/);
  await flip(false);
  assert.doesNotMatch(await command("hazard",car,{difficulty:1}),/tire noise/);
});

test("anti-lock braking takes one off the combined wet-road difficulty for hearing",async()=>{
  const {car,flip}=await ready("brakeControl");
  car.system.speed=30;car.system.handling=9;car.system.conditions={surface:"paved",weather:"heavyRain",bank:"flat"};
  await flip(true);
  assert.match(await command("speed",car,{speed:5}),/tire noise carries 4 inches/);
  assert.equal(car.system.handling,5);
});

for(const abs of [true,false])test(`braking by 25 mph ${abs?"with":"without"} working ABS reports the adjusted range`,async()=>{
  const {car,flip}=await ready(...(abs?["brakeControl"]:[]));
  car.system.speed=30;car.system.handling=9;
  await flip(true);
  assert.match(await command("speed",car,{speed:5}),new RegExp(`tire noise carries ${abs?2:3} inches`));
  assert.equal(car.system.handling,6,"dry braking remains D3");
});
