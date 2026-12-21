// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {vehicleSpeedBlocker,vehicleAccelerationBlocker,vehicleMoveBlocker,vehicleManeuverBlocker,vehicleHazardBlocker,nextMovementPhase,speedTurnKey,movementPhaseKey,phaseTurnState} from "../module/rules/movement-readiness.mjs";
import {movementAvailabilityContext} from "../module/sheets/movement-availability.mjs";
import {phaseKey} from "../module/services/gameplay.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The sheet's own driver lookup: the crew member assigned the driver role.
const driverOf=car=>game.actors.find(actor=>actor.id===car.system.crew.find(member=>member.role==="driver")?.actorId)??null;
const input=car=>({vehicle:car.system,items:car.items,driver:driverOf(car),vehicleUuid:car.uuid,state:saved});
const plant=car=>car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
async function encounterFixture({speed=10}={}) {
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);car.system.speed=speed;await plant(car);
  const counter=token(car,0,400,0);canvas.scene=scene;await command("start");
  return {pilot,car,counter,straight:{tokenUuid:counter.uuid,kind:"straight",distance:0.25},bend:{tokenUuid:counter.uuid,kind:"bend",angle:15,distance:1}};
}
const thisPhase=(car,extra)=>Object.assign(car.system.turnState,{phase:phaseKey(saved),spent:0,maneuvered:false,maneuver:0},extra);
const lostWheels=car=>{car.system.tires=["front-left","front-right"].map(corner=>({label:corner,corner,value:0,max:9,wheelLost:true,missing:true}));};
// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}

test("keys match the encounter turn and phase used by the services",()=>{
  const state={id:"enc",turn:3,phase:2};
  assert.equal(speedTurnKey(state),"enc:3");assert.equal(movementPhaseKey(state),phaseKey(state));
  assert.deepEqual(phaseTurnState({phase:"enc:3:1",spent:2,maneuvered:true,maneuver:3,heading:90},state),{phase:"enc:3:2",spent:0,maneuvered:false,maneuver:0,heading:90});
  const current={phase:"enc:3:2",spent:1,maneuvered:true};assert.equal(phaseTurnState(current,state),current);
});

test("a ready vehicle shows no explanations and the commands succeed",async()=>{
  const {car,straight}=await encounterFixture();
  for(const explain of [vehicleSpeedBlocker,vehicleAccelerationBlocker,vehicleMoveBlocker,vehicleManeuverBlocker,vehicleHazardBlocker])assert.equal(explain(input(car)),null,explain.name);
  await command("speed",car,{speed:10});await command("move",car,straight);await command("hazard",car,{difficulty:1});
});

const speedCases=[
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},/^$/],
  ["pending special maneuver",f=>thisPhase(f.car,{special:{kind:"tStop"}}),/Continue special maneuver/],
  ["missing wheels",f=>lostWheels(f.car),/replacement wheels/],
  ["movement already started",f=>{saved.movementStarted=true;},/start of a phase/],
  ["no driver",f=>{f.car.system.crew=[];},/Assign a driver/],
  ["unconscious driver",f=>{f.pilot.system.health.value=0;},/conscious/],
  ["driver on foot",f=>{f.pilot.system.pedestrian={encounter:saved.id};},/board this vehicle/],
  ["driver in another vehicle",f=>{f.pilot.system.seatedVehicle="Actor.elsewhere";},/leave the other vehicle/],
  ["driver at a door",f=>{f.pilot.system.boarding={encounter:saved.id};},/door or seat action is finished/],
  ["driver busy with personal gear",f=>{f.pilot.system.personalOperation={encounter:saved.id};},/personal equipment action/],
  ["driver still resting",f=>{f.pilot.system.pedestrian={pace:"rest",sprintPhases:4,restPhases:1};},/required rest/],
  ["speed changed this turn",f=>{f.car.system.turnState.speedChangedTurn=`${saved.id}:${saved.turn}`;},/next turn/],
];
for(const [label,prepare,remedy] of speedCases)test(`Change speed explains the service refusal: ${label}`,async()=>{
  const f=await encounterFixture();await prepare(f);
  const explained=vehicleSpeedBlocker(input(f.car));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,()=>command("speed",f.car,{speed:f.car.system.speed}),label);
});

test("acceleration is explained without hiding braking, and matches the service refusal",async()=>{
  const f=await encounterFixture();f.car.items.splice(0);
  assert.equal(vehicleSpeedBlocker(input(f.car)),null,"holding or braking stays available");
  const explained=vehicleAccelerationBlocker(input(f.car));assert.match(explained.remedy,/Braking/);
  await sameRefusal(explained,()=>command("speed",f.car,{speed:15}),"no power unit");
  await plant(f.car);f.car.system.ignition={running:false};
  await sameRefusal(vehicleAccelerationBlocker(input(f.car)),()=>command("speed",f.car,{speed:15}),"stalled power unit");
  f.car.system.ignition={running:true};f.car.system.power.value=0;
  await sameRefusal(vehicleAccelerationBlocker(input(f.car)),()=>command("speed",f.car,{speed:15}),"no fuel");
  f.car.system.power.value=250;assert.equal(vehicleAccelerationBlocker(input(f.car)),null);
});

const moveCases=[
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},/^$/],
  ["pending special maneuver",f=>thisPhase(f.car,{special:{kind:"tStop"}}),/Continue special maneuver/],
  ["pending crash",f=>thisPhase(f.car,{crash:{kind:"roll"}}),/Resolve next crash movement/],
  ["full allowance used",f=>thisPhase(f.car,{spent:1}),/used its movement for this phase\. At its current speed it next moves in phase 1 of the next turn\./],
  ["stopped vehicle",f=>{f.car.system.speed=0;},/Change speed before movement starts/],
];
for(const [label,prepare,remedy] of moveCases)test(`Commit movement explains the service refusal: ${label}`,async()=>{
  const f=await encounterFixture();await prepare(f);
  const explained=vehicleMoveBlocker(input(f.car));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,()=>command("move",f.car,f.straight),label);
});

const maneuverCases=[
  ["missing wheels",f=>lostWheels(f.car),/replacement wheels/],
  ["crash after this phase",f=>thisPhase(f.car,{crash:{kind:"roll",notBefore:phaseStamp(saved)+1}}),/Move straight now/],
  ["no able driver",f=>{f.pilot.system.health.value=1;},/able driver/],
  ["no driver",f=>{f.car.system.crew=[];},/able driver/],
  ["driver still resting",f=>{f.pilot.system.pedestrian={pace:"rest",sprintPhases:4,restPhases:1};},/able driver/],
  ["driver busy with personal gear",f=>{f.pilot.system.personalOperation={encounter:saved.id};},/able driver/],
  ["driver at a door",f=>{f.pilot.system.boarding={encounter:saved.id};},/door or seat action/],
  ["maneuver already made",f=>thisPhase(f.car,{maneuvered:true}),/later phase with enough movement/],
  ["less than an inch left",f=>thisPhase(f.car,{spent:0.25}),/full one-inch move/],
];
for(const [label,prepare,remedy] of maneuverCases)test(`the maneuver choice explains the service refusal: ${label}`,async()=>{
  const f=await encounterFixture();await prepare(f);
  assert.equal(vehicleMoveBlocker(input(f.car)),null,"straight movement stays available");
  const explained=vehicleManeuverBlocker(input(f.car));
  assert.match(explained?.remedy??"",remedy);
  await sameRefusal(explained,()=>command("move",f.car,f.bend),label);
  await command("move",f.car,f.straight);
});

test("a 5 mph vehicle may still pivot, so maneuvers are not reported unavailable, and the pivot succeeds",async()=>{
  const f=await encounterFixture({speed:5});
  assert.equal(vehicleMoveBlocker(input(f.car)),null);assert.equal(vehicleManeuverBlocker(input(f.car)),null);
  await assert.rejects(command("move",f.car,f.bend),/insufficient movement/,"an ordinary one-inch maneuver is refused");
  await command("move",f.car,{tokenUuid:f.straight.tokenUuid,kind:"pivot",angle:45,distance:0.25});
  assert.equal(f.car.system.turnState.spent,0.5,"the pivot used the complete half-move");assert.equal(f.car.system.turnState.maneuvered,true);
});

test("the next phase with movement follows the speed chart across turns",()=>{
  assert.deepEqual(nextMovementPhase(5,1),{phase:1,nextTurn:true});
  assert.deepEqual(nextMovementPhase(15,1),{phase:3,nextTurn:false});
  assert.deepEqual(nextMovementPhase(15,3),{phase:1,nextTurn:true});
  assert.deepEqual(nextMovementPhase(25,3),{phase:5,nextTurn:false});
  assert.deepEqual(nextMovementPhase(-15,2),{phase:3,nextTurn:false},"reverse speeds use the same chart");
  assert.equal(nextMovementPhase(0,1),null);
});

test("exhausted-movement remedies name the next phase with movement, phase by phase",async()=>{
  const slow=await encounterFixture({speed:5});thisPhase(slow.car,{spent:0.5});
  const spentSlow=vehicleMoveBlocker(input(slow.car));
  assert.match(spentSlow.remedy,/next moves in phase 1 of the next turn\./,"5 mph has no movement in phases 2 to 5");
  await sameRefusal(spentSlow,()=>command("move",slow.car,slow.straight),"5 mph spent");
  resetGameplay();
  // 15 mph: 1 inch in phase 1, none in phase 2, half an inch in phase 3.
  const f=await encounterFixture({speed:15});thisPhase(f.car,{spent:1});
  const spent=vehicleMoveBlocker(input(f.car));
  assert.match(spent.remedy,/used its movement for this phase\. At its current speed it next moves in phase 3\./);
  await sameRefusal(spent,()=>command("move",f.car,f.straight),"phase 1 spent");
  await command("next");assert.equal(saved.phase,2);
  const empty=vehicleMoveBlocker(input(f.car));
  assert.match(empty.remedy,/no movement scheduled this phase\. At its current speed it next moves in phase 3\./);
  await sameRefusal(empty,()=>command("move",f.car,f.straight),"phase 2 empty");
  await command("next");assert.equal(saved.phase,3);
  assert.equal(vehicleMoveBlocker(input(f.car)),null,"phase 3 has the promised movement");
  await command("move",f.car,f.straight);
});

test("once part of a 5 mph half-move is spent, the pivot is gone and the refusal matches",async()=>{
  const f=await encounterFixture({speed:5});thisPhase(f.car,{spent:0.25});
  assert.equal(vehicleMoveBlocker(input(f.car)),null,"the last quarter inch can still go straight");
  const explained=vehicleManeuverBlocker(input(f.car));
  await sameRefusal(explained,()=>command("move",f.car,f.bend),"ordinary maneuver");
  await assert.rejects(command("move",f.car,{...f.straight,kind:"pivot",angle:15}),/pivot replaces the complete half-move/,"the pivot is refused too");
});

test("braking to zero: the stopped-vehicle remedy reports the spent speed change instead of suggesting one",async()=>{
  const f=await encounterFixture();
  await command("speed",f.car,{speed:0});assert.equal(f.car.system.speed,0);
  const move=vehicleMoveBlocker(input(f.car)),speed=vehicleSpeedBlocker(input(f.car));
  assert.equal(speed.reason,"Speed has already changed this turn.");
  assert.equal(move.remedy,"A stopped vehicle has no movement. Its speed cannot change now: Speed has already changed this turn.");
  assert.doesNotMatch(move.remedy,/Change speed before movement starts/);
  await sameRefusal(move,()=>command("move",f.car,f.straight),"stopped after braking");
  await sameRefusal(speed,()=>command("speed",f.car,{speed:5}),"speed change spent");
});

test("a stopped vehicle's remedy follows every speed and acceleration blocker",async()=>{
  const stoppedRemedy=car=>vehicleMoveBlocker(input(car)).remedy;
  const started=await encounterFixture({speed:0});saved.movementStarted=true;
  assert.equal(stoppedRemedy(started.car),"A stopped vehicle has no movement. Its speed cannot change now: Change speed before movement starts in this phase.");
  await sameRefusal(vehicleSpeedBlocker(input(started.car)),()=>command("speed",started.car,{speed:5}),"movement started");
  resetGameplay();
  const unpowered=await encounterFixture({speed:0});unpowered.car.items.splice(0);
  assert.match(stoppedRemedy(unpowered.car),/^A stopped vehicle has no movement\. It cannot accelerate now: Acceleration requires a running operational power unit/);
  await sameRefusal(vehicleAccelerationBlocker(input(unpowered.car)),()=>command("speed",unpowered.car,{speed:5}),"no power unit");
  resetGameplay();
  const driverless=await encounterFixture({speed:0});driverless.car.system.crew=[];
  assert.equal(stoppedRemedy(driverless.car),"A stopped vehicle has no movement. Its speed cannot change now: Assign an appropriate crew member first.");
});

test("a stopped vehicle is told to change speed only when a reachable speed moves this phase",async()=>{
  const f=await encounterFixture({speed:0});
  assert.match(vehicleMoveBlocker(input(f.car)).remedy,/Change speed before movement starts to move this phase\./,"5 mph moves in phase 1");
  await command("speed",f.car,{speed:5});await command("move",f.car,f.straight);
  resetGameplay();
  // With 5 mph acceleration nothing reachable from a stop moves in phase 3.
  const later=await encounterFixture({speed:0});await command("next");await command("next");assert.equal(saved.phase,3);
  const blocked=vehicleMoveBlocker(input(later.car));
  assert.match(blocked.remedy,/No speed it can reach now moves in this phase; a speed change now gives movement in a later phase\./);
  await command("speed",later.car,{speed:5});
  await assert.rejects(command("move",later.car,later.straight),/insufficient movement/,"accelerating did not give phase 3 movement");
});

test("a crash that blocks this phase blocks straight movement too",async()=>{
  const f=await encounterFixture();thisPhase(f.car,{crash:{kind:"roll",notBefore:phaseStamp(saved)}});
  await sameRefusal(vehicleMoveBlocker(input(f.car)),()=>command("move",f.car,f.straight),"due crash");
});

test("hazard rolls explain only the destroyed-vehicle refusal; typed difficulty stays a send-time check",async()=>{
  const f=await encounterFixture();
  assert.equal(vehicleHazardBlocker(input(f.car)),null);
  await assert.rejects(command("hazard",f.car,{difficulty:1,smallTree:true}),/D2 or D3/,"difficulty is not predicted");
  f.car.system.destroyed=true;
  await sameRefusal(vehicleHazardBlocker(input(f.car)),()=>command("hazard",f.car,{difficulty:1}),"destroyed");
});

test("movement order is left to the service and never predicted",async()=>{
  const f=await encounterFixture(),p=driver("Other pilot"),other=vehicle("Other car",p);game.actors.push(p,other);other.system.speed=20;saved.participants.push(other.uuid);token(other,800,800,0);
  assert.equal(vehicleMoveBlocker(input(f.car)),null);
  await assert.rejects(command("move",f.car,f.straight),/movement to resolve first/);
});

test("the explanations read records without changing them",async()=>{
  const f=await encounterFixture();thisPhase(f.car,{spent:1,crash:{kind:"roll",notBefore:phaseStamp(saved)+1}});f.pilot.system.boarding={encounter:saved.id};
  const before=structuredClone({car:f.car.system,pilot:f.pilot.system,state:saved});
  movementAvailabilityContext({sheetId:"s",...input(f.car)});
  for(const explain of [vehicleSpeedBlocker,vehicleAccelerationBlocker,vehicleMoveBlocker,vehicleManeuverBlocker,vehicleHazardBlocker])explain(input(f.car));
  assert.deepEqual({car:f.car.system,pilot:f.pilot.system,state:saved},before);
});

test("sheet context gives stable, sheet-unique description ids only for unavailable controls",async()=>{
  const f=await encounterFixture(),view=(sheetId="sheet",state=saved)=>movementAvailabilityContext({sheetId,...input(f.car),state});
  const empty={speedUnavailable:"",speedHelpId:"",accelerationUnavailable:"",accelerationHelpId:"",moveUnavailable:"",moveHelpId:"",maneuverUnavailable:"",maneuverHelpId:"",hazardUnavailable:"",hazardHelpId:""};
  assert.deepEqual(view(),empty);
  thisPhase(f.car,{maneuvered:true});
  const maneuver=view();
  assert.equal(maneuver.maneuverUnavailable,"Only one maneuver is allowed per phase. Move straight now. Another maneuver is possible in a later phase with enough movement.");
  assert.equal(maneuver.maneuverHelpId,"sheet-maneuver-unavailable");assert.notEqual(view("other").maneuverHelpId,maneuver.maneuverHelpId);
  f.car.system.turnState.spent=1;
  const spent=view();assert.match(spent.moveUnavailable,/insufficient movement/);assert.equal(spent.moveHelpId,"sheet-move-unavailable");assert.equal(spent.maneuverUnavailable,"","a blocked move is not explained twice");
  f.car.items.splice(0);assert.match(view().accelerationUnavailable,/power unit/);
  saved.movementStarted=true;const started=view();assert.match(started.speedUnavailable,/before movement starts/);assert.equal(started.accelerationUnavailable,"","a blocked speed change is not explained twice");
  f.car.system.destroyed=true;const wreck=view();
  for(const key of ["speed","move","hazard"])assert.equal(wreck[`${key}Unavailable`],"This vehicle is destroyed.");
  assert.deepEqual(view("sheet",{...saved,active:false}),empty,"no commands between encounters");
  assert.deepEqual(view("sheet",{...saved,participants:[]}),empty,"no commands for a non-participant");
  f.car.system.destroyed=false;f.car.system.speed=7;assert.deepEqual(view(),empty,"malformed records are left to the service");
});

test("the record sheet links each unavailable movement or hazard control to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [key,text] of [["speed","Change speed unavailable now"],["acceleration","Acceleration unavailable now"],["maneuver","Maneuvers other than straight unavailable now"],["move","Commit movement unavailable now"],["hazard","Hazard rolls unavailable now"]])
    assert.match(template,new RegExp(`\\{\\{#if ${key}Unavailable\\}\\}<p id="\\{\\{${key}HelpId\\}\\}" class="ba-action-unavailable"[^>]*>${text}: \\{\\{${key}Unavailable\\}\\}</p>\\{\\{/if\\}\\}`));
  assert.match(template,/data-action="speed" aria-describedby="\{\{attackErrorPrefix\}\}-speed-help\{\{#if speedUnavailable\}\} \{\{speedHelpId\}\}\{\{\/if\}\}\{\{#if accelerationUnavailable\}\} \{\{accelerationHelpId\}\}\{\{\/if\}\}">Change speed<\/button>/);
  assert.match(template,/<select data-input="maneuver"\{\{#if maneuverUnavailable\}\} aria-describedby="\{\{maneuverHelpId\}\}"\{\{\/if\}\}>/);
  assert.match(template,/data-action="move" aria-describedby="\{\{movementPreviewHelpId\}\} \{\{movementPreviewStatusId\}\}\{\{#if moveUnavailable\}\} \{\{moveHelpId\}\}\{\{\/if\}\}">Commit movement<\/button>/);
  assert.match(template,/data-action="hazard"\{\{#if hazardUnavailable\}\} aria-describedby="\{\{hazardHelpId\}\}"\{\{\/if\}\}>Resolve hazard<\/button>/);
  assert.match(template,/data-action="smallTreeHazard" aria-describedby="\{\{attackErrorPrefix\}\}-small-tree-help\{\{#if hazardUnavailable\}\} \{\{hazardHelpId\}\}\{\{\/if\}\}">Small tree<\/button>/);
  assert.doesNotMatch(template,/\{\{\{(speed|acceleration|maneuver|move|hazard)Unavailable\}\}\}/,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/\.\.\.this\._movementAvailabilityView\(state\),/);
  assert.match(sheet,/movementAvailabilityContext\(\{sheetId:this\.id,vehicle:document\.system,vehicleUuid:document\.uuid,items:document\.items\.contents,driver:this\._assignedDriver\(\),state\}\)/);
  assert.match(sheet,/_assignedDriver\(\) \{/);
});
