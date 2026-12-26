// SPDX-License-Identifier: GPL-3.0-only
// Buses and the ground under them, and a bus record in play (issue #28; Compendium 1990 pp. 9, 15, 61 and 64). The
// designer does not offer a bus yet, so these tests put one body in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES} from "../module/rules/construction.mjs";
import {busBodyRow,oversizedTerrain} from "../module/rules/oversized.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {terrainEventResolver} from "../module/rules/terrain-scene.mjs";
import {terrainHandling} from "../module/rules/conditions.mjs";
import {resetGameplay,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

BODIES.bus40=busBodyRow("bus40");
after(()=>{delete BODIES.bus40;});
const pose={x:0,y:0,rotation:0};
const steps=(kind,options)=>terrainEventResolver({speed:30,...options}).next({contact:{id:"r",kind,region:{name:"R"},startedInside:false},index:1,pose,first:true}).steps.map(step=>step.type==="hazard"?`D${step.difficulty}`:step.type);

test("an obstacle is a D1 hazard to a bus and a D3 hazard to a car",()=>{
  assert.deepEqual(steps("obstacle",{oversized:true}),["tires","D1"]);
  assert.deepEqual(steps("obstacle",{}),["tires","D3"]);
  // Hard truck tires are still damaged by an obstacle.
  assert.deepEqual(steps("obstacle",{oversized:true,debrisProofTires:true}),["tires","D1"]);
  // A curb is as it was for everyone.
  assert.deepEqual(steps("curb",{oversized:true}),["D3"]);
});

test("debris does not damage solid or plastic-core truck tires",()=>{
  assert.deepEqual(steps("debris",{oversized:true,debrisProofTires:true}),["D1"]);
  assert.deepEqual(steps("debris",{oversized:true}),["tires","D1"]);
  assert.deepEqual(steps("debris",{}),["tires","D1"]);
  assert.deepEqual(oversizedTerrain({body:"bus40",tire:"solid"}),{oversized:true,debrisProofTires:true});
  assert.deepEqual(oversizedTerrain({body:"bus40",tire:"plasticCore"}),{oversized:true,debrisProofTires:true});
  assert.deepEqual(oversizedTerrain({body:"bus40",tire:"resistant"}),{oversized:true,debrisProofTires:false});
  // A car's solid tires are not truck tires.
  assert.deepEqual(oversizedTerrain({body:"midsize",tire:"solid"}),{oversized:false,debrisProofTires:false});
});

test("off-road a bus loses two handling classes and a car three",()=>{
  const offroad={surface:"offroad"};
  assert.equal(terrainHandling({body:"bus40",suspension:"heavy"},offroad),-2);
  assert.equal(terrainHandling({body:"midsize",suspension:"heavy"},offroad),-3);
  assert.equal(terrainHandling({body:"bus40",suspension:"heavy"},{surface:"paved"}),0);
});

function coach() {
  resetGameplay();
  const person=driver("Coach driver"),bus=vehicle("Coach",person);
  Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  bus.system.armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,{value:10,max:10,metal:0,metalMax:0}]));
  game.actors.push(person,bus);token(bus,1000,1000,0).height=8/3;
  return bus;
}

test("a bus record is built with ten tires, a truck plant's figures and handling class 1",async()=>{
  const bus=coach();
  // Body 5,500 + plant 3,000 + tires 600 + 100 points of armor at 18 lb + driver 150.
  assert.match(await command("build",bus),/11050 lb, \$27500, acceleration 2\.5, top speed 155 mph/);
  assert.equal(bus.system.tires.length,10);
  assert.deepEqual(bus.system.tires.slice(0,2).map(tire=>tire.corner),["front-left","front-right"]);
  for(const corner of ["rear-left","rear-right"])assert.equal(bus.system.tires.filter(tire=>tire.corner===corner).length,4);
  assert.ok(bus.system.tires.every(tire=>tire.value===8&&tire.max===8));
  assert.equal(bus.system.handlingClass,1);assert.equal(bus.system.acceleration,2.5);assert.equal(bus.system.topSpeed,155);
  assert.equal(bus.system.power.max,500);
  // The plant item carries the truck plant's 20 damage points.
  assert.equal(bus.items.contents.find(item=>item.system.kind==="plant").system.durability.max,20);
});

test("a hit through a back half reaches the weapon mounted on that half, not the one on the front half",async()=>{
  const bus=coach();
  await command("build",bus);await command("start");
  const weapon=mount=>({name:`${mount} gun`,type:"weapon",system:{kind:"projectile",mount,location:"equipment",weight:150,cost:1000,spaces:1,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20}}});
  await bus.createEmbeddedDocuments("Item",[weapon("left"),weapon("leftBack")]);
  const [front,back]=bus.items.contents.slice(-2);
  // Ten points of armor stop ten of twelve; two reach the back gun.
  assert.match(await command("damage",bus,{side:"leftBack",amount:12}),/2 penetrated/);
  assert.equal(back.system.durability.value,1);assert.equal(front.system.durability.value,3);
});

test("a shot at a back tire meets the wheelguard of that tire's own pair",async()=>{
  const bus=coach();
  await command("build",bus);
  const guard=(name,guardSlot)=>({name,type:"component",system:{kind:"wheelguard",location:"equipment",guardCorner:"rear-left",guardSlot,guardConfigured:true,armorType:"plastic",guardArmor:{value:10,max:10},guardMetal:{value:0,max:0},weight:0,cost:0,spaces:0,quantity:1,durability:{value:1,max:1}}});
  await bus.createEmbeddedDocuments("Item",[guard("Front pair guard",0),guard("Back pair guard",1)]);
  const [first,second]=bus.items.contents.slice(-2);
  await command("start");
  // Tires 2 and 4 are the left pair nearer the front, 6 and 8 the pair behind. A die of 1 meets the guard.
  await command("damage",bus,{side:"leftBack",tire:6,wheelDamage:true,amount:3,dice:[1]});
  assert.equal(second.system.guardArmor.value,7);assert.equal(first.system.guardArmor.value,10);assert.equal(bus.system.tires[6].value,8);
  await command("damage",bus,{side:"leftBack",tire:4,wheelDamage:true,amount:4,dice:[1]});
  assert.equal(first.system.guardArmor.value,6);assert.equal(second.system.guardArmor.value,7);assert.equal(bus.system.tires[4].value,8);
  // The right back corner has no guard: the tire takes it.
  await command("damage",bus,{side:"rightBack",tire:7,wheelDamage:true,amount:3});
  assert.equal(bus.system.tires[7].value,5);
});
