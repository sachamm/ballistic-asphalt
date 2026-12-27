// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CONTEST_KINDS,skillContest} from "../module/rules/characters.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,command,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// The 2d6 rolls come out in this order; any other formula rolls 0.
function rolls(...totals) {
  const queue=[...totals];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(this.formula==="2d6"){if(!queue.length)throw new Error("unexpected 2d6 roll");this.total=queue.shift();}else this.total=0;this.dice=[];return this;}};
  return queue;
}
function person(name,system={}) {
  const p=driver(name);p.system.pedestrian={pace:"stationary"};Object.assign(p.system,system);game.actors.push(p);return p;
}
const side=(dice,level=0,modifier=0)=>({dice,level,modifier});

test("Classic p. 39 ordinary contests: a success beats a failure, two failures and close successes are inconclusive",()=>{
  assert.deepEqual(Object.keys(CONTEST_KINDS),["ordinary","quick"]);
  const won=skillContest({kind:"ordinary",sides:[side(6),side(9)]});
  assert.deepEqual([won.winner,won.reason,won.results.map(r=>r.success)],[1,"only success",[false,true]]);
  assert.deepEqual([skillContest({kind:"ordinary",sides:[side(6),side(5)]}).winner,skillContest({kind:"ordinary",sides:[side(6),side(5)]}).reason],[null,"both failed"]);
  // Both succeed: 12 against 7 is five apart and wins; 11 against 7 is not.
  assert.deepEqual([skillContest({kind:"ordinary",sides:[side(7),side(12)]}).winner,skillContest({kind:"ordinary",sides:[side(10,2),side(7)]}).winner],[1,0]);
  const close=skillContest({kind:"ordinary",sides:[side(11),side(7)]});
  assert.deepEqual([close.winner,close.reason],[null,"both succeeded by less than 5 apart"]);
  // A natural two fails an ordinary contest's check whatever the skill.
  assert.equal(skillContest({kind:"ordinary",sides:[side(2,9),side(7)]}).winner,1);
  // Untrained is -4, so an untrained 10 fails against a trained 7.
  assert.equal(skillContest({kind:"ordinary",sides:[side(10,-1),side(7)]}).winner,1);
});

test("Classic p. 39 quick contests: the higher modified score wins and a tie is inconclusive",()=>{
  const quick=skillContest({kind:"quick",sides:[side(5,1,1),side(4,2)]});
  assert.deepEqual([quick.winner,quick.reason,quick.results.map(r=>r.total)],[0,"higher score",[7,6]]);
  assert.deepEqual(skillContest({kind:"quick",sides:[side(3),side(4)]}).winner,1);
  const tie=skillContest({kind:"quick",sides:[side(6,1),side(7)]});
  assert.deepEqual([tie.winner,tie.reason],[null,"tie"]);
  // A quick contest compares scores only: a natural two is a score of 2 plus modifiers.
  assert.equal(skillContest({kind:"quick",sides:[side(2,9),side(9)]}).winner,0);
  assert.throws(()=>skillContest({kind:"extended",sides:[side(7),side(7)]}),/contest kind/);
  assert.throws(()=>skillContest({kind:"quick",sides:[side(7)]}),/exactly two sides/);
  assert.throws(()=>skillContest({kind:"quick",sides:[side(13),side(7)]}),/Two-die roll/);
});

test("the GM rolls a contest between two characters, each with their own skill, wounds and modifier",async()=>{
  const a=person("Ace",{driving:2}),b=person("Bolt",{driving:1});
  rolls(9,3);
  assert.equal(await command("skillContest",a,{kind:"ordinary",skill:"driving",modifier:0,opponent:b.id,opponentSkill:"driving",opponentModifier:1}),
    "Contest of skills: Ace, Driving (not driving a vehicle): 2d6 9, additional modifier 0, total 11, success; Bolt, Driving (not driving a vehicle): 2d6 3, additional modifier 1, total 5, failure. Ace wins (only success).");
  rolls(8,7);
  assert.match(await command("skillContest",a,{kind:"ordinary",skill:"driving",opponent:b.id,opponentSkill:"driving"}),/total 10, success; .*total 8, success\. Inconclusive \(both succeeded by less than 5 apart\); the GM may continue the contest\.$/);
  // Different skills on each side; the wounded side takes -2 and an untrained one -4.
  b.system.health.value=2;
  rolls(7,12);
  assert.equal(await command("skillContest",a,{kind:"quick",skill:"areaKnowledge",opponent:b.id,opponentSkill:"fastTalk",opponentModifier:2}),
    "Quick contest of skills: Ace, Area knowledge: 2d6 7, additional modifier 0, total 7; Bolt, Fast-talk: 2d6 12, additional modifier 2, total 8. Bolt wins (higher score).");
});

test("each side's own Paramedic equipment counts, and a winner's name is reported as written",async()=>{
  const a=person("ace"),b=person("Bolt",{campaign:{general:0,months:0,skillPoints:[],skills:[{key:"paramedic",level:0}],log:[]}});
  await command("setupPersonal",b,{preset:"portableMedikit"});
  rolls(6,9);
  assert.equal(await command("skillContest",b,{kind:"ordinary",skill:"paramedic",opponent:a.id,opponentSkill:"paramedic"}),
    "Contest of skills: Bolt, Paramedic: 2d6 6, additional modifier 0, equipment +1, total 7, success; ace, Paramedic: 2d6 9, additional modifier 0, total 5, failure. Bolt wins (only success).");
  rolls(2,12);
  assert.match(await command("skillContest",b,{kind:"quick",skill:"paramedic",opponent:a.id,opponentSkill:"paramedic"}),/\. ace wins \(higher score\)\.$/);
});

test("only the GM calls a contest, against another conscious character, and every refusal comes before any roll",async()=>{
  const a=person("Ace"),b=person("Bolt"),payload={kind:"ordinary",skill:"running",opponent:b.id,opponentSkill:"running"};
  const queue=rolls();
  await assert.rejects(execute({action:"skillContest",actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),...payload}},owner),/Only the GM calls a contest of skills\./);
  await assert.rejects(command("skillContest",a,{...payload,opponent:a.id}),/cannot contest against themselves/);
  await assert.rejects(command("skillContest",a,{...payload,opponent:"missing"}),/Choose the opposing character\./);
  await assert.rejects(command("skillContest",a,{...payload,kind:"best"}),/contest kind/);
  await assert.rejects(command("skillContest",a,{...payload,opponentSkill:"juggling"}),/skill/);
  await assert.rejects(command("skillContest",a,{...payload,opponentModifier:"x"}),/Skill modifier/);
  await assert.rejects(command("skillContest",a,{...payload,modifier:0.5}),/Skill modifier/);
  a.system.boarding={encounter:"e"};
  await assert.rejects(command("skillContest",a,payload),/^Error: Ace: Finish the pending door or boarding action first./);
  a.system.boarding={};
  b.system.health.value=1;
  await assert.rejects(command("skillContest",a,payload),/^Error: Bolt: An unconscious character cannot attempt this check\./);
  b.system.health.value=3;b.system.personalEffects={stunned:4};
  await assert.rejects(command("skillContest",a,{...payload,opponentSkill:"handgunner"}),/Bolt: This character cannot operate vehicle or weapon controls\./);
  b.system.personalEffects={};b.system.personalOperation={kind:"portableKit",encounter:"e"};
  await assert.rejects(command("skillContest",a,payload),/Bolt: Finish the pending personal equipment action/);
  assert.equal(queue.length,0);
});

test("the sheet offers the GM a contest control and sends both sides' choices",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if gm\}\}<details><summary data-focus-key="skill-contest">Contest of skills<\/summary>/);
  for(const input of ["contestOpponent","contestOpponentSkill","contestOpponentModifier","contestKind","skillVehicle","contestOpponentVehicle"])assert.match(template,new RegExp(`data-input="${input}"`));
  assert.match(template,/data-action="skillContest">Roll contest of skills<\/button>/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/skillContest: function\(\) \{.*return this\._command\("skillContest",\{kind:this\._input\("contestKind"\),skill:this\._input\("characterSkill"\),modifier:this\._input\("skillModifier",true\),opponent:this\._input\("contestOpponent"\),opponentSkill:this\._input\("contestOpponentSkill"\),opponentModifier:this\._input\("contestOpponentModifier",true\),\.\.\.\(vehicle\?\{skillVehicle:vehicle\}:\{\}\),\.\.\.\(other\?\{opponentVehicle:other\}:\{\}\)\}\);\}/);
  assert.match(sheet,/otherConscious=person&&\(state\.active\|\|game\.user\.isGM\)\?game\.actors\.filter\(actor=>actor\.type==="driver"&&actor\.id!==document\.id&&conscious\(actor\.system\)\):\[\]/);
  assert.match(sheet,/document\.type==="driver"&&game\.user\.isGM\?\{contestOpponents:otherConscious\.map\(/);
});
