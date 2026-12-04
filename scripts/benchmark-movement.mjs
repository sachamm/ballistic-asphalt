// SPDX-License-Identifier: GPL-3.0-only
import {performance} from "node:perf_hooks";
import {cpus,totalmem,release} from "node:os";
import {mkdir,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const dirty=Boolean(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim());
const freeze=value=>{if(value&&typeof value==="object"){for(const entry of Object.values(value))freeze(entry);Object.freeze(value);}return value;};
const runs=[];
for(const counts of [{vehicles:12,hazards:100},{vehicles:48,hazards:400}]) {
  const fixture=freeze(movementFixture(counts)),checksum=createHash("sha256").update(JSON.stringify(fixture)).digest("hex");
  for(const mode of ["cold","warm"]) {
    const compute=()=>{const value=mode==="cold"?structuredClone(fixture):fixture;return planVehicleMove(value.snapshot,value.payload);};
    for(let index=0;index<20;index++)compute();
    const samples=[];for(let index=0;index<200;index++){const start=performance.now();compute();samples.push(performance.now()-start);}
    const sorted=[...samples].sort((a,b)=>a-b),rank=p=>sorted[Math.ceil(p*sorted.length)-1];
    runs.push({...counts,mode,fixtureSha256:checksum,samplesMilliseconds:samples,p50:rank(0.5),p95:rank(0.95)});
  }
}
const result={commit,dirty,node:process.version,platform:process.platform,arch:process.arch,os:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryBytes:totalmem(),operation:"extracted alpha movement validation and geometry",scope:"Node component benchmark, not browser preview/permission projection or full P0 performance acceptance",cache:"No application cache exists in this pure planner; cold includes a fresh snapshot clone, warm uses the same frozen snapshot.",warmups:20,samples:200,percentiles:"nearest rank",runs};
const output=new URL("../dist/benchmarks/movement.json",import.meta.url);await mkdir(new URL("./",output),{recursive:true});await writeFile(output,JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({...result,runs:runs.map(({samplesMilliseconds,...run})=>run)},null,2));
