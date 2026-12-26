// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {specialContinuationBlocker,crashResolutionBlocker,waiveMovementBlocker} from "../module/rules/maneuver-readiness.mjs";
import {maneuverCommandContext} from "../module/sheets/maneuver-availability.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const input=(car,gm=true)=>({vehicle:car.system,state:saved,gm});
const plant=car=>car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
async function encounterFixture({speed=30}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;await plant(car);
  const counter=token(car,0,400,0);canvas.scene=scene;await command("start");car.system.handling=10;
  return {pilot,car,counter,at:{tokenUuid:counter.uuid}};
}
const thisPhase=(car,extra)=>Object.assign(car.system.turnState,{phase:phaseKey(saved),spent:0,maneuvered:false,maneuver:0},extra);
const dueSkid=()=>({kind:"skid",total:0,notBefore:phaseStamp(saved),distance:0.25,deceleration:0,tireDamage:"0",firePenalty:0,followup:0,travelHeading:0,direction:1,controlled:true});
// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}
// Remedies are rule statements; none may predict a later phase, turn or speed.
const PREDICTION=/phase \d|next turn|next phase|later phase|can reach|mph/;

test("a bootlegger is explained phase by phase with the service's own refusals until it continues",async()=>{
  const f=await encounterFixture();
  await command("move",f.car,{...f.at,kind:"bootlegger",angle:15,distance:1});
  assert.equal(f.car.system.turnState.special.kind,"bootlegger");
  const begun=specialContinuationBlocker(input(f.car));
  assert.equal(begun.remedy,"A special maneuver continues at most once per phase, and not in the phase where it began.");
  await sameRefusal(begun,()=>command("continueSpecial",f.car,f.at),"phase where it began");
  await command("next");assert.equal(saved.phase,2);
  const empty=specialContinuationBlocker(input(f.car));
  assert.equal(empty.remedy,"Each phase's movement comes from the vehicle's current speed on the movement chart.");
  await sameRefusal(empty,()=>command("continueSpecial",f.car,f.at),"no movement this phase");
  await command("next");assert.equal(saved.phase,3);
  assert.equal(specialContinuationBlocker(input(f.car)),null,"phase 3 has movement");
  await command("continueSpecial",f.car,f.at);
  assert.equal(f.car.system.turnState.special,null);
  assert.equal(specialContinuationBlocker(input(f.car)).reason,"No special maneuver is pending.");
});

const specialCases=[
  ["destroyed vehicle",f=>{thisPhase(f.car,{special:{kind:"tStop",notBefore:0}});f.car.system.destroyed=true;},/^$/],
  ["nothing pending",()=>{},/^$/],
  ["pending crash",f=>thisPhase(f.car,{special:{kind:"tStop",notBefore:0},crash:dueSkid()}),/^Use Resolve next crash movement; resolving a crash ends the special maneuver\.$/],
  ["continued this phase",f=>thisPhase(f.car,{special:{kind:"tStop",notBefore:phaseStamp(saved)+1}}),/at most once per phase/],
  ["phase movement used",f=>thisPhase(f.car,{special:{kind:"tStop",notBefore:0},spent:1}),/movement chart/],
];
for(const [label,prepare,remedy] of specialCases)test(`Continue special maneuver explains the service refusal: ${label}`,async()=>{
  const f=await encounterFixture();await prepare(f);
  const explained=specialContinuationBlocker(input(f.car));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,()=>command("continueSpecial",f.car,f.at),label);
});

test("a due crash shows no explanation and resolves; the same phase then explains the once-per-phase crash limit",async()=>{
  const f=await encounterFixture();thisPhase(f.car,{crash:{...dueSkid(),distance:1.5}});
  assert.equal(crashResolutionBlocker(input(f.car)),null);
  await command("crash",f.car,f.at);
  assert.equal(f.car.system.turnState.crash.kind,"skid","a controlled skid continues");
  // The continuing skid is recorded for the next phase, so that check comes first.
  const next=crashResolutionBlocker(input(f.car));
  assert.equal(next.remedy,"Crash movement happens at most once per phase, and only a crash caused by changing speed starts in the phase where it was recorded.");
  await sameRefusal(next,()=>command("crash",f.car,f.at),"continuing skid");
});

const crashCases=[
  ["destroyed vehicle",f=>{thisPhase(f.car,{crash:dueSkid()});f.car.system.destroyed=true;},/^$/],
  ["nothing pending",()=>{},/^$/],
  ["recorded this phase",f=>thisPhase(f.car,{crash:{...dueSkid(),notBefore:phaseStamp(saved)+1}}),/only a crash caused by changing speed starts in the phase/],
  ["already skidded this phase",f=>thisPhase(f.car,{crash:dueSkid(),skidPhase:phaseKey(saved)}),/^This vehicle has already skidded this phase\.$/],
  ["phase movement used",f=>thisPhase(f.car,{crash:dueSkid(),spent:1}),/movement chart/],
  ["no movement this phase",f=>{f.car.system.speed=0;thisPhase(f.car,{crash:{kind:"roll",notBefore:0,total:9,direction:1,travelHeading:0,deceleration:20,firePenalty:null}});},/movement chart/],
];
for(const [label,prepare,remedy] of crashCases)test(`Resolve next crash movement explains the service refusal: ${label}`,async()=>{
  const f=await encounterFixture();await prepare(f);
  const explained=crashResolutionBlocker(input(f.car));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,()=>command("crash",f.car,f.at),label);
});

test("a legacy vault is explained by the same checks before its early dispatch",async()=>{
  const f=await encounterFixture();thisPhase(f.car,{crash:{kind:"vault",notBefore:phaseStamp(saved)+1,total:12,direction:1,travelHeading:0,remaining:3}});
  await sameRefusal(crashResolutionBlocker(input(f.car)),()=>command("crash",f.car,f.at),"vault not due");
  Object.assign(f.car.system.turnState.crash,{notBefore:0});f.car.system.turnState.spent=1;
  const spent=crashResolutionBlocker(input(f.car));assert.match(spent.remedy,/movement chart/);
  await sameRefusal(spent,()=>command("crash",f.car,f.at),"due vault, phase movement used");
});

test("Waive remaining movement is explained only when the service refuses it",async()=>{
  const f=await encounterFixture();
  assert.equal(waiveMovementBlocker(input(f.car)),null);
  await command("skipMovement",f.car);
  assert.equal(waiveMovementBlocker(input(f.car)),null,"waiving again is accepted");await command("skipMovement",f.car);
  const player=waiveMovementBlocker(input(f.car,false));
  await sameRefusal(player,()=>execute({action:"skipMovement",actorUuid:f.car.uuid,payload:{phase:phaseKey(saved)}},owner),"non-GM owner");
  f.car.system.destroyed=true;
  await sameRefusal(waiveMovementBlocker(input(f.car)),()=>command("skipMovement",f.car),"destroyed");
  await sameRefusal(waiveMovementBlocker(input(f.car,false)),()=>execute({action:"skipMovement",actorUuid:f.car.uuid,payload:{phase:phaseKey(saved)}},owner),"destroyed, non-GM");
});

test("scene counters, contacts and movement order are left to the service and never predicted",async()=>{
  const f=await encounterFixture(),p=driver("Other pilot"),other=vehicle("Other car",p);game.actors.push(p,other);other.system.speed=40;saved.participants.push(other.uuid);token(other,800,800,0);
  thisPhase(f.car,{special:{kind:"tStop",notBefore:0,angle:-15,lost:0}});
  assert.equal(specialContinuationBlocker(input(f.car)),null);
  await assert.rejects(command("continueSpecial",f.car,f.at),/movement to resolve first/);
});

test("no remedy predicts a later phase, turn or speed",async()=>{
  const states=[...specialCases,...crashCases].map(([,prepare])=>prepare);
  for(const prepare of states){
    resetGameplay();const f=await encounterFixture();await prepare(f);
    const view=maneuverCommandContext({sheetId:"s",vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved,gm:true});
    for(const explained of [specialContinuationBlocker(input(f.car)),crashResolutionBlocker(input(f.car)),waiveMovementBlocker(input(f.car))])if(explained)assert.doesNotMatch(explained.remedy,PREDICTION,explained.remedy);
    for(const {unavailable} of Object.values(view))assert.equal(typeof unavailable,"string");
  }
});

test("the explanations read records without changing them",async()=>{
  const f=await encounterFixture();thisPhase(f.car,{special:{kind:"tStop",notBefore:phaseStamp(saved)+1},crash:dueSkid(),skidPhase:phaseKey(saved)});
  const before=structuredClone({car:f.car.system,state:saved});
  maneuverCommandContext({sheetId:"s",vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved,gm:true});
  for(const explain of [specialContinuationBlocker,crashResolutionBlocker,waiveMovementBlocker])explain(input(f.car));
  assert.deepEqual({car:f.car.system,state:saved},before);
});

test("sheet context gives sheet-unique description ids only for unavailable controls",async()=>{
  const f=await encounterFixture(),view=(sheetId="sheet",state=saved,gm=true)=>maneuverCommandContext({sheetId,vehicle:f.car.system,vehicleUuid:f.car.uuid,state,gm});
  const blank={unavailable:"",helpId:""},empty={continueSpecial:blank,crash:blank,waive:blank};
  thisPhase(f.car,{special:{kind:"tStop",notBefore:0},crash:dueSkid()});
  const pending=view();
  assert.deepEqual(pending.crash,blank,"a due crash needs no explanation");assert.deepEqual(pending.waive,blank);
  assert.equal(pending.continueSpecial.unavailable,"Resolve the pending crash instead. Use Resolve next crash movement; resolving a crash ends the special maneuver.");
  assert.equal(pending.continueSpecial.helpId,"sheet-continueSpecial-unavailable");assert.notEqual(view("other").continueSpecial.helpId,pending.continueSpecial.helpId);
  f.car.system.turnState.skidPhase=phaseKey(saved);
  assert.deepEqual(view().crash,{unavailable:"A vehicle may skid only once per phase. This vehicle has already skidded this phase.",helpId:"sheet-crash-unavailable"});
  assert.deepEqual(view("sheet",saved,false).waive,{unavailable:"Only the GM can perform this action.",helpId:"sheet-waive-unavailable"});
  f.car.system.destroyed=true;const wreck=view();
  for(const key of ["continueSpecial","crash","waive"])assert.equal(wreck[key].unavailable,"This vehicle is destroyed.");
  assert.deepEqual(view("sheet",{...saved,active:false}),empty,"no commands between encounters");
  assert.deepEqual(view("sheet",{...saved,participants:[]}),empty,"no commands for a non-participant");
  f.car.system.destroyed=false;f.car.system.turnState.skidPhase="";f.car.system.speed=7;assert.deepEqual(view(),empty,"malformed records are left to the service");
});

test("the record sheet links each unavailable pending-movement control to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [key,text,data] of [["continueSpecial","Continue special maneuver unavailable now","continue-special"],["crash","Resolve next crash movement unavailable now","crash"],["waive","Waive remaining movement unavailable now","waive"]])
    assert.match(template,new RegExp(`\\{\\{#if maneuverCommandHelp\\.${key}\\.unavailable\\}\\}<p id="\\{\\{maneuverCommandHelp\\.${key}\\.helpId\\}\\}" class="ba-action-unavailable" data-${data}-unavailable>${text}: \\{\\{maneuverCommandHelp\\.${key}\\.unavailable\\}\\}</p>\\{\\{/if\\}\\}`));
  for(const [action,key,label] of [["continueSpecial","continueSpecial","Continue special maneuver"],["crash","crash","Resolve next crash movement"],["skip","waive","Waive remaining movement"]])
    assert.match(template,new RegExp(`data-action="${action}"\\{\\{#if maneuverCommandHelp\\.${key}\\.unavailable\\}\\} aria-describedby="\\{\\{maneuverCommandHelp\\.${key}\\.helpId\\}\\}"\\{\\{/if\\}\\}>${label}</button>`));
  assert.doesNotMatch(template,/\{\{\{maneuverCommandHelp/,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/maneuverCommandHelp:vehicle&&this\._rulesSupported!==false\?maneuverCommandContext\(\{sheetId:this\.id,vehicle:document\.system,vehicleUuid:document\.uuid,state,gm:game\.user\.isGM\}\):null,/);
});
