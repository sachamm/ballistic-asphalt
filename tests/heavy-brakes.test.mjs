// SPDX-License-Identifier: GPL-3.0-only
// Heavy-duty brakes (Compendium 1990 p. 89; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,token} from "./support/gameplay-fixture.mjs";
import {braking,changeSpeed,HARDEST_BRAKING} from "../module/rules/movement.mjs";
import {construction} from "../module/rules/construction.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {HEAVY_BRAKES_KIND,HEAVY_BRAKES_SOURCE,HEAVY_BRAKES_PER_WHEEL,HEAVY_BRAKES_SHIFT,heavyBrakesCost,heavyBrakesFitted} from "../module/rules/heavy-brakes.mjs";
import {BRAKING_ROWS} from "./fixtures/classic-2014-braking.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const set=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.heavyBrakes.system),...extra}});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};

test("the set is $100 a wheel with no weight or space, and names its page",()=>{
  assert.equal(HEAVY_BRAKES_PER_WHEEL,100);assert.equal(HEAVY_BRAKES_SHIFT,5);
  assert.equal(validSource(HEAVY_BRAKES_SOURCE),true);
  assert.deepEqual(PRESETS.heavyBrakes.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:89});
  assert.equal(PRESETS.heavyBrakes.system.kind,HEAVY_BRAKES_KIND);
  const plain=construction(base),fitted=construction({...base,items:[set()]});
  assert.equal(fitted.cost-plain.cost,400);assert.equal(fitted.weight,plain.weight);assert.equal(fitted.usedSpaces,plain.usedSpaces);
  assert.equal(fitted.valid,plain.valid);
  // Six wheels, three and two.
  assert.equal(construction({...base,body:"pickup",wheels:6,items:[set()]}).cost-construction({...base,body:"pickup",wheels:6}).cost,600);
  assert.equal(heavyBrakesCost(3),300);assert.equal(heavyBrakesCost(2),200);
  const cycle={body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armor:{}};
  assert.equal(construction({...cycle,items:[set()]}).cost-construction(cycle).cost,200);
});

test("one set only, on the vehicle's own wheels",()=>{
  assert.ok(construction({...base,items:[set(),set()]}).errors.includes("Install only one set of heavy-duty brakes."));
  assert.ok(construction({...base,items:[set({quantity:2})]}).errors.includes("Install only one set of heavy-duty brakes."));
  const refusal="Heavy-duty brakes are fitted to the vehicle's own wheels; they cannot be packed as cargo or put on a sidecar.";
  assert.ok(construction({...base,items:[set({location:"cargo"})]}).errors.includes(refusal));
  assert.equal(construction({...base,items:[set()]}).errors.includes(refusal),false);
  assert.equal(heavyBrakesFitted([set()]),true);
  assert.equal(heavyBrakesFitted([set({location:"cargo"})]),false);
  assert.equal(heavyBrakesFitted([set({onSidecar:true})]),false);
  assert.throws(()=>braking(20,2),/5 mph steps/);
  assert.equal(heavyBrakesFitted([set({durability:{value:0,max:1}})]),false);
  assert.equal(heavyBrakesFitted([{type:"component",system:{kind:"brakeControl"}}]),false);
});

test("every step of the braking table comes 5 mph later, and the hardest stop is 50 mph",()=>{
  assert.equal(HARDEST_BRAKING,45);
  // Without the set nothing changes.
  for(const [difference,difficulty,tireDamage] of BRAKING_ROWS)assert.deepEqual(braking(difference,0),{difficulty,tireDamage});
  // With it each printed row applies to a stop 5 mph harder.
  for(const [difference,difficulty,tireDamage] of BRAKING_ROWS)assert.deepEqual(braking(difference+5,5),{difficulty,tireDamage},`${difference}+5`);
  // Worked by hand from the standard table (p. 5) moved 5 mph: 15 safe, 20 D1, 25 D2, 30 D3, 35 D5, 40 D7 and 2 to
  // each tire, 45 D9 and a die, 50 D11 and a die plus 3.
  const rows=[[5,0,"0"],[10,0,"0"],[15,0,"0"],[20,1,"0"],[25,2,"0"],[30,3,"0"],[35,5,"0"],[40,7,"2"],[45,9,"1d6"],[50,11,"1d6+3"]];
  for(const [difference,difficulty,tireDamage] of rows)assert.deepEqual(braking(difference,5),{difficulty,tireDamage},String(difference));
  // An uneven amount counts as the next 5 mph, as it does without the set.
  assert.deepEqual(braking(17.5,5),braking(20,5));
  assert.throws(()=>braking(55,5),/Deceleration/);
  assert.throws(()=>braking(50,0),/Deceleration/);
  for(const sign of [-1,1])assert.deepEqual(changeSpeed({speed:60*sign,target:10*sign,acceleration:5,topSpeed:300,previousDirection:sign,brakeShift:5}),{speed:10*sign,changed:true,difficulty:11,tireDamage:"1d6+3"});
  assert.throws(()=>changeSpeed({speed:60,target:10,acceleration:5,topSpeed:300}),/Deceleration/);
});

test("bought later it is priced by the vehicle's wheels, with the retrofit charge",()=>{
  const quote=design=>partPurchaseQuote(structuredClone(PRESETS.heavyBrakes),{design:{armorType:"plastic",...design},armor:{}});
  assert.equal(quote({body:"midsize"}).base,400);assert.equal(quote({body:"midsize"}).surcharge,40);assert.equal(quote({body:"midsize"}).total,440);
  assert.equal(quote({body:"midsize"}).weight,0);
  assert.equal(quote({body:"pickup",wheels:6}).base,600);
  assert.equal(quote({body:"trikeMedium"}).base,300);
  assert.equal(quote({body:"cycleMedium"}).base,200);
});

test("in play a 15 mph stop is free with the set and a hazard without it",async()=>{
  const left={};
  for(const fitted of [false,true]) {
    resetGameplay();allow();
    const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);token(car,0,400,0);
    if(fitted)await command("preset",car,{preset:"heavyBrakes"});
    await command("start");
    car.system.speed=40;car.system.handling=3;
    const report=await command("speed",car,{speed:25});
    assert.equal(car.system.speed,25,report);
    left[fitted]=car.system.handling;
  }
  // D1 without the set; nothing with it.
  assert.equal(left.true,3);assert.equal(left.false,2);
});

test("in play a 50 mph stop is possible only with the set, and a 40 mph one costs each tire 2 points in place of a die",async()=>{
  const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);token(car,0,400,0);
  await command("start");
  car.system.speed=60;
  await assert.rejects(command("speed",car,{speed:10}),/Deceleration/);
  resetGameplay();allow();
  const pilot=driver("Pilot"),braked=vehicle("Car",pilot);game.actors.push(pilot,braked);token(braked,0,400,0);
  await command("preset",braked,{preset:"heavyBrakes"});
  await command("start");
  braked.system.speed=60;braked.system.handling=20;
  const before=braked.system.tires.map(tire=>tire.value);
  await command("speed",braked,{speed:20});
  assert.equal(braked.system.speed,20);
  assert.deepEqual(braked.system.tires.map(tire=>tire.value),before.map(value=>Math.max(0,value-2)));
});

test("a world installs the set only when it allows the Compendium",async()=>{
  const person=driver("Owner"),car=vehicle("Car",person);game.actors.push(person,car);
  await assert.rejects(command("preset",car,{preset:"heavyBrakes"}),/which this world does not allow/);
  allow();
  await command("preset",car,{preset:"heavyBrakes"});
  assert.equal(car.items.at(-1).system.kind,HEAVY_BRAKES_KIND);
});
