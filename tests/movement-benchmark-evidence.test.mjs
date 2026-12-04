// SPDX-License-Identifier: GPL-3.0-only
// Synthetic metadata checks. No fabricated rules or performance observations.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {validateMovementBenchmark} from "../scripts/check-movement-benchmark.mjs";

const hash=text=>createHash("sha256").update(text).digest("hex"),digest="a".repeat(64);
function metadata() {
  const files=["system.json","ballistic-asphalt.mjs","module/services/gameplay.mjs","module/rules/move-plan.mjs","LICENSE"].map(path=>({path,bytes:1,sha256:digest}));
  const modes=[["admission-and-snapshot-gather","document-backed"],["normalized-plan","fresh-snapshot"],["normalized-plan","reused-snapshot"],["normalized-preview-result","fresh-snapshot"],["normalized-preview-result","reused-snapshot"],["cpu-graphic-submission","prepared-input"],["full-preview","document-backed"]];
  const result={schemaVersion:2,world:"ba-p0-metadata-test",commit:"a".repeat(40),completed:true,stage:"complete",startedAt:"2026-12-04T00:00:00.000Z",archive:{commit:"a".repeat(40),version:"test",package:{file:"inert-test.zip",sha256:digest},source:{file:"inert-test-source.zip",sha256:digest},files},harnessSha256:digest,fixtureSourceSha256:digest,checkerSha256:digest,sourceRechecked:true,warmups:20,samples:200,percentiles:"nearest rank",referenceViewport:{width:1280,height:900},browser:"synthetic metadata",node:"synthetic metadata",os:"synthetic metadata",cpu:"synthetic metadata",foundry:"synthetic metadata",scope:"Inert checker fixture; not a measured run",logicalCpus:1,memoryBytes:1,pageErrors:[],servedChecks:[],clientLoads:[],baselines:[],cleanup:[],runs:[]};
  result.cleanupErrors=[];result.fixtureCleanupErrors=[];result.postflightErrors=[];
  result.fixtures=[[12,100],[48,400]].map(([vehicles,hazards])=>{
    const sceneId=`scene${vehicles}`.padEnd(16,"0"),actorIds=Array.from({length:vehicles+1},(_,index)=>`${vehicles}${index}`.padStart(16,"0"));
    return {vehicles,hazards,sceneId,actorIds,actorUuid:`Actor.${actorIds[1]}`,tokenUuid:`Scene.${sceneId}.Token.${`token${vehicles}`.padEnd(16,"0")}`};
  });
  for(const audience of ["gm","owner"]) {
    for(const stage of ["before","after"])result.servedChecks.push({audience,stage,origin:`http://${audience==="gm"?"127.0.0.1":"localhost"}:30146`,files:files.map(row=>({...row,status:200,sameUrl:true}))});
    result.clientLoads.push({audience,gm:audience==="gm",userId:audience,system:"ballistic-asphalt",world:result.world,version:result.foundry,sceneId:"original",activeSceneId:"original",serviceWorkerControlled:false,httpCacheDisabledDuringReload:true,httpCacheRestoredBeforeWarmups:true});
    result.baselines.push({userId:audience,actors:[],encounter:"{}",sceneId:"original",activeSceneId:"original",paused:true,previewPresent:false,probePresent:false});
    result.cleanup.push({userId:audience,actorsUnchanged:true,encounterUnchanged:true,sceneUnchanged:true,activeSceneUnchanged:true,pauseUnchanged:true,previewAbsent:true,probeAbsent:true});
    for(const [vehicles,hazards]of [[12,100],[48,400]]) {
      const nativeFixture=result.fixtures.find(fixture=>fixture.vehicles===vehicles);
      const snapshot={obstacles:Array.from({length:vehicles-1},()=>({inert:true})),zones:Array.from({length:hazards},()=>({inert:true}))};
      const sourceFixtureJson=JSON.stringify({snapshot,payload:{kind:"inert"}}),normalizedInputJson=JSON.stringify({snapshot,payload:{kind:"inert",tokenUuid:nativeFixture.tokenUuid,phase:"p0-browser-benchmark-v1:1:1"}}),snapshotSha256=hash(normalizedInputJson),observedPlanJson=JSON.stringify({text:"This is not an executable plan or a rule outcome."});
      result.runs.push({vehicles,hazards,audience,sourceFixtureJson,specSha256:hash(sourceFixtureJson),normalizedInputJson,snapshotSha256,observedPlanJson,observedPlanSha256:hash(observedPlanJson),serializedReplayAgreed:true,inputUnchanged:true,counts:{vehicles,hazards},viewport:[1280,900],visibility:"visible",cache:"Synthetic metadata, not a cache observation",observerRejected:audience==="owner",runs:modes.map(([operation,mode])=>({audience,operation,mode,snapshotSha256,samplesMilliseconds:Array.from({length:200},(_,index)=>index),p50:99,p95:189}))});
    }
  }
  return result;
}

test("inert benchmark checker verifies metadata consistency without executing recorded input or output",()=>{
  const result=metadata(),before=JSON.stringify(result);
  assert.deepEqual(validateMovementBenchmark(result),{groups:4,operationModes:28,samples:5600,servedFileObservations:20});
  assert.equal(JSON.stringify(result),before);
});

for(const [name,change]of [
  ["incomplete attempt",r=>r.completed=false],
  ["retained failure",r=>r.failure={message:"failed"}],
  ["wrong archive commit",r=>r.archive.commit="b".repeat(40)],
  ["missing input JSON",r=>delete r.runs[0].normalizedInputJson],
  ["input hash mismatch",r=>r.runs[0].snapshotSha256="b".repeat(64)],
  ["outcome hash mismatch",r=>r.runs[0].observedPlanJson="{}"],
  ["fixture hash mismatch",r=>r.runs[0].sourceFixtureJson="{}"],
  ["incomplete sample set",r=>r.runs[0].runs[0].samplesMilliseconds.pop()],
  ["negative sample",r=>r.runs[0].runs[0].samplesMilliseconds[0]=-1],
  ["nonfinite sample",r=>r.runs[0].runs[0].samplesMilliseconds[0]=Infinity],
  ["wrong percentile",r=>r.runs[0].runs[0].p95=190],
  ["duplicate operation mode",r=>r.runs[0].runs[1].operation="admission-and-snapshot-gather"],
  ["duplicate audience group",r=>r.runs[1]=structuredClone(r.runs[0])],
  ["missing observer denial",r=>r.runs.find(g=>g.audience==="owner").observerRejected=false],
  ["served byte mismatch",r=>r.servedChecks[0].files[0].sha256="b".repeat(64)],
  ["redirected response",r=>r.servedChecks[0].files[0].sameUrl=false],
  ["origin switch",r=>r.servedChecks.find(c=>c.audience==="gm"&&c.stage==="after").origin="http://127.0.0.1:30147"],
  ["duplicate served path",r=>r.servedChecks[0].files[1].path=r.servedChecks[0].files[0].path],
  ["different client world",r=>r.clientLoads[0].world="campaign"],
  ["service worker controller",r=>r.clientLoads[0].serviceWorkerControlled=true],
  ["no source recheck",r=>r.sourceRechecked=false],
  ["page error",r=>r.pageErrors.push({message:"error"})],
  ["changed original Actors",r=>r.cleanup[0].actorsUnchanged=false],
  ["remaining probe",r=>r.cleanup[1].probeAbsent=false]
])test(`inert benchmark checker rejects ${name}`,()=>{
  const result=metadata();change(result);assert.throws(()=>validateMovementBenchmark(result));
});

test("inert benchmark checker rejects independently rehashed different public owner input",()=>{
  const result=metadata(),group=result.runs.find(group=>group.audience==="owner"),input=JSON.parse(group.normalizedInputJson);input.snapshot.differentWorkload=true;
  group.normalizedInputJson=JSON.stringify(input);group.snapshotSha256=hash(group.normalizedInputJson);for(const run of group.runs)run.snapshotSha256=group.snapshotSha256;
  assert.throws(()=>validateMovementBenchmark(result),/Public GM\/owner workload differs/);
});

test("inert benchmark checker rejects independently rehashed different public owner output",()=>{
  const result=metadata(),group=result.runs.find(group=>group.audience==="owner");group.observedPlanJson=JSON.stringify({different:true});group.observedPlanSha256=hash(group.observedPlanJson);
  assert.throws(()=>validateMovementBenchmark(result),/Public GM\/owner workload differs/);
});

for(const [name,change]of [
  ["missing created fixtures",r=>delete r.fixtures],
  ["duplicate created scene",r=>r.fixtures[1].sceneId=r.fixtures[0].sceneId],
  ["missing created Actor",r=>r.fixtures[0].actorIds.pop()],
  ["wrong source Actor link",r=>r.fixtures[0].actorUuid="Actor.notTheSource"],
  ["wrong Token scene link",r=>r.fixtures[0].tokenUuid=r.fixtures[1].tokenUuid],
  ["failed fixture cleanup",r=>r.fixtureCleanupErrors.push({message:"failed"})],
  ["failed postflight",r=>r.postflightErrors.push({message:"failed"})]
])test(`inert benchmark checker rejects ${name}`,()=>{const result=metadata();change(result);assert.throws(()=>validateMovementBenchmark(result));});

test("inert benchmark checker requires complete payload retention even with a consistent edited hash",()=>{
  const result=metadata(),group=result.runs[0],input=JSON.parse(group.normalizedInputJson);delete input.payload.tokenUuid;
  group.normalizedInputJson=JSON.stringify(input);group.snapshotSha256=hash(group.normalizedInputJson);for(const run of group.runs)run.snapshotSha256=group.snapshotSha256;
  assert.throws(()=>validateMovementBenchmark(result),/complete measured payload/);
});
