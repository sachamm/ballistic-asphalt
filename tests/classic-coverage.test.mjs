// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {loadRegister, reconcile} from "../scripts/check-classic-register.mjs";
import {coverage, focus, markdown} from "../scripts/classic-coverage.mjs";
import {reopenCurbConflict} from "./support/classic-register.mjs";

const data = await loadRegister();
const report = coverage(data);
const worksheet = JSON.parse(data.files["docs/classic-procedures.json"]);
const ids = rows => rows.map(row => row.id);

test("discovery preserves all worksheet and pilot gaps without procedure credit", () => {
  const baseline = reconcile(data);
  const {summary, candidates, obligations, pilot} = report;
  assert.deepEqual(ids(candidates), ids(worksheet.procedures));
  assert.deepEqual(ids(obligations), ids(worksheet.openObligations));
  for (const [i, row] of obligations.entries()) {
    assert.deepEqual(row.review, worksheet.openObligations[i].review);
    assert.equal(row.limits, worksheet.openObligations[i].limits);
  }
  assert.deepEqual(ids(candidates.filter(c => !c.facetIds.length)), baseline.outsideSlice);
  assert.deepEqual(summary.unallocatedPilot, baseline.unresolvedPilot);
  assert.equal(pilot.length, 17);
  assert.equal(summary.sections.length, 9);
  assert.equal(summary.sections.reduce((n, s) => n + s.partial, 0), 16);
  assert.deepEqual(summary.gaps, {
    unallocated:342, withoutOptionLead:337, withoutBehavioralEvidence:340, withoutWorkflowEvidence:344,
    openObligations:ids(obligations), uncheckedEntries:["portable"]
  });
  assert.equal(summary.untypedReferences, 1345);
  assert.equal(summary.frozenTotals, null);
  assert.deepEqual(summary.admitted, []);
  for (const [i, row] of candidates.entries()) {
    assert.deepEqual(row.behavioralEvidence, worksheet.procedures[i].behavioralEvidence);
    assert.deepEqual(row.workflowEvidence, worksheet.procedures[i].workflowEvidence);
    assert.deepEqual(row.untyped.outgoing, worksheet.procedures[i].relatedProcedureIds);
    assert.deepEqual(row.untyped.incoming, ids(candidates.filter(c => c.untyped.outgoing.includes(row.id))));
    assert.equal(row.impact.completeness, "unknown");
    assert(row.familyReviews.every(r => r.applicability === "open"));
  }
  for (const row of [...candidates, ...obligations]) assert.deepEqual(row.optionReview,
    {enumeration:"open", applicability:"open", evidence:"open"});
});

test("movement exposes consumers and interaction paths without reversing a blocker", () => {
  const reopened = coverage(reopenCurbConflict(data));
  const view = focus(reopened, ["movement.phase-distance", "movement.phase-order"]);
  const [distance, order] = view.candidates;
  assert.deepEqual(order.facetIds, ["order", "distance"]);
  assert.deepEqual(distance.impact.owners, ["allowance"]);
  assert.deepEqual(distance.impact.downstream, ["contact-control", "contact-followup", "curb-contact"]);
  assert.deepEqual(distance.impact.viaInteractions, ["classify-hazard", "phase-order"]);
  assert.deepEqual(distance.impact.blockedOwners, []);
  assert.deepEqual(distance.impact.conflictsInRecheck, ["classic.curb-hazard"]);
  assert.deepEqual(view.sourceConflicts[0].candidates.map(c => c.pdfPage), [15, 62]);
  assert.equal(view.sourceConflicts[0].status, "unresolved");
  const ruled = focus(report, ["movement.phase-distance", "terrain.high-curb-contact"]);
  assert.deepEqual(ruled.candidates.map(c => c.impact.blockedOwners), [[], []]);
  assert.equal(ruled.sourceConflicts[0].ruling.difficulty, 3);
  const crash = focus(reopened, ["handling.crash-classification"]);
  assert.deepEqual(crash.candidates[0].impact.blockedOwners, ["contact-followup"]);
  assert.deepEqual(crash.candidates[0].impact.recheckProcedures, ["contact-followup"]);
  assert.equal(crash.pilot[0].proposedOwner, null);
});

test("simultaneous declaration has an option lead but only untyped references", () => {
  const view = focus(report, ["combat.phase-fire-declaration"]);
  const [row] = view.candidates;
  assert.equal(row.allocation, "unallocated");
  assert(row.untyped.outgoing.includes("damage.record-resources"));
  assert.equal(view.options[0].group, row.id);
  assert.equal(view.options[0].status, "provisional");
  assert.deepEqual(view.graph, []);
  assert.deepEqual(view.facets, []);
  assert.equal(row.impact.completeness, "unknown");
});

test("all option links and facet variants retain separate pending reviews", () => {
  assert.equal(report.options.length, 17);
  const links = report.options.flatMap(o => o.links.map(link => [o.group, link.candidate]));
  assert.deepEqual(links.sort(), data.target.optionReview.map(r => [r.group, r.candidate]).sort());
  const shared = report.options.find(o => o.group === "collision.occupant-concussion");
  assert.equal(shared.links.length, 3);
  assert(shared.links.every(l => l.applicability === "open" && l.evidence === "open"));
  assert.deepEqual(shared.variantReview, {enumeration:"open", applicability:"open", evidence:"open"});
  assert.equal(report.summary.proposedVariants, 24);
  for (const [i, f] of report.facets.entries()) {
    assert.deepEqual(ids(f.variants), data.register.facets[i].variants);
    assert(f.variants.every(v => v.applicability === "open" && v.evidence === "open"));
  }
});

test("shared lifecycle stays an obligation, and catalogue links preserve distinct operations", () => {
  const view = focus(report, ["character.temporary-effects"]);
  assert.deepEqual(view.candidates, []);
  assert.equal(view.obligations[0].kind, "shared-lifecycle");
  assert.equal(view.obligations[0].affectedCandidateIds.length, 5);
  assert.deepEqual(ids(view.pilot), ["pilot.temporary-effects-question"]);
  const portable = focus(report, ["equipment.fire-extinguishers"]);
  assert.deepEqual(portable.candidates[0].impact.recheckEntries, ["portable"]);
  assert.deepEqual(portable.entries[0].operations, ["portable-use", "portable-refill"]);
  assert.equal(portable.entries[0].checked, false);
});

test("refuse incomplete queries and changed inputs before reporting", () => {
  assert.throws(() => focus(report, []), /unique/);
  assert.throws(() => focus(report, ["movement.phase-order", "bad"]), /Unknown/);
  assert.throws(() => focus(report, ["movement.phase-order", "movement.phase-order"]), /unique/);
  const stale = structuredClone(data);
  stale.target.optionReview.pop();
  assert.throws(() => coverage(stale), /target revision/);
  const concealed = structuredClone(data);
  concealed.register.facets[0].variants.pop();
  assert.throws(() => coverage(concealed), /Discovery revision/);
});

test("Markdown summarizes discovery and names outstanding work without conformance credit", () => {
  const output = markdown(report);
  assert.match(output, /No procedure is admitted/);
  assert.match(output, /337 candidates have no option lead/);
  assert.match(output, /1345 worksheet links remain untyped/);
  assert.match(output, /classic\.curb-hazard\*\* is settled by Sacha's ruling of 2026-12-24.*PDF pages 15, 62/);
  assert.match(markdown(coverage(reopenCurbConflict(data))), /awaits a signed ruling on PDF pages 15, 62/);
  assert.match(output, /allowance \| contact-control, contact-followup, curb-contact \| classify-hazard, phase-order/);
  assert.doesNotMatch(output, /%|undefined/);
  for (const row of report.obligations) assert(output.includes(row.id));
  for (const row of report.options) {
    assert(output.includes("| " + row.group + " | " + row.links.map(l => l.candidate).join(", ") + " |"));
  }
  for (const row of report.facets) assert(output.includes("| " + row.owner + " | " + row.id + " |"));
});
