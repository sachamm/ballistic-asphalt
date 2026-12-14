// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {aimingBonus,weaponType,dependentDestructions,aerodynamicDamage,planAimingAssignment,planSeatAssignment,protectedCrew} from "../module/rules/equipment.mjs";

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
  const neural=computer("neuralAim",3,{assignedCrew:"a",assignedWeapon:"gun"});
  const serialized=[{_id:"p1",system:{kind:"plant",durability:{value:0}}},{_id:"c1",system:{kind:"aimingComputer",requiresPlant:true,durability:{value:1}}},{_id:"n1",system:{kind:"neuralAim",requiresPlant:false,durability:{value:1}}},{_id:"r1",system:{kind:"ramplate",durability:{value:1}}}];
  assert.deepEqual(dependentDestructions(serialized,{frontArmorLost:true}).sort(),["c1","r1"]);
  assert.equal(dependentDestructions([lostPlant,neural]).length,0);
  assert.equal(aerodynamicDamage([{_id:"ad1",system:{kind:"airdam",location:"equipment",durability:{value:1},impactDamage:0}}],{side:"front",amount:5,armorLost:true,metalArmor:false})[0]._id,"ad1");
});

test("aiming assignment validation rejects cargo hardware, cargo/dropped weapons and clears station weapon fields",()=>{
  const gun={id:"gun",type:"weapon",system:{kind:"projectile",location:"equipment",mount:"front",damage:"1d6",toHit:7}};
  const cargoGun={id:"cargoGun",type:"weapon",system:{kind:"projectile",location:"cargo",mount:"front",damage:"1d6",toHit:7}};
  const mine={id:"mine",type:"weapon",system:{kind:"mine",location:"equipment",mount:"rear",damage:"2d6",toHit:7}};
  const station={id:"station",type:"component",system:{kind:"aimingComputer",location:"equipment",capacity:2,durability:{value:1}}};
  const cargoAid={id:"cargoAid",type:"component",system:{kind:"aimingComputer",location:"cargo",capacity:1,durability:{value:1}}};
  const single={id:"single",type:"component",system:{kind:"singleComputer",location:"equipment",capacity:1,durability:{value:1}}};
  const neural={id:"neural",type:"component",system:{kind:"neuralAim",location:"equipment",capacity:3,durability:{value:1}}};
  const items=[gun,cargoGun,mine,station,cargoAid,single,neural];
  const roster=[...crew,{actorId:"p",role:"passenger"}];
  assert.throws(()=>planAimingAssignment(items,roster,{itemId:"cargoAid",person:"a"}),/installed aiming/);
  assert.throws(()=>planAimingAssignment(items,roster,{itemId:"station",person:"p"}),/driver or gunner/);
  assert.throws(()=>planAimingAssignment(items,roster,{itemId:"single",person:"a",weaponId:"cargoGun"}),/installed weapon/);
  assert.throws(()=>planAimingAssignment(items,roster,{itemId:"neural",person:"a",weaponId:"mine"}),/Dropped weapons/);
  const stationPlan=planAimingAssignment(items,roster,{itemId:"station",person:"a",weaponId:"gun"});
  assert.equal(stationPlan.weapon,null);
  assert.equal(stationPlan.update["system.assignedWeapon"],"");
  assert.equal(stationPlan.update["system.aimingWeaponType"],"");
  assert.equal(stationPlan.update["system.aimingMount"],"");
  const neuralPlan=planAimingAssignment(items,roster,{itemId:"neural",person:"b",weaponId:"gun"});
  assert.equal(neuralPlan.update["system.aimingPosition"],"gunner:b");
  assert.equal(neuralPlan.update["system.assignedWeapon"],"gun");
  assert.equal(aimingBonus({items:[plant,computer("aimingComputer",2)],crew,personId:"a",weapon:mine,legacy:3}),0);
  assert.equal(aimingBonus({items:[computer("neuralAim",3,{assignedCrew:"a",assignedWeapon:"gun"})],crew,personId:"a",weapon:{_id:"gun",system:weapon.system}}),3);
});

test("impact seat assignment validation rejects cargo, sidecar, cycle and duplicate assignments",()=>{
  const seat={id:"s1",type:"component",system:{kind:"safetySeat",location:"equipment",durability:{value:1},assignedCrew:"",seatHarness:false}};
  const second={id:"s2",type:"component",system:{kind:"safetySeat",location:"equipment",durability:{value:1},assignedCrew:"a",seatHarness:true}};
  const cargoSeat={id:"s3",type:"component",system:{kind:"safetySeat",location:"cargo",durability:{value:1}}};
  const sidecarSeat={id:"s4",type:"component",system:{kind:"safetySeat",location:"equipment",onSidecar:true,durability:{value:1},assignedCrew:"a",seatHarness:true}};
  const design={body:"midsize"};
  assert.throws(()=>planSeatAssignment([cargoSeat],crew,design,{itemId:"s3",person:"a",harness:true}),/installed restrained/);
  assert.throws(()=>planSeatAssignment([seat],crew,{body:"cycleHeavy"},{itemId:"s1",person:"a",harness:true}),/Cycles/);
  assert.throws(()=>planSeatAssignment([sidecarSeat],crew,design,{itemId:"s4",person:"a",harness:true}),/Sidecars/);
  assert.throws(()=>planSeatAssignment([seat,second],crew,design,{itemId:"s1",person:"a",harness:true}),/already/);
  assert.equal(protectedCrew([sidecarSeat],"a"),false);
  const valid=planSeatAssignment([seat,second],crew,design,{itemId:"s1",person:"b",harness:true});
  assert.deepEqual(valid.update,{"system.assignedCrew":"b","system.seatHarness":true});
});
