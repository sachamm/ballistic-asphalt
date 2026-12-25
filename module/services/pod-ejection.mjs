// SPDX-License-Identifier: GPL-3.0-only
// Ejecting weapon pods in play (issue #27; Compendium 1990 p. 83). A firing action with no dice: the vehicle is
// read, the firing action is recorded with a read-back, and the side pods with an ejection system (or the top pod) go, with
// the weapons in it, in one update of the vehicle's items, read back. If that update does not land, the firing
// action is given back. The obstacle each pod leaves is placed by the GM.
import {POD_GROUPS,POD_TOP,podEjectionGroup,podEjectionRefusal,podsEjected,podEjectors} from "../rules/weapon-pods.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// `deps`: crewActor, barredPassenger, turnKey, rejectionText and refresh (the vehicle's performance) from the dispatcher.
export async function ejectPods(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText,refresh}) {
  if(actor.type!=="vehicle")throw new Error("Eject weapon pods from their vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to eject the weapon pods.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  // The side pods go together; a pod on top goes on its own. With nothing asked for, the side pods when there are any.
  if(payload.group!==undefined&&!POD_GROUPS.includes(payload.group))throw new Error("Eject the side pods or the top pod.");
  const group=payload.group??podEjectionGroup(actor.items.contents);
  const refusal=podEjectionRefusal(actor.items.contents,group);
  if(refusal)throw new Error(refusal);
  const sides=podEjectors(actor.items.contents,group).map(pod=>pod.system.mount),ids=podsEjected(actor.items.contents,group);
  const key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the pods were not ejected.`),{publicMessage:"The firing action was not recorded; the pods were not ejected. The GM has the reason."});
  const gone=()=>ids.every(id=>(actor.items.get(id)?.system.durability?.value??0)<=0);
  const ejected=await confirmedWrite(()=>actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.durability.value":0}))),gone);
  if(!ejected.saved) {
    // Part of the update may have landed: the firing action comes back only when nothing was ejected.
    const none=ids.every(id=>(actor.items.get(id)?.system.durability?.value??0)>0);
    const back=none?await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior):{saved:false};
    throw Object.assign(new Error(`${actor.name}: ejecting the pods was not saved${ejected.error?` (${rejectionText(ejected.error)})`:""}; ${none?`nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}`:"check the pods and their weapons, some may be marked as gone"}.`),{publicMessage:`${actor.name}: ejecting the pods was not saved. The GM has the reason.`});
  }
  let note="";
  try{await refresh(actor);}catch(error){note=` Its top speed and handling were not refreshed (${rejectionText(error)}); the GM refreshes the vehicle.`;}
  const count=sides.length;
  return `${actor.name}: ${person.name} ejects ${count===1?`the ${sides[0]} weapon pod`:"both weapon pods"} (firing action), with the weapons in ${count===1?"it":"them"}. GM: place ${count===1?"an obstacle counter":`${count} obstacle counters`} ${group===POD_TOP?"behind":"beside"} the vehicle, as for a dropped weapon, and mark ${count===1?"it":"each"} as an obstacle Region.${note}`;
}
