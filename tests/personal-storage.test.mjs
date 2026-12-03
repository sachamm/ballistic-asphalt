// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {storageMove} from "../module/rules/personal-storage.mjs";
const pack=(mode="worn")=>({id:"pack",type:"component",system:{personal:true,kind:"personalBackpack",wearMode:mode,ge:0}});
const gun=(ge=4)=>({id:"gun",type:"weapon",system:{personal:true,ge,storedIn:"pack"}});
test("backpack contents have their own five-GE limit and carried packs occupy five GE",()=>{
  assert.equal(personalLoad([pack(),gun()]),0);assert.equal(personalLoad([pack("carried"),gun()]),5);
  assert.equal(personalLoad([pack("laidDown"),gun()]),0);
  assert.throws(()=>personalLoad([pack(),gun(6)]),/at most five/);
  assert.throws(()=>personalLoad([gun()]),/invalid backpack/);
});
test("backpack access needs a laid-down container and does not permit nested storage",()=>{
  assert.throws(()=>storageMove([pack(),gun()],"gun",""),/Lay the backpack/);
  const moved=storageMove([pack("laidDown"),gun()],"gun","");assert.equal(personalLoad(moved.proposed),4);
  const nested={...pack(),id:"other",system:{...pack().system,storedIn:"pack"}};
  assert.throws(()=>personalLoad([pack(),nested]),/invalid backpack/);
});
test("load proposals preserve document getter IDs for a rifle with an attached bayonet",()=>{
  const rifle={get id(){return "rifle";},type:"weapon",system:{personal:true,personalProfile:"rifle",ge:2}};
  const blade={id:"blade",type:"weapon",system:{personal:true,personalMelee:true,attachedTo:"rifle",ge:1}};
  Object.defineProperty(rifle,"id",{...Object.getOwnPropertyDescriptor(rifle,"id"),enumerable:false});
  const proposed=storageMove([pack("laidDown"),rifle,blade],"rifle","pack").proposed;
  assert.equal(proposed.find(item=>item.system.personalProfile==="rifle").id,"rifle");assert.equal(personalLoad(proposed),0);
});
