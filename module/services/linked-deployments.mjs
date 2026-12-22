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

// Records the crew member's firing action for this turn. Foundry's update
// resolves undefined when a hook cancels it; otherwise the stamp must read
// back, also when the update rejects after saving.
export async function recordCrewAction(person,state) {
 const stamp=fireTurnKey(state);let failure,written;
 try{written=await person.update({"system.lastFired":stamp});}catch(error){failure=error;}
 if(!failure&&written===undefined)throw new Error("The crew firing action was cancelled");
 if(person.system.lastFired===stamp)return;
 throw failure??new Error("The crew firing action was not confirmed saved");
}
// What the mechanisms whose operation changed are doing now, named with their
// item ids. Only a pending operation for this encounter, with a direction and
// a completion stamp, is movement; a hook may have saved something else.
function startedReport(actor,plan,started,state) {
 const report=[];
 for(const id of started) {
  const item=actor.items.get(id),update=plan.updates.find(entry=>entry._id===id);
  const field=Object.keys(update).find(key=>key!=="_id").slice("system.".length),operation=item?.system[field];
  const label=item?.name?`${item.name} (${id})`:id;
  if(operation?.encounter===state.id&&typeof operation.raised==="boolean"&&Number.isFinite(operation.at))report.push(`${label} started ${operation.raised?"raising":"lowering"} and keeps moving`);
  else report.push(`${label} saved an operation that isn't moving; check it`);
 }
 return report.join("; ");
}
// The report for a mechanism batch that didn't fully save. The crew member's
// firing action was recorded before the batch, so it stays used.
export function mechanismFailure(actor,plan,error,state,tail="") {
 const started=error?.started?.length?` ${startedReport(actor,plan,error.started,state)}.`:"";
 return `${String(error.message).replace(/\.$/,"")}.${started}${tail} This firing action is used.`;
}
// The firing action is recorded first: if it doesn't save, nothing starts.
export async function startLinkedDeployment(actor,plan,person,state) {
 // The plan's mechanisms must read the same after the stamp's await, so one
 // that started meanwhile is not overwritten.
 const inputs=()=>plan.dependencies.map(({id})=>{const item=actor.items.get(id);if(!item)return null;const {_stats,...record}=item.toObject();return record;}),before=inputs();
 try{await recordCrewAction(person,state);}catch(error){if(error instanceof Error)error.message=`${error.message.replace(/\.$/,"")}; no mechanism was started.`;throw error;}
 try{if(!sameValue(inputs(),before))throw new Error("Linked mechanism inputs changed while preparing this action; refresh and try again.");await startLinkedMechanisms(actor,plan);}catch(error){if(error instanceof Error)error.message=mechanismFailure(actor,plan,error,state);throw error;}
 return `${actor.name}: ${plan.updates.length} linked mechanisms started together; completes in five phases. Each mechanism retains its current position while waiting.`;
}
