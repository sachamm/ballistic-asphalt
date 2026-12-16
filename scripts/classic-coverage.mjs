// SPDX-License-Identifier: GPL-3.0-only
// Derived discovery views only. No persisted decisions or admission path.
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {affected, checkTarget, loadRegister} from "./check-classic-register.mjs";

const distinct = values => [...new Set(values)].sort();
const ids = records => records.map(record => record.id);
const openReview = () => ({enumeration:"open", applicability:"open", evidence:"open"});

function impact(register, conflicts, owners) {
  const prerequisitesOnly = affected(register.procedures, owners, false);
  const closure = affected(register.procedures, owners);
  return {
    completeness:"unknown",
    owners,
    downstream:prerequisitesOnly.filter(id => !owners.includes(id)),
    viaInteractions:closure.filter(id => !prerequisitesOnly.includes(id)),
    recheckProcedures:closure,
    recheckCandidates:distinct(register.facets.filter(f => closure.includes(f.owner)).flatMap(f => f.candidates)),
    recheckEntries:ids(register.entries.filter(e => e.operations.some(id => closure.includes(id)))),
    blockedOwners:owners.filter(id => conflicts.some(c => c.blocked.includes(id))),
    conflictsInRecheck:ids(conflicts.filter(c => c.blocked.some(id => closure.includes(id))))
  };
}

export function coverage(data) {
  // Reconcile every pin and closed revision before deriving any view.
  const {register, files, target} = data;
  const checked = checkTarget(data);
  const {procedures, openObligations, sourceConflicts} = JSON.parse(files["docs/classic-procedures.json"]);
  const {groups} = JSON.parse(files["docs/classic-unit-pilot.json"]);
  const byId = new Map(procedures.map(p => [p.id, p]));
  const incoming = new Map(procedures.map(p => [p.id, []]));
  for (const row of procedures) {
    for (const id of row.relatedProcedureIds) {
      assert(byId.has(id), "Unknown worksheet reference " + id);
      incoming.get(id).push(row.id);
    }
  }
  const pilot = groups.flatMap(group => group.facets.map(({id, refs, pdfPages, disposition}) => ({
    id, group:group.id, refs, pdfPages, disposition,
    proposedOwner:register.facets.find(f => f.id === id)?.owner ?? null
  })));
  const pilotLinks = id => ids(pilot.filter(f => f.refs.some(ref => ref.id === id)));
  const ownersFor = candidates => distinct(register.facets.filter(f =>
    f.candidates.some(id => candidates.includes(id))).map(f => f.owner));
  const optionGroups = new Map(checked.applicability.map(row => [row.candidate, row.group]));
  const candidates = procedures.map(row => {
    const {id, scopeId, source, implementationStatus, contractStatus, implementationRefs = [],
      behavioralEvidence, workflowEvidence, unresolved, relatedProcedureIds, relatedObligationIds = []} = row;
    const facetIds = ids(register.facets.filter(f => f.candidates.includes(id)));
    const obligations = ids(openObligations.filter(o => o.affectedCandidateIds.includes(id)));
    assert.deepEqual(distinct(relatedObligationIds), distinct(obligations), "Obligation mismatch " + id);
    return {
      id, scopeId, source, contractStatus, implementationStatus, implementationRefs,
      behavioralEvidence, workflowEvidence, unresolved, enumerationReview:row.enumerationReview,
      allocation:facetIds.length ? "proposed" : "unallocated", facetIds, pilot:pilotLinks(id),
      obligations, conflicts:ids(sourceConflicts.filter(c => c.affectedCandidateIds.includes(id))),
      optionGroup:optionGroups.get(id), optionReview:openReview(),
      familyReviews:row.applicability.familyTargets.map(family => ({family, applicability:"open"})),
      untyped:{outgoing:relatedProcedureIds, incoming:incoming.get(id)},
      impact:impact(register, checked.conflicts, ownersFor([id]))
    };
  });
  const obligations = openObligations.map(({id, kind, source, status, affectedCandidateIds, limits}) => ({
    id, kind, source, status, affectedCandidateIds, limits, pilot:pilotLinks(id), optionReview:openReview(),
    // Affected candidates give review leads only. Never assign their owners to this obligation.
    affectedCandidateImpact:impact(register, checked.conflicts, ownersFor(affectedCandidateIds))
  }));
  const options = distinct(target.optionReview.map(r => r.group)).map(group => ({
    group, status:"provisional", variantReview:openReview(),
    links:candidates.filter(c => c.optionGroup === group).map(({id, source}) =>
      ({candidate:id, source, applicability:"open", evidence:"open"}))
  }));
  assert.equal(options.flatMap(o => o.links).length, target.optionReview.length);
  const facets = register.facets.map(({variants, ...facet}) => ({
    ...facet, variants:variants.map(id => ({id, applicability:"open", evidence:"open"}))
  }));
  const graph = register.procedures.map(node => ({
    ...node,
    consumers:ids(register.procedures.filter(p => p.requires.includes(node.id))),
    impact:impact(register, checked.conflicts, [node.id])
  }));
  const sections = distinct(candidates.map(c => c.scopeId)).map(scopeId => {
    const rows = candidates.filter(c => c.scopeId === scopeId);
    return {scopeId, candidates:rows.length,
      partial:rows.filter(c => c.implementationStatus === "partially-mapped").length,
      unallocated:rows.filter(c => c.allocation === "unallocated").length,
      withoutOptionLead:rows.filter(c => c.optionGroup === null).length};
  });
  const summary = {
    target:checked.id, targetSha256:checked.targetSha256, registerSha256:target.registerSha256,
    counts:register.counts, sections, provisionalGroups:options.length, optionLinks:target.optionReview.length,
    gaps:{
      unallocated:candidates.filter(c => !c.facetIds.length).length,
      withoutOptionLead:candidates.filter(c => c.optionGroup === null).length,
      withoutBehavioralEvidence:candidates.filter(c => !c.behavioralEvidence.length).length,
      withoutWorkflowEvidence:candidates.filter(c => !c.workflowEvidence.length).length,
      openObligations:ids(obligations), uncheckedEntries:ids(register.entries.filter(e => !e.checked))
    },
    proposedProcedures:graph.length, proposedFacets:facets.length,
    proposedVariants:facets.flatMap(f => f.variants).length,
    unallocatedPilot:ids(pilot.filter(f => !f.proposedOwner)),
    untypedReferences:candidates.reduce((sum, c) => sum + c.untyped.outgoing.length, 0),
    conflicts:checked.conflicts, openGates:checked.openGates,
    frozenTotals:null, admitted:checked.admitted
  };
  return {summary, corrections:target.corrections, candidates, obligations, pilot, graph, facets,
    options, entries:register.entries, sourceConflicts};
}

// Select review starting points explicitly. The request itself is never a graph edge.
export function focus(report, requested) {
  assert(requested.length && distinct(requested).length === requested.length, "Expected unique IDs");
  const candidates = report.candidates.filter(c => requested.includes(c.id));
  const obligations = report.obligations.filter(o => requested.includes(o.id));
  assert.equal(candidates.length + obligations.length, requested.length, "Unknown candidate or obligation");
  const reviews = [...candidates.map(c => c.impact), ...obligations.map(o => o.affectedCandidateImpact)];
  const procedures = distinct(reviews.flatMap(r => r.recheckProcedures));
  const records = [...candidates, ...obligations];
  return {
    summary:report.summary, candidates, obligations,
    pilot:report.pilot.filter(f => records.some(r => r.pilot.includes(f.id))),
    graph:report.graph.filter(n => procedures.includes(n.id)),
    facets:report.facets.filter(f => procedures.includes(f.owner)),
    options:report.options.filter(o => candidates.some(c => c.optionGroup === o.group)),
    entries:report.entries.filter(e => e.operations.some(id => procedures.includes(id))),
    sourceConflicts:report.sourceConflicts.filter(c => reviews.some(r => r.conflictsInRecheck.includes(c.id)))
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const report = coverage(await loadRegister());
  const view = !args.length ? report.summary :
    args.length === 1 && args[0] === "--all" ? report : focus(report, args);
  console.log(JSON.stringify(view, null, 2));
}
