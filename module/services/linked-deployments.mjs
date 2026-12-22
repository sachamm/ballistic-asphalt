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
// Reads back each planned leaf path [itemId, path, value] (fields Foundry adds beside them don't count):
// all live: saved. A rejection with every path as before: unsaved. Otherwise saved in part (`committed`),
// with a repair line per path that differs from plan and `changed`, the paths that moved.
const leaves=([id,path,value])=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length?Object.entries(value).flatMap(([key,entry])=>leaves([id,`${path}.${key}`,entry])):[[id,path,value]];
export async function saveVehicle(actor,update,plan) {
 const read=([id,path])=>path.split(".").reduce((value,key)=>value?.[key],id?actor.items.get(id):actor),rows=plan.flatMap(leaves).map(entry=>({entry,before:structuredClone(read(entry))}));
 let written,rejected=false,failure;
 try{written=await actor.update(update);}catch(error){rejected=true;failure=error;}
 if(!rejected&&written===undefined)throw new Error(`${actor.name}: the vehicle update was cancelled`);
 for(const row of rows)row.live=read(row.entry);
 if(rows.every(row=>sameValue(row.live,row.entry[2])))return;
 const text=rejected?`failed (${String(failure?.message??failure??"no reason given").replace(/\.$/,"")})`:"",json=value=>JSON.stringify(value)??"unset";
 if(rejected&&rows.every(row=>sameValue(row.live,row.before)))throw new Error(`${actor.name}: the vehicle update ${text}`,{cause:failure});
 const repairs=rows.filter(row=>!sameValue(row.live,row.entry[2])).map(({entry:[id,path,value],before,live})=>`${id?actor.items.get(id)?.name??id:actor.name} ${path}: was ${json(before)}, planned ${json(value)}, now ${json(live)}; set it to ${json(value)}`);
 throw Object.assign(new Error(`${actor.name}: the vehicle update ${rejected?`${text} and `:""}saved in part; nothing was queued. Repair: ${repairs.join("; ")}`),{committed:true,changed:rows.filter(row=>!sameValue(row.live,row.before)).map(row=>row.entry)});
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
