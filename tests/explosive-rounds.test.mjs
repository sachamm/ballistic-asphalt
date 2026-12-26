// SPDX-License-Identifier: GPL-3.0-only
// Explosive rounds for the two machine guns (Compendium, second edition, 1990, pp. 34 and 80; issue #27). Numbers
// were read from the page images. Sacha ruled on 2026-12-25: the half die rounds up, and these rounds leave the
// loss of metal armor as it is. The fixture's dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {EXPLOSIVE_ROUND_SOURCE,EXPLOSIVE_ROUND_RADIUS,explosiveRound,halfBurstDamage} from "../module/rules/explosive-rounds.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("explosive rounds cost and weigh twice a plain shot, keep the gun's damage, and are sold for the two machine guns only",()=>{
  assert.deepEqual(EXPLOSIVE_ROUND_SOURCE,{publication:BOOK,page:80});
  assert.deepEqual(AMMUNITION_VARIANTS.explosiveRounds.weapons,["gun","rotary"]);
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
  assert.deepEqual(Object.keys(PRESETS).filter(key=>explosiveRound(PRESETS[key].system)).sort(),["gunExplosiveRounds","rotaryExplosiveRounds"]);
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
  if(metal){b.system.armor.front.metal=metal;b.system.armor.front.metalMax=metal;}
  game.actors.push(p,q,near,far,a,b);token(a,0,600,0);const target=token(b,0,200,180);token(near,33,250,0);token(far,200,350,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);await command("build",a);await command("start");
  return {a,b,p,near,far,weapon,target,fire:(extra={})=>command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:10,...extra})};
}

test("in play a hit bursts on the person beside it for half a die, rounded up, and not on one farther off",async()=>{
  const f=await range("gunExplosiveRounds"),report=String(await f.fire());
  assert.match(report,/Near pedestrian: burst 1d6 \[3\] = 3, halved and rounded up: 2/);assert.doesNotMatch(report,/Far pedestrian/);
  assert.deepEqual(saved.pending.filter(hit=>hit.personalBurst).map(hit=>[hit.actorUuid,hit.amount]),[[f.near.uuid,2]]);
  await command("next");
  assert.equal(f.near.system.health.value,1);assert.equal(f.far.system.health.value,3);
});

test("in play the same gun with plain rounds bursts on nobody",async()=>{
  const f=await range("gun"),report=String(await f.fire());
  assert.doesNotMatch(report,/burst/);assert.equal(saved.pending.filter(hit=>hit.personalBurst).length,0);
});

test("in play the hit itself is an ordinary gun hit: the same damage, and metal armor lost as from plain rounds",async()=>{
  const left={};
  for(const preset of ["gun","gunExplosiveRounds"]) {
    resetGameplay();
    const f=await range(preset,{metal:2});await f.fire();
    const direct=saved.pending.find(hit=>hit.weapon);
    assert.equal(direct.amount,3,preset);assert.ok(!direct.burst,`${preset}: not a burst weapon's hit`);
    await command("next");
    left[preset]=[f.b.system.armor.front.value,f.b.system.armor.front.metal];
  }
  assert.deepEqual(left.gunExplosiveRounds,left.gun);
});

test("in play a person hit directly takes the shot and the half-die burst",async()=>{
  allow();
  const p=driver("Driver"),q=driver("Armored pedestrian"),a=vehicle("Car",p);q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=20;
  game.actors.push(p,q,a);token(a,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("preset",a,{preset:"gunExplosiveRounds"});const weapon=a.items.at(-1);await command("build",a);await command("start");
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,modifier:10});
  assert.deepEqual(saved.pending.map(hit=>[Boolean(hit.personalBurst),hit.amount]),[[false,3],[true,2]]);
});
