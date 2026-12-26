// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 78: the twin laser (#27). Numbers were read from the page images (p. 78,
// and the fire table on p. 31). The fixture's die shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {TWIN_LASER_SOURCE,ONE_TUBE_DAMAGE,ONE_TUBE_POWER,twinLaser,twinTubes,damageFormula,cloudBonusLoss,shotPower} from "../module/rules/twin-laser.mjs";
import {beamThroughCloud} from "../module/rules/combat.mjs";
import {canGuide} from "../module/rules/laser-guidance.mjs";
import {eligibleTripodPresets,tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {readFileSync} from "node:fs";
import {areaEffectWeapon} from "../module/rules/area-sweeps.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const ID="ballistic-asphalt",BOOK="compendium-2e-1990";
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?on:get(scope,key);};
const at=(key,dp)=>({...structuredClone(PRESETS[key].system),durability:{value:dp,max:3}});
beforeEach(resetGameplay);

test("the twin laser carries the p. 78 row, the p. 31 fire value and its three versions",()=>{
  const pick=key=>{const s=PRESETS[key].system;return [s.kind,s.toHit,s.damage,s.durability.max,s.cost,s.weight,s.spaces,s.energyCost,s.fireModifier,s.areaEffect,s.twin,s.infrared===true,s.pulse===true];};
  assert.deepEqual(pick("twinLaser"),["laser",6,"2d6+6",3,10000,750,2,3,1,true,true,false,false]);
  // Infrared: twice the price. Pulse: half as much again, a point more a die (the page's 2d+8), no area effect.
  assert.deepEqual(pick("infraredTwinLaser"),["laser",6,"2d6+6",3,20000,750,2,3,1,true,true,true,false]);
  assert.deepEqual(pick("pulseTwinLaser"),["laser",6,"2d6+8",3,15000,750,2,3,1,false,true,false,true]);
  for(const key of ["twinLaser","infraredTwinLaser","pulseTwinLaser"])assert.deepEqual(PRESETS[key].flags[ID].source,{publication:BOOK,page:78},key);
  assert.deepEqual(TWIN_LASER_SOURCE,{publication:BOOK,page:78});
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.twin).sort(),["infraredTwinLaser","pulseInfraredTwinLaser","pulseTwinLaser","twinLaser"]);
  assert.deepEqual([areaEffectWeapon(PRESETS.twinLaser.system),areaEffectWeapon(PRESETS.pulseTwinLaser.system)],[true,false]);
  // It can be tuned to guide rockets like another laser; its pulse version cannot.
  assert.deepEqual([canGuide(PRESETS.twinLaser),canGuide(PRESETS.pulseTwinLaser)],[true,false]);
  assert.ok(ITEM_STAT_FIELDS.includes("twin"),"a built vehicle's twin laser cannot be relabelled");
});

test("at its last point of durability one tube is gone and the damage drops",()=>{
  assert.deepEqual([3,2,1].map(dp=>[twinTubes(at("twinLaser",dp)),damageFormula(at("twinLaser",dp))]),[[2,"2d6+6"],[2,"2d6+6"],[1,"1d6+2"]]);
  // The pulse version's single tube keeps its point a die.
  assert.deepEqual([3,2,1].map(dp=>damageFormula(at("pulseTwinLaser",dp))),["2d6+8","2d6+8","1d6+3"]);
  assert.deepEqual(ONE_TUBE_DAMAGE,{plain:"1d6+2",pulse:"1d6+3"});
  assert.equal(twinTubes(at("twinLaser",0)),0,"a destroyed twin laser has no tube left");
  assert.equal(damageFormula(at("infraredTwinLaser",1)),"1d6+2");
  // Other weapons roll what they list, whatever their durability, and a flag alone does not make a twin laser.
  const laser={...structuredClone(PRESETS.laser.system),durability:{value:1,max:2}};
  assert.deepEqual([twinLaser(laser),twinTubes(laser),damageFormula(laser)],[false,null,"3d6"]);
  assert.equal(damageFormula({...structuredClone(PRESETS.gun.system),twin:true,durability:{value:1,max:3}}),PRESETS.gun.system.damage);
});

// Sacha, 2026-12-25: with one tube left it draws 2 power units, not 3. The page changes only the damage.
test("a twin laser with one tube left draws 2 power units a shot, in every version; whole, it draws 3",()=>{
  assert.equal(ONE_TUBE_POWER,2);
  for(const key of ["twinLaser","infraredTwinLaser","pulseTwinLaser","pulseInfraredTwinLaser"]) {
    assert.equal(PRESETS[key].system.energyCost,3,key);
    assert.deepEqual([3,2,1,0].map(dp=>shotPower(at(key,dp))),[3,3,2,3],key);
    assert.equal(shotPower({...tripodWeapon(key).system,durability:{value:1,max:3}}),2,`${key} on a tripod`);
    assert.equal(shotPower(tripodWeapon(key).system),3,`${key} on a tripod, whole`);
  }
  // Other weapons draw what they list, whatever their durability; a weapon that draws less than 2 still draws that.
  const laser={...structuredClone(PRESETS.laser.system),durability:{value:1,max:2}};
  assert.equal(shotPower(laser),PRESETS.laser.system.energyCost);
  assert.equal(shotPower({...at("twinLaser",1),energyCost:1}),1);
  assert.deepEqual([shotPower(PRESETS.gun.system),shotPower(undefined)],[0,0]);
});

test("a twin laser on a tripod follows the same rule",()=>{
  // The tripod record has the tripod's kind and keeps the twin flag.
  for(const [key,one] of [["twinLaser","1d6+2"],["infraredTwinLaser","1d6+2"],["pulseTwinLaser","1d6+3"]]) {
    assert.ok(eligibleTripodPresets().includes(key),key);
    const data=tripodWeapon(key).system;
    assert.deepEqual([data.kind,twinLaser(data),twinTubes(data),damageFormula(data)],["tripodWeapon",true,2,PRESETS[key].system.damage],key);
    assert.equal(damageFormula({...data,durability:{value:1,max:3}}),one,key);
    assert.equal(cloudBonusLoss(data),key==="infraredTwinLaser"?1:0,key);
  }
  const source=readFileSync(new URL("../module/services/personal-tripods.mjs",import.meta.url),"utf8");
  assert.ok(source.includes("roll(formula)")&&source.includes("bonusLoss: cloudBonusLoss(data)"),"tripod fire uses both");
  assert.equal(twinLaser({...tripodWeapon("laser").system}),false);
});

test("an infrared twin laser loses a point a die and one more for each half inch of cloud",()=>{
  assert.deepEqual([cloudBonusLoss(PRESETS.infraredTwinLaser.system),cloudBonusLoss(PRESETS.twinLaser.system),cloudBonusLoss(PRESETS.infraredLaser.system)],[1,0,0]);
  // The page's example: through an inch and a half, two dice and six becomes two dice less three.
  const through=(distance,damage,dice,data)=>beamThroughCloud({distance,infrared:data.infrared,damage,dice,bonusLoss:cloudBonusLoss(data)});
  assert.deepEqual(through(1.5,12,2,PRESETS.infraredTwinLaser.system),{blocked:false,reduction:9,damage:3});
  assert.deepEqual(through(0.5,12,2,PRESETS.infraredTwinLaser.system),{blocked:false,reduction:3,damage:9});
  // One tube: a point for its die and one more.
  assert.deepEqual(through(0.5,5,1,PRESETS.infraredTwinLaser.system),{blocked:false,reduction:2,damage:3});
  assert.equal(through(4,12,2,PRESETS.infraredTwinLaser.system).damage,0);
  // A plain twin laser is stopped by a cloud; another infrared laser loses only its point a die.
  assert.equal(through(0.5,12,2,PRESETS.twinLaser.system).blocked,true);
  assert.deepEqual(through(1.5,9,3,PRESETS.infraredLaser.system),{blocked:false,reduction:9,damage:0});
  assert.deepEqual(beamThroughCloud({distance:1,infrared:true,damage:9,dice:3}),{blocked:false,reduction:6,damage:3});
  assert.throws(()=>beamThroughCloud({distance:1,infrared:true,damage:9,dice:3,bonusLoss:-1}));
});

test("in play a whole twin laser does two dice and six, and one die and two on its last point",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Beam car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  allow(true);
  await command("preset",a,{preset:"twinLaser"});const beam=a.items.at(-1);
  await command("build",a);
  await command("start");
  const shot=()=>command("attack",a,{itemId:beam.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  const power=a.system.power.value;
  assert.match(await shot(),/: hit; .*\b12 damage queued/);
  assert.equal(a.system.power.value,power-3);
  await phases(5);
  beam.system.durability.value=1;
  assert.match(await shot(),/: hit; .*\b5 damage queued/);
  assert.equal(a.system.power.value,power-5,"one tube draws 2 power units (Sacha, 2026-12-25)");
});

test("in play a twin laser on its last point can fire with 2 power units left, where a whole one cannot",async()=>{
  const p=driver("Gunner"),q=driver("Target driver"),a=vehicle("Beam car",p),b=vehicle("Target car",q);
  game.actors.push(p,q,a,b);token(a,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  allow(true);
  await command("preset",a,{preset:"twinLaser"});const beam=a.items.at(-1);
  await command("build",a);
  await command("start");
  const shot=()=>command("attack",a,{itemId:beam.id,person:p.id,targetUuid:target.uuid,side:"front",modifier:20});
  a.system.power.value=2;
  await assert.rejects(shot(),/empty/);
  assert.equal(a.system.power.value,2);
  beam.system.durability.value=1;
  assert.match(await shot(),/: hit; .*\b5 damage queued/);
  assert.equal(a.system.power.value,0);
});

test("the twin laser needs the Compendium allowed",async()=>{
  allow(false);
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"twinLaser"}));
});
