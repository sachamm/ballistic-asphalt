// SPDX-License-Identifier: GPL-3.0-only
// What the Equipment Catalogue shows (UI/UX Workbench spec §6), worked out from plain data without Foundry. `t(key, data)`
// is the localizer; every string a person reads comes through it or is a preset's own name.
import {catalogTabsFor,classifyCatalogPreset,groupCatalogPresets} from "./catalog-categories.mjs";
import {formatSpaceFraction} from "./vehicle-schematic-vm.mjs";
import {grenadeDelayMin} from "../ruleset-view.mjs";
import {icon} from "../icons.mjs";
import {buyListOrder,buyListSearch} from "../../rules/buy-list.mjs";
import {canStartWorn} from "../../rules/worn-gear.mjs";
import {GAS_SOURCE} from "../../rules/gasoline.mjs";
import {militaryOf,presetAllowed,presetListLabel,sourceLabel,sourceOf} from "../../rules/publications.mjs";

export const COMPARE_LIMIT=3;
const L="BA.Catalogue.";
const GLYPHS=Object.freeze({"hand-weapons":"weapon","grenades-explosives":"fire","tripods-heavy":"target","armor-protection":"armor","carrying-kits":"cargo","vision-electronics":"search","aquatic-escape":"boat","melee-gear":"edit"});
export const domKey=key=>String(key).replace(/[^A-Za-z0-9_-]/g,"-");
const count=(t,key,value,data={})=>t(`${L}${key}.${value===1?"One":"Many"}`,{count:value,...data});

/** The figures of one entry, in the order they are read. */
export function presetStats(preset,t) {
  const {system}=preset,rows=[],add=(key,data)=>rows.push({key,text:t(`${L}Stat.${key}`,data)});
  if(system.fullLoad)add("fullLoad",{});
  else if(Number.isFinite(system.ge))add("load",{value:system.ge});
  if(Number.isFinite(system.weight))add("weight",{value:system.weight});
  if(Number.isFinite(system.spaces))add("spaces",{value:formatSpaceFraction(system.spaces)});
  add("cost",{value:Number(system.cost??0).toLocaleString("en-US")});
  if((system.durability?.max??0)>0)add("points",{value:system.durability.max});
  if(preset.type==="weapon"&&Number.isFinite(system.toHit))add("toHit",{value:system.toHit});
  if(preset.type==="weapon"&&system.damage)add("damage",{value:system.damage});
  if((system.ammunition?.max??0)>0)add("shots",{value:system.ammunition.max});
  return rows;
}

function entryView(key,preset,{t,sheetId,selected,pinned,fuseView,vehicle,ready,staging}) {
  const id=domKey(key);
  const dedicated=vehicle?classifyCatalogPreset(preset,{key})?.dedicatedCommand:null;
  const arc=vehicle&&preset.type==="weapon";
  return {key,name:preset.name,dedicated,draggable:vehicle&&ready&&!dedicated,arc,staging,
    mountLabel:vehicle?t(`${L}Mount.${arc?preset.system.mount??"front":"equipment"}`):"",
    fuse:selected===key?fuseView:null,chooseId:`${sheetId}-choose-${id}`,pinId:`${sheetId}-pin-${id}`,selected:selected===key,pinned:pinned.includes(key),
    chooseLabel:t(`${L}${selected===key?"Chosen":"Choose"}`),pinLabel:t(`${L}${pinned.includes(key)?"Unpin":"Pin"}`),pinDisabled:!pinned.includes(key)&&pinned.length>=COMPARE_LIMIT,
    military:militaryOf(preset),source:vehicle?presetListLabel(preset):sourceOf(preset)?sourceLabel(sourceOf(preset)):"",stats:presetStats(preset,t)};
}
// Fuse and timer choices of an ordinary grenade (rules/grenades.mjs checks them again).
export const takesFuse=preset=>preset?.system.kind==="personalGrenade"&&preset.system.grenadeFuse!==undefined&&preset.system.grenadeType!=="fireBomb";

const comparedView=({name,stats,pinLabel})=>({name,stats,pinLabel});
function targetView({target,queue,t,vehicle}) {
  const state=target?.state??"none",name=vehicle&&state==="observer"?"":target?.name??"";
  const prefix=L+(vehicle?"Vehicle.":"Target.");
  const waiting=queue.entries.filter(entry=>["queued","sending"].includes(entry.status)).length;
  return {state,name,heading:name&&state!=="closed"?t(prefix+"For",{name}):t(prefix+"Heading"),
    message:state==="ready"?"":state==="locked"&&target.reason?t(prefix+"locked",{name,reason:target.reason}):t(prefix+state,{name,reason:""}),
    block:queue.block&&["ready","locked","draft"].includes(state)?{text:queue.block.text,busy:queue.busy,canAccept:queue.canAccept===true}:null,
    waiting:waiting?count(t,"Queue.Waiting",waiting):"",
    entries:queue.entries.length>1||queue.entries.some(entry=>entry.status!=="complete")?queue.entries.map(entry=>({label:entry.label,status:t(`${L}Status.${entry.status}`),text:["complete","queued","sending"].includes(entry.status)?"":entry.text})):[]};
}

/**
 * input: {t, sheetId, targetType, presets, publications, termsOf, tab, query, selected, expanded:Set, pinned:[key],
 * destination, fuse, delay, ruleset, radioAllowed, target:{state,name}, queue:{entries,busy,block,canAccept}, vertical}.
 * target.state: "ready", "locked", "observer", "draft", "closed" or "none".
 */
export function catalogueView(input) {
  const {t,sheetId,targetType="driver",presets,publications,termsOf=()=>[],query="",expanded=new Set(),target}=input;
  const vehicle=targetType==="vehicle",privateView=!vehicle||["ready","locked","draft"].includes(target?.state);
  const queue={entries:[],busy:false,block:null,...(privateView?input.queue:{})};
  const view=targetView({target,queue,t,vehicle}),staging=vehicle&&view.state==="draft"&&target.staging===true;
  const ready=(view.state==="ready"||staging)&&!queue.block;
  if(staging)view.message=t(L+"Staging");
  const tabs=catalogTabsFor(targetType),tab=tabs.some(entry=>entry.id===input.tab)?input.tab:"all";
  const offered=Object.entries(presets).filter(([,preset])=>presetAllowed(preset,publications));
  const allowed=new Set(offered.map(([key])=>key));
  const selected=allowed.has(input.selected)?input.selected:"",pinned=(input.pinned??[]).filter(key=>allowed.has(key)).slice(0,COMPARE_LIMIT);
  const matching=entries=>buyListSearch(entries,query,termsOf);
  const found=new Set(matching(offered).map(([key])=>key));
  const groups=new Map(groupCatalogPresets(offered,{targetType}).map(group=>[group.primaryKey,group]));
  const rows=buyListOrder([...groups.values()].map(group=>[group.primaryKey,group.entries[0].preset]))
    .map(([key])=>groups.get(key)).filter(group=>(tab==="all"||group.tabId===tab)&&group.entries.some(entry=>found.has(entry.key)));
  const minDelay=grenadeDelayMin(input.ruleset),delays=[0,1,2,3,4,5].slice(minDelay);
  const chosen=selected?presets[selected]:null,fuse=takesFuse(chosen)?{value:input.fuse==="radio"&&!input.radioAllowed?"timer":input.fuse??"timer",delay:delays.includes(input.delay)?input.delay:1}:null;
  const fuseView=fuse?{legend:t(`${L}Options`,{name:chosen.name}),fuseId:`${sheetId}-fuse`,delayId:`${sheetId}-delay`,timed:fuse.value==="timer",
    choices:["timer","impact",...(input.radioAllowed?["radio"]:[])].map(value=>({value,label:t(`${L}Fuse.${value}`),selected:value===fuse.value})),
    delays:delays.map(value=>({value,label:count(t,"Delay",value),selected:value===fuse.delay}))}:null;
  const shared={t,sheetId,selected,pinned,fuseView,vehicle,ready,staging};
  const cards=rows.map(group=>{
    // A search that only a variant answers shows the card with that variant in view.
    const [first,...rest]=group.entries,searched=query.trim()&&!found.has(first.key);
    const open=rest.length>0&&(expanded.has(first.key)||searched||rest.some(entry=>entry.key===selected)),id=domKey(first.key);
    return {...entryView(first.key,first.preset,shared),category:tab==="all"?t(`${L}Tabs.${group.tabId}`):"",glyph:vehicle?"":icon(GLYPHS[group.tabId]??"info",{size:24}),
      headingId:`${sheetId}-card-${id}`,variantsId:`${sheetId}-variants-${id}`,variantsToggleId:`${sheetId}-more-${id}`,open,
      variantsLabel:rest.length?count(t,"Variants",rest.length):"",variants:open?rest.map(entry=>entryView(entry.key,entry.preset,shared)):[]};
  });
  // What the search would also find in books the GM has turned off: said, but not offered.
  const off=matching(Object.entries(presets).filter(([key])=>!allowed.has(key)));
  const hidden=groupCatalogPresets(off,{targetType}).filter(group=>tab==="all"||group.tabId===tab).reduce((sum,group)=>sum+group.entries.length,0);
  const wearable=!vehicle&&Boolean(chosen)&&canStartWorn(chosen.system);
  const destination=vehicle?(privateView?input.destinationId??"":""):wearable&&input.destination==="worn"?"worn":"carried";
  const dedicated=vehicle&&chosen&&classifyCatalogPreset(chosen,{key:selected})?.dedicatedCommand;
  const unavailable=dedicated?t(L+"Dedicated"):vehicle&&chosen&&ready&&input.incompatible?t(L+"NoBay"):"";
  const add=vehicle?t(L+(staging?"Stage":"Install")):t(L+"Add",{place:t(`${L}Destination.${destination}`)});
  return {
    sheetId,tab,query,vertical:input.vertical===true,vehicle,staging,unavailable,
    bays:vehicle&&privateView?(input.bays??[]).map(row=>({...row,selected:row.value===destination})):[],
    tabs:tabs.map(entry=>({id:entry.id,domId:`${sheetId}-tab-${entry.id}`,label:t(`${L}Tabs.${entry.id}`),selected:entry.id===tab,tabIndex:entry.id===tab?0:-1})),
    fuelTank:vehicle&&tab==="power-drive-craft"&&publications?.has(GAS_SOURCE.publication)&&!query.trim(),
    panelId:`${sheetId}-panel`,
    target:view,cards,count:count(t,"Found",cards.length),hidden:hidden?count(t,"HiddenByBook",hidden):"",
    empty:cards.length?"":t(`${L}${hidden?"OnlyInDisabledBooks":query.trim()?"NoResults":"NothingHere"}`,{query:query.trim()}),
    compare:pinned.map(key=>({key,...comparedView(entryView(key,presets[key],shared)),removeId:`${sheetId}-unpin-${domKey(key)}`})),
    selection:chosen?{key:selected,name:chosen.name,wearable,destination,destinations:vehicle?[]:["carried",...(wearable?["worn"]:[])].map(value=>({value,label:t(`${L}Destination.${value}`),selected:value===destination}))}:null,
    footer:{summary:chosen?chosen.name:t(`${L}NothingChosen`),add,disabled:!ready||!chosen||Boolean(unavailable),
      reason:!chosen?t(`${L}ChooseFirst`):unavailable||(!ready?queue.block?.text||view.message:"")},
    selected,pinned,destination,fuse:fuse?.value??"",delay:fuse?.delay??null
  };
}
/** Where focus goes when the focused card is gone: the row now in its place, else the last row, else the search box. */
export function focusFallback(before,after,key) {
  const index=before.indexOf(key);
  return after.includes(key)?key:after[Math.min(Math.max(index,0),after.length-1)]??null;
}
/** The line shown while a card is pointed at or focused: what adding it would do to the load. */
export function loadPreview({now,after,limit,refusal=""},name,t) {
  if(refusal)return {text:`${name}: ${refusal}`,tone:"crit"};
  return {text:t(`${L}Preview`,{name,now,after,limit}),tone:after>=limit?"warn":"ok"};
}
