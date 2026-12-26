// SPDX-License-Identifier: GPL-3.0-only
// Explosive rounds for the two machine guns (Compendium, second edition, 1990, pp. 34 and 80; issue #27). Numbers
// were read from the page images. Sacha ruled on 2026-12-25: the half die rounds up, and every explosive round,
// for every gun, takes metal armor off on a 5 or 6 (Catalog from Hell, 1992, p. 28, prints that rule for its guns).
// The fixture's dice always show 3 unless a test sets them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {penetrateArmor} from "../module/rules/combat.mjs";
import {firedData} from "../module/rules/mixed-loads.mjs";
import {EXPLOSIVE_ROUND_SOURCE,EXPLOSIVE_ROUND_RADIUS,EXPLOSIVE_ROUND_METAL_LOSS_FROM,explosiveRound,halfBurstDamage,metalLossThreshold} from "../module/rules/explosive-rounds.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990",HELL="catalog-from-hell-1992";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>[BOOK,HELL].map(publicationSettingKey).includes(key)?true:get(scope,key);};

test("explosive rounds cost and weigh twice a plain shot, keep the gun's damage, and are sold for the machine guns only",()=>{
  assert.deepEqual(EXPLOSIVE_ROUND_SOURCE,{publication:BOOK,page:80});
  assert.deepEqual(AMMUNITION_VARIANTS.explosiveRounds.weapons,["gun","rotary","lightGun","heavyGun","heavyRotary"]);
  // The list on p. 34 prints the same per-shot numbers.
  for(const [key,base,cost,weight] of [["gunExplosiveRounds","gun",50,5],["rotaryExplosiveRounds","rotary",70,10]]) {
    const data=PRESETS[key].system,plain=PRESETS[base].system;
    assert.deepEqual(sourceOf(PRESETS[key]),EXPLOSIVE_ROUND_SOURCE,key);
    assert.deepEqual([data.ammoCost,data.ammoWeight],[cost,weight],key);
    assert.deepEqual([data.ammoCost,data.ammoWeight],[plain.ammoCost*2,plain.ammoWeight*2],key);
    assert.deepEqual([data.damage,data.toHit,data.cost,data.weight,data.spaces,data.durability.max,data.ammunition.max],[plain.damage,plain.toHit,plain.cost,plain.weight,plain.spaces,plain.durability.max,plain.ammunition.max],key);
    assert.equal(explosiveRound(data),true,key);assert.ok(!data.burst,"the gun is still no burst weapon");assert.ok(!data.explosive,"and no more volatile than before");
    assert.equal(weaponDeclarationClass(data),weaponDeclarationClass(plain));assert.notEqual(weaponType(data),weaponType(plain));
  }
  // The 1992 catalogue's two guns carry that book's page (tests/catalogue-rounds.test.mjs).
  assert.deepEqual(Object.keys(PRESETS).filter(key=>explosiveRound(PRESETS[key].system)).sort(),["gunExplosiveRounds","heavyGunExplosiveRounds","heavyRotaryExplosiveRounds","lightGunExplosiveRounds","rotaryExplosiveRounds"]);
  assert.equal(explosiveRound(PRESETS.gun.system),false);assert.equal(explosiveRound(undefined),false);
  assert.equal(explosiveRound(tripodWeapon("gunExplosiveRounds").system),true,"a tripod gun keeps the rounds' burst");
});

test("the burst is half a die, rounded up, half an inch around the point struck",()=>{
  assert.equal(EXPLOSIVE_ROUND_RADIUS,0.5);
  assert.deepEqual([1,2,3,4,5,6].map(halfBurstDamage),[1,1,2,2,3,3]);
  for(const bad of [0,7,2.5,NaN])assert.throws(()=>halfBurstDamage(bad),/Burst die/);
});

// A gun car fires up the scene at the front of a car 3 inches ahead. One person stands beside the point struck, another 2 inches off.
async function range(preset,{metal=0}={}) {
  allow();
  const p=driver("A"),q=driver("B"),near=driver("Near pedestrian"),far=driver("Far pedestrian"),a=vehicle("A",p),b=vehicle("B",q);
  for(const person of [near,far])person.system.pedestrian={pace:"stationary"};
  game.actors.push(p,q,near,far,a,b);token(a,0,600,0);const target=token(b,0,200,180);token(near,33,250,0);token(far,200,350,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);await command("build",a);await command("start");
  // Set once play has started, so nothing resets it.
  if(metal){b.system.armor.front.metal=metal;b.system.armor.front.metalMax=metal;}
  return {a,b,p,near,far,weapon,target,fire:(extra={})=>command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10,...extra})};
}

test("in play a hit bursts on the person beside it for half a die, rounded up, and not on one farther off",async()=>{
  const f=await range("gunExplosiveRounds"),report=String(await f.fire());
  assert.match(report,/Damage dice: \[3\]\. Near pedestrian: burst/);
  assert.match(report,/Near pedestrian: burst 1d6 \[3\] = 3, halved and rounded up: 2/);assert.doesNotMatch(report,/Far pedestrian/);
  assert.deepEqual(saved.pending.filter(hit=>hit.personalBurst).map(hit=>[hit.actorUuid,hit.amount]),[[f.near.uuid,2]]);
  await command("next");
  assert.equal(f.near.system.health.value,1);assert.equal(f.far.system.health.value,3);
});

test("in play the same gun with plain rounds bursts on nobody",async()=>{
  const f=await range("gun"),report=String(await f.fire());
  assert.match(report,/Damage dice: \[3\]\./);
  assert.doesNotMatch(report,/burst/);assert.equal(saved.pending.filter(hit=>hit.personalBurst).length,0);
});

test("every explosive round costs metal armor a point on a die of 5 or 6, whatever is set on the saved gun",()=>{
  assert.equal(EXPLOSIVE_ROUND_METAL_LOSS_FROM,5);
  for(const key of ["gunExplosiveRounds","rotaryExplosiveRounds","lightGunExplosiveRounds","heavyGunExplosiveRounds"]) {
    // The rule is read from the round, not stored: an entry saved before the ruling is the same record.
    assert.equal(PRESETS[key].system.metalLossFrom,undefined,key);assert.equal(metalLossThreshold(PRESETS[key].system),5,key);
  }
  assert.equal(metalLossThreshold(tripodWeapon("gunExplosiveRounds").system),5);
  // A plain gun firing an explosive round from a mixed magazine, and an explosive-round gun firing a plain one.
  assert.equal(metalLossThreshold(firedData(PRESETS.gun.system,"gunExplosiveRounds")),5);
  assert.equal(metalLossThreshold(firedData(PRESETS.gunExplosiveRounds.system,"gun")),0);
  assert.equal(metalLossThreshold({halfBurst:true,metalLossFrom:0}),5,"a gun saved with no threshold of its own");
  assert.equal(metalLossThreshold({halfBurst:true,metalLossFrom:4}),4,"a threshold set on the weapon governs");
  assert.equal(metalLossThreshold(PRESETS.gun.system),0);assert.equal(metalLossThreshold(PRESETS.recoillessSquashHead.system),4);assert.equal(metalLossThreshold(undefined),0);
  const lost=dice=>penetrateArmor({amount:dice.reduce((a,b)=>a+b,0),metal:6,dice,metalLossFrom:5}).metalLoss;
  assert.deepEqual([[4],[5],[6],[5,6],[4,5]].map(lost),[0,1,1,2,1]);
});

// Every die from here on comes up as given, until the fixture is next reset.
function dice(value) {
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();const match=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);if(match){const values=Array(Number(match[1])).fill(value);this.total=values.reduce((a,b)=>a+b,0)+Number(match[2]??0);this.dice=[{results:values.map(result=>({result,active:true}))}];}return this;}};
}
// What one hit takes from 4 points of metal over plastic when its dice show `value`: [metal lost, plastic lost].
async function metalHit(preset,value,prepare=()=>{}) {
  resetGameplay();
  const f=await range(preset,{metal:4}),before={...f.b.system.armor.front};prepare(f);dice(value);
  const report=String(await f.fire());
  const direct=saved.pending.find(hit=>hit.weapon);assert.ok(!direct.burst,`${preset}: not a burst weapon's hit`);
  assert.ok(report.includes(`Damage dice: [${direct.dice.join(", ")}].`));
  await phases(5);
  return [before.metal-f.b.system.armor.front.metal,before.value-f.b.system.armor.front.value];
}

test("in play a rolled 5 costs metal armor a point from an explosive round and nothing from a plain one",async()=>{
  assert.deepEqual(await metalHit("gun",5),[0,1],"5 points: the metal stops 4 and keeps its points");
  assert.deepEqual(await metalHit("gunExplosiveRounds",5),[1,1],"the same 5 points, and the 5 takes a point of metal");
});

test("in play a rolled 4 leaves the metal alone, and a rolled 6 costs a point as it does from any round",async()=>{
  assert.deepEqual(await metalHit("gunExplosiveRounds",4),[0,0]);
  assert.deepEqual(await metalHit("gun",6),[1,2]);assert.deepEqual(await metalHit("gunExplosiveRounds",6),[1,2]);
});

test("in play a gun saved before the ruling follows it, and so does the 1992 catalogue's gun",async()=>{
  // As the entry was saved before the ruling: the round's mark and an empty threshold.
  assert.deepEqual(await metalHit("gunExplosiveRounds",5,f=>{assert.equal(f.weapon.system.halfBurst,true);f.weapon.system.metalLossFrom=0;}),[1,1]);
  assert.deepEqual(await metalHit("lightGunExplosiveRounds",5),[1,0],"one die less one is 4, all stopped by the metal, which loses a point for the 5");
});

test("in play a person hit directly takes the shot and the half-die burst",async()=>{
  allow();
  const p=driver("Driver"),q=driver("Armored pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;
  game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("preset",a,{preset:"gunExplosiveRounds"});const weapon=a.items.at(-1);await command("build",a);await command("start");
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});
  assert.deepEqual(saved.pending.map(hit=>[Boolean(hit.personalBurst),hit.amount]),[[false,3],[true,2]]);
});
