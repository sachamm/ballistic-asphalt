// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {CARGO_SPARE_CASE} from "./fixtures/classic-2014-construction.mjs";
beforeEach(resetGameplay);
test("building a checked full-interior wagon admits its packed spare and preserves the source-derived limits",async()=>{
  const pilot=driver("Pilot"),car=vehicle("Original cargo design",pilot);game.actors.push(pilot,car);
  car.system.design={...car.system.design,body:"wagon",chassis:"standard",suspension:"light",plant:"car3",tire:"standard",wheels:4};
  for(const side of Object.values(car.system.armor))Object.assign(side,{value:0,max:0,metal:0,metalMax:0});
  await car.createEmbeddedDocuments("Item",CARGO_SPARE_CASE.input.items.map((item,i)=>({...item,name:`Original load ${i+1}`,system:{...item.system,durability:{value:3,max:3}}})));
  const spare=car.items.at(-1),spareBefore=spare.toObject();
  const report=await command("build",car);assert.match(report,/4635 lb, \$15550/);
  for(const [field,value]of Object.entries(CARGO_SPARE_CASE.expected))assert.equal(designFor(car)[field],value,field);
  assert.equal(car.system.acceleration,5);assert.equal(car.system.topSpeed,107.5);assert.equal(car.system.power.max,250);assert.equal(car.system.tires.length,4);
  assert.deepEqual(spare.toObject(),spareBefore);assert.equal(car.items.filter(item=>item.system.kind==="plant").length,1);
  await command("build",car);assert.deepEqual(spare.toObject(),spareBefore);assert.equal(car.items.filter(item=>item.system.kind==="plant").length,1);
});
