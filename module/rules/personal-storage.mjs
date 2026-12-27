// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";
import {HAND_TO_HAND_ONLY} from "./personal-blades.mjs";
import {baseProfile} from "./personal-rounds.mjs";
import {unfoldedPistolStock} from "./folding-stock.mjs";
import {underRifleItem} from "./gyrosluggers.mjs";
export const backpackItem=item=>item.system.personal&&item.system.kind==="personalBackpack";
export const vestItem=item=>item.system.personal&&item.system.kind==="personalVest";
export const sledItem=item=>item?.system.personal&&item.system.kind==="diverSled";
export const containerItem=item=>sledItem(item)||backpackItem(item)||vestItem(item);
export const packable=item=>item.system.personal&&((item.type==="weapon"&&item.system.kind!=="tripodWeapon"&&item.system.kind!=="pedestrianDischarger"&&item.system.personalProfile!=="portableFlamethrower")||["personalClip","personalShell","personalGyroShell","personalGrenade","personalLimpetBeacon"].includes(item.system.kind));
export function vestSlot(item) {
  if(!item.system.personal)return null;
  if(["heavyPistol","lightPistol","machinePistol","gaussPistol","derringer","needlePistol","needlePistolNeurotoxin"].includes(baseProfile(item.system.personalProfile))&&item.type==="weapon")return "pistol";
  if(["personalGrenade","personalMiniTools","personalLimpetBeacon"].includes(item.system.kind))return "grenade";
  if(item.system.kind==="personalClip")return "magazine";
  // The bayonet knife and the small knife; an axe or a sword is no knife.
  if(item.system.personalMelee&&!item.system.attachedTo&&(!HAND_TO_HAND_ONLY.includes(item.system.personalProfile)||item.system.personalProfile==="knife"))return "knife";
  return null;
}
export const VEST_SLOTS={pistol:1,grenade:2,magazine:2,knife:1};
// Bulk inside a container. A packed derringer is 1/4 GE: only one carried on the person is free (2039 Catalog p. 38).
export const itemBulk=item=>(item.system.personalProfile==="derringer"?0.25:finite(item.system.ge??0,"Equipment bulk",{min:0}))*finite(item.system.quantity??1,"Quantity",{min:1,integer:true});
export function validatePersonalStorage(items,{checkBackpackGE=()=>true}={}) {
  for(const item of items.filter(item=>item.system.storedIn)) {
    const pack=items.find(pack=>pack.id===item.system.storedIn);
    if(!pack||!containerItem(pack)||(vestItem(pack)?!vestSlot(item):!packable(item))||item.system.attachedTo||pack.system.storedIn)throw new Error("Repair the invalid backpack or vest contents before using this loadout.");
  }
  for(const sled of items.filter(sledItem)) {
    if((sled.system.quantity??1)!==1||items.filter(i=>sled.id&&i.system.storedIn===sled.id).reduce((n,i)=>n+itemBulk(i),0)>3)
      throw new Error("Use an individual sled with at most 3 GE of cargo.");
  }
  for(const vest of items.filter(vestItem)) {
    choice(vest.system.wearMode??"carried",["carried","worn"],"vest position");
    if((vest.system.quantity??1)!==1)throw new Error("Track vests as individual equipment records.");
    const contents=items.filter(item=>vest.id&&item.system.storedIn===vest.id);
    for(const [slot,limit]of Object.entries(VEST_SLOTS))if(contents.filter(item=>vestSlot(item)===slot).reduce((sum,item)=>sum+(item.system.quantity??1),0)>limit)throw new Error(`The vest has room for ${limit} ${slot} item${limit===1?"":"s"}.`);
  }
  for(const pack of items.filter(backpackItem)) {
    choice(pack.system.wearMode??"carried",["carried","worn","laidDown"],"backpack position");
    if((pack.system.quantity??1)!==1)throw new Error("Track backpacks as individual equipment records.");
    if(checkBackpackGE(pack)&&items.filter(item=>pack.id&&item.system.storedIn===pack.id).reduce((sum,item)=>sum+itemBulk(item),0)>5)throw new Error("A backpack holds at most five GE of hand weapons and ammunition.");
  }
}
export function backpackBulk(item) {return choice(item.system.wearMode??"carried",["carried","worn","laidDown"],"backpack position")==="carried"?5:0;}
export const containerBulk=item=>sledItem(item)?item.system.wearMode==="worn"&&item.system.ge===2?2:6:vestItem(item)?item.system.wearMode==="worn"?3:6:backpackBulk(item);
export function storageMove(items,itemId,packId,{weightMode=false}={}) {
  const item=items.find(item=>item.id===itemId),pack=packId?items.find(item=>item.id===packId):null,old=items.find(pack=>pack.id===item?.system.storedIn);
  if(item?.system.attachedTo)throw new Error(underRifleItem(item)?"Detach this under-rifle weapon before moving it separately from its host weapon.":"Detach the bayonet before moving it separately from its rifle.");
  if(item&&items.some(entry=>underRifleItem(entry)&&entry.system?.attachedTo===item.id))throw new Error("Detach the under-rifle weapon before packing this weapon.");
  if(item&&pack&&vestItem(pack)&&unfoldedPistolStock(item))throw new Error("Fold the pistol's stock before putting it in a battle vest.");
  if(!item||!(packable(item)||vestSlot(item))||packId&&(!pack||!containerItem(pack)))throw new Error("Choose supported equipment and an owned backpack or vest.");
  if((item.system.storedIn??"")===(packId??""))throw new Error("This item is already in that position.");
  for(const container of [old,pack].filter(Boolean)) {
    if(sledItem(container)&&containerBulk(container)!==2)throw new Error("Deploy the sled before loading cargo.");
    if(backpackItem(container)&&container.system.wearMode!=="laidDown")throw new Error("Lay the backpack down before changing its contents.");
    if(vestItem(container)&&container.system.wearMode!=="worn")throw new Error("Wear the vest before changing its contents.");
  }
  const proposed=items.map(entry=>entry.id===itemId?{id:entry.id,type:entry.type,system:{...entry.system,storedIn:packId??""}}:entry);
  // Only the destination gains contents. A mode change can leave the source
  // over capacity, in which case the owner still needs to unpack it.
  validatePersonalStorage(proposed,{checkBackpackGE:container=>!weightMode&&container.id===packId});
  return {item,pack,old,proposed};
}
