// SPDX-License-Identifier: GPL-3.0-only
import {confirmedWrite} from "./evening-out.mjs";
import {ejectable,emptyFeeds} from "../rules/combat-accessories.mjs";
import {magazineFeeds} from "../rules/ammunition.mjs";

export async function ejectAmmunition(actor,payload,state,{crewActor,barredPassenger,turnKey}) {
  const person=crewActor(actor,payload.person,"driver"),key=turnKey(state);
  if(actor.system.destroyed||barredPassenger(actor.system,person.id)||!actor.system.crew.some(entry=>entry.actorId===person.id&&["driver","gunner"].includes(entry.role)))
    throw new Error("Choose a driver or gunner aboard a working vehicle.");
  const weapon=actor.items.get(payload.itemId);
  if(!weapon||!ejectable(weapon))throw new Error("Select a loaded weapon with an ejector.");
  const prior=person.system.lastFired??"";
  if(prior===key)throw new Error("This crew member has already used the firing action.");
  const count=()=>magazineFeeds(weapon.system).reduce((sum,feed)=>sum+feed.ammunition.value,0),before=count();
  const spent=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!spent.saved)throw new Error("Could not record the firing action. Ammunition retained.");
  const saved=await confirmedWrite(()=>weapon.update(emptyFeeds(weapon.system)),()=>count()===0);
  if(!saved.saved) {
    const undo=before===count()&&await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>person.system.lastFired===prior);
    throw new Error(undo.saved?"Ammunition retained. Firing action restored.":"Check the weapon and firing action before continuing.");
  }
  return actor.name+" ejects all ammunition from "+weapon.name+" (firing action).";
}
