// SPDX-License-Identifier: GPL-3.0-only
import {WEB_SOURCE,laserWeb,webChoice,webCovered} from "../rules/laser-web.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";

export async function configureLaserWeb(actor,payload,state,allowed) {
  if(state.active)throw new Error("Set up laser sensors between encounters.");
  if(actor.type!=="vehicle"||!allowed)throw new Error("Only the GM can change laser sensors after the first build.");
  requireAllowedSource("A laser sensor",WEB_SOURCE,worldPublications());
  const web=actor.items.get(payload.itemId),{side,members}=payload;
  if(!laserWeb(web)||(web.system.quantity??1)!==1)throw new Error("Choose one installed laser sensor.");
  if(typeof side!=="string"||!webCovered(actor.system,side))throw new Error("Choose a facing with armor.");
  if(!Array.isArray(members)||new Set(members).size!==members.length||
    members.some(id=>typeof id!=="string"||!webChoice(actor.items.get(id))))
    throw new Error("Select installed response weapons or computer gunners once each.");
  const result=await confirmedWrite(()=>web.update({"system.mount":side,"system.linkMembers":members}),
    ()=>web.system.mount===side&&JSON.stringify(web.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("The laser sensor setup was not confirmed saved.");
  return web.name+" on "+side+" armor: "+(members.length?members.map(id=>actor.items.get(id).name).join(", "):"no responses selected")+".";
}
