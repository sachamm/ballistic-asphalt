// SPDX-License-Identifier: GPL-3.0-only
// Selling a part from a vehicle's parts inventory. Classic p. 52, in our words: a part's salvage value is its
// original price less what repairing it would cost, and it sells for half of that. This replaces the quarter of the
// list price Sacha set for issue #236 on 2026-12-23, when the page was thought to give no figure (Q166, 2026-12-25).
// The repair cost is the full shop price of mending everything the part has lost (p. 52, module/rules/maintenance.mjs);
// the price is the list price without the 10% retrofit charge, as #236 decided. A part with no DP rating has nothing to
// repair and sells for half its list price. Pure helpers only.
import {partPurchaseQuote} from "./purchases.mjs";
import {finite} from "./validation.mjs";
import {ARMOR_REPAIR_MULTIPLIERS,shopRepairCost} from "./maintenance.mjs";
import {capacitorDamage,capacitorRepair} from "./capacitor.mjs";
import {fuelTankItem,fuelTankPrice} from "./gasoline.mjs";
import {tankRepairCost} from "./engine-repair.mjs";
import {metalRepairMultiplier} from "./metal-finish.mjs";
import {STORED_ARMOR_KIND} from "./armor-type-change.mjs";
import {REMOVAL_PENDING,sidecarCarries,storedSidecarArmor} from "./sidecar-removal.mjs";

// The share of the salvage value a sale pays.
export const SALE_FRACTION=0.5;
const roundCurrency=value=>Math.round(value*100)/100;

// The refusal for an entry that cannot be sold now, or null.
export function saleRefusal(entry) {
  if(!entry||typeof entry!=="object"||!entry.system||typeof entry.system!=="object")return "The inventory entry cannot be read, so it cannot be sold.";
  if(entry.carried)return "Unload the spare before selling it.";
  if(entry.installing)return `${entry.name||"This part"} is being installed; finish the installation before selling anything.`;
  if(entry.transfer)return `${entry.name||"This part"} is being transferred to another vehicle; finish or clear the transfer before selling it.`;
  if(entry.removing)return REMOVAL_PENDING(entry);
  return null;
}

// The part's list price as the campaign purchase quotes it for this vehicle
// (design, armor and metal armor), without the retrofit charge: the
// hardware price of a weapon (its loaded ammunition is not part of it), the
// price of an ammunition entry, and the base price of any other part.
export function inventoryListPrice(entry,{design,armor={},metal=null}={}) {
  let quote;
  try{quote=partPurchaseQuote(entry,{design,armor,metal,installed:[]});}
  catch(error){throw new Error(`The list price of ${entry?.name||"this part"} cannot be worked out (${error.message}), so it cannot be sold here.`);}
  return entry.system?.kind==="ammunition"&&entry.type!=="weapon"?quote.ammunition:quote.base;
}

// Current DP over full DP, or 1 for a part with no DP rating.
export function saleCondition(entry) {
  const durability=entry?.system?.durability;
  const max=Number(durability?.max);
  if(!durability||!Number.isFinite(max)||max<=0)return {rated:false,value:null,max:null,fraction:1};
  const value=finite(Number(durability.value),"Current DP",{min:0});
  return {rated:true,value:Math.min(value,max),max,fraction:Math.min(value,max)/max};
}

// The shop price of armor points (p. 52): $50 a point times the armor's repair multiplier (p. 48), or the metal
// repair multiplier for its finish.
function armorPointsRepair(missing,{layer="plastic",armorType="plastic",metalFinish="plain"}={}) {
  const multiplier=layer==="metal"?metalRepairMultiplier(metalFinish):ARMOR_REPAIR_MULTIPLIERS[armorType];
  if(!multiplier)throw new Error(`${armorType} armor has no repair price, so its salvage value cannot be worked out.`);
  return roundCurrency(missing*50*multiplier);
}

// The full shop price of mending what this entry has lost (p. 52). Stored armor is priced by the point; any other
// part by the share of its list price for the DP it has lost. A component at 0 DP has no repair (it must be replaced,
// p. 41), so it is `null`: such a part has no salvage value.
export function salvageRepairCost(entry,listPrice,condition=saleCondition(entry),{tankRepair=false}={}) {
  if(!condition.rated||condition.value>=condition.max)return 0;
  const stored=entry?.system?.kind===STORED_ARMOR_KIND?entry.storedArmor:null;
  if(stored)return armorPointsRepair(Math.floor(condition.max)-Math.floor(condition.value),{layer:stored.layer==="metal"?"metal":"plastic",armorType:stored.armorType??"plastic",metalFinish:stored.metalFinish});
  if(condition.value<=0)return null;
  const max=Math.max(1,Math.floor(condition.max)),value=Math.min(max,Math.floor(condition.value));
  // A fuel tank is mended at Dueltrack's tenth of the empty tank's price a point, where the world allows that repair.
  if(tankRepair&&fuelTankItem(entry))return Math.round(tankRepairCost(fuelTankPrice(entry))*(max-value)*100)/100;
  if(!(listPrice>0))return 0;
  // Points a surge capacitor damaged on a plant cost half (Compendium 1990 p. 51), as a shop charges for them.
  return shopRepairCost({value,max,originalCost:listPrice,discounted:capacitorDamage(entry),share:capacitorRepair(entry).share});
}

// Half of the list price less the repair cost, never below nothing.
const salvageValueOf=(listPrice,repairCost)=>repairCost===null?0:roundCurrency(Math.max(0,listPrice-repairCost));

// The vehicle facts a stored part's list price is quoted from (a vehicle actor or its data). `tankRepair`: whether the
// world allows Dueltrack's fuel tank repair, which then prices a damaged tank's repair.
export const saleVehicle=(actor,{tankRepair=false}={})=>({design:actor.system.design,armor:actor.system.armor,tankRepair});

// The sale: list price, condition, repair cost, salvage value and the amount credited.
export function inventorySaleQuote(entry,vehicle) {
  const refusal=saleRefusal(entry);
  if(refusal)throw new Error(refusal);
  if(entry.system.kind==="sidecarFrame"&&sidecarCarries(entry))return storedSidecarSaleQuote(entry,vehicle);
  const listPrice=inventoryListPrice(entry,vehicle),condition=saleCondition(entry);
  const repairCost=salvageRepairCost(entry,listPrice,condition,{tankRepair:vehicle?.tankRepair===true}),salvageValue=salvageValueOf(listPrice,repairCost);
  return {listPrice,condition,repairCost,salvageValue,price:roundCurrency(salvageValue*SALE_FRACTION)};
}

// Buying a used, damaged part (Classic p. 52): it costs its salvage value, its list price less the shop price of its
// repair, where a sale pays only half of that. `quote` is the part's ordinary purchase quote and `dpLost` the DP it has
// already lost (0 or blank: a new part at its normal price). The retrofit charge, where the normal quote has one, is a
// tenth of the lower price (a fixed charge stays as it is), and ammunition is paid for in full. Returns {part, quote}:
// the part with its remaining DP, and the quote with `listPrice`, `repairCost` and `dpLost` added.
export function damagedPurchase(part,quote,dpLost,{tankRepair=false}={}) {
  const lost=finite(dpLost===undefined||dpLost===null||dpLost===""?0:Number(dpLost),"DP already lost",{min:0,integer:true});
  if(!lost)return {part,quote};
  const max=Number(part?.system?.durability?.max)||0;
  if(max<=1)throw new Error(`${part?.name||"This part"} has no partial damage, so it is bought new.`);
  if(lost>=max)throw new Error(`${part.name} has ${max} DP. A part with none left is destroyed and cannot be bought; enter up to ${max-1} DP lost.`);
  const used={...part,system:{...part.system,durability:{...part.system.durability,value:max-lost}}};
  const repairCost=salvageRepairCost(used,quote.base,saleCondition(used),{tankRepair}),base=salvageValueOf(quote.base,repairCost);
  if(!(base>0))throw new Error(`${part.name} with ${lost} DP lost would cost as much to repair as a new one, so it has no salvage value to buy it at.`);
  const surcharge=quote.surcharge===roundCurrency(quote.base*0.1)?roundCurrency(base*0.1):quote.surcharge;
  return {part:used,quote:{...quote,base,surcharge,total:roundCurrency(base+surcharge+(quote.ammunition??0)),listPrice:quote.base,repairCost,dpLost:lost}};
}

// A stored sidecar with armor or mounted parts (issue #23; Sacha, 2026-12-23) sells as the sum of its pieces, each
// valued as it would be on its own: the frame (with its suspension and wheel; no DP rating), each facing's plastic and
// metal armor less the shop price of its missing points, and each mounted part as that part would sell. Each line is
// rounded to the cent, then added up.
export function storedSidecarSaleQuote(entry,vehicle) {
  const frame=inventoryListPrice({...entry,system:{...entry.system,mountedParts:[],sidecarArmor:{}}},vehicle);
  const unrated={rated:false,value:null,max:null,fraction:1};
  const lines=[{label:"frame",unit:"",listPrice:frame,condition:unrated,repairCost:0,salvageValue:frame,price:roundCurrency(frame*SALE_FRACTION)}];
  for(const row of storedSidecarArmor(entry)) {
    const repairCost=armorPointsRepair(Math.floor(row.max)-Math.floor(row.value),{layer:row.layer,armorType:entry.system.sidecarArmorType||"plastic",metalFinish:entry.system.sidecarMetalFinish});
    const salvageValue=salvageValueOf(row.listPrice,repairCost);
    lines.push({label:`${row.facing} ${row.armorType} armor`,unit:"points",listPrice:row.listPrice,condition:{rated:true,value:row.value,max:row.max,fraction:row.value/row.max},repairCost,salvageValue,price:roundCurrency(salvageValue*SALE_FRACTION)});
  }
  // An armored accessory on the sidecar takes the sidecar's plastic type and metal finish (p. 49).
  const onSidecar={...vehicle,design:{...vehicle?.design,armorType:entry.system.sidecarArmorType||"plastic",metalFinish:entry.system.sidecarMetalFinish||"plain"}};
  for(const part of entry.system.mountedParts??[]) {
    const quote=inventorySaleQuote(part,onSidecar);
    lines.push({label:part.name||"mounted part",unit:"DP",listPrice:quote.listPrice,condition:quote.condition,repairCost:quote.repairCost,salvageValue:quote.salvageValue,price:quote.price});
  }
  const sum=key=>roundCurrency(lines.reduce((total,line)=>total+(line[key]??0),0));
  return {listPrice:sum("listPrice"),condition:unrated,repairCost:sum("repairCost"),salvageValue:sum("salvageValue"),price:sum("price"),lines};
}
