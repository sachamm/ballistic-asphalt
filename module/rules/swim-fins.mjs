// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 47: aquatic footwear carried at 1 GE
// (0 GE while worn), allowing 7.5 mph swimming in deep water; 10 phases to
// don and 5 phases to doff. Pure helpers only; no Foundry globals.
import {choice} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

export const SWIM_FINS_KIND="personalSwimFins";
export const SWIM_FINS_PUT_ON_PHASES=10; // 2 seconds
export const SWIM_FINS_REMOVE_PHASES=5; // 1 second (together)
export const SWIM_FINS_SPEED=7.5; // 7.5 mph swimming speed in deep water

export const swimFinsItem=item=>Boolean(item?.system?.personal&&item.system.kind===SWIM_FINS_KIND);
export const swimFinsBulk=mode=>choice(mode,["carried","worn"],"swim fins mode")==="worn"?0:1;
export const wearsSwimFins=items=>Array.isArray(items)&&items.some(item=>swimFinsItem(item)&&!item.system.storedIn&&item.system.wearMode==="worn"&&(item.system.durability?.value??0)>0);

export function validateSwimFins(items) {
  let worn=0;
  for(const fins of items.filter(swimFinsItem)) {
    const mode=choice(fins.system.wearMode??"carried",["carried","worn"],"swim fins mode");
    if((fins.system.quantity??1)!==1)throw new Error("Track swim fins as individual equipment records.");
    if(mode==="worn")worn+=1;
  }
  if(worn>1)throw new Error("Only one pair of swim fins can be worn at a time.");
}

export function swimFinsChange(items,itemId,mode,{ruleset=CLASSIC_RULESET}={}) {
  const fins=items.find(item=>item.id===itemId);
  if(!swimFinsItem(fins)){swimFinsBulk(mode);throw new Error("Choose an available individual pair of swim fins.");}
  const ge=swimFinsBulk(mode);
  if(fins.system.storedIn||(mode==="worn"&&(fins.system.durability?.value??0)<=0)||(fins.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored individual pair of swim fins.");
  }
  const previous=fins.system.wearMode??"carried";
  if(previous===mode)throw new Error("These swim fins are already in that mode.");
  if(mode==="worn"&&items.some(item=>item.id!==fins.id&&swimFinsItem(item)&&item.system.wearMode==="worn")) {
    throw new Error("Only one pair of swim fins can be worn at a time.");
  }
  const proposed=items.map(item=>item.id===fins.id?{id:item.id,type:item.type,system:{...item.system,wearMode:mode,ge}}:item);
  validateSwimFins(proposed);
  const perTurn=phasesPerTurn(ruleset);
  return {
    fins,
    mode,
    ge,
    previous,
    phases:mode==="worn"?2*perTurn:perTurn,
    proposed
  };
}
