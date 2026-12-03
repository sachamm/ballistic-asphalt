// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {finishGrenadeSetting} from "./grenades.mjs";
import {finishPersonalStorage} from "./personal-storage.mjs";
import {portableKitBulk} from "../rules/personal-gear.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {resting,representedOnFoot} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function kitChange(actor,itemId,mode) {
  const kit=actor.items.get(itemId),ge=portableKitBulk(mode);
  if(kit?.system.kind!=="personalPortableMedikit"||!kit.system.personal||mode==="worn"&&kit.system.durability.value<=0||(kit.system.quantity??1)!==1)throw new Error("Choose an available individual portable medical kit.");
  if(kit.system.wearMode===mode)throw new Error("This kit is already in that mode.");
  if(mode==="worn"&&actor.items.some(item=>item.id!==kit.id&&item.system.kind==="personalPortableMedikit"&&item.system.wearMode==="worn"))throw new Error("This profile permits one worn portable medical kit.");
  const capacity=personalCarryLimit(actor.system),proposed=actor.items.map(item=>item.id===kit.id?{system:{...item.system,ge}}:item);
  if(personalLoad(proposed,capacity)>capacity)throw new Error("Make room in the carried load before changing this kit's mode.");
  return {kit,ge};
}
export async function changePortableKit(actor,payload,state,user,{assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change carried equipment.");
  const {kit,ge}=kitChange(actor,payload.itemId,payload.mode);
  if(!state.active){await kit.update({"system.wearMode":payload.mode,"system.ge":ge});return `${actor.name}: ${kit.name} ${payload.mode}; two-second change recorded between encounters.`;}
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const vehicles=foot?[]:game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
  if(foot?!state.participants.includes(actor.uuid):vehicles.length!==1)throw new Error("Include this pedestrian or occupied vehicle in the encounter.");
  if(!conscious(actor.system)||actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(actor.system.pedestrian??{})||actor.system.pedestrian?.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before changing equipment.");
  if(actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  await actor.update({"system.personalOperation":replace({kind:"portableKit",owner:actor.uuid,encounter:state.id,item:kit.id,mode:payload.mode,previous:kit.system.wearMode,at:phaseStamp(state)+10}),"system.lastFired":`${state.id}:${state.turn}`,...(foot?{"system.pedestrian.pace":"stationary"}:{})});
  return `${actor.name}: changing ${kit.name} to ${payload.mode}; completes in ten phases, retaining its old bulk and protection until then.`;
}
export async function finishPersonalGear(actor,state,{reset=false,tokenPose}={}) {
  const operation=actor.system.personalOperation??{};if(operation.kind==="grenadeSetting")return finishGrenadeSetting(actor,state,{reset});if(operation.kind==="backpackStorage")return finishPersonalStorage(actor,state,{reset,tokenPose});if(operation.kind!=="portableKit")return;
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  let report;
  try {
    if(reset||operation.encounter!==state.id)throw new Error("unfinished equipment change cleared for a new encounter");
    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const {kit,ge}=kitChange(actor,operation.item,operation.mode);if(kit.system.wearMode!==operation.previous)throw new Error("the kit's recorded position changed");
    await kit.update({"system.wearMode":operation.mode,"system.ge":ge});report=`${actor.name}: ${kit.name} now ${operation.mode}, ${ge} GE; condition unchanged.`;
  }catch(error){report=`${actor.name}: equipment change cancelled; ${error.message}.`;}
  await actor.update({"system.personalOperation":replace({})});return report;
}
