// SPDX-License-Identifier: GPL-3.0-only
import {ANTI_THEFT_SOURCE,antiTheft,checkAlarm,alarmResponses} from "../rules/anti-theft.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";

export async function configureAntiTheft(actor,{itemId,members},state) {
  if(state.active)throw new Error("Connect dischargers between encounters.");
  requireAllowedSource("Anti-theft system",ANTI_THEFT_SOURCE,worldPublications());
  const unit=actor.items.get(itemId);
  checkAlarm(actor.items.contents,unit,members);
  if(unit.system.antiTheftArmed)throw new Error("Switch off the anti-theft system before rewiring it.");
  const result=await confirmedWrite(()=>unit.update({"system.linkMembers":members}),
    ()=>JSON.stringify(unit.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("The anti-theft connections were not confirmed saved.");
  return actor.name+": anti-theft system connected to "+members.map(id=>actor.items.get(id).name).join(", ")+".";
}

// The owner represents a key holder. No actual combination is stored.
export async function switchAntiTheft(actor,{itemId,armed}) {
  const unit=actor.items.get(itemId);
  if(!antiTheft(unit)||typeof armed!=="boolean")throw new Error("Choose an installed anti-theft system and its setting.");
  if(armed) {
    requireAllowedSource("Anti-theft system",ANTI_THEFT_SOURCE,worldPublications());
    checkAlarm(actor.items.contents,unit,unit.system.linkMembers);
    if(unit.system.durability.value<=0)throw new Error("The anti-theft system is disabled.");
  }
  const result=await confirmedWrite(()=>unit.update({"system.antiTheftArmed":armed}),
    ()=>unit.system.antiTheftArmed===armed);
  if(!result.saved)throw new Error("The anti-theft setting was not confirmed saved.");
  return actor.name+": anti-theft system "+(armed?"armed. It waits while the motor runs.":"switched off.");
}

// Each charge uses its ordinary firing and placement path. A spent or
// damaged charge cannot keep the other connections from firing.
export async function triggerAntiTheft(actor,token,state,{fire,notice}) {
  const ready=()=>alarmResponses(actor.system,actor.items.contents);
  const charges=ready();
  if(!charges)return "";
  if(!charges.length)return actor.name+": no live discharger answers the anti-theft system.";
  const reports=[];
  for(const charge of charges) {
    if(charge.system.automatic) {
      reports.push(charge.name+" stays on automatic.");
      continue;
    }
    const check=()=>{
      if(!ready()?.includes(charge)||foundry.utils.fromUuidSync(token.uuid)!==token||token.actor?.uuid!==actor.uuid)
        throw new Error("The anti-theft system, charge or vehicle counter changed.");
    };
    try{reports.push(...await fire(actor,charge,token,state,check));}
    catch(error){
      notice(charge,error);
      reports.push("GM to check "+charge.name+".");
    }
  }
  return actor.name+" anti-theft response: "+reports.join(" ");
}
