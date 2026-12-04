// SPDX-License-Identifier: GPL-3.0-only
// Explicit opt-in: creates synthetic records only in the named disposable world.
import {createRequire} from "node:module";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve,basename,dirname} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {cpus,totalmem,release} from "node:os";
import {fileURLToPath} from "node:url";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {archiveEntries} from "./archive.mjs";
import {validateMovementBenchmark} from "./check-movement-benchmark.mjs";
const world=process.argv[2],cdp=process.env.BA_BENCHMARK_CDP_URL,playwright=process.env.BA_PLAYWRIGHT_MODULE,packageInput=process.env.BA_BENCHMARK_PACKAGE;
if(!world?.startsWith("ba-p0-")||!cdp||!playwright||!packageInput)throw new Error("Supply a disposable ba-p0-* world ID, BA_BENCHMARK_CDP_URL, BA_PLAYWRIGHT_MODULE and BA_BENCHMARK_PACKAGE. Never use a campaign world.");
if(!["127.0.0.1","localhost"].includes(new URL(cdp).hostname))throw new Error("Use a loopback test browser.");
const root=fileURLToPath(new URL("../",import.meta.url));
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const archive=resolve(packageInput),sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
const output=new URL("../dist/benchmarks/browser-movement.json",import.meta.url);await mkdir(new URL("./",output),{recursive:true});
const attempt={schemaVersion:2,commit,completed:false,startedAt:new Date().toISOString(),stage:"preflight"};
await writeFile(output,JSON.stringify(attempt,null,2)+"\n");
const sourcePaths=[["harnessSha256","scripts/benchmark-foundry-movement.mjs"],["fixtureSourceSha256","experiments/architecture/movement-fixture.mjs"],["checkerSha256","scripts/check-movement-benchmark.mjs"]];
let build,files,sourceHashes,browser;
try {
  if(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Commit the measured source first.");
  execFileSync(process.execPath,[fileURLToPath(new URL("./check-release.mjs",import.meta.url)),archive],{cwd:root,stdio:"pipe"});
  build=JSON.parse(await readFile(`${archive}.build.json`,"utf8"));
  if(build.commit!==commit)throw new Error("The benchmark archive must identify this clean harness commit.");
  const runtime=archiveEntries(await readFile(archive)),source=archiveEntries(await readFile(resolve(dirname(archive),build.source.file)));
  files=[...runtime].map(([path,bytes])=>({path,bytes:bytes.length,sha256:sha256(bytes)})).sort((a,b)=>a.path.localeCompare(b.path));
  sourceHashes=Object.fromEntries(await Promise.all(sourcePaths.map(async([field,path])=>{
    const current=await readFile(new URL(`../${path}`,import.meta.url));
    if(!source.get(`ballistic-asphalt-source/${path}`)?.equals(current))throw new Error(`Harness/source archive mismatch: ${path}`);
    return [field,sha256(current)];
  })));
  const {chromium}=createRequire(import.meta.url)(playwright);browser=await chromium.connectOverCDP(cdp);
} catch(error) {await writeFile(output,JSON.stringify({...attempt,failure:{name:error.name,message:error.message}},null,2)+"\n");throw error;}
const pages=browser.contexts()[0].pages(),gm=pages.find(p=>new URL(p.url()).hostname==="127.0.0.1"),player=pages.find(p=>new URL(p.url()).hostname==="localhost");
const referenceViewport={width:1280,height:900};
const result={...attempt,stage:"measuring",archive:{commit:build.commit,version:build.version,package:{file:basename(archive),sha256:build.package.sha256},source:{file:build.source.file,sha256:build.source.sha256},files},...sourceHashes,sourceRechecked:false,servedChecks:[],clientLoads:[],baselines:[],fixtures:[],cleanup:[],pageErrors:[],browser:browser.version(),node:process.version,os:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryBytes:totalmem(),referenceViewport,warmups:20,samples:200,percentiles:"nearest rank",runs:[],scope:"Public legacy-alpha browser characterization. No private projection, full renderer/GPU timing, network latency or rules-conformance claim."};
result.world=world;
result.cleanupErrors=[];result.fixtureCleanupErrors=[];result.postflightErrors=[];
const errorListeners=[gm,player].filter(Boolean).map(page=>{const listener=error=>result.pageErrors.push({origin:new URL(page.url()).origin,message:error.message});page.on("pageerror",listener);return [page,listener];});
async function verifyServedFiles(page,audience,stage) {
  const origin=new URL(page.url()).origin;
  const previous=result.servedChecks.find(check=>check.audience===audience);
  if(previous&&previous.origin!==origin)throw new Error(`Benchmark origin changed: ${audience}.`);
  const checks=await Promise.allSettled(files.map(async expected=>{
    const url=`${origin}/systems/ballistic-asphalt/${expected.path.split("/").map(encodeURIComponent).join("/")}`;
    const response=await page.request.get(url,{maxRedirects:0}),bytes=await response.body();
    return {path:expected.path,status:response.status(),sameUrl:response.url()===url,bytes:bytes.length,sha256:sha256(bytes)};
  }));
  const observations=checks.map((row,index)=>row.status==="fulfilled"?row.value:{path:files[index].path,failure:"Asset request failed"});
  result.servedChecks.push({audience,stage,origin,files:observations});
  if(observations.some((row,index)=>row.failure||row.status!==200||!row.sameUrl||row.bytes!==files[index].bytes||row.sha256!==files[index].sha256))throw new Error(`Served archive mismatch: ${audience} ${stage}.`);
}
let runError;
try {
  if(!gm||!player)throw new Error("Join separate loopback GM and player clients first.");
  const gmOrigin=new URL(gm.url()),ownerOrigin=new URL(player.url());
  if(gmOrigin.port!==ownerOrigin.port||gmOrigin.protocol!==ownerOrigin.protocol)throw new Error("Use the same task server port/protocol for both loopback clients.");
  for(const [page,isGM]of [[gm,true],[player,false]]) {
    await page.setViewportSize(referenceViewport);
    const cacheSession=await page.context().newCDPSession(page);
    let identity;
    try {
      await cacheSession.send("Network.enable");await cacheSession.send("Network.setCacheDisabled",{cacheDisabled:true});
      await page.reload();await page.waitForFunction(()=>globalThis.game?.ready&&canvas?.ready,null,{timeout:30000});
      identity=await page.evaluate(()=>({world:game.world.id,system:game.system.id,gm:game.user.isGM,userId:game.user.id,version:game.version,sceneId:canvas.scene?.id,activeSceneId:game.scenes.active?.id,serviceWorkerControlled:Boolean(navigator.serviceWorker?.controller)}));
      if(identity.serviceWorkerControlled)throw new Error("A service worker controls the benchmark page; executed-source binding is unresolved.");
      if(identity.world!==world||identity.system!=="ballistic-asphalt"||identity.gm!==isGM)throw new Error("Unexpected benchmark client identity.");
      await verifyServedFiles(page,isGM?"gm":"owner","before");
      result.clientLoads.push({...identity,audience:isGM?"gm":"owner",httpCacheDisabledDuringReload:true,httpCacheRestoredBeforeWarmups:true});
    } finally {try{await cacheSession.send("Network.setCacheDisabled",{cacheDisabled:false});}finally{await cacheSession.detach();}}
    if(identity.world!==world||identity.system!=="ballistic-asphalt"||identity.gm!==isGM)throw new Error("Unexpected benchmark client identity.");
    if(!identity.sceneId||identity.sceneId!==identity.activeSceneId)throw new Error("Both clients must initially view the active test scene so cleanup restores the same scene state.");
    if(!isGM)result.playerId=identity.userId;else result.foundry=identity.version;
    result.baselines.push(await page.evaluate(()=>({userId:game.user.id,actors:game.actors.map(actor=>({id:actor.id,json:JSON.stringify(actor.toObject())})),encounter:JSON.stringify(game.settings.get("ballistic-asphalt","encounter")),sceneId:canvas.scene.id,activeSceneId:game.scenes.active.id,paused:game.paused,previewPresent:Boolean(game.ballisticAsphalt.preview),probePresent:Boolean(globalThis.__baMovementBenchmark)||game.scenes.some(scene=>scene.name==="Original P0 movement benchmark")})));
  }
  if(result.baselines.some(row=>row.previewPresent||row.probePresent))throw new Error("Finish the existing preview or benchmark probe before measuring.");
  for(const counts of [{vehicles:12,hazards:100},{vehicles:48,hazards:400}]) {
    const spec=movementFixture(counts),specSha256=createHash("sha256").update(JSON.stringify(spec)).digest("hex");
    let fixture,fixtureError;
    try {
    fixture=await gm.evaluate(async({spec,playerId})=>{
      const ID="ballistic-asphalt",clone=foundry.utils.deepClone;
      globalThis.__baMovementBenchmark={state:clone(game.settings.get(ID,"encounter")),sceneId:canvas.scene.id,actors:[]};const backup=globalThis.__baMovementBenchmark;
      const scene=await Scene.create({name:"Original P0 movement benchmark",width:6000,height:6000,padding:0,grid:{type:1,size:50,distance:15,units:"ft"}});backup.createdScene=scene.id;
      const pilot=await Actor.create({name:"Original benchmark pilot",type:"driver",ownership:{default:0,[playerId]:3}});backup.actors.push(pilot.id);
      const cars=[];for(let index=0;index<=spec.snapshot.obstacles.length;index++) {
        const actor=await Actor.create({name:index?`Counter ${index+1}`:"Original benchmark source",type:"vehicle",ownership:{default:0,[playerId]:index?2:3},system:{speed:index?0:60,turnState:{turnStartSpeed:index?0:60},crew:index?[]:[{actorId:pilot.id,role:"driver"}]}});backup.actors.push(actor.id);cars.push(actor);
      }
      const tokens=[];for(const [index,actor]of cars.entries()) {
        const pose=index?spec.snapshot.obstacles[index-1].pose:spec.snapshot.geometry.pose;
        const data=await actor.getTokenDocument({actorLink:true,x:pose.x*50-12.5,y:pose.y*50-25,width:0.5,height:1,rotation:pose.rotation});tokens.push(data.toObject());
      }
      const created=await scene.createEmbeddedDocuments("Token",tokens),source=created.find(t=>t.actorId===cars[0].id);
      await scene.createEmbeddedDocuments("Drawing",spec.snapshot.zones.map(zone=>({x:zone.pose.x*50-zone.width*25,y:zone.pose.y*50-zone.length*25,rotation:zone.pose.rotation,shape:{type:"r",width:zone.width*50,height:zone.length*50},fillType:1,fillColor:"#ad742e",fillAlpha:0.15,strokeWidth:1,flags:{[ID]:{hazard:{kind:zone.kind}}}})));
      await game.settings.set(ID,"encounter",{...backup.state,active:true,id:"p0-browser-benchmark-v1",turn:1,phase:1,pending:[],participants:cars.map(a=>a.uuid)});
      await scene.activate();await scene.view();return {actorUuid:cars[0].uuid,tokenUuid:source.uuid,sceneId:scene.id,actorIds:[...backup.actors]};
    },{spec,playerId:result.playerId});
      result.fixtures.push({...counts,...fixture});
      for(const page of [gm,player])await page.waitForFunction(id=>canvas.ready&&canvas.scene?.id===id,fixture.sceneId,{timeout:30000});
      for(const [page,audience]of [[gm,"gm"],[player,"owner"]]) {
        await page.bringToFront();await page.waitForFunction(()=>document.visibilityState==="visible",null,{timeout:5000});
        const measured=await page.evaluate(async({fixture,payload,audience})=>{
          const {gatherVehicleMove,prepareVehicleMove,drawVehicleMovePreview,previewMove,clearPreview,encounter,phaseKey}=await import("/systems/ballistic-asphalt/module/services/gameplay.mjs");
          const {planVehicleMove}=await import("/systems/ballistic-asphalt/module/rules/move-plan.mjs"),actor=await fromUuid(fixture.actorUuid),state=encounter();payload={...payload,tokenUuid:fixture.tokenUuid,phase:phaseKey(state)};
          const gathered=await gatherVehicleMove(actor,payload,game.user,state),snapshot=foundry.utils.deepClone(gathered.snapshot),prepared={...gathered,...planVehicleMove(snapshot,payload)};
          const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};freeze(snapshot);
          const digest=async text=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(v=>v.toString(16).padStart(2,"0")).join("");
          const normalizedInputJson=JSON.stringify({snapshot,payload}),snapshotSha256=await digest(normalizedInputJson),observedPlanJson=JSON.stringify(planVehicleMove(snapshot,payload)),retained=JSON.parse(normalizedInputJson);
          if(JSON.stringify(planVehicleMove(retained.snapshot,retained.payload))!==observedPlanJson)throw new Error("Serialized input changes the observed planner result.");
          const runs=[],frame=()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("Benchmark frame wait exceeded two seconds.")),2000);requestAnimationFrame(time=>{clearTimeout(timer);resolve(time);});});
          for(const operation of ["admission-and-snapshot-gather","normalized-plan","normalized-preview-result","cpu-graphic-submission","full-preview"])for(const mode of operation.startsWith("normalized-")?["fresh-snapshot","reused-snapshot"]:[operation==="cpu-graphic-submission"?"prepared-input":"document-backed"]) {
            const compute=()=>{if(operation==="admission-and-snapshot-gather")return gatherVehicleMove(actor,payload,game.user,state);if(operation==="full-preview")return previewMove(actor,payload);if(operation==="cpu-graphic-submission")return drawVehicleMovePreview(prepared);const result=planVehicleMove(mode==="fresh-snapshot"?structuredClone(snapshot):snapshot,payload);return operation==="normalized-preview-result"?result.preview:result;};
            const drawing=["cpu-graphic-submission","full-preview"].includes(operation),samples=[];
            for(let index=-20;index<200;index++){if(document.visibilityState!=="visible")throw new Error("Benchmark page became hidden.");if(operation==="cpu-graphic-submission")clearPreview();const start=performance.now(),value=compute();if(value?.then)await value;const elapsed=performance.now()-start;if(index>=0)samples.push(elapsed);if(drawing)await frame();}
            const sorted=[...samples].sort((a,b)=>a-b),rank=p=>sorted[Math.ceil(p*sorted.length)-1];runs.push({audience,operation,mode,snapshotSha256,samplesMilliseconds:samples,p50:rank(.5),p95:rank(.95)});
          }
          if(JSON.stringify({snapshot,payload})!==normalizedInputJson)throw new Error("Normalized benchmark inputs changed during measurement.");
          clearPreview();return {runs,snapshotSha256,normalizedInputJson,observedPlanJson,observedPlanSha256:await digest(observedPlanJson),serializedReplayAgreed:true,inputUnchanged:true,counts:{vehicles:1+snapshot.obstacles.length,hazards:snapshot.zones.length},viewport:[innerWidth,innerHeight],visibility:document.visibilityState,cache:"No movement application cache. Fresh/reused applies only to normalized-plan/preview inputs; other operations always read current documents or reuse the same prepared graphic input. Foundry document/browser caches remain warm."};
        },{fixture,payload:spec.payload,audience});
        if(measured.counts.vehicles!==counts.vehicles||measured.counts.hazards!==counts.hazards)throw new Error("Fixture count mismatch");
        if(measured.viewport[0]!==referenceViewport.width||measured.viewport[1]!==referenceViewport.height)throw new Error("Reference viewport changed");
        result.runs.push({...counts,audience,specSha256,sourceFixtureJson:JSON.stringify(spec),...measured});await writeFile(output,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify({counts,audience,snapshotSha256:measured.snapshotSha256,timings:measured.runs.map(({samplesMilliseconds,...r})=>r)}));
      }
      const denial=await gm.evaluate(async({actorUuid,playerId})=>{const a=await fromUuid(actorUuid);await a.update({[`ownership.${playerId}`]:2});return a.uuid;},{...fixture,playerId:result.playerId});
      await player.waitForFunction(uuid=>!game.actors.get(uuid.split(".")[1]).isOwner,denial);
      const rejected=await player.evaluate(async fixture=>{const {gatherVehicleMove,encounter,phaseKey}=await import("/systems/ballistic-asphalt/module/services/gameplay.mjs");try{await gatherVehicleMove(await fromUuid(fixture.actorUuid),{tokenUuid:fixture.tokenUuid,phase:phaseKey(encounter()),kind:"bend",angle:15,distance:1},game.user);return false;}catch(error){return /permission|own|control/i.test(error.message);} },fixture);
      if(!rejected)throw new Error("Observer preparation did not reject");result.runs.at(-1).observerRejected=true;
    } catch(error) {fixtureError=error;throw error;}
    finally {
      let cleanupError;
      try {
        const captured=await gm.evaluate(()=>{const b=globalThis.__baMovementBenchmark;return b?{sceneId:b.createdScene,actorIds:[...b.actors]}:null;});
        if(captured){const existing=result.fixtures.find(row=>row.sceneId===captured.sceneId);if(existing)existing.actorIds=captured.actorIds;else result.fixtures.push({...counts,...captured});}
      } catch(error) {result.fixtureCleanupErrors.push({counts,stage:"capture",message:error.message});cleanupError=error;}
      try {
        await gm.evaluate(async()=>{const b=globalThis.__baMovementBenchmark;if(!b)return;game.ballisticAsphalt.clearPreview();await game.settings.set("ballistic-asphalt","encounter",b.state);const previous=game.scenes.get(b.sceneId);if(previous){await previous.activate();await previous.view();}const scene=game.scenes.get(b.createdScene);if(scene)await scene.delete();for(const id of b.actors){const actor=game.actors.get(id);if(actor)await actor.delete();}delete globalThis.__baMovementBenchmark;});
      } catch(error) {result.fixtureCleanupErrors.push({counts,stage:"cleanup",message:error.message});cleanupError??=error;}
      if(!fixtureError&&cleanupError)throw cleanupError;
    }
  }
} catch(error) {runError=error;}
finally {
  try {
    // Independent postflight observations continue after a timing or byte failure.
    for(const [index,page]of [gm,player].entries()) {
      const baseline=result.baselines[index];if(!page||!baseline)continue;
      try {await verifyServedFiles(page,index?"owner":"gm","after");}
      catch(error){result.postflightErrors.push({audience:index?"owner":"gm",message:error.message});runError??=error;}
      try {
        await page.waitForFunction(b=>canvas.ready&&canvas.scene?.id===b.sceneId&&JSON.stringify(game.settings.get("ballistic-asphalt","encounter"))===b.encounter,baseline,{timeout:10000});
        const checked=await page.evaluate(({b,fixtures})=>({userId:game.user.id,actorsUnchanged:JSON.stringify(game.actors.map(actor=>({id:actor.id,json:JSON.stringify(actor.toObject())})))===JSON.stringify(b.actors),encounterUnchanged:JSON.stringify(game.settings.get("ballistic-asphalt","encounter"))===b.encounter,sceneUnchanged:canvas.scene.id===b.sceneId,activeSceneUnchanged:game.scenes.active.id===b.activeSceneId,pauseUnchanged:game.paused===b.paused,previewAbsent:!game.ballisticAsphalt.preview,probeAbsent:!globalThis.__baMovementBenchmark&&fixtures.every(f=>!game.scenes.has(f.sceneId)&&f.actorIds.every(id=>!game.actors.has(id)))}),{b:baseline,fixtures:result.fixtures});
        result.cleanup.push(checked);
        if(Object.entries(checked).some(([key,value])=>key!=="userId"&&value!==true))throw new Error("Benchmark client cleanup differs from its baseline.");
      } catch(error){result.cleanupErrors.push({userId:baseline.userId,message:error.message});runError??=error;}
    }
    try {
      if(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim()!==commit||execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Benchmark source changed during measurement.");
      for(const [field,path]of sourcePaths)if(sha256(await readFile(new URL(`../${path}`,import.meta.url)))!==result[field])throw new Error(`Measured source changed: ${path}`);
      result.sourceRechecked=true;
    } catch(error){result.postflightErrors.push({stage:"source",message:error.message});runError??=error;}
    if(!runError)try{result.stage="complete";result.completed=true;validateMovementBenchmark(result);}catch(error){runError=error;}
    if(runError){result.completed=false;result.stage="failed";result.failure={name:runError.name,message:runError.message};}
    await writeFile(output,JSON.stringify(result,null,2)+"\n");
  } finally {for(const [page,listener]of errorListeners)page.off("pageerror",listener);await browser.close();}
}
if(runError)throw runError;
