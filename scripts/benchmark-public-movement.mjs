// SPDX-License-Identifier: GPL-3.0-only
// Isolated public Node experiment. No Foundry lifecycle, document or browser APIs.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {cpus,release,totalmem} from "node:os";
import {performance} from "node:perf_hooks";
import {fileURLToPath,pathToFileURL} from "node:url";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {planVehicleMove,MovePlanRejection} from "../module/rules/move-plan.mjs";

const warmups=20,samples=200,limitMs=50;
const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const pose=({x,y,rotation})=>({x,y,rotation});

// Audience is supplied by this lab, never taken from the action payload.
// No private inputs. Only the entitled actor gets a prospective route.
export function publicMovement({snapshot,payload},operation,audience){
  if(!["legality","preview"].includes(operation))throw new Error("Unknown operation");
  if(audience!=="gm"&&audience!=="owner")return {available:false};
  let plan;
  try {
    plan=planVehicleMove(snapshot,payload);
  } catch(error){
    if(error instanceof MovePlanRejection)return {available:false,reason:error.code};
    throw error;
  }
  const result={available:true,spent:plan.spent,difficulty:plan.difficulty};
  if(operation==="preview"){
    result.destination=pose(plan.preview);
    result.path=plan.path.map(pose);
  }
  return result;
}

function freeze(value){
  if(value&&typeof value==="object"){
    for(const entry of Object.values(value))freeze(entry);
    Object.freeze(value);
  }
  return value;
}
export function summarize(values){
  assert.equal(values.length,samples);
  assert(values.every(value=>Number.isFinite(value)&&value>=0));
  const ordered=[...values].sort((a,b)=>a-b);
  const rank=p=>ordered[Math.ceil(p*ordered.length)-1];
  return {p50:rank(.5),p95:rank(.95)};
}

function measure(fixture,mode,operation,audience,expected){
  const samplesMilliseconds=[];
  for(let i=-warmups;i<samples;i++){
    // No application cache. Exclude cloning and output comparison in both modes.
    const input=mode==="cold"?structuredClone(fixture):fixture;
    const start=performance.now();
    const projection=publicMovement(input,operation,audience);
    const elapsed=performance.now()-start;
    assert.deepEqual(projection,expected);
    if(i>=0)samplesMilliseconds.push(elapsed);
  }
  return {operation,audience,mode,samplesMilliseconds,...summarize(samplesMilliseconds)};
}

const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
function cleanHead(){
  assert.equal(git("status","--porcelain"),"","Run on a clean worktree");
  return git("rev-parse","HEAD");
}
async function main(){
  const commit=cleanHead(),hardware=cpus(),runs=[],fixtures=[];
  for(const counts of [{vehicles:12,hazards:100},{vehicles:48,hazards:400}]){
    const fixture=freeze(movementFixture(counts)),fixtureSha256=hash(fixture);
    const projections={};
    for(const operation of ["legality","preview"]){
      const expected=publicMovement(fixture,operation,"gm");
      assert.equal(expected.available,true);
      assert.deepEqual(publicMovement(fixture,operation,"observer"),{available:false});
      projections[operation]=expected;
      for(const audience of ["gm","owner"])for(const mode of ["cold","warm"]){
        const cell=measure(fixture,mode,operation,audience,expected);
        runs.push({...counts,fixtureSha256,...cell});
      }
    }
    fixtures.push({...counts,fixtureSha256,fixture,projections});
  }
  assert.equal(cleanHead(),commit);
  const measured=runs.filter(run=>run.vehicles===12);
  const withinBudget=measured.length===8&&measured.every(run=>run.p95<=limitMs);
  const result={
    version:1,commit,node:process.version,platform:process.platform,arch:process.arch,os:release(),
    cpu:hardware[0].model,logicalCpus:hardware.length,memoryBytes:totalmem(),
    scope:"Node public synthetic projection only. Excludes input cloning, gathering, rendering and transport.",
    cache:"No application cache. Cold uses a fresh clone, warm reuses frozen input.",
    warmups,samples,percentiles:"nearest rank",limitMs,withinBudget,fixtures,runs
  };
  const directory=new URL("../dist/benchmarks/",import.meta.url);
  await mkdir(directory,{recursive:true});
  const file=new URL("public-movement-"+commit+"-"+Date.now()+".json",directory);
  await writeFile(file,JSON.stringify(result)+"\n");
  console.table(runs.map(({vehicles,audience,operation,mode,p50,p95})=>({vehicles,audience,operation,mode,p50,p95})));
  console.log(fileURLToPath(file),{withinBudget});
  if(!withinBudget)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
