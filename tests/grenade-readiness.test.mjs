// SPDX-License-Identifier: GPL-3.0-only
// The character sheet's explanations for grenade controls (#36) are the
// grenade services' own refusals for the same saved state.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {grenadeRowHelp} from "../module/sheets/grenade-availability.mjs";
import {saved,scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");
const row=(person,item)=>personalEquipmentRows(person,{id:"sheet",state:saved,actors:game.actors}).find(entry=>entry.id===item.id);

const help=(person,item)=>grenadeRowHelp({sheetId:"sheet",person,item,state:saved,actors:game.actors});
async function sameRefusal(text,run,label) {
  assert.ok(text,`${label}: explained`);
  await assert.rejects(run(),error=>{assert.equal(error.message,text,label);return true;});
}
async function thrower(preset="smokeGrenade") {
  const p=driver("Thrower");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const item=p.items.at(-1);await command("start");
  return {p,item,throwIt:()=>command("throwGrenade",p,{itemId:item.id,x:0.25,y:2.5}),setTimer:()=>command("setGrenadeTimer",p,{itemId:item.id,delay:3})};
}
async function seatedCrew() {
  const d=driver("Wheelman"),g=driver("Gunner"),a=vehicle("Timer car",d);a.system.crew.push({actorId:g.id,role:"gunner"});
  for(const person of [d,g]){person.system.onFoot=false;person.system.seatedVehicle=a.uuid;}
  game.actors.push(d,g,a);token(a,400,400,0);canvas.scene=scene;
  await command("setupPersonal",g,{preset:"smokeGrenade"});const item=g.items.at(-1);
  await command("setupPersonal",d,{preset:"smokeGrenade"});const driverItem=d.items.at(-1);await command("start");
  const throwFor=(person,grenade)=>()=>command("throwGrenade",person,{itemId:grenade.id,x:2.25,y:4.5,firingSide:"left"});
  const timerFor=(person,grenade)=>()=>command("setGrenadeTimer",person,{itemId:grenade.id,delay:3});
  return {d,g,a,item,driverItem,throwFor,timerFor};
}
async function grenadier(rounds=["smoke:impact"]) {
  const p=driver("Launcher grenadier");p.system.campaign={funds:0,log:[]};p.system.pedestrian={pace:"stationary"};
  game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"grenadeLauncher"});const item=p.items.at(-1);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds});await command("start");
  return {p,item,fire:()=>command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5})};
}

test("ready grenade and launcher controls get no explanations, and the commands go through",async()=>{
  let f=await thrower();
  assert.deepEqual([help(f.p,f.item).throwUnavailable,help(f.p,f.item).timerUnavailable],["",""]);
  assert.equal(help(f.p,f.item).throwHelpId,`sheet-grenade-throw-unavailable-${f.item.id}`);
  await f.setTimer();
  resetGameplay();f=await thrower();await f.throwIt();
  resetGameplay();const s=await seatedCrew();
  assert.deepEqual([help(s.g,s.item).throwUnavailable,help(s.g,s.item).timerUnavailable],["",""]);
  await s.throwFor(s.g,s.item)();
  resetGameplay();const l=await grenadier();
  assert.equal(help(l.p,l.item).launcherFireUnavailable,"");await l.fire();
});

for(const [label,set,controls] of [
  ["carrying an obstacle",f=>{f.p.system.carriedObstacle={id:"crate",name:"Crate"};},["throw","timer"]],
  ["firing action spent",f=>{f.p.system.lastFired=`${saved.id}:${saved.turn}`;},["throw","timer"]],
  ["sprinting",f=>{f.p.system.pedestrian.pace="sprint";},["throw","timer"]],
  ["stunned",f=>{f.p.system.personalEffects={...f.p.system.personalEffects,stunned:5};},["throw","timer"]],
  ["expended grenade",f=>{f.item.system.charges.value=0;},["throw","timer"]]
])test(`on foot, ${label} is explained with the service's refusal`,async()=>{
  for(const control of controls) {
    resetGameplay();const f=await thrower();set(f);
    const view=help(f.p,f.item);
    await sameRefusal(control==="throw"?view.throwUnavailable:view.timerUnavailable,control==="throw"?f.throwIt:f.setTimer,`${label}: ${control}`);
  }
});

test("seated, the driver's timer, a missing vehicle record and a crash's aimed-fire stop are explained",async()=>{
  let s=await seatedCrew();
  assert.equal(help(s.d,s.driverItem).timerUnavailable,"A driver cannot set a grenade timer during combat; set it between encounters.");
  await sameRefusal(help(s.d,s.driverItem).timerUnavailable,s.timerFor(s.d,s.driverItem),"driver timer");
  assert.equal(help(s.d,s.driverItem).throwUnavailable,"","the driver may throw");
  resetGameplay();s=await seatedCrew();s.a.system.turnState.firePenalty=null;
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"crash");
  assert.equal(help(s.g,s.item).timerUnavailable,"","a crash doesn't stop setting a timer");
  resetGameplay();s=await seatedCrew();s.a.system.crew=s.a.system.crew.filter(member=>member.actorId!==s.g.id);s.g.system.seatedVehicle="";
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"no vehicle: throw");
  await sameRefusal(help(s.g,s.item).timerUnavailable,s.timerFor(s.g,s.item),"no vehicle: timer");
  assert.match(help(s.g,s.item).timerUnavailable,/before setting a grenade timer in it/);
});

test("the launcher explains a seated character, a launcher already fired, a spent action and a destroyed launcher",async()=>{
  for(const [label,set] of [
    ["seated",l=>{l.p.system.onFoot=false;}],
    ["launcher fired",l=>{l.item.system.lastFired=`${saved.id}:${saved.turn}`;}],
    ["firing action spent",l=>{l.p.system.lastFired=`${saved.id}:${saved.turn}`;}],
    ["destroyed",l=>{l.item.system.durability.value=0;}],
    ["carrying an obstacle",l=>{l.p.system.carriedObstacle={id:"crate",name:"Crate"};}]
  ]) {
    resetGameplay();const l=await grenadier();set(l);
    await sameRefusal(help(l.p,l.item).launcherFireUnavailable,l.fire,label);
  }
});

test("outside an encounter nothing is explained, and other items get no grenade text",async()=>{
  const p=driver("Idle");game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);
  assert.deepEqual([help(p,item).throwUnavailable,help(p,item).timerUnavailable,help(p,item).launcherFireUnavailable],["","",""]);
  await command("setupPersonal",p,{preset:"heavyPistol"});await command("start");
  const pistol=p.items.at(-1);
  assert.deepEqual([help(p,pistol).throwUnavailable,help(p,pistol).launcherFireUnavailable],["",""]);
});

test("the template describes each grenade control by its explanation and escapes it",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [action,text,id,key,label] of [["setGrenadeTimer","timerUnavailable","timerHelpId","timer","Set grenade timer"],["throwGrenade","throwUnavailable","throwHelpId","throw","Throw / place grenade"],["firePersonalGrenadeLauncher","launcherFireUnavailable","launcherFireHelpId","launcher","Fire grenade launcher"]]) {
    assert.match(template,new RegExp(`data-action="${action}"[^>]*\\{\\{#if ${text}\\}\\} aria-describedby="\\{\\{${id}\\}\\}"\\{\\{/if\\}\\}>`));
    assert.ok(template.includes(`<p id="{{${id}}}" class="ba-action-unavailable" data-grenade-unavailable="${key}">${label} unavailable now: {{${text}}}</p>`));
  }
  assert.doesNotMatch(template,/\{\{\{(throw|timer|launcherFire)Unavailable/);
});

test("the sheet's rows explain only the controls they show",async()=>{
  // A shown grenade control with a refusal is explained.
  let f=await thrower();f.p.system.lastFired=`${saved.id}:${saved.turn}`;
  let entry=row(f.p,f.item);
  assert.equal(entry.ready,true);assert.equal(entry.throwUnavailable,"This character has already used this turn's firing action.");
  // An expended grenade's controls are hidden (the row says Unavailable), so nothing is explained.
  resetGameplay();f=await thrower();f.item.system.charges.value=0;
  entry=row(f.p,f.item);
  assert.equal(entry.ready,false);assert.deepEqual([entry.throwUnavailable,entry.timerUnavailable],["",""]);
  // A loaded launcher with the action spent is explained; an empty or destroyed one shows no Fire button and no text.
  resetGameplay();let l=await grenadier();l.p.system.lastFired=`${saved.id}:${saved.turn}`;
  entry=row(l.p,l.item);
  assert.equal(entry.launcherFireable,true);assert.equal(entry.launcherFireUnavailable,"This character has already used this turn's firing action.");
  resetGameplay();l=await grenadier([]);l.p.system.lastFired=`${saved.id}:${saved.turn}`;
  entry=row(l.p,l.item);
  assert.equal(entry.launcherFireable,false);assert.equal(entry.launcherFireUnavailable,"");
  resetGameplay();l=await grenadier();l.item.system.durability.value=0;
  entry=row(l.p,l.item);
  assert.equal(entry.ready,false);assert.equal(entry.launcherFireUnavailable,"");
});

test("a crash restriction saved in an earlier phase is read as the service reads it",async()=>{
  const s=await seatedCrew();
  Object.assign(s.a.system.turnState,{phase:"stale:1:1",firePenalty:null});
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"stale-phase crash");
});

test("seated branches: a destroyed carrier, a maneuver stopping aimed fire, a sidecar passenger and an unsupported payload",async()=>{
  let s=await seatedCrew();s.a.system.destroyed=true;
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"destroyed carrier: throw");
  await sameRefusal(help(s.g,s.item).timerUnavailable,s.timerFor(s.g,s.item),"destroyed carrier: timer");
  resetGameplay();s=await seatedCrew();s.a.system.speed=30;s.a.system.turnState.specialAimBlocked=true;
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"maneuver");
  assert.equal(help(s.g,s.item).timerUnavailable,"");
  resetGameplay();s=await seatedCrew();s.item.system.grenadeType="mystery";
  await sameRefusal(help(s.g,s.item).throwUnavailable,s.throwFor(s.g,s.item),"unsupported payload: throw");
  await sameRefusal(help(s.g,s.item).timerUnavailable,s.timerFor(s.g,s.item),"unsupported payload: timer");
  // A sidecar passenger's seat counts as the occupied vehicle.
  resetGameplay();
  const rider=driver("Rider"),pilot=driver("Pilot"),cycle=vehicle("Cycle",pilot);
  for(const person of [rider,pilot]){person.system.onFoot=false;person.system.seatedVehicle=cycle.uuid;}
  Object.assign(cycle.system,{design:{...cycle.system.design,sidecar:true},sidecar:{attached:true,passengerId:rider.id}});
  game.actors.push(rider,pilot,cycle);token(cycle,400,400,0);canvas.scene=scene;
  await command("setupPersonal",rider,{preset:"smokeGrenade"});const grenade=rider.items.at(-1);await command("start");
  assert.deepEqual([help(rider,grenade).throwUnavailable,help(rider,grenade).timerUnavailable],["",""]);
  assert.match(await command("setGrenadeTimer",rider,{itemId:grenade.id,delay:3}),/setting grenade timer in Cycle/);
});
