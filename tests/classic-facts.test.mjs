// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {checkFactRecord, checkFacts} from "../scripts/check-classic-facts.mjs";
import {mergeWorksheet, readWorksheet} from "../scripts/classic-worksheet.mjs";

const worksheet = JSON.parse(await readWorksheet());

// A made-up pair. The real fact file is outside the repository.
function sample(change = () => {}, repin = true) {
  const facts = {schemaVersion:1, profileId:"sample", sourceSha256:"source", procedures:[
    {id:"a.one", knownDecisions:[{owner:"player", choice:"Pick a side."}], knownRandomness:["One die."], knownEffects:[]},
    {id:"b.two", knownDecisions:[], knownRandomness:[], knownEffects:["An optional step."]}
  ]};
  const sheet = {profileId:"sample", sourceSha256:"source", procedures:[{id:"a.one"}, {id:"b.two"}],
    factRecord:{file:"sample/facts.json", sha256:"", optionMentions:["b.two"], limits:"Made up."}};
  const pin = () => sheet.factRecord.sha256 = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  pin();
  change(facts, sheet);
  if (repin) pin();
  return [sheet, Buffer.from(JSON.stringify(facts))];
}

test("the worksheet is sorted, holds no fact lists and pins the external file", () => {
  checkFactRecord(worksheet);
});

test("a matching fact file passes", () => assert.equal(checkFacts(...sample()), 2));

for (const [name, change, error, repin] of [
  ["changed facts", f => f.procedures[0].knownEffects.push("New."), /differs from the pinned/, false],
  ["another source", f => f.sourceSha256 = "other", /another source/],
  ["a missing candidate", f => f.procedures.pop(), /different candidates/],
  ["reordered candidates", f => f.procedures.reverse(), /different candidates/],
  ["a dropped list", f => delete f.procedures[0].knownEffects, /Unsupported fact fields/],
  ["a blank fact", f => f.procedures[0].knownEffects.push(" "), /Invalid knownEffects/],
  ["a decision without an owner", f => delete f.procedures[0].knownDecisions[0].owner, /Invalid knownDecisions/],
  ["an unrecorded option mention", f => f.procedures[0].knownEffects.push("Another option."), /Option mentions differ/],
  ["a dropped option mention", (f, w) => w.factRecord.optionMentions = [], /Option mentions differ/],
  ["an unknown option mention", (f, w) => w.factRecord.optionMentions.push("c.three"), /Unknown option mention/],
  ["an unsorted worksheet", (f, w) => w.procedures.reverse(), /sorted by ID/],
  ["fact lists back in the worksheet", (f, w) => w.procedures[0].knownEffects = [], /external fact file/],
  ["a missing pin", (f, w) => w.factRecord.sha256 = "", /Invalid fact file digest/, false]
]) {
  test("reject " + name, () => assert.throws(() => checkFacts(...sample(change, repin)), error));
}

const waiting = (id, effects = []) => ({id, knownDecisions:[], knownRandomness:[], knownEffects:effects, status:"open"});
const header = {profileId:"sample", factRecord:{optionMentions:["b.two"]}};

test("the merged worksheet is the same text however many records have moved", () => {
  const a = waiting("a.one"), b = waiting("b.two", ["An optional step."]), done = id => ({id, status:"open"});
  const text = mergeWorksheet({sorted:null, unsorted:{...header, procedures:[b, a]}});
  assert.deepEqual(JSON.parse(text).procedures, [done("a.one"), done("b.two")]);
  assert.equal(mergeWorksheet({sorted:{...header, procedures:[done("b.two")]}, unsorted:{procedures:[a]}}), text);
  assert.equal(mergeWorksheet({sorted:{...header, procedures:[done("a.one"), done("b.two")]}, unsorted:null}), text);
});

for (const [name, parts, error] of [
  ["two headers", {sorted:{...header, procedures:[]}, unsorted:{...header, procedures:[]}}, /one worksheet header/],
  ["a moved record with a fact list", {sorted:{...header, procedures:[waiting("a.one")]}, unsorted:null}, /Leave knownDecisions out/],
  ["unsorted moved records", {sorted:{...header, procedures:[{id:"b.two"}, {id:"a.one"}]}, unsorted:null}, /sorted by ID/],
  ["a waiting record without its lists", {sorted:null, unsorted:{...header, procedures:[{id:"a.one"}]}}, /Missing fact list/],
  ["an unrecorded option in a waiting record", {sorted:null, unsorted:{...header, procedures:[waiting("a.one", ["An option."])]}}, /Option mention not recorded/]
]) {
  test("reject " + name + " while records move", () => assert.throws(() => mergeWorksheet(parts), error));
}
