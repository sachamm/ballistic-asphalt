// SPDX-License-Identifier: GPL-3.0-only
// The search boxes above the personal equipment and tripod weapon lists (issue #522).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BUY_LIST_SEARCHES,bindBuyListSearches} from "../module/sheets/buy-list-search.mjs";

function control(props={}) {return Object.assign(new EventTarget(),{value:"",...props});}
function lists(personal=["heavyPistol","smg","rifle"]) {
  const parts={},add=(selector,part)=>parts[selector]=part;
  for(const {search,list,actions,catalogue} of BUY_LIST_SEARCHES) {
    const keys=list==="personalPreset"?personal:list==="characterSkill"?["driving","gunnery","handgunner","mechanic"]:["gun","laser"];
    assert.ok(keys.every(key=>catalogue[key]));
    add(`[data-input="${search}"]`,control());
    add(`[data-input="${list}"]`,control({value:keys[0],options:keys.map(value=>({value})),focus(){},replaceChildren(...options){this.options=options;if(!options.some(option=>option.value===this.value))this.value=options[0]?.value??"";}}));
    add(`[data-buy-list-count="${list}"]`,{});for(const action of actions)add(`[data-action="${action}"]`,{disabled:false});
  }
  return {parts,root:{querySelector:selector=>parts[selector]??null}};
}

test("the personal, tripod and skill lists narrow as the reader types and come back when the search is cleared",()=>{
  const {parts,root}=lists();let remembered=0;const announced=[];bindBuyListSearches(root,{remember:()=>remembered++,announce:text=>announced.push(text)});
  const search=parts['[data-input="personalSearch"]'],select=parts['[data-input="personalPreset"]'],count=parts['[data-buy-list-count="personalPreset"]'],buy=parts['[data-action="buyPersonal"]'];
  const type=value=>{search.value=value;search.dispatchEvent(new Event("input"));return select.options.map(option=>option.value);};
  assert.equal(count.textContent,"3 equipment choices");
  assert.deepEqual(announced,[],"initial render does not spam the live announcer");
  assert.deepEqual(type("smg"),["smg"]);assert.equal(select.value,"smg");assert.equal(count.textContent,"1 equipment choice");
  assert.deepEqual(announced,["1 equipment choice"]);
  assert.deepEqual(type("no such thing"),[]);assert.equal(buy.disabled,true);assert.equal(count.textContent,"0 equipment choices");
  const escape=new Event("keydown",{cancelable:true});escape.key="Escape";search.dispatchEvent(escape);
  assert.deepEqual([search.value,select.options.length,buy.disabled,remembered],["",3,false,1]);
  select.value="rifle";type("rifle");type("");assert.equal(select.value,"rifle","the choice is kept while it is still listed");
  const tripod=parts['[data-input="tripodSearch"]'];tripod.value="mg";tripod.dispatchEvent(new Event("input"));
  assert.deepEqual(parts['[data-input="tripodPreset"]'].options.map(option=>option.value),["gun"]);
  const skillSearch=parts['[data-input="skillSearch"]'],skillSelect=parts['[data-input="characterSkill"]'],skillCount=parts['[data-buy-list-count="characterSkill"]'];
  const typeSkill=value=>{skillSearch.value=value;skillSearch.dispatchEvent(new Event("input"));return skillSelect.options.map(option=>option.value);};
  assert.equal(skillCount.textContent,"4 skills");
  assert.deepEqual(typeSkill("handgunner"),["handgunner"]);assert.equal(skillCount.textContent,"1 skill");
  assert.deepEqual(typeSkill("driver"),["driving"]);
  assert.deepEqual(typeSkill("gunner"),["gunnery","handgunner"]);
  assert.deepEqual(typeSkill("personal weapons"),["handgunner"]);
  assert.deepEqual(typeSkill("no such skill"),[]);assert.equal(parts['[data-action="skillCheck"]'].disabled,true);
  const clearSkill=new Event("keydown",{cancelable:true});clearSkill.key="Escape";skillSearch.dispatchEvent(clearSkill);
  assert.deepEqual([skillSearch.value,skillSelect.options.length,parts['[data-action="skillCheck"]'].disabled],["",4,false]);
});

test("a search kept from the last render applies at once, and a button that was off stays off",()=>{
  const {parts,root}=lists();parts['[data-input="personalSearch"]'].value="smg";parts['[data-action="buyPersonal"]'].disabled=true;
  bindBuyListSearches(root);
  assert.deepEqual(parts['[data-input="personalPreset"]'].options.map(option=>option.value),["smg"]);assert.equal(parts['[data-action="buyPersonal"]'].disabled,true);
  bindBuyListSearches({querySelector:()=>null});
});

test("each search box is labelled, described and next to the list it narrows",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const {search,list} of BUY_LIST_SEARCHES) {
    assert.match(template,new RegExp(`<label>Search [^<]+<input type="search" data-input="${search}"[^>]*aria-describedby="\\{\\{attackErrorPrefix\\}\\}-${search}-help"></label><label>[^<]+<select data-input="${list}">`));
    assert.ok(template.includes(`<p data-buy-list-count="${list}"></p><p id="{{attackErrorPrefix}}-${search}-help">`));
  }
});
