// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
export const PORTABLE_KIT_CHANGE_PHASES=10;
export const portableKitItem=item=>Boolean(item?.system?.personal&&item.system.kind==="personalPortableMedikit");
export const portableKitBulk=mode=>choice(mode,["carried","worn"],"kit mode")==="worn"?3:5;
export const wornPortableKit=person=>person.items.find(item=>portableKitItem(item)&&item.system.wearMode==="worn"&&item.system.durability.value>0);
export function validatePortableKits(items) {
  let wornCount=0;
  for(const kit of items.filter(portableKitItem)) {
    const mode=choice(kit.system.wearMode??"carried",["carried","worn"],"kit mode");
    if((kit.system.quantity??1)!==1)throw new Error("Track portable medical kits as individual equipment records.");
    if(mode==="worn")wornCount+=1;
  }
  if(wornCount>1)throw new Error("This profile permits one worn portable medical kit.");
}
export function portableKitChange(items,kitId,mode) {
  const ge=portableKitBulk(mode),kit=items.find(item=>item.id===kitId);
  if(!portableKitItem(kit)||mode==="worn"&&kit.system.durability.value<=0||(kit.system.quantity??1)!==1)throw new Error("Choose an available individual portable medical kit.");
  const previous=kit.system.wearMode??"carried";
  if(previous===mode)throw new Error("This kit is already in that mode.");
  if(mode==="worn"&&items.some(item=>item.id!==kit.id&&portableKitItem(item)&&item.system.wearMode==="worn"))throw new Error("This profile permits one worn portable medical kit.");
  const proposed=items.map(item=>item.id===kit.id?{id:item.id,type:item.type,system:{...item.system,wearMode:mode,ge}}:item);
  validatePortableKits(proposed);
  return {kit,mode,ge,previous,phases:PORTABLE_KIT_CHANGE_PHASES,proposed};
}
