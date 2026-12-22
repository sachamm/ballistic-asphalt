// SPDX-License-Identifier: GPL-3.0-only
import {planLinkedDeployment,sameValue} from "../rules/linked-deployments.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";

// `withWeapons`: a mixed link's mechanisms, started by the link's firing
// action; its volley checks the crew member's firing action.
export function prepareLinkedDeployment(actor,payload,state,person,{withWeapons=false}={}) {
 if(!withWeapons&&person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
 const plan=planLinkedDeployment(actor.items.contents.map(item=>item.toObject(true)),payload.itemId,{design:actor.system.design,encounterId:state.id,stamp:phaseStamp(state),raised:payload.raised,withWeapons});
 if((!actor.system.design?.sidecar||!actor.system.sidecar?.attached)&&plan.updates.some(u=>actor.items.get(u._id)?.system?.onSidecar)) {
  throw new Error("Equipment on a detached sidecar cannot be deployed.");
 }
 return plan;
}

// Item and crew persistence are separate calls. Failed intermediate state is
// retained for review; these local readbacks are not a transaction or durability.
// The mechanisms' pending operations, in one batch confirmed by reading back.
// Success needs every operation to read back exactly as planned. A failure
// lists, as `error.started`, the mechanism ids whose operation was saved, even
// changed by a hook on the way, so the caller can report what moves.
export async function startLinkedMechanisms(actor,plan) {
 const fieldOf=update=>Object.keys(update).find(key=>key!=="_id").slice("system.".length);
 const current=update=>actor.items.get(update._id)?.system[fieldOf(update)];
 const before=plan.updates.map(update=>structuredClone(current(update)));
 const updates=plan.updates.map(update=>Object.fromEntries(Object.entries(update).map(([key,value])=>[key,key==="_id"?value:new foundry.data.operators.ForcedReplacement(value)])));
 let failure;
 try{await actor.updateEmbeddedDocuments("Item",updates);}catch(error){failure=error;}
 const exact=plan.updates.every(update=>sameValue(current(update),update[`system.${fieldOf(update)}`]));
 const started=plan.updates.filter((update,index)=>actor.items.get(update._id)&&!sameValue(current(update),before[index])).map(update=>update._id);
 if(failure||!exact){
  const error=failure instanceof Error?failure:new Error("Linked deployment was not confirmed saved. Review pending mechanisms before trying again.");
  error.started=started;throw error;
 }
}

// Records the crew member's firing action for this turn; throws unless it reads back.
// Confirmed by reading the stamp back, also when the update rejects after saving.
export async function recordCrewAction(person,state) {
 const stamp=fireTurnKey(state);let failure;
 try{await person.update({"system.lastFired":stamp});}catch(error){failure=error;}
 if(person.system.lastFired===stamp)return;
 throw failure??new Error("The crew firing action was not confirmed saved");
}
// Records the firing action and returns "", or a note saying it wasn't recorded.
export async function crewActionNote(person,state) {
 try{await recordCrewAction(person,state);return "";}
 catch(error){return `; the crew member's firing action was not recorded (${error.message.replace(/\.$/,"")}), so the GM must check that it isn't used again this turn`;}
}
// What each started mechanism's saved operation says it is doing, named with
// its item id: a hook may have saved it reversed, or saved something that
// isn't a pending operation for this encounter at all.
function startedReport(actor,plan,started,state) {
 return started.map(id=>{
  const item=actor.items.get(id),update=plan.updates.find(entry=>entry._id===id);
  const field=Object.keys(update).find(key=>key!=="_id").slice("system.".length),operation=item?.system[field];
  const label=item?.name?`${item.name} (${id})`:id;
  return operation?.encounter===state.id&&typeof operation.raised==="boolean"?`${label} started ${operation.raised?"raising":"lowering"}`:`${label} has a changed operation that isn't moving; check it`;
 }).join(", ");
}
// Starts the mechanisms as part of a crew firing action. If only some save,
// those keep moving, so the action is used, and the error names them.
export async function startMechanismsAsAction(actor,plan,person,state,{tail=""}={}) {
 try{await startLinkedMechanisms(actor,plan);}
 catch(error){
  if(error?.started?.length){error.message=`${error.message.replace(/\.$/,"")}. ${startedReport(actor,plan,error.started,state)} and keep moving, so this firing action is used${await crewActionNote(person,state)}${tail}.`;}
  throw error;
 }
}
export async function startLinkedDeployment(actor,plan,person,state) {
 await startMechanismsAsAction(actor,plan,person,state);
 try{await recordCrewAction(person,state);}catch(error){throw new Error(`${error.message.replace(/\.$/,"")}. Review pending mechanisms before trying again.`);}
 return `${actor.name}: ${plan.updates.length} linked mechanisms started together; completes in five phases. Each mechanism retains its current position while waiting.`;
}
