// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 87. The controller signals installed p. 85 charges.
import {isDischarger,DISCHARGER_FACINGS} from "./dischargers.mjs";
import {installedWorking} from "./equipment.mjs";
import {motiveSupply} from "./gasoline.mjs";

export const ANTI_THEFT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:87});
const installed=item=>item.system.location!=="cargo"&&!item.system.onSidecar&&!item.system.dropped;
export const antiTheft=item=>item?.type==="component"&&item.system.kind==="antiTheft"&&installed(item);
export const alarmCharge=item=>item?.type==="weapon"&&installed(item)&&isDischarger(item.system)&&
  DISCHARGER_FACINGS.includes(item.system.mount)&&(item.system.quantity??1)===1;

// Stock goes onto the vehicle unarmed, ready to be wired to a local
// discharger. Require the actual connections before building or arming.
export function alarmDesignErrors(items) {
  const parts=items.map(item=>item.system??item);
  const units=parts.filter(data=>data.kind==="antiTheft"&&data.location!=="cargo");
  if(!units.length)return [];
  if(units.some(data=>data.onSidecar||(data.quantity??1)!==1))
    return ["Fit each anti-theft system separately on the main vehicle."];
  return parts.some(data=>isDischarger(data)&&data.location!=="cargo"&&!data.onSidecar)?
    []:["An anti-theft system needs at least one installed discharger."];
}

export function checkAlarm(items,unit,members) {
  if(!antiTheft(unit)||(unit.system.quantity??1)!==1)throw new Error("Choose one installed anti-theft system.");
  if(!Array.isArray(members)||!members.length||new Set(members).size!==members.length)
    throw new Error("Connect at least one installed discharger to the anti-theft system. Choose each once.");
  if(members.some(id=>typeof id!=="string"||!alarmCharge(items.find(item=>item.id===id))))
    throw new Error("A connected discharger is missing or unavailable. Select installed dischargers and save the connections again.");
}

// The ignition setting survives a stop. A stalled engine or a dead plant
// does not suppress an armed system just because its switch is still on.
export const motorRunning=(vehicle,items)=>vehicle.ignition?.running!==false&&
  installedWorking(items,"plant")&&motiveSupply(vehicle,items)>0;

export function alarmResponses(vehicle,items) {
  const armed=items.filter(item=>antiTheft(item)&&item.system.antiTheftArmed===true&&
    (item.system.quantity??1)===1&&item.system.durability.value>0);
  if(!armed.length||vehicle.destroyed||motorRunning(vehicle,items))return null;
  const ids=new Set(armed.flatMap(item=>item.system.linkMembers??[]));
  return items.filter(item=>ids.has(item.id)&&alarmCharge(item)&&item.system.durability.value>0&&
    item.system.ammunition.value>0);
}

// A disposable replacement first removes the spent launcher. Once that
// launcher has its own paid replacement pending, only installation remains.
export function alarmServiceRefusal(vehicle,items,operation,target) {
  const removal=operation==="replaceDisposable"?
    !vehicle.service?.replacements?.some(order=>order.itemId===target):
    ["salvage","salvageTire","removeArmor","replaceAllArmor","removeSidecar"].includes(operation);
  return removal&&alarmResponses(vehicle,items)?.length?
    "Switch off or disarm the anti-theft system before dismantling equipment. Resolve a forced attempt in an encounter.":"";
}
