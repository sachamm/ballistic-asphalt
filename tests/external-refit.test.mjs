// SPDX-License-Identifier: GPL-3.0-only
import {beforeEach,test} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gun,command,owner,observer,ForcedReplacement} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {metalFactors} from "../module/rules/metal-finish.mjs";
import {itemUpdateRefusal} from "../module/rules/record-locks.mjs";

beforeEach(()=>{
  resetGameplay();ui.notifications.warn=()=>{};
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
});

const hub={job:"configureWheelHub",corner:"front-left",points:3};
const pods={job:"configureWeaponPods",size:1,armor:2};
const carrier={job:"configureCarrier",size:2,armor:{front:4,top:2}};

async function setup({cycle=false,initial=null,material="plastic",steel=false}={}) {
  const p=driver("Mechanic"),a=vehicle("Test vehicle",p);game.actors.push(p,a);
  p.system.mechanic=3;a.system.design.armorType=material;
  if(steel)Object.assign(a.system.armor.front,{metal:1,metalMax:1});
  if(cycle) {
    Object.assign(a.system.design,{body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2});
    for(const face of ["left","right","top","underbody"])a.system.armor[face]={value:0,max:0,metal:0,metalMax:0};
  }
  const weapon=cycle?null:await gun(a);
  if(initial)await command(initial.job,a,initial);
  await command("build",a);
  a.system.service={funds:10000,minutes:0,log:[],salvaged:[],replacements:[]};
  const order=(payload,user=owner)=>execute({action:"refitGear",actorUuid:a.uuid,payload:{person:p.id,tools:"basic",...payload}},user);
  const find=kind=>a.items.contents.filter(item=>item.system.kind===kind);
  return {a,p,weapon,order,find,balance:()=>fundsBalance(a.system.service),last:()=>a.system.service.log.at(-1)};
}

test("a hub uses the design material and an upgrade buys only new points",async()=>{
  const {order,find,balance,last}=await setup({material:"fireproof"});
  await order(hub);
  assert.equal(balance(),9934);
  const part=find("wheelHub")[0];
  await part.update({"system.guardArmor.value":1});
  await order({...hub,points:5});
  assert.equal(last().cost,44);
  assert.deepEqual(part.system.guardArmor,{max:5,value:3});
  await order({...hub,points:2});
  assert.equal(last().cost,0);
  assert.deepEqual(part.system.guardArmor,{max:2,value:2});
  await order({...hub,points:0});
  assert.equal(find("wheelHub").length,0);
  assert.equal(balance(),9890);
});

test("cycles order a pair, can vary the sides and remove both together",async()=>{
  const {order,find,last}=await setup({cycle:true});
  await order(hub);
  assert.equal(last().cost,66);
  assert.deepEqual(find("wheelHub").map(h=>h.system.guardCorner),["front-left","front-right"]);
  await order({...hub,points:4});
  assert.deepEqual(find("wheelHub").map(h=>h.system.guardArmor.max),[4,3]);
  assert.equal(last().cost,11);
  await order({...hub,points:0});
  assert.equal(find("wheelHub").length,0);
});

test("a decoy is a separate fitting and replacing a destroyed one is charged",async()=>{
  const {order,find,last}=await setup();
  await order({...hub,decoy:true});
  assert.equal(last().cost,2.2);
  const part=find("wheelHub")[0];
  await part.update({"system.guardArmor.value":0,"system.durability.value":0});
  await order({...hub,decoy:true});
  assert.equal(last().cost,2.2);
  assert.equal(part.system.guardArmor.value,1);
  await order(hub);
  assert.equal(last().cost,33);
  assert.equal(part.system.guardFake,false);
});

test("pod pair, payment and service log commit together, with weapons returned on removal",async()=>{
  const {a,weapon,order,find,last,balance}=await setup();
  const writes=[],update=a.update.bind(a);
  a.update=async data=>{writes.push(data);return update(data);};
  const initialSpeed=a.system.topSpeed;
  await order({...pods,ejection:true});
  const saved=writes.filter(row=>row.items&&Object.keys(row).some(key=>key.startsWith("system.service.ledger.")));
  assert.equal(saved.length,1);
  assert.equal(saved[0].items.length,2);
  assert.equal(saved[0]["system.service"].log.at(-1).cost,1694);
  assert.ok(a.system.topSpeed<initialSpeed);
  await order({job:"podWeapon",itemId:weapon.id,side:"left"});
  assert.equal(weapon.system.podSide,"left");
  assert.equal(last().cost,0);
  await assert.rejects(order({...pods,rocketOnly:true,armor:0}),/only rockets/);
  await order({...pods,size:0});
  assert.equal(find("weaponPod").length,0);
  assert.equal(weapon.system.podSide,"");
  assert.equal(a.system.topSpeed,initialSpeed);
  assert.equal(balance(),8306);
  const removal=writes.find(row=>row.items instanceof ForcedReplacement);
  assert.ok(Object.keys(removal).some(key=>key.startsWith("system.service.ledger.")));
});

test("replacing a lost pod charges for that side and leaves wear on its mate",async()=>{
  const {order,find,last}=await setup({initial:pods});
  const [left,right]=find("weaponPod");
  await left.update({"system.durability.value":0,"system.guardArmor.value":0});
  await right.update({"system.guardArmor.value":1});
  await order(pods);
  assert.equal(last().cost,520);
  assert.deepEqual([left.system.durability.value,left.system.guardArmor.value,right.system.guardArmor.value],[1,2,1]);
  await order({...pods,armor:3});
  assert.equal(last().cost,22);
  assert.deepEqual([left.system.guardArmor.value,right.system.guardArmor.value],[3,2]);
});

test("a top pod excludes a carrier and a rocket pod cannot take armor",async()=>{
  const {order,find,last}=await setup();
  await assert.rejects(order({...pods,rocketOnly:true}),/no armor/);
  await order({...pods,mount:"top",rocketOnly:true,armor:0});
  assert.equal(last().cost,275);
  assert.equal(find("weaponPod").length,1);
  await assert.rejects(order(carrier),/weapon pod on top/);
  await order({...pods,mount:"top",size:0});
  await order(carrier);
  assert.equal(last().cost,143);
});

test("carrier changes preserve wear and do not trade removed points for another face",async()=>{
  const {a,order,find,last}=await setup({initial:carrier});
  const box=find("carTopCarrier")[0];
  await box.update({"system.carrierArmor.front.value":1});
  await order({...carrier,armor:{front:5,top:1}});
  assert.equal(last().cost,5.5);
  assert.deepEqual(box.system.carrierArmor.front,{max:5,value:2});
  await a.createEmbeddedDocuments("Item",[{type:"component",name:"Cargo",system:{kind:"accessory",location:"cargo",spaces:1,weight:10,inCarrier:true}}]);
  const cargo=a.items.at(-1);
  await order({...carrier,size:0});
  assert.equal(cargo.system.inCarrier,false);
  assert.equal(find("carTopCarrier").length,0);
  await order(carrier);
  assert.equal(last().cost,130);
});

test("downsizing a carrier still charges for every new armor point",async()=>{
  const {order,last}=await setup({initial:{...carrier,size:4}});
  await order({...carrier,armor:{front:5,top:2}});
  assert.equal(last().cost,5.5);
});

test("an older build records existing external fittings once and retains the rest of its history",async()=>{
  const {a,order,last}=await setup({initial:hub});
  delete a.system.originalGear.external;
  a.system.originalGear.sensors=2;
  await command("build",a);
  assert.equal(a.system.originalGear.external.length,1);
  assert.equal(a.system.originalGear.sensors,2);
  await order({...hub,points:0});
  await command("build",a);
  await order(hub);
  assert.equal(last().cost,30);
});

test("reject unauthorized or invalid orders before a roll, and charge nothing on failure",async()=>{
  const {a,p,order,find,balance}=await setup();
  await assert.rejects(order(hub,observer),/must own/);
  await assert.rejects(order({...hub,corner:"elsewhere"}),/wheel position/);
  await assert.rejects(order({...carrier,size:6}),/third/);
  await assert.rejects(order({...pods,quoted:1}),/price changed/);
  a.system.service.funds=1;
  await assert.rejects(order(pods),/requires \$1144/);
  assert.equal(a.system.service.log.length,0);
  a.system.service.funds=10000;p.system.mechanic=1;
  assert.match(await order(hub),/failed/);
  assert.equal(find("wheelHub").length,0);
  assert.ok(a.system.service.minutes>0);
  assert.equal(balance(),10000);
});

test("a cancelled write or unreadable item never loses equipment or funds",async()=>{
  const {a,order,balance,find}=await setup({initial:hub});
  a.items.invalidDocumentIds=new Set(["broken"]);
  await assert.rejects(order({...hub,points:0}),/unreadable/);
  assert.equal(find("wheelHub").length,1);
  a.update=async()=>undefined;
  await assert.rejects(order(pods),/not confirmed/);
  assert.equal(find("weaponPod").length,0);
  assert.equal(balance(),10000);
  for(const field of ["guardArmor.max","guardCorner","carrierArmor.front.value"])
    assert.ok(itemUpdateRefusal(find("wheelHub")[0],{["system."+field]:3},owner));
});

test("the owner's fitting controls quote the order before sending it to the GM",async()=>{
  const {a,p}=await setup();
  game.user=owner;
  const quotes=[],requests=[];
  foundry.applications={sheets:{ActorSheetV2:class {},ItemSheetV2:class {}},api:{HandlebarsApplicationMixin:Base=>Base,
    DialogV2:{confirm:async({content})=>{quotes.push(content);return true;}}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet(),actions=BallisticActorSheet.DEFAULT_OPTIONS.actions;
  sheet.document=a;sheet._command=(action,order)=>requests.push({action,order});
  sheet._input=key=>key==="mechanic"?p.id:"basic";
  const panel={querySelector:selector=>({"[data-pod-size]":{value:"1"},"[data-pod-armor]":{value:"2"},
    "[data-hub-points]":{value:"3"},"[data-carrier-size]":{value:"2"}})[selector],querySelectorAll:()=>[]};
  const target={closest:()=>panel,dataset:{corner:"front-left"}};
  for(const job of [hub.job,pods.job,carrier.job])await actions[job].call(sheet,null,target);
  assert.deepEqual(requests.map(({action,order})=>[action,order.job,order.quoted]),[
    ["refitGear",hub.job,33],["refitGear",pods.job,1144],["refitGear",carrier.job,110]]);
  assert.match(quotes[1],/Parts \$1040 plus retrofit charge \$104.*Pay \$1144/);
});

test("a metal hub is ordered at metal's price, and a change between plastic and metal buys a whole new one",async()=>{
  await assert.rejects((await setup()).order({...hub,points:1,metal:true}),/Metal hubs require metal armor/);
  const {order,find,last}=await setup({steel:true});
  await order({...hub,points:1,metal:true});
  const part=find("wheelHub")[0],price=last().cost;
  assert.equal(price,11*metalFactors("plain")[0]);
  assert.deepEqual([part.system.guardArmor,part.system.guardMetal],[{value:0,max:0},{value:1,max:1}]);
  await part.update({"system.guardMetal.value":0,"system.durability.value":0});
  await order({...hub,points:2,metal:true});
  assert.equal(last().cost,price,"only the added point is bought");
  assert.deepEqual(part.system.guardMetal,{value:1,max:2});
  await assert.rejects(order({...hub,points:2,metal:true}),/already set/);
  await assert.rejects(order({...hub,points:3,metal:true}),/40 lb limit/);
  await order(hub);
  assert.equal(last().cost,33);
  assert.deepEqual([part.system.guardArmor,part.system.guardMetal,part.system.durability.value],[{value:3,max:3},{value:0,max:0},1]);
});
