// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {encounter} from "../module/services/gameplay.mjs";
import {phaseObligations,phaseObligationLines,ownObligationText,orderSpeed} from "../module/rules/phase-obligations.mjs";
import {phaseStatusContext,phaseStatusSignature,PHASE_STATUS_UNAVAILABLE} from "../module/sheets/phase-status.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const resolve=uuid=>foundry.utils.fromUuidSync(uuid);
const obligations=()=>{const state=encounter();return phaseObligations({state,participants:state.participants.map(resolve).filter(Boolean)});};
const view=(record,options={})=>phaseStatusContext({sheetId:"sheet",state:encounter(),record,resolve,...options});
const own=record=>ownObligationText(obligations(),{uuid:record.uuid,type:record.type,destroyed:Boolean(record.system.destroyed),participant:encounter().participants.includes(record.uuid)});
function car(name,speed,x) {const person=driver(`${name} driver`),actor=vehicle(name,person);actor.system.speed=speed;game.actors.push(person,actor);token(actor,x,400,0);return actor;}
function walker(name,speed,x) {const person=driver(name);person.system.pedestrian={pace:"run",speed};person.system.campaign={skills:[{key:"running",level:3}]};game.actors.push(person);token(person,x,900,0);return person;}
const straight={kind:"straight",distance:1};
const ORDER=/movement to resolve first/;

test("between encounters there is no summary",()=>{
  const actor=car("Car",20,0);
  assert.equal(obligations(),null);
  assert.equal(view(actor),null);
  assert.deepEqual(phaseObligationLines(null),[]);
  assert.equal(ownObligationText(null,{uuid:actor.uuid,type:"vehicle",participant:true}),"");
});

test("the faster vehicle is next and the move service refuses the slower one until it is done",async()=>{
  const fast=car("Fast",50,0),slow=car("Slow",20,600);canvas.scene=scene;await command("start");
  let now=obligations();
  assert.deepEqual(now.movers.map(mover=>[mover.name,mover.waitsFor]),[["Fast",[]],["Slow",["Fast"]]]);
  assert.match(own(slow),/^This vehicle still has 1″ to move, after Fast\.$/);
  assert.match(own(fast),/^This vehicle is next to move: 1″ still to resolve this phase\.$/);
  // The summary's order is the service's order.
  await assert.rejects(command("move",slow,straight),ORDER);
  await command("move",fast,straight);
  now=obligations();
  assert.deepEqual(now.movers.map(mover=>[mover.name,mover.waitsFor]),[["Slow",[]]]);
  assert.equal(own(fast),"This vehicle has no movement left to resolve this phase.");
  await command("move",slow,straight);
  assert.deepEqual(obligations().movers,[]);
  assert.deepEqual(phaseObligationLines(obligations()),["Movement is resolved for every participant.","Nothing listed here blocks the phase. The GM resolves damage and advances it."]);
  await command("next");assert.equal(encounter().phase,2);
});

test("vehicles at the same speed with tied reflexes are both next, in either order",async()=>{
  const a=car("Alpha",40,0),b=car("Bravo",40,600);canvas.scene=scene;await command("start");
  assert.deepEqual(obligations().movers.map(mover=>mover.waitsFor),[[],[]]);
  assert.equal(phaseObligationLines(obligations())[0],"Next to move: Alpha (1″ left) and Bravo (1″ left).");
  await command("move",b,straight);await command("move",a,straight);
});

test("a pedestrian moves before a vehicle at its speed, and after a faster one",async()=>{
  const person=walker("Walker",20,500),level=car("Level",20,0);canvas.scene=scene;await command("start");
  assert.equal(orderSpeed(person),20);
  let now=obligations();
  assert.deepEqual(now.movers.map(mover=>[mover.name,mover.onFoot,mover.waitsFor]),[["Walker",true,[]],["Level",false,["Walker"]]]);
  assert.match(own(person),/^This character is next to move: 0.5″ still to resolve this phase\.$/);
  await assert.rejects(command("move",level,straight),ORDER);
  const lines=phaseObligationLines(now);
  assert.equal(lines[0],"Next to move: Walker (0.5″ left).");
  assert.equal(lines[1],"Then: Level (1″ left).");
  assert.equal(lines.at(-1),"The phase cannot end until this is resolved: movement by Walker and Level.");
  await assert.rejects(command("next"),/still has movement to resolve/);
  await command("finishPedestrianMove",person);
  assert.deepEqual(obligations().movers.map(mover=>[mover.name,mover.waitsFor]),[["Level",[]]]);
  await command("move",level,straight);
});

test("a faster vehicle makes the pedestrian wait, as the step service does",async()=>{
  const person=walker("Walker",10,500);car("Racer",60,0);canvas.scene=scene;await command("start");
  assert.deepEqual(obligations().movers.map(mover=>[mover.name,mover.waitsFor]),[["Racer",[]],["Walker",["Racer"]]]);
  assert.match(own(person),/after Racer\.$/);
  await assert.rejects(command("movePedestrian",person,{dx:1,dy:0}),/Racer has faster movement to resolve first/);
});

test("a record that waits for several others names them in movement order, whatever the encounter order",async()=>{
  const slow=car("Slow",20,0);car("Medium",40,600);car("Fast",50,1200);canvas.scene=scene;await command("start");
  assert.deepEqual(encounter().participants.map(uuid=>resolve(uuid).name),["Slow","Medium","Fast"]);
  assert.equal(own(slow),"This vehicle still has 1″ to move, after Fast and Medium.");
  assert.equal(phaseObligationLines(obligations())[1],"Then: Medium (1″ left) and Slow (1″ left).");
  setSaved({...saved,pendingSweeps:[{id:"a"},{id:"b"}]});
  assert.match(phaseObligationLines(obligations()).at(-1),/movement by Fast, Medium and Slow; 2 area-sweep casualty selections\.$/);
});

test("a destroyed participant and one with no allowance owe nothing",async()=>{
  const wreck=car("Wreck",60,0),parked=car("Parked",0,600);canvas.scene=scene;await command("start");
  wreck.system.destroyed=true;
  assert.deepEqual(obligations().movers,[]);
  assert.equal(own(wreck),"This vehicle is destroyed and owes no movement.");
  assert.equal(own(parked),"This vehicle has no movement left to resolve this phase.");
  await command("next");assert.equal(encounter().phase,2);
});

test("queued hits, grenades, sweeps and unresolved notes are listed, and a sweep blocks the phase as the service does",async()=>{
  car("Parked",0,0);canvas.scene=scene;await command("start");
  setSaved({...saved,pending:[{},{}],grenades:[{}],pendingSweeps:[{id:"sweep"}],reconcile:[{id:"n1",text:"Hit 1:1:1:0 stopped part-way"},{id:7,text:"ignored"},{id:"n3"}]});
  const now=obligations();
  assert.deepEqual([now.attacks,now.grenades,now.sweeps,now.unresolved],[2,1,1,["Hit 1:1:1:0 stopped part-way"]]);
  assert.ok(!phaseObligationLines(now).some(line=>/reconcile|stopped part-way/.test(line)),"players are not shown the GM's note");
  assert.deepEqual(phaseObligationLines(now,{gm:true}),[
    "Movement is resolved for every participant.",
    "2 hits are queued and will be applied when the phase ends.",
    "1 grenade is in flight or on a timer.",
    "Unresolved, waiting for the GM to reconcile: Hit 1:1:1:0 stopped part-way",
    "The phase cannot end until this is resolved: an area-sweep casualty selection."
  ]);
  setSaved({...saved,grenades:[]});
  await assert.rejects(command("next"),/Resolve pending area-sweep casualty selection/);
});

test("the GM's closing line names the control, and a part-saved phase end replaces it",async()=>{
  car("Parked",0,0);canvas.scene=scene;await command("start");
  assert.equal(phaseObligationLines(obligations(),{gm:true}).at(-1),"Nothing listed here blocks the phase. Use Resolve damage & next phase when the table is ready.");
  const player=phaseObligationLines(obligations(),{phaseEndWaiting:true}),referee=phaseObligationLines(obligations(),{gm:true,phaseEndWaiting:true});
  assert.match(player[0],/saved part-way\. Other actions wait until the GM finishes advancing the phase\.$/);
  assert.match(referee[0],/Finish advancing the phase before anything else\.$/);
  for(const lines of [player,referee])assert.ok(!lines.some(line=>/^Nothing listed here|^The phase cannot end/.test(line)));
});

test("the sheet context names the turn and phase, the viewed record and stable ids",async()=>{
  const fast=car("Fast",50,0),slow=car("Slow",20,600),seated=game.actors.find(actor=>actor.name==="Fast driver");canvas.scene=scene;await command("start");
  const shown=view(slow);
  assert.deepEqual([shown.headingId,shown.ownId,shown.title],["sheet-phase-status-heading","sheet-phase-status-own","Turn 1, phase 1"]);
  assert.equal(shown.own,"This vehicle still has 1″ to move, after Fast.");
  assert.equal(shown.lines[0],"Next to move: Fast (1″ left).");
  assert.equal(view(seated).own,"This character is not moving on foot in this encounter.");
  const outsider=vehicle("Outsider",driver("Spare"));
  assert.equal(view(outsider).own,"This vehicle is not taking part in this encounter.");
  assert.equal(view({type:"weapon",uuid:"Item.x",system:{}}),null);
  const before=phaseStatusSignature(shown);
  await command("move",fast,straight);
  assert.notEqual(phaseStatusSignature(view(slow)),before,"another participant's move changes the summary");
  assert.equal(view(slow).own,"This vehicle is next to move: 1″ still to resolve this phase.");
  assert.equal(phaseStatusSignature(null),"null");
});

test("a malformed participant record shows the unavailable line instead of a guess",async()=>{
  const actor=car("Car",20,0);canvas.scene=scene;await command("start");
  const broken={uuid:"Actor.broken",name:"Broken",type:"vehicle",system:null};
  const shown=phaseStatusContext({sheetId:"sheet",state:encounter(),record:actor,resolve:uuid=>uuid===actor.uuid?broken:resolve(uuid)});
  assert.deepEqual([shown.title,shown.own,shown.lines],["unavailable","",[PHASE_STATUS_UNAVAILABLE]]);
});

test("the template shows the panel once, above the controls, with a polite status for the viewed record",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const panel=`{{#if phaseStatus}}<section class="ba-panel" data-phase-status aria-labelledby="{{phaseStatus.headingId}}"><h2 id="{{phaseStatus.headingId}}">This phase: <span data-phase-title>{{phaseStatus.title}}</span></h2><p id="{{phaseStatus.ownId}}" data-phase-own role="status" aria-live="polite" aria-atomic="true"{{#unless phaseStatus.own}} hidden{{/unless}}>{{phaseStatus.own}}</p><ul data-phase-lines>{{#each phaseStatus.lines}}<li>{{this}}</li>{{/each}}</ul>`;
  assert.equal(template.split(panel).length-1,1);
  assert.ok(template.indexOf(panel)<template.indexOf("<fieldset"),"observers and owners both see it: it sits outside the editable fieldset");
  assert.ok(template.indexOf(panel)>template.indexOf('class="ba-banner"'));
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.equal(sheet.split("this._bindPhaseStatus();").length-1,2,"bound on both render passes");
  assert.match(sheet,/for\(const \[event,id\]of this\._phaseStatusHooks\?\?\[\]\)Hooks\.off\(event,id\);/);
});
