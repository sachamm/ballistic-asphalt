// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {ammunitionSupply,consumeAmmunition,selectMagazine,extraMagazine} from "../module/rules/ammunition.mjs";
import {construction} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

const feeds=()=>({ammunition:{value:2,max:20},selectedMagazine:"",magazines:[{id:"a",ammunition:{value:3,max:20}},{id:"b",ammunition:{value:1,max:20}}]});
test("magazine selection needs a selector until the current feed is empty",()=>{
  const data=feeds();assert.throws(()=>selectMagazine(data,"a"),/selector/);
  assert.equal(selectMagazine({...data,magazineSwitch:true},"a"),"a");
  data.ammunition.value=0;assert.equal(selectMagazine(data,"b"),"b");
  assert.throws(()=>selectMagazine(data,"missing"),/installed/);
});
test("shots consume the chosen feed and automatically continue from an empty one",()=>{
  let data={...feeds(),selectedMagazine:"b"};data=consumeAmmunition(data);
  assert.equal(data.magazines[1].ammunition.value,0);assert.equal(data.ammunition.value,2);
  data=consumeAmmunition(data);assert.equal(data.selectedMagazine,"");assert.equal(data.ammunition.value,1);
  assert.equal(data.magazines[0].ammunition.value,3);
  assert.equal(feeds().magazines[1].ammunition.value,1);
  assert.equal(ammunitionSupply({...feeds(),ammunition:{value:0,max:20}}).id,"a");
  assert.equal(ammunitionSupply({...feeds(),ammunition:{value:0,max:20},magazineOrder:["b","a"]}).id,"b");
  assert.throws(()=>ammunitionSupply({...feeds(),magazineOrder:["missing"]}),/invalid/);
  assert.throws(()=>consumeAmmunition({ammunition:{value:0,max:1},disposable:true}),/Replace/);
});
test("extra magazines add full loaded cost, weight and interior space even for turret weapons",()=>{
  const weapon=structuredClone(PRESETS.gun);weapon.system.mount="turret";
  const before=construction({body:"van",wheels:4,items:[PRESETS.turret2,weapon]});
  weapon.system.magazines=[extraMagazine(weapon.system,"a")];weapon.system.magazineSwitch=true;
  const after=construction({body:"van",wheels:4,items:[PRESETS.turret2,weapon]});
  assert.equal(after.weight-before.weight,65);assert.equal(after.cost-before.cost,800);
  assert.equal(after.usedSpaces-before.usedSpaces,1);
  assert.throws(()=>extraMagazine({...weapon.system,disposable:true},"b"),/cannot/);
  assert.throws(()=>extraMagazine({...weapon.system,kind:"laser"},"b"),/cannot/);
});
