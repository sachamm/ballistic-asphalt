// SPDX-License-Identifier: GPL-3.0-only
// Inert format-2 evidence consistency checks, not planner/source certification.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const text=value=>typeof value==="string"&&value.length>0;
const hash=value=>createHash("sha256").update(value).digest("hex");
const sha=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
const unique=values=>new Set(values).size===values.length;
const expectedModes=["admission-and-snapshot-gather:document-backed","normalized-plan:fresh-snapshot","normalized-plan:reused-snapshot","normalized-preview-result:fresh-snapshot","normalized-preview-result:reused-snapshot","cpu-graphic-submission:prepared-input","full-preview:document-backed"].sort();
const safePath=value=>text(value)&&/^[A-Za-z0-9._/-]+$/.test(value)&&value.split("/").every(part=>part!==""&&part!=="."&&part!=="..");
const documentId=value=>typeof value==="string"&&/^[A-Za-z0-9]{16}$/.test(value);

export function validateMovementBenchmark(result) {
  assert.equal(result.schemaVersion,2);
  assert.equal(result.completed,true,"Only a fully completed attempt can pass");
  assert.equal(result.stage,"complete");assert(text(result.startedAt)&&Number.isFinite(Date.parse(result.startedAt)));
  assert(text(result.world)&&result.world.startsWith("ba-p0-"));
  assert(!Object.hasOwn(result,"failure"),"A failed attempt cannot pass");
  assert(typeof result.commit==="string"&&/^[a-f0-9]{40}$/.test(result.commit));
  assert.equal(result.archive.commit,result.commit);
  assert(text(result.archive.version));
  for(const artifact of [result.archive.package,result.archive.source])assert(typeof artifact.file==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]*\.zip$/.test(artifact.file)&&sha(artifact.sha256));
  for(const field of ["harnessSha256","fixtureSourceSha256","checkerSha256"])assert(sha(result[field]));
  assert.equal(result.sourceRechecked,true);
  assert.equal(result.warmups,20);assert.equal(result.samples,200);assert.equal(result.percentiles,"nearest rank");
  assert.deepEqual(result.referenceViewport,{width:1280,height:900});
  for(const field of ["browser","node","os","cpu","foundry","scope"])assert(text(result[field]));
  assert(Number.isSafeInteger(result.logicalCpus)&&result.logicalCpus>0&&Number.isSafeInteger(result.memoryBytes)&&result.memoryBytes>0);
  assert(Array.isArray(result.pageErrors)&&result.pageErrors.length===0);
  for(const field of ["cleanupErrors","fixtureCleanupErrors","postflightErrors"])assert(Array.isArray(result[field])&&result[field].length===0);
  const files=result.archive.files;
  assert(Array.isArray(files)&&files.length>0&&unique(files.map(row=>row.path)));
  for(const row of files)assert(safePath(row.path)&&sha(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>=0);
  for(const path of ["system.json","ballistic-asphalt.mjs","module/services/gameplay.mjs","module/rules/move-plan.mjs","LICENSE"])assert(files.some(row=>row.path===path));
  const manifest=new Map(files.map(row=>[row.path,row]));
  assert(Array.isArray(result.servedChecks)&&result.servedChecks.length===4);
  const servedKeys=[];
  for(const check of result.servedChecks) {
    assert(["gm","owner"].includes(check.audience)&&["before","after"].includes(check.stage));servedKeys.push(`${check.audience}:${check.stage}`);
    const origin=new URL(check.origin);assert(["http:","https:"].includes(origin.protocol)&&origin.origin===check.origin&&!origin.username&&!origin.password);
    assert.equal(origin.hostname,check.audience==="gm"?"127.0.0.1":"localhost");
    assert(Array.isArray(check.files)&&check.files.length===files.length&&unique(check.files.map(row=>row.path)));
    for(const row of check.files) {
      assert(manifest.has(row.path));assert.equal(row.status,200);assert.equal(row.sameUrl,true);assert(!Object.hasOwn(row,"failure"));
      assert.equal(row.bytes,manifest.get(row.path).bytes);assert.equal(row.sha256,manifest.get(row.path).sha256);
    }
  }
  assert(unique(servedKeys));
  const gmOrigin=new URL(result.servedChecks.find(check=>check.audience==="gm").origin),ownerOrigin=new URL(result.servedChecks.find(check=>check.audience==="owner").origin);
  assert.equal(gmOrigin.port,ownerOrigin.port);assert.equal(gmOrigin.protocol,ownerOrigin.protocol);
  for(const audience of ["gm","owner"])assert.equal(new Set(result.servedChecks.filter(check=>check.audience===audience).map(check=>check.origin)).size,1,"Origin changed during measurement");
  assert(Array.isArray(result.clientLoads)&&result.clientLoads.length===2&&unique(result.clientLoads.map(row=>row.audience)));
  for(const row of result.clientLoads) {
    assert(["gm","owner"].includes(row.audience));assert.equal(row.gm,row.audience==="gm");
    assert(text(row.userId)&&row.system==="ballistic-asphalt"&&row.world===result.world&&row.version===result.foundry&&row.sceneId===row.activeSceneId);
    assert.equal(row.serviceWorkerControlled,false);assert.equal(row.httpCacheDisabledDuringReload,true);assert.equal(row.httpCacheRestoredBeforeWarmups,true);
  }
  assert(Array.isArray(result.runs)&&result.runs.length===4);
  assert(Array.isArray(result.fixtures)&&result.fixtures.length===2);
  const fixtureKeys=[],createdActors=[];
  for(const fixture of result.fixtures) {
    fixtureKeys.push(`${fixture.vehicles}:${fixture.hazards}`);
    assert(documentId(fixture.sceneId));
    assert(Array.isArray(fixture.actorIds)&&fixture.actorIds.length===fixture.vehicles+1&&unique(fixture.actorIds)&&fixture.actorIds.every(documentId));
    createdActors.push(...fixture.actorIds);
    assert(fixture.actorUuid.startsWith("Actor.")&&fixture.actorIds.includes(fixture.actorUuid.slice(6)));
    assert(fixture.tokenUuid.startsWith(`Scene.${fixture.sceneId}.Token.`)&&documentId(fixture.tokenUuid.slice(`Scene.${fixture.sceneId}.Token.`.length)));
  }
  assert.deepEqual(fixtureKeys.sort(),["12:100","48:400"]);assert(unique(result.fixtures.map(fixture=>fixture.sceneId))&&unique(createdActors));
  const groups=[];
  for(const group of result.runs) {
    const key=`${group.vehicles}:${group.hazards}:${group.audience}`;groups.push(key);
    assert(["12:100:gm","12:100:owner","48:400:gm","48:400:owner"].includes(key));
    assert(text(group.normalizedInputJson)&&group.normalizedInputJson.length<=2_000_000);
    assert.equal(hash(group.normalizedInputJson),group.snapshotSha256);
    assert(text(group.observedPlanJson));JSON.parse(group.observedPlanJson);
    assert.equal(hash(group.observedPlanJson),group.observedPlanSha256);
    assert.equal(hash(group.sourceFixtureJson),group.specSha256);
    const input=JSON.parse(group.normalizedInputJson),fixture=JSON.parse(group.sourceFixtureJson);
    for(const value of [input,fixture]) {
      assert(value&&typeof value==="object"&&!Array.isArray(value)&&value.snapshot&&value.payload);
      assert.equal(value.snapshot.obstacles.length,group.vehicles-1);assert.equal(value.snapshot.zones.length,group.hazards);
    }
    assert(text(input.payload.tokenUuid)&&text(input.payload.phase),"Retain the complete measured payload");
    const nativeFixture=result.fixtures.find(fixture=>fixture.vehicles===group.vehicles&&fixture.hazards===group.hazards);assert(nativeFixture);
    assert.equal(input.payload.tokenUuid,nativeFixture.tokenUuid);assert.equal(input.payload.phase,"p0-browser-benchmark-v1:1:1");
    assert.deepEqual(group.counts,{vehicles:group.vehicles,hazards:group.hazards});
    assert.equal(group.serializedReplayAgreed,true);assert.equal(group.inputUnchanged,true);
    assert.deepEqual(group.viewport,[1280,900]);assert.equal(group.visibility,"visible");assert(text(group.cache));
    assert(Array.isArray(group.runs)&&group.runs.length===7);
    assert.deepEqual(group.runs.map(run=>`${run.operation}:${run.mode}`).sort(),expectedModes);
    for(const run of group.runs) {
      assert.equal(run.audience,group.audience);assert.equal(run.snapshotSha256,group.snapshotSha256);
      assert(Array.isArray(run.samplesMilliseconds)&&run.samplesMilliseconds.length===200&&run.samplesMilliseconds.every(value=>typeof value==="number"&&Number.isFinite(value)&&value>=0));
      const sorted=[...run.samplesMilliseconds].sort((a,b)=>a-b);
      assert.equal(run.p50,sorted[99],"Incorrect nearest-rank p50");assert.equal(run.p95,sorted[189],"Incorrect nearest-rank p95");
    }
    if(group.audience==="owner")assert.equal(group.observerRejected,true);
  }
  assert(unique(groups));
  for(const vehicles of [12,48]) {
    const gm=result.runs.find(group=>group.vehicles===vehicles&&group.audience==="gm"),owner=result.runs.find(group=>group.vehicles===vehicles&&group.audience==="owner");
    for(const field of ["sourceFixtureJson","specSha256","normalizedInputJson","snapshotSha256","observedPlanJson","observedPlanSha256"])assert.equal(owner[field],gm[field],`Public GM/owner workload differs: ${field}`);
  }
  assert(Array.isArray(result.baselines)&&result.baselines.length===2&&unique(result.baselines.map(row=>row.userId)));
  assert(Array.isArray(result.cleanup)&&result.cleanup.length===2&&unique(result.cleanup.map(row=>row.userId)));
  for(const baseline of result.baselines) {
    assert(result.clientLoads.some(row=>row.userId===baseline.userId));
    assert(Array.isArray(baseline.actors)&&unique(baseline.actors.map(row=>row.id))&&baseline.actors.every(row=>text(row.id)&&text(row.json)));
    assert(text(baseline.encounter)&&text(baseline.sceneId)&&baseline.sceneId===baseline.activeSceneId&&typeof baseline.paused==="boolean");
    assert.equal(baseline.previewPresent,false);assert.equal(baseline.probePresent,false);
    const cleanup=result.cleanup.find(row=>row.userId===baseline.userId);assert(cleanup);
    for(const field of ["actorsUnchanged","encounterUnchanged","sceneUnchanged","activeSceneUnchanged","pauseUnchanged","previewAbsent","probeAbsent"])assert.equal(cleanup[field],true,`Cleanup failed: ${field}`);
  }
  return {groups:4,operationModes:28,samples:5600,servedFileObservations:files.length*4};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const result=validateMovementBenchmark(JSON.parse(await readFile(resolve(process.argv[2]),"utf8")));
  console.log(JSON.stringify({...result,scope:"Inert JSON/hash/sample/rank/claim consistency only. Replay agreement and cleanup are producer observations, not independent execution or source approval."}));
}
