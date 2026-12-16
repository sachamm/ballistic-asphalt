// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import {movementFixture} from "../experiments/architecture/movement-fixture.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {publicMovement,summarize} from "../scripts/benchmark-public-movement.mjs";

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
