// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {ramplateAtContact} from "../module/rules/equipment.mjs";
import {collisionResult} from "../module/rules/collision.mjs";
import {RAMPLATE_ORACLE,RAMPLATE_CONTACT_CASES,RAMPLATE_DAMAGE_CASES} from "./fixtures/classic-2014-ramplate.mjs";
test("bounded ramplate contact cases distinguish physical front, cargo and supplied working status",()=>{
  assert.equal(RAMPLATE_ORACLE.review.status,"bounded-contact-cases-approved");
  assert(RAMPLATE_ORACLE.review.independentChecker);
  for(const sample of RAMPLATE_CONTACT_CASES)assert.equal(ramplateAtContact(sample.items.map(system=>({system})),sample.side),sample.active,sample.name);
});
test("selected one-plate even damage applies only the supplied contact flags",()=>{
  for(const sample of RAMPLATE_DAMAGE_CASES){
    const result=collisionResult({type:"head-on",speedA:20,speedB:0,weightA:5000,weightB:5000,damageRoll:6,ramplateA:sample.a,ramplateB:sample.b});
    assert.equal(result.damageA,sample.damageA);assert.equal(result.damageB,sample.damageB);
  }
});
