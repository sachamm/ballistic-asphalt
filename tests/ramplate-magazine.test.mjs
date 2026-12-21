// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction} from "../module/rules/construction.mjs";
import {partPurchaseQuote} from "../module/rules/purchases.mjs";
import {selectMagazine,consumeAmmunition} from "../module/rules/ammunition.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,gun,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const plate=(extra={})=>({type:"component",system:{...structuredClone(PRESETS.ramplate.system),...extra}});
const ramErrors=(design,items)=>construction({...design,items}).errors.filter(error=>/ram face/.test(error));

// Classic p. 57: a ramplate can only be mounted on the front of a vehicle.
test("a reinforced ram face mounts only at the front",()=>{
  const midsize={body:"midsize",armor:{front:10}};
  assert.deepEqual(ramErrors(midsize,[plate()]),[]);
  // A record written before mounts were stored has no mount; it reads as front.
  assert.deepEqual(ramErrors(midsize,[plate({mount:undefined})]),[]);
  for(const mount of ["back","rear","left","right","top","underbody","turret",""])
    assert.deepEqual(ramErrors(midsize,[plate({mount})]),["A reinforced ram face mounts only at the front."],mount);
  // A packed spare is cargo, not a mounted face.
  assert.deepEqual(ramErrors(midsize,[plate({mount:"rear",location:"cargo"})]),[]);
  // The decoy keeps its own message; the two checks are independent.
  assert.deepEqual(ramErrors(midsize,[plate({mount:"rear"}),{type:"component",system:{...structuredClone(PRESETS.decoyRamplate.system),mount:"rear"}}]),
    ["A reinforced ram face mounts only at the front.","A decoy ram face mounts only at the front."]);
});

// Page 57 states no per-vehicle count, so two front faces are not refused here.
test("construction does not invent a ram face count",()=>{
  assert.deepEqual(ramErrors({body:"midsize",armor:{front:10}},[plate(),plate()]),[]);
});

test("campaign retrofits refuse a ram face that is not front-mounted",()=>{
  const context={design:{body:"midsize",armorType:"plastic"},armor:{front:10}};
  assert(partPurchaseQuote(plate(),context).base>0);
  assert.throws(()=>partPurchaseQuote(plate({mount:"rear"}),context),/mounts only at the front/);
});

// Classic p. 57: a weapon on automatic fires one magazine until it is empty and
// then moves to the feed programmed before combat.
const feeds=(extra={})=>({ammunition:{value:2,max:20},selectedMagazine:"",magazineSwitch:true,magazines:[{id:"a",ammunition:{value:3,max:20}},{id:"b",ammunition:{value:0,max:20}}],...extra});
test("an automatic weapon's feed cannot be hand-picked during an encounter",()=>{
  const automatic=feeds({automatic:true});
  assert.throws(()=>selectMagazine(automatic,"a",{encounterActive:true}),/programmed magazine order/);
  // Its programmed order still applies once the current feed empties.
  const empty={...automatic,ammunition:{value:0,max:20},magazineOrder:["a"]};
  assert.throws(()=>selectMagazine(empty,"a",{encounterActive:true}),/programmed magazine order/);
  assert.equal(consumeAmmunition(empty).selectedMagazine,"a");
  // Re-selecting the current feed changes nothing and is allowed.
  assert.equal(selectMagazine(automatic,"",{encounterActive:true}),"");
  // Between encounters, or once taken off automatic, the selector works.
  assert.equal(selectMagazine(automatic,"a"),"a");
  assert.equal(selectMagazine(feeds(),"a",{encounterActive:true}),"a");
});

// The source does not address an empty selected feed or partly fired shots;
// existing behaviour is pinned so a change to it is deliberate.
test("an empty selected feed falls through to the programmed order, one round per shot",()=>{
  const data=feeds({selectedMagazine:"b",magazineOrder:["a"]});
  assert.equal(selectMagazine(data,"b"),"b");
  const next=consumeAmmunition(data);
  assert.equal(next.selectedMagazine,"a");
  assert.deepEqual(next.magazines.map(feed=>feed.ammunition.value),[2,0]);
  assert.equal(next.ammunition.value,2);
});

test("the magazine command refuses an automatic weapon's feed change mid-encounter without writing",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  const weapon=await gun(a);
  await command("magazine",a,{itemId:weapon.id,operation:"add"});
  await command("magazine",a,{itemId:weapon.id,operation:"selector"});
  const feed=weapon.system.magazines[0].id;weapon.system.magazines[0].ammunition.value=3;
  weapon.system.automatic=true;
  await command("start");
  await assert.rejects(command("magazine",a,{itemId:weapon.id,operation:"select",magazineId:feed}),/programmed magazine order/);
  assert.equal(weapon.system.selectedMagazine??"","");
  weapon.system.automatic=false;
  await command("magazine",a,{itemId:weapon.id,operation:"select",magazineId:feed});
  assert.equal(weapon.system.selectedMagazine,feed);
});
