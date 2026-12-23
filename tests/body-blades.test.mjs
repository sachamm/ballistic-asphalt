// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {BLADE_KINDS,STATUS_KINDS} from "../module/rules/equipment.mjs";
import {PRESETS,CYCLE_ACCESSORIES} from "../module/data/equipment.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const blades=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.bodyBlades.system),...extra}});
const fakes=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.fakeBlades.system),...extra}});
const increment=(design,items)=>{
  const bare=construction(design),fitted=construction({...design,items});
  return {cost:fitted.cost-bare.cost,weight:fitted.weight-bare.weight,errors:fitted.errors};
};
const bladeErrors=(design,items)=>construction({...design,items}).errors.filter(error=>/blade/i.test(error));

// Classic p. 57: body blades cost and weigh as much as three points of plastic
// armor for that vehicle and need not match its armor. Plastic rates per point
// (p. 49): mid-size $16/8 lb, van $30/14 lb, heavy trike $14/7 lb.
test("body blades price as three plastic armor points of the body, whatever its armor",()=>{
  const midsize={body:"midsize",armor:{front:10}};
  assert.deepEqual(increment(midsize,[blades()]),{cost:48,weight:24,errors:[]});
  // Fireproof or metal armor does not change the blade price.
  assert.deepEqual(increment({...midsize,armorType:"fireproof"},[blades()]),{cost:48,weight:24,errors:[]});
  assert.deepEqual(increment({body:"midsize",metal:{front:4}},[blades()]),{cost:48,weight:24,errors:[]});
  assert.deepEqual(increment({body:"van",plant:"car5"},[blades()]),{cost:90,weight:42,errors:[]});
  assert.deepEqual(increment({body:"trikeHeavy",plant:"cycle3",wheels:3},[blades()]),{cost:42,weight:21,errors:[]});
  // A packed spare set is cargo: it adds its weight and price but is not installed.
  assert.deepEqual(bladeErrors(midsize,[blades(),blades({location:"cargo"})]),[]);
});

// Classic pp. 53/57: fake blades are $20 a set with no weight or space.
test("imitation blades cost twenty dollars on any vehicle family and weigh nothing",()=>{
  assert.deepEqual(increment({body:"midsize"},[fakes()]),{cost:20,weight:0,errors:[]});
  assert.deepEqual(increment({body:"cycleMedium",plant:"cycle2",wheels:2},[fakes()]),{cost:20,weight:0,errors:[]});
  assert.deepEqual(construction({body:"midsize",items:[fakes()]}).spaces,construction({body:"midsize"}).spaces);
});

test("body blades are one set on the main body of a car or trike, not a cycle",()=>{
  assert.deepEqual(bladeErrors({body:"cycleMedium",plant:"cycle2",wheels:2},[blades()]),["Cycles use cycle blades rather than body blades."]);
  assert.deepEqual(bladeErrors({body:"midsize"},[blades(),blades()]),["Install only one set of body blades."]);
  assert.deepEqual(bladeErrors({body:"midsize"},[blades({quantity:2})]),["Install only one set of body blades."]);
  assert(construction({body:"cycleHeavy",plant:"cycle3",wheels:2,sidecar:"heavySidecar",items:[blades({onSidecar:true})]}).errors.includes("Mount body blades on the main vehicle, not a sidecar."));
  assert.deepEqual(bladeErrors({body:"trikeMedium",plant:"cycle2",wheels:3},[blades()]),[]);
});

test("blade records are passive status equipment and campaign retrofits install at Easy",()=>{
  assert.deepEqual(BLADE_KINDS,["cycleBlades","bodyBlades"]);
  for(const kind of ["bodyBlades","fakeBlades"])assert(STATUS_KINDS.includes(kind));
  for(const id of ["bodyBlades","fakeBlades"])assert.deepEqual(equipmentGateFor(id).readyActions,["passive"]);
  const design={body:"midsize",armorType:"plastic"},armor={front:10};
  const quote=partPurchaseQuote(structuredClone(PRESETS.bodyBlades),{design,armor});
  // Not on the repair list, so they install at the salvage difficulty for unnamed parts (Sacha, 2026-12-23).
  assert.deepEqual([quote.base,quote.weight,quote.installSupported,quote.installDifficulty],[48,24,true,"easy"]);
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.bodyBlades),{design:{body:"cycleMedium"},armor}),/cycle blades rather than body blades/);
  assert.equal(partPurchaseQuote(structuredClone(PRESETS.fakeBlades),{design,armor}).installDifficulty,"easy");
});

// Quarter-inch pedestrian squares are centred on 0.125 + 0.25k in.; the fixture
// places a 0.5 x 1 grid token whose centre then snaps to that square.
async function bladedCar({preset="bodyBlades",pedestrianX=237.5,pedestrianY=312.5}={}) {
  const p=driver("Pilot"),ped=driver("Walker"),car=vehicle("Bladed car",p);
  ped.system.pedestrian={pace:"stationary"};ped.system.bodyArmor={value:20,max:20};
  if(preset)await command("preset",car,{preset});
  car.system.speed=60;
  game.actors.push(p,ped,car);
  // Car counter centre (2.25, 5.5) in inches; after two inches north it is (2.25, 3.5).
  const source=token(car,200,500,0),walker=token(ped,pedestrianX,pedestrianY,0);
  canvas.scene=scene;
  await command("start");
  await command("move",car,{kind:"straight",distance:1});
  await command("move",car,{kind:"straight",distance:1});
  return {car,ped,source,walker};
}

test("a car's body blades strike an on-foot pedestrian in an adjacent square and queue damage",async()=>{
  const {car,ped,walker}=await bladedCar();
  // Pedestrian centre (2.625, 3.625) is the square beside the car's right side.
  assert.deepEqual([walker.x+walker.width*50,walker.y+walker.height*50],[262.5,362.5]);
  // Default fixture die 3 hits; 60 mph gives 3 points and a D2 hazard.
  const report=await command("cycleBladePass",car,{targetUuid:walker.uuid});
  assert.match(report,/Bladed car body blades -> .*1d6 = 3 \(hit\); 3 damage queued for phase end \(D2 hazard\)/);
  assert.deepEqual(encounter().pending.filter(entry=>entry.actorUuid===ped.uuid).map(entry=>[entry.amount,entry.cause]),[[3,"body blades"]]);
  await assert.rejects(command("cycleBladePass",car,{targetUuid:walker.uuid}),/Body blades have already been checked/);
  await command("next");
  assert.equal(ped.system.bodyArmor.value,17);
  assert.equal(car.items.find(item=>item.system.kind==="bodyBlades").system.durability.value,1);
});

test("body blades need a pedestrian in a square beside the counter, not merely near its centre",async()=>{
  // The square centred at (2.875, 3.625) is about 0.64 in. from the car's centre
  // (inside the cycle test's 0.75 in.) but one square clear of the car's side.
  const {car,walker}=await bladedCar({pedestrianX:262.5,pedestrianY:312.5});
  assert.deepEqual([walker.x+walker.width*50,walker.y+walker.height*50],[287.5,362.5]);
  await assert.rejects(command("cycleBladePass",car,{targetUuid:walker.uuid}),/must pass adjacent to the pedestrian to strike with body blades/);
  assert.deepEqual(encounter().cycleBladePasses??[],[]);
});

test("imitation blades and cycle blades give a car no blade pass",async()=>{
  const {car,walker}=await bladedCar({preset:"fakeBlades"});
  await assert.rejects(command("cycleBladePass",car,{targetUuid:walker.uuid}),/Operational body blades are required/);
  await car.createEmbeddedDocuments("Item",[structuredClone(CYCLE_ACCESSORIES.cycleBlades)]);
  await assert.rejects(command("cycleBladePass",car,{targetUuid:walker.uuid}),/Operational body blades are required/);
  assert.deepEqual(encounter().pending,[]);
});

test("a rolling car loses its body blades but keeps imitation blades",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);const t=token(a,0,400,0);
  await command("preset",a,{preset:"bodyBlades"});await command("preset",a,{preset:"fakeBlades"});
  await command("start");a.system.speed=10;
  a.system.turnState.crash={kind:"roll",total:11,direction:1,travelHeading:0,damage:"1d6",firePenalty:null};
  await command("crash",a,{tokenUuid:t.uuid});
  assert.equal(a.items.find(item=>item.system.kind==="bodyBlades").system.durability.value,0);
  assert.equal(a.items.find(item=>item.system.kind==="fakeBlades").system.durability.value,1);
});
