// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read = async name => JSON.parse(await readFile(new URL(`../docs/${name}`, import.meta.url), "utf8"));
const record = await read("rules-check-results.json");
const grouping = await read("rules-check-grouping.json");
const placed = new Map([...grouping.entries, ...grouping.additions].map(entry => [entry.id, entry]));

test("every result belongs to a grouped entry, uses a listed result and names its pages", () => {
  for (const [id, entry] of Object.entries(record.entries)) {
    assert(placed.has(id), `${id} is not in the grouping`);
    assert(entry.result in record.results, `${id} has an unknown result`);
    assert(Array.isArray(entry.pages) && entry.pages.length && entry.pages.every(page => Number.isInteger(page) && page >= 5 && page <= 62), `${id} pages`);
    assert(Array.isArray(entry.code), `${id} code`);
    if (entry.result === "ruling") assert(entry.ruling, `${id} names no ruling`);
    if (entry.result === "matches" && ["rule", "table"].includes(placed.get(id).kind)) assert(entry.evidence, `${id} matches without a test or a run`);
    if (["differs", "partly", "needs-ruling", "could-not-check"].includes(entry.result)) assert(entry.note, `${id} needs a note`);
  }
});

test("a checked group names its commit and has a result for every one of its entries", () => {
  for (const [group, meta] of Object.entries(record.groups)) {
    assert(grouping.groups.some(known => known.id === group), `${group} is not a group`);
    assert.match(meta.commit, /^[0-9a-f]{40}$/);
    for (const [id, entry] of placed) if (entry.group === group) assert(id in record.entries, `${id} in checked group ${group} has no result`);
  }
  // An item checked ahead of its group names its own commit.
  for (const [id, entry] of Object.entries(record.entries)) if (!(placed.get(id).group in record.groups)) assert.match(entry.commit ?? "", /^[0-9a-f]{40}$/, `${id} names no commit`);
});

test("no share is given while counted items remain unchecked", () => {
  const counted = [...placed.values()].filter(entry => ["rule", "table"].includes(entry.kind));
  const done = counted.filter(entry => entry.id in record.entries).length;
  assert(done <= grouping.totals.counted);
  if (done < grouping.totals.counted) assert.doesNotMatch(JSON.stringify(record), /\d\s?%|percent/i);
});

test("the sample is the picker's for its seed, and every item in it has a result", async () => {
  const {pickSample} = await import("../scripts/pick-rules-check-sample.mjs");
  assert.deepEqual(pickSample(grouping, record.sample.seed, record.sample.size).map(item => item.id), record.sample.items);
  for (const id of record.sample.items) assert(id in record.entries, `${id} in the sample has no result`);
});
