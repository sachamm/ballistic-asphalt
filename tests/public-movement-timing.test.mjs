// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {movementFixture,movementScenarioFixtures} from "../experiments/architecture/movement-fixture.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {measure,publicMovement} from "../experiments/architecture/public-movement.mjs";
import {allowedModule,meetsBudget,origin,summarize} from "../scripts/benchmark-public-movement.mjs";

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

test("the two original public fixtures retain their December 15 identities",()=>{
  const digest=input=>createHash("sha256").update(JSON.stringify(input)).digest("hex");
  assert.equal(digest(movementFixture()),"ed754e9ab1e61b23331aefa67b1f7d31dc7b963859fe407c9fd3892beb3576fa");
  assert.equal(digest(movementFixture({vehicles:48,hazards:400})),"4aaeaf3fda7ffe6257d7c247637e5aab187e2ee5e97f26ff1a24418bc5a21498");
});

test("feature projections are deterministic, restricted to GM and owner, and leave inputs intact",()=>{
  const inputs=movementScenarioFixtures(),original=structuredClone(inputs);
  assert.deepEqual(inputs,movementScenarioFixtures());
  for(const input of Object.values(inputs)){
    const {snapshot,payload}=input;
    assert.equal(snapshot.participants.length,11);
    assert.equal(snapshot.obstacles.length,11);
    assert.equal(snapshot.zones.length,100);
    const {spent,difficulty,preview,path}=planVehicleMove(snapshot,payload);
    for(const operation of ["legality","preview"]){
      const expected={available:true,spent,difficulty};
      if(operation==="preview")Object.assign(expected,{destination:preview,path});
      for(const audience of ["gm","owner"])assert.deepEqual(publicMovement(input,operation,audience),expected);
      for(const audience of ["observer","unknown",undefined]){
        assert.deepEqual(publicMovement(input,operation,audience),{available:false});
      }
    }
  }
  assert.deepEqual(inputs,original);
});

test("surface, straddle, bank and searchlight modifiers affect the original bend",()=>{
  const {terrain,searchlight}=movementScenarioFixtures();
  const base=publicMovement(movementFixture(),"legality","gm").difficulty;
  const plan=planVehicleMove(terrain.snapshot,terrain.payload);
  assert.equal(plan.ground.surface,"offroad");
  assert.equal(plan.ground.straddling,true);
  assert.equal(plan.bank.bank,"left");
  assert.equal(plan.difficulty,base+3);
  terrain.snapshot.terrainRegions.pop();
  assert.equal(publicMovement(terrain,"legality","gm").difficulty,base+2);
  assert.deepEqual(searchlight.payload,movementFixture().payload);
  assert.equal(publicMovement(searchlight,"legality","gm").difficulty,base+3);
});

test("moving each near miss onto the bend triggers the matching refusal",()=>{
  const {water,rubble}=movementScenarioFixtures();
  for(const [input,reason] of [[water,"water-maneuver"],[rubble,"rubble-entry"]]){
    assert.equal(publicMovement(input,"preview","owner").available,true);
    input.snapshot.terrainRegions[0].shapes[0].x=1000;
    assert.deepEqual(publicMovement(input,"preview","owner"),{available:false,reason});
  }
});

test("the jump advances in the air and clears only a low enough counter",()=>{
  const {jump}=movementScenarioFixtures();
  const plan=planVehicleMove(jump.snapshot,jump.payload);
  assert.equal(plan.airborne.flownInches,1);
  assert.equal(plan.travel.ground,null);
  assert.deepEqual(plan.travel.air,plan.path);
  assert(plan.travel.fall.feetAt(1)>3);
  jump.snapshot.obstacles[0].height=10;
  assert.deepEqual(publicMovement(jump,"preview","gm"),{available:false,reason:"movement-contact"});
});

test("the budget requires every distinct 12/100 cell and excludes stress",()=>{
  const runs=[];
  for(const scenario of ["baseline","terrain","water","rubble","jump","searchlight"]){
    for(const operation of ["legality","preview"])for(const audience of ["gm","owner"])for(const mode of ["cold","warm"]){
      runs.push({scenario,vehicles:12,hazards:100,operation,audience,mode,p95:50});
    }
  }
  assert(meetsBudget([...runs,{...runs[0],vehicles:48,hazards:400,p95:80}]));
  assert(!meetsBudget(runs.slice(1)));
  assert(!meetsBudget(runs.with(0,runs[1])));
  assert(!meetsBudget(runs.with(47,{...runs[47],p95:50.01})));
});
