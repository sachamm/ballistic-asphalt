// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 50: charge used on trips, and paid recharges.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test,beforeEach} from "node:test";
import {driver,vehicle,command,scene,token,resetGameplay} from "./support/gameplay-fixture.mjs";
import {rechargeCost,tripPower,powerRange} from "../module/rules/power-supply.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";

beforeEach(resetGameplay);

test("a full charge lasts 100 miles at top speed and longer when slower",()=>{
  assert.equal(tripPower({max:200,topSpeed:100,speed:100,miles:100}),200);
  assert.equal(tripPower({max:200,topSpeed:100,speed:60,miles:100}),120);
  assert.equal(tripPower({max:200,topSpeed:100,speed:50,miles:1}),1);
  assert.equal(tripPower({max:250,topSpeed:97.5,speed:65,miles:30}),50);
  assert.equal(powerRange({value:200,max:200,topSpeed:100,speed:60}),166);assert.equal(powerRange({value:50,max:200,topSpeed:100,speed:100}),25);
  assert.throws(()=>tripPower({max:200,topSpeed:100,speed:105,miles:1}),/top speed or slower/);
  for(const bad of [0,-1,NaN,Infinity])assert.throws(()=>tripPower({max:200,topSpeed:100,speed:50,miles:bad}));
});

test("a recharge costs a dollar for five units",()=>{
  assert.equal(rechargeCost({value:0,max:200}),40);assert.equal(rechargeCost({value:197,max:200}),0.6);assert.equal(rechargeCost({value:200,max:200}),0);
});

async function electric({value=200,funds=100,plant=10}={}) {
  const p=driver("Driver"),a=vehicle("Car",p);game.actors.push(p,a);
  if(plant!=null)await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:plant,max:10}}}]);
  a.system.topSpeed=100;a.system.power={value,max:200};a.system.service={minutes:0,log:[],salvaged:[],replacements:[]};
  if(funds)await command("adjustServiceFunds",a,{amount:funds,note:"Start"});
  return {p,a,left:()=>fundsBalance(a.system.service),trip:(miles,speed)=>command("service",a,{operation:"trip",miles,speed}),recharge:()=>command("service",a,{operation:"recharge"})};
}

test("a trip uses charge and a recharge pays to fill it",async()=>{
  const f=await electric();
  assert.match(await f.trip(50,60),/50 miles at 60 mph, 60 power units; 140 of 200 left, 50 minutes/);assert.equal(f.a.system.power.value,140);assert.equal(f.left(),100);assert.equal(f.a.system.service.minutes,0);
  assert.match(await f.recharge(),/recharged 60 power units for \$12 in 10 minutes/);assert.equal(f.a.system.power.value,200);assert.equal(f.left(),88);assert.equal(f.a.system.service.minutes,10);
  assert.deepEqual(f.a.system.service.log.slice(-2).map(entry=>[entry.operation,entry.cost]),[["trip",0],["recharge",12]]);
});

for(const [name,options,act,reason] of [
  ["a trip past the charge",{value:20},f=>f.trip(50,100),/needs 100 power units and 20 are left: about 10 miles at 100 mph/],
  ["a trip above top speed",{},f=>f.trip(5,120),/top speed or slower/],
  ["a trip with no distance",{},f=>f.trip(0,50),/Miles/],
  ["recharging a full unit",{},f=>f.recharge(),/fully charged/],
  ["a recharge without the money",{value:0,funds:39},f=>f.recharge(),/requires \$40/],
  ["a destroyed power unit",{value:0,plant:0},f=>f.recharge(),/no working power unit/],
  ["a vehicle without a power unit",{plant:null},f=>f.trip(5,50),/no working power unit/]
])test(`refused: ${name}`,async()=>{const f=await electric(options),before=structuredClone(f.a.system);await assert.rejects(act(f),reason);assert.deepEqual(f.a.system,before);});

test("neither can be done during an encounter",async()=>{
  const f=await electric({value:50});token(f.a,0,0,0);canvas.scene=scene;await command("start");
  await assert.rejects(f.recharge(),/between encounters/);await assert.rejects(f.trip(5,50),/between encounters/);assert.equal(f.a.system.power.value,50);
});

test("the vehicle sheet offers both under Campaign service",()=>{
  const sheet=readFileSync("templates/record-sheet.hbs","utf8");
  for(const name of ["recordTrip","rechargePower","tripMiles","tripSpeed"])assert.ok(sheet.includes(name),name);
  // Both trip services accept a positive fractional mile. The native number
  // inputs must not mark a half-mile trip invalid before the request.
  const distances=sheet.match(/<input[^>]*data-input="tripMiles"[^>]*>/g);
  assert.equal(distances.length,2);
  for(const field of distances) {
    assert.equal(Number(field.match(/min="([^"]+)"/)[1]),Number.EPSILON);
    assert.match(field,/step="any"/);
  }
});
