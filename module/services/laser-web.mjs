// SPDX-License-Identifier: GPL-3.0-only
import {WEB_SOURCE,laserWeb,webChoice,webCovered,externalWebLocations,lostWebs} from "../rules/laser-web.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";

export async function configureLaserWeb(actor,payload,state,allowed) {
  if(state.active)throw new Error("Set up laser sensors between encounters.");
  if(actor.type!=="vehicle"||!allowed)throw new Error("Only the GM can change laser sensors after the first build.");
  requireAllowedSource("A laser sensor",WEB_SOURCE,worldPublications());
  const web=actor.items.get(payload.itemId),{side,members}=payload;
  if(!laserWeb(web)||(web.system.quantity??1)!==1)throw new Error("Choose one installed laser sensor.");
  const external=externalWebLocations(actor.system,actor.items.contents).find(entry=>entry.value===side);
  if(typeof side!=="string"||!external&&!webCovered(actor.system,side))throw new Error("Choose a facing with armor or an intact external location.");
  if(!Array.isArray(members)||new Set(members).size!==members.length||
    members.some(id=>typeof id!=="string"||!webChoice(actor.items.get(id),actor.system,actor.items.contents)))
    throw new Error("Select installed response weapons or computer gunners once each.");
  const result=await confirmedWrite(()=>web.update({"system.mount":side,"system.linkMembers":members}),
    ()=>web.system.mount===side&&JSON.stringify(web.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("The laser sensor setup was not confirmed saved.");
  return web.name+" on "+(external?.label??side+" armor")+": "+(members.length?members.map(id=>actor.items.get(id).name).join(", "):"no responses selected")+".";
}

// Tire and individually targeted equipment hits skip body damage and its
// dependent losses. Settle broken attachments before retiring these hits.
export async function settleExternalWebs(actor) {
  const ids=lostWebs(actor.system,actor.items.contents).filter(id=>actor.items.get(id)?.system.mount?.includes(":"));
  if(!ids.length)return;
  const result=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.durability.value":0}))),
    ()=>ids.every(id=>actor.items.get(id)?.system.durability.value===0));
  if(!result.saved)throw new Error("The loss of an external laser sensor was not confirmed saved.");
}
