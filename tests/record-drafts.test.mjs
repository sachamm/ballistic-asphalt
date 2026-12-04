// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {RecordDrafts} from "../module/sheets/record-drafts.mjs";
test("remote edits preserve a draft and expose a conflict without submitting it",()=>{
  const drafts=new RecordDrafts();drafts.remember("system.speed",15,10);
  assert.deepEqual(drafts.project("system.speed",20),{value:15,conflict:true});
  assert.deepEqual(drafts.changes(()=>20),{changes:{},conflicts:["system.speed"]});
  drafts.resolve("system.speed",20,true);assert.deepEqual(drafts.changes(()=>20),{changes:{"system.speed":15},conflicts:[]});
});
test("choosing saved state discards only the selected draft",()=>{
  const drafts=new RecordDrafts();drafts.remember("name","New name","Old name");drafts.remember("system.speed",15,10);
  drafts.resolve("system.speed",20,false);
  assert.deepEqual(drafts.changes(name=>name==="name"?"Old name":20),{changes:{name:"New name"},conflicts:[]});
});
test("an acknowledgment cannot discard an edit made while an earlier save was pending",()=>{
  const drafts=new RecordDrafts();drafts.remember("name","First","Original");const submitted=drafts.changes(()=>"Original").changes;
  drafts.begin(submitted);drafts.remember("name","Second","Original");drafts.acknowledge(submitted,()=>"First");
  assert.deepEqual(drafts.project("name","First"),{value:"Second",conflict:false});
  drafts.begin({name:"Second"});drafts.acknowledge({name:"Second"},()=>"Second");assert.equal(drafts.entries.size,0);
});
test("a revert during an earlier save remains an intentional edit against that acknowledged value",()=>{
  const drafts=new RecordDrafts();drafts.remember("name","First","Original");drafts.begin({name:"First"});drafts.remember("name","Original","Original");
  assert.deepEqual(drafts.changes(()=>"Original"),{changes:{name:"Original"},conflicts:[]});
  assert.deepEqual(drafts.project("name","First"),{value:"Original",conflict:false});
  drafts.acknowledge({name:"First"},()=>"First");assert.deepEqual(drafts.changes(()=>"First"),{changes:{name:"Original"},conflicts:[]});
});
test("an external change during an own save remains a conflict and is not acknowledged away",()=>{
  const drafts=new RecordDrafts();drafts.remember("name","First","Original");drafts.begin({name:"First"});drafts.remember("name","Second","Original");
  drafts.acknowledge({name:"First"},()=>"Other editor");assert.deepEqual(drafts.changes(()=>"Other editor"),{changes:{},conflicts:["name"]});
});
test("canonical acknowledgments distinguish a cleaned value from newer local intent",()=>{
  const drafts=new RecordDrafts();drafts.remember("name","First ","Original");drafts.begin({name:"First "},{name:"First"});
  assert.deepEqual(drafts.project("name","First"),{value:"First ",conflict:false});drafts.acknowledge({name:"First "},()=>"First",{name:"First"});assert.equal(drafts.entries.size,0);
  drafts.remember("name","Second ","First");drafts.begin({name:"Second "},{name:"Second"});drafts.remember("name","Third","First");drafts.acknowledge({name:"Second "},()=>"Second",{name:"Second"});assert.deepEqual(drafts.changes(()=>"Second"),{changes:{name:"Third"},conflicts:[]});
});
test("saved matching values clear their draft and reversion removes unnecessary writes",()=>{
  const drafts=new RecordDrafts();drafts.remember("system.speed",15,10);
  assert.deepEqual(drafts.project("system.speed",15),{value:15,conflict:false});assert.equal(drafts.entries.size,0);
  drafts.remember("enabled",false,true);drafts.remember("enabled",true,true);assert.equal(drafts.entries.size,0);
});
