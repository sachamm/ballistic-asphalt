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
  drafts.remember("name","Second","Original");drafts.acknowledge(submitted);
  assert.equal(drafts.project("name","First").value,"Second");
  drafts.resolve("name","First",true);drafts.acknowledge({name:"Second"});assert.equal(drafts.entries.size,0);
});
test("saved matching values clear their draft and reversion removes unnecessary writes",()=>{
  const drafts=new RecordDrafts();drafts.remember("system.speed",15,10);
  assert.deepEqual(drafts.project("system.speed",15),{value:15,conflict:false});assert.equal(drafts.entries.size,0);
  drafts.remember("enabled",false,true);drafts.remember("enabled",true,true);assert.equal(drafts.entries.size,0);
});
