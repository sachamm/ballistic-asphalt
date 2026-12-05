// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {extraMagazine} from "../module/rules/ammunition.mjs";
import {VEHICLE_WEAPON_VALUES_ORACLE,VEHICLE_WEAPON_VALUE_ROWS,VEHICLE_WEAPON_DAMAGE_SCOPES,VEHICLE_BEAM_POWER_ROWS,INFRARED_WEAPON_VALUE_ROWS} from "./fixtures/classic-2014-vehicle-weapon-values.mjs";

const power=new Map(VEHICLE_BEAM_POWER_ROWS);
const frozen=value=>!value||typeof value!=="object"||Object.isFrozen(value)&&Object.values(value).every(frozen);

function checkPrintedFields(preset,row,{cost=row[5]}={}) {
  const [id,page,toHit,damage,dp,,weight,spaces,capacity,ammoCost,ammoWeight]=row,data=preset.system;
  assert.equal(preset.type,"weapon",id);
  assert.deepEqual(preset.flags["ballistic-asphalt"].source,{publication:"classic-2014",page},`${id}: entry-start provenance, not full procedure signoff`);
  for(const [field,actual,expected]of [
    ["to hit",data.toHit,toHit],["damage",data.damage,damage],
    ["initial DP",data.durability.value,dp],["maximum DP",data.durability.max,dp],
    ["listed cost",data.cost,cost],["listed weight",data.weight,weight],["spaces",data.spaces,spaces],
    ["capacity",data.ammunition.max,capacity],["round cost",data.ammoCost,ammoCost],["round weight",data.ammoWeight,ammoWeight]
  ])if(expected!==null)assert.equal(actual,expected,`${id}: ${field}`);
  if(power.has(id))assert.equal(data.energyCost,power.get(id),`${id}: power per shot`);
}

test("selected weapon oracle retains its complete reviewed immutable case set",()=>{
  assert.equal(VEHICLE_WEAPON_VALUE_ROWS.length,25);
  assert.equal(new Set(VEHICLE_WEAPON_VALUE_ROWS.map(row=>row[0])).size,25);
  assert(VEHICLE_WEAPON_VALUE_ROWS.every(row=>row.length===15));
  assert.equal(VEHICLE_WEAPON_VALUE_ROWS.filter(row=>row[11]!==null).length,16);
  assert.equal(VEHICLE_BEAM_POWER_ROWS.length,4);assert.equal(INFRARED_WEAPON_VALUE_ROWS.length,4);
  assert([VEHICLE_WEAPON_VALUES_ORACLE,VEHICLE_WEAPON_VALUE_ROWS,VEHICLE_WEAPON_DAMAGE_SCOPES,VEHICLE_BEAM_POWER_ROWS,INFRARED_WEAPON_VALUE_ROWS].every(frozen));
});

for(const row of VEHICLE_WEAPON_VALUE_ROWS)test(`selected source vehicle weapon values: ${row[0]}`,()=>{
  const [id,,,,,,,,,,,loadedCost,loadedWeight,magazineCost,magazineWeight]=row,preset=PRESETS[id];
  checkPrintedFields(preset,row);
  if(loadedCost===null)return;
  const base=construction({body:"van"}),loaded=construction({body:"van",items:[preset]});
  assert.equal(loaded.cost-base.cost,loadedCost,`${id}: printed loaded weapon cost`);
  assert.equal(loaded.weight-base.weight,loadedWeight,`${id}: printed loaded weapon weight`);
  for(const mount of ["front","turret"]) {
    const item=structuredClone(preset);item.system.mount=mount;
    const fittings=mount==="turret"?[PRESETS.turret3]:[],before=construction({body:"van",items:[...fittings,item]});
    item.system.magazines=[extraMagazine(item.system,"original-source-feed")];
    const after=construction({body:"van",items:[...fittings,item]});
    assert.equal(after.cost-before.cost,magazineCost,`${id}/${mount}: printed full magazine design cost`);
    assert.equal(after.weight-before.weight,magazineWeight,`${id}/${mount}: printed full magazine design weight`);
    assert.equal(after.usedSpaces-before.usedSpaces,1,`${id}/${mount}: interior feed space`);
    assert(!after.errors.some(error=>error.includes("Turret capacity")),`${id}: feed does not consume turret capacity`);
  }
});

for(const [id,base,cost]of INFRARED_WEAPON_VALUE_ROWS)test(`selected source infrared derivation: ${id}`,()=>{
  const row=VEHICLE_WEAPON_VALUE_ROWS.find(row=>row[0]===base),preset=PRESETS[id];
  checkPrintedFields(preset,row,{cost});
  assert.equal(preset.system.infrared,true,`${id}: infrared identity`);
  assert.equal(preset.system.energyCost,power.get(base),`${id}: unchanged source power use`);
});
