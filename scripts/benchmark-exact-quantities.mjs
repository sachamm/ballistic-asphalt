// SPDX-License-Identifier: GPL-3.0-only
// Opt-in Node component measurements, not a browser/action latency benchmark.
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {cpus,release} from "node:os";
import {performance} from "node:perf_hooks";
import {admitQuantity,quantityFromDecimal,addQuantities,scaleQuantity,floorQuantity} from "../experiments/architecture/exact-quantities.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),commit=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const sourceHashes={};
const q=(numerator,denominator="1",unit="scalar")=>Object.freeze({version:1,unit,numerator,denominator}),M="9223372036854775807";
const modes=[
  {id:"canonical-import",inputs:[q("2","3","inch")],expected:q("2","3","inch"),run:([a])=>admitQuantity(a)},
  {id:"decimal-construction",inputs:["cent","0.123456789012345678"],expected:q("61728394506172839","500000000000000000","cent"),run:([unit,text])=>quantityFromDecimal(unit,text)},
  {id:"same-unit-addition",inputs:[q("1","10","cent"),q("1","5","cent")],expected:q("3","10","cent"),run:([a,b])=>addQuantities(a,b)},
  {id:"positive-scalar-scale-then-floor",inputs:[q("14"),q("2","3")],expected:q("9"),run:([a,b])=>floorQuantity(scaleQuantity(a,b))},
  {id:"large-intermediate-cancellation",inputs:[q(M,"9223372036854775806"),q("1","9223372036854775806")],expected:q("4611686018427387904","4611686018427387903"),run:([a,b])=>addQuantities(a,b)}
];
const output=new URL("../dist/benchmarks/exact-quantities.json",import.meta.url);await mkdir(new URL("./",output),{recursive:true});
const result={formatVersion:1,commit,sourceHashes,completed:false,stage:"preflight",node:process.version,platform:process.platform,os:release(),cpu:cpus()[0]?.model,warmups:20,samples:200,iterationsPerSample:1000,percentiles:"nearest rank",modes:[],scope:"Warm Node component batches. Each sample contains 1000 iterations of its named operation/composition. Not individual-call p95, game legality, runtime integration, browser/network/paint/action latency, isolated incremental cost or speedup evidence."};
await writeFile(output,JSON.stringify(result,null,2)+"\n");
try {
  if(execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw new Error("Measure an identified clean commit.");
  for(const path of ["experiments/architecture/exact-quantities.mjs","scripts/benchmark-exact-quantities.mjs","tests/fixtures/classic-2014-exact-quantity-example.mjs"]){const bytes=await readFile(new URL(`../${path}`,import.meta.url));if(!execFileSync("git",["show",`${commit}:${path}`],{cwd:root}).equals(bytes))throw Error(`Source mismatch: ${path}`);sourceHashes[path]=createHash("sha256").update(bytes).digest("hex");}
  result.stage="measuring";
  for(const mode of modes){
    const original=JSON.stringify(mode.inputs),expected=JSON.stringify(mode.expected),samplesMilliseconds=[];let observed;
    for(let batch=-result.warmups;batch<result.samples;batch++){
      const start=performance.now();for(let index=0;index<result.iterationsPerSample;index++)observed=mode.run(mode.inputs);const elapsed=performance.now()-start;
      if(JSON.stringify(observed)!==expected||JSON.stringify(mode.inputs)!==original)throw Error(`Result/input mismatch: ${mode.id}`);
      if(batch>=0)samplesMilliseconds.push(elapsed);
    }
    const sorted=[...samplesMilliseconds].sort((a,b)=>a-b);
    result.modes.push({id:mode.id,inputs:mode.inputs,expected:mode.expected,observed,samplesMilliseconds,p50:sorted[99],p95:sorted[189]});
  }
  if(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim()!==commit||execFileSync("git",["status","--porcelain"],{cwd:root,encoding:"utf8"}).trim())throw Error("Source changed during measurement.");
  result.completed=true;result.stage="complete";
}catch(error){result.error={name:error.name,message:error.message};throw error;}
finally{await writeFile(output,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify({commit,completed:result.completed,modes:result.modes.map(m=>({id:m.id,p50BatchMilliseconds:m.p50,p95BatchMilliseconds:m.p95})),scope:result.scope}));}
