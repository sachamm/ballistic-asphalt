// SPDX-License-Identifier: GPL-3.0-only
import {planLinkedDeployment,sameValue} from "../rules/linked-deployments.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";

// `withWeapons`: a mixed link's mechanisms; `stamped`: after this action's own crew stamp.
export function prepareLinkedDeployment(actor,payload,state,person,{withWeapons=false,stamped=false}={}) {
 if(!withWeapons&&!stamped&&person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
 const plan=planLinkedDeployment(actor.items.contents.map(item=>item.toObject(true)),payload.itemId,{design:actor.system.design,encounterId:state.id,stamp:phaseStamp(state),raised:payload.raised,withWeapons});
 if((!actor.system.design?.sidecar||!actor.system.sidecar?.attached)&&plan.updates.some(u=>actor.items.get(u._id)?.system?.onSidecar)) {
  throw new Error("Equipment on a detached sidecar cannot be deployed.");
 }
 return plan;
}

// The mechanisms' operations, in one vehicle update: all start or none.
// Reads back planned [itemId, path, value]: all saved, none after a rejection unsaved, else incomplete.
// Planned values as leaf paths: fields Foundry adds beside them don't count.
const leaves=([id,path,value])=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length?Object.entries(value).flatMap(([key,entry])=>leaves([id,`${path}.${key}`,entry])):[[id,path,value]];
export async function saveVehicle(actor,update,plan) {
 const planned=plan.flatMap(leaves),read=([id,path])=>path.split(".").reduce((value,key)=>value?.[key],id?actor.items.get(id):actor),landed=()=>planned.filter(entry=>sameValue(read(entry),entry[2])).length;
 const before=landed();let written,failure;
 try{written=await actor.update(update);}catch(error){failure=error;}
 if(!failure&&written===undefined)throw new Error(`${actor.name}: the vehicle update was cancelled`);
 const now=landed(),text=failure&&`failed (${String(failure?.message??failure).replace(/\.$/,"")})`;
 if(now===planned.length)return;
 if(failure&&now===before)throw new Error(`${actor.name}: the vehicle update ${text}`,{cause:failure});
 throw Object.assign(new Error(`${actor.name}: the vehicle update ${failure?`${text} and may be partly saved`:"saved only in part"}; check its weapons and mechanisms`),{committed:true,missing:new Set(planned.filter(entry=>!sameValue(read(entry),entry[2])).map(entry=>entry[0]))});
}
export async function startLinkedMechanisms(actor,plan) {
 const items=plan.updates.map(({_id,...update})=>{const item={_id};for(const [path,value] of Object.entries(update)){const keys=path.split(".");let target=item;for(const key of keys.slice(0,-1))target=target[key]??={};target[keys.at(-1)]=new foundry.data.operators.ForcedReplacement(value);}return item;});
 await saveVehicle(actor,{items},plan.updates.flatMap(({_id,...update})=>Object.entries(update).map(([path,value])=>[_id,path,value])));
}

// The crew stamp must read back, also when the update rejects after saving.
export async function recordCrewAction(person,state) {
 const stamp=fireTurnKey(state);let failure,written;
 try{written=await person.update({"system.lastFired":stamp});}catch(error){failure=error;}
 if(!failure&&written===undefined)throw new Error("The crew firing action was cancelled");
 if(person.system.lastFired===stamp)return;
 throw failure??new Error("The crew firing action was not confirmed saved");
}
// The firing action is recorded first; `revalidate` reruns the preparation after its await.
export async function startLinkedDeployment(actor,plan,person,state,revalidate) {
 try{await recordCrewAction(person,state);}catch(error){if(error instanceof Error)error.message=`${error.message.replace(/\.$/,"")}; no mechanism was started.`;throw error;}
 try{revalidate();await startLinkedMechanisms(actor,plan);}catch(error){if(error instanceof Error&&!error.committed)error.message=`${error.message.replace(/\.$/,"")}; no mechanism was started. This firing action is used.`;throw error;}
 return `${actor.name}: ${plan.updates.length} linked mechanisms started together; completes in five phases. Each mechanism retains its current position while waiting.`;
}
