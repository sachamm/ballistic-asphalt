// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), printed p. 90.
import {crewSealView,environmentalProtection} from "../rules/crew-seal.mjs";

export async function crewAir(actor,payload,state,people) {
  if(actor.type!=="vehicle"||!actor.system.initialized)throw new Error("Choose a built vehicle.");
  const view=crewSealView(actor.system,actor.items.contents,state);
  if(!view)throw new Error("Fit a sealed crew compartment first.");
  const save=async(field,value)=>{
    const written=await actor.update({["system."+field]:value});
    if(!written||actor.system[field]!==value)throw new Error("The change to the sealed compartment did not save.");
  };
  if(payload.operation==="refill"||payload.operation==="reseal") {
    if(state.active)throw new Error("Restore the compartment between encounters.");
    if(payload.operation==="refill") {
      await save("reserveAirUsed",0);
      return actor.name+": reserve air refilled.";
    }
    if(view.dp<=0)throw new Error("Repair the shielding first.");
    await save("sealBreached",false);
    return actor.name+": seal restored after repairs.";
  }
  if(payload.operation!=="exposure")throw new Error("Choose a crew air operation.");
  if(!people)return actor.name+": nobody aboard. Reserve unchanged.";
  const {minutes,hazard}=payload;
  const result=environmentalProtection(view,{minutes,hazard,people});
  if(result.spent)await save("reserveAirUsed",view.used+result.spent);
  if(hazard==="filtered")return actor.name+": filterable air for "+minutes+" min. No hazardous exposure. "+result.left+" person-minutes left.";
  const source=view.failure||"Reserve air";
  const duration=time=>Number(time.toFixed(3));
  return actor.name+" ("+hazard+", "+people+" aboard): "+source+". Protected for "+duration(result.covered)+
    " min, unprotected for "+duration(result.unprotected)+" min. "+result.left+" person-minutes left.";
}
