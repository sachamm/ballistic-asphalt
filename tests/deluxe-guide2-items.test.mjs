// SPDX-License-Identifier: GPL-3.0-only
// Light tire chains and minibus luxury seats (Deluxe, 1985, pp. 32, 38) and the body-freezing unit (Vehicle Guide,
// volume 2, 1987, p. 56); issue #27. Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {conditionDifficulty} from "../module/rules/conditions.mjs";
import {chainsHandling} from "../module/rules/equipment.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {tireChainsFitted} from "../module/rules/tire-chains.mjs";
import {luxurySeatSources} from "../module/rules/truck-stop.mjs";
import {bodyFreezerPanel,freezeBody} from "../module/services/body-freezer.mjs";
import {designFor} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const allow=(...books)=>{const get=game.settings.get;game.settings.get=(scope,key)=>books.some(id=>key===publicationSettingKey(id))||get(scope,key);};
const source=key=>PRESETS[key].flags[ID].source;
const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const part=(key,extra={})=>({type:"component",system:{...structuredClone(PRESETS[key].system),...extra}});

test("light chains are $20 a tire with no weight, space, speed or handling cost",()=>{
  assert.deepEqual(source("lightTireChains"),{publication:"deluxe-1985",page:32});
  const plain=construction(base),fitted=construction({...base,items:[part("lightTireChains")]});
  assert.deepEqual([fitted.cost-plain.cost,fitted.weight-plain.weight,fitted.usedSpaces-plain.usedSpaces,fitted.topSpeed-plain.topSpeed,fitted.handlingClass-plain.handlingClass],[80,0,0,0,0]);
  assert.equal(chainsHandling([part("lightTireChains")]),0);
  assert.equal(chainsHandling([part("tireChains")]),1,"the later book's set still costs a class");
  assert.deepEqual((({base,weight})=>[base,weight])(partPurchaseQuote(structuredClone(PRESETS.lightTireChains),{design:{armorType:"plastic",body:"midsize"},armor:{}})),[80,0]);
});
test("light chains bring ice from D4 to D1 and take away the snow penalty",()=>{
  const chains=tireChainsFitted([part("lightTireChains")]);
  assert.deepEqual(["ice","heavySnow","lightSnow","heavyRain"].map(weather=>conditionDifficulty({weather,chains})),[1,0,0,2]);
});
test("one set of chains in all, whichever kind",()=>{
  assert.ok(construction({...base,items:[part("lightTireChains"),part("tireChains")]}).errors.includes("Install only one set of tire chains."));
  assert.equal(construction({...base,items:[part("lightTireChains",{location:"cargo"})]}).cost,construction(base).cost);
});

test("all three bus bodies take luxury seats from either Truck Stop or Deluxe 1985",async()=>{
  assert.deepEqual([luxurySeatSources("minibus").map(entry=>entry.publication),luxurySeatSources("bus30").map(entry=>entry.publication),luxurySeatSources("bus40").map(entry=>entry.publication),luxurySeatSources("midsize").length],[["truck-stop-1983","deluxe-1985"],["truck-stop-1983","deluxe-1985"],["truck-stop-1983","deluxe-1985"],0]);
  assert.equal(luxurySeatSources("minibus")[1].page,38);
  assert.equal(luxurySeatSources("bus30")[1].page,46);
  assert.equal(luxurySeatSources("bus40")[1].page,46);
  const build=async(body,...books)=>{
    resetGameplay();
    const d=driver("Bus driver"),bus=vehicle("Bus",d);Object.assign(bus.system.design,{body,plant:"truckMedium",tire:"standard",wheels:10,luxuryPassengers:2});
    game.actors.push(d,bus);allow(...books);await command("build",bus);return bus;
  };
  await assert.rejects(build("minibus"),/Truck Stop \(1983\) or .*Deluxe/);
  await assert.rejects(build("bus30"),/Truck Stop \(1983\) or .*Deluxe/);
  const coach=await build("bus30","deluxe-1985");
  assert.equal(coach.system.design.luxuryPassengers,2);
  const bus=await build("minibus","deluxe-1985"),seats=designFor(bus);
  bus.system.design.luxuryPassengers=0;const bare=designFor(bus);
  assert.deepEqual([seats.usedSpaces-bare.usedSpaces,seats.weight-bare.weight,seats.cost-bare.cost],[6,400,1000]);
});

async function hearse() {
  const d=driver("Medic"),dead=driver("Casualty"),car=vehicle("Ambulance",d);
  dead.system.health.value=-1;game.actors.push(d,dead,car);
  car.system.crew.push({actorId:dead.id,role:"passenger"});
  allow("vehicle-guide-2-1987");
  await command("preset",car,{preset:"bodyFreezer"});
  return {d,dead,car,unit:car.items.at(-1)};
}
test("the body-freezing unit has its book's numbers and is offered only with that book",async()=>{
  assert.deepEqual(source("bodyFreezer"),{publication:"vehicle-guide-2-1987",page:56});
  const {cost,weight,spaces,durability}=PRESETS.bodyFreezer.system;
  assert.deepEqual([cost,weight,spaces,durability],[15000,150,4,{value:8,max:8}]);
  const d=driver("Medic"),car=vehicle("Ambulance",d);game.actors.push(d,car);
  await assert.rejects(command("preset",car,{preset:"bodyFreezer"}),/Vehicle Guide, volume 2/);
});
test("a body leaves its seat for the unit, keeps its 150 lb, and comes out again",async()=>{
  const {d,dead,car,unit}=await hearse(),before=designFor(car).weight;
  assert.deepEqual([...bodyFreezerPanel(car).units[0].people],[{value:dead.id,label:"Casualty"}]);
  await command("freezeBody",car,{itemId:unit.id,person:dead.id});
  assert.deepEqual([car.system.crew.map(member=>member.actorId),unit.system.assignedCrew,designFor(car).weight],[[d.id],dead.id,before]);
  assert.deepEqual([bodyFreezerPanel(car).units[0].body,bodyFreezerPanel(car).units[0].people],["Casualty",[]]);
  await assert.rejects(command("freezeBody",car,{itemId:unit.id,person:dead.id}),/already holds a body/);
  await assert.rejects(command("crew",car,{person:dead.id,role:"passenger"}),/Take it out first/);
  await command("thawBody",car,{itemId:unit.id});
  assert.deepEqual([unit.system.assignedCrew,designFor(car).weight],["",before-150]);
});
test("a body in the unit weighs 150 lb in every kind of craft",()=>{
  const weight=(body,assignedCrew,location="equipment")=>construction({body,items:[{id:"u",type:"component",name:"Unit",system:{...structuredClone(PRESETS.bodyFreezer.system),location,assignedCrew}}]}).weight;
  for(const body of ["midsize","speedboat","hoverLarge","heliStandard"])assert.equal(weight(body,"dead")-weight(body,""),150,body);
});
test("a trailer with no maximum load of its own still takes a body",async()=>{
  const {dead,car,unit}=await hearse();car.system.crew.pop();
  const limits={weight:5000,maxLoad:0},put=()=>freezeBody(car,{itemId:unit.id,person:dead.id},{active:false},game.user,{designFor:()=>limits});
  limits.maxLoad=5100;await assert.rejects(put(),/maximum load/);
  limits.maxLoad=0;await put();
  assert.equal(unit.system.assignedCrew,dead.id);
});
test("the unit refuses the living, a body another vehicle has, and a wrecked unit",async()=>{
  const {d,dead,car,unit}=await hearse(),other=driver("Other"),rival=vehicle("Rival",other);game.actors.push(other,rival);
  await assert.rejects(command("freezeBody",car,{itemId:unit.id,person:d.id}),/is alive/);
  car.system.crew.pop();rival.system.crew.push({actorId:dead.id,role:"passenger"});
  await assert.rejects(command("freezeBody",car,{itemId:unit.id,person:dead.id}),/still aboard Rival/);
  rival.system.crew.pop();unit.system.durability.value=0;
  await assert.rejects(command("freezeBody",car,{itemId:unit.id,person:dead.id}),/destroyed/);
});
