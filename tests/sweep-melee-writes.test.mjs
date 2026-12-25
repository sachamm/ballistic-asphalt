// SPDX-License-Identifier: GPL-3.0-only
// An area sweep and a melee attack roll first, then save what they spend in one update that is read back (#35).
// A refused or failed save fires or strikes nothing; a queue save that fails after the spend says what to apply by hand.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {scene,driver,vehicle,token,command,resetGameplay,saved} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as resolved");};
// 2d6 attack rolls in order, then the damage roll.
async function withRolls(results,run) {
  const original=globalThis.Roll,queue=[...results];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const r=queue.shift();this.total=r.total;this.dice=[{results:r.dice.map(result=>({result,active:true}))}];return this;}};
  try{return await run();}finally{globalThis.Roll=original;}
}
const ALL_HIT=[{total:12,dice:[6,6]},{total:12,dice:[6,6]},{total:12,dice:[4,4,4]}];
const ONE_MISS=[{total:12,dice:[6,6]},{total:2,dice:[1,1]},{total:12,dice:[4,4,4]}];
async function sweepFixture(preset="laser") {
  const gunner=driver("Sweeper"),p1=driver("Ped 1"),p2=driver("Ped 2");
  for(const p of [p1,p2]){p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:20,max:20};}
  const car=vehicle("Car",gunner);car.system.power={value:50,max:50};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}},structuredClone(PRESETS[preset])]);
  const weapon=car.items.at(-1);
  game.actors.push(gunner,p1,p2,car);token(car,0,500,0);
  const targets=[token(p1,0,200,0),token(p2,30,200,0)];canvas.scene=scene;
  await command("start");
  const spent=()=>({power:car.system.power.value,ammunition:weapon.system.ammunition?.value??null,weapon:weapon.system.lastFired??"",sweeps:(encounter().pendingSweeps??[]).length,queued:encounter().pending.length});
  return {gunner,car,weapon,targets,spent,sweep:(rolls=ALL_HIT)=>withRolls(rolls,()=>command("areaSweep",car,{itemId:weapon.id,targetUuids:targets.map(t=>t.uuid)}))};
}
const refuse={cancel:async()=>undefined,throw:async()=>{throw new Error("secret hook detail");}};

for(const preset of ["laser","gun"]) test(`a ${preset} sweep saves its ammunition or power and its weapon stamp in one vehicle update`,async()=>{
  const f=await sweepFixture(preset),vehicleUpdate=f.car.update,weaponUpdate=f.weapon.update,updates=[];
  f.car.update=async function(update,...rest){updates.push(update);return vehicleUpdate.call(this,update,...rest);};
  f.weapon.update=async()=>assert.fail("the weapon is saved through its vehicle");
  const before=f.spent();
  assert.match(await f.sweep(),/2\/2 hits/);f.weapon.update=weaponUpdate;
  assert.equal(updates.length,1);assert.equal(updates[0].items.length,1);assert.equal(updates[0].items[0]._id,f.weapon.id);
  assert.equal(f.weapon.system.lastFired,`${saved.id}:1`);assert.equal(f.gunner.system.lastFired,`${saved.id}:1`);
  if(preset==="laser")assert.equal(f.car.system.power.value,before.power-f.weapon.system.energyCost);else assert.equal(f.weapon.system.ammunition.value,before.ammunition-1);
  assert.equal(f.spent().queued,2);
});

for(const mode of ["cancel","throw"]) {
  test(`a sweep whose vehicle update is not saved (${mode}) fires nothing and queues nothing; the firing action stays used`,async()=>{
    const f=await sweepFixture(),before=f.spent();
    f.car.update=refuse[mode];
    const error=await failure(f.sweep(ONE_MISS));
    assert.match(error.message,/the vehicle update (was cancelled|failed \(.*\))\. Nothing was fired; this firing action is used\./);
    assert.equal(error.message.includes("secret hook detail"),mode==="throw");if(mode==="throw")assert.doesNotMatch(error.publicMessage,/secret hook detail/);
    assert.deepEqual(f.spent(),before);assert.equal(f.gunner.system.lastFired,`${saved.id}:1`);
  });
  test(`a sweep whose crew action is not recorded (${mode}) fires nothing and spends nothing`,async()=>{
    const f=await sweepFixture(),before=f.spent(),update=f.gunner.update;
    f.gunner.update=refuse[mode];
    const error=await failure(f.sweep());
    assert.match(error.message,/nothing was fired\.$/);if(mode==="throw")assert.doesNotMatch(error.message,/secret hook detail/);
    assert.deepEqual(f.spent(),before);assert.equal(f.gunner.system.lastFired,"");
    f.gunner.update=update;assert.match(await f.sweep(),/2\/2 hits/);
  });
}

test("a sweep that fired but whose result is not saved says what the GM applies by hand, and is not offered again",async()=>{
  for(const [rolls,byHand] of [[ALL_HIT,/applies it by hand: 6 to Ped 1, 6 to Ped 2\./],[ONE_MISS,/applies it by hand: 1 adjacent victim of the defender's choice among Ped 1 \(6\), Ped 2 \(6\)\./]]) {
    resetGameplay();
    const f=await sweepFixture(),set=game.settings.set;
    game.settings.set=async()=>{throw new Error("secret store detail");};
    const error=await failure(f.sweep(rolls));game.settings.set=set;
    assert.match(error.message,/Car: the area sweep was fired, but its result was not saved \(.*secret store detail.*\)\. Do not fire it again/);assert.match(error.message,byHand);
    assert.equal(error.committed,true);assert.doesNotMatch(error.publicMessage,/secret store detail/);
    assert.equal(f.car.system.power.value,50-f.weapon.system.energyCost);
    await assert.rejects(f.sweep(),/already|fired/i);
  }
});

async function meleeFixture() {
  const striker=driver("Striker"),other=driver("Driver"),car=vehicle("Adjacent car",other),victim=driver("Victim");
  striker.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};victim.system.bodyArmor={value:10,max:10};
  game.actors.push(striker,other,car,victim);
  const foot=token(striker,0,400,0),counter=token(car,0,400,0),person=token(victim,25,400,0);canvas.scene=scene;
  await command("setupPersonal",striker,{preset:"lightPistol"});const weapon=striker.items[0];await command("start");
  foot.x=counter.x-25;foot.y=counter.y+25;person.x=foot.x+25;person.y=foot.y;
  const six=run=>withRolls(Array.from({length:4},()=>({total:6,dice:[6]})),run);
  return {striker,weapon,car,victim,
    club:()=>six(()=>command("meleeAttack",striker,{targetUuid:counter.uuid,mode:"carriedWeapon",itemId:weapon.id})),
    punch:()=>withRolls([{total:12,dice:[6,6]},{total:6,dice:[6]}],()=>command("meleeAttack",striker,{targetUuid:person.uuid}))};
}

test("a strike on a vehicle saves the attacker's action and the broken weapon in one update",async()=>{
  const f=await meleeFixture(),update=f.striker.update,updates=[];
  f.striker.update=async function(change,...rest){updates.push(change);return update.call(this,change,...rest);};
  f.weapon.update=async()=>assert.fail("the held weapon is saved through its owner");
  await f.club();
  assert.equal(updates.length,1);assert.equal(updates[0].items[0]._id,f.weapon.id);
  assert.equal(f.weapon.system.durability.value,0);assert.equal(f.striker.system.pedestrian.melee.count,1);assert.equal(f.striker.system.lastFired,`${saved.id}:1`);
});

for(const mode of ["cancel","throw"]) test(`a melee attack that is not saved (${mode}) uses no attack, breaks nothing and queues nothing`,async()=>{
  const f=await meleeFixture(),update=f.striker.update,durability=f.weapon.system.durability.value;
  f.striker.update=refuse[mode];
  for(const attack of [f.club,f.punch]) {
    const error=await failure(attack());
    assert.match(error.message,/Striker: the melee attack was not saved \(.*\); no attack was used and nothing was applied\. Its rolls are discarded: attack again\./);
    assert.equal(error.message.includes("secret hook detail"),mode==="throw");if(mode==="throw")assert.doesNotMatch(error.publicMessage,/secret hook detail/);
  }
  assert.equal(f.weapon.system.durability.value,durability);assert.equal(f.striker.system.lastFired,"");assert.equal(f.striker.system.pedestrian.melee?.count??0,0);assert.equal(encounter().pending.length,0);
  f.striker.update=update;
  assert.match(await f.punch(),/1\/\d+ melee attacks used/);assert.equal(encounter().pending.length,1);
});

test("a melee attack whose damage cannot be queued stays used and names the damage for the GM",async()=>{
  const f=await meleeFixture(),set=game.settings.set;
  game.settings.set=async()=>{throw new Error("secret store detail");};
  const error=await failure(f.punch());game.settings.set=set;
  assert.match(error.message,/Striker: the melee attack is used, but its damage was not queued \(.*\)\. Do not attack again for it; the GM applies \d+ damage to Victim by hand\./);
  assert.equal(error.committed,true);assert.doesNotMatch(error.publicMessage,/secret store detail/);
  assert.equal(f.striker.system.pedestrian.melee.count,1);
});
