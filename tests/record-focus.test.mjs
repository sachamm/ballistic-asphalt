// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {assignRecordFocusIds,restoreRecordFocus} from "../module/sheets/record-focus.mjs";

function fixture() {
  const dom={body:{isConnected:true}};dom.activeElement=dom.body;
  const root={ownerDocument:dom,querySelectorAll:()=>[],querySelector:()=>null};
  const element=(data={})=>({dataset:{},id:"",isConnected:true,parentElement:root,focuses:0,scrolls:0,
    matches(selector){return selector===":disabled"&&Boolean(this.disabled);},closest:()=>null,focus(){this.focuses++;dom.activeElement=this;},scrollIntoView(){this.scrolls++;},...data});
  return {dom,root,element};
}

test("action focus identity distinguishes existing command variants and survives item reordering",()=>{
  const datasets=[
    ...["select","load","unload","remove"].map(operation=>({action:"magazine",itemId:"gun-a",operation})),
    ...["true","false"].map(single=>({action:"attack",itemId:"gun-a",single})),
    ...["true","false"].map(raised=>({action:"deployGuards",itemId:"pair-a",raised})),
    ...["true","false"].map(present=>({action:"wheel",tire:"1",present})),
    ...["pilot-a","pilot-b"].map(person=>({action:"removeCrew",person})),
    ...["worn","carried"].map(mode=>({action:"wearPersonalVision",itemId:"gear-a",mode})),
    ...["false","true"].map(keep=>({action:"resolveRecordDraft",field:"system.notes",keep})),
    {action:"editItem",itemId:"gun-a"},{action:"editItem",itemId:"gun-b"}
  ];
  const {root,element}=fixture(),first=datasets.map(dataset=>element({dataset}));root.querySelectorAll=()=>first;assignRecordFocusIds(root,"sheet-a");
  assert.equal(new Set(first.map(e=>e.id)).size,first.length);
  const reordered=datasets.toReversed().map(dataset=>element({dataset:Object.fromEntries(Object.entries(dataset).reverse()),textContent:"Changed display name"}));root.querySelectorAll=()=>reordered;assignRecordFocusIds(root,"sheet-a");
  assert.deepEqual(reordered.map(e=>e.id).reverse(),first.map(e=>e.id));
  const other=element({dataset:datasets[0]});root.querySelectorAll=()=>[other];assignRecordFocusIds(root,"sheet-b");assert.notEqual(other.id,first[0].id);
});

test("a dynamic conflict choice can restore after its replacement is created",()=>{
  const {root,dom,element}=fixture(),button=element();root.querySelector=selector=>selector==="#conflict-choice"?button:null;
  restoreRecordFocus(root,{selector:"#conflict-choice",expected:dom.body});assert.equal(dom.activeElement,button);assert.equal(button.focuses,1);assert.equal(button.scrolls,0);
});

test("read-only regions and disclosures receive stable identities independent of their displayed text",()=>{
  const {root,element}=fixture(),regions=[element({dataset:{focusKey:"read-only-details"}}),element({dataset:{focusKey:"records"}})];root.querySelectorAll=()=>regions;assignRecordFocusIds(root,"sheet-a");
  assert(regions.every(r=>r.id));assert.notEqual(regions[0].id,regions[1].id);
  assert(regions.every(r=>r.dataset.keyboardFocus==="true"));
  const replacement=element({dataset:{focusKey:"read-only-details"},textContent:"Different translated details"});root.querySelectorAll=()=>[replacement];assignRecordFocusIds(root,"sheet-a");assert.equal(replacement.id,regions[0].id);
});

test("a disappearing conflict choice moves to the next remaining conflict",()=>{
  const {root,dom,element}=fixture(),next=element();root.querySelector=selector=>selector.startsWith("[data-record-conflicts]")?next:null;
  restoreRecordFocus(root,{selector:"#resolved-choice",field:"system.notes",expected:dom.body});assert.equal(dom.activeElement,next);assert.equal(next.scrolls,1);
});

test("the final conflict returns to its resolved field and reveals collapsed ancestors",()=>{
  const {root,dom,element}=fixture(),details=element({tagName:"DETAILS",open:false}),input=element({name:"system.notes",parentElement:details});root.querySelectorAll=()=>[input];
  restoreRecordFocus(root,{selector:"#resolved-choice",field:"system.notes",expected:dom.body});assert.equal(dom.activeElement,input);assert.equal(details.open,true);assert.equal(input.scrolls,1);
});

test("a user's newer connected focus wins over deferred restoration",()=>{
  const {root,dom,element}=fixture(),newChoice=element(),oldChoice=element();root.querySelector=()=>oldChoice;dom.activeElement=newChoice;
  restoreRecordFocus(root,{selector:"#old",expected:dom.body});assert.equal(dom.activeElement,newChoice);assert.equal(oldChoice.focuses,0);
});

test("the core's already restored replacement remains eligible without changing scroll",()=>{
  const {root,dom,element}=fixture(),button=element();root.querySelector=()=>button;dom.activeElement=button;
  restoreRecordFocus(root,{selector:"#same",expected:button});assert.equal(dom.activeElement,button);assert.equal(button.scrolls,0);
});

test("an observer disclosure remains focusable inside a disabled fieldset",()=>{
  const {root,dom,element}=fixture(),summary=element({tagName:"SUMMARY",closest:()=>({disabled:true})});root.querySelector=()=>summary;
  restoreRecordFocus(root,{selector:"#summary",expected:dom.body});assert.equal(dom.activeElement,summary);assert.equal(summary.scrolls,0);
});

test("restoring a summary preserves its closed disclosure while revealing a hidden outer disclosure",()=>{
  const {root,dom,element}=fixture(),outer=element({tagName:"DETAILS",open:false}),own=element({tagName:"DETAILS",open:false,parentElement:outer}),summary=element({tagName:"SUMMARY",parentElement:own});root.querySelector=()=>summary;
  restoreRecordFocus(root,{selector:"#summary",expected:dom.body});assert.equal(dom.activeElement,summary);assert.equal(own.open,false);assert.equal(outer.open,true);
});

test("an unavailable action falls back to a focusable visible record banner",()=>{
  const {root,dom,element}=fixture(),disabled=element({disabled:true}),banner=element({matches:s=>s===".ba-banner"});root.querySelector=s=>s==="#disabled"?disabled:s===".ba-banner"?banner:null;
  restoreRecordFocus(root,{selector:"#disabled",expected:dom.body});assert.equal(dom.activeElement,banner);assert.equal(banner.tabIndex,-1);assert.equal(banner.scrolls,1);
});

// Issue #821: an open disclosure is remembered under its summary's key, so two with the same words stay apart and
// reworded text does not forget which was open.
test("a disclosure is known by its summary's focus key, and by its words only when it has none",async()=>{
  const {disclosureKey}=await import("../module/sheets/record-focus.mjs");
  const details=summary=>({querySelector:selector=>selector===":scope > summary"?summary:null});
  assert.equal(disclosureKey(details({dataset:{focusKey:"salvo-split-abc"},textContent:"Split this salvo"})),"salvo-split-abc");
  assert.equal(disclosureKey(details({dataset:{focusKey:"salvo-split-def"},textContent:"Split this salvo"})),"salvo-split-def");
  assert.equal(disclosureKey(details({dataset:{},textContent:"  Movement\n"})),"Movement");
  assert.equal(disclosureKey(details(null)),undefined);
  assert.equal(disclosureKey(null),undefined);
});
