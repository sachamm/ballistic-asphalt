// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {allowedPublications,withdrawalOf} from "../module/rules/publications.mjs";
import {fireEndTurn} from "../module/rules/combat.mjs";
import {protectedInterior,equipmentHandling,aerodynamicDifficulty,aerodynamicDamage} from "../module/rules/equipment.mjs";

test("aerodynamic aids use independent armor materials and exact speed thresholds",()=>{
  const base=construction({});
  for(const [material,metal,cost,weight]of [["plastic",false,400,80],["reflective",false,440,88],["plastic",true,1000,400]]) {
    const item=structuredClone(PRESETS.spoiler);Object.assign(item.system,{armorType:material,aeroMetal:metal});const added=construction({items:[item]});
    assert.equal(added.cost-base.cost,cost);assert.equal(added.weight-base.weight,weight);assert.equal(added.usedSpaces,base.usedSpaces);
  }
  const pair=[PRESETS.spoiler,PRESETS.airdam];
  assert.equal(equipmentHandling(pair,{},60),0);assert.equal(equipmentHandling(pair,{},62.5),1);
  assert.equal(aerodynamicDifficulty(pair,59.9),0);assert.equal(aerodynamicDifficulty(pair,60),-1);assert.equal(aerodynamicDifficulty([PRESETS.spoiler],80),0);
  assert.equal(construction({items:pair,speed:65}).handlingClass,base.handlingClass+1);
  assert(construction({body:"trikeHeavy",plant:"cycle4",items:pair}).errors.some(error=>error.includes("Only reversed trikes")));
  assert(!construction({body:"trikeHeavy",plant:"cycle4",reversed:true,items:pair}).errors.some(error=>error.includes("Only reversed trikes")));
});

test("aerodynamic destruction distinguishes end armor from cumulative damage on metal bodies",()=>{
  const item={id:"aero",...structuredClone(PRESETS.airdam)};item.system.impactDamage=29;
  const metal=aerodynamicDamage([item],{side:"front",amount:1,metalArmor:true,armorLost:false});assert.equal(metal[0]["system.durability.value"],0);assert.equal(metal[0]["system.impactDamage"],30);
  item.system.aeroMetal=true;
  assert.equal(aerodynamicDamage([item],{side:"front",amount:1,metalArmor:true,armorLost:false})[0]["system.durability.value"],undefined);
  assert.equal(aerodynamicDamage([item],{side:"front",amount:1,metalArmor:true,armorLost:true})[0]["system.durability.value"],0);
  assert.deepEqual(aerodynamicDamage([item],{side:"rear",amount:10}),[]);
});

test("roll frame construction follows family facings and bare metal armor weight",()=>{
  for(const [body,plant,weight,cost] of [["midsize","car3",240,900],["cycleMedium","cycle2",50,300],["trikeMedium","cycle3",180,900]]) {
    const empty=construction({body,plant}),frame=construction({body,plant,items:[PRESETS.rollCage]});
    assert.equal(frame.weight-empty.weight,weight);assert.equal(frame.cost-empty.cost,cost);assert.equal(frame.usedSpaces-empty.usedSpaces,1);
  }
  assert(construction({items:[PRESETS.rollCage,PRESETS.rollCage]}).errors.some(error=>error.includes("only one roll cage")));
  assert.equal(protectedInterior(9,{cage:true,cause:"ram"}),5);
  assert.equal(protectedInterior(9,{cage:true,cause:"roll"}),0);
  assert.equal(protectedInterior(9,{cage:true,cause:"landing"}),9);
  assert.equal(protectedInterior(9,{cage:true}),9);
});

const classic=preset=>preset.flags["ballistic-asphalt"].source.publication==="classic-2014";
test("equipment search combines words and kind while separating components",()=>{
  assert.deepEqual(searchEquipment("  HEAVY   Laser ","weapon").map(choice=>choice.value),["heavyLaser","infraredHeavyLaser"]);
  assert.equal(searchEquipment("laser").length,8);
  assert.equal(searchEquipment("machine","component").length,0);
  assert.deepEqual(searchEquipment("improved","component").map(choice=>choice.value),["improvedExtinguisher"]);
  assert.equal(searchEquipment("does not exist").length,0);
  // Without a world's choices only Classic is listed; with every publication allowed, the whole table.
  assert.equal(searchEquipment().length,Object.values(INSTALLABLE_PRESETS).filter(classic).length);
  assert.equal(searchEquipment("","",{allowed:allowedPublications({"compendium-2e-1990":true,"catalog-from-hell-1992":true,"catalog-2036-1986":true,"catalog-2038-1988":true,"catalog-2039-1989":true,"dueltrack-1986":true,"sunday-drivers-1982":true,"deluxe-1985":true,"vehicle-guide-2-1987":true})}).length,Object.values(INSTALLABLE_PRESETS).filter(preset=>!withdrawalOf(preset)).length);
});

test("assigned aiming-aid presets charge their distinct prices and physical sizes",()=>{
  const empty=construction({body:"luxury"});
  for(const [key,cost,bonus]of [["aimComputer",1000,1],["precisionAimComputer",4000,2],["singleComputer",500,1],["precisionSingleComputer",2500,2],["neuralAim",16000,3],["vehicleComputer",4000,1]]) {
    const preset=PRESETS[key],stats=construction({body:"luxury",items:[preset]});
    assert.equal(stats.cost-empty.cost,cost);assert.equal(preset.system.capacity,bonus);
    assert.equal(stats.weight-empty.weight,key==="neuralAim"?100:0);
    assert.equal(stats.usedSpaces-empty.usedSpaces,key==="neuralAim"?1:0);
  }
});

test("explicit links include each physical link's cost without weight or space",()=>{
  const empty=construction({body:"luxury"});
  const linked=construction({body:"luxury",items:[PRESETS.weaponLink,PRESETS.weaponLink,PRESETS.smartLink]});
  assert.equal(linked.cost-empty.cost,600);assert.equal(linked.weight,empty.weight);assert.equal(linked.usedSpaces,empty.usedSpaces);
});

test("impact seats add their load and cost and exclude cycles",()=>{
  const base=construction({}),seat=construction({items:[PRESETS.safetySeat]});
  assert.equal(seat.weight-base.weight,25);assert.equal(seat.cost-base.cost,500);assert.equal(seat.usedSpaces,base.usedSpaces);
  assert(construction({body:"cycleHeavy",plant:"cycle4",items:[PRESETS.safetySeat]}).errors.some(error=>error.includes("safety seats")));
  assert(!construction({body:"trikeHeavy",plant:"cycle4",items:[PRESETS.safetySeat]}).errors.some(error=>error.includes("safety seats")));
});

test("adaptive suspension adds its load and on-road handling without stacking",()=>{
  const empty=construction({}),active=construction({items:[PRESETS.activeSuspension]}),offroad=construction({items:[PRESETS.activeSuspension],conditions:{surface:"offroad"}});
  assert.equal(active.cost-empty.cost,4000);assert.equal(active.weight-empty.weight,100);assert.equal(active.usedSpaces,empty.usedSpaces);assert.equal(active.handlingClass,empty.handlingClass+1);
  assert.equal(offroad.handlingClass,empty.handlingClass);
  assert.equal(construction({items:[PRESETS.activeSuspension,PRESETS.activeSuspension]}).handlingClass,active.handlingClass);
});

test("infrared beams double only purchase cost and retain their source and power ratings",()=>{
  for(const key of ["lightLaser","mediumLaser","laser","heavyLaser"]) {
    const base=PRESETS[key],infrared=PRESETS[`infrared${key[0].toUpperCase()}${key.slice(1)}`];
    const expected=structuredClone(base.system);expected.cost*=2;expected.infrared=true;
    assert.deepEqual(infrared.system,expected);
    assert.deepEqual(infrared.flags,base.flags);
    const ordinary=construction({body:"van",items:[base]}),upgraded=construction({body:"van",items:[infrared]});
    assert.equal(upgraded.cost-ordinary.cost,base.system.cost);
    assert.equal(upgraded.weight,ordinary.weight);
    assert.equal(upgraded.usedSpaces,ordinary.usedSpaces);
  }
});

test("Classic direct-fire additions include loaded ammunition in construction",()=>{
  const empty=construction({body:"luxury"});
  for(const [key,cost,weight] of [["antiArmor",2500,700],["lightRocket",75,25],["mediumRocket",140,50],["miniRocket",50,20],["microLauncher",950,125],["mediumLaser",5500,350],["heavyLaser",12000,1000],["rocketPod",450,150],["improvedMine",1250,200],["burningOil",1175,80],["spikeProjector",1150,250]]) {
    const loaded=construction({body:"luxury",items:[PRESETS[key]]});
    assert.equal(loaded.cost-empty.cost,cost,key);
    assert.equal(loaded.weight-empty.weight,weight,key);
  }
});

test("three compact rockets use one construction space",()=>{
  const empty=construction({body:"luxury"});
  const rocket=structuredClone(PRESETS.miniRocket);rocket.system.quantity=3;
  const loaded=construction({body:"luxury",items:[rocket]});
  assert.equal(loaded.usedSpaces-empty.usedSpaces,1);
  assert.equal(loaded.cost-empty.cost,150);
  assert.equal(loaded.weight-empty.weight,60);
});

test("the large rotating mount occupies two spaces and holds three only on a van",()=>{
  const weapon=structuredClone(PRESETS.cannon);weapon.system.mount="turret";
  const items=[PRESETS.turret3,weapon];
  const van=construction({body:"van",items});
  assert.equal(van.valid,true,van.errors.join(" "));
  assert.equal(van.usedSpaces-construction({body:"van"}).usedSpaces,2);
  assert(construction({body:"luxury",items}).errors.some(error=>error.includes("Turret capacity")));
});

test("enhanced suppressant extinguishes on four, but not five",()=>{
  const fire={burning:true,extinguisherRoll:4};
  assert.equal(fireEndTurn({...fire,extinguisher:PRESETS.extinguisher.system.capacity}).burning,true);
  assert.equal(fireEndTurn({...fire,extinguisher:PRESETS.improvedExtinguisher.system.capacity}).burning,false);
  assert.equal(fireEndTurn({...fire,extinguisher:PRESETS.improvedExtinguisher.system.capacity,extinguisherRoll:5}).burning,true);
});

test("equipment references survive cloning without sharing installed state",()=>{
  for(const preset of Object.values(PRESETS)) {
    const installed=structuredClone(preset);
    assert({"catalog-2036-1986":[14,15,38],"catalog-2038-1988":[14],"classic-2014":[32,33,55,56,57,58,59],"compendium-2e-1990":[51,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92],"catalog-from-hell-1992":[15,17,19,20,22,23,27,28,29,30,31,32,34,35,38,46,48,54,67,72,73,76,79,89],"dueltrack-1986":[14],"sunday-drivers-1982":[22],"deluxe-1985":[30,31,32,33,35,44,52],"vehicle-guide-2-1987":[56]}[installed.flags["ballistic-asphalt"].source.publication].includes(installed.flags["ballistic-asphalt"].source.page));
    installed.system.durability.value=0;
    assert(preset.system.durability.value>0);
  }
});

// Classic p. 30 names flamethrowers, flaming oil jets, rockets or missiles and the anti-tank gun as what can make a
// burning vehicle explode. Mines and the vehicle grenade launcher are not on it (issue #25 page audit).
test("only the weapons Classic p. 30 names make a burning vehicle explode",()=>{
  const explosive=Object.entries(PRESETS).filter(([,preset])=>classic(preset)&&preset.system.explosive).map(([key])=>key).sort();
  // Compendium p. 32 names any flamethrower, so both of its own count, and the tank gun; its other new weapons are not
  // on the list.
  // A weapon loaded with another round is as volatile as the weapon itself.
  const base=preset=>!preset.flags["ballistic-asphalt"].ammunition;
  assert.deepEqual(Object.entries(PRESETS).filter(([,preset])=>!classic(preset)&&base(preset)&&!preset.system.rocketMagazine&&preset.system.explosive).map(([key])=>key).sort(),["deluxeRadarMissile","deluxeTankGun","deluxeWireMissile","heavyBurningOil","heavyFlame","lightFlame","superRocket","tankGun","radarMissile","wireMissile","plantShortRocket","variablePod"].sort());
  // A rocket magazine holds rockets, whatever their load.
  assert.equal(Object.values(PRESETS).filter(preset=>preset.system.rocketMagazine).every(preset=>preset.system.explosive),true);
  // The heavy-duty flaming oil jet is a flaming oil jet. The 1992 catalogue's rocket is a rocket (its p. 23 calls it volatile).
  // Napalm mines are the one round the page calls volatile in a weapon that is not (Compendium p. 81).
  for(const preset of Object.values(PRESETS).filter(preset=>!base(preset)))assert.equal(Boolean(preset.system.explosive),preset.system.fieldLoad==="napalm"||Boolean(PRESETS[preset.flags["ballistic-asphalt"].ammunition.weapon].system.explosive),preset.name);
  assert.deepEqual(explosive,["antiArmor","burningOil","flame","launcher","lightRocket","mediumRocket","microLauncher","miniRocket","rocket","rocketPod"].sort());
  for(const key of ["mine","improvedMine","remoteMine","dualMine","grenadeLauncher"])assert(PRESETS[key]&&!PRESETS[key].system.explosive,key);
});
