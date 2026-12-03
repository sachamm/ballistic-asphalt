// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {fireEndTurn} from "../module/rules/combat.mjs";
import {protectedInterior} from "../module/rules/equipment.mjs";

test("roll frame construction follows family facings and bare metal armor weight",()=>{
  for(const [body,plant,weight,cost] of [["midsize","car3",240,900],["cycleMedium","cycle2",50,300],["trikeMedium","cycle3",180,900]]) {
    const empty=construction({body,plant}),frame=construction({body,plant,items:[PRESETS.rollCage]});
    assert.equal(frame.weight-empty.weight,weight);assert.equal(frame.cost-empty.cost,cost);assert.equal(frame.usedSpaces-empty.usedSpaces,1);
  }
  assert(construction({items:[PRESETS.rollCage,PRESETS.rollCage]}).errors.some(error=>error.includes("one integral")));
  assert.equal(protectedInterior(9,{cage:true,cause:"ram"}),5);
  assert.equal(protectedInterior(9,{cage:true,cause:"roll"}),0);
  assert.equal(protectedInterior(9,{cage:true,cause:"landing"}),9);
  assert.equal(protectedInterior(9,{cage:true}),9);
});

test("equipment search combines words and kind while separating components",()=>{
  assert.deepEqual(searchEquipment("  FOUR-die   BEAM ","weapon").map(choice=>choice.value),["heavyLaser","infraredHeavyLaser"]);
  assert.equal(searchEquipment("laser").length,8);
  assert.equal(searchEquipment("beam","component").length,0);
  assert.deepEqual(searchEquipment("enhanced","component").map(choice=>choice.value),["improvedExtinguisher"]);
  assert.equal(searchEquipment("does not exist").length,0);
  assert.equal(searchEquipment().length,Object.keys(PRESETS).length);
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
  assert(construction({body:"cycleHeavy",plant:"cycle4",items:[PRESETS.safetySeat]}).errors.some(error=>error.includes("impact seats")));
  assert(!construction({body:"trikeHeavy",plant:"cycle4",items:[PRESETS.safetySeat]}).errors.some(error=>error.includes("impact seats")));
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
    assert.equal(installed.flags["ballistic-asphalt"].source.publication,"classic-2014");
    assert([33,55,56,57,58,59].includes(installed.flags["ballistic-asphalt"].source.page));
    installed.system.durability.value=0;
    assert(preset.system.durability.value>0);
  }
});
