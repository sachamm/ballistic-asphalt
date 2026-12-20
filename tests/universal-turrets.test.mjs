// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {accessoryDesignKey,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {turretElevationLimit,streetLevelElevationCheck,ELEVATED_TARGET_FEET} from "../module/rules/turrets.mjs";
import {turretElevationText} from "../module/sheets/turret-elevation.mjs";

const BASES=["turret1","turret2","turret3","popup1","popup2","popup3"];
const universalId=key=>`universal${key[0].toUpperCase()}${key.slice(1)}`;
const part=key=>({type:"component",system:structuredClone(PRESETS[key].system)});

// Classic p. 58: a universal turret adds $1,000 to the turret, with no added weight or space.
test("each turret has a universal variant costing $1,000 more with identical weight, space and capacity",()=>{
  for(const key of BASES) {
    const base=PRESETS[key],universal=PRESETS[universalId(key)];
    assert.ok(universal,key);
    assert.equal(universal.system.universal,true);
    assert.equal(universal.system.kind,"turret");
    assert.equal(universal.system.cost,base.system.cost+1000,key);
    for(const field of ["weight","spaces","capacity","popUp","turretRaised"])assert.equal(universal.system[field],base.system[field],`${key}.${field}`);
    assert.deepEqual(universal.flags["ballistic-asphalt"].source,{publication:"classic-2014",page:58});
    assert.notEqual(base.system.universal,true,"ordinary presets stay ordinary");
    assert.notEqual(universal.name,base.name);
  }
  assert.ok(searchEquipment("universal").length>=6);
});

test("designs add the universal surcharge but no weight or interior space",()=>{
  for(const [body,key]of [["midsize","turret2"],["van","turret3"],["van","popup3"],["compact","turret1"]]) {
    const ordinary=construction({body,items:[part(key)]}),universal=construction({body,items:[part(universalId(key))]});
    assert.deepEqual(ordinary.errors,[],`${body}/${key}`);
    assert.deepEqual(universal.errors,[],`${body}/${key} universal`);
    assert.equal(universal.cost-ordinary.cost,1000);
    assert.equal(universal.weight,ordinary.weight);
    assert.equal(universal.usedSpaces,ordinary.usedSpaces);
  }
});

test("universal turrets keep the body profile's turret limits",()=>{
  assert.match(construction({body:"subcompact",items:[part("universalTurret1")]}).errors.join(" "),/Turret capacity exceeded/);
  assert.match(construction({body:"midsize",items:[part("universalTurret3")]}).errors.join(" "),/Turret capacity exceeded/);
  assert.match(construction({body:"van",items:[part("universalTurret1"),part("turret1")]}).errors.join(" "),/one installed turret/);
});

test("only a turret may carry the universal flag",()=>{
  const seat={type:"component",system:{...structuredClone(PRESETS.safetySeat.system),universal:true}};
  assert.ok(construction({body:"midsize",items:[seat]}).errors.includes("Only a turret can be built as a universal turret."));
  assert.deepEqual(construction({body:"midsize",items:[{...seat,system:{...seat.system,location:"cargo"}}]}).errors,[]);
});

test("purchase plans distinguish universal turrets without changing ordinary turret keys",()=>{
  assert.equal(accessoryDesignKey(part("turret2")),JSON.stringify(["turret",2,false]));
  assert.equal(accessoryDesignKey(part("popup1")),JSON.stringify(["turret",1,true]));
  assert.equal(accessoryDesignKey(part("universalTurret2")),JSON.stringify(["turret",2,false,"universal"]));
  assert.equal(accessoryDesignKey(part("universalPopup1")),JSON.stringify(["turret",1,true,"universal"]));
  const design=construction({body:"midsize"});
  const ordinary=partPurchaseQuote(part("turret2"),{design:{body:"midsize",...design}}),universal=partPurchaseQuote(part("universalTurret2"),{design:{body:"midsize",...design}});
  assert.equal(universal.base-ordinary.base,1000);
  assert.equal(universal.weight,ordinary.weight);
});

test("universal turrets use the ordinary turret readiness gates",()=>{
  assert.deepEqual(equipmentGateFor("universalTurret1").readyActions,equipmentGateFor("turret1").readyActions);
  assert.deepEqual(equipmentGateFor("universalPopup2").readyActions,equipmentGateFor("popup2").readyActions);
});

// Classic p. 58: ordinary turrets stop at 45 degrees; a universal turret fires straight up.
test("elevation limits follow the universal flag",()=>{
  assert.equal(turretElevationLimit(PRESETS.turret1.system),45);
  assert.equal(turretElevationLimit(PRESETS.universalPopup3),90);
  assert.equal(turretElevationText({kind:"safetySeat"}),null);
  assert.match(turretElevationText(PRESETS.turret2.system),/45°/);
  assert.match(turretElevationText(PRESETS.universalTurret2.system),/straight overhead/);
  assert.match(turretElevationText(PRESETS.universalTurret2),/straight overhead/);
});

// Classic p. 37: 10 ft levels; targets 30 ft up or higher are out of reach of
// street-level vehicle weapons unless the firer is farther away than the target
// is high. Universal turrets and hand weapons are exempt.
test("street-level fire at high targets needs distance, a universal turret or a hand weapon",()=>{
  assert.equal(ELEVATED_TARGET_FEET,30);
  assert.deepEqual(streetLevelElevationCheck({targetHeightFeet:20,horizontalDistanceFeet:0,mount:"front"}),{allowed:true,reason:"below-restricted-height"});
  assert.deepEqual(streetLevelElevationCheck({targetHeightFeet:30,horizontalDistanceFeet:30,mount:"turret"}),{allowed:false,reason:"too-steep"});
  assert.deepEqual(streetLevelElevationCheck({targetHeightFeet:30,horizontalDistanceFeet:31,mount:"front"}),{allowed:true,reason:"distance-exceeds-height"});
  assert.deepEqual(streetLevelElevationCheck({targetHeightFeet:60,horizontalDistanceFeet:0,mount:"turret",universalTurret:true}),{allowed:true,reason:"universal-turret"});
  assert.deepEqual(streetLevelElevationCheck({targetHeightFeet:60,horizontalDistanceFeet:15,handWeapon:true}),{allowed:true,reason:"hand-weapon"});
  assert.throws(()=>streetLevelElevationCheck({targetHeightFeet:60,horizontalDistanceFeet:15,mount:"front",universalTurret:true}),/turret-mounted/);
  for(const bad of [-1,Number.NaN,"30",Infinity])assert.throws(()=>streetLevelElevationCheck({targetHeightFeet:bad,horizontalDistanceFeet:10}),/non-negative/);
  assert.throws(()=>streetLevelElevationCheck({targetHeightFeet:40,horizontalDistanceFeet:-5}),/non-negative/);
  assert.throws(()=>streetLevelElevationCheck(),/non-negative/);
});
