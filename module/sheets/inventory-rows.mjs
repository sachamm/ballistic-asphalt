// SPDX-License-Identifier: GPL-3.0-only
import {inventorySaleQuote,saleVehicle} from "../rules/inventory-sale.mjs";
import {partLabel} from "../services/design-labels.mjs";

// The parts inventory with each entry's sale (issue #236): its price, or the reason it cannot be sold now.
export function inventoryRows(actor,{sell=false}={}) {
  return (actor.system.service?.salvaged??[]).map((entry,index)=>{
    const row={...entry,name:partLabel(entry),inventoryId:entry?.inventoryId??`legacy-${index}`};
    if(!sell)return row;
    try{row.sale={price:inventorySaleQuote(entry,saleVehicle(actor)).price};}catch(error){row.sale={refusal:error.message};}
    return row;
  });
}

// The service record as the sheet lists it. A paid magazine load saved before its entry carried a target,
// an outcome and minutes (found live, #186) is shown as what it was: written only once the payment had gone
// through, for the weapon named in `item`, taking no time. The saved entry itself is left as it is.
const PAID_LOADS=new Set(["loadRounds","loadGrenadeLauncher"]);
export function serviceLogRows(actor) {
  return (actor.system.service?.log??[]).map(entry=>PAID_LOADS.has(entry?.operation)&&entry.success==null
    ?{...entry,target:entry.target??entry.item??"",minutes:entry.minutes??0,success:true}:entry);
}
