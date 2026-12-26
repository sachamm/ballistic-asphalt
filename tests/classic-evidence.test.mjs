// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {checkEvidence, checkTarget, evidenceDigest, evidenceScope, loadRegister, reconcile} from "../scripts/check-classic-register.mjs";
import {mentionsOption} from "../scripts/check-classic-facts.mjs";
import {reopenCurbConflict} from "./support/classic-register.mjs";

const data = await loadRegister();
const synthetic = name => createHash("sha256").update("synthetic:" + name).digest("hex");

function fixture(procedure = "allowance") {
  const artifacts = Object.fromEntries([
    "printing", "options", "sourceAudit", "dependencyProof", "contract", "oracle", "harness", "scenarios"
  ].map(key => [key, synthetic(key)]));
  const reviews = Object.fromEntries(["sourceChecker", "rules", "gaming", "referee"].map(role =>
    [role, {reviewer: "example-" + role.toLowerCase(), signedRecord: synthetic(role)}]));
  const packet = {version:1, scope:evidenceScope(data.register, procedure), author:"example-author", artifacts, reviews};
  const subject = evidenceDigest(packet);
  for (const review of Object.values(reviews)) review.subject = subject;
  return packet;
}

test("PDF scope leaves candidate options, evidence and unresolved obligations open", () => {
  const target = checkTarget(data);
  const {procedures, factRecord} = JSON.parse(data.files["docs/classic-procedures.json"]);
  assert.equal(target.corrections, 9);
  assert.deepEqual(target.applicability.map(a => a.candidate), procedures.map(p => p.id));
  assert(target.applicability.every(a => a.status === "open"));
  // Guard against dropping option references outside the generic field. The fact lists are
  // kept elsewhere, so the worksheet records which of them mention an option.
  const mentions = procedures.filter(({applicability, ...other}) =>
    mentionsOption(other) || factRecord.optionMentions.includes(other.id));
  assert.deepEqual(target.applicability.filter(a => a.group).map(a => a.candidate), mentions.map(p => p.id));
  assert.equal(mentions.length, 19);
  assert.equal(new Set(target.applicability.map(a => a.group).filter(Boolean)).size, 17);
  assert.equal(target.unresolvedObligations.length, 4);
  assert.deepEqual(target.openGates, ["option-enumeration", "option-applicability", "source-check",
    "independent-referee", "human-review", "assistive-technology"]);
  assert.deepEqual(target.admitted, []);
});

for (const [name, mutate, error] of [
  ["other PDF", t => t.pdfSha256 = synthetic("other"), /Wrong PDF/],
  ["changed correction", t => t.corrections[0].sha256 = synthetic("new"), /Correction scope/],
  ["missing correction", t => t.corrections[0].alreadyPresent.pop(), /Correction scope/],
  ["dropped option", t => t.optionReview.pop(), /target revision/],
  ["automatic selection", t => t.options = "enabled", /target revision/],
  ["closed gate", t => t.openGates.pop(), /target revision/],
  ["implied approval", t => t.approved = true, /target revision/]
]) {
  test("reject target with " + name, () => {
    const stale = structuredClone(data);
    mutate(stale.target);
    assert.throws(() => checkEvidence(stale, fixture()), error);
  });
}

test("synthetic metadata never admits a procedure or changes the discovery report", () => {
  const before = reconcile(data);
  const packet = fixture();
  const {drift} = before;
  assert.deepEqual(checkEvidence(data, packet), {
    procedure:"allowance", subject:evidenceDigest(packet),
    status:drift.length ? "stale-inputs" : "metadata-only", drift, admitted:[]
  });
  assert.deepEqual(reconcile(data), before);
  const stale = structuredClone(data);
  stale.files["module/rules/profiles.mjs"] += " ";
  const moved = checkEvidence(stale, packet);
  assert.equal(moved.status, "stale-inputs");
  assert(moved.drift.includes("module/rules/profiles.mjs"));
  assert.deepEqual(moved.admitted, []);
});

for (const id of ["curb-contact", "classify-hazard", "contact-control", "contact-followup"]) {
  test("metadata cannot bypass direct or dependent conflict for " + id, () => {
    assert.throws(() => checkEvidence(reopenCurbConflict(data), fixture(id)), /Unresolved conflict classic\.curb-hazard/);
  });
}
for (const id of ["portable-use", "portable-refill"]) {
  test("unchecked entry blocks " + id, () => {
    assert.throws(() => checkEvidence(data, fixture(id)), /Unchecked catalogue/);
  });
}

for (const role of ["sourceChecker", "rules", "gaming", "referee"]) {
  test("reject missing or self-reviewed " + role + " evidence", () => {
    const packet = fixture();
    packet.reviews[role].reviewer = packet.author;
    assert.throws(() => checkEvidence(data, packet), /independent/);
    delete packet.reviews[role];
    assert.throws(() => checkEvidence(data, packet), /Unsupported/);
  });
}

for (const [name, mutate, error] of [
  ["revision", p => p.scope.revision++, /Stale scope/],
  ["missing PDF target", p => delete p.scope.targetSha256, /Stale scope/],
  ["target as oracle", p => p.artifacts.oracle = p.scope.targetSha256, /Reused/],
  ["correction as oracle", p => p.artifacts.oracle = data.target.corrections[0].sha256, /Reused/],
  ["register", p => p.scope.registerSha256 = synthetic("old"), /Stale scope/],
  ["helper credit", p => p.scope.procedure = "distance", /Unknown procedure/],
  ["facet removed", p => p.scope.facets.pop(), /Stale scope/],
  ["candidate lost", p => p.scope.facets[0].candidates.pop(), /Stale scope/],
  ["variant removed", p => p.scope.facets[1].variants.pop(), /Stale scope/],
  ["no dependency proof", p => delete p.artifacts.dependencyProof, /Unsupported/],
  ["no oracle", p => delete p.artifacts.oracle, /Unsupported/],
  ["ledger as oracle", p => p.artifacts.oracle = data.register.externalLedgerSha256, /Reused/],
  ["footer as oracle", p => p.artifacts.oracle = "fc5f57391d5c2a6c81dff65f09f21592bcd3a49bba88d0d0d7417ca4cca00921", /Reused/],
  ["contract as oracle", p => p.artifacts.oracle = p.artifacts.contract, /Reused/],
  ["new options", p => p.artifacts.options = synthetic("new"), /Stale evidence/],
  ["changed oracle", p => p.artifacts.oracle = synthetic("changed"), /Stale evidence/],
  ["changed referee", p => p.reviews.referee.reviewer = "other", /Stale evidence/],
  ["missing record", p => delete p.reviews.rules.signedRecord, /Unsupported/],
  ["recycled record", p => p.reviews.referee.signedRecord = p.reviews.rules.signedRecord, /Reused/],
  ["unsigned", p => p.reviews.gaming.signedRecord = "", /Invalid evidence/],
  ["approval", p => p.approved = true, /Unsupported/],
  ["coverage", p => p.reviews.gaming.coverage = 100, /Unsupported/],
  ["denominator", p => p.artifacts.total = 356, /Unsupported/]
]) {
  test("reject evidence with " + name, () => {
    const packet = fixture();
    mutate(packet);
    assert.throws(() => checkEvidence(data, packet), error);
  });
}
