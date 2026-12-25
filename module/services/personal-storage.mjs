// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {backpackItem,storageMove} from "../rules/personal-storage.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {choice} from "../rules/validation.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {privately} from "./gm-notice.mjs";
import {gearContextRefusal,backpackPositionRefusal,backpackLoadRefusal,vestPositionRefusal} from "../rules/gear-readiness.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {countersOn,sceneById} from "./encounter-scene.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function fits(actor,items) {
  const capacity=personalCarryLimit(actor.system);
  if(personalLoad(items,capacity)>capacity)throw new Error("Make room in the carried load before moving this equipment.");
}
export async function personalEquipmentContext(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete},checkAction=true,allowSeated=false) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change backpack equipment.");
  if(!state.active) {
    const token=actor.getActiveTokens(false,true).find(token=>token.parent.id===canvas.scene?.id);
    if(!token)return {};
    const shape=tokenPose(token);return {scene:token.parent.id,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const participant=state.participants.includes(actor.uuid),foot=representedOnFoot(actor.system,participant);
  const refusal=gearContextRefusal(actor,state,game.actors,{checkAction,allowSeated});
  if(refusal)throw new Error(refusal);
  if(!foot&&allowSeated){if(checkAction)await assertMovementComplete(state);return {};}
  if(checkAction)await assertMovementComplete(state);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  return {scene:token.parent.id,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
}
function reach(pack,pose) {
  const where=pack.system.storagePose;
  if(!pose.scene)return;
  if(!where?.scene||where.scene!==pose.scene||Math.max(Math.abs(where.x-pose.x),Math.abs(where.y-pose.y))>0.25+1e-8)throw new Error("Stand beside the laid-down backpack in its recorded scene.");
  if(wallBlocksSight({scene:pose.scene,level:pose.level},{x:pose.x*pose.scale,y:pose.y*pose.scale},{x:where.x*pose.scale,y:where.y*pose.scale}))throw new Error("A wall blocks access to the backpack.");
}
export async function changeBackpack(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps),pack=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn","laidDown"],"backpack position");
  const refusal=backpackPositionRefusal(pack,mode);if(refusal)throw new Error(refusal);
  if(pack.system.wearMode==="laidDown")reach(pack,pose);
  const load=backpackLoadRefusal(actor.system,actor.items.contents,pack,mode);if(load)throw new Error(load);
  await pack.update({"system.wearMode":mode,"system.ge":mode==="carried"?5:0,"system.storagePose":replace(mode==="laidDown"?pose:{})});
  if(state.active)await actor.update({"system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian.pace":"stationary"});
  return `${actor.name}: ${pack.name} now ${mode}; contents and ammunition unchanged${state.active?"; firing action used":""}.`;
}
export async function changeVest(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,true,true),vest=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn"],"vest position");
  const refusal=vestPositionRefusal(actor.system,actor.items.contents,vest,mode);if(refusal)throw new Error(refusal);
  await vest.update({"system.wearMode":mode,"system.ge":mode==="worn"?3:6});
  if(state.active)await actor.update({"system.lastFired":`${state.id}:${state.turn}`,...(pose.scene?{"system.pedestrian.pace":"stationary"}:{})});
  return `${actor.name}: ${vest.name} now ${mode}; contents unchanged${state.active?"; firing action used":""}.`;
}
export async function movePersonalStorage(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change stored equipment.");
  const parts=storageMove(actor.items.contents,payload.itemId,payload.packId),packs=[parts.old,parts.pack].filter(item=>item&&backpackItem(item)),timed=packs.length>0;
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,timed,!timed);
  for(const pack of packs)reach(pack,pose);
  fits(actor,parts.proposed);
  if(!timed){await parts.item.update({"system.storedIn":parts.pack?.id??""});return `${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved from the vest"}; no firing action used.`;}
  const time=await deps.roll("1d6"),seconds=time.total;
  if(!state.active) {
    await parts.item.update({"system.storedIn":parts.pack?.id??""});
    return `${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved"}; access die ${seconds}, ${seconds} seconds recorded between encounters.`;
  }
  await actor.update({"system.personalOperation":replace({kind:"backpackStorage",owner:actor.uuid,encounter:state.id,item:parts.item.id,pack:parts.pack?.id??"",previous:parts.item.system.storedIn??"",pose,at:phaseStamp(state)+seconds*5}),"system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian.pace":"stationary"});
  return `${actor.name}: backpack access die ${seconds}; completes in ${seconds*5} phases, retaining the old storage position until then.`;
}
export async function finishPersonalStorage(actor,state,{reset=false,tokenPose}={}) {
  const operation=actor.system.personalOperation??{};if(operation.kind!=="backpackStorage")return;
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  let report;
  try {
    if(reset||operation.encounter!==state.id)throw new Error("unfinished backpack access cleared for a new encounter");
    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const parts=storageMove(actor.items.contents,operation.item,operation.pack);
    if((parts.item.system.storedIn??"")!==operation.previous)throw new Error("the item's storage position changed");
    const token=countersOn(actor,sceneById(operation.pose.scene))[0];
    if(!token||actor.system.onFoot===false)throw new Error("the pedestrian is no longer beside the backpack");
    const shape=tokenPose(token),pose={...operation.pose,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
    for(const pack of [parts.old,parts.pack].filter(item=>item&&backpackItem(item)))reach(pack,pose);
    fits(actor,parts.proposed);await privately("the item's new storage position could not be confirmed saved",()=>parts.item.update({"system.storedIn":operation.pack}));
    report=`${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved from the backpack"}; condition and ammunition unchanged.`;
  }catch(error){report=`${actor.name}: backpack access cancelled; ${error.message}.`;}
  await actor.update({"system.personalOperation":replace({})});return report;
}
