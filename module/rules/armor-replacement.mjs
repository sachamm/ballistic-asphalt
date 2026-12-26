// SPDX-License-Identifier: GPL-3.0-only
// Replacing all of a vehicle's armor in a shop (issue #575). Classic p. 52, in our words: instead of paying to mend
// armor point by point, an owner can have the vehicle's entire armor replaced for what it cost under the building
// rules, plus a tenth; amounts round to the nearest dollar (p. 52).
//
// Readings (2026-12-25, under Sacha's standing instruction to follow our recommendation on edge cases):
// - "Entire armor" is every facing's plastic and metal on the body, and on an attached sidecar. Armor on accessories
//   (wheelguards, hubs, component armor) has its own records and is not included.
// - The price is the building price of the installed points (each facing's full points), as a paid armor purchase
//   prices them before any retrofit charge, plus 10%. The shop does the work: no roll and no mechanic's time.
// - The old armor comes off into the parts inventory with its damage, as every other removal does (#236): one entry
//   per facing and layer that still has intact points. Armor with no intact points left is simply gone.
// - It is refused while paid armor waits in stock (its points would land on armor being replaced) and when no armor
//   is damaged, since nothing would be gained. Pure helpers only.
import {FACINGS} from "./construction.mjs";
import {bodyFacings} from "./armor-locations.mjs";
import {armorPurchaseQuote,bedBoxArmorPurchaseQuote,sidecarArmorPurchaseQuote} from "./purchases.mjs";
import {isTruckCab} from "./oversized.mjs";
import {isFlatbedTrailer} from "./car-trailers.mjs";
import {isSemiFlatbed} from "./big-rigs.mjs";
import {metalUnit,plasticUnit,sectionArmorType,storedArmorEntry} from "./armor-type-change.mjs";
import {sectionMetalFinish} from "./metal-finish.mjs";
import {assertBuiltArmor} from "./armor-removal.mjs";

export const ARMOR_REPLACEMENT_CHARGE=0.1;
const roundCurrency=value=>Math.round(value*100)/100;
const LAYERS=[["plastic","value","max"],["metal","metal","metalMax"]];
const facingsOf=(design,section)=>section==="body"?(String(design?.body??"").startsWith("cycle")?["front","rear"]:bodyFacings(design?.body)):FACINGS;

// The armor a whole replacement covers, what it costs and what it leaves in the inventory. `idFor(index)` names each
// stored entry. Returns {rows, base, charge, price, effects, stored}; `effects` are the actor update paths that put
// every layer back to its full points.
export function armorReplacementPlan(system,{idFor=index=>`replaced-armor-${index}`}={}) {
  if(!system?.initialized)throw new Error("Complete the original design before replacing its armor.");
  assertBuiltArmor(system);
  if((system.service?.armorStock??[]).length)throw new Error("Install or resolve the paid armor waiting in stock before replacing the whole armor.");
  const design=system.design??{},sections=[["body","armor"]];
  if(design.sidecar&&system.sidecar?.attached!==false)sections.push(["sidecar","sidecarArmor"]);
  if(((isTruckCab(design.body)&&design.bed==="open")||isFlatbedTrailer(design.body)||isSemiFlatbed(design.body))&&design.bedBox)sections.push(["bedBox","bedBoxArmor"]);
  const rows=[];
  for(const [section,field] of sections)for(const facing of facingsOf(design,section))for(const [layer,valueKey,maxKey] of LAYERS) {
    const cell=system[field]?.[facing]??{},max=Math.max(0,Math.floor(Number(cell[maxKey])||0));
    if(!max)continue;
    const value=Math.max(0,Math.min(max,Math.floor(Number(cell[valueKey])||0)));
    const materialSection=section==="sidecar"?"sidecar":"body";
    const armorType=layer==="metal"?sectionMetalFinish(design,materialSection):sectionArmorType(design,materialSection);
    const quote=section==="sidecar"?sidecarArmorPurchaseQuote({design,facing,layer,points:max,currentArmor:0}):section==="bedBox"?bedBoxArmorPurchaseQuote({design,facing,layer,points:max,currentArmor:0}):armorPurchaseQuote({design,facing,layer,points:max,currentArmor:0});
    const unit=layer==="metal"?metalUnit(design,section,armorType,facing):plasticUnit(design,section,armorType,facing);
    rows.push({section,field,facing,layer,valueKey,max,value,armorType,unit,cost:roundCurrency(quote.base)});
  }
  if(!rows.length)throw new Error("This vehicle has no armor to replace.");
  if(rows.every(row=>row.value===row.max))throw new Error("None of this vehicle's armor is damaged, so there is nothing to replace.");
  const base=roundCurrency(rows.reduce((total,row)=>total+row.cost,0)),price=Math.round(base*(1+ARMOR_REPLACEMENT_CHARGE));
  const effects=Object.fromEntries(rows.map(row=>[`system.${row.field}.${row.facing}.${row.valueKey}`,row.max]));
  const stored=rows.filter(row=>row.value>0).map((row,index)=>storedArmorEntry({design,section:row.section,layer:row.layer,facing:row.facing,armorType:row.armorType,points:row.max,value:row.value,unit:row.unit,inventoryId:idFor(index)}));
  return {rows,base,charge:roundCurrency(price-base),price,effects,stored};
}
