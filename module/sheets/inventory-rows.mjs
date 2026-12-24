// SPDX-License-Identifier: GPL-3.0-only
import {inventorySaleQuote,saleVehicle} from "../rules/inventory-sale.mjs";

// The parts inventory with each entry's sale (issue #236): its price, or the reason it cannot be sold now.
export function inventoryRows(actor,{sell=false}={}) {
  return (actor.system.service?.salvaged??[]).map((entry,index)=>{
    const row={...entry,inventoryId:entry?.inventoryId??`legacy-${index}`};
    if(!sell)return row;
    try{row.sale={price:inventorySaleQuote(entry,saleVehicle(actor)).price};}catch(error){row.sale={refusal:error.message};}
    return row;
  });
}
