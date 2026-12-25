// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {measure,publicMovement} from "../experiments/architecture/public-movement.mjs";
import {allowedModule,origin,summarize} from "../scripts/benchmark-public-movement.mjs";

test("public lab projects only allowed fields through legality and preview",()=>{
  for(const counts of [{vehicles:12,hazards:100},{vehicles:48,hazards:400}]){
    const input=movementFixture(counts),original=structuredClone(input);
    const {spent,difficulty,preview,path}=planVehicleMove(input.snapshot,input.payload);
    const legal={available:true,spent,difficulty};
    for(const audience of ["gm","owner"]){
      assert.deepEqual(publicMovement(input,"legality",audience),legal);
      assert.deepEqual(publicMovement(input,"preview",audience),{...legal,destination:preview,path});
    }
    assert.deepEqual(input,original);
  }
});
test("public lab withholds a prospective route and rejects unsupported operations",()=>{
  const input=movementFixture();
  input.payload.audience="gm";
  for(const audience of ["observer","unknown",undefined])for(const op of ["legality","preview"]){
    assert.deepEqual(publicMovement(input,op,audience),{available:false});
  }
  assert.throws(()=>publicMovement(input,"commit","gm"),/Unknown operation/);
  Object.assign(input.snapshot.participants[0],{speed:90,remaining:1});
  assert.deepEqual(publicMovement(input,"preview","owner"),{available:false,reason:"movement-order"});
});
test("public lab requires 200 finite nonnegative samples and uses nearest ranks",()=>{
  const values=Array.from({length:200},(_,i)=>200-i);
  assert.deepEqual(summarize(values),{p50:100,p95:190});
  assert.equal(values[0],200);
  assert.throws(()=>summarize(values.slice(1)));
  for(const invalid of [-1,Infinity,NaN])assert.throws(()=>summarize(values.with(0,invalid)));
});

test("isolated browser lab restricts module requests to the in-memory origin",()=>{
  assert(allowedModule(origin+"module/rules/move-plan.mjs"));
  assert(allowedModule(origin+"experiments/architecture/public-movement.mjs"));
  for(const path of ["module/services/gameplay.mjs","module/rules/../../config.mjs","system.json","module/rules/file.mjs?x"]){
    assert.equal(allowedModule(origin+path),false);
  }
  assert.equal(allowedModule("https://elsewhere.invalid/module/rules/move-plan.mjs"),false);
});

test("isolated browser lab serves every module the movement planner imports",async()=>{
  const pending=[origin+"experiments/architecture/public-movement.mjs"],seen=new Set();
  while(pending.length){
    const url=pending.pop();
    if(seen.has(url))continue;
    seen.add(url);
    assert(allowedModule(url),"Not served to the browser: "+url);
    const source=await readFile(new URL("../"+url.slice(origin.length),import.meta.url),"utf8");
    for(const match of source.matchAll(/\b(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url).href);
  }
  assert(seen.has(origin+"module/rules/move-plan.mjs"));
});

test("shared browser and Node sampler verifies output and retains 200 measured calls",()=>{
  const fixture=movementFixture({vehicles:1,hazards:0});
  const request={fixture,operation:"preview",audience:"owner",mode:"warm",expected:publicMovement(fixture,"preview","gm")};
  assert.throws(()=>measure({...request,expected:{}}),/Projection changed/);
  assert.throws(()=>measure({...request,mode:"unsupported"}),/Unknown input/);
  for(const mode of ["cold","warm"]){
    const cell=measure({...request,mode});
    assert.equal(cell.samplesMilliseconds.length,200);
  }
  assert(Object.isFrozen(fixture.snapshot.geometry));
  assert.throws(()=>summarize(new Array(200)));
});
