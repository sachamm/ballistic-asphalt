// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {score, worksheet} from "../scripts/score-practice.mjs";

// Synthetic boundary inputs only. Never exported as participant observations.
function fixture() {
  const sheet = worksheet();
  let participantNumber = 0;
  for (const r of sheet.rounds) {
    Object.assign(r,{linkedVariantRun:true,interruptionVariantRun:true,irreversibleMistake:false,
      accessibilityBlocker:false,blockingIncident:false});
    for (const [slot,p] of Object.entries(r.participants)) {
      Object.assign(p,{participantNumber:++participantNumber, assistiveTechnology:slot==="gm1",
        keyboardOnly:slot==="novice1",timingExplained:true});
      for (const group of [p.firstAttempts,p.gmChecks??{}]) for (const key of Object.keys(group)) group[key]="pass";
      for (const [task,time] of Object.entries(p.times)) {
        Object.assign(time,{wall:task==="readiness"?610:70,deliberation:6,network:4,consultation:5});
        if ("submissions" in time) time.submissions=3;
      }
    }
  }
  return sheet;
}
const status = sheet => score(sheet).coreAndGM.status;

test("blank, missing, skipped and malformed observations cannot pass",()=>{
  const blank=score(worksheet());
  assert.equal(blank.coreAndGM.status,"incomplete");
  assert.equal(blank.rounds[0].total.unknown,36);
  const sheet=fixture(), p=sheet.rounds[0].participants.gm1;
  for (const value of [null,"skipped"]) {
    p.firstAttempts.phase=value;
    assert.equal(status(sheet),"incomplete");
  }
  p.firstAttempts.phase="retry";
  assert.throws(()=>score(sheet),/Invalid worksheet/);
  delete p.firstAttempts.phase;
  assert.throws(()=>score(sheet),/Invalid worksheet/);
  assert.throws(()=>score({...fixture(),name:"unexpected"}),/Invalid worksheet/);
});

test("33/36 and 5/6 independently, assisted first attempts remain failures",()=>{
  const sheet=fixture(), people=sheet.rounds[0].participants;
  Object.assign(people.gm1.firstAttempts,{move:"assisted",phase:"fail",attack:"fail"});
  const report=score(sheet);
  assert.equal(report.coreAndGM.status,"passed");
  assert.equal(report.rounds[0].total.passed,33);
  assert.equal(report.rounds[0].assistiveTechnology.assisted,1);
  assert.equal(report.rounds[0].byRole.gm.core.failed,3);
  people.novice1.firstAttempts.correction="fail";
  assert.equal(status(sheet),"failed");
  people.gm1.firstAttempts.attack="pass";
  people.novice1.firstAttempts.correction="pass";
  people.novice1.firstAttempts.move="assisted";
  assert.equal(status(sheet),"failed");
});

test("GM attempts, incident vetoes, scripted coverage and participant explanations are independent",()=>{
  const sheet=fixture(), round=sheet.rounds[1], p=round.participants.gm2;
  for (const task of Object.keys(p.gmChecks)) {
    p.gmChecks[task]="assisted";
    assert.equal(status(sheet),"failed");
    assert.equal(score(sheet).rounds[1].total.passed,36);
    p.gmChecks[task]="pass";
  }
  for (const key of ["irreversibleMistake","accessibilityBlocker","blockingIncident","linkedVariantRun","interruptionVariantRun"]) {
    round[key]=!round[key];
    assert.equal(status(sheet),"failed");
    round[key]=!round[key];
  }
  p.timingExplained=false;
  assert.equal(status(sheet),"failed");
});

test("overlapping AT cohorts, duplicate seats and keyboard coverage",()=>{
  const sheet=fixture(), people=sheet.rounds[1].participants;
  people.gm1.participantNumber=5;
  assert.deepEqual(score(sheet).knownReturnees,[5]);
  assert.equal(status(sheet),"failed");
  people.gm2.assistiveTechnology=true;
  assert.equal(status(sheet),"passed");
  people.novice1.keyboardOnly=false;
  assert.equal(status(sheet),"failed");
  people.gm2.participantNumber=5;
  assert.throws(()=>score(sheet),/Repeated/);
});

test("blank participant numbers neither hide a failed AT gate nor drop AT attempts",()=>{
  const sheet=fixture(), [first,second]=sheet.rounds.map(r=>r.participants);
  const label="two distinct assistive technology participants";
  second.gm1.participantNumber=first.gm1.participantNumber;
  second.novice2.participantNumber=null;
  // Only one person uses AT in either round, so the unnumbered non-AT seat cannot help.
  assert(score(sheet).coreAndGM.failures.includes(label));
  second.novice2.assistiveTechnology=null;
  assert(score(sheet).coreAndGM.missing.includes(label));
  second.novice2.assistiveTechnology=true;
  assert(score(sheet).coreAndGM.missing.includes(label));
  const designer=score(sheet).auxiliary.designer[1];
  assert.equal(designer.assistiveTechnology.total,14);
  assert(designer.missing.includes("novice2"));
  second.novice2.assistiveTechnology=second.gm1.assistiveTechnology=false;
  const none=score(sheet);
  assert(none.auxiliary.designer[1].failures.includes("assistiveTechnology"));
  assert(none.rounds[1].failures.includes("assistiveTechnology"));
});

test("a passing move needs a recorded submission",()=>{
  const sheet=fixture();
  sheet.rounds[0].participants.experienced1.times.move.submissions=0;
  assert.throws(()=>score(sheet),/Missing submission/);
});

test("command line never overwrites a worksheet and blank suites exit nonzero",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"ba-rounds-"));
  const script=fileURLToPath(new URL("../scripts/score-practice.mjs",import.meta.url));
  const run=(...args)=>new Promise(done=>execFile(process.execPath,[script,...args],(error,stdout)=>done({code:error?.code??0,stdout})));
  try{
    const path=join(directory,"rounds.json");
    assert.equal((await run("init",path)).code,0);
    assert.deepEqual(JSON.parse(await readFile(path,"utf8")),worksheet());
    await writeFile(path,JSON.stringify(fixture()));
    assert.notEqual((await run("init",path)).code,0);
    assert.deepEqual(JSON.parse(await readFile(path,"utf8")),fixture());
    const scored=await run("score",path);
    assert.equal(scored.code,1);
    assert.equal(JSON.parse(scored.stdout).coreAndGM.status,"passed");
  }finally{await rm(directory,{recursive:true,force:true});}
});

test("retain consultation, failed attempts, role-specific p90 and individual submission limits",()=>{
  const sheet=fixture(), p=sheet.rounds[0].participants.experienced1;
  p.firstAttempts.attack="fail";
  const time=p.times.attack;
  time.wall=71;
  const report=score(sheet);
  assert.equal(report.coreAndGM.status,"failed");
  assert.deepEqual(report.rounds[0].byRole.experienced.times.attack.active,{median:60.5,p90:61});
  time.wall=70;
  time.submissions=4;
  assert.equal(status(sheet),"failed");
  time.submissions=3;
  assert.equal(status(sheet),"passed");
  time.network=null;
  assert.equal(status(sheet),"incomplete");
  time.network=70;
  assert.throws(()=>score(sheet),/Inconsistent/);
});

test("auxiliary suites keep their own denominators, per-task floors and blocking incidents",()=>{
  const sheet=fixture(), round=sheet.rounds[0];
  assert.equal(score(sheet).auxiliary.designer[0].status,"incomplete");
  for (const [name,total,allowed] of [["designer",42,4],["campaign",30,3],["gmCampaign",8,0]]) {
    const suite=round.auxiliary[name];
    const result=()=>score(sheet).auxiliary[name][0];
    suite.blockingIncident=false;
    for (const p of Object.values(suite.firstAttempts)) for (const key of Object.keys(p)) p[key]="pass";
    const first=Object.values(suite.firstAttempts)[0], keys=Object.keys(first);
    for(const key of keys.slice(0,allowed)) first[key]="assisted";
    assert.equal(result().total.passed,total-allowed);
    assert.equal(result().status,"passed");
    first[keys[allowed]]="fail";
    assert.equal(result().status,"failed");
    first[keys[allowed]]=null;
    assert.equal(result().status,"incomplete");
    for(const key of keys) first[key]="pass";
    suite.blockingIncident=true;
    assert.equal(result().status,"failed");
    suite.blockingIncident=false;
    if(allowed){
      first[keys[0]]="fail";
      suite.firstAttempts.gm1[keys[0]]="assisted";
      assert.equal(result().status,"failed");
      assert.equal(result().assistiveTechnology.assisted,1);
    }
    assert.equal(score(sheet).auxiliary[name][1].status,"incomplete");
    assert.equal(status(sheet),"passed");
  }
});
