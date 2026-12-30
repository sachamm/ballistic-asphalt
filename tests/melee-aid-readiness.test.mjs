// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {meleeBlocker,firstAidBlocker} from "../module/rules/melee-aid-readiness.mjs";
import {meleeAvailabilityContext,firstAidAvailabilityText,FIRST_AID_INPUTS} from "../module/sheets/melee-aid-availability.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,token,command,phases,scene,saved,setSaved,observer} from "./support/gameplay-fixture.mjs";
import {driverTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

const melee=person=>meleeBlocker({person,state:saved});
// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}

// An on-foot striker beside an on-foot target in an active encounter.
async function meleeFixture({skills=[]}={}) {
  const p=driver("Striker"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};p.system.campaign={skills,log:[]};game.actors.push(p,q);
  const foot=token(p,0,400,0),target=token(q,25,400,0);canvas.scene=scene;await command("start");target.x=foot.x+25;target.y=foot.y;
  const strike=()=>command("meleeAttack",p,{targetUuid:target.uuid});
  return {p,q,target,strike};
}
// A refused strike writes nothing: the turn's action and pending damage stay unchanged.
async function refusedWithoutWrites(f,label) {
  const before={lastFired:f.p.system.lastFired,melee:structuredClone(f.p.system.pedestrian.melee),pending:saved.pending.length};
  await sameRefusal(melee(f.p),f.strike,label);
  assert.equal(f.p.system.lastFired,before.lastFired,label);assert.deepEqual(f.p.system.pedestrian.melee,before.melee,label);assert.equal(saved.pending.length,before.pending,label);
}

test("a ready striker shows no explanation and the strike succeeds",async()=>{
  const f=await meleeFixture();
  assert.equal(melee(f.p),null);
  assert.deepEqual(meleeAvailabilityContext({sheetId:"sheet",person:f.p,state:saved,owner:true}),{meleeUnavailable:"",meleeHelpId:""});
  await f.strike();
});

test("character-level refusals of Strike adjacent target match the service and write nothing",async()=>{
  const busy=/conscious, not stunned, and finished boarding/;
  const cases=[
    ["outside the encounter",f=>{saved.participants=saved.participants.filter(uuid=>uuid!==f.p.uuid);},/add this character/],
    ["unconscious",f=>{f.p.system.health.value=1;},busy],
    ["stunned",f=>{f.p.system.personalEffects={stunned:3};},busy],
    ["boarding",f=>{f.p.system.boarding={encounter:saved.id};},busy],
    ["pending equipment action",f=>{f.p.system.personalOperation={encounter:saved.id,owner:f.p.uuid,at:phaseStamp(saved)+5};},busy],
    ["standing up",f=>{f.p.system.pedestrian.standingUntil=phaseStamp(saved)+5;},busy],
    ["resting",f=>{Object.assign(f.p.system.pedestrian,{pace:"rest",sprintPhases:4,restPhases:0});},busy],
    ["sprinting",f=>{f.p.system.pedestrian.pace="sprint";},/pace other than/],
    ["crawling",f=>{f.p.system.pedestrian.pace="crawl";},/pace other than/],
    ["already fired",f=>{f.p.system.lastFired=`${saved.id}:${saved.turn}`;},/one firing action per turn/],
    ["moved too far",f=>{Object.assign(f.p.system.pedestrian,{movementTurn:`${saved.id}:${saved.turn}`,turnMoved:0.75,turnBudget:1.25});},/next turn if the character moves no more than half/],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await meleeFixture();setup(f);
    const explained=melee(f.p);assert.match(explained.remedy,remedy,label);
    await refusedWithoutWrites(f,label);
  }
});

test("the explained strike count follows Martial Arts exactly",async()=>{
  for(const [skills,attacks] of [[[],1],[[{key:"martialArts",level:2}],2],[[{key:"martialArts",level:6}],4]]) {
    resetGameplay();const f=await meleeFixture({skills});
    for(let strike=0;strike<attacks;strike++){assert.equal(melee(f.p),null,`strike ${strike+1}`);await f.strike();}
    const explained=melee(f.p);
    assert.equal(explained.remedy,`This character's Martial Arts level allows ${attacks} melee attack${attacks===1?"":"s"} per turn. Strike again next turn.`);
    await refusedWithoutWrites(f,`${attacks} attacks used`);
    await phases(5);assert.equal(melee(f.p),null,"a new turn restores the strikes");
  }
});

test("an invalid Martial Arts level is explained with the service refusal",async()=>{
  const f=await meleeFixture({skills:[{key:"martialArts",level:1.5}]});
  await refusedWithoutWrites(f,"fractional Martial Arts level");
});

test("malformed records produce no sentence and are left to the service",async()=>{
  const f=await meleeFixture();f.p.system.campaign={skills:[null]};
  assert.throws(()=>melee(f.p),TypeError);
  assert.equal(meleeAvailabilityContext({sheetId:"sheet",person:f.p,state:saved,owner:true}).meleeUnavailable,"");
  await assert.rejects(f.strike(),TypeError);
  resetGameplay();const g=await aidFixture();g.p.system.health=null;
  assert.equal(g.text(),"");await assert.rejects(g.aid(),TypeError);
});

test("a non-owner sees the service's ownership refusal",async()=>{
  const f=await meleeFixture();
  const explained=meleeBlocker({person:f.p,state:saved,owner:false});
  await sameRefusal(explained,()=>execute({action:"meleeAttack",actorUuid:f.p.uuid,payload:{phase:phaseKey(saved),targetUuid:f.target.uuid}},observer),"observer");
});

test("the melee explanation is linked to the button and absent outside an encounter",async()=>{
  const f=await meleeFixture();f.p.system.pedestrian.pace="sprint";
  assert.deepEqual(meleeAvailabilityContext({sheetId:"sheet",person:f.p,state:saved,owner:true}),{meleeUnavailable:"Finish sprinting or crawling before melee. Choose a pace other than sprinting or crawling.",meleeHelpId:"sheet-melee-unavailable"});
  assert.equal(meleeAvailabilityContext({sheetId:"sheet",person:f.p,state:{...saved,active:false},owner:true}).meleeUnavailable,"");
  // An unsupported record is left to the service.
  f.p.system.rules={profileVersion:99};
  assert.equal(meleeAvailabilityContext({sheetId:"sheet",person:f.p,state:saved,owner:true}).meleeUnavailable,"");
});

// A fatally injured casualty and a trained medic in an active encounter.
async function aidFixture() {
  const p=driver("Casualty"),q=driver("Medic");q.system.campaign={skills:[{key:"paramedic",level:1}],skillPoints:[],log:[]};game.actors.push(p,q);
  setSaved({...saved,active:true,id:"medical",turn:1,phase:1,participants:[p.uuid,q.uuid]});await command("injurePerson",p,{amount:3});
  const text=(helperId=q.id,inContact=true)=>firstAidAvailabilityText({patient:p,helperId,inContact,state:saved,actors:game.actors});
  const blocked=(helper=q,inContact=true)=>firstAidBlocker({patient:p,helper,inContact,state:saved});
  const aid=(person=q.id,inContact=true)=>command("firstAid",p,{person,inContact});
  return {p,q,text,blocked,aid};
}
const PREFIX="Attempt first aid unavailable for this selection: ";
async function aidRefusal(f,{helperId=f.q.id,inContact=true}={},label) {
  const text=f.text(helperId,inContact),medical=structuredClone(f.p.system.medical),campaign=structuredClone(f.q.system.campaign);
  assert.ok(text.startsWith(PREFIX),`${label}: an explanation is shown`);
  await assert.rejects(f.aid(helperId,inContact),error=>{assert.ok(text.startsWith(`${PREFIX}${error.message}`),`${label}: ${text} / ${error.message}`);return true;});
  assert.deepEqual(f.p.system.medical,medical,label);assert.deepEqual(f.q.system.campaign,campaign,label);
  return text.slice(PREFIX.length);
}

test("a ready first-aid selection shows no explanation and the attempt runs",async()=>{
  const f=await aidFixture();
  assert.equal(f.text(),"");assert.equal(f.blocked(),null);
  await f.aid();assert.equal(f.p.system.medical.attempted,true);
});

test("helper refusals of Attempt first aid match the service and write nothing",async()=>{
  const cases=[
    ["no helper chosen",f=>({helperId:""}),/another conscious character/],
    ["casualty chosen as helper",f=>({helperId:f.p.id}),/another conscious character/],
    ["unconscious helper",f=>{f.q.system.health.value=1;return {};},/another conscious character/],
    ["boarding helper",f=>{f.q.system.boarding={encounter:saved.id};return {};},/once that action completes/],
    ["helper's pending equipment action",f=>{f.q.system.personalOperation={encounter:saved.id,owner:f.q.uuid,at:phaseStamp(saved)+5};return {};},/once that action completes/],
    ["resting helper",f=>{f.q.system.pedestrian={pace:"rest",sprintPhases:4,restPhases:0};return {};},/once that action completes/],
    ["standing helper",f=>{f.q.system.pedestrian={pace:"stationary",standingUntil:phaseStamp(saved)+5};return {};},/once that action completes/],
    ["contact not confirmed",f=>({inContact:false}),/Tick Helper has reached casualty/],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await aidFixture();const selection=setup(f);
    assert.match(await aidRefusal(f,selection,label),remedy,label);
  }
});

test("a resting helper outside the encounter is not refused for resting",async()=>{
  const f=await aidFixture();f.q.system.pedestrian={pace:"rest",sprintPhases:4,restPhases:0};saved.participants=[f.p.uuid];
  assert.equal(f.text(),"");await f.aid();
});

test("casualty refusals of Attempt first aid match the service and give no invented remedy",async()=>{
  const cases=[
    ["healthy casualty",f=>{f.p.system.health.value=3;},""],
    ["wounded casualty",f=>{f.p.system.health.value=2;},""],
    ["dead casualty",f=>{f.p.system.medical.dead=true;},""],
    ["already responsive",f=>{f.p.system.health.value=1;f.p.system.medical.responsive=true;},""],
    ["already stabilized",f=>{f.p.system.medical.stable=true;},""],
    ["rescue already attempted",f=>{f.p.system.medical.attempted=true;},""],
    ["deadline passed",f=>{saved.turn=23;},""],
    ["no rescue clock",f=>{f.p.system.medical.injury=null;},"Record the outcome under Historical injury ruling instead."],
    ["another encounter's clock",f=>{f.p.system.medical.injury.encounter="older";},"Record the outcome under Historical injury ruling instead."],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await aidFixture();setup(f);
    const explained=f.blocked();assert.equal(explained.remedy,remedy,label);
    assert.equal(await aidRefusal(f,{},label),[explained.reason,remedy].filter(Boolean).join(" "),label);
  }
});

test("an unconscious casualty outside an encounter can be explained and treated",async()=>{
  const p=driver("Casualty"),q=driver("Medic");game.actors.push(p,q);p.system.health.value=1;p.system.medical={};
  const text=inContact=>firstAidAvailabilityText({patient:p,helperId:q.id,inContact,state:saved,actors:game.actors});
  assert.equal(text(false),`${PREFIX}Confirm that the helper has reached the casualty. Tick Helper has reached casualty once the helper is in contact.`);
  assert.equal(text(true),"");
  await command("firstAid",p,{person:q.id,inContact:true});
});

test("a fatally injured casualty after the encounter ends matches the service",async()=>{
  // Ending keeps the encounter id, so the same rescue clock still applies.
  const f=await aidFixture();await command("end");assert.equal(saved.active,false);
  assert.equal(f.text(),"");await f.aid();assert.equal(f.p.system.medical.attempted,true);
  // A later encounter has a new id, so the older injury needs a GM ruling.
  resetGameplay();const g=await aidFixture();setSaved({...saved,active:false,id:"later"});
  const explained=g.blocked();assert.match(explained.reason,/GM adjudication/);
  assert.equal(await aidRefusal(g,{},"after another encounter"),`${explained.reason} ${explained.remedy}`);
});

test("the dispatcher's helper admission refusal is explained exactly; an unsupported casualty is left to the service",async()=>{
  const f=await aidFixture();f.q.system.rules={profileVersion:99};
  const text=f.text();assert.ok(text.startsWith(PREFIX));
  await assert.rejects(f.aid(),error=>{assert.equal(text,`${PREFIX}${error.message}`);return true;});
  resetGameplay();const g=await aidFixture();g.p.system.rules={profileVersion:99};
  assert.equal(g.text(),"");await assert.rejects(g.aid());
});

test("the sheet links each explanation to its button and refreshes first aid from its controls",()=>{
  const template=driverTemplates(),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if meleeUnavailable\}\}<p id="\{\{meleeHelpId\}\}" class="ba-action-unavailable" data-melee-unavailable>Strike adjacent target unavailable now: \{\{meleeUnavailable\}\}<\/p>\{\{\/if\}\}<button type="button" data-action="meleeAttack"\{\{#if meleeUnavailable\}\} aria-describedby="\{\{meleeHelpId\}\}"\{\{\/if\}\}>/);
  assert.match(template,/<p id="\{\{firstAidHelpId\}\}" class="ba-action-unavailable" data-first-aid-unavailable hidden><\/p>/);
  assert.deepEqual(FIRST_AID_INPUTS,{helper:"medicalHelper",contact:"medicalContact"});
  for(const input of Object.values(FIRST_AID_INPUTS))assert.match(template,new RegExp(`data-input="${input}"`));
  assert.match(sheet,/_refreshFirstAidAvailability\(\) \{[^]*?button\.setAttribute\("aria-describedby",help\.id\);else button\.removeAttribute\("aria-describedby"\);/);
  assert.match(sheet,/this\._bindFirstAidAvailability\(listenerOptions\);/);
});
