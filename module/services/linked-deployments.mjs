// SPDX-License-Identifier: GPL-3.0-only
import {planLinkedDeployment} from "../rules/linked-deployments.mjs";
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
// A failure lists, as `error.started`, the mechanism ids whose operation did
// save, so the caller can report what moves.
export async function startLinkedMechanisms(actor,plan) {
 const updates=plan.updates.map(update=>Object.fromEntries(Object.entries(update).map(([key,value])=>[key,key==="_id"?value:new foundry.data.operators.ForcedReplacement(value)])));
 let failure;
 try{await actor.updateEmbeddedDocuments("Item",updates);}catch(error){failure=error;}
 const started=plan.updates.filter(update=>{
  const item=actor.items.get(update._id),path=Object.keys(update).find(key=>key!=="_id"),field=path.slice("system.".length);
  return item&&JSON.stringify(item.system[field])===JSON.stringify(update[path]);
 }).map(update=>update._id);
 if(failure||started.length!==plan.updates.length){
  const error=failure instanceof Error?failure:new Error("Linked deployment was not confirmed saved. Review pending mechanisms before trying again.");
  error.started=started;throw error;
 }
}
// What a mixed link's firing action relies on: its graph and mechanism states.
export const deploymentSignature=plan=>JSON.stringify({design:plan.design,dependencies:plan.dependencies});
// Records the crew member's firing action for this turn; throws unless it reads back.
export async function recordCrewAction(person,state) {
 const stamp=fireTurnKey(state);await person.update({"system.lastFired":stamp});
 if(person.system.lastFired!==stamp)throw new Error("The crew firing action was not confirmed saved");
}
export async function startLinkedDeployment(actor,plan,person,state) {
 await startLinkedMechanisms(actor,plan);
 try{await recordCrewAction(person,state);}catch(error){throw new Error(`${error.message.replace(/\.$/,"")}. Review pending mechanisms before trying again.`);}
 return `${actor.name}: ${plan.updates.length} linked mechanisms started together; completes in five phases. Each mechanism retains its current position while waiting.`;
}
