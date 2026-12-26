// SPDX-License-Identifier: GPL-3.0-only
// Discovery only. Paths come from this list, never from register content.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {validateUnitPilot} from "./check-unit-pilot.mjs";
import {readWorksheet} from "./classic-worksheet.mjs";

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
  const files = Object.fromEntries(await Promise.all(paths.map(async path =>
    [path, path === "docs/classic-procedures.json" ? await readWorksheet() : await read(path)])));
  const target = JSON.parse(await read("docs/classic-pdf-target-v1.json"));
  return {register: JSON.parse(await read("docs/classic-register-v2.json")), files, target};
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
  assert(saved && typeof saved === "object", "Missing context");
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
  }
  for (const node of procedures) {
    assert(!affected(procedures, [node.id], false).some(id => node.requires.includes(id)),
      "Prerequisite cycle at " + node.id);
  }
  for (const facet of facets) {
    fields(facet, "id owner variants candidates");
    assert(nodes.has(facet.owner), "Missing single owner for " + facet.id);
    owners.add(facet.owner);
    links(facet.candidates, candidates, "candidate");
    assert(facet.candidates.length && facet.variants?.length, "Unallocated facet " + facet.id);
    assert(Array.isArray(facet.variants) && facet.variants.every(v => typeof v === "string" && v.trim()) &&
      new Set(facet.variants).size === facet.variants.length, "Invalid variants");
    if (pilot.has(facet.id) || facet.id.startsWith("pilot.")) {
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

// Pins identify the inputs a revision was reviewed against. Several are living
// project files, so ordinary work moves them. Report that as drift: the
// structural checks still run, and no evidence packet passes until a new
// revision has been reviewed against the changed files.
export function pinDrift(register, files) {
  const pins = inputPins(files);
  assert.deepEqual(Object.keys(register.pins).sort(), Object.keys(pins).sort(), "Pinned file list changed");
  return paths.filter(path => register.pins[path] !== pins[path]);
}

export function inputPins(files) {
  return Object.fromEntries(paths.map(path => [path, hash(files[path])]));
}

// Optional external metadata only. Never follow links in either input.
const footerDigest = "fc5f57391d5c2a6c81dff65f09f21592bcd3a49bba88d0d0d7417ca4cca00921";
export function ledgerRows(bytes, expectedHash, source) {
  assert.equal(hash(bytes), expectedHash, "Stale external ledger");
  const publication = index(JSON.parse(bytes).publications).get(source.id);
  assert.equal(publication?.sourceSha256, source.sha256, "Ledger source mismatch");
  assert.equal(publication.pdfPages, source.pdfPages);
  const pages = new Map(publication.pageAudit.map(row => [row.pdfPage, row.printedPages]));
  assert.equal(pages.size, source.pdfPages);
  assert.equal(publication.pageAudit.length, source.pdfPages);
  for (let page = 1; page <= source.pdfPages; page++) assert(pages.has(page), "Missing PDF index");
  return pages;
}

export function compareLocators(records, pages) {
  const rows = records.map(({id, pdfPages}) => {
    // All v1 source locators assert identity. Pilot references are checked
    // against their typed references by validateUnitPilot.
    const unmapped = [];
    for (const page of pdfPages) {
      const mapping = pages.get(page);
      if (mapping === null) unmapped.push(page);
      else assert.deepEqual(mapping, [page], "Printed locator mismatch for " + id + " PDF " + page);
    }
    return {id, unmapped};
  });
  return {
    total: rows.length,
    allMapped: rows.filter(row => !row.unmapped.length).length,
    gaps: rows.filter(row => row.unmapped.length)
  };
}

export function compareFooters(pages, observations) {
  const added = [], unverified = [];
  for (const [page, recorded] of pages) {
    const seen = observations.get(page);
    if (recorded !== null) assert.deepEqual(seen, recorded, "Footer disagreement on PDF " + page);
    if (seen === null) unverified.push(page);
    else {
      assert.deepEqual(seen, [page], "Unexpected footer on PDF " + page);
      if (recorded === null) added.push(page);
    }
  }
  return {added, unverified};
}

export function reconcile({register, files}, ledgerBytes, footerBytes) {
  fields(register, "schemaVersion revision status profile externalLedgerSha256 pins counts procedures facets entries");
  assert.equal(register.schemaVersion, 2);
  assert.equal(register.revision, 5);
  assert.equal(register.status, "discovery");
  const pins = inputPins(files);
  const drift = pinDrift(register, files);
  assert(!drift.includes(paths[0]), "Stale source manifest");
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

  // Revision 5 is closed. Even structurally valid edits require a new reviewed
  // snapshot (including variant removals, additional status fields or repins).
  assert.equal(hash(JSON.stringify(register)), "014ecfbcb318823cbb8dfd6cac367ea08cabfe9a783ba4f8f65d85aabfc1de64", "Discovery revision changed");

  const consumers = id => register.facets.filter(f => f.candidates.includes(id)).map(f => f.owner);
  const conflicts = inventory.sourceConflicts.map(conflict => {
    assert(["unresolved", "ruled"].includes(conflict.status), "Unknown conflict status");
    assert(conflict.status !== "ruled" || (conflict.ruling?.owner && conflict.ruling.date && conflict.ruling.choice), "Ruling missing: " + conflict.id);
    const direct = [...new Set(conflict.affectedCandidateIds.flatMap(id => {
      const users = consumers(id);
      assert(users.length, "Unallocated conflict " + id);
      return users;
    }))].sort();
    // A recorded ruling settles the reading. It approves no contract.
    return {id: conflict.id, status: conflict.status, direct,
      blocked: conflict.status === "ruled" ? [] : affected(register.procedures, direct)};
  });
  const linked = index(register.facets);
  const locators = records => records.map(({id, source}) => {
    assert.equal(source.publication, manifest.source.id);
    assert.deepEqual(source.printedPages, source.pdfPages, "Nonidentity v1 locator " + id);
    return {id, pdfPages: source.pdfPages};
  });
  const references = {
    candidates: locators(inventory.procedures),
    obligations: locators(inventory.openObligations),
    pilot: [...pilotFacets.values()]
  };
  const compare = pages => Object.fromEntries(Object.entries(references).map(([kind, records]) =>
    [kind, compareLocators(records, pages)]));
  let ledger = null, footers = null;
  assert(footerBytes === undefined || ledgerBytes !== undefined, "Footer comparison requires ledger");
  if (ledgerBytes !== undefined) {
    const pages = ledgerRows(ledgerBytes, register.externalLedgerSha256, manifest.source);
    ledger = compare(pages);
    if (footerBytes !== undefined) {
      const observations = ledgerRows(footerBytes, footerDigest, manifest.source);
      footers = {...compareFooters(pages, observations), ...compare(observations)};
    }
  }
  return {
    counts, conflicts, drift, admitted: [], ledger, footers,
    outsideSlice: [...candidates.keys()].filter(id => !consumers(id).length),
    unresolvedPilot: [...pilotFacets.keys()].filter(id => !linked.has(id)),
    open: inventory.openObligations.map(({id, kind}) => ({id, kind}))
  };
}

const targetDigest = "22d6dd312dfe88258b835abaaf0431997bd172f82f86c70a63fc8c038935bd06";

export function checkTarget(data) {
  const {target, register, files} = data;
  const report = reconcile(data);
  const manifest = JSON.parse(files[paths[0]]);
  const inventory = JSON.parse(files[paths[1]]);
  assert.equal(target.registerSha256, hash(JSON.stringify(register)), "Wrong discovery revision");
  assert.equal(target.manifestSha256, register.pins[paths[0]], "Wrong manifest");
  assert.equal(target.publication, manifest.source.id);
  assert.equal(target.pdfSha256, manifest.source.sha256, "Wrong PDF");
  assert.deepEqual(target.corrections, manifest.errataSources.map(({id, sha256, items}) => ({
    id, sha256, alreadyPresent:items.filter(item => item.status === "selected-pdf-already-matches")
      .map(item => item.id)
  })), "Correction scope changed");
  assert.equal(hash(JSON.stringify(target)), targetDigest, "PDF target revision changed");

  // The worksheet has no complete option IDs. Keep an open review per
  // candidate even where the only evidence is a generic applicability field.
  const groups = new Map(target.optionReview.map(row => [row.candidate, row.group]));
  const applicability = inventory.procedures.map(({id, applicability}) => {
    assert(applicability.options?.trim(), "Missing applicability for " + id);
    return {candidate:id, group:groups.get(id) ?? null, status:"open"};
  });
  return {
    id:target.id, targetSha256:targetDigest, corrections:report.counts.matchingCorrections,
    applicability, unresolvedObligations:report.open, openGates:target.openGates,
    conflicts:report.conflicts, drift:report.drift, admitted:[]
  };
}

// Metadata preflight only. This revision has no authority to authenticate
// signatures, approve a procedure or freeze a denominator.
export function evidenceScope(register, procedure) {
  const facets = register.facets.filter(f => f.owner === procedure);
  assert(facets.length, "Unknown procedure");
  return {
    targetSha256:targetDigest, registerSha256: hash(JSON.stringify(register)), revision: register.revision,
    procedure, facets: structuredClone(facets)
  };
}

export function evidenceDigest({version, scope, author, artifacts, reviews}) {
  const reviewers = Object.fromEntries(Object.entries(reviews).map(([role, r]) => [role, r.reviewer]));
  return hash(JSON.stringify({version, scope, author, artifacts, reviewers}));
}

export function checkEvidence(data, packet) {
  const {register} = data;
  const report = checkTarget(data);
  fields(packet, "version scope author artifacts reviews");
  assert.equal(packet.version, 1);
  const {scope, author, artifacts, reviews} = packet;
  const {procedure} = scope;
  assert.deepEqual(scope, evidenceScope(register, procedure), "Stale scope or variants");
  for (const conflict of report.conflicts) {
    assert(!conflict.blocked.includes(procedure), "Unresolved conflict " + conflict.id);
  }
  assert(!register.entries.some(e => !e.checked && e.operations.includes(procedure)),
    "Unchecked catalogue dependency");

  const identity = id => assert(typeof id === "string" && /^[a-z0-9][a-z0-9._-]*$/.test(id),
    "Expected canonical reviewer or author ID");
  identity(author);
  // A locator or other repository pin cannot stand in for an oracle.
  const used = new Set([targetDigest, ...data.target.corrections.map(c => c.sha256),
    scope.registerSha256, footerDigest, register.externalLedgerSha256,
    ...Object.values(register.pins), JSON.parse(data.files[paths[0]]).source.sha256]);
  const checkDigest = digest => {
    assert(typeof digest === "string" && /^[a-f0-9]{64}$/.test(digest), "Invalid evidence digest");
    assert(!used.has(digest), "Reused evidence or reference digest");
    used.add(digest);
  };
  fields(artifacts, "printing options sourceAudit dependencyProof contract oracle harness scenarios");
  for (const digest of Object.values(artifacts)) checkDigest(digest);
  fields(reviews, "sourceChecker rules gaming referee");
  const subject = evidenceDigest(packet);
  used.add(subject);
  for (const review of Object.values(reviews)) {
    fields(review, "reviewer subject signedRecord");
    identity(review.reviewer);
    assert.notEqual(review.reviewer, author, "Review must be independent of author");
  }
  for (const review of Object.values(reviews)) {
    assert.equal(review.subject, subject, "Stale evidence review");
    checkDigest(review.signedRecord);
  }
  // Moved inputs need a newly reviewed revision before any packet can pass.
  const {drift} = report;
  return {procedure, subject, status: drift.length ? "stale-inputs" : "metadata-only", drift, admitted: []};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = await loadRegister();
  const args = process.argv.slice(2);
  assert(!args.length || (args.length === 1 && ["--pins", "--target"].includes(args[0])) ||
    (args.length === 2 && args[0] === "--evidence" && args[1]) ||
    (args[0] === "--ledger" && args[1] &&
      (args.length === 2 || (args.length === 4 && args[2] === "--footers" && args[3]))),
    "Expected --pins, --target, --evidence <packet.json> or --ledger <ledger.json> [--footers <observations.json>]");
  if (args[0] === "--pins") console.log(JSON.stringify(inputPins(data.files), null, 2));
  else if (args[0] === "--target") console.log(JSON.stringify(checkTarget(data), null, 2));
  else if (args[0] === "--evidence") {
    const packet = JSON.parse(await readFile(args[1], "utf8"));
    const result = checkEvidence(data, packet);
    if (result.status !== "metadata-only") process.exitCode = 1;
    console.log(JSON.stringify(result, null, 2));
  }
  else {
    const report = reconcile(data, args.length ? await readFile(args[1]) : undefined,
      args[3] ? await readFile(args[3]) : undefined);
    console.log(JSON.stringify({...report, outsideSlice: report.outsideSlice.length}, null, 2));
  }
}
