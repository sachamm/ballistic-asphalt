// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {aimingBonus,weaponType,dependentDestructions} from "../module/rules/equipment.mjs";

const weapon={id:"gun",system:{kind:"projectile",damage:"1d6",toHit:7,mount:"front"}};
const crew=[{actorId:"a",role:"driver"},{actorId:"b",role:"gunner"}];
const plant={id:"plant",system:{kind:"plant",durability:{value:8}}};
const computer=(kind,capacity,extra={})=>({id:`${kind}-${capacity}`,system:{kind,capacity,aimingPosition:"driver",durability:{value:1},requiresPlant:kind!=="neuralAim",...extra}});
const bonus=(items,extra={})=>aimingBonus({items:[plant,...items],crew,personId:"a",weapon,legacy:3,...extra});

test("installed aiming hardware uses its assigned position and never stacks with legacy overrides",()=>{
  const aid=computer("aimingComputer",2);
  assert.equal(bonus([aid]),2);assert.equal(bonus([aid],{personId:"b"}),0);
  assert.equal(bonus([aid,computer("aimingComputer",1)]),2);
  assert.equal(bonus([aid],{automatic:true}),0);
  assert.equal(bonus([]),3);
  assert.equal(bonus([aid],{crew:[{actorId:"replacement",role:"driver"}],personId:"replacement"}),2);
  aid.system.durability.value=0;assert.equal(bonus([aid]),0);
});

test("a type-limited aid follows its configured crew member, weapon type and mount",()=>{
  const aid=computer("singleComputer",2,{assignedCrew:"a",aimingWeaponType:weaponType(weapon.system),aimingMount:"front"});
  assert.equal(bonus([aid]),2);
  assert.equal(bonus([aid],{weapon:{...weapon,id:"identical-other"}}),2);
  assert.equal(bonus([aid],{weapon:{...weapon,system:{...weapon.system,mount:"rear"}}}),0);
  assert.equal(bonus([aid],{weapon:{...weapon,system:{...weapon.system,damage:"2d6"}}}),0);
  assert.equal(bonus([aid],{crew:[{actorId:"replacement",role:"driver"}],personId:"replacement"}),0);
});

test("a neural interface aids only its particular weapon and crew member",()=>{
  const aid=computer("neuralAim",3,{assignedCrew:"a",assignedWeapon:"gun"});
  assert.equal(bonus([aid,computer("aimingComputer",2)]),3);
  assert.equal(bonus([aid],{weapon:{...weapon,id:"identical-other"}}),0);
  assert.equal(bonus([aid],{personId:"b"}),0);
  assert.equal(aimingBonus({items:[aid],crew,personId:"a",weapon}),3);
});

test("plant and front-armor dependencies destroy installed equipment without destroying cargo spares",()=>{
  const aid=computer("aimingComputer",2),extinguisher={id:"ext",system:{kind:"extinguisher",durability:{value:1}}};
  const spare={...aid,id:"spare",system:{...aid.system,location:"cargo"}};
  const ram={id:"ram",system:{kind:"ramplate",durability:{value:1}}};
  const lostPlant={...plant,system:{...plant.system,durability:{value:0}}};
  assert.deepEqual(dependentDestructions([plant,aid,extinguisher,spare,ram]),[]);
  assert.deepEqual(dependentDestructions([lostPlant,aid,extinguisher,spare,ram]).sort(),[aid.id,"ext"].sort());
  assert.deepEqual(dependentDestructions([plant,ram],{frontArmorLost:true}),["ram"]);
  assert.equal(aimingBonus({items:[lostPlant,aid],crew,personId:"a",weapon,legacy:3}),0);
});
