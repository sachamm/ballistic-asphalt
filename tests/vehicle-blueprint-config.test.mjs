// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {configurationRows,readConfiguration} from "../module/sheets/view-models/blueprint-config.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {PUBLICATIONS} from "../module/rules/publications.mjs";
const en=JSON.parse(readFileSync(new URL("../lang/en.json",import.meta.url),"utf8"));
const t=key=>{
  const value=key.split(".").reduce((v,k)=>v?.[k],en);
  assert.equal(typeof value,"string",key);return value;
};
const component=(kind,extra={})=>({id:kind,name:kind,type:"component",system:{kind,durability:{value:2,max:2},...extra}});
const gun={...component("projectile",{mount:"front",spaces:1,weight:20}),type:"weapon"};
const publications=new Set(Object.keys(PUBLICATIONS));
const driver={id:"d",type:"driver",name:"Morgan",testUserPermission:()=>true};
function rows({body="midsize",items=[],initialized=false,crew=[{actorId:"d",role:"gunner"}],actors=[],plant="gas100"}={}){
  const actor={system:{design:{body,plant},armor:{front:{value:10,max:10}},crew,initialized},items:{contents:items,filter:f=>items.filter(f),some:f=>items.some(f)}};
  return configurationRows({actor,actors:[driver,...actors],user:{isGM:false},publications,ruleset:"classic-2014",spaces:18,t});
}
test("all body families produce named options with unique keys, with no service or purchase route",()=>{
  for(const body of Object.keys(BODIES)){
    const list=rows({body,items:[gun]});
    assert.equal(new Set(list.map(r=>r.key)).size,list.length,body);
    assert.ok(list.every(r=>r.title&&!/service|purchase|sell|repair/i.test(r.action)));
  }
});
test("configuration maps installed equipment to its command and preserves multi-item choices",()=>{
  const items=["secondDriver","singleComputer","weaponLink","gunnerResponse","computerGunner","safetySeat","ejectionSeat",
    "damageSensor","radarLink","laserWeb","antiTheft","bumperTrigger","atad","guardActuator"].map(k=>component(k));
  items.push(component("turret",{popUp:true,manned:true,turretRaised:false}),component("wheelguard"),{...component("wheelguard"),id:"other"},
    component("weaponPod",{mount:"left"}),gun);
  const list=rows({items}),get=action=>list.find(r=>r.action===action);
  for(const action of ["assignSecondDriver","assignAiming","assignTurretGunner","configureLink","configureGuardPair","configureTurret",
    "configureSeat","configureEjectionSeat","configureAntiTheft","configureLaserWeb","configurePintle","connectRadar","connectAtad",
    "connectBumper","connectGunnerResponse","linkComputerGunner","wireTrigger","podWeapon"])assert.ok(get(action),action);
  const controls=[{dataset:{configField:"members"},value:gun.id,checked:true},{dataset:{configField:"aimedWeaponId"},value:gun.id}];
  const read=()=>readConfiguration(get("configureLink"),{querySelectorAll:()=>controls},t);
  assert.deepEqual(read(),{itemId:"weaponLink",members:[gun.id],aimedWeaponId:gun.id});
  controls[0].value="stale";assert.throws(read,/options/);
  assert.deepEqual(get("configureLaserWeb").payload({side:"front",members:[],"deploy-turret":"lower"}),
    {itemId:"laserWeb",side:"front",members:[],deployments:[{itemId:"turret",raised:false}]});
});
test("stock, combustion, craft, carrier and airfoil jobs use initial-build routes",()=>{
  const list=rows(),get=action=>list.find(r=>r.action===action);
  for(const action of ["fuelTank","beamBattery","boostBottle","configureCarrier"])assert.ok(get(action),action);
  assert.deepEqual(get("configureCarrier").payload({size:"4",front:3}),{size:4,armor:{front:3}});
  const read=(action,values)=>readConfiguration(get(action),{querySelectorAll:()=>Object.entries(values)
    .map(([configField,value])=>({dataset:{configField},value,valueAsNumber:Number(value)}))},t);
  assert.deepEqual(read("addGrenadeBox",{rounds:"6 smoke, 6 paint"}),{paid:false,rounds:["6 smoke","6 paint"]});
  for(const gallons of [-1,0,0.5,NaN,Infinity])assert.throws(()=>read("fuelTank",{tank:"light",gallons}),/options/);
  assert.deepEqual(read("fuelTank",{tank:"light",gallons:4}),{tank:"light",gallons:4});
  assert.ok(!rows({plant:"car3"}).some(r=>r.action==="fuelTank"));
  assert.ok(!rows({initialized:true,items:[gun]}).some(r=>["refitGear","stockDesign","addGrenadeBox","fuelTank","configurePintle"].includes(r.action)));
  const foils=rows({body:"cabOverEngine"}).find(r=>r.key.endsWith("-configureAirfoils"));
  assert.deepEqual(foils.payload({foil0:1,foil1:2,foil2:3,foil3:4}),{job:"configureAirfoils",points:[1,2,3,4]});
  assert.ok(rows({body:"heliSmall"}).some(r=>r.action==="craftFitting"&&r.payload({}).job==="wings"));
  assert.ok(rows({body:"dinghy"}).some(r=>r.action==="craftFitting"&&r.payload({}).job==="torpedo"));
});
test("guidance choices keep the operator paired with a separate owned sender",()=>{
  const sender={id:"car",name:"Sender",type:"vehicle",testUserPermission:()=>true,system:{initialized:true,crew:[{actorId:"d",role:"driver"}]},
    items:{contents:[component("guidanceSender")]}};
  const input={initialized:true,items:[component("guidanceReceiver")],actors:[sender],crew:[]};
  const find=()=>rows(input).find(r=>r.action==="pairGuidance");
  const row=find();
  assert.deepEqual(row.payload({operator:row.fields[0].options[0].value}),{senderId:"car",operatorId:"d"});
  sender.testUserPermission=()=>false;assert.equal(find(),undefined);
});
