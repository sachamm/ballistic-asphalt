// SPDX-License-Identifier: GPL-3.0-only
import {contactKey,countersTouch,findContact} from "../rules/collision-contact.mjs";
import {arrivalFraction,renewedImpact} from "../rules/vehicle-impact.mjs";
import {readEncounter,saveEncounter} from "./encounter-store.mjs";

// Foundry sends the saved endpoint in updateToken. Keep the preceding
// position on each client, so a change of active GM does not reset the start.
const positions=new WeakMap();
export function rememberVehicles(scene,shape) {
  for(const token of scene?.tokens?.contents??[])if(token.actor?.type==="vehicle"){
    try{positions.set(token,shape(token));}catch{positions.delete(token);}
  }
}

export function isNewBlow(prior,source,a,b) {
  // During a run-over the larger counter traverses the smaller one.
  // Their increasing overlap is the already-paid impact until separation.
  if(prior?.status!=="applied"||!prior.impact||prior.impact.over||!prior.tokens.includes(source.uuid))return false;
  return renewedImpact(prior.impact.shapes,prior.tokens[0]===source.uuid?[a,b]:[b,a]);
}

export function observePlacement(token,{shape,activeGM,queue,aloft}) {
  if(token.actor?.type!=="vehicle")return;
  const before=positions.get(token),after=shape(token);
  positions.set(token,after);
  if(!activeGM()||aloft(token.actor))return;
  const seen=readEncounter();
  if(!seen.active||seen.scene!==token.parent.id||!seen.participants.includes(token.actor.uuid))return;
  const mover=token.uuid,actor=token.actor.uuid,arrivals=[];
  for(const other of token.parent.tokens.contents) {
    if(other.actor?.type!=="vehicle"||other.actor.uuid===actor||!seen.participants.includes(other.actor.uuid))continue;
    if(aloft(other.actor))continue;
    const target=shape(other);
    if(!countersTouch(after,target))continue;
    arrivals.push({key:contactKey(actor,other.actor.uuid),tokens:[mover,other.uuid],fraction:arrivalFraction(before,after,target),other});
  }
  // Save after any command that caused this update. A conforming push
  // already recorded by that command must not start a fresh collision.
  return queue(async()=>{
    const live=readEncounter();
    if(!live.active||live.id!==seen.id)return;
    const old=live.vehicleMeetings??[],pending=old.filter(row=>!row.tokens.includes(mover)||arrivals.some(hit=>hit.key===row.key));
    const batch=1+Math.max(0,...old.map(row=>row.batch));
    for(const {key,tokens,fraction,other} of arrivals){
      const prior=live.collisionContacts?.find(row=>row.key===key);
      if((prior&&!isNewBlow(prior,token,shape(token),shape(other)))||pending.some(row=>row.key===key))continue;
      pending.push({key,tokens,batch,fraction});
    }
    // Separation witnessed by the active GM ends the episode immediately.
    // Interrupted effects remain guarded until phase end.
    const records=live.collisionContacts??[],kept=records.filter(row=>{
      if(!row.impact||row.status!=="applied"||!row.tokens.includes(mover))return true;
      const other=token.parent.tokens.contents.find(t=>t.uuid!==mover&&row.tokens.includes(t.uuid));
      return !other||aloft(other.actor)||arrivals.some(hit=>hit.key===row.key);
    });
    if(kept.length===records.length&&JSON.stringify(old)===JSON.stringify(pending))return;
    if(kept.length!==records.length)live.collisionContacts=kept;
    live.vehicleMeetings=pending;
    await saveEncounter(live);
  });
}

// Only the connected pile-up constrains this pair. A different collision
// elsewhere in the scene can be resolved independently.
export function meetingOrder(state,source,target,shape) {
  const byId=new Map(source.parent.tokens.contents.map(t=>[t.uuid,t]));
  const rows=(state.vehicleMeetings??[]).filter(row=>{
    const [a,b]=row.tokens.map(id=>byId.get(id));
    if(!a?.actor||!b?.actor||contactKey(a.actor.uuid,b.actor.uuid)!==row.key)return false;
    const x=shape(a),y=shape(b),prior=findContact(state.collisionContacts,a.actor.uuid,b.actor.uuid);
    return countersTouch(x,y)&&(!prior||isNewBlow(prior,a,x,y));
  });
  const pair=rows.find(row=>row.tokens.includes(source.uuid)&&row.tokens.includes(target.uuid));
  if(!pair)return null;
  const connected=new Set(pair.tokens);
  let count;
  do {
    count=connected.size;
    for(const row of rows)if(row.tokens.some(id=>connected.has(id)))for(const id of row.tokens)connected.add(id);
  } while(count!==connected.size);
  const ordered=rows.filter(row=>connected.has(row.tokens[0])).sort((a,b)=>a.batch-b.batch||a.fraction-b.fraction);
  const first=ordered[0],tie=row=>row.batch===first.batch&&Math.abs(row.fraction-first.fraction)<1e-9;
  if(!tie(pair))throw new Error("Resolve the earlier contact first: "+first.tokens.map(id=>byId.get(id).actor.name).join(" and ")+".");
  return {mover:pair.tokens[0]===source.uuid?"A":"B",simultaneous:ordered.filter(tie).length>1};
}
