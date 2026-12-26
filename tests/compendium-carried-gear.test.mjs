// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 47 and 88-92: gear with a price, weight and size but no game effect
// (#27 step 2). Numbers were read from each entry on its page.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor,auditEquipmentPresets,IMPLEMENTED_SPECIAL_ACTIONS} from "../module/rules/equipment-gating.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [page, cost, weight, spaces, damage points]. The book prints damage points for the mannequin (1), the
// loudspeaker system (2) and the tow bar (2); every other part holds 1.
const GEAR={
  navigationUnit:[88,500,0,0,1],
  camouflageNet:[88,35,20,0.5,1],
  mannequin:[89,50,25,1,1],
  movingMannequin:[89,150,25,1,1],
  galley:[89,750,150,2,1],
  longRangeRadio:[90,600,0,0,1],
  soundSystem:[91,1000,100,1,2],
  towBar:[92,500,25,1,2],
  vehicleCamera:[92,1500,25,0.5,1],
  largeVehicleCamera:[92,1700,25,1,1]
};

test("each part carries its entry's price, weight, size and damage points",()=>{
  for(const [key,[page,cost,weight,spaces,dp]] of Object.entries(GEAR)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([preset.type,data.kind,data.cost,data.weight,data.spaces,data.durability],["component","carriedGear",cost,weight,spaces,{value:dp,max:dp}],key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.kind==="carriedGear"&&sourceOf(PRESETS[key]).publication===BOOK).sort(),Object.keys(GEAR).sort());
  assert.deepEqual([PRESETS.navigationUnit.system.repairClass,PRESETS.longRangeRadio.system.repairClass],["computer","radio"]);
  assert.equal(PRESETS.movingMannequin.system.cost-PRESETS.mannequin.system.cost,100,"movement adds $100 (p. 89)");
  assert.equal(PRESETS.largeVehicleCamera.system.cost-PRESETS.vehicleCamera.system.cost,200,"the one-space camera adds $200 (p. 92)");
});

test("they are classed as carried only, never as a working effect",()=>{
  for(const key of Object.keys(GEAR))assert.deepEqual([...equipmentGateFor(key).readyActions],["carried"],key);
  assert.match(IMPLEMENTED_SPECIAL_ACTIONS.carried,/no game effect/);
  assert.equal(auditEquipmentPresets().ok,true);
});

test("construction counts their price, weight and space and nothing else",()=>{
  const empty=construction({body:"van"});
  for(const [key,[,cost,weight,spaces]] of Object.entries(GEAR)) {
    const built=construction({body:"van",items:[PRESETS[key]]});
    assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.usedSpaces-empty.usedSpaces],[cost,weight,spaces],key);
    assert.deepEqual([built.handlingClass,built.acceleration,built.power],[empty.handlingClass,empty.acceleration,empty.power],key);
  }
});

test("a world lists and installs them only when it allows the Compendium",async()=>{
  const keys=Object.keys(GEAR).sort();
  assert.equal(searchEquipment("","component").some(entry=>keys.includes(entry.value)),false);
  assert.deepEqual(searchEquipment("","component",{allowed:allowedPublications({[BOOK]:true})}).map(entry=>entry.value).filter(key=>keys.includes(key)).sort(),keys);
  const person=driver("Owner"),car=vehicle("Car",person);game.actors.push(person,car);
  await assert.rejects(command("preset",car,{preset:"galley"}),/which this world does not allow/);
  allow();
  await command("preset",car,{preset:"galley"});
  assert.deepEqual(car.items.at(-1).flags["ballistic-asphalt"].source,{publication:BOOK,page:89});
});

test("the two video cameras for people on foot: $400 and 1 GE in hand, $600 and no bulk on a helmet (p. 47)",async()=>{
  for(const [key,cost,ge] of [["portableCamera",400,1],["helmetCamera",600,0]]) {
    const preset=PERSONAL_PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:47},key);
    assert.deepEqual([preset.type,data.kind,data.personal,data.cost,data.ge,data.personalProfile],["component","personalCamera",true,cost,ge,key],key);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>PERSONAL_PRESETS[key].type==="component"&&sourceOf(PERSONAL_PRESETS[key]).publication===BOOK).sort(),["fieldRadio","gasMaskPaintProof","helmetCamera","improvedArmorPaintProof","irGoggles","nightMaskPaintProof","portableCamera"]);// The field radio: tests/compendium-bunks-field-radio.test.mjs. Infrared goggles: tests/vehicle-sensors.test.mjs. Paint-proof gear: tests/paint-proofing.test.mjs.
  const person=driver("Reporter");game.actors.push(person);
  await assert.rejects(command("setupPersonal",person,{preset:"portableCamera"}),/which this world does not allow/);
  allow();
  await command("setupPersonal",person,{preset:"portableCamera"});
  await command("setupPersonal",person,{preset:"helmetCamera"});
  assert.equal(personalLoad(person.items.contents),1);
});
