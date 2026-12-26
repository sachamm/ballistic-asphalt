// SPDX-License-Identifier: GPL-3.0-only
// Cargo rack for a pickup in play (Catalog from Hell 1992, p. 79; issue #27): loading it between encounters, and
// the hit that damages it. The hit that destroys it drops its cargo in the same write.
import {rackCargo,rackDamage,rackLoadRefusal,rackWorking,workingRack,isRack,RACK_SPACES,RACK_BODIES,rackErrors} from "../rules/cargo-racks.mjs";
import {carrierLoadRefusal} from "../rules/car-top-carrier.mjs";
import {finite} from "../rules/validation.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {encounterCounters,sceneById} from "./encounter-scene.mjs";
import {droppedObstacle,placeDroppedObstacle} from "./debris-production.mjs";

function cargoDrop(actor,hit,state,tokenPose) {
  const counters=encounterCounters(actor,state).filter(token=>token.actor?.uuid===actor.uuid);
  const token=hit.rackToken?counters.find(t=>t.uuid===hit.rackToken):counters.length===1?counters[0]:null;
  if(!token)return null;
  return droppedObstacle(actor,token,state,tokenPose,{item:hit.rack,placement:"rear",label:"Rack cargo"});
}

async function placeCargo(drop) {
  if(!drop)return " The pickup's counter could not be identified. GM: check for the cargo and place one obstacle behind the pickup if missing.";
  await placeDroppedObstacle(sceneById(drop.sceneId),drop);
  return " Rack cargo obstacle placed behind the vehicle.";
}

// The rack a shot is aimed at, chosen before any roll or write.
export function targetRack(actor) {
  const rack=workingRack(actor.items.contents);
  if(!rack)throw new Error("The target has no working cargo rack.");
  return rack;
}

// Phase-end damage to the rack: its DP takes the hit and nothing passes on. The hit that brings it to nothing marks
// everything on it as dropped in the same update. `progress` marks a queued hit, as for a searchlight.
export async function damageRack(actor,hit,progress,state,tokenPose) {
  const rack=actor.items.get(hit.rack),done=stepDone(actor,progress,"rack");
  if(done!==undefined) {
    const kept=stepResult(progress,"rack");
    if(!isCount(kept?.durability))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    const cargo=kept.dropped?.length?await placeCargo(kept.drop):"";
    return `${actor.name}: ${rack?.name??"the cargo rack"} damage was already recorded (DP ${kept.durability}).${cargo}`;
  }
  if(!rack||!isRack(rack))throw new Error("The targeted cargo rack is no longer on the vehicle.");
  const amount=finite(hit.amount,"Damage",{min:0,integer:true});
  const result=rackDamage({durability:rack.system.durability.value,amount});
  const fallen=result.destroyed?rackCargo(actor.items.contents):[];
  const changes=result.absorbed?[itemChange(rack.id,{"system.durability.value":result.value}),...fallen.map(item=>itemChange(item.id,{"system.dropped":true,"system.onRack":false}))]:[];
  const seen=a=>{const now=a.items.get(rack.id);return [now?.system.kind??null,now?.system.durability.value??null,rackCargo(a.items.contents).map(item=>item.id)];};
  const drop=fallen.length?cargoDrop(actor,hit,state,tokenPose):null;
  await stepUpdate(actor,progress,"rack",changes.length?{items:changes}:{},`${actor.name}: ${rack.name} damage`,{id:rack.id,before:rack.system.durability.value,durability:result.value,dropped:fallen.map(item=>item.id),...(drop?{drop}:{})},progress?stepBase(actor,seen):null);
  const cargo=fallen.length?` Its cargo falls behind the vehicle: ${fallen.map(item=>item.name).join(", ")}.${await placeCargo(drop)}`:"";
  return `${actor.name}: ${rack.name} took ${result.absorbed} of ${amount} damage${result.destroyed?" and is destroyed":""}${result.excess?`; ${result.excess} excess not applied`:""}.${cargo}`;
}

// Moves one packed item onto the cargo rack, into the car-top carrier (Compendium 1990 p. 88) or inside the body
// (also for cargo picked up again after it fell), between encounters. One update of the item, read back.
const PLACES={rack:{label:"on the cargo rack",where:"on the rack"},carrier:{label:"in the car-top carrier",where:"in the carrier"},inside:{label:"inside the vehicle",where:"inside"}};
export async function loadRack(actor,payload,state,{designFor,rejectionText=error=>error?.message??String(error)}={}) {
  if(actor.type!=="vehicle")throw new Error("Load cargo on its vehicle.");
  if(state.active)throw new Error("Move cargo between encounters.");
  const item=actor.items.get(payload.itemId),to=payload.to;
  if(!Object.hasOwn(PLACES,to))throw new Error("Put the cargo on the rack, in the carrier or inside the vehicle.");
  if(!item||item.system.location!=="cargo")throw new Error("Choose an item packed as cargo.");
  if(to==="rack") {
    if(!RACK_BODIES.includes(actor.system.design.body))throw new Error("A cargo rack fits only a pickup.");
    const refusal=rackLoadRefusal(actor.items.contents,item);if(refusal)throw new Error(refusal);
  }
  if(to==="carrier"){const refusal=carrierLoadRefusal(actor.items.contents,item);if(refusal)throw new Error(refusal);}
  const wanted={onRack:to==="rack",inCarrier:to==="carrier",dropped:false},is=other=>Boolean(other.system.onRack)===wanted.onRack&&Boolean(other.system.inCarrier)===wanted.inCarrier&&other.system.dropped!==true;
  if(is(item))return `${actor.name}: ${item.name} is already ${PLACES[to].label}.`;
  // The move is refused only for a fault it would add: one the vehicle already has (cargo left on a rack that
  // was taken off, say) never stops cargo from being brought inside.
  const proposed=actor.items.contents.map(other=>other.id===item.id?{id:other.id,name:other.name,type:other.type,system:{...other.system,...wanted}}:other);
  const added=(after,before)=>after.find(error=>!before.includes(error));
  const rackFault=added(rackErrors(proposed,actor.system.design.body),rackErrors(actor.items.contents,actor.system.design.body));
  if(rackFault)throw new Error(rackFault);
  if(designFor){const fault=added(designFor(actor,proposed).errors??[],designFor(actor,actor.items.contents).errors??[]);if(fault)throw new Error(`${item.name} cannot go ${PLACES[to].where}: ${fault}`);}
  const saved=await confirmedWrite(()=>item.update({"system.onRack":wanted.onRack,"system.inCarrier":wanted.inCarrier,"system.dropped":false}),()=>is(item));
  if(!saved.saved)throw new Error(`${actor.name}: moving ${item.name} was not saved${saved.error?` (${rejectionText(saved.error)})`:""}; nothing changed.`);
  return `${actor.name}: ${item.name} is now ${to==="rack"?`on the cargo rack (${RACK_SPACES} spaces)`:PLACES[to].label}.`;
}
export {rackWorking};
