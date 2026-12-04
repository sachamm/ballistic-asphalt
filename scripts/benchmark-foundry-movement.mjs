// SPDX-License-Identifier: GPL-3.0-only
// Explicit opt-in: creates synthetic records only in the named disposable world.
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {cpus,totalmem,release} from "node:os";
import {fileURLToPath} from "node:url";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
const world=process.argv[2],cdp=process.env.BA_BENCHMARK_CDP_URL,playwright=process.env.BA_PLAYWRIGHT_MODULE;
if(!world?.startsWith("ba-p0-")||!cdp||!playwright)throw new Error("Supply a disposable ba-p0-* world ID, BA_BENCHMARK_CDP_URL and BA_PLAYWRIGHT_MODULE. Never use a campaign world.");
if(!["127.0.0.1","localhost"].includes(new URL(cdp).hostname))throw new Error("Use a loopback test browser.");
const root=fileURLToPath(new URL("../",import.meta.url));
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
if(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Commit the measured source first.");
const {chromium}=createRequire(import.meta.url)(playwright),browser=await chromium.connectOverCDP(cdp);
const pages=browser.contexts()[0].pages(),gm=pages.find(p=>new URL(p.url()).hostname==="127.0.0.1"),player=pages.find(p=>new URL(p.url()).hostname==="localhost");
const referenceViewport={width:1280,height:900};
const result={commit,completed:false,browser:browser.version(),node:process.version,os:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryBytes:totalmem(),referenceViewport,warmups:20,samples:200,percentiles:"nearest rank",runs:[],scope:"Public legacy-alpha browser characterization. No private projection, full renderer/GPU timing, network latency or rules-conformance claim."};
const output=new URL("../dist/benchmarks/browser-movement.json",import.meta.url);await mkdir(new URL("./",output),{recursive:true});
try {
  if(!gm||!player)throw new Error("Join separate loopback GM and player clients first.");
  for(const [page,isGM]of [[gm,true],[player,false]]) {
    await page.setViewportSize(referenceViewport);
    await page.reload();await page.waitForFunction(()=>globalThis.game?.ready,null,{timeout:30000});
    const identity=await page.evaluate(()=>({world:game.world.id,system:game.system.id,gm:game.user.isGM,userId:game.user.id,version:game.version,sceneId:canvas.scene?.id,activeSceneId:game.scenes.active?.id}));
    if(identity.world!==world||identity.system!=="ballistic-asphalt"||identity.gm!==isGM)throw new Error("Unexpected benchmark client identity.");
    if(!identity.sceneId||identity.sceneId!==identity.activeSceneId)throw new Error("Both clients must initially view the active test scene so cleanup restores the same scene state.");
    if(!isGM)result.playerId=identity.userId;else result.foundry=identity.version;
  }
  for(const counts of [{vehicles:12,hazards:100},{vehicles:48,hazards:400}]) {
    const spec=movementFixture(counts),specSha256=createHash("sha256").update(JSON.stringify(spec)).digest("hex");
    let fixture;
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
      await scene.activate();await scene.view();return {actorUuid:cars[0].uuid,tokenUuid:source.uuid,sceneId:scene.id};
    },{spec,playerId:result.playerId});
      for(const page of [gm,player])await page.waitForFunction(id=>canvas.ready&&canvas.scene?.id===id,fixture.sceneId,{timeout:30000});
      for(const [page,audience]of [[gm,"gm"],[player,"owner"]]) {
        await page.bringToFront();await page.waitForFunction(()=>document.visibilityState==="visible",null,{timeout:5000});
        const measured=await page.evaluate(async({fixture,payload,audience})=>{
          const {gatherVehicleMove,prepareVehicleMove,drawVehicleMovePreview,previewMove,clearPreview,encounter,phaseKey}=await import("/systems/ballistic-asphalt/module/services/gameplay.mjs");
          const {planVehicleMove}=await import("/systems/ballistic-asphalt/module/rules/move-plan.mjs"),actor=await fromUuid(fixture.actorUuid),state=encounter();payload={...payload,tokenUuid:fixture.tokenUuid,phase:phaseKey(state)};
          const gathered=await gatherVehicleMove(actor,payload,game.user,state),snapshot=foundry.utils.deepClone(gathered.snapshot),prepared={...gathered,...planVehicleMove(snapshot,payload)};
          const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};freeze(snapshot);
          const identity={snapshot,payload:{kind:payload.kind,angle:payload.angle,distance:payload.distance}},hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(identity))),snapshotSha256=[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,"0")).join("");
          const runs=[],frame=()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("Benchmark frame wait exceeded two seconds.")),2000);requestAnimationFrame(time=>{clearTimeout(timer);resolve(time);});});
          for(const operation of ["admission-and-snapshot-gather","normalized-plan","normalized-preview-result","cpu-graphic-submission","full-preview"])for(const mode of operation.startsWith("normalized-")?["fresh-snapshot","reused-snapshot"]:[operation==="cpu-graphic-submission"?"prepared-input":"document-backed"]) {
            const compute=()=>{if(operation==="admission-and-snapshot-gather")return gatherVehicleMove(actor,payload,game.user,state);if(operation==="full-preview")return previewMove(actor,payload);if(operation==="cpu-graphic-submission")return drawVehicleMovePreview(prepared);const result=planVehicleMove(mode==="fresh-snapshot"?structuredClone(snapshot):snapshot,payload);return operation==="normalized-preview-result"?result.preview:result;};
            const drawing=["cpu-graphic-submission","full-preview"].includes(operation),samples=[];
            for(let index=-20;index<200;index++){if(document.visibilityState!=="visible")throw new Error("Benchmark page became hidden.");if(operation==="cpu-graphic-submission")clearPreview();const start=performance.now(),value=compute();if(value?.then)await value;const elapsed=performance.now()-start;if(index>=0)samples.push(elapsed);if(drawing)await frame();}
            const sorted=[...samples].sort((a,b)=>a-b),rank=p=>sorted[Math.ceil(p*sorted.length)-1];runs.push({audience,operation,mode,snapshotSha256,samplesMilliseconds:samples,p50:rank(.5),p95:rank(.95)});
          }
          clearPreview();return {runs,snapshotSha256,counts:{vehicles:1+snapshot.obstacles.length,hazards:snapshot.zones.length},viewport:[innerWidth,innerHeight],visibility:document.visibilityState,cache:"No movement application cache. Fresh/reused applies only to normalized-plan/preview inputs; other operations always read current documents or reuse the same prepared graphic input. Foundry document/browser caches remain warm."};
        },{fixture,payload:spec.payload,audience});
        if(measured.counts.vehicles!==counts.vehicles||measured.counts.hazards!==counts.hazards)throw new Error("Fixture count mismatch");
        if(measured.viewport[0]!==referenceViewport.width||measured.viewport[1]!==referenceViewport.height)throw new Error("Reference viewport changed");
        result.runs.push({...counts,specSha256,...measured});await writeFile(output,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify({counts,audience,snapshotSha256:measured.snapshotSha256,timings:measured.runs.map(({samplesMilliseconds,...r})=>r)}));
      }
      const denial=await gm.evaluate(async({actorUuid,playerId})=>{const a=await fromUuid(actorUuid);await a.update({[`ownership.${playerId}`]:2});return a.uuid;},{...fixture,playerId:result.playerId});
      await player.waitForFunction(uuid=>!game.actors.get(uuid.split(".")[1]).isOwner,denial);
      const rejected=await player.evaluate(async fixture=>{const {gatherVehicleMove,encounter,phaseKey}=await import("/systems/ballistic-asphalt/module/services/gameplay.mjs");try{await gatherVehicleMove(await fromUuid(fixture.actorUuid),{tokenUuid:fixture.tokenUuid,phase:phaseKey(encounter()),kind:"bend",angle:15,distance:1},game.user);return false;}catch(error){return /permission|own|control/i.test(error.message);} },fixture);
      if(!rejected)throw new Error("Observer preparation did not reject");result.runs.at(-1).observerRejected=true;
    } finally {
      await gm.evaluate(async()=>{const b=globalThis.__baMovementBenchmark;if(!b)return;game.ballisticAsphalt.clearPreview();await game.settings.set("ballistic-asphalt","encounter",b.state);const previous=game.scenes.get(b.sceneId);if(previous){await previous.activate();await previous.view();}const scene=game.scenes.get(b.createdScene);if(scene)await scene.delete();for(const id of b.actors){const actor=game.actors.get(id);if(actor)await actor.delete();}delete globalThis.__baMovementBenchmark;});
    }
  }
  result.completed=true;await writeFile(output,JSON.stringify(result,null,2)+"\n");
} catch(error) {result.failure={name:error.name,message:error.message};await writeFile(output,JSON.stringify(result,null,2)+"\n");throw error;}
finally {await browser.close();}
