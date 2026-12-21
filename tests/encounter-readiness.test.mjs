// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {startEncounterBlocker,nextPhaseBlocker,endEncounterBlocker,participantMovementLeft,GENERIC_ENCOUNTER_REMEDY} from "../module/rules/encounter-readiness.mjs";
import {gmEncounterControlText,gmEncounterHelpContext,GM_ENCOUNTER_CONTROLS} from "../module/sheets/gm-encounter-availability.mjs";
import {resetGameplay,driver,vehicle,token,command,gm,owner,scene,saved,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const sources=()=>({actors:game.actors,scenes:[canvas.scene].filter(Boolean),viewed:canvas.scene??null,resolve:uuid=>foundry.utils.fromUuidSync(uuid)});
function explain(action,user=gm) {
  const state=encounter(),{actors,viewed,resolve}=sources();
  if(action==="start")return startEncounterBlocker({user,state,scene:Boolean(viewed),candidates:viewed?viewed.tokens.contents.filter(t=>t.actor?.type==="vehicle"||(t.actor?.type==="driver"&&t.actor.system.onFoot!==false)).map(t=>t.actor):actors.filter(a=>a.type==="vehicle")});
  if(action==="next")return nextPhaseBlocker({user,state,participants:state.participants.map(resolve).filter(Boolean)});
  return endEncounterBlocker({user,state});
}
const send=(action,user=gm)=>execute({action,payload:{phase:phaseKey(encounter())}},user);
const snapshot=()=>JSON.stringify({saved,actors:game.actors.map(actor=>actor.system)});
// The explanation's reason must be the service's own refusal, the sheet text
// must carry it, and the refused command must write nothing.
async function sameRefusal(action,{user=gm,remedy=/^$/}={}) {
  const explained=explain(action,user),before=snapshot();
  assert.ok(explained,"an explanation is shown");
  assert.match(explained.remedy,remedy);
  const text=gmEncounterControlText(action,{user,state:encounter(),...sources()});
  assert.equal(text,`${GM_ENCOUNTER_CONTROLS[action]} unavailable now: ${[explained.reason,explained.remedy].filter(Boolean).join(" ")}`);
  await assert.rejects(send(action,user),error=>{assert.equal(error.message,explained.reason);return true;});
  assert.equal(snapshot(),before,"the refused command writes nothing");
  return explained;
}
function car(name="Car") {const person=driver(`${name} driver`),actor=vehicle(name,person);game.actors.push(person,actor);return actor;}
async function started(setup=()=>{}) {const actor=car();setup(actor);await command("start");return actor;}

test("a legal start, phase advance and end have no explanation and run",async()=>{
  car();
  assert.equal(explain("start"),null);
  assert.equal(gmEncounterControlText("start",{user:gm,state:encounter(),...sources()}),"");
  await command("start");
  assert.equal(explain("next"),null);
  assert.equal(explain("end"),null);
  await command("next");
  assert.equal(encounter().phase,2);
  await command("end");
  assert.equal(encounter().active,false);
});

test("Start explains: only the GM",async()=>{car();await sameRefusal("start",{user:owner});});
test("Start explains: no vehicle at all, without a viewed scene",async()=>{
  const explained=await sameRefusal("start",{remedy:/No scene is viewed/});
  assert.equal(explained.reason,"Place at least one vehicle or pedestrian in the scene.");
});
test("Start explains: every vehicle is destroyed",async()=>{car().system.destroyed=true;await sameRefusal("start",{remedy:/not destroyed/});});
test("Start explains: the viewed scene holds only a seated character",async()=>{
  canvas.scene=scene;const person=driver("Rider");person.system.onFoot=false;game.actors.push(person);token(person,100,100,0);
  car();// A vehicle elsewhere in the world does not join from the viewed scene.
  await sameRefusal("start",{remedy:/represents a pedestrian/});
});
test("Start explains: an encounter is already running",async()=>{
  await started();
  const explained=explain("start");
  assert.deepEqual(explained,{reason:"End the current encounter before starting another.",remedy:"Use End encounter first."});
  await sameRefusal("start",{remedy:/End encounter/});
});

test("Resolve damage & next phase explains: only the GM",async()=>{await started();await sameRefusal("next",{user:owner});});
test("Resolve damage & next phase explains: no active encounter",async()=>{car();await sameRefusal("next");});
test("Resolve damage & next phase explains: a pending area sweep",async()=>{
  await started();setSaved({...saved,pendingSweeps:[{id:"sweep"}]});
  await sameRefusal("next",{remedy:new RegExp(GENERIC_ENCOUNTER_REMEDY.replace(".","\\."))});
});
test("Resolve damage & next phase explains: a vehicle with movement left, naming its own remedy",async()=>{
  const actor=await started(actor=>{actor.system.speed=40;});
  assert.ok(participantMovementLeft(actor,encounter())>0);
  const explained=await sameRefusal("next");
  assert.equal(explained.reason,"Car still has movement to resolve. The GM may explicitly waive it.");
});
test("Resolve damage & next phase skips destroyed participants, as the service does",async()=>{
  const actor=await started(actor=>{actor.system.speed=40;});
  actor.system.destroyed=true;
  assert.equal(explain("next"),null);
  await command("next");
});
test("Resolve damage & next phase: movement explained only after the pending sweep",async()=>{
  await started(actor=>{actor.system.speed=40;});setSaved({...saved,pendingSweeps:[{id:"sweep"}]});
  assert.match((await sameRefusal("next",{remedy:/try again/})).reason,/area-sweep/);
});

test("End encounter explains: only the GM",async()=>{await started();await sameRefusal("end",{user:owner});});
test("End encounter explains: a pending area sweep",async()=>{await started();setSaved({...saved,pendingSweeps:[{id:"sweep"}],pending:[{actorUuid:"x",amount:1}]});await sameRefusal("end",{remedy:/try again/});});
test("End encounter explains: pending phase damage, which the phase advance applies",async()=>{
  const actor=await started();setSaved({...saved,pending:[{actorUuid:actor.uuid,side:"front",amount:1,controlAmount:0}]});
  await sameRefusal("end",{remedy:/^Resolve damage & next phase applies the queued damage\.$/});
  await command("next");
  assert.equal(encounter().pending.length,0);
  assert.equal(explain("end"),null);
});
test("End encounter explains: interrupted mine damage, which the phase advance finishes",async()=>{await started();setSaved({...saved,mineDamage:[{id:"plan",hits:[{actorUuid:"x",side:"underbody",amount:1,key:"plan:0"}]}]});await sameRefusal("end",{remedy:/^Resolve damage & next phase finishes it\.$/});});
test("End encounter explains: an active grenade",async()=>{await started();setSaved({...saved,grenades:[{id:"g"}]});await sameRefusal("end",{remedy:/phases advance/});});

test("a malformed participant record gives no sentence; the service reports its own refusal",async()=>{
  const actor=await started(actor=>{actor.system.speed=40;});
  actor.system.rules={profile:"unknown"};setSaved({...saved,grenades:[{id:"g"}]});
  assert.ok(explain("next")&&explain("end"),"both commands would otherwise be explained");
  for(const action of ["next","end"]) {
    assert.equal(gmEncounterControlText(action,{user:gm,state:encounter(),...sources()}),"");
    await assert.rejects(send(action),error=>error.message!==explain(action).reason);
  }
});
test("a malformed saved encounter profile gives no sentence",async()=>{
  setSaved({...saved,rules:"broken"});
  assert.ok(explain("start"),"Start would otherwise be explained");
  assert.equal(gmEncounterControlText("start",{user:gm,state:encounter(),...sources()}),"");
  await assert.rejects(send("start"),/Invalid saved encounter profile/);
});

test("the sheet context offers one sentence per offered control, with sheet-unique ids, to the GM only",async()=>{
  car();
  assert.deepEqual(gmEncounterHelpContext({sheetId:"s1",user:owner,state:encounter(),...sources()}),{});
  const idle=gmEncounterHelpContext({sheetId:"s1",user:gm,state:encounter(),...sources()});
  assert.deepEqual(Object.keys(idle),["start"]);
  assert.equal(idle.start.id,"s1-gm-start-help");
  await command("start");
  const active=gmEncounterHelpContext({sheetId:"s2",user:gm,state:encounter(),...sources()});
  assert.deepEqual(Object.keys(active),["next","end"]);
  assert.deepEqual([active.next.id,active.end.id],["s2-gm-next-help","s2-gm-end-help"]);
});
test("the blockers do not change the records they read",async()=>{
  await started(actor=>{actor.system.speed=40;});setSaved({...saved,grenades:[{id:"g"}]});
  const before=snapshot();for(const action of ["start","next","end"])explain(action);
  assert.equal(snapshot(),before);
});

test("both record-sheet encounter panels link each GM control to its sentence",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const action of ["start","next","end"]) {
    const wired=template.split(`data-action="${action}"{{#if gmEncounterHelp.${action}.text}} aria-describedby="{{gmEncounterHelp.${action}.id}}"{{/if}}>`).length-1;
    assert.equal(wired,2,`${action} is wired on the character and vehicle panels`);
  }
  // The sentences follow the buttons, so toggling one never moves a button.
  assert.equal(template.split(`End encounter</button>{{/unless}}</div>{{#each gmEncounterHelp}}<p id="{{id}}" class="ba-action-unavailable" data-gm-encounter-unavailable="{{@key}}"{{#unless text}} hidden{{/unless}}>{{text}}</p>{{/each}}{{/if}}`).length-1,2);
});

test("Resolve damage & next phase explains: a pedestrian with steps left, naming its own remedy",async()=>{
  canvas.scene=scene;const person=driver("Walker");person.system.pedestrian={pace:"run",speed:10};game.actors.push(person);token(person,0,0,0);
  await command("start");
  for(let phase=0;phase<5&&participantMovementLeft(person,encounter())<=0;phase++)await command("next");
  assert.ok(participantMovementLeft(person,encounter())>0,"the walker owes movement this phase");
  const explained=await sameRefusal("next");
  assert.equal(explained.reason,"Walker still has movement to resolve. Finish or decline its remaining steps.");
});

test("the phase advance's own admission refusals give no sentence: an unsupported timed character",async()=>{
  await started(actor=>{actor.system.speed=40;});
  const person=driver("Bystander");person.system.health.value=0;person.system.rules={profile:"unknown"};game.actors.push(person);
  assert.equal(gmEncounterControlText("next",{user:gm,state:encounter(),...sources()}),"");
  await assert.rejects(send("next"),error=>!/movement to resolve/.test(error.message));
});
test("the phase advance's own admission refusals give no sentence: a malformed grenade flight record",async()=>{
  await started(actor=>{actor.system.speed=40;});setSaved({...saved,grenades:[{id:"g",flightCounters:"bad"}]});
  assert.equal(gmEncounterControlText("next",{user:gm,state:encounter(),...sources()}),"");
  await assert.rejects(send("next"),error=>!/movement to resolve/.test(error.message));
});
test("an unsupported crew member of a participant gives no sentence",async()=>{
  const actor=await started(actor=>{actor.system.speed=40;});
  game.actors.get(actor.system.crew[0].actorId).system.rules={profile:"unknown"};setSaved({...saved,grenades:[{id:"g"}]});
  assert.ok(explain("next")&&explain("end"),"both commands would otherwise be explained");
  for(const action of ["next","end"]) {
    assert.equal(gmEncounterControlText(action,{user:gm,state:encounter(),...sources()}),"");
    await assert.rejects(send(action),error=>error.message!==explain(action).reason);
  }
});
test("waiving a vehicle's remaining movement clears the phase-advance explanation",async()=>{
  const actor=await started(actor=>{actor.system.speed=40;});
  assert.ok(explain("next"));
  await command("skipMovement",actor);
  assert.equal(explain("next"),null);
  await command("next");
});
test("Start has no explanation when only a pedestrian stands on the viewed scene, and starts",async()=>{
  canvas.scene=scene;const person=driver("Walker");game.actors.push(person);token(person,0,0,0);
  assert.equal(explain("start"),null);
  assert.equal(gmEncounterControlText("start",{user:gm,state:encounter(),...sources()}),"");
  await command("start");
  assert.deepEqual(encounter().participants,[person.uuid]);
});
test("End encounter explains pending damage before active grenades, as the service checks",async()=>{
  const actor=await started();setSaved({...saved,pending:[{actorUuid:actor.uuid,side:"front",amount:1,controlAmount:0}],grenades:[{id:"g"}]});
  assert.match((await sameRefusal("end",{remedy:/queued damage/})).reason,/pending phase damage/);
});
