// SPDX-License-Identifier: GPL-3.0-only
// Selling a part from a vehicle's parts inventory (issue #236, Sacha's
// decision of 2026-12-23). A sale pays a quarter of the part's list price,
// without the 10% retrofit charge, scaled by its current DP over its full DP.
// A part with no DP rating sells for the full quarter. Pure helpers only.
import {partPurchaseQuote} from "./purchases.mjs";
import {finite} from "./validation.mjs";
import {LOADED_SIDECAR_NOT_SALEABLE,REMOVAL_PENDING,sidecarCarries} from "./sidecar-removal.mjs";

export const SALE_FRACTION=0.25;
const roundCurrency=value=>Math.round(value*100)/100;

// The refusal for an entry that cannot be sold now, or null.
export function saleRefusal(entry) {
  if(!entry||typeof entry!=="object"||!entry.system||typeof entry.system!=="object")return "The inventory entry cannot be read, so it cannot be sold.";
  if(entry.installing)return `${entry.name||"This part"} is being installed; finish the installation before selling anything.`;
  if(entry.transfer)return `${entry.name||"This part"} is being transferred to another vehicle; finish or clear the transfer before selling it.`;
  if(entry.removing)return REMOVAL_PENDING(entry);
  if(entry.system.kind==="sidecarFrame"&&sidecarCarries(entry))return LOADED_SIDECAR_NOT_SALEABLE(entry);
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

// The vehicle facts a stored part's list price is quoted from (a vehicle actor or its data).
export const saleVehicle=actor=>({design:actor.system.design,armor:actor.system.armor});

// The sale: list price, condition and the amount credited.
export function inventorySaleQuote(entry,vehicle) {
  const refusal=saleRefusal(entry);
  if(refusal)throw new Error(refusal);
  const listPrice=inventoryListPrice(entry,vehicle),condition=saleCondition(entry);
  return {listPrice,condition,price:roundCurrency(listPrice*SALE_FRACTION*condition.fraction)};
}
