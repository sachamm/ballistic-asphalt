// SPDX-License-Identifier: GPL-3.0-only
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const roles = ["novice", "experienced", "gm"];
const core = ["readiness", "move", "correction", "attack", "phase", "reconnect"];
const critical = ["start", "advance", "end", "inspectBlockers", "correct", "reconcile", "transfer"];
const timed = {readiness:600, move:60, attack:60};
const fields = (keys, make = () => null) => Object.fromEntries(keys.map(key => [key, make(key)]));
const slots = roles.flatMap(role => [role+"1", role+"2"]);

const transactions = ["repair","reload","purchase","salvage"];
const suites = {
  designer:{tasks:["find","install","mount","correct","save","reopen","explainTotals"],minimum:38,perTask:5},
  campaign:{tasks:[...transactions,"distinguishSandbox"],minimum:27,perTask:5},
  gmCampaign:{tasks:transactions,minimum:8,perTask:2}
};
const suiteNames = Object.keys(suites);

export function worksheet() {
  return {version:1, rounds:[1,2].map(() => ({
    auxiliary:fields(suiteNames, name => ({
      blockingIncident:null,
      firstAttempts:fields(name === "gmCampaign" ? ["gm1","gm2"] : slots, () => fields(suites[name].tasks))
    })),
    linkedVariantRun:null, interruptionVariantRun:null,
    irreversibleMistake:null, accessibilityBlocker:null, blockingIncident:null,
    participants:fields(slots, slot => ({
      participantNumber:null, assistiveTechnology:null, keyboardOnly:null, timingExplained:null,
      firstAttempts:fields(core),
      ...(slot.startsWith("gm") ? {gmChecks:fields(critical)} : {}),
      times:fields(Object.keys(timed), task => ({
        wall:null, deliberation:null, network:null, consultation:null,
        ...(slot.startsWith("experienced") && task !== "readiness" ? {submissions:null} : {})
      }))
    }))
  }))};
}

// Keep the roster and denominators fixed. Reject extra columns, including free text.
function validate(value, template, path = "sheet") {
  if (template === null) {
    if (value === null) return;
    const key = path.split(".").at(-1);
    if (/\.(firstAttempts|gmChecks)\./.test(path)) {
      if (["pass","fail","assisted","skipped"].includes(value)) return;
    } else if (key === "participantNumber") {
      if (Number.isInteger(value) && value >= 1 && value <= 12) return;
    } else if (path.includes(".times.")) {
      if (Number.isSafeInteger(value) && value >= 0) return;
    } else if (typeof value === "boolean") return;
  } else if (typeof template === "object" && value && typeof value === "object") {
    const keys = Object.keys(template);
    if (Array.isArray(value) === Array.isArray(template) && keys.length === Object.keys(value).length &&
        keys.every(key => Object.hasOwn(value,key))) {
      for (const key of keys) validate(value[key], template[key], path+"."+key);
      return;
    }
  } else if (value === template) return;
  throw new Error("Invalid worksheet at "+path);
}

function counts(values) {
  const count = outcome => values.filter(v => v === outcome).length;
  return {total:values.length, passed:count("pass"), failed:count("fail")+count("assisted"),
    assisted:count("assisted"), skipped:count("skipped"), unknown:count(null)};
}

function stats(samples) {
  const sorted = samples.toSorted((a,b) => a-b);
  const n = sorted.length;
  return n ? {median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,
    p90:sorted[Math.ceil(n*.9)-1]} : {median:null,p90:null};
}

function gates() {
  const missing = [], failures = [];
  return {
    check(value, label) {
      if (value === null) missing.push(label);
      else if (!value) failures.push(label);
    },
    result() {
      return {status:failures.length ? "failed" : missing.length ? "incomplete" : "passed", failures, missing};
    }
  };
}

function threshold(check,values,minimum,label) {
  const tally = counts(values);
  if (tally.unknown || tally.skipped) check(null,label);
  if (tally.total-tally.failed < minimum) check(false,label);
  return tally;
}

function scoreAuxiliary(round,name) {
  const {tasks,minimum,perTask} = suites[name];
  const {firstAttempts,blockingIncident} = round.auxiliary[name];
  const {check,result} = gates();
  const participants = Object.keys(firstAttempts);
  const outcomes = group => group.flatMap(slot => Object.values(firstAttempts[slot]));
  check(blockingIncident === null ? null : !blockingIncident,"blockingIncident");
  const ids = new Set();
  for (const slot of participants) {
    const {participantNumber,assistiveTechnology} = round.participants[slot];
    if (participantNumber === null || assistiveTechnology === null) check(null,slot);
    if (assistiveTechnology && participantNumber) ids.add(participantNumber);
  }
  const at = participants.filter(slot => ids.has(round.participants[slot].participantNumber));
  if (name !== "gmCampaign" && !at.length) check(participants.some(slot => {
    const p = round.participants[slot];
    return p.assistiveTechnology === null || p.participantNumber === null;
  }) ? null : false,"assistiveTechnology");
  const total = threshold(check,outcomes(participants),minimum,name);
  const byTask = fields(tasks,task => threshold(check,participants.map(slot => firstAttempts[slot][task]),perTask,task));
  const byRole = fields(name === "gmCampaign" ? ["gm"] : roles,
    role => counts(outcomes(participants.filter(slot => slot.startsWith(role)))));
  return {...result(),total,byTask,byRole,assistiveTechnology:counts(outcomes(at))};
}

function scoreRound(round) {
  const {check,result} = gates();
  const people = Object.values(round.participants);
  const ids = people.map(p => p.participantNumber).filter(id => id !== null);
  if (new Set(ids).size !== ids.length) throw new Error("Repeated participant within a round");
  for (const key of ["linkedVariantRun","interruptionVariantRun"]) check(round[key],key);
  for (const key of ["irreversibleMistake","accessibilityBlocker","blockingIncident"]) {
    check(round[key] === null ? null : !round[key],key);
  }
  for (const [slot,p] of Object.entries(round.participants)) {
    for (const key of ["participantNumber","assistiveTechnology","keyboardOnly"]) {
      if (p[key] === null) check(null,slot+"."+key);
    }
    check(p.timingExplained,slot+".timingExplained");
  }
  for (const key of ["assistiveTechnology","keyboardOnly"]) {
    check(people.some(p => p[key]) || (people.some(p => p[key] === null) ? null : false),key);
  }
  const attempts = group => group.flatMap(p => Object.values(p.firstAttempts));
  const total = threshold(check,attempts(people),33,"core");
  const tasks = fields(core, task => threshold(check,people.map(p => p.firstAttempts[task]),5,task));
  const gm = fields(critical, task => threshold(check,people.filter(p => p.gmChecks).map(p => p.gmChecks[task]),2,"gm."+task));
  const byRole = {};
  for (const role of roles) {
    const group = slots.filter(slot => slot.startsWith(role)).map(slot => round.participants[slot]);
    const times = fields(Object.keys(timed), task => {
      const samples = [];
      for (const person of group) {
        const {wall,deliberation,network,consultation,submissions} = person.times[task];
        const label = role+"."+task;
        if (submissions !== undefined) {
          check(submissions === null ? null : submissions <= 3,label+".submissions");
          if (submissions === 0 && person.firstAttempts[task] === "pass") throw new Error("Missing submission on successful "+label);
        }
        if ([wall,deliberation,network,consultation].includes(null)) continue;
        const active = wall-deliberation-network;
        if (active < consultation) throw new Error("Inconsistent time tags for "+label);
        samples.push({participantNumber:person.participantNumber,wall,active,deliberation,network,consultation,submissions});
      }
      const active = stats(samples.map(s => s.active));
      const wall = stats(samples.map(s => s.wall));
      const label = role+"."+task+".seconds";
      if (samples.length !== group.length) check(null,label);
      if (active.p90 > timed[task]) check(false,label);
      return {samples,active,wall};
    });
    byRole[role] = {core:counts(attempts(group)),times};
  }
  const at = people.filter(p => p.assistiveTechnology);
  return {...result(), total,tasks,gm,byRole,assistiveTechnology:counts(attempts(at)),
    gmAssistiveTechnology:counts(at.flatMap(p => Object.values(p.gmChecks ?? {})))};
}

export function score(sheet) {
  validate(sheet,worksheet());
  const rounds = sheet.rounds.map(scoreRound);
  const groups = sheet.rounds.map(round => Object.values(round.participants));
  const people = groups.flat();
  const at = new Set(people.filter(p => p.assistiveTechnology && p.participantNumber).map(p => p.participantNumber));
  const returnees = groups[1].filter(p => p.participantNumber && groups[0].some(q => q.participantNumber === p.participantNumber));
  const {check,result} = gates();
  for (const [i,round] of rounds.entries()) {
    if (round.missing.length) check(null,"round "+(i+1));
    if (round.failures.length) check(false,"round "+(i+1));
  }
  check(at.size >= 2 || (people.some(p => p.assistiveTechnology === null || p.participantNumber === null) ? null : false),
    "two distinct assistive technology participants");
  return {coreAndGM:result(), distinctATObserved:at.size, knownReturnees:returnees.map(p => p.participantNumber), rounds,
    auxiliary:fields(suiteNames,name => sheet.rounds.map(round => scoreAuxiliary(round,name))),
    nativeFoundry:"unverified"};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , command, file] = process.argv;
  if (command === "init") {
    const dir = new URL("../dist/practice/",import.meta.url);
    if (!file) await mkdir(dir,{recursive:true});
    const path = file ? resolve(file) : fileURLToPath(new URL("rounds.local.json",dir));
    await writeFile(path,JSON.stringify(worksheet(),null,2)+"\n",{flag:"wx"});
    console.log(path);
  } else if (command === "score" && file) {
    const raw = await readFile(file,"utf8");
    let sheet;
    try { sheet = JSON.parse(raw); } catch { throw new Error("Invalid worksheet JSON"); }
    const report = score(sheet);
    console.log(JSON.stringify(report,null,2));
    if (report.coreAndGM.status !== "passed" || Object.values(report.auxiliary).flat().some(r => r.status !== "passed")) {
      process.exitCode = 1;
    }
  } else throw new Error("Use init [worksheet] or score <worksheet>");
}
