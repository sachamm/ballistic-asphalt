// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {deploymentLinkContext} from "../module/sheets/deployment-links.mjs";
import {itemActionLabels} from "../module/sheets/item-labels.mjs";
const component=(id,kind,extra={})=>({id,name:"Same name",type:"component",system:{kind,location:"equipment",quantity:1,durability:{value:1},...extra}});
const fixture=()=>[
 component("left","wheelguard",{guardConfigured:true,guardCorner:"front-left",guardRaised:true}),component("right","wheelguard",{guardConfigured:true,guardCorner:"front-right",guardRaised:true}),
 component("pair","guardActuator",{guardMembers:["left","right"],guardOperation:{}}),component("turret","turret",{popUp:true,turretRaised:true,turretOperation:{}}),component("link","weaponLink",{linkMembers:["pair","turret"]})
];
const view=(items,sheetId="sheet")=>deploymentLinkContext({sheetId,link:items.at(-1),items,design:{body:"midsize",wheels:4},state:{id:"enc",active:true,turn:1,phase:1},labels:itemActionLabels(items,{noun:"Equipment",fallback:"Unnamed equipment"})});
test("deployment guidance shows distinct members, actual positions and meaningful direction availability",()=>{
 const items=fixture(),before=structuredClone(items),result=view(items);assert.equal(result.deploymentLink,true);assert.equal(result.weaponLink,false);assert.equal(result.canRaise,false);assert.match(result.raiseIssue,/already/);assert.equal(result.canLower,true);assert.deepEqual(result.deploymentMembers.map(i=>i.position),["raised","raised"]);assert.equal(new Set(result.deploymentMembers.map(i=>i.label)).size,2);assert.deepEqual(items,before);
});
test("mixed guards are described accurately and can finish moving to either position",()=>{
 const items=fixture();items[0].system.guardRaised=false;items[3].system.turretRaised=false;const result=view(items);assert.equal(result.deploymentMembers[0].position,"mixed positions");assert.equal(result.canRaise,true);assert.equal(result.canLower,false);assert.match(result.lowerIssue,/already/);
});
test("pending and missing-position guidance does not enable impossible deployment",()=>{
 const items=fixture();items[2].system.guardOperation={encounter:"old",at:5,raised:false};const pending=view(items);assert.equal(pending.deploymentMembers[0].pending,true);assert.equal(pending.canRaise,false);assert.equal(pending.canLower,false);
 delete items[2].system.guardOperation;delete items[0].system.guardRaised;const missing=view(items);assert.equal(missing.deploymentMembers[0].position,"position unrecorded");assert.equal(missing.canLower,false);
});
test("help identity is stable per sheet/link and differs across sheets",()=>{
 const items=fixture();assert.equal(view(items).deploymentHelpId,view(items).deploymentHelpId);assert.notEqual(view(items).deploymentHelpId,view(items,"other").deploymentHelpId);
});
test("unsupported or unconfigured graphs explain the limit without enabling a fire/deployment branch",()=>{
 const items=fixture();items.at(-1).system.linkMembers=[];const result=view(items);assert.equal(result.deploymentLink,false);assert.equal(result.weaponLink,false);assert.match(result.linkIssue,/two distinct/);
});
test("blank and markup-looking labels remain plain data for the escaped template",()=>{
 const items=fixture();items[2].name="";items[3].name='<img src=x onerror="bad()">';const result=view(items);assert.equal(result.deploymentMembers[0].label,"Unnamed equipment");assert.equal(result.deploymentMembers[1].label,items[3].name);
});
test("a stale saved weapon aim does not hide the existing current-choice recovery control",()=>{
 const gun=id=>({id,name:id,type:"weapon",system:{kind:"projectile",location:"equipment",mount:"front",damage:"1d6",toHit:7}}),items=[gun("a"),gun("b"),component("link","weaponLink",{linkMembers:["a","b"],linkAimedWeapon:"missing"})];
 const result=view(items);assert.equal(result.weaponLink,true);assert.equal(result.deploymentLink,false);assert.equal(result.linkIssue,"");
});
