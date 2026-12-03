// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createCommandGate} from "../module/services/command-lock.mjs";
function fixture() {
  const values=new Map(),queues=new Map();
  return {storage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},locks:{request(name,task){const result=(queues.get(name)??Promise.resolve()).then(task);queues.set(name,result.catch(()=>{}));return result;}},world:"test-world",user:"gm"};
}
test("two GM gates execute a shared message once even with stale independent snapshots",async()=>{
  const options=fixture(),first=createCommandGate(options),second=createCommandGate(options);let spent=0;
  await Promise.all([first("message",async()=>{await Promise.resolve();spent++;}),second("message",async()=>{spent++;})]);
  await second("message",async()=>{spent++;});assert.equal(spent,1);
});
test("different messages share one asynchronous mutation queue across tabs",async()=>{
  const options=fixture(),gates=[createCommandGate(options),createCommandGate(options)];let active=0,maximum=0,completed=0;
  await Promise.all(Array.from({length:8},(_,i)=>gates[i%2](`m${i}`,async()=>{active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setImmediate(resolve));completed++;active--;})));
  assert.equal(maximum,1);assert.equal(completed,8);
});
test("interrupted attempts stay claimed and storage failures prevent mutations",async()=>{
  const options=fixture(),first=createCommandGate(options);let attempts=0;
  await assert.rejects(first("failed",async()=>{attempts++;throw new Error("interrupted");}),/interrupted/);await createCommandGate(options)("failed",async()=>{attempts++;});assert.equal(attempts,1);
  const broken=createCommandGate({...options,storage:{getItem:()=>"[]",setItem:()=>{throw new Error("unavailable");}}});await assert.rejects(broken("new",async()=>{attempts++;}),/no command was executed/);assert.equal(attempts,1);
});
test("claims are world scoped, bounded and contain only message IDs",async()=>{
  const options=fixture(),first=createCommandGate(options);let count=0;
  await first("same",async()=>{count++;});await createCommandGate({...options,world:"another-world"})("same",async()=>{count++;});assert.equal(count,2);
  for(let i=0;i<300;i++)await first(`m${i}`,async()=>{});
  const ledger=JSON.parse(options.storage.getItem("ballistic-asphalt:commands:test-world:gm"));assert.equal(ledger.length,256);assert.equal(ledger.at(-1),"m299");
});
