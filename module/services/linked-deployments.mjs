// SPDX-License-Identifier: GPL-3.0-only
import {planLinkedDeployment,sameValue} from "../rules/linked-deployments.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {privateFailure,amendError} from "./gm-notice.mjs";
import {activeRuleset} from "./ruleset.mjs";

// `withWeapons`: a mixed link's mechanisms; `stamped`: after this action's own crew stamp.
export function prepareLinkedDeployment(actor,payload,state,person,{withWeapons=false,stamped=false}={}) {
 if(!withWeapons&&!stamped&&person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
 const ruleset=activeRuleset(state);
 const plan=planLinkedDeployment(actor.items.contents.map(item=>item.toObject(true)),payload.itemId,{design:actor.system.design,encounterId:state.id,stamp:phaseStamp(state),raised:payload.raised,withWeapons,ruleset});
 if((!actor.system.design?.sidecar||!actor.system.sidecar?.attached)&&plan.updates.some(u=>actor.items.get(u._id)?.system?.onSidecar)) {
  throw new Error("Equipment on a detached sidecar cannot be deployed.");
 }
 return plan;
}

// One vehicle update, read back per unit (a weapon or mechanism) by its planned leaf paths [itemId, path, value]
// (fields Foundry adds beside them don't count). All live: saved. A rejection with every path as before: unsaved.
// Otherwise saved in part (`committed`), nothing queued: a unit whose key paths (a weapon's expenditure, a
// mechanism's encounter and at) all landed is done, with its notes and its other paths repaired to plan; any other
// unit is not done, with every path it moved reverted to its value before. A unit not done is never applied; a value
// matching neither before nor plan is left to the GM to reconcile.
const reason=failure=>String(failure?.message??failure??"no reason given").replace(/\.$/,""),leaves=([id,path,value])=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length?Object.entries(value).flatMap(([key,entry])=>leaves([id,`${path}.${key}`,entry])):[[id,path,value]];
export async function saveVehicle(actor,update,units) {
 const read=([id,path])=>path.split(".").reduce((value,key)=>value?.[key],id?actor.items.get(id):actor),table=new Map();
 const parts=units.map(unit=>({unit,rows:unit.rows.flatMap(leaves).map(entry=>{const at=entry.slice(0,2).join(" ");if(!table.has(at))table.set(at,{entry,before:structuredClone(read(entry))});return table.get(at);})}));
 let written,rejected=false,failure;
 try{written=await actor.update(update);}catch(error){rejected=true;failure=error;}
 if(!rejected&&written===undefined)throw new Error(`${actor.name}: the vehicle update was cancelled`);
 const rows=[...table.values()],landed=row=>sameValue(row.live,row.entry[2]),moved=row=>!sameValue(row.live,row.before);
 for(const row of rows)row.live=read(row.entry);
 if(rows.every(landed))return;
 const text=rejected?`failed (${reason(failure)})`:"",json=value=>JSON.stringify(value)??"unset";
 if(rejected&&!rows.some(moved))throw Object.assign(new Error(`${actor.name}: the vehicle update ${text}`,{cause:failure}),{publicMessage:`${actor.name}: the vehicle update failed (the GM has the reason)`});
 // An item as "Name (id)": identically named weapons stay distinct.
 const label=id=>id?`${actor.items.get(id)?.name??"item"} (${id})`:actor.name,fixed=new Set(),line=(row,to,verb)=>{const at=`${label(row.entry[0])} ${row.entry[1]}`,[before,planned,live]=[row.before,row.entry[2],row.live].map(json);return moved(row)&&!landed(row)?`${at}: conflicting value ${live} (expected before ${before} or planned ${planned}); reconcile by hand`:`${verb} ${at}: was ${before}, planned ${planned}, now ${live}; set it to ${json(to)}`;};
 const report=parts.map(({unit,rows})=>{const keys=rows.filter(row=>unit.key(row.entry)),done=(keys.length?keys:rows).every(landed),fix=rows.filter(row=>!fixed.has(row)&&(done?!landed(row):moved(row)));fix.forEach(row=>fixed.add(row));
  return [`${label(unit.id)} ${done?unit.done:unit.undone}`,...(done?unit.notes??[]:[]),...fix.map(row=>line(row,done?row.entry[2]:row.before,done?"repair":"revert"))].join("; ");});
 throw Object.assign(new Error(`${actor.name}: the vehicle update ${rejected?`${text} and `:""}saved in part; nothing was queued. ${report.join(". ")}.`),{committed:true,...(rejected?{publicMessage:`${actor.name}: the vehicle update failed (the GM has the reason) and saved in part; nothing was queued. ${report.join(". ")}.`}:{})});
}
// Linked mechanisms as saveVehicle units: started once the operation's encounter and phase landed.
export const mechanismUnits=(actor,updates)=>updates.map(({_id,...patch})=>({id:_id,rows:Object.entries(patch).map(([path,value])=>[_id,path,value]),key:([,path])=>/\.(encounter|at)$/.test(path),done:"started",undone:"was not started"}));
export async function startLinkedMechanisms(actor,plan) {
 const items=plan.updates.map(({_id,...update})=>{const item={_id};for(const [path,value] of Object.entries(update)){const keys=path.split(".");let target=item;for(const key of keys.slice(0,-1))target=target[key]??={};target[keys.at(-1)]=new foundry.data.operators.ForcedReplacement(value);}return item;});
 await saveVehicle(actor,{items},mechanismUnits(actor,plan.updates));
}

// The crew stamp must read back, also when the update rejects after saving.
export async function recordCrewAction(person,state) {
 const stamp=fireTurnKey(state);let failure,written,rejected=false;
 try{written=await person.update({"system.lastFired":stamp});}catch(error){rejected=true;failure=error;}
 if(!rejected&&written===undefined)throw new Error("The crew firing action was cancelled");
 if(person.system.lastFired===stamp)return;
 // A rejection's own text goes to the GM's notice (issue #190).
 throw rejected?privateFailure(failure,"The crew firing action was not saved"):new Error("The crew firing action was not confirmed saved");
}
// The firing action is recorded first; `revalidate` reruns the preparation after its await.
export async function startLinkedDeployment(actor,plan,person,state,revalidate) {
 try{await recordCrewAction(person,state);}catch(error){throw amendError(error,text=>`${text.replace(/\.$/,"")}; no mechanism was started.`);}
 try{revalidate();await startLinkedMechanisms(actor,plan);}catch(error){if(!error?.committed)throw amendError(error,text=>`${text.replace(/\.$/,"")}; no mechanism was started. This firing action is used.`);throw error;}
 const perTurn=phasesPerTurn(activeRuleset(state));
 return `${actor.name}: ${plan.updates.length} linked mechanisms started together; completes in ${perTurn===5?"five":perTurn} phases. Each mechanism retains its current position while waiting.`;
}
