// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 90: training paint rounds (#27 step 3). The page gives $1 a round at the
// round's usual weight, half price for a single rocket, and a hit that does no damage and has no paint effect.
// The fixture's die always shows 3, so a modifier of 20 always hits.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS,ammunitionVariantKey,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {trainingRound} from "../module/rules/combat.mjs";
import {mineGoneOff} from "../module/rules/hazards.mjs";
import {tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// Weapons with rounds: [price of a round, weight of a round]. The weight is the plain round's.
const ROUNDS={gun:[1,2.5],rotary:[1,5],cannon:[1,10],recoilless:[1,5],antiArmor:[1,10],scatterGun:[1,1],heavyCannon:[1,10],microLauncher:[1,2.5],launcher:[1,5]};
// Single rockets and the pod: [price, weight]. Half the plain price, the same weight.
const ROCKETS={miniRocket:[25,20],lightRocket:[37.5,25],mediumRocket:[70,50],rocket:[100,100],rocketPod:[225,150]};

test("training rounds cost $1 at the plain round's weight, and a single rocket is half its price",()=>{
  assert.deepEqual(AMMUNITION_VARIANTS.training.weapons.filter(weapon=>sourceOf(PRESETS[ammunitionVariantKey(weapon,"training")]).publication===BOOK).sort(),[...Object.keys(ROUNDS),...Object.keys(ROCKETS)].sort());
  for(const [weapon,[perShot,shotWeight]] of Object.entries(ROUNDS)) {
    const preset=PRESETS[ammunitionVariantKey(weapon,"training")],data=preset.system,base=PRESETS[weapon].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:90},weapon);
    assert.deepEqual([data.ammoCost,data.ammoWeight,data.cost,data.weight],[perShot,shotWeight,base.cost,base.weight],weapon);
    assert.equal(shotWeight,base.ammoWeight,weapon);
  }
  for(const [weapon,[cost,weight]] of Object.entries(ROCKETS)) {
    const data=PRESETS[ammunitionVariantKey(weapon,"training")].system,base=PRESETS[weapon].system;
    assert.deepEqual([data.cost,data.weight,data.ammoCost,data.ammoWeight],[cost,weight,0,0],weapon);
    assert.deepEqual([cost,weight],[base.cost/2,base.weight],weapon);
  }
});

test("a training entry is the same weapon with no damage, no burst and no fire, and only these entries are marked",()=>{
  const changed=["damage","cost","ammoCost","burst","burstRadius","training"];
  const marked=Object.entries(PRESETS).filter(([,preset])=>preset.system.training&&!preset.system.rocketMagazine);
  assert.equal(marked.length,AMMUNITION_VARIANTS.training.weapons.length);
  for(const [key,preset] of marked) {
    const {variant,weapon}=preset.flags["ballistic-asphalt"].ammunition,base=PRESETS[weapon],data=preset.system;
    assert.equal(variant,"training",key);assert.equal(key,ammunitionVariantKey(weapon,"training"));
    assert.equal(preset.name,`${base.name}, training paint rounds`);
    const rest=system=>Object.fromEntries(Object.entries(system).filter(([field])=>!changed.includes(field)));
    assert.deepEqual(rest(data),rest(base.system),key);
    assert.deepEqual([data.damage,data.burst,data.burstRadius,data.fireModifier??0,burstSpecification(data).radius],["0",false,undefined,0,0],key);
    assert.equal(preset.flags["ballistic-asphalt"].supplementalSources,undefined,key);
  }
  // Lasers, flame projectors, dropped weapons and the grenade launcher are not offered the round.
  for(const [,preset] of marked)assert.equal(preset.system.kind,"projectile");
  assert.equal(trainingRound(PRESETS.gunTraining.system),true);assert.equal(trainingRound(PRESETS.gun.system),false);assert.equal(trainingRound(undefined),false);
  assert.equal(tripodWeapon("gunTraining").system.training,true,"a tripod keeps the round");
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
  for(const [key] of marked)assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
});

test("the entries are hidden until the Compendium is allowed",()=>{
  assert.equal(searchEquipment("training").length,0);
  assert.equal(searchEquipment("training","",{allowed:allowedPublications({[BOOK]:true})}).length,14+4*3,"the weapons, and the four rockets' magazines in three sizes");
});

test("a training gun's hit spends the round and does nothing to a car, a tire or a person on foot",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Target driver"),w=driver("Walker"),a=vehicle("Gun car",p),b=vehicle("Target car",q);
  w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:4,max:4};
  game.actors.push(p,q,w,a,b);
  // Keep the target car within the 1"x0.5" car's ±26.565° front diagonal arc (issue #839).
  token(a,0,500,0);const car=token(b,120,200,180),walker=token(w,0,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"gunTraining"});const gun=a.items.at(-1);
  await command("build",a);await command("start");
  const state=()=>JSON.stringify([b.system.armor,b.system.tires.map(tire=>tire.value),w.system.bodyArmor,w.system.health,b.system.turnState?.paintedUntil??null]),before=state(),shots=gun.system.ammunition.value;
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  let report=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:car.uuid,modifier:20});
  assert.match(report,/hit; .*training round: the hit is marked and does nothing\./);
  assert.deepEqual(rolled,["2d6"],"no damage is rolled");
  assert.equal(saved.pending.length,0,"nothing is queued");
  assert.equal(gun.system.ammunition.value,shots-1);
  await phases(5);
  report=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:car.uuid,targetType:"tire",tire:0,modifier:20});
  assert.match(report,/training round/);await phases(5);
  report=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:walker.uuid,targetType:"pedestrian",modifier:20});
  assert.match(report,/training round/);assert.equal(saved.pending.length,0,"a person on foot takes nothing, not the usual least of 1");
  await phases(5);
  assert.equal(state(),before);assert.equal(gun.system.ammunition.value,shots-3);
  // A miss reads as any miss does.
  report=await command("attack",a,{itemId:gun.id,person:p.id,targetUuid:car.uuid,modifier:-20});
  assert.match(report,/miss/);assert.doesNotMatch(report,/training round/);
});

test("a training rocket launcher throws no burst at people beside its target, and a sweep with training rounds harms no one",async()=>{
  allow();
  const p=driver("Gunner"),w1=driver("Walker A"),w2=driver("Walker B"),a=vehicle("Gun car",p);
  for(const walker of [w1,w2]){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:4,max:4};}
  game.actors.push(p,w1,w2,a);
  token(a,0,500,0);const t1=token(w1,0,200,0),t2=token(w2,40,200,0);canvas.scene=scene;
  await command("preset",a,{preset:"launcherTraining"});const launcher=a.items.at(-1);
  await command("preset",a,{preset:"gunTraining"});const gun=a.items.at(-1);
  await command("build",a);await command("start");
  const armor=()=>[w1.system.bodyArmor.value,w2.system.bodyArmor.value];
  const shot=await command("attack",a,{itemId:launcher.id,person:p.id,targetUuid:t1.uuid,targetType:"pedestrian",modifier:20});
  assert.match(shot,/training round/);assert.doesNotMatch(shot,/burst/i);
  await phases(5);assert.deepEqual(armor(),[4,4]);
  const sweep=await command("areaSweep",a,{itemId:gun.id,person:p.id,targetUuids:[t1.uuid,t2.uuid],modifier:20});
  assert.match(sweep,/2\/2 hits; training rounds: the hits are marked and do nothing\./);
  assert.equal(saved.pending.length,0);assert.equal((saved.pendingSweeps??[]).length,0);
  await phases(5);assert.deepEqual(armor(),[4,4]);
});

// The handoff's follow-up: explosive spikes whose counter can be neither marked spent nor removed.
test("spikes that went off stay spent in the saved encounter when their counter can be neither marked nor removed",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  const drawing=roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{checked:[],kind:"spikes",load:"explosive"}}}});
  await command("start");a.system.speed=10;
  const setFlag=drawing.setFlag;drawing.setFlag=async function(scope,key,value){if(key==="spentMine")throw new Error("locked");return setFlag.call(this,scope,key,value);};
  scene.deleteEmbeddedDocuments=async()=>{throw new Error("locked");};
  // The record is saved when the counter fails, before anything later in the move could fail in its turn.
  let saves=0;const set=game.settings.set;game.settings.set=async(scope,key,value)=>{if(value?.detonatedMines?.length)saves++;return set(scope,key,value);};
  const report=await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1});
  assert.match(report,/detonated/);assert.match(report,/spike counter could not be removed/);
  assert.equal(scene.drawings.length,1);
  assert.equal(saved.detonatedMines.length,1,"the encounter's own record holds it spent");
  assert.equal(saves,2,"once when the counter fails and once with the move");
  assert.equal(mineGoneOff(scene,drawing,saved),true);assert.equal(mineGoneOff(scene,drawing,{}),false,"the counter itself carries no mark");
});

test("a training gun on a tripod spends its round and does nothing to the person it hits",async()=>{
  allow();
  const shooter=driver("Operator"),victim=driver("Target");
  shooter.system.pedestrian={pace:"stationary"};victim.system.pedestrian={pace:"stationary"};victim.system.bodyArmor={value:4,max:4};
  game.actors.push(shooter,victim);token(shooter,0,400,0);const target=token(victim,0,0,0);canvas.scene=scene;
  await command("setupTripod",shooter,{preset:"gunTraining",initialMode:"laidDown"});const tripod=shooter.items.at(-1);
  assert.equal(tripod.system.training,true);
  await command("start");
  const shots=tripod.system.ammunition.value,health=JSON.stringify([victim.system.bodyArmor,victim.system.health]);
  const report=await command("fireTripod",shooter,{itemId:tripod.id,targetUuid:target.uuid,modifier:20});
  assert.match(report,/hit; .*training round: the hit is marked and does nothing\./);assert.doesNotMatch(report,/damage queued/);
  assert.equal(saved.pending.length,0);assert.equal(tripod.system.ammunition.value,shots-1);
  await phases(5);assert.equal(JSON.stringify([victim.system.bodyArmor,victim.system.health]),health);
});
