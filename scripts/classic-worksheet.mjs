// SPDX-License-Identifier: GPL-3.0-only
// Reads the Classic worksheet while its records move, a slice at a time, from
// classic-procedures-unsorted.json into the sorted classic-procedures.json. Both files
// together always give the same finished text, so its digest in classic-unit-pilot.json
// stays the same through every slice and fails the checks if a slice changes a record.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export const factLists = ["knownDecisions", "knownRandomness", "knownEffects"];
export const mentionsOption = record => /\boption(?:s|al|ally)?\b/i.test(JSON.stringify(record));

const read = name => readFile(new URL("../docs/" + name, import.meta.url), "utf8").catch(error => {
  if (error.code === "ENOENT") return null;
  throw error;
});
export const readWorksheetParts = async () => ({
  sorted: JSON.parse(await read("classic-procedures.json")), unsorted: JSON.parse(await read("classic-procedures-unsorted.json"))
});

// The finished worksheet: the header once, every record by ID, no fact lists.
export function mergeWorksheet({sorted, unsorted}) {
  if (sorted && unsorted) assert.deepEqual(Object.keys(unsorted), ["procedures"], "Keep one worksheet header");
  const header = sorted ?? unsorted;
  for (const record of sorted?.procedures ?? []) {
    for (const field of factLists) assert(!Object.hasOwn(record, field), `Leave ${field} out of a moved record: ${record.id}`);
  }
  const moved = (sorted?.procedures ?? []).map(record => record.id);
  assert.deepEqual(moved, [...moved].sort(), "Keep the moved records sorted by ID");
  const waiting = (unsorted?.procedures ?? []).map(record => {
    const facts = Object.fromEntries(factLists.map(field => [field, record[field]]));
    assert(Object.values(facts).every(Array.isArray), `Missing fact list: ${record.id}`);
    assert.equal(header.factRecord.optionMentions.includes(record.id), mentionsOption(facts), `Option mention not recorded: ${record.id}`);
    return Object.fromEntries(Object.entries(record).filter(([field]) => !factLists.includes(field)));
  });
  const procedures = [...(sorted?.procedures ?? []), ...waiting].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return JSON.stringify({...header, procedures}, null, 2) + "\n";
}

export const readWorksheet = async () => mergeWorksheet(await readWorksheetParts());
