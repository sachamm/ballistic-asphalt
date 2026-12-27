// SPDX-License-Identifier: GPL-3.0-only
// A paid change to a fitting on an installed item (#592). The same construction
// pass prices magazines, plant attachments, linked armor and shared sensors.
import {componentArmorFitted,componentArmorFits,componentArmorLeft,componentArmorSet,COMPONENT_ARMOR_MAX,COMPONENT_ARMOR_SOURCE} from "./component-armor.mjs";
import {fireInsulated,fireInsulationFits,FIRE_INSULATION_SOURCE} from "./fire-insulation.mjs";
import {atadConnected,atadWeapon,atadRange,atadSensors,ATAD_OFF,ATAD_SOURCE} from "./automatic-targeting.mjs";
import {gunnerWeapons,isComputerGunner} from "./computer-gunner.mjs";
import {installationProcedure} from "./purchases.mjs";
import {requireAllowedSource} from "./publications.mjs";
import {externalSlots,externalOrder,externalRefitPlan} from "./external-refit.mjs";
import {repackPlan} from "./drag-chute.mjs";
import {distancePlan} from "./distance-rockets.mjs";
import {catalogRefit} from "./catalog-refits.mjs";
import {patchChange,PORT_PATCH} from "./port-patch.mjs";
import {cellsRefusal,electricPlant,EXTRA_CELLS_NAME,PLANT_BOOSTER_SOURCE} from "./plant-boosters.mjs";
import {finite} from "./validation.mjs";

const id=item=>item.id??item._id;
const money=n=>Math.round(n*100)/100;
const fitted=item=>item.system.location!=="cargo";
const armor=item=>componentArmorFitted(item.system);
const insulated=item=>fireInsulated(item.system);

// Slot identity survives a change to an item's name. Sensors are counted per
// vehicle because a working link can turn two connections into one sensor.
export function originalGear(items,recorded) {
  if(recorded?.recorded)return recorded.external?recorded:{...recorded,external:externalSlots(items)};
  return {recorded:true,external:externalSlots(items),sensors:atadSensors(items),parts:items.filter(item=>fitted(item)&&(armor(item)||insulated(item)))
    .map(item=>({id:id(item),points:armor(item),insulated:insulated(item)}))};
}

function armorChanges(items,item,order,publications) {
  if(!componentArmorFits(item))throw new Error("Choose an installed weapon or the power plant.");
  const points=finite(order.points,"Component armor points",{integer:true,min:0,max:COMPONENT_ARMOR_MAX});
  const mates=componentArmorSet(items,item).slice(1);
  if(order.linked===true&&!mates.length)throw new Error("This weapon has no identical weapon linked to it on the same mount.");
  const targets=[item,...mates.filter(other=>order.linked===true||(points>0&&armor(other)>0))];
  if(points)requireAllowedSource("Component armor",COMPONENT_ARMOR_SOURCE,publications);
  return targets.filter(other=>armor(other)!==points).map(other=>{
    // A larger shell adds new points without mending any old damage.
    const old=armor(other),left=componentArmorLeft(other.system);
    return {_id:id(other),system:{componentArmor:{max:points,value:Math.min(points,left+Math.max(0,points-old))}}};
  });
}

function sensorChange(items,item,order,publications) {
  if(!items.some(other=>fitted(other)&&other.system.kind==="atad"))throw new Error("This vehicle has no automatic targeting unit.");
  if(!atadWeapon(item))throw new Error("Choose an installed vehicle weapon that is aimed by its crew.");
  if(typeof order.connected!=="boolean"||order.connected===atadConnected(item))throw new Error("Choose a change to the sensor connection.");
  if(order.connected) {
    requireAllowedSource("Automatic targeting",ATAD_SOURCE,publications);
    if(items.some(other=>fitted(other)&&isComputerGunner(other)&&gunnerWeapons(items,other).some(weapon=>id(weapon)===id(item))))
      throw new Error("Free the weapon from its computer gunner first.");
  }
  return [{_id:id(item),system:{atadRange:order.connected?atadRange(order.range):ATAD_OFF}}];
}

// Extra power cells put into a finished vehicle's electric plant (Compendium 1990 p. 51): a Very Hard job. The design, its
// first-build record, the plant's damage points and the power units change together. The cells arrive empty.
function cellsPlan(items,system,publications,designFor) {
  requireAllowedSource(EXTRA_CELLS_NAME,PLANT_BOOSTER_SOURCE,publications);
  const refusal=cellsRefusal(system,items);
  if(refusal)throw new Error(refusal);
  const plant=electricPlant(items);
  if(system.service?.replacements?.some(entry=>entry.itemId===id(plant)))throw new Error("Finish the pending power plant installation first.");
  const before=designFor(items),after=designFor(items,{design:{extraCells:true}});
  if(after.errors.length)throw new Error(after.errors.join(" "));
  const base=money(after.cost-before.cost),surcharge=money(base*0.1),{value,max}=plant.system.durability,added=after.plantDP-before.plantDP;
  const patches=[{_id:id(plant),system:{durability:{value:value+added,max:max+added}}}];
  return {label:EXTRA_CELLS_NAME,patches,base,surcharge,total:money(base+surcharge),difficulty:"veryHard",
    effects:{"system.design.extraCells":true,"system.originalConstruction.extraCells":true,"system.originalConstruction.cellsRecorded":true,"system.power.max":after.powerCapacity,items:patches}};
}

export function gearRefitPlan(items,system,order,publications,designFor) {
  items=items.map(other=>other.toObject?.()??other);
  const original=originalGear(items,system.originalGear);
  if(["fitCamper","raiseElevation","fitSuppressor"].includes(order.job)) {
    const plan=catalogRefit(items,system,order,publications,designFor);
    const {difficulty}=installationProcedure({type:"component",system:{kind:"accessory"}});
    return {...plan,total:money(plan.base+plan.surcharge),difficulty,original};
  }
  if(order.job==="fitExtraCells")return {...cellsPlan(items,system,publications,designFor),original};
  if(order.job==="repackChute")return {...repackPlan(items.find(item=>id(item)===order.itemId),publications),original};
  if(order.job==="setRocketRange")return {...distancePlan(items.find(item=>id(item)===order.itemId),order,publications),original};
  if(externalOrder(order))return externalRefitPlan(items,system,order,publications,designFor,original);
  const item=items.find(other=>id(other)===order.itemId);
  if(!item||!fitted(item))throw new Error("Choose a part fitted to the vehicle.");
  let patches,label,kind;
  if(order.job==="configureComponentArmor") {
    patches=armorChanges(items,item,order,publications);
    label="component armor";kind="armor";
  } else if(order.job==="configureFireInsulation") {
    if(!fireInsulationFits(item))throw new Error("Choose an installed weapon, electric power plant or fuel tank.");
    if(typeof order.insulated!=="boolean"||order.insulated===insulated(item))throw new Error("Choose a change to the fire insulation.");
    if(order.insulated)requireAllowedSource("Fire insulation",FIRE_INSULATION_SOURCE,publications);
    patches=[{_id:id(item),system:{fireInsulated:order.insulated}}];
    label="fire insulation";kind="fireInsulation";
  } else if(order.job==="connectAtad") {
    patches=sensorChange(items,item,order,publications);
    label="automatic targeting sensor";kind="atad";
  } else if(["fitPortPatch","removePortPatch"].includes(order.job)) {
    patches=[{_id:id(item),system:patchChange(item,order.job,publications)}];
    label="firing-port cover";kind="portPatch";
  } else throw new Error("Choose a supported fitting.");
  if(!patches.length)throw new Error("The fitting is already set that way.");
  if(patches.some(patch=>system.service?.replacements?.some(entry=>entry.itemId===patch._id)))throw new Error("Finish the pending launcher installation first.");
  const proposed=items.map(other=>{
    const patch=patches.find(change=>change._id===id(other));
    return patch?{id:id(other),type:other.type,name:other.name,system:{...other.system,...patch.system}}:other;
  });
  const before=designFor(items),after=designFor(proposed);
  // Permit unloading an already invalid design without introducing another fault.
  const removing=kind==="atad"?!order.connected:kind==="fireInsulation"?!order.insulated:kind==="portPatch"?order.job==="removePortPatch":order.points===0;
  const errors=after.errors.filter(error=>!removing||!before.errors.includes(error));
  if(errors.length)throw new Error(errors.join(" "));
  // A blown cover is replaced whole, and is already in the vehicle's price.
  const base=kind==="portPatch"?(removing?0:PORT_PATCH.cost):money(Math.max(0,after.fittedGearCost-before.fittedGearCost));
  const matches=kind==="portPatch"?item.system.portPatch==="blown":kind==="atad"?atadSensors(proposed)<=original.sensors:patches.every(patch=>{
    const slot=original.parts.find(part=>part.id===patch._id);
    return kind==="armor"?patch.system.componentArmor.max<=(slot?.points??0):slot?.insulated===true;
  });
  const surcharge=matches?0:money(base*0.1);
  const {difficulty}=kind==="portPatch"?{difficulty:"easy"}:installationProcedure({type:"component",system:{kind}});
  return {patches,label:`${item.name} · ${label}`,base,surcharge,total:money(base+surcharge),difficulty,original};
}
