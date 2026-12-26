// SPDX-License-Identifier: GPL-3.0-only
// Structural checks for the partial original specification, not source signoff.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {checkFactRecord} from "./check-classic-facts.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const inventory=JSON.parse(await readFile(new URL("../docs/classic-procedures.json",import.meta.url),"utf8"));
const manifest=JSON.parse(await readFile(new URL("../docs/classic-source-manifest.json",import.meta.url),"utf8"));
const text=value=>typeof value==="string"&&value.trim().length>0;
const id=value=>text(value)&&/^[a-z][a-z0-9]*(?:\.[a-z0-9-]+)+$/.test(value);
const unique=values=>new Set(values).size===values.length;
const pages=values=>Array.isArray(values)&&values.length>0&&unique(values)&&values.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=manifest.source.pdfPages);
// References are inert repository metadata. Never import or execute a linked file.
const referencePath=value=>text(value)&&!path.isAbsolute(value)&&!value.includes("\\")&&!value.includes(":")
  &&/^(?:module|tests|docs)\//.test(value)&&value.split("/").every(segment=>segment!=="."&&segment!==".."&&segment!=="");
const headings=source=>source.split(/\r?\n/).filter(line=>/^#{1,6} /.test(line)).map(line=>line.replace(/^#{1,6} /,"").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu,"").trim().replace(/\s/g,"-"));
async function checkReference(reference,record,{kinds,summary=false}={}) {
  assert(reference&&referencePath(reference.path),`Invalid reference path: ${record.id}`);
  assert(text(reference.scope)&&text(reference.limits),`Missing reference bounds: ${record.id}`);
  if(kinds)assert(kinds.includes(reference.kind),`Invalid evidence kind: ${record.id}`);
  const source=await readFile(path.join(root,reference.path),"utf8");
  if(reference.anchor!==undefined) {
    assert(reference.path.endsWith(".md")&&text(reference.anchor),`Invalid anchor: ${record.id}`);
    assert(headings(source).includes(reference.anchor),`Missing reference heading: ${record.id} / ${reference.anchor}`);
  }
  if(summary) {
    assert(reference.path.startsWith("docs/")&&reference.path.endsWith(".md")&&text(reference.anchor),`Live observations must link an anchored summary: ${record.id}`);
    assert(Array.isArray(reference.externalArtifacts)&&reference.externalArtifacts.length>0&&unique(reference.externalArtifacts)
      &&reference.externalArtifacts.every(value=>text(value)&&/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value)),`Use external artifact basenames only: ${record.id}`);
  } else if(kinds)assert(reference.path.startsWith("tests/")&&reference.path.endsWith(".test.mjs"),`Behavioral reference must identify a test file: ${record.id}`);
}
assert.equal(inventory.schemaVersion,1);
assert.equal(inventory.license,"GPL-3.0-only");
assert.match(inventory.licenseScope,/docs\/licensing\.md/);
assert.equal(inventory.profileId,manifest.source.id);
assert.equal(inventory.sourceManifestId,manifest.id);
assert.equal(inventory.sourceSha256,manifest.source.sha256);
// Deliberately support only an unfrozen candidate inventory at this stage.
// Extend this contract through review before introducing completion claims.
assert(inventory.status.startsWith("partial-"));
assert.equal(inventory.denominatorFrozen,false);
assert.equal(inventory.fullSourceEnumeration,false);
for(const field of ["verifiedProcedureCount","totalProcedureCount","coveragePercentage"])assert.equal(inventory[field],null,`Do not infer ${field} from a partial inventory.`);
assert(text(inventory.limits)&&text(inventory.groupingStatus)&&text(inventory.relationGraphStatus));
assert(pages(inventory.enumerationPass.pdfPages));
for(const field of ["supportingReferencePdfPages","conflictReferencePdfPages"])if(inventory.enumerationPass[field])assert(pages(inventory.enumerationPass[field]));
const allowedPages=new Set([...(inventory.enumerationPass.pdfPages??[]),...(inventory.enumerationPass.supportingReferencePdfPages??[]),...(inventory.enumerationPass.conflictReferencePdfPages??[])]);
assert(Array.isArray(inventory.sourceScopeRefs)&&unique(inventory.sourceScopeRefs.map(scope=>scope.id)));
const scopes=new Map(inventory.sourceScopeRefs.map(scope=>{assert(id(scope.id)&&pages(scope.pdfPages));return [scope.id,new Set(scope.pdfPages)];}));
assert(Array.isArray(inventory.procedures)&&inventory.procedures.length>0);
const ids=new Set();
for(const record of inventory.procedures) {
  assert(id(record.id)&&!ids.has(record.id),`Invalid/duplicate candidate: ${record.id}`);ids.add(record.id);
  assert(scopes.has(record.scopeId),`Unknown primary scope: ${record.id}`);
  assert.equal(record.source.publication,manifest.source.id);
  assert(pages(record.source.pdfPages)&&record.source.pdfPages.every(n=>allowedPages.has(n)),`Invalid locator: ${record.id}`);
  assert(record.source.pdfPages.some(n=>scopes.get(record.scopeId).has(n)),`No primary-scope locator: ${record.id}`);
  if(record.source.printedPages!==null)assert(pages(record.source.printedPages),`Invalid printed locator: ${record.id}`);
  assert(text(record.summary));
  assert.equal(record.applicability.profileId,inventory.profileId);
  assert(Array.isArray(record.applicability.familyTargets)&&record.applicability.familyTargets.length>0&&unique(record.applicability.familyTargets));
  assert(record.applicability.familyTargets.every(f=>["car","cycle","trike","pedestrian"].includes(f)));
  assert(text(record.applicability.familyRestrictions)&&text(record.applicability.options));
  assert(Array.isArray(record.unresolved)&&record.unresolved.every(text));
  assert(Array.isArray(record.relatedProcedureIds)&&unique(record.relatedProcedureIds)&&record.relatedProcedureIds.every(id));
  assert(!record.relatedProcedureIds.includes(record.id),`Self-related candidate: ${record.id}`);
  if(record.relatedObligationIds!==undefined)assert(Array.isArray(record.relatedObligationIds)&&unique(record.relatedObligationIds)&&record.relatedObligationIds.every(id),`Invalid obligation references: ${record.id}`);
  assert.equal(record.contractStatus,"pending-complete-contract");
  assert(["not-mapped","partially-mapped"].includes(record.implementationStatus));
  for(const field of ["behavioralEvidence","workflowEvidence"])assert(Array.isArray(record[field]));
  if(record.implementationStatus==="not-mapped") {
    for(const field of ["implementationRefs","behavioralEvidence","workflowEvidence"])assert.deepEqual(record[field]??[],[],`Unmapped candidate cannot claim ${field}: ${record.id}`);
  } else {
    assert(Array.isArray(record.implementationRefs)&&record.implementationRefs.length>0,`Mapped candidate needs implementation bounds: ${record.id}`);
    for(const reference of record.implementationRefs)await checkReference(reference,record);
    for(const reference of record.behavioralEvidence)await checkReference(reference,record,{kinds:["bounded-source-oracle","alpha-characterization","mocked-workflow"]});
    for(const reference of record.workflowEvidence)await checkReference(reference,record,{kinds:["recorded-live-observation-summary"],summary:true});
  }
  assert(["procedure-candidate","umbrella-candidate","representation-candidate","governance-candidate"].includes(record.enumerationKind));
  assert(["author-candidate","bounded-locator-and-content-review"].includes(record.enumerationReview.status));
  assert(text(record.enumerationReview.author));
  if(record.enumerationReview.status!=="author-candidate")assert(text(record.enumerationReview.independentChecker)&&text(record.enumerationReview.scope));
}
// Fact lists live in the external library; this checks their pin, not their content.
checkFactRecord(inventory);
const unresolved=[...new Set(inventory.procedures.flatMap(r=>r.relatedProcedureIds))].filter(id=>!ids.has(id)).sort();
assert.deepEqual(inventory.unenumeratedRelatedIds,unresolved,"Keep known related-ID gaps explicit.");
// Open source/workflow questions are not procedures or completed denominator units.
assert(Array.isArray(inventory.openObligations)&&unique(inventory.openObligations.map(o=>o.id)));
const obligationIds=new Set(inventory.openObligations.map(o=>o.id));
for(const record of inventory.procedures)for(const related of record.relatedObligationIds??[])assert(obligationIds.has(related),`Unknown obligation: ${record.id} / ${related}`);
for(const obligation of inventory.openObligations) {
  assert(id(obligation.id)&&!ids.has(obligation.id),`Invalid/procedure-overlapping obligation: ${obligation.id}`);
  assert(["unresolved-source","shared-lifecycle"].includes(obligation.kind)&&obligation.status==="open",`Invalid open obligation kind/state: ${obligation.id}`);
  assert(text(obligation.summary)&&text(obligation.limits),`Missing obligation bounds: ${obligation.id}`);
  assert.equal(obligation.source.publication,manifest.source.id);
  assert(pages(obligation.source.pdfPages)&&obligation.source.pdfPages.every(n=>allowedPages.has(n)),`Invalid obligation locator: ${obligation.id}`);
  if(obligation.source.printedPages!==null)assert(pages(obligation.source.printedPages),`Invalid obligation printed locator: ${obligation.id}`);
  assert(text(obligation.review.author)&&text(obligation.review.scope),`Missing obligation review bounds: ${obligation.id}`);
  assert(["author-candidate","bounded-locator-and-content-review"].includes(obligation.review.status));
  if(obligation.review.status!=="author-candidate")assert(text(obligation.review.independentChecker));
  const affected=inventory.procedures.filter(r=>r.relatedObligationIds?.includes(obligation.id)).map(r=>r.id).sort();
  assert(affected.length>0,`Unreferenced obligation: ${obligation.id}`);
  assert.deepEqual(obligation.affectedCandidateIds,affected,`Keep obligation backreferences exact and sorted: ${obligation.id}`);
}
assert(Array.isArray(inventory.sourceConflicts)&&unique(inventory.sourceConflicts.map(c=>c.id)));
for(const conflict of inventory.sourceConflicts) {
  assert(id(conflict.id)&&["unresolved","ruled"].includes(conflict.status)&&text(conflict.limits));
  assert(Array.isArray(conflict.candidates)&&conflict.candidates.length>=2);
  // A ruling is a recorded project decision. It keeps both printed values.
  if(conflict.status==="ruled") {
    const {owner,date,difficulty,reference,choice}=conflict.ruling??{};
    assert([owner,reference,choice].every(text)&&/^\d{4}-\d{2}-\d{2}$/.test(date),`Incomplete ruling: ${conflict.id}`);
    assert(Number.isSafeInteger(difficulty)&&conflict.candidates.some(c=>c.difficulty===difficulty),`Ruling outside the recorded readings: ${conflict.id}`);
  } else assert.equal(conflict.ruling,undefined,`Ruling on an open conflict: ${conflict.id}`);
  for(const candidate of conflict.candidates) {
    assert(pages([candidate.pdfPage])&&allowedPages.has(candidate.pdfPage));
    if(candidate.printedPage!==null)assert(pages([candidate.printedPage]));
    assert(Number.isSafeInteger(candidate.difficulty)&&candidate.difficulty>=0);
  }
  assert(Array.isArray(conflict.affectedCandidateIds)&&conflict.affectedCandidateIds.length>0&&unique(conflict.affectedCandidateIds)&&conflict.affectedCandidateIds.every(id=>ids.has(id)));
}
// A reread corrects facts. It must not read as signoff or a complete enumeration.
const reread=inventory.sourceReread;
assert(text(reread.reviewer)&&/^\d{4}-\d{2}-\d{2}$/.test(reread.date)&&text(reread.scope)&&text(reread.limits),"Missing source reread bounds");
assert.equal(reread.sourceSha256,inventory.sourceSha256,"Source reread of another file");
const [firstPage,lastPage]=reread.pdfPageRange;
assert(firstPage<=lastPage&&pages([firstPage,lastPage])&&[firstPage,lastPage].every(n=>allowedPages.has(n)),"Invalid source reread pages");
assert(Number.isSafeInteger(reread.candidates)&&reread.candidates>0&&reread.candidates<=ids.size,"Invalid source reread count");
const reworded=[...reread.corrected,...reread.extended];
assert(unique(reworded)&&reworded.every(id=>ids.has(id)),"Invalid source reread candidates");
console.log(`Checked ${ids.size} unfrozen inventory candidates and scoped reference paths; ${unresolved.length} undeclared related procedure IDs and ${obligationIds.size} open source/workflow obligations. Links establish neither execution nor signoff. No coverage percentage or runtime approval inferred.`);
