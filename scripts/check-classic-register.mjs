// SPDX-License-Identifier: GPL-3.0-only
// Discovery only. Paths come from this list, never from register content.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {validateUnitPilot} from "./check-unit-pilot.mjs";

const paths = [
  "docs/classic-source-manifest.json", "docs/classic-procedures.json",
  "docs/classic-procedure-units.md", "docs/classic-unit-pilot.json",
  "docs/coverage-ledger.md", "docs/classic-inventory.md", "docs/rules-profiles.md",
  "module/rules/profiles.mjs", "module/data/equipment.mjs", "module/data/personal-equipment.mjs",
  "docs/rule-audit.md", "docs/mass-precision-audit.md",
  "docs/skill-advancement-contract-review.md", "docs/mechanic-stage-contract-review.md"
];
const hash = data => createHash("sha256").update(data).digest("hex");
const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
export async function loadRegister() {
  const files = Object.fromEntries(await Promise.all(paths.map(async path => [path, await read(path)])));
  return {register: JSON.parse(await read("docs/classic-register-v2.json")), files};
}

function index(rows) {
  const map = new Map(rows.map(row => [row.id, row]));
  assert.equal(map.size, rows.length, "Duplicate ID");
  return map;
}

function links(ids, targets, label) {
  assert(Array.isArray(ids) && new Set(ids).size === ids.length, "Duplicate or invalid " + label);
  for (const id of ids) assert(targets.has(id), "Unknown " + label + " " + id);
}

// Follow consumers of prerequisites. For change impact, also follow interactions
// in both directions. Neither kind of edge implies equivalence or shared credit.
export function affected(procedures, seeds, includeInteractions = true) {
  const nodes = index(procedures);
  links(seeds, nodes, "seed");
  const result = new Set(seeds);
  for (const id of result) {
    for (const node of procedures) {
      if (node.requires.includes(id) || (includeInteractions &&
          (node.interacts.includes(id) || nodes.get(id).interacts.includes(node.id)))) result.add(node.id);
    }
  }
  return [...result].sort();
}

// This schema has no conversion records. Compare the complete saved snapshot,
// including installed definition identities, before reusing any observations.
export function checkContext(saved, proposed) {
  for (const field of ["profile", "options", "definitions", "rulings"]) {
    assert(Object.hasOwn(saved, field) && saved[field] != null, "Missing context field " + field);
  }
  assert.deepEqual(proposed, saved, "Mixed encounter context");
}

function fields(record, keys) {
  assert.deepEqual(Object.keys(record).sort(), keys.split(" ").sort(), "Unsupported discovery fields");
}

function checkGraph({procedures, facets, entries}, candidates, pilot) {
  const nodes = index(procedures);
  const owners = new Set();
  index(facets);
  index(entries);
  for (const node of procedures) {
    fields(node, "id requires interacts");
    links(node.requires, nodes, "prerequisite");
    links(node.interacts, nodes, "interaction");
    assert(!affected(procedures, [node.id], false).some(id => node.requires.includes(id)),
      "Prerequisite cycle at " + node.id);
  }
  for (const facet of facets) {
    fields(facet, "id owner variants candidates");
    assert(nodes.has(facet.owner), "Missing single owner for " + facet.id);
    owners.add(facet.owner);
    links(facet.candidates, candidates, "candidate");
    assert(facet.candidates.length && facet.variants.length, "Unallocated facet " + facet.id);
    if (facet.id.startsWith("pilot.")) {
      const original = pilot.get(facet.id);
      assert(original, "Unknown pilot facet");
      assert.deepEqual(facet.candidates, original.refs.map(ref => ref.id), "Pilot links changed");
    }
  }
  assert.equal(owners.size, nodes.size, "Procedure without facets");
  for (const entry of entries) {
    fields(entry, "id checked operations");
    assert(entry.operations.length, "Orphaned catalogue entry");
    links(entry.operations, nodes, "catalogue operation");
    assert.equal(entry.checked, false, "Catalogue review pending");
  }
}

export function inputPins(files) {
  return Object.fromEntries(paths.map(path => [path, hash(files[path])]));
}

export function reconcile({register, files}) {
  fields(register, "schemaVersion revision status profile externalLedgerSha256 pins counts procedures facets entries");
  assert.equal(register.schemaVersion, 2);
  assert.equal(register.revision, 1);
  assert.equal(register.status, "discovery");
  const pins = inputPins(files);
  assert.deepEqual(register.pins, pins, "Stale register inputs");
  const manifest = JSON.parse(files[paths[0]]);
  const inventory = JSON.parse(files[paths[1]]);
  const pilot = JSON.parse(files[paths[3]]);
  const {groups, facets} = validateUnitPilot(pilot, {
    inventory, inventorySha256: pins[paths[1]], policySha256: pins[paths[2]]
  });
  assert.equal(inventory.sourceSha256, manifest.source.sha256);
  assert.equal(inventory.profileId, register.profile);
  const candidates = index(inventory.procedures);
  const openByKind = {};
  for (const {kind} of inventory.openObligations) openByKind[kind] = (openByKind[kind] ?? 0) + 1;
  const counts = {
    pdfIndices: manifest.source.pdfPages,
    matchingCorrections: manifest.errataSources.flatMap(e => e.items)
      .filter(item => item.status === "selected-pdf-already-matches").length,
    candidates: candidates.size,
    partiallyMapped: inventory.procedures.filter(p => p.implementationStatus === "partially-mapped").length,
    openByKind, groups, pilotFacets: facets
  };
  assert.deepEqual(register.counts, counts, "Baseline counts changed");
  const pilotFacets = index(pilot.groups.flatMap(group => group.facets));
  checkGraph(register, candidates, pilotFacets);

  // Revision 1 is closed. Even structurally valid edits require a new reviewed
  // snapshot (including variant removals, additional status fields or repins).
  assert.equal(hash(JSON.stringify(register)), "ad08efb7585c11f20d26bff3541f36c6b27980c87cb659127d86d192a2f48346", "Discovery revision changed");

  const consumers = id => register.facets.filter(f => f.candidates.includes(id)).map(f => f.owner);
  const conflicts = inventory.sourceConflicts.map(conflict => {
    assert.equal(conflict.status, "unresolved");
    const direct = [...new Set(conflict.affectedCandidateIds.flatMap(id => {
      const users = consumers(id);
      assert(users.length, "Unallocated conflict " + id);
      return users;
    }))].sort();
    return {id: conflict.id, direct, blocked: affected(register.procedures, direct)};
  });
  const linked = index(register.facets);
  return {
    counts, conflicts, admitted: [],
    outsideSlice: [...candidates.keys()].filter(id => !consumers(id).length),
    unresolvedPilot: [...pilotFacets.keys()].filter(id => !linked.has(id)),
    open: inventory.openObligations.map(({id, kind}) => ({id, kind}))
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = await loadRegister();
  if (process.argv.includes("--pins")) console.log(JSON.stringify(inputPins(data.files), null, 2));
  else {
    const report = reconcile(data);
    console.log(JSON.stringify({...report, outsideSlice: report.outsideSlice.length}, null, 2));
  }
}
