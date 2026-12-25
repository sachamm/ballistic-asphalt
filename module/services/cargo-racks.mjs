// SPDX-License-Identifier: GPL-3.0-only
// Cargo rack for a pickup in play (Catalog from Hell 1992, p. 79; issue #27): loading it between encounters, and
// the hit that damages it. The hit that destroys it drops its cargo in the same write.
import {rackCargo,rackDamage,rackLoadRefusal,rackWorking,workingRack,droppedCargo,isRack,RACK_SPACES,rackErrors} from "../rules/cargo-racks.mjs";
import {finite} from "../rules/validation.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// The rack a shot is aimed at, chosen before any roll or write.
export function targetRack(actor) {
  const rack=workingRack(actor.items.contents);
  if(!rack)throw new Error("The target has no working cargo rack.");
  return rack;
}

// Phase-end damage to the rack: its DP takes the hit and nothing passes on. The hit that brings it to nothing marks
// everything on it as dropped in the same update. `progress` marks a queued hit, as for a searchlight.
export async function damageRack(actor,hit,progress=null) {
  const rack=actor.items.get(hit.rack),done=stepDone(actor,progress,"rack");
  if(done!==undefined) {
    const kept=stepResult(progress,"rack");
    if(!isCount(kept?.durability))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: ${rack?.name??"the cargo rack"} damage was already recorded (DP ${kept.durability}).`;
  }
  if(!rack||!isRack(rack))throw new Error("The targeted cargo rack is no longer on the vehicle.");
  const amount=finite(hit.amount,"Damage",{min:0,integer:true});
  const result=rackDamage({durability:rack.system.durability.value,amount});
  const fallen=result.destroyed?rackCargo(actor.items.contents):[];
  const changes=result.absorbed?[itemChange(rack.id,{"system.durability.value":result.value}),...fallen.map(item=>itemChange(item.id,{"system.dropped":true,"system.onRack":false}))]:[];
  const seen=a=>{const now=a.items.get(rack.id);return [now?.system.kind??null,now?.system.durability.value??null,rackCargo(a.items.contents).map(item=>item.id)];};
  await stepUpdate(actor,progress,"rack",changes.length?{items:changes}:{},`${actor.name}: ${rack.name} damage`,{id:rack.id,before:rack.system.durability.value,durability:result.value,dropped:fallen.map(item=>item.id)},progress?stepBase(actor,seen):null);
  const cargo=fallen.length?` Its cargo falls behind the vehicle: ${fallen.map(item=>item.name).join(", ")}. GM: place it on the road behind the vehicle as an obstacle.`:"";
  return `${actor.name}: ${rack.name} took ${result.absorbed} of ${amount} damage${result.destroyed?" and is destroyed":""}${result.excess?`; ${result.excess} excess not applied`:""}.${cargo}`;
}

// Hangs one packed item on the rack, or brings it inside the body (also for cargo picked up again after it fell),
// between encounters. One update of the item, read back.
export async function loadRack(actor,payload,state,{designFor,rejectionText=error=>error?.message??String(error)}={}) {
  if(actor.type!=="vehicle")throw new Error("Load a cargo rack on its vehicle.");
  if(state.active)throw new Error("Load the cargo rack between encounters.");
  const item=actor.items.get(payload.itemId),to=payload.to;
  if(!["rack","inside"].includes(to))throw new Error("Put the cargo on the rack or inside the vehicle.");
  if(!item||item.system.location!=="cargo")throw new Error("Choose an item packed as cargo.");
  if(to==="rack"){const refusal=rackLoadRefusal(actor.items.contents,item);if(refusal)throw new Error(refusal);}
  const wanted={onRack:to==="rack",dropped:false};
  if(Boolean(item.system.onRack)===wanted.onRack&&!droppedCargo(item))return `${actor.name}: ${item.name} is already ${to==="rack"?"on the cargo rack":"inside the vehicle"}.`;
  // The move is refused only for a fault it would add: one the vehicle already has (cargo left on a rack that
  // was taken off, say) never stops cargo from being brought inside.
  const proposed=actor.items.contents.map(other=>other.id===item.id?{id:other.id,name:other.name,type:other.type,system:{...other.system,...wanted}}:other);
  const added=(after,before)=>after.find(error=>!before.includes(error));
  const rackFault=added(rackErrors(proposed,actor.system.design.body),rackErrors(actor.items.contents,actor.system.design.body));
  if(rackFault)throw new Error(rackFault);
  if(designFor){const fault=added(designFor(actor,proposed).errors??[],designFor(actor,actor.items.contents).errors??[]);if(fault)throw new Error(`${item.name} cannot go ${to==="rack"?"on the rack":"inside"}: ${fault}`);}
  const saved=await confirmedWrite(()=>item.update({"system.onRack":wanted.onRack,"system.dropped":false}),()=>Boolean(item.system.onRack)===wanted.onRack&&item.system.dropped!==true);
  if(!saved.saved)throw new Error(`${actor.name}: moving ${item.name} was not saved${saved.error?` (${rejectionText(saved.error)})`:""}; nothing changed.`);
  return `${actor.name}: ${item.name} is now ${to==="rack"?`on the cargo rack (${RACK_SPACES} spaces)`:"inside the vehicle"}.`;
}
export {rackWorking};
