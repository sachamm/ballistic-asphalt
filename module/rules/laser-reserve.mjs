// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990) p. 83. Electric traction stays in vehicle.power.
// Each optional battery carries its own charge through service and refits.
import {gasEngineOf,isGasEngine,LASER_BATTERY} from "./gasoline.mjs";
import {electricWorking,installedWorking} from "./equipment.mjs";
import {IDLE_PLANT,feedingPlant} from "./second-plant.mjs";

export const RESERVE_KIND="electricLaserBattery";
export const reserveItem=item=>(item.system??item).kind===RESERVE_KIND;
const installed=item=>item?.system&&reserveItem(item)&&item.system.location!=="cargo"&&!item.system.onSidecar&&
  (item.system.quantity??1)===1;
// An idle second power plant can feed the same uses from its own charge (Deluxe 1985 p. 30).
const idle=item=>(item.system??item).kind===IDLE_PLANT;
export const reserveCharge=item=>Math.max(0,Math.min(idle(item)?Math.max(0,item.system.power?.max??0):LASER_BATTERY.powerUnits,Math.floor(item.system.power?.value??0)));
// A stable draw and display order on every client, even after an inventory sort.
const id=item=>item.id??item._id;
export const reserveOrder=(a,b)=>id(a)<id(b)?-1:id(a)>id(b)?1:0;
export const workingReserves=(vehicle,items)=>{
  const feeding=feedingPlant(items),fitted=items.filter(item=>item===feeding||installed(item)&&item.system.durability?.value>0);
  if(!fitted.length||isGasEngine(vehicle.design?.plant)||gasEngineOf(items)||!electricWorking(items))return [];
  // Batteries first; the idle plant gives what they cannot.
  return fitted.sort((a,b)=>idle(a)-idle(b)||reserveOrder(a,b));
};
export const reservePower=(vehicle,items)=>workingReserves(vehicle,items).reduce((sum,item)=>sum+reserveCharge(item),0);
// The running plant's charge, which is out of reach once it is destroyed, although the idle one goes on feeding.
const runningCharge=(vehicle,items)=>feedingPlant(items)&&!installedWorking(items,"plant")?0:vehicle?.power?.value??0;
export const electronicsPower=(vehicle,items)=>runningCharge(vehicle,items)+reservePower(vehicle,items);

// A single vehicle update spends reserve units first. 'traction' is never
// eligible to use the battery. Each changed path is available for read-back.
export function electronicsDrain(vehicle,items,cost,traction=0) {
  const updates=[],rows=[],fields={};
  let left=cost;
  if(cost>0)for(const item of workingReserves(vehicle,items)) {
    const before=reserveCharge(item),used=Math.min(left,before);
    if(!used)continue;
    const value=before-used,id=item.id??item._id;
    updates.push({_id:id,system:{power:{value}}});
    rows.push([id,"system.power.value",value]);
    left-=used;
    if(!left)break;
  }
  if(left+traction>0) {
    const value=runningCharge(vehicle,items)-left-traction;
    if(value<0)throw new Error("Insufficient power for this use.");
    fields["system.power.value"]=value;
    rows.push([null,"system.power.value",value]);
  }
  return {fields,updates,rows};
}

export function reserveSaved(vehicle,items,plan) {
  return plan.updates.every(({_id,system})=>items.find(item=>(item.id??item._id)===_id)?.system.power?.value===system.power.value)&&
    (!Object.hasOwn(plan.fields,"system.power.value")||vehicle.power.value===plan.fields["system.power.value"]);
}

export const drainPatch=({fields,updates})=>updates.length?{...fields,items:updates}:fields;
