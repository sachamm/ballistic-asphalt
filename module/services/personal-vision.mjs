// SPDX-License-Identifier: GPL-3.0-only
import {wornVision,builtinMask} from "../rules/personal-vision.mjs";
import {paintProofGear} from "../rules/paint-proofing.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {visionItemRefusal,visionPositionRefusal} from "../rules/gear-readiness.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
export async function markPersonalPaint(actor) {
  // Paint-proof face equipment (Compendium 1990 p. 90) is not coated.
  const worn=[...wornVision(actor),...(builtinMask(actor)?[actor.items.get(actor.system.wornArmor)].filter(Boolean):[])],items=worn.filter(item=>!item.system.painted&&!paintProofGear(item));
  // Every coated item in one update of the character, read back (#35).
  if(items.length) {
    const unsaved=await tryPerson(actor,{items:items.map(item=>itemPatch(item,{"system.painted":true}))},()=>items.every(item=>item.system.painted===true));
    if(unsaved)return `${actor.name}: paint on worn face equipment ${unsaved}; the GM records it by hand.`;
  }
  return items.length?`${actor.name}: paint recorded on worn face equipment; night enhancement lost while coated.`:worn.length&&worn.every(paintProofGear)?`${actor.name}: paint-proof face equipment; the paint does nothing.`:"";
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
    const log=[...(actor.system.campaign?.log??[]),{kind:"faceEquipmentCleaned",name:item.name,note:payload.note}];
    await savePerson(actor,{"system.campaign.log":log,items:[itemPatch(item,{"system.painted":false})]},()=>item.system.painted===false&&(actor.system.campaign?.log?.length??0)===log.length,`the cleaning of ${item.name}`);return `${actor.name}: ${item.name} cleaning recorded: ${payload.note}.`;
  }
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,true,true);
  const refusal=visionPositionRefusal(actor,item,payload.mode);if(refusal)throw new Error(refusal);
  const key=`${state.id}:${state.turn}`;
  await savePerson(actor,{...(state.active?{"system.lastFired":key,...(pose.scene?{"system.pedestrian.pace":"stationary"}:{})}:{}),items:[itemPatch(item,{"system.wearMode":payload.mode})]},()=>item.system.wearMode===payload.mode&&(!state.active||actor.system.lastFired===key),`${item.name}'s new position`);
  return `${actor.name}: ${item.name} now ${payload.mode}; paint state retained${state.active?"; firing action used":""}.`;
}
