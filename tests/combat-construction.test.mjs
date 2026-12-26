// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import { attackModifiers, attackResult, effectiveTargetSpeed, spendShot, penetrateArmor, damageLayers, fireEndTurn, interiorDamage } from "../module/rules/combat.mjs";
import { collisionResult, damageModifier, temporarySpeed } from "../module/rules/collision.mjs";
import { performance, construction } from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

for(const [size,body,spaces]of [[1,"luxury",2],[2,"luxury",2],[3,"van",3]])test(`concealed size-${size} turrets retain capacity and add their sourced construction costs`,()=>{
  const ordinary=construction({body,items:[PRESETS[`turret${size}`]]});
  const concealed=construction({body,items:[PRESETS[`popup${size}`]]});
  assert(ordinary.valid);assert(concealed.valid);assert.equal(concealed.cost-ordinary.cost,1000);assert.equal(concealed.weight-ordinary.weight,150);assert.equal(concealed.usedSpaces-ordinary.usedSpaces,spaces);
});
test("turret construction excludes cargo spares and rejects duplicate or oversized installed mounts",()=>{
  const spare=structuredClone(PRESETS.turret1);spare.system.location="cargo";
  const gun=structuredClone(PRESETS.gun);gun.system.mount="turret";
  assert.equal(construction({body:"luxury",items:[spare,gun]}).valid,false);
  assert.equal(construction({body:"luxury",items:[PRESETS.turret1,PRESETS.popup1]}).valid,false);
  assert.equal(construction({body:"compact",items:[PRESETS.popup2]}).valid,false);
  assert.equal(construction({body:"luxury",items:[PRESETS.popup3]}).valid,false);
  assert.equal(construction({body:"compact",items:[PRESETS.popup1]}).valid,true);
});

test("attacks apply distance, stationary bonuses and natural-two failure", () => {
  const modifiers = attackModifiers({range: 0.5,firerSpeed: 0,targetSpeed: 0,target: "tire"});
  assert.equal(modifiers.range, 4); assert.equal(modifiers.location, -3);
  assert.equal(attackResult({dice: 2,toHit: 2,modifiers}).hit, false);
  assert.equal(attackResult({dice: 12,toHit: 13}).hit, false);
  assert.equal(attackResult({dice: 12,toHit: 7,inArc: false}).hit, false);
  assert.equal(effectiveTargetSpeed({firerSpeed: 40,targetSpeed: 60,firerInTargetArc: "rear",targetInFirerArc: "front"}), 10);
  assert.equal(attackModifiers({range: 8,targetSpeed: 80}).speed, -6);
});
test("ammunition and per-crew firing limits reject repeated actions", () => {
  assert.equal(spendShot({ammunition: 5,turnKey: "duel:1"}).ammunition, 4);
  assert.throws(() => spendShot({ammunition: 5,lastFired: "duel:1",turnKey: "duel:1"}));
  assert.throws(() => spendShot({ammunition: 5,crewLastFired: "duel:1",turnKey: "duel:1"}));
  assert.throws(() => spendShot({ammunition: 0,turnKey: "duel:1"}));
});
test("armor absorbs damage and metal erosion happens after penetration", () => {
  assert.equal(penetrateArmor({amount: 5,plastic: 20}).plastic, 15);
  const hit = penetrateArmor({amount: 8,metal: 5,plastic: 2,dice: [6,2]});
  assert.equal(hit.metal, 4); assert.equal(hit.remaining, 1);
  assert.equal(penetrateArmor({amount: 29,metal: 8,collision: true}).metal, 4);
  assert.equal(penetrateArmor({amount: 29,metal: 8,collision: true}).remaining, 5);
  assert.equal(penetrateArmor({amount: 7,plastic: 10,laser: true,reflective: true}).plastic, 7);
});
test("projectiles pass inward; collision damage is shared across exposed components", () => {
  const layers = [[{id: "gun-a",value: 3},{id: "gun-b",value: 3}], [{id: "plant",value: 8}]];
  assert.deepEqual(damageLayers(5,layers).changes, [{id: "gun-a",value: 0},{id: "plant",value: 6}]);
  assert.deepEqual(damageLayers(3,layers,{collision: true}).changes, [{id: "gun-a",value: 1},{id: "gun-b",value: 2}]);
});

test("impact seats absorb their occupant's share before overflow and do not shield weapon hits",()=>{
  const crew=[[{id:"driver",value:10,impactProtection:true},{id:"gunner",value:10}]];
  assert.deepEqual(damageLayers(12,crew,{collision:true}).changes,[{id:"driver",value:7},{id:"gunner",value:4}]);
  assert.equal(damageLayers(5,[[crew[0][0]]],{collision:true}).changes[0].value,7);
  assert.equal(damageLayers(5,[[crew[0][0]]]).changes[0].value,5);
  const overflow=damageLayers(12,[[{id:"driver",value:2,impactProtection:true}],[{id:"cargo",value:10}]],{collision:true});
  assert.equal(overflow.changes[1].value,6);assert.equal(overflow.remaining,0);
});
test("fire extinguishes before damage, and explosion requires an active fire", () => {
  assert.deepEqual(fireEndTurn({burning: true,extinguisher: 3,extinguisherRoll: 3,explosive: true,explosionRoll: 1}), {burning: false,extinguished: true,damage: 0,exploded: false});
  assert.equal(fireEndTurn({burning: true,explosive: true,explosionRoll: 1}).exploded, true);
});
test("side impacts choose an internal compartment, while rams share by compartment first",()=>{
  const layers={near:[],locations:[[{id:"plant",value:8}],[{id:"driver",value:3},{id:"gunner",value:3}],[{id:"cargo",value:0}]],far:[],sideHit:true};
  assert.deepEqual(interiorDamage(3,layers,{location:1,selections:[0,0,1]}).changes,[{id:"gunner",value:0}]);
  const ram=interiorDamage(9,layers,{collision:true});
  assert.equal(ram.changes.find(change=>change.id==="plant").value,5);
  assert.equal(ram.changes.find(change=>change.id==="driver").value,1);
  assert.equal(ram.remaining,3);
});
test("collision damage uses opposing weight and the post-impact speed relationship", () => {
  assert.equal(damageModifier(6600), 1); assert.equal(damageModifier(2300), 2/3);
  const hit = collisionResult({type: "head-on",speedA: 20,speedB: 20,weightA: 2300,weightB: 6600,damageRoll: 14});
  assert.equal(hit.damageA, 14); assert.equal(hit.damageB, 9); assert.equal(hit.speedA, 0); assert.equal(hit.speedB, 0);
  assert.equal(temporarySpeed(40,1,1), 20);
  assert.equal(collisionResult({type: "sideswipe",speedA: 50,speedB: 20,weightA: 5000,weightB: 5000}).speed, 10);
});
test("construction includes armor, crew, loaded ammunition and powered performance", () => {
  assert.deepEqual(performance(2000,5500), {acceleration: 5,topSpeed: 95});
  assert.equal(performance(1000,4000).acceleration, 0);
  const base = construction({body: "luxury",plant: "car3",armor: {front: 20,rear: 20,left: 20,right: 20,top: 10,underbody: 10}});
  assert.equal(base.valid, true); assert.equal(base.weight, 4050); assert.equal(base.usedSpaces, 7);
  const loaded = construction({body: "luxury",plant: "car3",items: [{type: "weapon",system: {weight: 150,cost: 1000,spaces: 1,mount: "front",ammunition: {max: 20},ammoWeight: 2.5,ammoCost: 25}}]});
  const empty = construction({body: "luxury",plant: "car3"});
  assert.equal(loaded.weight - empty.weight, 200); assert.equal(loaded.cost - empty.cost, 1500);
  assert.equal(construction({body: "subcompact",items: [{type: "weapon",system: {spaces: 3,mount: "front"}}]}).valid, false);
  assert.equal(construction({radial: true,offroad: true}).valid, false);
});
import {beamThroughCloud,rocketPodSize} from "../module/rules/combat.mjs";

test("each remaining point of rocket-pod durability preserves two live rockets",()=>{
  assert.deepEqual([0,1,2,3].map(dp=>rocketPodSize(dp)),[0,2,4,6]);
  assert.equal(rocketPodSize(3,4),4);assert.equal(rocketPodSize(3,0),0);
  assert.throws(()=>rocketPodSize(4),/Pod/);assert.throws(()=>rocketPodSize(1.5),/Pod/);
});

test("infrared attenuation counts cloud half inches per damage die and cannot heal targets",()=>{
  assert.equal(beamThroughCloud({distance:0.1}).blocked,true);
  assert.equal(beamThroughCloud({}).blocked,false);
  assert.deepEqual(beamThroughCloud({distance:0.5,infrared:true,damage:9,dice:3}),{blocked:false,reduction:3,damage:6});
  assert.equal(beamThroughCloud({distance:0.50000000001,infrared:true,damage:9,dice:3}).damage,6);
  assert.equal(beamThroughCloud({distance:0.51,infrared:true,damage:9,dice:3}).damage,3);
  assert.equal(beamThroughCloud({distance:3,infrared:true,damage:9,dice:3}).damage,0);
  assert.throws(()=>beamThroughCloud({distance:-1}),/Cloud/);
});
