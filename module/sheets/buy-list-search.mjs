// SPDX-License-Identifier: GPL-3.0-only
// The search boxes above the personal equipment, tripod weapon and skill lists. Each narrows the choices its list was
// drawn with, by name or by the other terms the catalogue answers to, so the list itself still decides what is on offer.
import {PRESETS} from "../data/equipment.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {personalTerms,skillTerms,vehicleTerms} from "../data/also-called.mjs";
import {SKILLS} from "../rules/characters.mjs";
import {buyListSearch} from "../rules/buy-list.mjs";
import {bindEquipmentKeys} from "./design-totals.mjs";

const SKILL_ENTRIES=Object.freeze(Object.fromEntries(Object.entries(SKILLS).map(([key,name])=>[key,Object.freeze({name,system:Object.freeze({})})])));

export const BUY_LIST_SEARCHES=Object.freeze([
  {search:"personalSearch",list:"personalPreset",actions:["setupPersonal","buyPersonal"],catalogue:PERSONAL_PRESETS,termsOf:personalTerms,noun:"equipment choice"},
  {search:"tripodSearch",list:"tripodPreset",actions:["setupTripod","buyTripod"],catalogue:PRESETS,termsOf:vehicleTerms,noun:"equipment choice"},
  {search:"skillSearch",list:"characterSkill",actions:["skillCheck","improveSkill","skillContest"],catalogue:SKILL_ENTRIES,termsOf:skillTerms,noun:"skill"}
]);

// `remember` keeps the typed search and the choice shown for the next render.
export function bindBuyListSearches(root,{signal,remember=()=>{},announce=()=>{}}={}) {
  for(const {search:name,list,actions,catalogue,termsOf,noun="equipment choice"} of BUY_LIST_SEARCHES) {
    const search=root.querySelector(`[data-input="${name}"]`),select=root.querySelector(`[data-input="${list}"]`);
    if(!search||!select)continue;
    const count=root.querySelector(`[data-buy-list-count="${list}"]`),drawn=[...select.options].map(option=>[option.value,catalogue[option.value],option]);
    const buttons=actions.map(action=>root.querySelector(`[data-action="${action}"]`)).filter(button=>button&&!button.disabled);
    const filter=(live=false)=>{
      const chosen=select.value,found=buyListSearch(drawn.filter(([,preset])=>preset),search.value,termsOf).map(([,,option])=>option);
      select.replaceChildren(...found);
      if(found.length)select.value=found.some(option=>option.value===chosen)?chosen:found[0].value;
      for(const button of buttons)button.disabled=!found.length;
      const summary=`${found.length} ${noun}${found.length===1?"":"s"}`;
      if(count)count.textContent=summary;
      if(live)announce(summary);
    };
    bindEquipmentKeys({search,select,clear:()=>{filter(true);remember();}},{signal});
    search.addEventListener("input",()=>filter(true),{signal});
    filter(false);
  }
}
