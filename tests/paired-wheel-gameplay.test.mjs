// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {refreshHandlingEquipment} from "../module/services/equipment.mjs";
import {resetGameplay,driver,vehicle,token,gun,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
async function pair({active=false}={}) {
  const person=driver("Pilot"),car=vehicle("Six-wheel car",person);game.actors.push(person,car);car.system.design.wheels=6;
  if(active)await command("preset",car,{preset:"activeSuspension"});
  await command("build",car);return {person,car};
}
for(const active of [false,true])test(`a paired wheel loss charges once through document updates, active ${active}`,async()=>{
  const {car}=await pair({active});assert.equal(car.system.handlingClass,active?4:3);
  await command("wheel",car,{tire:2});assert.equal(car.system.handlingClass,active?2:0);assert.equal(car.system.tires[4].value,9);
  await command("wheel",car,{tire:4});assert.equal(car.system.handlingClass,active?2:0);
  await assert.rejects(command("wheel",car,{tire:4}),/already/);assert.equal(car.system.handlingClass,active?2:0);
  await command("build",car);assert.equal(car.system.handlingClass,active?2:0);await command("build",car);assert.equal(car.system.handlingClass,active?2:0);
});
test("restoring wheel assemblies preserves missing tires and counts only the remaining corner condition",async()=>{
  const {car}=await pair();await command("wheel",car,{tire:2});await command("wheel",car,{tire:4});
  await command("wheel",car,{tire:2,present:true});assert.equal(car.system.handlingClass,0);
  await command("wheel",car,{tire:4,present:true});assert.equal(car.system.handlingClass,1);
  for(const index of [2,4]){assert.equal(car.system.tires[index].wheelLost,false);assert.equal(car.system.tires[index].value,0);assert.equal(car.system.tires[index].missing,true);}
});
test("active-system changes use the one-point coefficient difference plus the separate on-road bonus",async()=>{
  const {car}=await pair();await command("wheel",car,{tire:2});assert.equal(car.system.handlingClass,0);
  await command("preset",car,{preset:"activeSuspension"});await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,2);await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,2);
  const controller=car.items.find(item=>item.system.kind==="activeSuspension");await controller.update({"system.durability.value":0});await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,0);await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,0);
  await controller.update({"system.durability.value":1});await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,2);
});
test("an unchanged legacy HC value is preserved until explicit absolute recalculation",async()=>{
  const {car}=await pair();car.system.tires[2]={...car.system.tires[2],value:0,wheelLost:true,missing:true};car.system.handlingClass=3;
  await refreshHandlingEquipment(car);assert.equal(car.system.handlingClass,3);
  await command("build",car);assert.equal(car.system.handlingClass,0);await command("build",car);assert.equal(car.system.handlingClass,0);
});
test("initialized encounter startup normalizes a stored paired-wheel penalty without repeated subtraction",async()=>{
  const {car}=await pair();token(car,0,400,0);car.system.tires[2]={...car.system.tires[2],value:0,wheelLost:true,missing:true};car.system.handlingClass=3;
  await command("start");assert.equal(car.system.handlingClass,0);await command("end");await command("start");assert.equal(car.system.handlingClass,0);
});
test("a final enemy tire hit on a pair applies the whole-wheel penalty at phase end",async()=>{
  const {car}=await pair(),person=driver("Attacker"),attacker=vehicle("Attacker car",person);game.actors.push(person,attacker);const source=token(attacker,0,400,0),target=token(car,0,0,180),weapon=await gun(attacker);car.system.tires[2].value=3;
  await command("start");await command("attack",attacker,{tokenUuid:source.uuid,targetUuid:target.uuid,itemId:weapon.id,person:person.id,side:"front",targetType:"tire",tire:2,modifier:10});assert.equal(car.system.handlingClass,3);
  await command("next");assert.equal(car.system.tires[2].wheelLost,true);assert.equal(car.system.tires[4].wheelLost,false);assert.equal(car.system.tires[4].value,9);assert.equal(car.system.handlingClass,0);
});
