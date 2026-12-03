// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=true;this.form={};this.events=[];}
  async submit(){this.events.push("submit");await new Promise(resolve=>setImmediate(resolve));this.events.push("saved");}
  async close(){this.events.push("closed");return this;}
  _onChangeForm(){this.events.push("autosave");}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}}};
const {BallisticActorSheet,BallisticItemSheet}=await import("../module/sheets/record-sheet.mjs");
test("closing an editable record waits for the final focused field to save",async()=>{
  for(const Sheet of [BallisticActorSheet,BallisticItemSheet]){
    const sheet=new Sheet(),closing=sheet.close();assert.deepEqual(sheet.events,["submit"]);
    await closing;assert.deepEqual(sheet.events,["submit","saved","closed"]);
  }
});
test("closing an observer record never submits changes",async()=>{
  const sheet=new BallisticActorSheet();sheet.isEditable=false;await sheet.close();assert.deepEqual(sheet.events,["closed"]);
});

test("action selectors do not trigger document autosave while named record fields still do",()=>{
  const sheet=new BallisticActorSheet();
  sheet._onChangeForm({}, {target:{matches:()=>true}});assert.deepEqual(sheet.events,[]);
  sheet._onChangeForm({}, {target:{matches:()=>false}});assert.deepEqual(sheet.events,["autosave"]);
});
