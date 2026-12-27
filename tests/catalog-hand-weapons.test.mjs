// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), p. 133: seven hand-to-hand weapons and the rules their entries state (#27 step 2).
// Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {bladeDamage,bladeTargetAllowed,bladeStrikesVehicles,bladeBreaksOn,bayonetBlade,HAND_TO_HAND_ONLY} from "../module/rules/personal-blades.mjs";
import {vestSlot,packable} from "../module/rules/personal-storage.mjs";
import {PUBLICATIONS,OPTIONAL_PUBLICATIONS,publicationSettingKey,sourceOf,sourceLabel} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-from-hell-1992";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
// Every 2d6 totals `attack`; every 1d6 shows `die`.
const fixDice=(attack,die)=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const total=this.formula==="2d6"?attack:this.formula==="1d6"?die:null;if(total!==null){this.total=total;this.dice=[{results:[{result:total,active:true}]}];}return this;}};};
beforeEach(resetGameplay);

// key: [GE, damage, to hit, price]
const WEAPONS={
  axe:[3,"1d6",9,50],
  hatchet:[1,"1d6-2",8,25],
  chainsaw:[4,"1d6+1",9,150],
  knife:[1,"1d6-4",5,25],
  machete:[2,"1d6-3",7,75],
  spear:[3,"1d6-2",7,50],
  sword:[2,"1d6-1",7,200]
};

test("the catalogue is a registered publication, off until a world's GM allows it",()=>{
  assert.equal(PUBLICATIONS[BOOK].label,"Catalog from Hell (1992)");
  assert.ok(OPTIONAL_PUBLICATIONS.includes(BOOK));
  assert.equal(sourceLabel({publication:BOOK,page:133}),"Catalog from Hell (1992), p. 133");
});

test("each weapon carries its entry's bulk, damage, to-hit number and price",()=>{
  for(const [key,[ge,damage,toHit,cost]] of Object.entries(WEAPONS)) {
    const preset=PERSONAL_PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:133},key);
    assert.deepEqual([preset.type,data.kind,data.personal,data.personalMelee,data.ge,data.damage,data.toHit,data.cost,data.ammunition.max,data.personalProfile],["weapon","personalWeapon",true,true,ge,damage,toHit,cost,0,key],key);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>sourceOf(PERSONAL_PRESETS[key]).publication===BOOK&&PERSONAL_PRESETS[key].system.personalMelee).sort(),Object.keys(WEAPONS).sort());
  // The bat, chains and pike are Dueltrack's (tests/dueltrack-hand-weapons.test.mjs, tests/dueltrack-low-tech-weapons.test.mjs); compendiumSword is Compendium p. 40 (tests/compendium-skills.test.mjs).
  assert.deepEqual([...HAND_TO_HAND_ONLY].sort(),[...Object.keys(WEAPONS),"bat","compendiumSword","heavyChain","cycleChain","pike"].sort());
});

test("damage is one die with the weapon's modifier: at least 1 to a person, the bare result to a tire or armor",()=>{
  assert.deepEqual([1,2,6].map(roll=>bladeDamage(roll)),[1,1,4],"the bayonet knife is unchanged");
  assert.deepEqual([1,6].map(roll=>bladeDamage(roll,{formula:"1d6"})),[1,6]);
  assert.deepEqual([1,6].map(roll=>bladeDamage(roll,{formula:"1d6+1"})),[2,7]);
  assert.deepEqual([1,4,5,6].map(roll=>bladeDamage(roll,{formula:"1d6-4"})),[1,1,1,2]);
  assert.deepEqual([1,4,5,6].map(roll=>bladeDamage(roll,{formula:"1d6-4",object:true})),[0,0,1,2]);
  assert.equal(bladeDamage(3,{formula:"1d6-1",martialDamage:1,armorSpikes:true}),4);
  assert.equal(bladeDamage(3,{formula:"1d6-1",martialDamage:1,armorSpikes:true,object:true}),2,"skill and spikes add nothing against a vehicle");
  assert.throws(()=>bladeDamage(3,{formula:"2d6"}),/one die with a fixed modifier/);
});

test("only the axe and hatchet damage vehicle armor, only the chain saw breaks, and none is a bayonet",()=>{
  for(const key of Object.keys(WEAPONS)) {
    const item=PERSONAL_PRESETS[key],armor=["axe","hatchet"].includes(key);
    assert.equal(bladeStrikesVehicles(item),armor,key);
    assert.deepEqual([bladeTargetAllowed("pedestrian",item),bladeTargetAllowed("tire",item),bladeTargetAllowed("vehicle",item)],[true,true,armor],key);
    assert.equal(bladeBreaksOn(item),key==="chainsaw"?2:null,key);
    assert.equal(bayonetBlade(item),false,key);
    assert.equal(vestSlot(item),key==="knife"?"knife":null,key);
    assert.equal(packable(item),true,key);
  }
  const bayonet=PERSONAL_PRESETS.blade;
  assert.deepEqual([bayonetBlade(bayonet),vestSlot(bayonet),bladeStrikesVehicles(bayonet),bladeBreaksOn(bayonet),bladeTargetAllowed("tire",bayonet),bladeTargetAllowed("vehicle",bayonet)],[true,"knife",false,null,true,false]);
});

async function duel(preset,{armor=0}={}) {
  allow();
  const fighter=driver("Fighter"),victim=driver("Victim");fighter.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};
  if(armor)victim.system.bodyArmor={value:armor,max:armor};
  game.actors.push(fighter,victim);token(fighter,0,400,0);const target=token(victim,25,400,0);canvas.scene=scene;
  await command("setupPersonal",fighter,{preset});
  return {fighter,victim,target,weapon:fighter.items.at(-1)};
}
async function besideCar(preset) {
  allow();
  const fighter=driver("Fighter"),owner=driver("Driver"),car=vehicle("Parked car",owner);fighter.system.pedestrian={pace:"stationary"};
  game.actors.push(fighter,owner,car);const foot=token(fighter,0,400,0),counter=token(car,0,400,0);canvas.scene=scene;
  await command("setupPersonal",fighter,{preset});const weapon=fighter.items.at(-1);
  await command("start");foot.x=counter.x-25;foot.y=counter.y+25;
  return {fighter,car,counter,weapon};
}

test("a world sells them only when it allows the catalogue",async()=>{
  const person=driver("Buyer");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"axe"}),/Catalog from Hell \(1992\), which this world does not allow/);
  allow();
  await command("setupPersonal",person,{preset:"axe"});
  assert.deepEqual(person.items[0].flags["ballistic-asphalt"].source,{publication:BOOK,page:133});
});

test("against a person each rolls its own to-hit number and does its own damage",async()=>{
  const {fighter,victim,target,weapon}=await duel("sword",{armor:20});
  await command("start");
  await assert.rejects(command("personalAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid}),/adjacent melee/);
  fixDice(12,4);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"});
  assert.match(report,/vs 7; hit/);assert.match(report,/3 damage queued/);
  await command("next");assert.equal(victim.system.bodyArmor.value,17);
});

test("the knife hits on 5 and still does at least 1 to a person",async()=>{
  const {fighter,target,weapon}=await duel("knife",{armor:20});
  await command("start");fixDice(12,1);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"});
  assert.match(report,/vs 5; hit/);assert.equal(saved.pending[0].amount,1);
});

test("an axe damages the armor facing it strikes, rolling to hit, and is not ruined",async()=>{
  const {fighter,car,counter,weapon}=await besideCar("axe");
  fixDice(12,5);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade"});
  assert.match(report,/left armor, melee 2d6 12, total \d+ vs 9; hit/);assert.match(report,/5 damage queued/);
  assert.equal(weapon.system.durability.value,1);
  assert.deepEqual([fighter.system.pedestrian.melee.count,fighter.system.pedestrian.melee.vehicles],[1,0],"not the one improvised strike a turn");
  await command("next");assert.equal(car.system.armor.left.value,15);
});

test("a hatchet can do nothing to armor on a low die, and a miss queues nothing",async()=>{
  const {fighter,car,counter,weapon}=await besideCar("hatchet");
  fixDice(12,2);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade"}),/0 damage queued/);
  assert.equal(saved.pending.length,0);
  await phases(5);fixDice(3,6);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade"}),/vs 8; miss/);
  assert.equal(saved.pending.length,0);assert.equal(car.system.armor.left.value,20);
});

test("a blade without the vehicle note is refused against armor but may strike a tire at -3",async()=>{
  const {fighter,car,counter,weapon}=await besideCar("machete");
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade"}),/damages people and tires only/);
  assert.equal(fighter.system.lastFired,"");
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade",tire:9}),/Tire/);
  const before=car.system.tires[0].value;
  car.system.design.body="compact";fixDice(12,6);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade",tire:0});
  assert.match(report,/tire 1, melee 2d6 12/);assert.match(report,/"location":-3/);assert.match(report,/3 damage queued/);
  // A compact struck from the left: -1 for its size (Classic p. 27).
  assert.match(report,/"size":-1/);
  assert.deepEqual([saved.pending[0].tire,saved.pending[0].wheelDamage,saved.pending[0].amount],[0,true,3]);
  await command("next");
  assert.equal(car.system.tires[0].value,before-3);assert.equal(car.system.armor.left.value,20);
});

test("the Classic bayonet knife strikes a tire the same way, and a fist or a club cannot",async()=>{
  const {fighter,car,counter,weapon}=await besideCar("blade");
  await assert.rejects(command("meleeAttack",fighter,{targetUuid:counter.uuid,tire:0}),/Only a blade can strike a tire/);
  const before=car.system.tires[0].value;
  fixDice(12,6);
  await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade",tire:0});
  await command("next");assert.equal(car.system.tires[0].value,before-4);
});

test("a tire cannot be chosen on a person, and a lost tire cannot be struck",async()=>{
  const {fighter,target,weapon}=await duel("machete");
  await command("start");
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade",tire:0}),/only on a vehicle/);
  resetGameplay();
  const beside=await besideCar("machete");
  beside.car.system.tires[0].value=0;
  await assert.rejects(command("meleeAttack",beside.fighter,{itemId:beside.weapon.id,targetUuid:beside.counter.uuid,mode:"blade",tire:0}),/already gone/);
});

test("the chain saw breaks on a to-hit roll of 2 and cannot be used until repaired",async()=>{
  const {fighter,victim,target,weapon}=await duel("chainsaw",{armor:20});
  await command("start");fixDice(2,6);
  const report=await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade",modifier:30});
  assert.match(report,/Chainsaw broke on a to-hit roll of 2/);
  assert.equal(weapon.system.durability.value,0);
  await phases(5);
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade"}),/available retrieved blade/);
  assert.match(report,/vs 9; miss/);
  assert.equal(victim.system.bodyArmor.value,20,"a roll of 2 always misses");
});

test("on any other roll the chain saw does one die plus 1 and stays whole",async()=>{
  const {fighter,target,weapon}=await duel("chainsaw",{armor:20});
  await command("start");fixDice(3,6);
  assert.match(await command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:target.uuid,mode:"blade",modifier:30}),/7 damage queued/);
  assert.equal(weapon.system.durability.value,1);
});

test("none of them fits a rifle as a bayonet, and only the small knife fits a vest",async()=>{
  allow();
  const person=driver("Collector");game.actors.push(person);
  await command("setupPersonal",person,{preset:"rifle"});const rifle=person.items.at(-1);
  await command("setupPersonal",person,{preset:"hatchet"});const hatchet=person.items.at(-1);
  await assert.rejects(command("attachBayonet",person,{itemId:hatchet.id,rifleId:rifle.id}),/Only a bayonet knife fits a rifle/);
  await command("setupPersonal",person,{preset:"blade"});const bayonet=person.items.at(-1);
  await command("attachBayonet",person,{itemId:bayonet.id,rifleId:rifle.id});
  assert.equal(bayonet.system.attachedTo,rifle.id);
});

// 2039 Catalog Update (1989), p. 38.
const UPDATE="catalog-2039-1989";
test("the derringer carries its entry: $30, to hit 8, 2 points, two $1 shots, $32 loaded",async()=>{
  const {personalLoadedPrice,personalDamage}=await import("../module/rules/personal-equipment.mjs");
  const preset=PERSONAL_PRESETS.derringer,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:UPDATE,page:38});
  assert.equal(PUBLICATIONS[UPDATE].label,"2039 Catalog Update (1989)");
  assert.deepEqual([preset.type,data.kind,data.ge,data.damage,data.toHit,data.cost,data.ammunition,data.ammoCost,data.vehicleEffect,Boolean(data.personalMelee)],["weapon","personalWeapon",0,"2",8,30,{value:2,max:2},1,"none",false]);
  assert.equal(personalLoadedPrice(preset),32);
  assert.equal(personalDamage(2,{target:"vehicle",vehicleEffect:data.vehicleEffect}),0,"no effect on vehicle armor");
  assert.equal(vestSlot(preset),"pistol");
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>sourceOf(PERSONAL_PRESETS[key]).publication===UPDATE),["lifeJacket","divingGear","armoredDivingGear","derringer"]);
});

test("one derringer has no bulk and each further one is a quarter GE",async()=>{
  const {personalLoad,DERRINGER_EXTRA_BULK}=await import("../module/rules/personal-equipment.mjs");
  const one=(id,changes={})=>({id,...structuredClone(PERSONAL_PRESETS.derringer),system:{...structuredClone(PERSONAL_PRESETS.derringer.system),...changes}});
  assert.equal(DERRINGER_EXTRA_BULK,0.25);
  assert.equal(personalLoad([one("a")]),0);
  assert.equal(personalLoad([one("a"),one("b")]),0.25);
  assert.equal(personalLoad([one("a"),one("b"),one("c")]),0.5);
  assert.equal(personalLoad([one("a",{quantity:3})]),0.5);
  assert.equal(personalLoad([one("a"),{id:"r",...structuredClone(PERSONAL_PRESETS.rifle)}]),2);
  const game_=globalThis.game.settings.get;globalThis.game.settings.get=(scope,key)=>key===publicationSettingKey(UPDATE)?true:game_(scope,key);
  const person=driver("Gambler");game.actors.push(person);
  for(let i=0;i<3;i++)await command("setupPersonal",person,{preset:"derringer"});
  assert.equal(personalLoad(person.items.contents),0.5);
});

test("a world sells the derringer only when it allows the 2039 catalogue",async()=>{
  const person=driver("Gambler");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"derringer"}),/2039 Catalog Update \(1989\), which this world does not allow/);
  allow();
  await assert.rejects(command("setupPersonal",person,{preset:"derringer"}),/which this world does not allow/,"another book's setting does not allow it");
});

test("a packed derringer counts a quarter GE in its backpack, and a tireless target cannot have a tire struck",async()=>{
  const {itemBulk}=await import("../module/rules/personal-storage.mjs");
  assert.equal(itemBulk({system:{...structuredClone(PERSONAL_PRESETS.derringer.system),storedIn:"pack"}}),0.25);
  assert.equal(itemBulk({system:{...structuredClone(PERSONAL_PRESETS.derringer.system),quantity:4}}),1);
  assert.equal(itemBulk(PERSONAL_PRESETS.lightPistol),1);
  const {fighter,car,counter,weapon}=await besideCar("machete");
  car.system.tires=[];
  await assert.rejects(command("meleeAttack",fighter,{itemId:weapon.id,targetUuid:counter.uuid,mode:"blade",tire:0}),/no tires to strike/);
});

test("the derringer fires its two shots at 8 for 2 points each and is refilled for $1 a round",async()=>{
  const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(UPDATE)?true:get(scope,key);
  const shooter=driver("Gambler"),victim=driver("Victim");shooter.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};victim.system.bodyArmor={value:20,max:20};
  shooter.system.campaign={funds:10,log:[]};
  game.actors.push(shooter,victim);token(shooter,0,400,0);const target=token(victim,50,400,0);canvas.scene=scene;
  await command("setupPersonal",shooter,{preset:"derringer"});const gun=shooter.items[0];
  await command("start");fixDice(12,1);
  const report=await command("personalAttack",shooter,{itemId:gun.id,targetUuid:target.uuid});
  assert.match(report,/vs 8/);assert.equal(gun.system.ammunition.value,1);
  await command("next");assert.equal(victim.system.bodyArmor.value,18);
  await phases(4);await command("personalAttack",shooter,{itemId:gun.id,targetUuid:target.uuid});
  assert.equal(gun.system.ammunition.value,0);
  await phases(5);await assert.rejects(command("personalAttack",shooter,{itemId:gun.id,targetUuid:target.uuid}));
  await command("end");
  assert.match(await command("refillPersonal",shooter,{itemId:gun.id}),/2 rounds purchased for \$2/);
  assert.equal(gun.system.ammunition.value,2);
});
