// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {armoredVestCompatible} from "../rules/personal-vests.mjs";
import {backpackItem,vestItem,storageMove} from "../rules/personal-storage.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {choice} from "../rules/validation.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {privately} from "./gm-notice.mjs";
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
    const shape=tokenPose(token);return {scene:token.parent.id,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ped=actor.system.pedestrian??{},foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  if(!conscious(actor.system)||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)||["sprint","crawl"].includes(ped.pace))throw new Error("Finish the pending action, sprint, crawl, standing or rest before changing backpack equipment.");
  if(checkAction&&actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
  if(!foot&&allowSeated) {
    const vehicles=game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
    if(vehicles.length!==1||vehicles[0].system.destroyed)throw new Error("Record an available occupied vehicle before using a vest.");
    if(checkAction)await assertMovementComplete(state);return {};
  }
  if(!foot)throw new Error("This backpack workflow requires an on-foot participant; arrange vehicle-floor storage between encounters.");
  if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter.");
  if(checkAction)await assertMovementComplete(state);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  return {scene:token.parent.id,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
}
function reach(pack,pose) {
  const where=pack.system.storagePose;
  if(!pose.scene)return;
  if(!where?.scene||where.scene!==pose.scene||Math.max(Math.abs(where.x-pose.x),Math.abs(where.y-pose.y))>0.25+1e-8)throw new Error("Stand beside the laid-down backpack in its recorded scene.");
  if(CONFIG.Canvas.polygonBackends.sight.testCollision({x:pose.x*pose.scale,y:pose.y*pose.scale},{x:where.x*pose.scale,y:where.y*pose.scale},{type:"sight",mode:"any"}))throw new Error("A wall blocks access to the backpack.");
}
export async function changeBackpack(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps),pack=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn","laidDown"],"backpack position");
  if(!pack||!backpackItem(pack)||(pack.system.quantity??1)!==1||pack.system.durability.value<=0)throw new Error("Choose an available individual backpack.");
  if(pack.system.wearMode===mode)throw new Error("This backpack is already in that position.");
  if(pack.system.wearMode==="laidDown")reach(pack,pose);
  if(mode==="worn"&&actor.items.some(other=>other.id!==pack.id&&backpackItem(other)&&other.system.wearMode==="worn"))throw new Error("This profile permits one worn backpack.");
  fits(actor,actor.items.map(item=>item.id===pack.id?{id:item.id,system:{...item.system,wearMode:mode}}:item));
  await pack.update({"system.wearMode":mode,"system.ge":mode==="carried"?5:0,"system.storagePose":replace(mode==="laidDown"?pose:{})});
  if(state.active)await actor.update({"system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian.pace":"stationary"});
  return `${actor.name}: ${pack.name} now ${mode}; contents and ammunition unchanged${state.active?"; firing action used":""}.`;
}
export async function changeVest(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,true,true),vest=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn"],"vest position");
  if(!vest||!vestItem(vest)||(vest.system.quantity??1)!==1||!vest.system.vestArmored&&vest.system.durability.value<=0)throw new Error("Choose an available individual vest.");
  if(mode==="worn"&&vest.system.vestArmored&&!armoredVestCompatible(actor.system))throw new Error("An armored vest cannot be worn over heavy or impact body armor.");
  if(vest.system.wearMode===mode)throw new Error("This vest is already in that position.");
  if(mode==="worn"&&actor.items.some(other=>other.id!==vest.id&&vestItem(other)&&other.system.wearMode==="worn"))throw new Error("This profile permits one worn vest.");
  fits(actor,actor.items.map(item=>item.id===vest.id?{id:item.id,system:{...item.system,wearMode:mode}}:item));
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
    const token=actor.getActiveTokens(false,true).find(token=>token.parent.id===operation.pose.scene);
    if(!token||actor.system.onFoot===false)throw new Error("the pedestrian is no longer beside the backpack");
    const shape=tokenPose(token),pose={...operation.pose,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
    for(const pack of [parts.old,parts.pack].filter(item=>item&&backpackItem(item)))reach(pack,pose);
    fits(actor,parts.proposed);await privately("the item's new storage position could not be confirmed saved",()=>parts.item.update({"system.storedIn":operation.pack}));
    report=`${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved from the backpack"}; condition and ammunition unchanged.`;
  }catch(error){report=`${actor.name}: backpack access cancelled; ${error.message}.`;}
  await actor.update({"system.personalOperation":replace({})});return report;
}
