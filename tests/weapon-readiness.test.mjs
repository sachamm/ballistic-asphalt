// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {vehicleWeaponFireBlocker,vehicleWeaponAutomaticBlocker,fireTurnKey} from "../module/rules/weapon-readiness.mjs";
import {weaponAvailabilityContext} from "../module/sheets/weapon-availability.mjs";

const state={id:"enc",active:true,turn:3,phase:2,participants:[]};
const gun=(extra={})=>({id:"gun",type:"weapon",name:"Gun",system:{kind:"projectile",location:"equipment",mount:"front",quantity:1,damage:"1d6",toHit:7,durability:{value:3,max:3},ammunition:{value:10,max:10},magazines:[],selectedMagazine:"",lastFired:"",automatic:false,...extra}});
const component=(kind,extra={})=>({id:kind,type:"component",name:kind,system:{kind,location:"equipment",durability:{value:5},...extra}});
const vehicle=(extra={})=>({speed:30,power:{value:0},design:{body:"midsize"},sidecar:{},turnState:{},...extra});
const blocked=(weapon,{items=[weapon],car=vehicle()}={})=>vehicleWeaponFireBlocker({weapon,items,vehicle:car,state});

test("a ready weapon has no fire blocker and the turn key matches the encounter turn",()=>{
  assert.equal(fireTurnKey(state),"enc:3");
  assert.equal(blocked(gun()),null);
  assert.equal(vehicleWeaponAutomaticBlocker({weapon:gun()}),null);
});

test("each weapon-level refusal states its reason and what would make fire legal",()=>{
  const cases=[
    [gun({personal:true}),/personal loadout/,/Fire personal weapon/],
    [gun({location:"cargo"}),/Install this weapon/,/between encounters/],
    [gun({quantity:2}),/Split grouped weapons/,/own record/],
    [gun({kind:"grenadeLauncher"}),/grenade launcher firing action/,/^$/],
    [gun({onSidecar:true}),/detached sidecar/,/attached sidecar/],
    [gun({automatic:true}),/fires automatically/,/Stop auto/],
    [gun({durability:{value:0,max:3}}),/destroyed/,/Repair or replace/],
    [gun({ammunition:{value:0,max:10}}),/empty/,/loaded magazine/],
    [gun({disposable:true,ammunition:{value:0,max:1}}),/empty/,/Replace the spent launcher/],
    [gun({lastFired:"enc:3"}),/already fired this turn/,/next turn/],
    [gun({rocketPod:true,rockets:6,durability:{value:0,max:6}}),/no live rockets/,/^$/],
  ];
  for(const [weapon,reason,remedy] of cases){
    const result=blocked(weapon);
    assert.ok(result,`${reason} should block`);
    assert.match(result.reason,reason);assert.match(result.remedy,remedy);
  }
});

test("a weapon that fired in an earlier turn or encounter is ready again",()=>{
  assert.equal(blocked(gun({lastFired:"enc:2"})),null);
  assert.equal(blocked(gun({lastFired:"old:3"})),null);
  assert.equal(blocked(gun({onSidecar:true}),{car:vehicle({design:{body:"heavy",sidecar:true},sidecar:{attached:true}})}),null,"attached sidecar weapons fire");
});

test("beam weapons explain missing power units and missing charge",()=>{
  const laser=gun({kind:"laser",energyCost:2});
  assert.match(blocked(laser).reason,/operational installed power unit/);
  assert.match(blocked(laser,{items:[laser,component("plant",{durability:{value:0}})],car:vehicle({power:{value:9}})}).reason,/operational installed power unit/);
  const plant=component("plant");
  const flat=blocked(laser,{items:[laser,plant],car:vehicle({power:{value:1}})});
  assert.match(flat.reason,/empty/);assert.match(flat.remedy,/charge/);
  assert.equal(blocked(laser,{items:[laser,plant],car:vehicle({power:{value:2}})}),null);
});

test("turret weapons explain a missing, broken or concealed mount",()=>{
  const turretGun=gun({mount:"turret"});
  const missing=blocked(turretGun);assert.match(missing.reason,/operational installed mount/);assert.match(missing.remedy,/Repair or install a turret/);
  const concealed=blocked(turretGun,{items:[turretGun,component("turret",{popUp:true,turretRaised:false})]});
  assert.match(concealed.reason,/Raise the pop-up turret/);assert.equal(concealed.remedy,"");
  assert.equal(blocked(turretGun,{items:[turretGun,component("turret",{popUp:true,turretRaised:true})]}),null);
  assert.match(vehicleWeaponAutomaticBlocker({weapon:turretGun}).reason,/A turret cannot use automatic fire/);
  assert.equal(vehicleWeaponAutomaticBlocker({weapon:gun({mount:"turret",automatic:true})}),null,"stopping auto stays available");
});

test("maneuver and crash limits on aimed fire are explained, but dropped weapons are unaffected",()=>{
  const special=blocked(gun(),{car:vehicle({turnState:{specialAimBlocked:true}})});
  assert.match(special.reason,/until the vehicle stops/);assert.match(special.remedy,/stop/);
  assert.equal(blocked(gun(),{car:vehicle({speed:0,turnState:{specialAimBlocked:true}})}),null);
  assert.match(blocked(gun(),{car:vehicle({turnState:{firePenalty:null}})}).reason,/crash prevents aimed fire/);
  assert.equal(blocked(gun({kind:"oil"}),{car:vehicle({turnState:{firePenalty:null,specialAimBlocked:true}})}),null);
});

test("malformed magazine data is reported rather than thrown",()=>{
  const result=blocked(gun({selectedMagazine:"missing"}));
  assert.match(result.reason,/selected magazine is missing/);
});

test("the explanations read records without changing them",()=>{
  const weapon=gun({lastFired:"enc:3"}),items=[weapon],car=vehicle(),before=structuredClone({weapon,car});
  blocked(weapon,{items,car});weaponAvailabilityContext({sheetId:"s",weapon,items,vehicle:car,state});
  assert.deepEqual({weapon,car},before);
});

test("sheet context gives stable, sheet-unique description ids only for unavailable commands",()=>{
  const view=(weapon,sheetId="sheet",current=state)=>weaponAvailabilityContext({sheetId,weapon,items:[weapon],vehicle:vehicle(),state:current});
  assert.deepEqual(view(gun()),{fireUnavailable:"",fireHelpId:"",automaticUnavailable:"",automaticHelpId:""});
  const empty=view(gun({ammunition:{value:0,max:10}}));
  assert.equal(empty.fireUnavailable,"The weapon is empty. Select a loaded magazine, or reload between encounters.");
  assert.equal(empty.fireHelpId,"sheet-fire-unavailable-gun");
  assert.notEqual(view(gun({lastFired:"enc:3"}),"other").fireHelpId,empty.fireHelpId);
  const turret=view(gun({mount:"turret"}));
  assert.equal(turret.automaticHelpId,"sheet-automatic-unavailable-gun");assert.match(turret.automaticUnavailable,/A turret cannot use automatic fire/);
  assert.equal(view(gun({ammunition:{value:0,max:10}}),"sheet",{...state,active:false}).fireUnavailable,"","no commands between encounters");
  assert.equal(weaponAvailabilityContext({sheetId:"s",weapon:component("turret"),items:[],vehicle:vehicle(),state}).fireUnavailable,"");
});

test("the record sheet links each unavailable weapon command to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/<p id="\{\{fireHelpId\}\}"[^>]*>Fire weapon unavailable now: \{\{fireUnavailable\}\}<\/p>/);
  assert.match(template,/data-action="fire" data-single="true"[^>]*\{\{#if fireUnavailable\}\} aria-describedby="\{\{fireHelpId\}\}"\{\{\/if\}\}>Fire weapon<\/button>/);
  assert.match(template,/<p id="\{\{automaticHelpId\}\}"[^>]*>Start auto unavailable: \{\{automaticUnavailable\}\}<\/p>/);
  assert.match(template,/data-action="automatic"[^>]*\{\{#if automaticUnavailable\}\} aria-describedby="\{\{automaticHelpId\}\}"\{\{\/if\}\}>/);
  assert.doesNotMatch(template,/\{\{\{(fire|automatic)Unavailable\}\}\}/,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/weaponAvailabilityContext\(\{sheetId:this\.id,weapon:item,items:document\.items\.contents,vehicle:document\.system,state\}\)/);
});

test("the fire service and the explanations share one turn key",()=>{
  const service=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  assert.match(service,/const turnKey = fireTurnKey;/);
});

test("every service-owned refusal the sheet explains is still raised by the fire and auto commands",()=>{
  const service=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  const start=service.indexOf("function aimShot("),end=service.indexOf("async function rollShot(");
  assert.ok(start>=0&&end>start,"aimShot is located");
  const fire=service.slice(start,end);
  for(const reason of ["Fire hand weapons from their character's personal loadout.","Install this weapon before firing it.","Split grouped weapons into individual records before firing them.","Use the grenade launcher firing action to launch mixed grenade rounds.","A detached sidecar's weapons cannot fire.","This weapon fires automatically at its scheduled time.","This pod has no live rockets; replace it.","This maneuver prevents aimed fire until the vehicle stops.","The crash prevents aimed fire this turn."])
    assert.ok(fire.includes(reason),`aimShot no longer raises: ${reason}`);
  for(const call of ["requireWeaponPower(actor,data)","requireWeaponMount(actor.items.contents,data,actor.system,state)","spendShot("])assert.ok(fire.includes(call),call);
  // The beam power refusal is shared: the service raises the text the rules module holds (#28).
  assert.ok(service.includes("throw new Error(beamPowerRefusal(actor.items.contents)[0])"));
  assert.ok(readFileSync(new URL("../module/rules/equipment.mjs",import.meta.url),"utf8").includes("Laser fire requires an operational installed power unit."));
  assert.ok(service.includes('throw new Error("A turret cannot use automatic fire.")'));
});
