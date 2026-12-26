// SPDX-License-Identifier: GPL-3.0-only
// The worksheet's fact lists are kept outside the repository. The worksheet pins that
// file by digest. checkFactRecord needs the repository only; checkFacts needs the file.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {factLists, mentionsOption, mergeWorksheet, readWorksheetParts} from "./classic-worksheet.mjs";

const text = value => typeof value === "string" && value.trim().length > 0;

export function checkFactRecord({factRecord, procedures}) {
  assert.deepEqual(Object.keys(factRecord ?? {}).sort(), ["file", "limits", "optionMentions", "sha256"], "Unsupported fact record fields");
  assert(/^[a-z0-9-]+\/[a-z0-9-]+\.json$/.test(factRecord.file), "Name the fact file by its place in the reference library");
  assert(/^[a-f0-9]{64}$/.test(factRecord.sha256), "Invalid fact file digest");
  assert(text(factRecord.limits), "Missing fact record bounds");
  const ids = procedures.map(record => record.id), mentions = factRecord.optionMentions;
  assert.deepEqual(ids, [...ids].sort(), "Keep the worksheet sorted by ID");
  assert.deepEqual(mentions, [...new Set(mentions)].sort(), "Keep option mentions unique and sorted");
  for (const id of mentions) assert(ids.includes(id), "Unknown option mention " + id);
  for (const record of procedures) for (const field of factLists) {
    assert(!Object.hasOwn(record, field), `Keep ${field} in the external fact file: ${record.id}`);
  }
}

export function checkFacts(worksheet, bytes) {
  checkFactRecord(worksheet);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), worksheet.factRecord.sha256, "Fact file differs from the pinned one");
  const facts = JSON.parse(bytes);
  assert.deepEqual(Object.keys(facts).sort(), ["procedures", "profileId", "schemaVersion", "sourceSha256"], "Unsupported fact file fields");
  assert.equal(facts.schemaVersion, 1);
  assert.equal(facts.profileId, worksheet.profileId, "Fact file for another profile");
  assert.equal(facts.sourceSha256, worksheet.sourceSha256, "Fact file for another source");
  assert.deepEqual(facts.procedures.map(record => record.id), worksheet.procedures.map(record => record.id), "Fact file and worksheet list different candidates");
  for (const record of facts.procedures) {
    assert.deepEqual(Object.keys(record).sort(), ["id", ...factLists].sort(), `Unsupported fact fields: ${record.id}`);
    assert(Array.isArray(record.knownDecisions) && record.knownDecisions.every(d => text(d.owner) && text(d.choice)), `Invalid knownDecisions: ${record.id}`);
    for (const field of ["knownRandomness", "knownEffects"]) {
      assert(Array.isArray(record[field]) && record[field].every(text), `Invalid ${field}: ${record.id}`);
    }
  }
  assert.deepEqual(facts.procedures.filter(({id, ...lists}) => mentionsOption(lists)).map(record => record.id), worksheet.factRecord.optionMentions, "Option mentions differ from the fact file");
  return facts.procedures.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert(process.argv.length === 3, "Expected the path of the external fact file");
  const parts = await readWorksheetParts(), bytes = await readFile(process.argv[2]);
  const count = checkFacts(JSON.parse(mergeWorksheet(parts)), bytes);
  // Records still waiting to move carry their lists; they must be the ones in the fact file.
  const facts = new Map(JSON.parse(bytes).procedures.map(record => [record.id, record]));
  for (const record of parts.unsorted?.procedures ?? []) for (const field of factLists) {
    assert.deepEqual(record[field], facts.get(record.id)[field], `${field} differs from the fact file: ${record.id}`);
  }
  console.log(`Checked the fact lists of ${count} candidates against the pinned digest. This is no source or rule signoff.`);
}
