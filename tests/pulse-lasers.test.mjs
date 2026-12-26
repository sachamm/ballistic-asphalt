// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 78: the pulse option for lasers (#27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,PULSE_LASERS,PULSE_INFRARED_LASERS} from "../module/data/equipment.mjs";
import {beamThroughCloud} from "../module/rules/combat.mjs";
import {cloudBonusLoss} from "../module/rules/twin-laser.mjs";
import {canGuide,guidingLaser} from "../module/rules/laser-guidance.mjs";
import {areaEffectWeapon} from "../module/rules/area-sweeps.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";

const ID="ballistic-asphalt",BOOK="compendium-2e-1990";
const pulseKey=key=>`pulse${key[0].toUpperCase()}${key.slice(1)}`;
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?on:get(scope,key);};
beforeEach(resetGameplay);

test("a pulse laser costs half as much again, weighs the same, adds a point a die and has no area effect",()=>{
  // key: price, damage. The page's own example: the four-die laser does 4d+4.
  const rows={lightLaser:[4500,"1d6+1"],mediumLaser:[8250,"2d6+2"],laser:[12000,"3d6+3"],heavyLaser:[18000,"4d6+4"],xrayLaser:[22500,"4d6+4"],heavyXrayLaser:[30000,"5d6+5"],twinLaser:[15000,"2d6+8"]};
  assert.deepEqual([...PULSE_LASERS].sort(),Object.keys(rows).sort());
  for(const [key,[cost,damage]] of Object.entries(rows)) {
    const base=PRESETS[key],pulse=PRESETS[pulseKey(key)];
    assert.deepEqual(pulse.flags[ID].source,{publication:BOOK,page:78},key);
    assert.deepEqual([pulse.system.cost,pulse.system.damage,pulse.system.areaEffect,pulse.system.pulse],[cost,damage,false,true],key);
    assert.deepEqual([areaEffectWeapon(base.system),areaEffectWeapon(pulse.system),areaEffectWeapon({...pulse.system,areaEffect:null})],[true,false,false],key);
    assert.equal(pulse.system.cost,base.system.cost*1.5,key);
    const {cost:_cost,damage:_damage,areaEffect:_area,pulse:_pulse,...rest}=pulse.system,{cost:_c,damage:_d,areaEffect:_a,...plain}=base.system;
    assert.deepEqual(rest,plain,`${key}: weight, spaces, DP, power and fire values are the laser's own`);
    const ordinary=construction({body:"van",items:[base]}),upgraded=construction({body:"van",items:[pulse]});
    assert.deepEqual([upgraded.cost-ordinary.cost,upgraded.weight-ordinary.weight,upgraded.usedSpaces-ordinary.usedSpaces],[base.system.cost/2,0,0],key);
    assert.equal(weaponDeclarationClass(pulse.system),"laser",key);
  }
  assert.equal(PRESETS.pulseXrayLaser.name,"Pulse four-die X-ray beam");
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.pulse&&!PRESETS[key].system.infrared).sort(),Object.keys(rows).map(pulseKey).sort());
  // Not offered: the beam that does no damage.
  assert.equal(PRESETS.pulseTargetingLaser,undefined);
});

test("pulse and infrared together cost two and a half times the laser's basic price (Sacha, 2026-12-25)",()=>{
  // key: price, damage. The options add: half as much again for pulse, as much again for infrared.
  const rows={lightLaser:[7500,"1d6+1"],mediumLaser:[13750,"2d6+2"],laser:[20000,"3d6+3"],heavyLaser:[30000,"4d6+4"],twinLaser:[25000,"2d6+8"]};
  const both=key=>`pulseInfrared${key[0].toUpperCase()}${key.slice(1)}`;
  assert.deepEqual([...PULSE_INFRARED_LASERS].sort(),Object.keys(rows).sort());
  for(const [key,[cost,damage]] of Object.entries(rows)) {
    const base=PRESETS[key],pulse=PRESETS[pulseKey(key)],preset=PRESETS[both(key)];
    assert.deepEqual(preset.flags[ID].source,{publication:BOOK,page:78},key);
    assert.deepEqual([preset.system.cost,preset.system.damage,preset.system.areaEffect,preset.system.pulse,preset.system.infrared],[cost,damage,false,true,true],key);
    assert.equal(preset.system.cost,base.system.cost+base.system.cost*0.5+base.system.cost,key);
    const {cost:_c,infrared:_i,...rest}=preset.system,{cost:_p,...plain}=pulse.system;
    assert.deepEqual(rest,plain,`${key}: everything else is the pulse laser's`);
    assert.equal(weaponDeclarationClass(preset.system),"laser",key);
    assert.equal(canGuide({type:"weapon",system:preset.system}),false,key);
    // Through a cloud it loses a point a die for each half inch, like any infrared laser, and is not stopped.
    // The twin laser loses one more for each half inch (tests/twin-laser.test.mjs).
    const dice=Number(damage[0]),extra=cloudBonusLoss(preset.system);
    assert.equal(extra,key==="twinLaser"?1:0,key);
    assert.deepEqual(beamThroughCloud({distance:1,infrared:preset.system.infrared,damage:dice*4,dice,bonusLoss:extra}),{blocked:false,reduction:(dice+extra)*2,damage:dice*4-(dice+extra)*2},key);
  }
  assert.deepEqual([PRESETS.pulseInfraredLaser.name,PRESETS.pulseInfraredTwinLaser.name,PRESETS.pulseInfraredTwinLaser.system.twin],["Pulse infrared three-die beam","Pulse infrared twin beam",true]);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.pulse&&PRESETS[key].system.infrared).sort(),Object.keys(rows).map(both).sort());
  // The X-ray lasers have no infrared version, so none here either.
  assert.equal(PRESETS.pulseInfraredXrayLaser,undefined);
});

test("a pulse laser cannot guide rockets",async()=>{
  const weapon=key=>({type:"weapon",system:structuredClone(PRESETS[key].system)});
  assert.deepEqual([canGuide(weapon("laser")),canGuide(weapon("pulseLaser"))],[true,false]);
  assert.equal(guidingLaser({...PRESETS.pulseLaser.system,guidanceLink:true}),false,"a record marked by hand does not guide either");
  allow(true);
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await command("preset",a,{preset:"pulseLaser"});const beam=a.items.at(-1);
  assert.deepEqual([beam.system.pulse,beam.system.damage,beam.system.cost],[true,"3d6+3",12000]);
  await assert.rejects(command("configureLaserGuidance",a,{itemId:beam.id,guided:true}),/installed laser or rocket weapon/);
});

test("pulse lasers need the Compendium allowed",async()=>{
  allow(false);
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);
  await assert.rejects(command("preset",a,{preset:"pulseLaser"}));
});
