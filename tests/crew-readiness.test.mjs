// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {concealedTurretBlocker,guardPairBlocker} from "../module/rules/crew-readiness.mjs";
import {turretAvailabilityContext,guardPairAvailabilityContext,crewMechanismHelp} from "../module/sheets/crew-availability.mjs";
import {resetGameplay,driver,vehicle,token,command,retractableGuards,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function turretFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  await command("preset",car,{preset:"popup1"});const turret=car.items.at(-1);await command("build",car);await command("start");
  return {pilot,car,turret};
}
async function guardFixture() {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);token(car,0,400,0);
  const {guards,actuator}=await retractableGuards(car);await command("build",car);await command("start");
  return {pilot,car,guards,actuator};
}
const turretInput=(f,raised)=>({turret:f.turret,raised,vehicle:f.car.system});
const guardInput=(f,raised)=>({actuator:f.actuator,raised,items:f.car.items.contents,vehicle:f.car.system});
// The explanation's reason must be the service's own refusal for the same
// state, and a refused command must not spend the crew member's action.
async function sameRefusal(explained,run,f,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
  assert.equal(f.pilot.system.lastFired,"",`${label}: the crew action is not spent`);
}
const deployTurret=(f,raised)=>()=>command("deployTurret",f.car,{itemId:f.turret.id,person:f.pilot.id,raised});
const deployPair=(f,raised)=>()=>command("deployGuardPair",f.car,{itemId:f.actuator.id,person:f.pilot.id,raised});

test("a concealed turret explains only the position it already holds, and raising succeeds",async()=>{
  const f=await turretFixture();
  assert.equal(concealedTurretBlocker(turretInput(f,true)),null);
  const conceal=concealedTurretBlocker(turretInput(f,false));
  assert.match(conceal.remedy,/Choose Raise turret/);
  await sameRefusal(conceal,deployTurret(f,false),f,"already concealed");
  await command("deployTurret",f.car,{itemId:f.turret.id,person:f.pilot.id,raised:true});
  assert.equal(f.pilot.system.lastFired,`${saved.id}:${saved.turn}`);
});

const turretCases=[
  ["raised turret asked to raise",f=>{f.turret.system.turretRaised=true;},true,/Choose Conceal turret/],
  ["disabled mechanism",f=>{f.turret.system.durability.value=0;},true,/Repair the turret/],
  ["turret already moving",f=>{f.turret.system.turretOperation={encounter:saved.id,at:99,raised:true};},true,/five phases/],
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},true,/^$/],
];
for(const [label,prepare,raised,remedy] of turretCases)test(`Raise/Conceal turret explains the service refusal: ${label}`,async()=>{
  const f=await turretFixture();prepare(f);
  const explained=concealedTurretBlocker(turretInput(f,raised));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,deployTurret(f,raised),f,label);
});

test("a raised wheelguard pair explains only the position it already holds, and retracting succeeds",async()=>{
  const f=await guardFixture();
  assert.equal(guardPairBlocker(guardInput(f,false)),null);
  const raise=guardPairBlocker(guardInput(f,true));
  assert.match(raise.remedy,/Choose Retract wheel guards/);
  await sameRefusal(raise,deployPair(f,true),f,"already raised");
  await command("deployGuardPair",f.car,{itemId:f.actuator.id,person:f.pilot.id,raised:false});
  assert.equal(f.pilot.system.lastFired,`${saved.id}:${saved.turn}`);
});

const guardCases=[
  ["retracted pair asked to retract",f=>{for(const guard of f.guards)guard.system.guardRaised=false;},false,/Choose Raise wheel guards/],
  ["disabled actuators",f=>{f.actuator.system.durability.value=0;},false,/Repair the actuators/],
  ["actuators disabled before a destroyed guard is reported",f=>{f.actuator.system.durability.value=0;f.guards[0].system.durability.value=0;},false,/Repair the actuators/],
  ["destroyed wheel guard",f=>{f.guards[0].system.durability.value=0;},false,/between encounters/],
  ["pair already moving",f=>{f.actuator.system.guardOperation={encounter:saved.id,at:99,raised:false};},false,/five phases/],
  ["guard moved off its axle",f=>{f.guards[1].system.guardCorner="rear-right";},false,/Choose this pair's wheel guards again/],
  ["guard removed to cargo",f=>{f.guards[0].system.location="cargo";},false,/Choose this pair's wheel guards again/],
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},false,/^$/],
];
for(const [label,prepare,raised,remedy] of guardCases)test(`Raise/Retract wheel guards explains the service refusal: ${label}`,async()=>{
  const f=await guardFixture();prepare(f);
  const explained=guardPairBlocker(guardInput(f,raised));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,deployPair(f,raised),f,label);
});

test("the sheet context names each refused button with a unique help id, only in this vehicle's encounter",async()=>{
  const f=await turretFixture();
  const view=(sheetId="sheet",state=saved)=>turretAvailabilityContext({sheetId,turret:f.turret,vehicle:f.car.system,vehicleUuid:f.car.uuid,state});
  assert.deepEqual(view(),{raiseUnavailable:"",raiseHelpId:"",concealUnavailable:"The turret is already in that position. Choose Raise turret to expose it.",concealHelpId:`sheet-turret-conceal-unavailable-${f.turret.id}`});
  assert.notEqual(view("other").concealHelpId,view().concealHelpId,"ids are unique per open sheet");
  f.turret.system.durability.value=0;
  const disabled=view();
  assert.equal(disabled.raiseUnavailable,"The turret mechanism is disabled. Repair the turret between encounters.");
  assert.notEqual(disabled.raiseHelpId,disabled.concealHelpId);
  assert.equal(view("sheet",{...saved,active:false}).raiseUnavailable,"","no commands between encounters");
  assert.equal(view("sheet",{...saved,participants:[]}).raiseUnavailable,"","not in this encounter");
  f.turret.system.durability=undefined;
  assert.deepEqual(view(),{raiseUnavailable:"",raiseHelpId:"",concealUnavailable:"",concealHelpId:""},"malformed records are left to the service");
});

test("the wheelguard pair context uses raise and retract keys",async()=>{
  const f=await guardFixture();
  const context=guardPairAvailabilityContext({sheetId:"sheet",actuator:f.actuator,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved});
  assert.deepEqual(context,{raiseUnavailable:"This pair is already in that position. Choose Retract wheel guards to lower it.",raiseHelpId:`sheet-guard-pair-raise-unavailable-${f.actuator.id}`,retractUnavailable:"",retractHelpId:""});
  f.car.system.design=undefined;
  assert.deepEqual(guardPairAvailabilityContext({sheetId:"sheet",actuator:f.actuator,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved}),{raiseUnavailable:"",raiseHelpId:"",retractUnavailable:"",retractHelpId:""},"an unreadable design is left to the service");
});

test("the sheet's help map covers every listed turret and wheelguard pair row",async()=>{
  const f=await guardFixture();
  await command("end");await command("preset",f.car,{preset:"popup1"});const turret=f.car.items.at(-1);await command("start");
  await f.car.createEmbeddedDocuments("Item",[{name:"Spare turret",type:"component",system:{kind:"turret",popUp:true,location:"cargo",durability:{value:1,max:1}}}]);
  const help=crewMechanismHelp({sheetId:"sheet",items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved});
  assert.deepEqual(Object.keys(help).sort(),[f.actuator.id,turret.id].sort(),"cargo items are not listed");
  assert.match(help[turret.id].concealUnavailable,/already in that position/);
  assert.match(help[f.actuator.id].raiseUnavailable,/already in that position/);
});

test("the record sheet links each unavailable crew mechanism command to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const open=String.raw`\{\{#with \(lookup \.\./crewMechanismHelp id\) as \|help\|\}\}`;
  for(const [key,label] of [["raise","Raise turret"],["conceal","Conceal turret"],["raise","Raise wheel guards"],["retract","Retract wheel guards"]]) {
    assert.match(template,new RegExp(`<p id="\\{\\{help\\.${key}HelpId\\}\\}"[^>]*>${label} unavailable now: \\{\\{help\\.${key}Unavailable\\}\\}</p>`),label);
    assert.match(template,new RegExp(`${open}\\{\\{#if help\\.${key}Unavailable\\}\\} aria-describedby="\\{\\{help\\.${key}HelpId\\}\\}"\\{\\{/if\\}\\}\\{\\{/with\\}\\}>${label}</button>`),label);
  }
  assert.doesNotMatch(template,/\{\{\{help\./,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/crewMechanismHelp:vehicle\?crewMechanismHelp\(\{sheetId:this\.id,items:document\.items\.contents,vehicle:document\.system,vehicleUuid:document\.uuid,state\}\):\{\}/);
});

test("every service-owned refusal the sheet explains is still raised by the mechanism commands",()=>{
  const turrets=readFileSync(new URL("../module/services/turrets.mjs",import.meta.url),"utf8");
  for(const reason of ["Choose an installed concealed turret.","The turret mechanism is disabled.","This turret is already moving.","The turret is already in that position."])assert.ok(turrets.includes(reason),reason);
  const guards=readFileSync(new URL("../module/services/wheelguards.mjs",import.meta.url),"utf8");
  for(const reason of ["Choose an installed pair of retractable wheel guards.","The retractable wheel guards are disabled.","Replace the destroyed wheel guard before operating this pair.","This pair is already moving.","This pair is already in that position."])assert.ok(guards.includes(reason),reason);
  assert.ok(guards.includes("wheelguardPair(actor.items.contents,item.system.guardMembers,actor.system.design)"));
});
