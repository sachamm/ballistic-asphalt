// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {inspectEquipmentLink,planLinkedDeployment,sameValue} from "../module/rules/linked-deployments.mjs";

// Prepared expectations: docs/nonweapon-link-contract.md, before implementation.
const component=(id,kind,extra={})=>({id,type:"component",system:{kind,location:"equipment",quantity:1,durability:{value:1},...extra}});
const guard=(id,corner,raised=true)=>component(id,"wheelguard",{guardConfigured:true,guardCorner:corner,guardRaised:raised});
const link=(id,members,extra={})=>component(id,"weaponLink",{linkMembers:members,...extra});
const fixture=()=>[
 guard("fl","front-left"),guard("fr","front-right"),guard("rl","rear-left"),guard("rr","rear-right"),
 component("front","guardActuator",{guardMembers:["fl","fr"],guardOperation:{}}),
 component("rear","guardActuator",{guardMembers:["rl","rr"],guardOperation:{}}),
 component("turret","turret",{popUp:true,turretRaised:true,turretOperation:{}}),
 link("pair",["front","rear"])
];
const options={design:{body:"midsize",wheels:4},encounterId:"enc",stamp:4,raised:false};
const plan=(items,root="pair",extra={})=>planLinkedDeployment(items,root,{...options,...extra});
const item=(items,id)=>items.find(i=>i.id===id);

test("two guard pairs start together with the existing five-phase endpoint and no source mutation",()=>{
 const items=fixture(),before=structuredClone(items),result=plan(items);
 assert.deepEqual(result.updates,[
  {_id:"front","system.guardOperation":{encounter:"enc",at:9,raised:false}},
  {_id:"rear","system.guardOperation":{encounter:"enc",at:9,raised:false}}
 ]);
 assert.deepEqual(result.dependencies.map(i=>i.id),["pair","front","rear","fl","fr","rl","rr"]);
 assert.deepEqual(items,before);
});
test("one actuator and one concealed turret retain separate operation fields",()=>{
 const items=fixture();item(items,"pair").system.linkMembers=["front","turret"];
 assert.deepEqual(plan(items).updates,[
  {_id:"front","system.guardOperation":{encounter:"enc",at:9,raised:false}},
  {_id:"turret","system.turretOperation":{encounter:"enc",at:9,raised:false}}
 ]);
});
test("nested ordinary links preserve order and schedule a repeated mechanism once",()=>{
 const items=fixture();items.push(link("other",["rear","turret"]),link("all",["other","pair","front"]));
 assert.deepEqual(plan(items,"all").updates.map(u=>u._id),["rear","turret","front"]);
});
test("synthetic two-turret graph schedules independently without asserting legal construction",()=>{
 const items=fixture();items.push(component("second","turret",{popUp:true,turretRaised:true,turretOperation:{}}));item(items,"pair").system.linkMembers=["turret","second"];
 assert.deepEqual(plan(items).updates.map(u=>u._id),["turret","second"]);
});
test("a mixed-position guard pair remains eligible and keeps both saved positions",()=>{
 const items=fixture();item(items,"fl").system.guardRaised=false;const before=structuredClone(items);
 assert.equal(plan(items).updates.length,2);assert.deepEqual(items,before);
 const changed=plan(items).dependencies.find(i=>i.id==="fl");assert.equal(changed.system.guardRaised,false);
});
test("raising uses an explicit direction and the same interval across a turn boundary",()=>{
 const items=fixture();for(const i of items.filter(i=>i.system.kind==="wheelguard"))i.system.guardRaised=false;
 assert(plan(items,"pair",{raised:true,stamp:9}).updates.every(u=>u["system.guardOperation"].at===14&&u["system.guardOperation"].raised));
});
test("a weapon-only group retains existing weapon aiming and location rules",()=>{
 const gun=id=>({id,type:"weapon",system:{kind:"projectile",location:"equipment",mount:"front",damage:"1d6",toHit:7}}),items=[gun("a"),gun("b"),link("root",["a","b"])];
 const group=inspectEquipmentLink(items,"root");assert.equal(group.mode,"weapons");assert.deepEqual(group.aimed.map(i=>i.id),["a","b"]);
 items[1].system.mount="turret";assert.throws(()=>inspectEquipmentLink(items,"root"),/smart link/);
});
for(const [label,change,match] of [
 ["missing member",items=>item(items,"pair").system.linkMembers[1]="missing",/missing/i],
 ["cargo mechanism",items=>item(items,"rear").system.location="cargo",/install|cargo/i],
 ["disabled root",items=>item(items,"pair").system.durability.value=0,/disabled/i],
 ["disabled nested link",items=>{items.push(link("outer",["pair","turret"]));item(items,"pair").system.durability.value=0;},/disabled/i],
 ["disabled later actuator",items=>item(items,"rear").system.durability.value=0,/disabled/i],
 ["destroyed guard",items=>item(items,"rr").system.durability.value=0,/destroyed|intact/i],
 ["missing guard",items=>item(items,"rear").system.guardMembers[1]="missing",/wheelguard/i],
 ["unconfigured guard",items=>item(items,"rr").system.guardConfigured=false,/wheelguard/i],
 ["moving later member",items=>item(items,"rear").system.guardOperation={encounter:"other",at:99,raised:false},/moving|pending/i],
 ["already positioned later pair",items=>{item(items,"rl").system.guardRaised=false;item(items,"rr").system.guardRaised=false;},/already/i],
 ["shared guard assignment",items=>item(items,"rear").system.guardMembers=["fl","fr"],/share|another/i],
 ["grouped mechanism quantity",items=>item(items,"rear").system.quantity=2,/quantity|one piece/i],
 ["grouped link quantity",items=>item(items,"pair").system.quantity=2,/quantity|one piece/i],
 ["fixed turret",items=>{item(items,"pair").system.linkMembers=["front","turret"];item(items,"turret").system.popUp=false;},/concealed|unsupported|deployment/i],
 ["mixed weapons and mechanisms",items=>{items.push({id:"gun",type:"weapon",system:{kind:"projectile"}});item(items,"pair").system.linkMembers=["front","gun"];},/mixed|weapons.*mechanisms/i],
 ["smart mechanism link",items=>item(items,"pair").system.kind="smartLink",/ordinary|smart/i],
 ["cycle",items=>item(items,"pair").system.linkMembers=["front","pair"],/cycle/i],
 ["duplicate immediate members",items=>item(items,"pair").system.linkMembers=["front","front"],/two distinct/i],
 ["non-string member",items=>item(items,"pair").system.linkMembers=["front",3],/member|identity/i]
])test(label+" refuses before mutating supplied records",()=>{
 const items=fixture();change(items);const before=structuredClone(items);
 assert.throws(()=>plan(items,label==="disabled nested link"?"outer":"pair"),match);assert.deepEqual(items,before);
});
for(const [label,extra] of [["omitted direction",{raised:undefined}],["string direction",{raised:"false"}],["fractional phase stamp",{stamp:1.5}],["negative stamp",{stamp:-1}],["missing encounter",{encounterId:""}]])test(label+" does not create a schedule",()=>assert.throws(()=>plan(fixture(),"pair",extra)));
test("used dependency snapshots retain both guard flags but exclude presentation-only renames",()=>{
 const items=fixture(),first=plan(items).dependencies;item(items,"front").name="Renamed";assert.deepEqual(plan(items).dependencies,first);
 item(items,"fl").system.guardRaised=false;assert.notDeepEqual(plan(items).dependencies,first);
});

test("a NaN in saved data equals itself, so it alone never marks a volley changed",()=>{
 assert.equal(sameValue({a:[NaN]},{a:[NaN]}),true);assert.equal(sameValue({a:NaN},{a:0}),false);
});

test("links that share sublinks are each read a bounded number of times",()=>{
 // Twenty levels of paired links, each pair holding both links of the level below: 2^20 paths, 40 links.
 let reads=0;const counted=item=>{const members=item.system.linkMembers;Object.defineProperty(item.system,"linkMembers",{get:()=>{reads++;return members;}});return item;};
 const items=[...fixture().slice(0,6),{id:"gun",type:"weapon",system:{kind:"projectile",location:"equipment",mount:"front",quantity:1,durability:{value:3}}}];
 let below=["front","rear"];
 for(let level=0;level<20;level++){const pair=[`a${level}`,`b${level}`];items.push(...pair.map(id=>counted(link(id,below))));below=pair;}
 items.push(counted(link("root",["gun",...below])));
 const result=inspectEquipmentLink(items,"root");
 assert.equal(result.mode,"mixed");assert.deepEqual(result.mechanisms.map(i=>i.id),["front","rear"]);assert.deepEqual(result.weapons.map(i=>i.id),["gun"]);
 assert.ok(reads<items.length*10,`${reads} link reads`);
});
