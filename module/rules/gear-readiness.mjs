// SPDX-License-Identifier: GPL-3.0-only
// The checks the vest, backpack, stored-equipment and face-equipment services
// make from the character, its items, the encounter and the recorded vehicle
// seats alone, in the services' order. The services raise their refusals
// through these, and the character sheet explains the same refusals in
// advance. The phase key, unfinished movement, the counter and its distance
// to a laid-down backpack are checked only when a command is sent.
import {equipmentContextRefusal} from "./grenade-readiness.mjs";
import {representedOnFoot} from "./pedestrians.mjs";
import {armoredVestCompatible} from "./personal-vests.mjs";
import {backpackItem,vestItem} from "./personal-storage.mjs";
import {personalLoad} from "./personal-equipment.mjs";
import {personalCarryLimit} from "./personal-armor.mjs";
import {visionConflict} from "./personal-vision.mjs";

export const NO_VEST_VEHICLE="Record an available occupied vehicle before using a vest.";
export const LOAD_FULL="Make room in the carried load before moving this equipment.";

// The carried load with `items` as proposed. An unreadable loadout throws.
export function loadRefusal(system,items) {
  const capacity=personalCarryLimit(system);
  return personalLoad(items,capacity)>capacity?LOAD_FULL:null;
}
const proposed=(items,item,changes)=>items.map(entry=>entry.id===item.id?{id:entry.id,type:entry.type,system:{...entry.system,...changes}}:entry);
const oneWorn=(items,item,kind)=>items.some(other=>other.id!==item.id&&kind(other)&&other.system.wearMode==="worn");

// The encounter checks of personalEquipmentContext after ownership and the
// phase key. With `allowSeated`, a seated character needs exactly one
// recorded, undestroyed encounter vehicle. `actors` is the world's actors.
export function gearContextRefusal(person,state,actors,{checkAction=true,allowSeated=false}={}) {
  const participant=Boolean(state.participants?.includes(person.uuid));
  const refusal=equipmentContextRefusal(person.system,state,{participant,checkAction,allowSeated});
  if(refusal)return refusal;
  if(allowSeated&&!representedOnFoot(person.system,participant)) {
    const vehicles=actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===person.id)&&(!person.system.seatedVehicle||person.system.seatedVehicle===other.uuid));
    if(vehicles.length!==1||vehicles[0].system.destroyed)return NO_VEST_VEHICLE;
  }
  return null;
}

// A backpack position change, before the laid-down backpack is reached.
export function backpackPositionRefusal(pack,mode) {
  if(!pack||!backpackItem(pack)||(pack.system.quantity??1)!==1||pack.system.durability.value<=0)return "Choose an available individual backpack.";
  if(pack.system.wearMode===mode)return "This backpack is already in that position.";
  return null;
}
// After a laid-down backpack is reached.
export function backpackLoadRefusal(system,items,pack,mode,{skipLoad=false}={}) {
  if(mode==="worn"&&oneWorn(items,pack,backpackItem))return "This profile permits one worn backpack.";
  return skipLoad?null:loadRefusal(system,proposed(items,pack,{wearMode:mode}));
}

export function vestPositionRefusal(system,items,vest,mode,{skipLoad=false}={}) {
  if(!vest||!vestItem(vest)||(vest.system.quantity??1)!==1||!vest.system.vestArmored&&vest.system.durability.value<=0)return "Choose an available individual vest.";
  if(mode==="worn"&&vest.system.vestArmored&&!armoredVestCompatible(system))return "An armored vest cannot be worn over heavy or impact body armor.";
  if(vest.system.wearMode===mode)return "This vest is already in that position.";
  if(mode==="worn"&&oneWorn(items,vest,vestItem))return "This profile permits one worn vest.";
  return skipLoad?null:loadRefusal(system,proposed(items,vest,{wearMode:mode}));
}

// Face equipment: the item itself is checked before the encounter context.
export function visionItemRefusal(item) {
  return item?.system.personalVision&&item.system.personal?null:"Choose personal mask or night-vision equipment.";
}
export function visionPositionRefusal(person,item,mode) {
  if(!["carried","worn"].includes(mode)||item.system.durability.value<=0||(item.system.quantity??1)!==1)return "Choose an available individual face-equipment item and worn/carried position.";
  if(mode==="worn"&&visionConflict(person,item))return "Remove overlapping mask or goggles before wearing this equipment.";
  if(item.system.wearMode===mode)return "This equipment is already in that position.";
  return null;
}
