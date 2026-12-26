// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {validateUnitPilot} from "../scripts/check-unit-pilot.mjs";
import {readWorksheet} from "../scripts/classic-worksheet.mjs";

const [pilotText,inventoryText,policyText]=await Promise.all([
  readFile(new URL("../docs/classic-unit-pilot.json",import.meta.url),"utf8"),
  readWorksheet(),
  readFile(new URL("../docs/classic-procedure-units.md",import.meta.url),"utf8")
]);
const pilot=JSON.parse(pilotText),inventory=JSON.parse(inventoryText);
const hash=text=>createHash("sha256").update(text).digest("hex");
const context={inventory,inventorySha256:hash(inventoryText),policySha256:hash(policyText)};

test("grouping pilot validates without changing source candidates or assigning owners",()=>{
  const before=JSON.stringify({pilot,inventory});
  assert.deepEqual(validateUnitPilot(pilot,context),{groups:8,facets:17});
  assert.equal(JSON.stringify({pilot,inventory}),before);
  assert.equal(pilot.groups.at(-1).refs[0].kind,"open-obligation");
});

const malformed=[
  ["frozen denominator",p=>p.denominatorFrozen=true],
  ["complete enumeration",p=>p.fullSourceEnumeration=true],
  ["total procedure claim",p=>p.totalProcedureCount=8],
  ["verified procedure claim",p=>p.verifiedProcedureCount=1],
  ["percentage claim",p=>p.coveragePercentage=0],
  ["final classification",p=>p.groups[0].status="approved"],
  ["stale inventory",p=>p.inventorySha256="0".repeat(64)],
  ["stale policy",p=>p.policySha256="0".repeat(64)],
  ["wrong source",p=>p.sourceSha256="0".repeat(64)],
  ["unknown candidate",p=>p.groups[0].refs[0].id="collision.not-enumerated"],
  ["mistyped open obligation",p=>p.groups.at(-1).refs[0].kind="candidate"],
  ["duplicate group identity",p=>p.groups[1].id=p.groups[0].id],
  ["procedure identity as group",p=>p.groups[0].id="collision.mass-modifier"],
  ["duplicate facet identity",p=>p.groups[0].facets[1].id=p.groups[0].facets[0].id],
  ["duplicate review reference",p=>p.groups[0].refs.push({...p.groups[0].refs[0]})],
  ["facet outside group",p=>p.groups[0].facets[0].refs=[{kind:"candidate",id:"equipment.ramplate"}]],
  ["unused group reference",p=>p.groups[0].refs.push({kind:"candidate",id:"equipment.ramplate"})],
  ["invented owner",p=>p.groups[0].facets[0].proposedOwner="collision.mass-modifier"],
  ["unscoped locator",p=>p.groups[0].facets[0].pdfPages=[64]],
  ["missing coverage obligation",p=>p.groups[0].facets[0].coverageObligations=[]],
  ["missing owner question",p=>p.groups[0].facets[0].ownerQuestion=" "],
  ["unbounded facet",p=>p.groups[0].facets[0].limits=""],
  ["completed disposition",p=>p.groups[0].facets[0].disposition="implemented"],
  ["open obligation as unit",p=>p.groups.at(-1).facets[0].disposition="unit-candidate"],
  ["hidden completion field",p=>p.groups[0].facets[0].verified=true],
  ["omitted review scope",p=>delete p.review.scope],
  ["alternate reference path",p=>p.policyPath="../external-policy.md"]
];
for(const [name,mutate] of malformed)test(`grouping pilot rejects ${name} without mutating inputs`,()=>{
  const invalid=structuredClone(pilot);mutate(invalid);
  const before=JSON.stringify({invalid,inventory});
  assert.throws(()=>validateUnitPilot(invalid,context));
  assert.equal(JSON.stringify({invalid,inventory}),before);
});
