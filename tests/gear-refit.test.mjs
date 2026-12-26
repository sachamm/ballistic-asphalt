// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,owner,observer} from "./support/gameplay-fixture.mjs";
import {execute,usesGmQuery,designFor} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {refitGear} from "../module/services/gear-refit.mjs";

beforeEach(()=>{
  resetGameplay();ui.notifications.warn=()=>{};
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
});

async function car({linked=false,original=false,covered=false}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);
  p.system.mechanic=3;game.actors.push(p,a);
  const weapon=await gun(a);
  if(linked) {
    await gun(a);
    await command("preset",a,{preset:"atadLaser"});
    await a.createEmbeddedDocuments("Item",[{name:"Link",type:"component",system:{kind:"weaponLink",location:"equipment",spaces:0,weight:0,cost:50,quantity:1,durability:{value:1,max:1}}}]);
    await command("configureLink",a,{itemId:a.items.at(-1).id,members:[weapon.id,a.items[1].id]});
  }
  if(covered)await command("configureWeaponCover",a,{itemId:weapon.id,fitted:true});
  if(original)await command("configureComponentArmor",a,{itemId:weapon.id,points:3});
  await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  const defaults={person:p.id,tools:"basic",itemId:weapon.id,job:"configureComponentArmor",points:4};
  const order=(payload={},user=owner)=>execute({action:"refitGear",actorUuid:a.uuid,payload:{...defaults,...payload}},user);
  return {a,p,weapon,order,defaults,balance:()=>fundsBalance(a.system.service)};
}

test("owner pays for added armor in the same write, preserving prior damage",async()=>{
  assert.equal(usesGmQuery("refitGear"),true);
  const {a,weapon,order,balance}=await car();
  const writes=[],update=a.update.bind(a);a.update=async data=>{writes.push(data);return update(data);};
  assert.match(await order({quoted:22}),/completed for \$22/);
  assert.equal(writes.filter(data=>data.items&&Object.keys(data).some(key=>key.startsWith("system.service.ledger."))).length,1);
  assert.deepEqual(weapon.system.componentArmor,{value:4,max:4});
  await weapon.update({"system.componentArmor.value":1});
  await order({points:6});
  assert.deepEqual(weapon.system.componentArmor,{value:3,max:6});
  assert.equal(balance(),4967);
  await order({points:0});
  assert.equal(balance(),4967);
  assert.equal(weapon.system.componentArmor.max,0);
});

test("paid component armor resizes a cover once, then charges only for extra points",async()=>{
  const {a,weapon,order,balance}=await car({covered:true});
  const before=designFor(a);
  await assert.rejects(order({quoted:22}),/quote|price|cost/i);
  assert.equal(balance(),5000);
  await order({quoted:297});
  assert.equal(designFor(a).cost-before.cost,270);
  assert.equal(balance(),4703);
  await order({points:6,quoted:11});
  assert.equal(balance(),4692);
  await order({points:0,quoted:0});
  assert.equal(balance(),4692);
  assert.equal(weapon.system.weaponCover,true);
});

test("a jacket on a covered weapon includes the cover extension in its surcharge",async()=>{
  const {order,balance}=await car({covered:true});
  await order({job:"configureFireInsulation",insulated:true,quoted:440});
  assert.equal(balance(),4560);
});

test("a shared armor refit extends only the covered member's fitting",async()=>{
  const {order,balance}=await car({linked:true,covered:true});
  await order({linked:true,quoted:319});
  assert.equal(balance(),4681);
});

test("restoring the original armor has no retrofit charge and rebuilding cannot reset the baseline",async()=>{
  const {a,order,balance}=await car({original:true});
  await order({points:0});
  await command("build",a);
  await order({points:3});
  assert.equal(balance(),4985);
  await order({points:4});
  assert.equal(balance(),4979.5);
});

test("a jacket is charged once, excludes armor, and can be taken off by the owner",async()=>{
  const {order,balance,weapon}=await car();
  const job="configureFireInsulation";
  await order({job,insulated:true});
  assert.equal(weapon.system.fireInsulated,true);
  assert.equal(balance(),4835);
  await assert.rejects(order(),/insulation/);
  await order({job,insulated:false});
  assert.equal(balance(),4835);
  assert.equal(weapon.system.fireInsulated,false);
});

test("protection around the built plant costs and weighs something without counting the plant twice",async()=>{
  const {a,order,balance}=await car();
  const itemId=a.items.find(item=>item.system.kind==="plant").id;
  const before=designFor(a);
  await order({itemId});
  const after=designFor(a);
  assert.equal(after.usedSpaces,before.usedSpaces+1);
  assert.ok(after.weight>before.weight);
  assert.equal(after.cost-before.cost,100);
  assert.equal(5000-balance(),110);
  await order({itemId,points:0});
  assert.equal(designFor(a).weight,before.weight);
});

test("a linked pair pays for both weapons' protection but only one sensor",async()=>{
  const {a,order,balance}=await car({linked:true});
  await order({linked:true});
  assert.equal(a.items[1].system.componentArmor.max,4);
  assert.equal(balance(),4956);
  const job="connectAtad";
  await order({job,connected:true,range:3});
  await order({job,connected:true,range:5,itemId:a.items[1].id});
  assert.equal(balance(),3856);
  await gun(a);
  const link=a.items.find(item=>item.system.kind==="weaponLink");
  await assert.rejects(command("configureLink",a,{itemId:link.id,members:[a.items[0].id,a.items.at(-1).id]}),/shared sensor/);
  await order({job,connected:false});
  assert.equal(balance(),3856);
  assert.equal(a.items[1].system.atadRange,5);
});

test("refuse unauthorized requests, a stale price, pending replacement and insufficient funds before charging",async()=>{
  const {a,p,weapon,order}=await car();
  await assert.rejects(order({},observer),/must own this vehicle/);
  p.testUserPermission=()=>false;
  await assert.rejects(order(),/mechanic you own/);
  p.testUserPermission=()=>true;
  await assert.rejects(order({quoted:0}),/price changed/);
  a.system.service.replacements=[{itemId:weapon.id}];
  await assert.rejects(order(),/pending launcher/);
  a.system.service.replacements=[];a.system.service.funds=21;
  await assert.rejects(order(),/requires \$22/);
  assert.equal(a.system.service.log.length,0);
  assert.equal(weapon.system.componentArmor?.max??0,0);
});

test("a failed roll costs time only and a change during the roll cancels the job",async()=>{
  const {a,p,weapon,order,balance,defaults}=await car();
  p.system.mechanic=1;
  assert.match(await order(),/failed/);
  assert.equal(balance(),5000);
  assert.ok(a.system.service.minutes>0);
  assert.equal(weapon.system.componentArmor?.max??0,0);
  await assert.rejects(refitGear(a,defaults,{active:false},owner,async()=>{weapon.system.spaces=2;return {total:12};},items=>designFor(a,items),()=>{}),/changed during/);
  assert.equal(balance(),5000);
  assert.equal(a.system.service.log.length,1);
});

test("the owner's sheet quotes the complete bill before requesting work and respects cancellation",async()=>{
  const {a,p,weapon}=await car();
  game.user=owner;
  let consent=false,body;
  foundry.applications={sheets:{ActorSheetV2:class {},ItemSheetV2:class {}},api:{HandlebarsApplicationMixin:Base=>Base,
    DialogV2:{confirm:async({content})=>{body=content;return consent;}}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet(),requests=[];
  sheet.document=a;sheet._command=(action,order)=>requests.push({action,order});
  sheet._input=key=>key==="mechanic"?p.id:"basic";
  const ask=()=>sheet._orderFitting("configureComponentArmor",{itemId:weapon.id,points:4});
  await ask();
  assert.match(body,/Parts \$20 plus retrofit charge \$2.*Pay \$22/);
  assert.equal(requests.length,0);
  consent=true;await ask();
  assert.deepEqual(requests,[{action:"refitGear",order:{itemId:weapon.id,points:4,person:p.id,tools:"basic",job:"configureComponentArmor",quoted:22}}]);
});

test("removing gear can lighten an overloaded legacy design without changing its original allowance",async()=>{
  const {a,weapon,order,balance}=await car({original:true});
  delete a.system.originalGear;
  await weapon.update({"system.weight":50000});
  assert.equal(designFor(a).valid,false);
  await assert.rejects(order());
  await order({points:0});
  assert.equal(weapon.system.componentArmor.max,0);
  assert.equal(a.system.originalGear.parts[0].points,3);
  await weapon.update({"system.weight":150});
  await order({points:3});
  assert.equal(balance(),4985);
});
