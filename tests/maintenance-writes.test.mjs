// SPDX-License-Identifier: GPL-3.0-only
// Maintenance saves the service record, the payment and the part's own change in one update of the vehicle (#35).
// A refused update changes nothing; a salvaged part that was taken off but not recorded is named for the GM.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {withFundsScope} from "../module/services/funds.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {driver,vehicle,gun,command,resetGameplay} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the service was reported as done");};
async function shop() {
  const m=driver("Mechanic"),car=vehicle("Car",m);m.system.mechanic=3;game.actors.push(m,car);
  car.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  const weapon=await gun(car);weapon.system.durability.value=1;
  const service=(operation,extra={})=>command("service",car,{operation,target:weapon.id,person:m.id,tools:"basic",...extra});
  return {m,car,weapon,service};
}
const untouched=f=>{assert.equal(f.car.system.service.minutes,0);assert.equal(f.car.system.service.log.length,0);assert.equal(fundsBalance(f.car.system.service),1000);};

test("a paid repair is one update of the vehicle carrying the part's change",async()=>{
  const f=await shop(),update=f.car.update,updates=[];
  f.car.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
  f.weapon.update=async()=>assert.fail("the part is saved through its vehicle");
  await f.service("repair");
  const paid=updates.filter(change=>change.items);
  assert.equal(paid.length,1);assert.equal(paid[0].items[0]._id,f.weapon.id);assert.ok(paid[0]["system.service"]);
  assert.equal(f.weapon.system.durability.value,2);assert.equal(f.car.system.service.minutes,30);assert.ok(fundsBalance(f.car.system.service)<1000);
});

for(const scoped of [false,true]) test(`a refused repair or jury rig changes nothing (${scoped?"inside":"outside"} a command scope)`,async()=>{
  const f=await shop();
  // A complete four-case portable shop on the vehicle supplies the +1 a jury rig needs here.
  await f.car.createEmbeddedDocuments("Item",Array.from({length:4},()=>structuredClone(PRESETS.portableShopCase)));
  const update=f.car.update,rigging={tools:"portable"},run=task=>scoped?withFundsScope(`m${Math.random().toString(36).slice(2)}`,task):task();
  f.car.update=async()=>undefined;
  const repair=await failure(run(()=>f.service("repair")));
  assert.match(repair.message,/: the service work could not be saved \(the update was refused\); nothing changed\.$/);
  assert.equal(f.weapon.system.durability.value,1);untouched(f);
  f.weapon.system.durability.value=0;
  const rig=await failure(run(()=>f.service("juryRig",rigging)));
  assert.match(rig.message,/: the service work could not be saved \(the update was refused\); nothing changed\.$/);
  assert.equal(f.weapon.system.durability.value,0);assert.notEqual(f.weapon.system.juryRigged,true);untouched(f);
  f.car.update=update;
  await run(()=>f.service("juryRig",rigging));assert.equal(f.weapon.system.durability.value,1);assert.equal(f.weapon.system.juryRigged,true);
});

test("a repair whose update throws keeps the failure's own text and changes nothing",async()=>{
  const f=await shop();
  f.car.update=async()=>{throw new Error("validation failed");};
  assert.match((await failure(f.service("repair"))).message,/validation failed/);
  assert.equal(f.weapon.system.durability.value,1);untouched(f);
});

test("a salvage whose deletion is refused records nothing",async()=>{
  const f=await shop();
  f.car.deleteEmbeddedDocuments=async()=>[];
  const error=await failure(f.service("salvage"));
  assert.match(error.message,/: the part could not be taken off \(the deletion was refused\); nothing was recorded\.$/);
  assert.ok(f.car.items.get(f.weapon.id));assert.equal(f.car.system.service.salvaged.length,0);untouched(f);
});

test("a salvaged part whose record is not saved is named for the GM",async()=>{
  for(const mode of ["cancel","throw"]) {
    resetGameplay();
    const f=await shop(),name=f.weapon.name;
    f.car.update=mode==="cancel"?async()=>undefined:async()=>{throw new Error("secret hook detail");};
    const error=await failure(f.service("salvage"));
    assert.match(error.message,new RegExp(`^${name} was taken off Car, but the service record could not be saved \\(.*\\)\\. The part is not in the parts inventory: do not repeat the salvage; the GM adds the part by hand\\.$`));
    assert.equal(error.committed,true);assert.equal(f.car.items.get(f.weapon.id),undefined);assert.equal(f.car.system.service.salvaged.length,0);
    if(mode==="throw"){assert.match(error.message,/secret hook detail/);assert.doesNotMatch(error.publicMessage,/secret hook detail/);}
  }
});
