// SPDX-License-Identifier: GPL-3.0-only
// What the vehicle sheet shows for a weapon that can hold a mixed load. No Foundry globals.
import {ammunitionSupply} from "../rules/ammunition.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {MIXED_LOAD_SOURCE,loadableRounds,feedRounds,roundName,roundLabel,listedRounds} from "../rules/mixed-loads.mjs";
import {presetAllowed} from "../rules/publications.mjs";

// Mixed loads (Compendium 1990 p. 84) for a weapon whose catalogue sells it other rounds: what each magazine holds
// from the top down, what may be loaded, and, in an encounter, the rounds the firer may pick.
// `allowed`: the world's publications. Without the rule's book only a load already aboard is shown, with nothing
// offered; rounds from a book the world has not allowed are not named as loadable.
export function mixedLoadContext(item,feeds,{sheetId,active,initialized,vehicle,allowed}) {
  if(!vehicle||item.type!=="weapon"||item.system.personal||item.system.location==="cargo"||!feeds.length)return null;
  let kinds;try{kinds=loadableRounds(item.system);}catch{return null;}
  if(kinds.length<2)return null;
  const ruled=allowed.has(MIXED_LOAD_SOURCE.publication),listed=feeds.some(feed=>feed.rounds?.length);
  if(!ruled&&!listed)return null;
  const sold=kinds.filter((key,index)=>!index||presetAllowed(PRESETS[key],allowed));
  const own=kinds[0],held=feed=>feedRounds(item.system,feed)??Array(feed.ammunition.value).fill(own);
  let inUse=null;try{inUse=ammunitionSupply(item.system);}catch{}
  const choices=active&&inUse?.roundSelector?[...new Set(held(inUse))].map((key,index)=>({value:index?key:"",label:`${roundLabel(key)}${index?"":" (top)"}`})):[];
  return {
    helpId:`${sheetId}-rounds-help-${item.id}`,names:sold.map(roundName).join(", "),setup:!initialized,loadable:ruled&&sold.length>1,
    feeds:feeds.map((feed,index)=>({label:index?`Extra ${index}`:"Built-in",selector:Boolean(feed.roundSelector),rounds:feed.ammunition.value?listedRounds(held(feed)):"empty"})),
    several:feeds.length>1,choices:choices.length>1?choices:null,next:active&&inUse?.ammunition.value?roundLabel(held(inUse)[0]):""
  };
}
