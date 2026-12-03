// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {linkedWeapons} from "../module/rules/equipment.mjs";
const gun=(id,mount="front",kind="projectile")=>({id,type:"weapon",system:{kind,mount,damage:"1d6",toHit:7}});
const link=(id,members,smart=false)=>({id,type:"component",system:{kind:smart?"smartLink":"weaponLink",linkMembers:members,durability:{value:1}}});

test("nested links flatten stable weapon order without firing duplicate members twice",()=>{
  const items=[gun("a"),gun("b"),gun("c"),gun("d"),link("pair1",["a","b"]),link("pair2",["c","d"]),link("all",["pair1","pair2","a"])];
  assert.deepEqual(linkedWeapons(items,"pair1").weapons.map(item=>item.id),["a","b"]);
  assert.deepEqual(linkedWeapons(items,"all").weapons.map(item=>item.id),["a","b","c","d"]);
});

test("link validation rejects cycles and missing hardware while splitting unlike aimed types",()=>{
  assert.throws(()=>linkedWeapons([link("a",["a","missing"])],"a"),/cycle/);
  assert.throws(()=>linkedWeapons([link("a",["b","x"]),link("b",["a","y"])],"a"),/cycle/);
  assert.throws(()=>linkedWeapons([gun("a"),link("root",["a","missing"])],"root"),/missing/);
  assert.throws(()=>linkedWeapons([gun("a"),link("root",["a","a"])],"root"),/two distinct/);
  const other=gun("b");other.system.damage="2d6";
  const mixed=linkedWeapons([gun("a"),other,link("root",["a","b"])],"root");
  assert.deepEqual(mixed.aimed.map(item=>item.id),["a"]);assert.deepEqual(mixed.unaimed.map(item=>item.id),["b"]);
  const alternate=linkedWeapons([gun("a"),other,link("root",["a","b"])],"root",{aimedWeaponId:"b"});
  assert.deepEqual(alternate.aimed.map(item=>item.id),["b"]);
  assert.throws(()=>linkedWeapons([gun("a"),other,link("root",["a","b"])],"root",{aimedWeaponId:"missing"}),/belongs to this link/);
});

test("smart links bridge aimed locations and can themselves belong to ordinary links",()=>{
  const items=[gun("a"),gun("b","turret"),gun("c"),gun("rear","rear"),link("smart",["a","b"],true),link("root",["smart","c"])];
  assert.equal(linkedWeapons(items,"root").weapons.length,3);
  assert.throws(()=>linkedWeapons([...items,link("ordinary",["a","b"])],"ordinary"),/smart link/);
  assert.throws(()=>linkedWeapons([...items,link("badRoot",["smart","rear"])],"badRoot"),/smart link/);
});

test("trike ordinary links retain their common-front requirement and dropped effects can mix",()=>{
  const items=[gun("a","left"),gun("b","right"),link("pair",["a","b"])];
  assert.throws(()=>linkedWeapons(items,"pair"),/smart link/);
  assert.equal(linkedWeapons(items,"pair",{trike:true}).trikeFront,true);
  const dropped=[gun("mine","rear","mine"),gun("smoke","left","smoke"),link("both",["mine","smoke"])];
  assert.equal(linkedWeapons(dropped,"both").weapons.length,2);
});

test("disabled nested links and cargo weapons do not become operable through a parent",()=>{
  const child=link("child",["a","b"]);child.system.durability.value=0;
  const items=[gun("a"),gun("b"),gun("c"),child,link("root",["child","c"])];
  assert.throws(()=>linkedWeapons(items,"root",{operational:true}),/disabled/);
  items[0].system.location="cargo";
  assert.throws(()=>linkedWeapons(items,"root"),/Install/);
});
