// SPDX-License-Identifier: GPL-3.0-only
import {ignitionReceiver,remoteIgnitionPlan,remoteOperator,remoteRange,usableTransmitter} from "../rules/remote-ignition.mjs";
import {occupiedEncounterVehicle} from "../rules/utility-readiness.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {encounterCounters} from "./encounter-scene.mjs";
import {counterElevation} from "./cloud-lines.mjs";
import {RADIO_BLOCKED,counterBlocked} from "./radio-blocker.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {mechanismWrite} from "./crew-operation.mjs";
import {activeRuleset} from "./ruleset.mjs";

function transmitterOf(person,itemId,user) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to use remote ignition.");
  const item=person.items.get(itemId);
  usableTransmitter(item);
  return item;
}

export async function pairIgnition(person,{itemId,receiverUuid},state,user) {
  if(state.active)throw new Error("Pair remote ignition equipment between encounters.");
  const transmitter=transmitterOf(person,itemId,user);
  if(typeof receiverUuid!=="string")throw new Error("Choose a receiver or disconnect the transmitter.");
  const receiver=receiverUuid&&foundry.utils.fromUuidSync(receiverUuid),vehicle=receiver?.parent;
  if(receiverUuid!==""&&(!ignitionReceiver(receiver)||vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER")||
    vehicle.items.get(receiver.id)!==receiver||receiver.system.durability.value<=0))
    throw new Error("Choose a working ignition receiver installed on an owned vehicle.");
  const result=await confirmedWrite(()=>transmitter.update({"system.ignitionReceiver":receiverUuid}),
    ()=>transmitter.system.ignitionReceiver===receiverUuid);
  if(!result.saved)throw new Error("The remote ignition pairing could not be confirmed.");
  return receiver?person.name+": transmitter paired with "+vehicle.name+".":person.name+": transmitter disconnected.";
}

// Use the actual pedestrian or occupied vehicle counter. Client coordinates
// and unoccupied crew reservations cannot bring a transmitter into range.
function sender(person,state,payload,user,ownedToken) {
  const walking=representedOnFoot(person.system,state.participants.includes(person.uuid));
  const carrier=walking?person:occupiedEncounterVehicle({person,state,actors:state.participants.map(uuid=>foundry.utils.fromUuidSync(uuid))});
  if(!carrier||!state.participants.includes(carrier.uuid))throw new Error("Use a participating pedestrian or seated crew member.");
  const tokens=encounterCounters(carrier,state);
  const choice=walking?payload.tokenUuid:payload.carrierTokenUuid;
  const token=choice?tokens.find(item=>item.uuid===choice):tokens.length===1?tokens[0]:null;
  if(!token)throw new Error("Choose the counter carrying the transmitter in this encounter.");
  if(walking)ownedToken(person,token,user);
  return token;
}

function commandChange(vehicle,plan) {
  if(plan.open)return {
    patch:{"system.doors.left":true,"system.doors.right":true},
    saved:()=>vehicle.system.doors?.left===true&&vehicle.system.doors?.right===true
  };
  if(!plan.operation)return null;
  return {
    patch:{"system.ignition.operation":new foundry.data.operators.ForcedReplacement(plan.operation),
      ...(plan.running===false?{"system.ignition.running":false}:{})},
    saved:()=>{
      const ignition=vehicle.system.ignition;
      return ignition?.running===false&&ignition.operation?.encounter===plan.operation.encounter&&ignition.operation?.at===plan.operation.at;
    }
  };
}

export async function sendIgnition(person,payload,user,{encounter,phaseKey,ownedToken,tokenPose,assertMovementSettled}) {
  const state=encounter(),turn=fireTurnKey(state);
  const read=()=>{
    const live=encounter();
    if(!live.active||payload.phase!==phaseKey(live)||live.id!==state.id)throw new Error("Send the signal in the current encounter phase.");
    const transmitter=transmitterOf(person,payload.itemId,user),ruleset=activeRuleset(live);
    remoteOperator(person.system,live,{ruleset});
    const token=typeof payload.targetUuid==="string"&&foundry.utils.fromUuidSync(payload.targetUuid),vehicle=token?.actor;
    if(vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER")||!live.participants.includes(vehicle.uuid))
      throw new Error("Target an owned vehicle in this encounter.");
    ownedToken(vehicle,token,user);
    const source=sender(person,live,payload,user,ownedToken);
    if(source.parent.id!==token.parent.id)throw new Error("Use counters on the same scene.");
    // Measure only after phase movement, including on the post-reservation read.
    assertMovementSettled(live);
    const point=counter=>({...tokenPose(counter).pose,feet:counterElevation(counter)});
    remoteRange(point(source),point(token));
    if(counterBlocked(live,token))throw new Error(RADIO_BLOCKED);
    const plan=remoteIgnitionPlan(vehicle.system,vehicle.items.contents,transmitter,payload.command,live,{ruleset});
    return {vehicle,transmitter,source,token,plan};
  };
  const first=read(),before=person.system.lastFired??"";
  if(before===turn)throw new Error("This character has already used this turn's firing action.");
  const change=commandChange(first.vehicle,first.plan);
  // Reserve the firing action first. Recheck permissions, range and pairing
  // before writing the vehicle. A refused second write restores the action.
  const action=value=>mechanismWrite("Remote ignition action",()=>person.update({"system.lastFired":value}),
    ()=>person.system.lastFired===value);
  const refused=await action(turn);
  if(refused)throw new Error("The firing action "+refused+". No signal was sent.");
  try {
    const now=read();
    if(now.vehicle!==first.vehicle||now.transmitter!==first.transmitter||now.source!==first.source||now.token!==first.token)
      throw new Error("Remote ignition participants changed.");
    if(change) {
      const failure=await mechanismWrite("Remote ignition",()=>first.vehicle.update(change.patch),change.saved);
      if(failure)throw new Error("The vehicle change "+failure+".");
    }
  } catch(error) {
    if(person.system.lastFired!==turn||await action(before))
      throw Object.assign(new Error("Remote ignition failed and the firing action could not be restored. The GM must check the action before retrying."),{partial:true});
    throw error;
  }
  return first.vehicle.name+": "+first.plan.report;
}
