// SPDX-License-Identifier: GPL-3.0-only
// Public Node and Chromium lab. No Foundry runtime.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {cpus,release,totalmem} from "node:os";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {movementFixture,movementScenarioFixtures} from "../experiments/architecture/movement-fixture.mjs";
import {measure,publicMovement,samples,warmups} from "../experiments/architecture/public-movement.mjs";


const limitMs=50;
const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function summarize(values){
  assert.equal(values.length,samples);
  assert(Array.from(values).every(value=>Number.isFinite(value)&&value>=0));
  const ordered=[...values].sort((a,b)=>a-b);
  const rank=p=>ordered[Math.ceil(p*ordered.length)-1];
  return {p50:rank(.5),p95:rank(.95)};
}

const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
function cleanHead(){
  assert.equal(git("status","--porcelain"),"","Run on a clean worktree");
  return git("rev-parse","HEAD");
}
const scenarios=["baseline","terrain","water","rubble","jump","searchlight"];
const operations=["legality","preview"],audiences=["gm","owner"],modes=["cold","warm"];
export function meetsBudget(runs){
  const measured=runs.filter(run=>run.vehicles===12);
  if(measured.length!==48)return false;
  for(const scenario of scenarios)for(const operation of operations){
    for(const audience of audiences)for(const mode of modes){
      const cell=measured.find(run=>run.hazards===100&&run.scenario===scenario&&
        run.operation===operation&&run.audience===audience&&run.mode===mode);
      if(!cell||!Number.isFinite(cell.p95)||cell.p95>limitMs)return false;
    }
  }
  return true;
}

async function benchmark(run,environment){
  const commit=cleanHead(),hardware=cpus(),runs=[],fixtures=[];
  const inputs={baseline:movementFixture(),...movementScenarioFixtures()};
  const stress=movementFixture({vehicles:48,hazards:400});
  for(const [scenario,fixture] of [...Object.entries(inputs),["baseline",stress]]){
    const counts={scenario,vehicles:fixture.snapshot.participants.length+1,hazards:fixture.snapshot.zones.length};
    const fixtureSha256=hash(fixture);
    const projections={};
    for(const operation of operations){
      const expected=publicMovement(fixture,operation,"gm");
      assert.equal(expected.available,true);
      assert.deepEqual(publicMovement(fixture,operation,"observer"),{available:false});
      projections[operation]=expected;
      for(const audience of audiences)for(const mode of modes){
        const cell=await run({fixture,mode,operation,audience,expected});
        runs.push({...counts,fixtureSha256,...cell,...summarize(cell.samplesMilliseconds)});
      }
    }
    assert.equal(hash(fixture),fixtureSha256);
    fixtures.push({...counts,fixtureSha256,fixture,projections});
  }
  assert.equal(cleanHead(),commit);
  const withinBudget=meetsBudget(runs);
  const result={
    version:3,...environment,commit,node:process.version,platform:process.platform,arch:process.arch,os:release(),
    cpu:hardware[0]?.model??"unknown",logicalCpus:hardware.length,memoryBytes:totalmem(),
    scope:"Isolated public synthetic projection only. Excludes input cloning, gathering, rendering and transport.",
    cache:"No application cache. Cold uses a fresh clone, warm reuses frozen input.",
    warmups,samples,percentiles:"nearest rank",limitMs,withinBudget,fixtures,runs
  };
  return result;
}

async function save(result){
  const {runs,withinBudget,commit,engine}=result;
  const directory=new URL("../dist/benchmarks/",import.meta.url);
  await mkdir(directory,{recursive:true});
  const file=new URL("public-movement-"+engine+"-"+commit+"-"+Date.now()+".json",directory);
  await writeFile(file,JSON.stringify(result)+"\n");
  console.table(runs.map(({scenario,vehicles,audience,operation,mode,p50,p95})=>({scenario,vehicles,audience,operation,mode,p50,p95})));
  console.log(fileURLToPath(file),{withinBudget});
  if(!withinBudget)process.exitCode=1;
}

// Route an in-memory origin to tracked ES modules only. No listener or live URL.
export const origin="https://movement.invalid/";
export function allowedModule(url){
  if(!url.startsWith(origin))return false;
  const name=url.slice(origin.length);
  return name==="experiments/architecture/public-movement.mjs"||
    /^module\/(rules\/(?:deluxe\/)?|data\/)[a-z0-9-]+\.mjs$/.test(name);
}

async function chromiumBenchmark(){
  const supplied=process.env.BA_PLAYWRIGHT_MODULE;
  if(!supplied)throw new Error("Set BA_PLAYWRIGHT_MODULE to the local Playwright package directory.");
  const modulePath=resolve(supplied);
  const require=createRequire(import.meta.url);
  const {chromium}=require(modulePath);
  const playwright=require(join(modulePath,"package.json")).version;
  const modules=new Map();
  for(const name of git("ls-files","module","experiments/architecture").split(/\r?\n/)){
    const url=origin+name;
    if(allowedModule(url))modules.set(url,await readFile(new URL("../"+name,import.meta.url)));
  }
  const browser=await chromium.launch({headless:true});
  try {
    const viewport={width:1280,height:900};
    const page=await browser.newPage({viewport,serviceWorkers:"block"});
    const failures=[];
    page.on("pageerror",error=>failures.push(error.message));
    await page.route("**/*",route=>{
      const url=route.request().url();
      if(url===origin)return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Movement lab</title><link rel='icon' href='data:,'>"});
      if(modules.has(url))return route.fulfill({contentType:"text/javascript",body:modules.get(url)});
      failures.push(url);
      return route.abort();
    });
    await page.goto(origin);
    const environment=await page.evaluate(async()=>{
      const lab=await import("/experiments/architecture/public-movement.mjs");
      window.measureCell=lab.measure;
      return {userAgent:navigator.userAgent,viewport:{width:innerWidth,height:innerHeight},visibility:document.visibilityState};
    });
    assert.deepEqual(environment.viewport,viewport);
    assert.equal(environment.visibility,"visible");
    const result=await benchmark(async input=>{
      const encoded=JSON.stringify(input);
      return page.evaluate(json=>{
        if(document.visibilityState!=="visible")throw new Error("Hidden measurement page");
        const data=JSON.parse(json);
        const cell=window.measureCell(data);
        if(JSON.stringify(data)!==json)throw new Error("Browser input changed");
        return cell;
      },encoded);
    },{engine:"chromium",browser:browser.version(),playwright,...environment});
    assert.deepEqual(failures,[]);
    return result;
  } finally {
    await browser.close();
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length>3||process.argv[2]&&process.argv[2]!=="--chromium")throw new Error("Expected optional --chromium");
  const head=cleanHead();
  const result=process.argv[2]?await chromiumBenchmark():await benchmark(measure,{engine:"node"});
  assert.equal(result.commit,head);
  await save(result);
}
