// SPDX-License-Identifier: GPL-3.0-only
// View-only explanations for a character's gear-position controls during an
// encounter: the vest's and backpack's position buttons, Move equipment, and
// Wear / Remove face equipment. Each sentence is the service's own refusal,
// from the shared checks in rules/gear-readiness, in the services' order.
// The commands stay enabled; the services check everything again when one is
// sent, including the phase, unfinished movement and the counter. A check
// that depends on where the counter stands (reaching a laid-down backpack)
// is not predicted: from that point on nothing is said.
import {backpackItem} from "../rules/personal-storage.mjs";
import {planPersonalStorage} from "../services/personal-storage.mjs";
import {gearContextRefusal,backpackPositionRefusal,backpackLoadRefusal,vestPositionRefusal,visionItemRefusal,visionPositionRefusal,loadRefusal} from "../rules/gear-readiness.mjs";

// Malformed records are reported by the service when a command is sent.
function quietly(explain) {
  try{return explain()??"";}catch{return "";}
}

const VEST=[["worn","Wear vest"],["carried","Carry vest by hand"]];
const BACKPACK=[["worn","Wear backpack"],["laidDown","Lay backpack down"],["carried","Carry backpack by hand"]];
const VISION=[["worn","Wear face equipment"],["carried","Remove face equipment"]];

function vestRefusal(person,items,item,mode,state,actors) {
  return gearContextRefusal(person,state,actors,{allowSeated:true})??vestPositionRefusal(person.system,items,item,mode);
}
function backpackRefusal(person,items,item,mode,state,actors) {
  const refusal=gearContextRefusal(person,state,actors)??backpackPositionRefusal(item,mode);
  if(refusal||item.system.wearMode==="laidDown")return refusal;
  return backpackLoadRefusal(person.system,items,item,mode);
}
function visionRefusal(person,item,mode,state,actors) {
  return visionItemRefusal(item)??gearContextRefusal(person,state,actors,{allowSeated:true})??visionPositionRefusal(person,item,mode);
}
// Moving to one destination ("" is carried and ready). A move into or out of
// a backpack needs the counter beside it, so it is never predicted refused
// past the encounter checks.
function moveRefusal(person,item,destination,state,actors) {
  let parts;
  // storageMove's refusals are plain Errors; anything else is a malformed
  // record, which the service reports when the command is sent.
  try{parts=planPersonalStorage(person,item.id,destination||undefined);}catch(error){if(error?.constructor!==Error)throw error;return error.message;}
  const backpacks=[parts.old,parts.pack].filter(pack=>pack&&backpackItem(pack)),timed=backpacks.length>0;
  const refusal=gearContextRefusal(person,state,actors,{checkAction:timed,allowSeated:!timed});
  if(refusal||timed)return refusal;
  return loadRefusal(person.system,parts.proposed);
}

// Same refusals are merged: "Wear vest and Carry vest by hand unavailable now: …".
function grouped(sheetId,item,entries) {
  const byText=new Map();
  for(const [key,label,text] of entries)if(text){if(!byText.has(text))byText.set(text,[]);byText.get(text).push([key,label]);}
  const help=[],helpFor={};
  [...byText].forEach(([text,controls],index)=>{
    const id=`${sheetId}-gear-unavailable-${item.id}-${index}`;
    const labels=controls.map(([,label])=>label);
    help.push({id,text:`${labels.length>1?`${labels.slice(0,-1).join(", ")} and ${labels.at(-1)}`:labels[0]} unavailable now: ${text}`});
    for(const [key] of controls)helpFor[key]=id;
  });
  return {gearHelp:help,gearHelpFor:helpFor};
}

// The explanations for one personal equipment row. `destinations` are the
// Move equipment choices the row offers, as [value, label]; Move equipment
// is explained only when every one of them would be refused.
export function gearRowHelp({sheetId,person,item,state,actors=[],destinations=[]}) {
  if(!state?.active)return {gearHelp:[],gearHelpFor:{}};
  const items=person.items?.contents??[...(person.items??[])],data=item.system??{},entries=[];
  if(data.kind==="personalVest"&&data.personal)for(const [mode,label] of VEST)entries.push([mode,label,quietly(()=>vestRefusal(person,items,item,mode,state,actors))]);
  if(data.kind==="personalBackpack"&&data.personal)for(const [mode,label] of BACKPACK)entries.push([mode,label,quietly(()=>backpackRefusal(person,items,item,mode,state,actors))]);
  if(data.personalVision)for(const [mode,label] of VISION)entries.push([mode,label,quietly(()=>visionRefusal(person,item,mode,state,actors))]);
  if(destinations.length) {
    const refusals=destinations.map(([value,label])=>[label,quietly(()=>moveRefusal(person,item,value,state,actors))]);
    if(refusals.every(([,text])=>text)) {
      const distinct=new Set(refusals.map(([,text])=>text));
      entries.push(["move","Move equipment",distinct.size===1?refusals[0][1]:refusals.map(([label,text])=>`${label}: ${text}`).join(" ")]);
    }
  }
  return grouped(sheetId,item,entries);
}
