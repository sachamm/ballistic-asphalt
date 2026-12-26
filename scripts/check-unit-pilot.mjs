// SPDX-License-Identifier: GPL-3.0-only
// Inert metadata validation only: no source, rule, equivalence or runtime signoff.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const nonempty=value=>typeof value==="string"&&value.trim().length>0;
const unique=values=>new Set(values).size===values.length;
const refKey=ref=>`${ref.kind}:${ref.id}`;
const hash=text=>createHash("sha256").update(text).digest("hex");
function fields(value,names,label) {
  assert(value&&typeof value==="object"&&!Array.isArray(value),`Expected ${label} object`);
  assert.deepEqual(Object.keys(value).sort(),[...names].sort(),`Unexpected ${label} fields`);
}
function refs(values,records,label) {
  assert(Array.isArray(values)&&values.length>0,`Missing ${label} references`);
  for(const ref of values) {
    fields(ref,["kind","id"],"reference");
    assert(["candidate","open-obligation"].includes(ref.kind)&&nonempty(ref.id),`Invalid ${label} reference`);
    assert(records.has(refKey(ref)),`Unknown or mistyped ${label} reference: ${refKey(ref)}`);
  }
  assert(unique(values.map(refKey)),`Duplicate ${label} reference`);
}

export function validateUnitPilot(pilot,{inventory,inventorySha256,policySha256}) {
  fields(pilot,["schemaVersion","license","licenseScope","status","policyRevision","policyPath","policySha256","profileId","sourceSha256","inventorySha256","denominatorFrozen","fullSourceEnumeration","totalProcedureCount","verifiedProcedureCount","coveragePercentage","limits","review","groups"],"pilot");
  assert.equal(pilot.schemaVersion,1);
  assert.equal(pilot.license,"GPL-3.0-only");
  assert.match(pilot.licenseScope,/docs\/licensing\.md/);
  assert.equal(pilot.status,"provisional");
  assert.equal(pilot.policyRevision,1);
  assert.equal(pilot.policyPath,"docs/classic-procedure-units.md");
  for(const [field,expected] of [["inventorySha256",inventorySha256],["policySha256",policySha256],["sourceSha256",inventory.sourceSha256]]) {
    assert(/^[a-f0-9]{64}$/.test(pilot[field]),`Invalid ${field}`);
    assert.equal(pilot[field],expected,`Stale or mismatched ${field}`);
  }
  assert.equal(pilot.profileId,inventory.profileId);
  assert.equal(inventory.denominatorFrozen,false);
  assert.equal(inventory.fullSourceEnumeration,false);
  for(const field of ["denominatorFrozen","fullSourceEnumeration"])assert.equal(pilot[field],false);
  for(const field of ["totalProcedureCount","verifiedProcedureCount","coveragePercentage"]) {
    assert.equal(pilot[field],null,`Pilot must not claim ${field}`);
    assert.equal(inventory[field],null,`Inventory must remain unfrozen: ${field}`);
  }
  assert(nonempty(pilot.limits));
  fields(pilot.review,["status","author","independentRulesChecker","independentStructureChecker","scope"],"review");
  assert.equal(pilot.review.status,"bounded-policy-and-pilot-review");
  for(const field of ["author","independentRulesChecker","independentStructureChecker","scope"])assert(nonempty(pilot.review[field]));
  const records=new Map([
    ...inventory.procedures.map(record=>[`candidate:${record.id}`,record]),
    ...inventory.openObligations.map(record=>[`open-obligation:${record.id}`,record])
  ]);
  assert(Array.isArray(pilot.groups)&&pilot.groups.length>0);
  const ids=new Set();
  function pilotId(value) {
    assert(typeof value==="string"&&/^pilot\.[a-z][a-z0-9-]*$/.test(value)&&!ids.has(value),`Invalid/duplicate pilot identity: ${value}`);
    assert(!inventory.procedures.some(record=>record.id===value)&&!inventory.openObligations.some(record=>record.id===value));
    ids.add(value);
  }
  for(const group of pilot.groups) {
    fields(group,["id","status","refs","facets"],"group");
    pilotId(group.id);
    assert.equal(group.status,"provisional");
    refs(group.refs,records,"group");
    assert(Array.isArray(group.facets)&&group.facets.length>0,`Missing facets: ${group.id}`);
    const groupRefs=new Set(group.refs.map(refKey)),usedRefs=new Set();
    for(const facet of group.facets) {
      fields(facet,["id","refs","disposition","pdfPages","proposedOwner","coverageObligations","ownerQuestion","limits"],"facet");
      pilotId(facet.id);
      refs(facet.refs,records,"facet");
      const allowedPages=new Set();
      for(const ref of facet.refs) {
        const key=refKey(ref);
        assert(groupRefs.has(key),`Facet reference outside group: ${key}`);
        usedRefs.add(key);
        for(const page of records.get(key).source.pdfPages)allowedPages.add(page);
      }
      assert(["unit-candidate","supporting-obligation","mixed-scope","overlap-review","open-obligation"].includes(facet.disposition),`Invalid facet disposition: ${facet.id}`);
      assert.equal(facet.disposition==="open-obligation",facet.refs.every(ref=>ref.kind==="open-obligation"),`Open obligations must remain separately typed: ${facet.id}`);
      assert(facet.refs.every(ref=>ref.kind==="candidate")||facet.refs.every(ref=>ref.kind==="open-obligation"),"Do not mix candidates and open obligations in a facet");
      assert.equal(facet.proposedOwner,null,"Canonical owners are unresolved in this pilot version");
      assert(Array.isArray(facet.pdfPages)&&facet.pdfPages.length>0&&unique(facet.pdfPages)
        &&facet.pdfPages.every(page=>Number.isSafeInteger(page)&&allowedPages.has(page)),`Invalid facet locators: ${facet.id}`);
      assert(Array.isArray(facet.coverageObligations)&&facet.coverageObligations.length>0&&unique(facet.coverageObligations)&&facet.coverageObligations.every(nonempty));
      assert(nonempty(facet.ownerQuestion)&&nonempty(facet.limits),`Missing facet bounds: ${facet.id}`);
    }
    assert.deepEqual([...usedRefs].sort(),[...groupRefs].sort(),`Unallocated review reference: ${group.id}`);
  }
  return {groups:pilot.groups.length,facets:pilot.groups.reduce((sum,group)=>sum+group.facets.length,0)};
}

export async function checkUnitPilot() {
  // Fixed local paths only; no reference traversal, imports or linked execution.
  const [pilotText,inventoryText,policyText]=await Promise.all([
    readFile(new URL("../docs/classic-unit-pilot.json",import.meta.url),"utf8"),
    readFile(new URL("../docs/classic-procedures.json",import.meta.url),"utf8"),
    readFile(new URL("../docs/classic-procedure-units.md",import.meta.url),"utf8")
  ]);
  const result=validateUnitPilot(JSON.parse(pilotText),{inventory:JSON.parse(inventoryText),inventorySha256:hash(inventoryText),policySha256:hash(policyText)});
  console.log(`Checked ${result.groups} provisional grouping records and ${result.facets} facets. No complete allocation, canonical unit, equivalence, denominator or source/runtime approval inferred.`);
  return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await checkUnitPilot();
