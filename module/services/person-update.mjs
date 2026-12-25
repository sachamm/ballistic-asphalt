// SPDX-License-Identifier: GPL-3.0-only
// One update of a character together with any of their own Items (issue #35). A personal action used to write the Item and then the
// character in two unchecked updates, so a refused one was still reported as done, with the action spent and the item unchanged or the
// reverse. An Item belongs to its Actor, so both go in one Actor update (Foundry v14: one database write, all or none), judged by reading
// it back whether or not the call threw. Nothing is replayed.
import {confirmedWrite} from "./evening-out.mjs";
import {reasonedError,gmNotice,failureText} from "./gm-notice.mjs";

// An Item's change inside its Actor's update: {_id, ...} from dotted paths.
export function itemPatch(item,fields) {
  const patch={_id:item.id};
  for(const [path,value] of Object.entries(fields)) {
    const keys=path.split(".");let target=patch;
    for(const key of keys.slice(0,-1))target=target[key]??={};
    target[keys.at(-1)]=value;
  }
  return patch;
}
// Saves, or throws "<name>: <what> could not be saved (<reason>); nothing changed." saved(): whether everything asked for reads back.
export async function savePerson(actor,update,saved,what) {
  const result=await confirmedWrite(()=>actor.update(update),saved);
  if(result.saved) {
    if(result.error)console.warn("ballistic-asphalt | personal action saved with an error",result.error);
    return;
  }
  const text=reason=>`${actor.name}: ${what} could not be saved (${reason}); nothing changed.`;
  throw result.error?reasonedError(result.error,text):new Error(text("the update was refused"));
}
// For a step at phase end, whose outcome is a report line: "" when saved, otherwise a public fragment
// ("could not be saved (the GM has the reason)"), the failure's own text going to the GM's notice.
export async function tryPerson(actor,update,saved) {
  const result=await confirmedWrite(()=>actor.update(update),saved);
  if(result.saved) {
    if(result.error)console.warn("ballistic-asphalt | personal action saved with an error",result.error);
    return "";
  }
  if(result.error)gmNotice(`${actor.name}: a personal action's update failed (${failureText(result.error)}).`);
  return result.error?"could not be saved (the GM has the reason)":"could not be saved (the update was refused)";
}
// A new Item on a character, which no Actor update can create: read back by its new id, whether or not the call threw.
// charged: what was already paid for it (its own keyed funds entry), named so that it is not bought twice.
export async function addPersonItem(actor,data,charged=0) {
  const before=new Set(actor.items.map(item=>item.id));
  const result=await confirmedWrite(()=>actor.createEmbeddedDocuments("Item",[data]),()=>actor.items.some(item=>!before.has(item.id)));
  if(result.saved) {
    if(result.error)console.warn("ballistic-asphalt | personal item added with an error",result.error);
    return;
  }
  const text=reason=>charged
    ?`${actor.name}: $${charged} was charged, but ${data.name} could not be added (${reason}). Do not buy it again: the GM adds it or refunds the charge.`
    :`${actor.name}: ${data.name} could not be added (${reason}); nothing changed.`;
  const error=result.error?reasonedError(result.error,text):new Error(text("the creation was refused"));
  throw charged?Object.assign(error,{committed:true}):error;
}
// Takes one of a character's Items off their record and reads it back.
export async function removePersonItem(actor,item) {
  const result=await confirmedWrite(()=>actor.deleteEmbeddedDocuments("Item",[item.id]),()=>!actor.items.get(item.id));
  if(result.saved)return;
  const text=reason=>`${actor.name}: ${item.name} could not be removed (${reason}); nothing changed.`;
  throw result.error?reasonedError(result.error,text):new Error(text("the deletion was refused"));
}
