// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {affected, checkContext, compareFooters, compareLocators, ledgerRows, loadRegister, reconcile} from "../scripts/check-classic-register.mjs";
import {reopenCurbConflict} from "./support/classic-register.mjs";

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
  assert.equal(report.ledger, null);
  assert.equal(report.footers, null);
  assert.deepEqual(report.conflicts, [{
    id: "classic.curb-hazard", status: "ruled", direct: ["classify-hazard", "curb-contact"], blocked: []
  }]);
});

test("a conflict marked ruled needs its recorded ruling", () => {
  const copy = reopenCurbConflict(data);
  const worksheet = JSON.parse(copy.files["docs/classic-procedures.json"]);
  worksheet.sourceConflicts[0].status = "ruled";
  const text = JSON.stringify(worksheet);
  const pilot = JSON.parse(copy.files["docs/classic-unit-pilot.json"]);
  pilot.inventorySha256 = createHash("sha256").update(text).digest("hex");
  copy.files["docs/classic-procedures.json"] = text;
  copy.files["docs/classic-unit-pilot.json"] = JSON.stringify(pilot);
  assert.throws(() => reconcile(copy), /Ruling missing/);
});

test("an unresolved conflict blocks its owners and everything downstream", () => {
  assert.deepEqual(reconcile(reopenCurbConflict(data)).conflicts, [{
    id: "classic.curb-hazard", status: "unresolved", direct: ["classify-hazard", "curb-contact"],
    blocked: ["classify-hazard", "contact-control", "contact-followup", "curb-contact"]
  }]);
});

test("edits to living project files are reported as drift and do not stop discovery", () => {
  const moved = structuredClone(data);
  moved.files["module/data/equipment.mjs"] += " ";
  const {drift, ...report} = reconcile(moved);
  assert(drift.includes("module/data/equipment.mjs"));
  const {drift: before, ...original} = reconcile(data);
  assert.deepEqual(report, original);
  assert(!before.includes("docs/classic-source-manifest.json"));
});

test("a changed allowance reopens its interaction partner and downstream contact chain", () => {
  const nodes = data.register.procedures;
  assert.deepEqual(affected(nodes, ["allowance"]),
    ["allowance", "classify-hazard", "contact-control", "contact-followup", "curb-contact", "phase-order"]);
  assert.deepEqual(affected(nodes, ["allowance"], false),
    ["allowance", "contact-control", "contact-followup", "curb-contact"]);
});

for (const [name, mutate, error] of [
  ["malformed later prerequisite", d => d.register.procedures[5].requires = null, /invalid prerequisite/],
  ["duplicate variants", d => d.register.facets[0].variants = ["same", "same"], /Invalid variants/],
  ["blank variant", d => d.register.facets[0].variants = [" "], /Invalid variants/],
  ["scalar variants", d => d.register.facets[0].variants = "wrong", /Invalid variants/],
  ["worksheet drift", d => d.files["docs/classic-procedures.json"] += " ", /Stale/],
  ["changed source manifest", d => d.files["docs/classic-source-manifest.json"] += " ", /Stale source manifest/],
  ["dropped pin", d => delete d.register.pins["docs/rule-audit.md"], /Pinned file list/],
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
  assert.throws(() => checkContext(null, {}), /Missing/);
  assert.throws(() => checkContext(undefined, {}), /Missing/);
});

test("footer observations preserve gaps and cannot override the ledger", () => {
  const original = new Map([[1, null], [2, [2]], [3, null]]);
  const seen = new Map(original).set(3, [3]);
  assert.deepEqual(compareFooters(original, seen), {added:[3], unverified:[1]});
  assert.equal(original.get(3), null);
  assert.throws(() => compareFooters(original, new Map(seen).set(2, null)), /Footer disagreement/);
  assert.throws(() => compareFooters(original, new Map(seen).set(2, [3])), /Footer disagreement/);
  assert.throws(() => compareFooters(original, new Map(seen).set(3, [2])), /Unexpected footer/);
  assert.throws(() => compareFooters(original, new Map()), /Unexpected footer/);
  assert.throws(() => reconcile(data, undefined, Buffer.from("{}")), /requires ledger/);
});

test("explicit ledger input must match revision, publication and full page index", () => {
  const source = {id:"demo", sha256:"synthetic", pdfPages:2};
  const rows = [
    {pdfPage:1, printedPages:[1]},
    {pdfPage:2, printedPages:null}
  ];
  const load = (pageAudit, sourceSha256 = source.sha256) => {
    const bytes = Buffer.from(JSON.stringify({
      publications:[{id:source.id, sourceSha256, pdfPages:2, pageAudit}]
    }));
    return ledgerRows(bytes, createHash("sha256").update(bytes).digest("hex"), source);
  };
  assert.throws(() => reconcile(data, Buffer.from("{}")), /Stale external ledger/);
  assert.throws(() => load(rows, "other"), /Ledger source mismatch/);
  assert.throws(() => load([rows[0], rows[0]]), assert.AssertionError);
  assert.throws(() => load([rows[0], {...rows[1], pdfPage:3}]), /Missing PDF index/);
  const records = [{id:"a", pdfPages:[1]}, {id:"b", pdfPages:[1, 2]}, {id:"c", pdfPages:[2]}];
  assert.deepEqual(compareLocators(records, load(rows)), {
    total:3, allMapped:1, gaps:[{id:"b", unmapped:[2]}, {id:"c", unmapped:[2]}]
  });
  assert.throws(() => compareLocators(records, load([rows[0], {...rows[1], printedPages:[1]}])),
    /Printed locator mismatch for b PDF 2/);
});
