// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {LocalWriteDrain,LOCAL_WRITE_LIMIT} from "../experiments/architecture/local-write-drain.mjs";
import {LOCAL_DRAIN_CASES} from "./fixtures/local-write-drain-cases.mjs";
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const reason=code=>error=>error.code===code;

for(const row of LOCAL_DRAIN_CASES)test(`preimplementation local settlement case: ${row.id}`,async()=>{
  const drain=new LocalWriteDrain(),tasks=new Map(row.pending.map(id=>[id,deferred()])),error=new Error("Synthetic uncertainty"),results=[];
  for(const [id,task]of tasks)results.push(drain.run(id,()=>task.promise).then(value=>({id,value}),failure=>({id,failure})));
  assert.deepEqual(drain.snapshot(),{version:1,admission:"open",pending:row.pending,acknowledged:[],uncertain:[]});
  let settled=false;const waiting=drain.drain().then(snapshot=>{settled=true;return snapshot;});
  await turn();assert.equal(settled,row.pending.length===0);
  assert.throws(()=>drain.run("late",()=>assert.fail("Late callback invoked")),reason("local-drain-closed"));
  for(const [id,task]of [...tasks].reverse())row.uncertain.includes(id)?task.reject(error):task.resolve(id);
  const final=await waiting;await Promise.all(results);
  assert.deepEqual(final,{version:1,admission:"closed",pending:[],acknowledged:row.acknowledged,uncertain:row.uncertain});
  assert.deepEqual(drain.snapshot(),final);assert.strictEqual(drain.drain(),drain.drain());
});

test("drain accounts for a callback before synchronous reentrant closure",async()=>{
  const drain=new LocalWriteDrain(),held=deferred();let waiting;
  const result=drain.run("first",()=>{assert.deepEqual(drain.snapshot().pending,["first"]);waiting=drain.drain();assert.throws(()=>drain.run("nested",()=>assert.fail()),reason("local-drain-closed"));return held.promise;});
  let settled=false;waiting.then(()=>{settled=true;});await turn();assert.equal(settled,false);
  held.resolve(42);assert.equal(await result,42);assert.deepEqual((await waiting).acknowledged,["first"]);
});

test("a rejection closes admission while another accepted callback is still pending",async()=>{
  const drain=new LocalWriteDrain(),held=deferred(),failure=deferred(),error=new Error("Unknown outcome");
  const first=drain.run("held",()=>held.promise),second=drain.run("failed",()=>failure.promise);const caught=assert.rejects(second,error);
  failure.reject(error);await caught;assert.deepEqual(drain.snapshot(),{version:1,admission:"closed",pending:["held"],acknowledged:[],uncertain:["failed"]});
  let settled=false;const waiting=drain.drain().then(value=>{settled=true;return value;});await turn();assert.equal(settled,false);
  assert.throws(()=>drain.run("later",()=>assert.fail()),reason("local-drain-closed"));held.resolve();await first;assert.deepEqual((await waiting).uncertain,["failed"]);
});

test("an after-persistence lost acknowledgment remains uncertain and never retries",async()=>{
  const drain=new LocalWriteDrain();let value=3,calls=0;const error=new Error("Acknowledgment lost");
  await assert.rejects(drain.run("effect",async()=>{calls++;value=2;throw error;}),error);
  const result=await drain.drain();assert.equal(value,2);assert.equal(calls,1);assert.deepEqual(result.uncertain,["effect"]);
  assert.throws(()=>drain.run("retry",()=>{calls++;}),reason("local-drain-closed"));assert.equal(calls,1);
});

test("a synchronous exception is retained before run returns its rejecting promise",async()=>{
  const drain=new LocalWriteDrain(),error={synthetic:true};const result=drain.run("throw",()=>{throw error;});
  assert.deepEqual(drain.snapshot().uncertain,["throw"]);assert.equal(drain.snapshot().admission,"closed");await assert.rejects(result,e=>e===error);
});

test("returned thenables stay pending through assimilation and nested resolution",async()=>{
  const drain=new LocalWriteDrain(),held=deferred();const result=drain.run("thenable",()=>({then(resolve){resolve(held.promise);}}));
  const waiting=drain.drain();await turn();assert.deepEqual(drain.snapshot().pending,["thenable"]);held.resolve("saved");assert.equal(await result,"saved");assert.deepEqual((await waiting).acknowledged,["thenable"]);
});

test("a throwing then accessor closes admission without exposing its error in snapshots",async()=>{
  const drain=new LocalWriteDrain(),error=new Error("Synthetic private content");const result=drain.run("accessor",()=>Object.defineProperty({},"then",{get(){throw error;}}));
  await assert.rejects(result,error);assert.deepEqual((await drain.drain()).uncertain,["accessor"]);assert(!JSON.stringify(drain.snapshot()).includes(error.message));
});

for(const property of ["constructor","then"])test(`a decorated native Promise with throwing ${property} rejects without stranding its ledger entry`,async()=>{
  const drain=new LocalWriteDrain(),error=new Error("Synthetic Promise accessor failure"),value=Promise.resolve(1);
  Object.defineProperty(value,property,{get(){throw error;}});
  let result;assert.doesNotThrow(()=>{result=drain.run("decorated",()=>value);});
  await assert.rejects(result,error);assert.deepEqual(await drain.drain(),{version:1,admission:"closed",pending:[],acknowledged:[],uncertain:["decorated"]});
});

for(const first of ["fulfill","reject"])test(`a decorated native Promise that calls both handlers remains ${first} exactly once`,async()=>{
  const drain=new LocalWriteDrain(),error=new Error("Synthetic duplicate notification"),value=Promise.resolve(1);let calls=0;
  value.then=(yes,no)=>{calls++;if(first==="fulfill"){yes(7);no(error);yes(9);}else{no(error);yes(7);no(error);}throw new Error("Throw after settlement");};
  const result=drain.run("decorated",()=>value);
  if(first==="fulfill")assert.equal(await result,7);else await assert.rejects(result,error);
  const final=await drain.drain();assert.equal(calls,1);assert.deepEqual(final.pending,[]);
  assert.deepEqual(final.acknowledged,first==="fulfill"?["decorated"]:[]);assert.deepEqual(final.uncertain,first==="reject"?["decorated"]:[]);
  assert.deepEqual(drain.snapshot(),final);
});

test("fulfilled undefined/false results are acknowledgments, not proof that a document changed",async()=>{
  const drain=new LocalWriteDrain();assert.equal(await drain.run("undefined",()=>undefined),undefined);assert.equal(await drain.run("false",()=>false),false);
  assert.deepEqual((await drain.drain()).acknowledged,["undefined","false"]);
});

test("a pending promise stays pending across repeated reads and drain requests",async()=>{
  const drain=new LocalWriteDrain(),held=deferred(),result=drain.run("pending",()=>held.promise),waiting=drain.drain();let settled=false;waiting.then(()=>{settled=true;});
  for(let i=0;i<5;i++){await turn();assert.strictEqual(drain.drain(),waiting);assert.deepEqual(drain.snapshot().pending,["pending"]);assert.equal(settled,false);}
  held.resolve();await result;await waiting;
});

test("immutable detached snapshots neither alter accounting nor retain callback values",async()=>{
  const drain=new LocalWriteDrain(),held=deferred(),payload={synthetic:1},result=drain.run("write",()=>held.promise),before=drain.snapshot();
  assert(Object.isFrozen(before)&&Object.values(before).filter(Array.isArray).every(Object.isFrozen));assert.throws(()=>before.pending.push("forged"));
  held.resolve(payload);assert.strictEqual(await result,payload);assert.deepEqual(before.pending,["write"]);assert(!JSON.stringify(drain.snapshot()).includes("synthetic"));
});

test("operation IDs cannot be reused before or after acknowledgment",async()=>{
  const drain=new LocalWriteDrain(),held=deferred(),result=drain.run("same",()=>held.promise);let calls=0;
  assert.throws(()=>drain.run("same",()=>{calls++;}),reason("local-drain-reuse"));held.resolve();await result;
  assert.throws(()=>drain.run("same",()=>{calls++;}),reason("local-drain-reuse"));assert.equal(calls,0);
});

test("invalid IDs and callbacks are refused without coercion or ledger consumption",()=>{
  const drain=new LocalWriteDrain();let coerced=0,calls=0;
  for(const id of [undefined,null,1,Symbol("id"),{toString(){coerced++;return "id";}},""," leading","line\nbreak","x".repeat(129)])assert.throws(()=>drain.run(id,()=>{calls++;}),reason("local-drain-id"));
  for(const operation of [undefined,null,{},1])assert.throws(()=>drain.run("valid",operation),reason("local-drain-operation"));
  assert.equal(coerced,0);assert.equal(calls,0);assert.deepEqual(drain.snapshot().pending,[]);
});

test("ledger exhaustion refuses new callbacks and retains previously acknowledged IDs",async()=>{
  const drain=new LocalWriteDrain();let calls=0;
  for(let i=0;i<LOCAL_WRITE_LIMIT;i++)await drain.run("write-"+i,()=>{calls++;});
  assert.throws(()=>drain.run("overflow",()=>{calls++;}),reason("local-drain-limit"));assert.equal(calls,1024);
  const result=await drain.drain();assert.equal(result.acknowledged.length,1024);assert.deepEqual(result.pending,[]);
});

test("independent ledgers do not fence one another or unregistered writes",async()=>{
  const first=new LocalWriteDrain(),second=new LocalWriteDrain();await first.drain();let value=0;
  await second.run("other-client",()=>{value=1;});value=2;
  assert.deepEqual(first.snapshot(),{version:1,admission:"closed",pending:[],acknowledged:[],uncertain:[]});assert.equal(value,2);await second.drain();
});
