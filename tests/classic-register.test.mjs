// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {affected, checkContext, loadRegister, reconcile} from "../scripts/check-classic-register.mjs";

const data = await loadRegister();
test("the v1 discovery baseline reconciles without admitting any procedure", () => {
  const report = reconcile(data);
  assert.deepEqual(report.counts, {
    pdfIndices: 64, matchingCorrections: 9, candidates: 356, partiallyMapped: 16,
    openByKind: {"unresolved-source": 3, "shared-lifecycle": 1}, groups: 8, pilotFacets: 17
  });
  assert.equal(report.outsideSlice.length, 342);
  assert.equal(report.unresolvedPilot.length, 13);
  assert.equal(report.open.length, 4);
  assert.deepEqual(report.admitted, []);
  assert.deepEqual(report.conflicts, [{
    id: "classic.curb-hazard", direct: ["classify-hazard", "curb-contact"],
    blocked: ["classify-hazard", "contact-control", "contact-followup", "curb-contact"]
  }]);
});

test("a changed allowance reopens its interaction partner and downstream contact chain", () => {
  const nodes = data.register.procedures;
  assert.deepEqual(affected(nodes, ["allowance"]),
    ["allowance", "classify-hazard", "contact-control", "contact-followup", "curb-contact", "phase-order"]);
  assert.deepEqual(affected(nodes, ["allowance"], false),
    ["allowance", "contact-control", "contact-followup", "curb-contact"]);
});

for (const [name, mutate, error] of [
  ["worksheet drift", d => d.files["docs/classic-procedures.json"] += " ", /Stale/],
  ["unmatched mapping count", d => d.register.counts.partiallyMapped++, /Baseline counts/],
  ["unchecked ledger revision", d => d.register.externalLedgerSha256 = "0".repeat(64), /revision changed/],
  ["coverage credit", d => d.register.coveragePercentage = 100, /Unsupported/],
  ["movement rows as complete", d => d.register.procedures[1].approved = true, /Unsupported/],
  ["default curb precedence", d => d.register.precedence = {"classic.curb-hazard": 15}, /Unsupported/],
  ["prerequisite cycle", d => d.register.procedures[0].requires.push("allowance"), /cycle/],
  ["unknown interaction", d => d.register.procedures[0].interacts.push("missing"), /Unknown interaction/],
  ["hidden contact dependency", d => d.register.procedures[4].requires.pop(), /revision changed/],
  ["unowned facet", d => d.register.facets[0].owner = null, /single owner/],
  ["competing owners", d => d.register.facets[0].owner = ["allowance", "phase-order"], /single owner/],
  ["repeated facet", d => d.register.facets.push({...d.register.facets[0], owner:"trip"}), /Duplicate ID/],
  ["open obligation as candidate", d => d.register.facets[0].candidates.push("campaign.vehicle-recovery"), /Unknown candidate/],
  ["concealed stop history", d => d.register.facets[2].variants.pop(), /revision changed/],
  ["lost pilot consumer", d => d.register.facets[11].candidates.pop(), /Pilot links/],
  ["live trip total", d => d.register.facets[7].variants = ["live-total"], /revision changed/],
  ["settlement as campaign approval", d => d.register.facets[10].scope = "campaign", /Unsupported/],
  ["helper as procedure", d => d.register.procedures.push({id:"lookup", requires:[], interacts:[]}), /without facets/],
  ["checked entry with no use", d => Object.assign(d.register.entries[0], {checked:true, operations:[]}), /Orphaned/],
  ["entry check treated as approval", d => d.register.entries[0].checked = true, /review pending/]
]) {
  test("reject " + name, () => {
    const copy = structuredClone(data);
    mutate(copy);
    assert.throws(() => reconcile(copy), error);
  });
}

test("no mid-phase option, profile, ruling or installed definition changes", () => {
  const saved = {profile:"sample", options:[], rulings:{}, definitions:{installed:"revision-1"}};
  checkContext(saved, structuredClone(saved));
  for (const patch of [{profile:"later"}, {options:["changed"]}, {rulings:{override:true}},
    {definitions:{installed:"revision-2"}}]) {
    assert.throws(() => checkContext(saved, {...saved, ...patch}), /Mixed/);
  }
  assert.throws(() => checkContext({}, {}), /Missing/);
});
