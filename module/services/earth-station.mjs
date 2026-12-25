// SPDX-License-Identifier: GPL-3.0-only
// Satellite station in play (Compendium 1990, p. 90; issue #27): setting it up and stowing it during an encounter,
// and the hit that damages it while it is set up.
import {STATION_AIM_MODIFIER,isStation,stationDamage,stationSetUpRecord,stationStatus,workingStation} from "../rules/earth-station.mjs";
import {finite} from "../rules/validation.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// The station a shot is aimed at, chosen before any roll or write. Stowed or still being set up, it cannot be aimed at.
export function targetStation(actor,state) {
  const station=workingStation(actor.items.contents);
  if(!station)throw new Error("The target has no working satellite station.");
  if(stationStatus(station,state)!=="setUp")throw new Error("The target's satellite station is not set up: stowed, it is behind the top armor.");
  return station;
}

// Phase-end damage to the station: its DP takes the hit and nothing passes on. `progress` marks a queued hit, as
// for a searchlight.
export async function damageStation(actor,hit,progress=null) {
  const station=actor.items.get(hit.station),done=stepDone(actor,progress,"station");
  if(done!==undefined) {
    const kept=stepResult(progress,"station");
    if(!isCount(kept?.durability))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: ${station?.name??"the satellite station"} damage was already recorded (DP ${kept.durability}).`;
  }
  if(!station||!isStation(station)||station.system.location==="cargo")throw new Error("The targeted satellite station is no longer on the vehicle.");
  const amount=finite(hit.amount,"Damage",{min:0,integer:true});
  const result=stationDamage({durability:station.system.durability.value,amount});
  // A station destroyed is no longer set up: repaired later, it has to be set up again.
  const changes=result.absorbed?[itemChange(station.id,{"system.durability.value":result.value,...(result.destroyed?{"system.stationSetUp.encounter":""}:{})})]:[];
  const seen=a=>{const now=a.items.get(station.id);return [now?.system.kind??null,now?.system.durability.value??null];};
  await stepUpdate(actor,progress,"station",changes.length?{items:changes}:{},`${actor.name}: ${station.name} damage`,{id:station.id,before:station.system.durability.value,durability:result.value},progress?stepBase(actor,seen):null);
  return `${actor.name}: ${station.name} took ${result.absorbed} of ${amount} damage${result.destroyed?" and is destroyed":""}${result.excess?`; ${result.excess} excess not applied`:""}.`;
}

// A crew member starts setting the station up, or stows it. Setting up takes two turns; stowing is at once. One
// update of the station, read back.
export async function deployStation(actor,payload,state,person,{rejectionText=error=>error?.message??String(error)}={}) {
  if(actor.type!=="vehicle")throw new Error("Set up a satellite station on its vehicle.");
  if(typeof payload.setUp!=="boolean")throw new Error("Choose set up or stow.");
  const station=workingStation(actor.items.contents);
  if(!station)throw new Error("This vehicle has no working satellite station.");
  if(payload.itemId!==undefined&&payload.itemId!==station.id)throw new Error("Choose this vehicle's satellite station.");
  const status=stationStatus(station,state);
  if(payload.setUp&&status!=="stowed")throw new Error(status==="setUp"?"The satellite station is already set up.":"The satellite station is already being set up.");
  if(!payload.setUp&&status==="stowed")throw new Error("The satellite station is already stowed.");
  const record=payload.setUp?stationSetUpRecord(state):{};
  const saved=await confirmedWrite(()=>station.update({"system.stationSetUp":new foundry.data.operators.ForcedReplacement(record)}),()=>payload.setUp?station.system.stationSetUp?.encounter===record.encounter&&station.system.stationSetUp?.at===record.at:!station.system.stationSetUp?.encounter);
  if(!saved.saved)throw new Error(`${actor.name}: the satellite station was not ${payload.setUp?"set up":"stowed"}${saved.error?` (${rejectionText(saved.error)})`:""}; nothing changed.`);
  return payload.setUp?`${actor.name}: ${person.name} starts setting up ${station.name}; it is ready in two turns, and then can be aimed at (${STATION_AIM_MODIFIER}) outside the top armor.`:`${actor.name}: ${person.name} stows ${station.name}; it is behind the top armor again.`;
}
