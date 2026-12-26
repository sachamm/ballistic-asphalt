// SPDX-License-Identifier: GPL-3.0-only
// Dueltrack (1986), p. 16: the bat and the two chains from its hand weapon table (#27). Numbers were read from the
// page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {bladeDamage,bladeTargetAllowed,bladeStrikesVehicles,bladeBreaksOn,bayonetBlade,HAND_TO_HAND_ONLY} from "../module/rules/personal-blades.mjs";
import {vestSlot,packable} from "../module/rules/personal-storage.mjs";
import {publicationSettingKey,sourceOf,sourceLabel} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="dueltrack-1986";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
// Every 2d6 totals `attack`; every 1d6 shows `die`.
const fixDice=(attack,die)=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const total=this.formula==="2d6"?attack:this.formula==="1d6"?die:null;if(total!==null){this.total=total;this.dice=[{results:[{result:total,active:true}]}];}return this;}};};
beforeEach(resetGameplay);

// key: [bulk, damage, to hit, price]
const WEAPONS={bat:[2,"1d6-2",9,20],heavyChain:[1,"1d6-2",9,50],cycleChain:[1,"1d6-4",9,30]};

test("each weapon carries the table's bulk, damage, to-hit number and price",()=>{
  for(const [key,[ge,damage,toHit,cost]] of Object.entries(WEAPONS)) {
    const preset=PERSONAL_PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:16},key);
    assert.deepEqual([preset.type,data.kind,data.personal,data.personalMelee,data.ge,data.damage,data.toHit,data.cost,data.ammunition.max,data.personalProfile],["weapon","personalWeapon",true,true,ge,damage,toHit,cost,0,key],key);
    assert.ok(HAND_TO_HAND_ONLY.includes(key),key);
  }
  assert.equal(sourceLabel({publication:BOOK,page:16}),"Dueltrack (1986), p. 16");
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>sourceOf(PERSONAL_PRESETS[key]).publication===BOOK&&PERSONAL_PRESETS[key].system.personalMelee).sort(),[...Object.keys(WEAPONS),"pike"].sort());
});

test("they strike people and tires, never armor; none breaks, fits a rifle or a knife sheath",()=>{
  for(const key of Object.keys(WEAPONS)) {
    const item=PERSONAL_PRESETS[key];
    assert.deepEqual([bladeTargetAllowed("pedestrian",item),bladeTargetAllowed("tire",item),bladeTargetAllowed("vehicle",item)],[true,true,false],key);
    assert.deepEqual([bladeStrikesVehicles(item),bladeBreaksOn(item),bayonetBlade(item),vestSlot(item),packable(item)],[false,null,false,null,true],key);
  }
  assert.deepEqual([1,3,6].map(roll=>bladeDamage(roll,{formula:"1d6-2"})),[1,1,4]);
  assert.deepEqual([1,5,6].map(roll=>bladeDamage(roll,{formula:"1d6-4"})),[1,1,2]);
  assert.deepEqual([4,5,6].map(roll=>bladeDamage(roll,{formula:"1d6-4",object:true})),[0,1,2]);
});

async function duel(preset,{armor=20}={}) {
  const fighter=driver("Fighter"),victim=driver("Victim");fighter.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};
  victim.system.bodyArmor={value:armor,max:armor};
  game.actors.push(fighter,victim);token(fighter,0,400,0);const target=token(victim,25,400,0);canvas.scene=scene;
  await command("setupPersonal",fighter,{preset});
  return {fighter,victim,target,weapon:fighter.items.at(-1)};
}

test("a world sells them only when it allows Dueltrack",async()=>{
  const person=driver("Buyer");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"bat"}),/Dueltrack \(1986\), which this world does not allow/);
  allow();
  await command("setupPersonal",person,{preset:"bat"});
  assert.deepEqual(person.items[0].flags["ballistic-asphalt"].source,{publication:BOOK,page:16});
});

test("the bat hits on 9 for one die less 2",async()=>{
  allow();
  const {fighter,victim,target,weapon}=await duel("bat");
  await command("start");
  await assert.rejects(command("personalAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid}),/adjacent melee/);
  fixDice(12,5);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"});
  assert.match(report,/vs 9; hit/);assert.match(report,/3 damage queued/);
  await command("next");assert.equal(victim.system.bodyArmor.value,17);
});

test("a cycle chain does at least 1 to a person",async()=>{
  allow();
  const {fighter,target,weapon}=await duel("cycleChain");
  await command("start");fixDice(12,2);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"}),/vs 9; hit/);
  assert.equal(saved.pending[0].amount,1);
});

test("a heavy chain misses a person on a low roll, and hits for one die less 2",async()=>{
  allow();
  const {fighter,victim,target,weapon}=await duel("heavyChain");
  await command("start");fixDice(3,6);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"}),/vs 9; miss/);
  assert.equal(saved.pending.length,0);
  await phases(5);fixDice(12,6);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"}),/vs 9; hit/);
  assert.equal(saved.pending[0].amount,4);
  await command("next");assert.equal(victim.system.bodyArmor.value,16);
});

test("a heavy chain is refused against a car's armor",async()=>{
  allow();
  const fighter=driver("Fighter"),owner=driver("Driver"),car=vehicle("Parked car",owner);fighter.system.pedestrian={pace:"stationary"};
  game.actors.push(fighter,owner,car);const foot=token(fighter,0,400,0),counter=token(car,0,400,0);canvas.scene=scene;
  await command("setupPersonal",fighter,{preset:"heavyChain"});const weapon=fighter.items.at(-1);
  await command("start");foot.x=counter.x-25;foot.y=counter.y+25;
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade"}),/damages people and tires only/);
  assert.equal(car.system.armor.left.value,20);assert.equal(saved.pending.length,0);
});
