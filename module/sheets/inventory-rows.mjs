// SPDX-License-Identifier: GPL-3.0-only
import {inventorySaleQuote,saleVehicle} from "../rules/inventory-sale.mjs";
import {DUELTRACK} from "../rules/engine-repair.mjs";
import {worldPublications} from "../services/publications.mjs";
import {partLabel} from "../services/design-labels.mjs";

// The parts inventory with each entry's sale (Classic p. 52): its price, or the reason it cannot be sold now.
export function inventoryRows(actor,{sell=false}={}) {
  return (actor.system.service?.salvaged??[]).map((entry,index)=>{
    const row={...entry,name:partLabel(entry),inventoryId:entry?.inventoryId??`legacy-${index}`};
    if(!sell)return row;
    try{row.sale={price:inventorySaleQuote(entry,saleVehicle(actor,{tankRepair:worldPublications().has(DUELTRACK)})).price};}catch(error){row.sale={refusal:error.message};}
    return row;
  });
}

// The service record as the sheet lists it. A paid magazine load saved before its entry carried a target,
// an outcome and minutes (found live, #186) is shown as what it was: written only once the payment had gone
// through, for the weapon named in `item`, taking no time. The saved entry itself is left as it is.
// `venueText` says where a job was done when it was not the vehicle's own mechanic and tools (Classic p. 52, #575).
const PAID_LOADS=new Set(["loadRounds","loadGrenadeLauncher"]);
const venueText=entry=>entry?.venue==="shop"?"done by a shop, no roll":entry?.venue==="bay"?`in a hired bay ($${entry.bayFee??0} bay hire)`:"";
export function serviceLogRows(actor) {
  return (actor.system.service?.log??[]).map(entry=>{
    const row=PAID_LOADS.has(entry?.operation)&&entry.success==null
      ?{...entry,target:entry.target??entry.item??"",minutes:entry.minutes??0,success:true}:entry;
    const where=venueText(entry);
    return where?{...row,venueText:where}:row;
  });
}
