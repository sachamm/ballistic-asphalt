// SPDX-License-Identifier: GPL-3.0-only
import {wornVision,builtinMask} from "../rules/personal-vision.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {visionItemRefusal,visionPositionRefusal} from "../rules/gear-readiness.mjs";
export async function markPersonalPaint(actor) {
  const items=[...wornVision(actor),...(builtinMask(actor)?[actor.items.get(actor.system.wornArmor)].filter(Boolean):[])].filter(item=>!item.system.painted);
  for(const item of items)await item.update({"system.painted":true});
  return items.length?`${actor.name}: paint recorded on worn face equipment; night enhancement lost while coated.`:"";
}
export async function personalVisionAction(actor,action,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change face equipment.");
  if(action==="recordPersonalPaint") {
    if(!user.isGM)throw new Error("The GM records adjudicated paint exposure.");
    if(state.active&&payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
    return await markPersonalPaint(actor)||`${actor.name}: no unpainted worn face equipment.`;
  }
  const item=actor.items.get(payload.itemId);
  // Cleaning also covers improved armor's built-in mask.
  const itemRefusal=action==="cleanPersonalVision"&&item?.system.kind==="personalArmor"&&item.system.armorProtection==="improved"&&item.system.personal?null:visionItemRefusal(item);
  if(itemRefusal)throw new Error(itemRefusal);
  if(action==="cleanPersonalVision") {
    if(!user.isGM||state.active||!String(payload.note??"").trim())throw new Error("The GM records cleaning between encounters with a reason.");
    await item.update({"system.painted":false});await actor.update({"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"faceEquipmentCleaned",name:item.name,note:payload.note}]});return `${actor.name}: ${item.name} cleaning recorded: ${payload.note}.`;
  }
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,true,true);
  const refusal=visionPositionRefusal(actor,item,payload.mode);if(refusal)throw new Error(refusal);
  await item.update({"system.wearMode":payload.mode});
  if(state.active)await actor.update({"system.lastFired":`${state.id}:${state.turn}`,...(pose.scene?{"system.pedestrian.pace":"stationary"}:{})});
  return `${actor.name}: ${item.name} now ${payload.mode}; paint state retained${state.active?"; firing action used":""}.`;
}
