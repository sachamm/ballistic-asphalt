// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readWorksheet} from "../scripts/classic-worksheet.mjs";

const read = async name => JSON.parse(await readFile(new URL(`../docs/${name}`, import.meta.url), "utf8"));
const grouping = await read("rules-check-grouping.json");
const worksheet = JSON.parse(await readWorksheet());
const page = await readFile(new URL("../docs/rules-check-proposal.md", import.meta.url), "utf8");
const count = (list, key, value) => list.filter(entry => entry[key] === value).length;

test("the proposed grouping places every worksheet entry exactly once, in the worksheet's ID order", () => {
  assert.deepEqual(grouping.entries.map(entry => entry.id), worksheet.procedures.map(entry => entry.id));
  const groups = new Set(grouping.groups.map(group => group.id));
  assert.equal(groups.size, grouping.groups.length);
  for (const entry of [...grouping.entries, ...grouping.additions]) {
    assert(groups.has(entry.group), `${entry.id} names an unknown group`);
    assert(entry.kind in grouping.kinds, `${entry.id} names an unknown kind`);
  }
  for (const group of groups) assert(grouping.entries.some(entry => entry.group === group), `${group} is empty`);
});

test("a part names a counted parent, and only a rule is marked optional or scenario-only", () => {
  const byId = new Map(grouping.entries.map(entry => [entry.id, entry]));
  for (const entry of grouping.entries) {
    assert.equal("parent" in entry, entry.kind === "part", `${entry.id} parent`);
    if (entry.kind === "part") assert(["rule", "table"].includes(byId.get(entry.parent)?.kind), `${entry.id} parent is not counted`);
    if ("applies" in entry) {
      assert(["optional", "scenario"].includes(entry.applies));
      assert.equal(entry.kind, "rule");
    }
  }
  for (const added of grouping.additions) {
    assert(!byId.has(added.id), `${added.id} already has a worksheet entry`);
    assert(["rule", "table"].includes(added.kind));
  }
});

test("the stated totals are the ones the entries give", () => {
  const {entries, additions, totals} = grouping;
  assert.deepEqual(totals, {
    entries: entries.length,
    rule: count(entries, "kind", "rule"),
    table: count(entries, "kind", "table"),
    part: count(entries, "kind", "part"),
    heading: count(entries, "kind", "heading"),
    guidance: count(entries, "kind", "guidance"),
    additions: additions.length,
    counted: count(entries, "kind", "rule") + count(entries, "kind", "table") + additions.length,
    optionalRules: count(entries, "applies", "optional"),
    scenarioRules: count(entries, "applies", "scenario"),
    openQuestions: worksheet.openObligations.length
  });
  assert.equal(totals.rule + totals.table + totals.part + totals.heading + totals.guidance, 356);
});

test("the page gives the same totals, group by group", () => {
  const rows = [...page.matchAll(/^\| \d+ \| ([^|]+) \| [^|]+ \| (\d+) \| (\d+) \| (\d+) \|$/gm)];
  const seen = new Set();
  for (const [, title, rules, tables, uncounted] of rows) {
    const group = grouping.groups.find(candidate => candidate.title === title.trim());
    assert(group, `${title} is not a group`);
    seen.add(group.id);
    const mine = [...grouping.entries, ...grouping.additions].filter(entry => entry.group === group.id);
    assert.equal(Number(rules), count(mine, "kind", "rule"), `${title} rules`);
    assert.equal(Number(tables), count(mine, "kind", "table"), `${title} tables`);
    assert.equal(Number(uncounted), mine.length - count(mine, "kind", "rule") - count(mine, "kind", "table"), `${title} uncounted`);
  }
  assert.equal(rows.length, grouping.groups.length);
  assert.equal(seen.size, grouping.groups.length, "a group is repeated or missing");
  const {totals, additions} = grouping;
  assert.equal(new Set(additions.map(added => added.id)).size, additions.length);
  assert.match(page, new RegExp(`\\| \\*\\*Total\\*\\* \\| \\| \\| \\*\\*${totals.rule + count(additions, "kind", "rule")}\\*\\* \\| \\*\\*${totals.table + count(additions, "kind", "table")}\\*\\* \\| \\*\\*${totals.part + totals.heading + totals.guidance}\\*\\* \\|`));
  assert.match(page, new RegExp(`\\*\\*${totals.counted} counted items\\*\\*`));
});

test("the approved total is frozen at 335 and the page gives no percentage", () => {
  assert.equal(grouping.status, "approved");
  assert.equal(grouping.approvedBy, "Sacha");
  assert.equal(grouping.approvedOn, "2026-12-25");
  assert.equal(grouping.totalsFrozen, true);
  assert.equal(grouping.totals.counted, 335);
  // The books' stock designs are not data here (#522); original designs are #533.
  assert.deepEqual(grouping.additions, []);
  assert.match(page, /Approved by Sacha on 2026-12-25/);
  assert.doesNotMatch(page, /\d\s?%|\bcertif/i);
});

test("the sample is ten counted items from ten groups with a table, fixed by the commit ID", async () => {
  const {pickSample} = await import("../scripts/pick-rules-check-sample.mjs");
  const counted = new Map([...grouping.entries, ...grouping.additions].filter(entry => ["rule", "table"].includes(entry.kind)).map(entry => [entry.id, entry]));
  for (const seed of ["0".repeat(40), "a".repeat(40), "184ba42".padEnd(40, "0"), "f00d".repeat(10)]) {
    const picks = pickSample(grouping, seed);
    assert.equal(picks.length, 10);
    assert.equal(new Set(picks.map(pick => pick.group)).size, 10);
    assert(picks.some(pick => pick.kind === "table"));
    for (const pick of picks) assert.equal(counted.get(pick.id)?.group, pick.group);
    assert.deepEqual(pickSample(grouping, seed), picks);
  }
  assert.notDeepEqual(pickSample(grouping, "0".repeat(40)), pickSample(grouping, "a".repeat(40)));
  assert.throws(() => pickSample(grouping, "184ba42"), /40-character/);
  const few = pickSample(grouping, "0".repeat(40), 1);
  assert.deepEqual(few.map(pick => pick.kind), ["table"]);
  const {spawnSync} = await import("node:child_process");
  const run = spawnSync(process.execPath, [new URL("../scripts/pick-rules-check-sample.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "a".repeat(40)], {encoding: "utf8"});
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.stdout.trim().split("\n").map(line => line.split("\t")[2]), pickSample(grouping, "a".repeat(40)).map(pick => pick.id));
});
