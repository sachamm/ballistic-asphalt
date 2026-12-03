// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {weaponPlan,weaponPurchaseQuote} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

test("retrofit quotes distinguish original slots, extra weapons and changed mounts",()=>{
  const gun=structuredClone(PRESETS.gun);gun.system.mount="front";
  const plan=weaponPlan([gun]);
  assert.deepEqual(weaponPurchaseQuote(gun,plan,[]),{base:1000,ammunition:500,surcharge:0,originalMatch:true,total:1500});
  assert.deepEqual(weaponPurchaseQuote(gun,plan,[gun]),{base:1000,ammunition:500,surcharge:100,originalMatch:false,total:1600});
  const side=structuredClone(gun);side.system.mount="left";assert.equal(weaponPurchaseQuote(side,plan,[]).total,1600);
  const renamed=structuredClone(gun);renamed.name="Original custom gun label";assert.equal(weaponPurchaseQuote(renamed,plan,[]).surcharge,0);
});

test("grouped original weapons retain slot counts while cargo spares do not create slots",()=>{
  const rocket=structuredClone(PRESETS.miniRocket);rocket.system.quantity=3;
  const cargo=structuredClone(PRESETS.gun);cargo.system.location="cargo";
  const plan=weaponPlan([rocket,cargo],{legacy:true});assert.equal(plan.origin,"legacy-current");assert.equal(plan.slots.length,1);assert.equal(plan.slots[0].count,3);
  const single=structuredClone(PRESETS.miniRocket);assert.equal(weaponPurchaseQuote(single,plan,[]).total,50);assert.equal(weaponPurchaseQuote(single,plan,[rocket]).total,55);
  assert.throws(()=>weaponPurchaseQuote(rocket,plan,[]),/one separately/);
});
