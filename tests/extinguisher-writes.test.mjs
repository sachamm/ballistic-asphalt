// SPDX-License-Identifier: GPL-3.0-only
// A portable extinguisher's use and refill read their writes back (#35). The use and the turn's action are one update
// of the character; the fire is the vehicle's, a second document, and a fire not saved as out is named for the GM.
import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";

let BaseRoll=null;
beforeEach(()=>resetGameplay());
afterEach(()=>{if(BaseRoll)globalThis.Roll=BaseRoll;BaseRoll=null;});
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as done");};
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};
function rolls(die) {
  BaseRoll=globalThis.Roll;
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=die;this.dice=[{results:[{result:die,active:true}]}];}return this;}};
}
async function burningCar() {
  const p=driver("Occupant"),a=vehicle("Burning car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);
  const target=token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0];
  await command("start");a.system.burning=true;rolls(1);
  return {p,a,item,use:()=>command("usePortableExtinguisher",p,{itemId:item.id,targetUuid:target.uuid,fireType:"standard"})};
}

for(const mode of ["cancel","throw"]) test(`an extinguisher use that is not saved (${mode}) spends nothing and leaves the fire`,async()=>{
  const f=await burningCar(),update=f.p.update;
  f.p.update=refuse[mode];
  const error=await failure(f.use());
  assert.match(error.message,/^Occupant: the use of .+ could not be saved \(.+\); nothing changed\.$/);
  assert.equal(error.message.includes("secret hook detail"),mode==="throw");
  assert.equal(f.item.system.charges.value,20);assert.equal(f.p.system.lastFired,"");assert.equal(f.a.system.burning,true);
  f.p.update=update;
  assert.match(await f.use(),/extinguished; 19 uses remain/);assert.equal(f.a.system.burning,false);
});

test("the use and the turn's action are one update of the character",async()=>{
  const f=await burningCar(),update=f.p.update,updates=[];
  f.p.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
  f.item.update=async()=>assert.fail("the extinguisher is saved through its carrier");
  await f.use();
  assert.equal(updates.length,1);assert.equal(updates[0].items[0]._id,f.item.id);assert.ok(updates[0]["system.lastFired"]);
});

for(const mode of ["cancel","throw"]) test(`a fire that is put out but not saved as out (${mode}) is named for the GM`,async()=>{
  const f=await burningCar();
  f.a.update=refuse[mode];
  const error=await failure(f.use());
  assert.match(error.message,/^Occupant, .+ → Burning car: 1d6 1 put the fire out and the use is spent, but Burning car's record could not be saved \(.+\)\. Do not use it again for this: the GM marks the fire as out\.$/);
  assert.equal(error.committed,true);assert.equal(f.item.system.charges.value,19);assert.equal(f.a.system.burning,true);
  if(mode==="throw"){assert.match(error.message,/secret hook detail/);assert.doesNotMatch(error.publicMessage,/secret hook detail/);}
});

test("a refill that is charged but not saved says so",async()=>{
  const p=driver("Responder");p.system.campaign={funds:50,log:[]};game.actors.push(p);
  await command("setupPersonal",p,{preset:"portableExtinguisher"});const item=p.items[0];item.system.charges.value=3;
  const update=p.update;
  // The charge is the character's own keyed update; only the update that carries the Item is refused.
  p.update=async function(change,...rest){return change.items?undefined:update.call(this,change,...rest);};
  item.update=async()=>assert.fail("the extinguisher is saved through its carrier");
  const error=await failure(command("refillPortableExtinguisher",p,{itemId:item.id}));
  assert.match(error.message,/^Responder: \$20 was charged, but the refill of .+ could not be saved \(the update was refused\)\. Do not buy it again: the GM refills it or refunds the charge\.$/);
  assert.equal(error.committed,true);assert.equal(item.system.charges.value,3);assert.equal(fundsBalance(p.system.campaign),30);
  p.update=update;
  await command("refillPortableExtinguisher",p,{itemId:item.id});assert.equal(item.system.charges.value,20);assert.equal(fundsBalance(p.system.campaign),10);
});
