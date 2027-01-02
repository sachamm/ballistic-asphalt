// SPDX-License-Identifier: GPL-3.0-only
// The names players see and the other terms a search answers to (issue #522). The naming rule is in docs/licensing.md.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {INSTALLABLE_PRESETS,PRESETS,AMMUNITION_VARIANTS,searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {TERM_KEYS,personalTerms,skillTerms,vehicleTerms} from "../module/data/also-called.mjs";
import {SKILLS} from "../module/rules/characters.mjs";
import {buyListSearch} from "../module/rules/buy-list.mjs";
import {allowedPublications,presetListLabel,sourceOf,withdrawalOf,OPTIONAL_PUBLICATIONS} from "../module/rules/publications.mjs";

const everything=allowedPublications(Object.fromEntries(OPTIONAL_PUBLICATIONS.map(id=>[id,true])));
// Entries that are sold. A withdrawn entry is in no list (see tests/mine-thrower.test.mjs).
const SOLD=Object.entries(INSTALLABLE_PRESETS).filter(([,preset])=>!withdrawalOf(preset));
const SKILL_ROWS=Object.entries(SKILLS).map(([key,name])=>[key,{name,system:{}}]);
const find=(query,type="")=>searchEquipment(query,type,{allowed:everything}).map(entry=>entry.value);
const findPersonal=query=>buyListSearch(Object.entries(PERSONAL_PRESETS),query,personalTerms).map(([key])=>key);
const findSkill=query=>buyListSearch(SKILL_ROWS,query,skillTerms).map(([key])=>key);

test("every other term belongs to an entry or load that is still in its catalogue",()=>{
  const loads=new Set([...Object.values(PRESETS),...Object.values(PERSONAL_PRESETS)].map(preset=>preset.flags["ballistic-asphalt"].ammunition?.variant).filter(Boolean));
  assert.deepEqual(TERM_KEYS.vehicle.filter(key=>!INSTALLABLE_PRESETS[key]),[]);
  assert.deepEqual(TERM_KEYS.personal.filter(key=>!PERSONAL_PRESETS[key]),[]);
  assert.deepEqual(TERM_KEYS.loads.filter(key=>!loads.has(key)),[]);assert.ok(Object.keys(AMMUNITION_VARIANTS).length);
  assert.deepEqual(TERM_KEYS.skills.filter(key=>!SKILLS[key]),[]);
});

test("each entry is found by its own name and by each of its other terms",()=>{
  for(const [key,preset] of SOLD)for(const query of [preset.name,...vehicleTerms(key,preset)])assert.ok(find(query).includes(key),`${key}: ${query}`);
  for(const [key,preset] of Object.entries(PERSONAL_PRESETS))for(const query of [preset.name,...personalTerms(key,preset)])assert.ok(findPersonal(query).includes(key),`${key}: ${query}`);
  for(const [key,name] of Object.entries(SKILLS))for(const query of [name,...skillTerms(key)])assert.ok(findSkill(query).includes(key),`${key}: ${query}`);
});

test("another term is only searched: no name or list label shows it, and no item carries it",()=>{
  for(const [catalogue,termsOf] of [[INSTALLABLE_PRESETS,vehicleTerms],[PERSONAL_PRESETS,personalTerms]])for(const [key,preset] of Object.entries(catalogue)) {
    const terms=termsOf(key,preset),words=new Set(`${preset.name} ${presetListLabel(preset)}`.split(/[^A-Za-z0-9-]+/));
    for(const term of terms) {
      assert.notEqual(preset.name.toLowerCase(),term.toLowerCase(),key);
      if(/^[A-Z]\w*[A-Z]\w*$/.test(term))assert.equal(words.has(term),false,`${key} shows ${term}`);
      assert.equal(JSON.stringify(preset).includes(`"${term}"`),false,key);
    }
  }
  for(const [key,name] of Object.entries(SKILLS))for(const term of skillTerms(key))assert.notEqual(name.toLowerCase(),term.toLowerCase(),key);
});

test("names are unique within each list, and each label ends with its book and page",()=>{
  for(const catalogue of [INSTALLABLE_PRESETS,PERSONAL_PRESETS]) {
    const names=Object.values(catalogue).map(preset=>preset.name.toLowerCase());
    assert.deepEqual(names.filter((name,index)=>names.indexOf(name)!==index),[]);
    for(const preset of Object.values(catalogue))assert.ok(presetListLabel(preset).startsWith(`${preset.name} · `)&&presetListLabel(preset).endsWith(` p. ${sourceOf(preset).page}`),preset.name);
  }
  assert.equal(presetListLabel(PRESETS.gun),"Machine gun · Classic p. 55");assert.equal(presetListLabel({name:"Homemade"}),"Homemade");
});

test("a magazine of a loaded rocket is found by the load's terms too",()=>{
  for(const [base,term] of [["rocketArmorPiercing","AP"],["miniRocketTraining","Paint pellet ammunition"]])for(const size of [1,2,3]) {
    const key=`${base}Magazine${size}`;
    assert.ok(vehicleTerms(key,PRESETS[key]).includes(term),key);assert.ok(find(term).includes(key),key);
  }
});

test("a short form finds the entries it stands for and not every name with those letters",()=>{
  const rr=find("rr");assert.ok(rr.includes("recoilless"));
  assert.ok(rr.every(key=>vehicleTerms(key,INSTALLABLE_PRESETS[key]).some(term=>/\bRR\b/.test(term))),rr.join(" "));
  // The word also finds an entry with a longer short form that starts with it, or with that word in its name or kind.
  assert.ok(find("ir").includes("irSight"));assert.deepEqual(find("ir sight"),["irSight"]);
  assert.ok(find("hd").includes("heavySmoke")&&find("hd").includes("heavyShocks"));
  assert.deepEqual(find("RR"),rr,"capitals make no difference");
  assert.ok(find("ramplate").includes("ramplate"));assert.ok(find("ram plate").includes("ramplate"));
  assert.ok(findPersonal("smg").every(key=>personalTerms(key,PERSONAL_PRESETS[key]).includes("SMG")));
  // Every word has to match, and an empty search leaves the list as it was.
  assert.deepEqual(find("ramplate laser"),[]);assert.equal(find("  ").length,SOLD.length);
});

test("coined book terms stay out of the labels players see and only answer searches",async()=>{
  const coined=/gyroslugger|grasshopper|stowaway|windjammer/i;
  for(const catalogue of [INSTALLABLE_PRESETS,PERSONAL_PRESETS])for(const [key,preset] of Object.entries(catalogue))assert.doesNotMatch(preset.name,coined,key);
  const texts=value=>typeof value==="string"?[value]:Object.values(value).flatMap(texts);
  const lang=JSON.parse(await readFile(new URL("../lang/en.json",import.meta.url),"utf8"));
  assert.deepEqual(texts(lang).filter(text=>coined.test(text)),[]);
  assert.deepEqual(findPersonal("gyroslugger").sort(),["gyroslugger1","gyroslugger2","underRifleGyroslugger"]);
  assert.ok(findPersonal("URGS").includes("underRifleGyroslugger"));assert.ok(findPersonal("TWGM").includes("tripodWireMissileReload"));
});

test("dispatched actions use plain feedback and pending cards while preserving command keys",async t=>{
  const gameplay=new URL("../module/services/gameplay.mjs",import.meta.url);
  const source=await readFile(gameplay,"utf8");
  const {requestAction}=await import(gameplay);
  const {actionFeedbackText}=await import("../module/sheets/action-feedback.mjs");
  // Include direct comparisons, inline lists and both local and imported action groups.
  const actions=new Set(Array.from(source.matchAll(/\baction\s*===\s*["'](\w+)["']/g),match=>match[1]));
  for(const [,local,inline] of source.matchAll(/(?:\b\w+_ACTIONS\s*=\s*\[([^\]]+)\]|\[([^\]]+)\]\.includes\(action\))/g)) {
    for(const [,key] of (local??inline).matchAll(/["'](\w+)["']/g))actions.add(key);
  }
  for(const [,names,path] of source.matchAll(/import\s*\{([^}]*_ACTIONS[^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    const service=await import(new URL(path,gameplay));
    for(const name of names.match(/\w+_ACTIONS/g))for(const key of service[name])actions.add(key);
  }
  for(const key of ["fireGyroslugger","loadGyroslugger","reloadGyroslugger","setupGyroShell","buyGyroShell","toggleWindjammer","stockDesign","pickUpObstacle","personalAttack"])assert.ok(actions.has(key),key);
  for(const [key,value] of Object.entries({game:{user:{id:"player"},users:{activeGM:{id:"gm",query:async()=>"Speed choice locked."}},settings:{get:()=>({})}},foundry:{utils:{escapeHTML:String,deepClone:structuredClone}},ChatMessage:{create:data=>data}})) {
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>prior?Object.defineProperty(globalThis,key,prior):delete globalThis[key]);
    globalThis[key]=value;
  }
  for(const action of actions) {
    const message=await requestAction(action,"Actor.example");
    assert.equal(message.flags["ballistic-asphalt"].command.action,action);
    if(action==="lockSpeed")assert.match(message.content,/Speed choice locked/);
    const feedback=actionFeedbackText({action,stage:"pending"});
    const coined=/gyroslugger|gyro\s*shell|grasshopper|stowaway|windjammer|stock\s*design/i;
    assert.doesNotMatch(feedback,coined,action);
    assert.doesNotMatch(message.content,coined,action);
    if(coined.test(action))assert.ok(message.content.includes(feedback.match(/^Last request: ([^.]+)\./)[1]+": awaiting GM resolution"),action);
    if(action==="personalAttack")assert.match(message.content,/personalAttack: awaiting GM resolution/);
  }
});
