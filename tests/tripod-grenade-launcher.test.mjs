// SPDX-License-Identifier: GPL-3.0-only
// A vehicle's grenade launcher on a tripod (Classic p. 46, issue #15): added empty, loaded in firing order, reloaded
// from its own magazine and fired through the grenade flight, under the tripod's rules.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eligibleTripodPresets,tripodWeapon,tripodMagazine,TRIPOD_LAUNCHER_FIRE} from "../module/rules/personal-tripods.mjs";
import {personalLauncherSummary,planTripodLauncherReload,vehicleLauncherModifiers} from "../module/rules/personal-grenade-launcher.mjs";
import {personalLoadedPrice} from "../module/rules/personal-equipment.mjs";
import {tripodFireBlocker} from "../module/rules/personal-readiness.mjs";
import {tripodPurchaseContext} from "../module/sheets/tripod-controls.mjs";
import {grenadeSource} from "../module/services/fight-record.mjs";
import {actorFunds} from "../module/services/funds.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");

const LOAD=["smoke","paint:impact","inert"];
async function gunner({funds=5000,deployed=true,rounds=LOAD,start=true}={}) {
  const p=driver("Tripod grenadier");p.system.campaign={funds,log:[]};p.system.pedestrian={pace:"stationary"};game.actors.push(p);const counter=token(p,400,400,0);canvas.scene=scene;
  await command("setupTripod",p,{preset:"grenadeLauncher"});const item=p.items.at(-1);
  if(rounds.length)await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds});
  if(deployed)await command("changeTripod",p,{itemId:item.id,mode:"laidDown"});
  if(start)await command("start");
  return {p,item,counter};
}
const fire=(p,item,extra={})=>command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:4,y:1,...extra});

test("the grenade launcher can go on a tripod; dropped weapons still cannot",()=>{
  const eligible=eligibleTripodPresets();
  assert.ok(eligible.includes("grenadeLauncher"));
  for(const key of ["mine","spikes","oil","smoke","paint"])assert.ok(!eligible.includes(key),key);
  const item=tripodWeapon("grenadeLauncher");
  assert.equal(personalLoadedPrice(item),1100,"ten percent more than the launcher, with no grenades");
  assert.deepEqual(item.system.ammunition,{value:0,max:10});assert.deepEqual(item.system.grenadeRounds,[]);assert.equal(item.system.ge,5);
  const magazine=tripodMagazine("grenadeLauncher");
  assert.equal(magazine.system.cost,50);assert.equal(magazine.system.weight,15);assert.deepEqual(magazine.system.ammunition,{value:0,max:10});assert.deepEqual(magazine.system.grenadeRounds,[]);
  assert.match(tripodPurchaseContext().tripodPresets.find(entry=>entry.value==="grenadeLauncher").label,/\$1100 · grenades bought separately/);
});

test("aboard, a tripod launcher takes neither the moving nor the airborne penalty of a hand weapon",()=>{
  assert.deepEqual(vehicleLauncherModifiers({speed:30,role:"tripodGunner",maneuver:2,firePenalty:-3,airborne:-2,tripod:true}),{maneuver:-2,crash:-3});
});

test("the launcher and its magazine are loaded in firing order, and paid grenades are charged by type",async()=>{
  const {p,item}=await gunner({funds:500,rounds:["inert"],start:false});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:Array(11).fill("smoke")}),/at most 10/);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke","thermal:impact"],paid:true});
  assert.deepEqual(item.system.grenadeRounds,["inert","smoke","thermal:impact"]);assert.equal(item.system.ammunition.value,3);assert.equal(actorFunds(p),500-20-150);
  await command("buyTripodMagazine",p,{itemId:item.id});const magazine=p.items.at(-1);assert.equal(actorFunds(p),330-50);
  await command("loadPersonalGrenadeLauncher",p,{itemId:magazine.id,rounds:["paint"],paid:true});
  assert.equal(magazine.system.cost,70);assert.equal(magazine.system.weight,19);assert.equal(actorFunds(p),260);
  assert.match(personalLauncherSummary(magazine.system),/1 \/ 10 rounds; fires in order: paint/);
});

test("on foot it fires the next grenade from its deployed tripod with Gunner skill, past a hand weapon's range",async()=>{
  const {p,item}=await gunner();p.system.gunnery=2;p.system.campaign.skills=[{key:"handgunner",level:5}];
  await assert.rejects(command("fireTripod",p,{itemId:item.id}),error=>error.message===TRIPOD_LAUNCHER_FIRE);
  assert.equal(tripodFireBlocker({person:p,weapon:item,items:p.items,state:saved,actors:game.actors}).reason,TRIPOD_LAUNCHER_FIRE);
  assert.match(await fire(p,item,{y:30}),/launched smoke grenade \(to hit 7/);
  const [grenade]=saved.grenades;assert.equal(grenade.type,"smoke");assert.equal(grenade.required,7);assert.equal(grenade.modifiers.range,-6);assert.equal(grenade.modifiers.skill,2,"Gunner, not Handgunner");
  assert.deepEqual(grenadeSource(grenade),{vehicle:null,person:p.uuid,skill:"gunnery",hand:true},"credited to Gunner when it goes off");assert.equal(grenadeSource({...grenade,tripod:undefined}).skill,"handgunner");
  assert.deepEqual(item.system.grenadeRounds,["paint:impact","inert"]);assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  await assert.rejects(fire(p,item),/firing action/);
  await phases(5);assert.ok(saved.grenadeHistory.some(entry=>entry.id===grenade.id)||saved.grenades[0].status!=="flying","the shot lands through the grenade flight");
});

test("it must be deployed and in reach",async()=>{
  const {p,item,counter}=await gunner({deployed:false});
  await assert.rejects(fire(p,item),/Deploy the tripod weapon before firing/);
  await command("changeTripod",p,{itemId:item.id,mode:"laidDown"});await phases(5);
  counter.x+=200;await assert.rejects(fire(p,item),/Stand beside the deployed tripod weapon/);
  assert.equal(item.system.ammunition.value,3);assert.equal(saved.grenades?.length??0,0);
});

test("aboard, only a tripod gunner fires it, through a chosen side",async()=>{
  const p=driver("Aboard grenadier"),wheel=driver("Wheel"),a=vehicle("Carrier",wheel);a.system.crew.push({actorId:p.id,role:"passenger"});
  for(const person of [p,wheel]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  game.actors.push(p,wheel,a);token(a,400,400,0);canvas.scene=scene;
  await command("setupTripod",p,{preset:"grenadeLauncher"});const item=p.items.at(-1);await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:LOAD});await command("start");
  await assert.rejects(fire(p,item,{x:0.25,y:4.5}),/dedicated three-space tripod gunner/);
  a.system.crew.find(member=>member.actorId===p.id).role="tripodGunner";
  await assert.rejects(fire(p,item,{x:0.25,y:4.5,firingSide:"right"}),/side arc/);
  await fire(p,item,{x:0.25,y:4.5,firingSide:"left"});
  assert.equal(saved.grenades[0].vehicle,a.uuid);assert.ok(!("vehicle" in saved.grenades[0].modifiers));
  assert.deepEqual(grenadeSource(saved.grenades[0]),{vehicle:a.uuid,person:p.uuid,skill:"gunnery",hand:false},"a gunner's shot, not a hand weapon's");
});

test("a reload moves grenades in firing order in one update and uses the firing action",async()=>{
  const {p,item}=await gunner({rounds:Array(8).fill("smoke"),start:false});
  await command("setupTripodMagazine",p,{itemId:item.id});const magazine=p.items.at(-1);
  await assert.rejects(command("reloadTripod",p,{itemId:item.id,magazineId:magazine.id}),/empty/);
  await command("loadPersonalGrenadeLauncher",p,{itemId:magazine.id,rounds:["thermal","inert","flash"]});await command("start");
  await command("reloadTripod",p,{itemId:item.id,magazineId:magazine.id});
  assert.deepEqual(item.system.grenadeRounds,[...Array(8).fill("smoke"),"thermal","inert"]);assert.equal(item.system.ammunition.value,10);
  assert.deepEqual(magazine.system.grenadeRounds,["flash"]);assert.equal(magazine.system.ammunition.value,1);assert.equal(magazine.system.cost,200);assert.equal(magazine.system.weight,19);
  assert.equal(p.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.throws(()=>planTripodLauncherReload({...item.system,grenadeRounds:[]},magazine.system),/exact grenade load order/);
});

test("the sheet offers the launcher's own controls and explains a refusal",async()=>{
  const {p,item}=await gunner({deployed:false});
  const row=personalEquipmentRows(p,{id:"s"}).find(entry=>entry.id===item.id);
  assert.equal(row.tripodLauncher,true);assert.equal(row.launcherLoad,true);assert.equal(row.launcher,false);assert.equal(row.weapon,false);assert.equal(row.launcherFireable,true);assert.equal(row.launcherRange,1000);
  assert.equal(row.launcherFireUnavailable,"Deploy the tripod weapon before firing.");assert.equal(row.tripodFireUnavailable,"");
  await command("end");await command("changeTripod",p,{itemId:item.id,mode:"laidDown"});await command("setupTripodMagazine",p,{itemId:item.id});const magazine=p.items.at(-1);
  const spare=personalEquipmentRows(p,{id:"s"}).find(entry=>entry.id===magazine.id);
  assert.equal(spare.launcherLoad,true);assert.equal(spare.launcherNoun,"magazine");assert.equal(spare.launcherFireable,false);assert.equal(spare.launcherPurchasable,true);assert.equal(spare.launcherCapacity,10);assert.match(spare.launcherLoadLabel,/Tripod magazine/);
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#unless tripodLauncher\}\}\{\{#if tripodFireUnavailable\}\}/);
});

test("the hand launcher's clips, reload and refill do not reach a tripod launcher",async()=>{
  const {p,item}=await gunner({start:false});await command("setupPersonal",p,{preset:"grenadeLauncher"});const hand=p.items.at(-1);
  await command("setupPersonalClip",p,{itemId:hand.id,rounds:Array(5).fill("smoke")});const clip=p.items.at(-1);
  await assert.rejects(command("setupPersonalClip",p,{itemId:item.id,rounds:Array(5).fill("smoke")}),/tripod magazine buttons/);
  await assert.rejects(command("refillPersonal",p,{itemId:item.id}),/grenade by grenade/);
  await assert.rejects(command("reloadTripod",p,{itemId:item.id,magazineId:clip.id}),/external tripod magazine/);
  await command("start");await assert.rejects(command("reloadPersonal",p,{itemId:item.id,clipId:clip.id}),/Use Reload tripod weapon/);
  assert.deepEqual(item.system.grenadeRounds,LOAD);
});
