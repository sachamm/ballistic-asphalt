// SPDX-License-Identifier: GPL-3.0-only
// Changing the type of a vehicle's plastic armor in a campaign (issue #23; Sacha, 2026-12-23, following Classic
// p. 49). p. 49, in our words: every armor location and every armored accessory of a vehicle uses one armor type,
// except that one metal type may be layered over one non-metal type, each the same throughout. A cycle's armor is
// one type, and so is its sidecar's, which may differ from the cycle's. The system records one plastic type for the
// body (design.armorType) and one for the sidecar (design.sidecarArmorType), so a type change covers a whole layer:
// every plastic point of that section is replaced. The new points cost the new type's per-point price, with the
// p. 52 retrofit charge on points beyond the original design's (pp. 49, 52), and go on as ordinary paid armor
// stock, three points per Medium roll (p. 41). The old points go to the parts inventory with their damage
// (issue #236). Pure helpers only.
import {ARMOR,BODIES,FACINGS} from "./construction.mjs";
import {SIDECAR_FRAMES} from "./cycles-trikes.mjs";
import {armorPurchaseQuote,sidecarArmorPurchaseQuote} from "./purchases.mjs";
import {choice} from "./validation.mjs";
import {sectionMetalFinish} from "./metal-finish.mjs";

const roundCurrency=value=>Math.round(value*100)/100;
export const ARMOR_SECTIONS=["body","sidecar"];
export const STORED_ARMOR_KIND="storedArmor";
export const STORED_ARMOR_NOT_INSTALLABLE="Stored armor cannot be installed as a part. Armor of another type goes on only through an armor type change, which buys new points; stored armor can be sold or transferred.";
export const ARMOR_TYPE_LOCKED="A built vehicle's armor type changes only through a paid armor type change; set the design's armor type back to the installed one.";
export const METAL_FINISH_LOCKED="A built vehicle's metal armor finish changes only through a paid metal finish change; set the design's metal finish back to the installed one.";

const typeKey=section=>section==="sidecar"?"sidecarArmorType":"armorType";
export const sectionArmorType=(design,section)=>design?.[typeKey(section)]??"plastic";

// The plastic armor types and metal finishes the vehicle was built or refitted with: {body, sidecar, bodyMetal,
// sidecarMetal}. Once recorded, a design that differs is refused (a free edit would change the type without the
// job). An unrecorded value (a vehicle built before the record) adopts the design's.
export function builtArmorTypes(design,recorded={}) {
  if(recorded?.body&&sectionArmorType(design,"body")!==recorded.body)throw new Error(ARMOR_TYPE_LOCKED);
  if(design?.sidecar&&recorded?.sidecar&&sectionArmorType(design,"sidecar")!==recorded.sidecar)throw new Error(ARMOR_TYPE_LOCKED);
  if(recorded?.bodyMetal&&sectionMetalFinish(design,"body")!==recorded.bodyMetal)throw new Error(METAL_FINISH_LOCKED);
  if(design?.sidecar&&recorded?.sidecarMetal&&sectionMetalFinish(design,"sidecar")!==recorded.sidecarMetal)throw new Error(METAL_FINISH_LOCKED);
  return {body:recorded?.body||sectionArmorType(design,"body"),sidecar:design?.sidecar?(recorded?.sidecar||sectionArmorType(design,"sidecar")):(recorded?.sidecar??""),
    bodyMetal:recorded?.bodyMetal||sectionMetalFinish(design,"body"),sidecarMetal:design?.sidecar?(recorded?.sidecarMetal||sectionMetalFinish(design,"sidecar")):(recorded?.sidecarMetal??"")};
}

// Per-point price and weight of a plastic type on this section.
export function plasticUnit(design,section,armorType) {
  const [costFactor,weightFactor]=ARMOR[choice(armorType,Object.keys(ARMOR),"armor type")];
  const {armorCost,armorWeight}=section==="sidecar"?SIDECAR_FRAMES[choice(design.sidecar,Object.keys(SIDECAR_FRAMES),"sidecar frame")]:(([,,,,,cost,weight])=>({armorCost:cost,armorWeight:weight}))(BODIES[choice(design.body,Object.keys(BODIES),"body")]);
  return {cost:roundCurrency(armorCost*costFactor),weight:roundCurrency(armorWeight*weightFactor)};
}

// Accessories whose armor is the vehicle's plastic type and which have their own points: plastic wheelguard armor
// and plastic aerodynamic parts, on the section being changed. The change is refused while they are fitted (p. 49:
// they must match).
const plasticAccessory=(item,sidecar)=>item?.system?.location!=="cargo"&&Boolean(item.system.onSidecar)===sidecar&&((item.system.kind==="wheelguard"&&(item.system.guardArmor?.max??0)>0)||(["spoiler","airdam"].includes(item.system.kind)&&!item.system.aeroMetal));

// The whole-layer change: what is replaced, what it costs, and what is stored. `armor` is the section's armor
// record; `stock` the vehicle's paid armor stock; `original` the section's recorded original armor plan.
export function armorTypeChangePlan({design,section="body",armorType,armor={},items=[],stock=[],original=null}) {
  section=choice(section||"body",ARMOR_SECTIONS,"armor section");
  const sidecar=section==="sidecar";
  if(sidecar&&!design?.sidecar)throw new Error("This vehicle has no sidecar.");
  const from=sectionArmorType(design,section),to=choice(armorType,Object.keys(ARMOR),"armor type");
  if(to===from)throw new Error(`The ${sidecar?"sidecar's":"vehicle's"} plastic armor is already ${to}.`);
  if(stock.some(entry=>(entry?.section??"body")===section))throw new Error(`Install or resolve the paid armor already in stock for the ${sidecar?"sidecar":"vehicle body"} before changing its armor type.`);
  if(items.some(item=>plasticAccessory(item,sidecar)))throw new Error(`Wheelguards and spoilers or airdams with plastic armor share the ${sidecar?"sidecar's":"vehicle's"} armor type; salvage them before changing it, and fit ones of the new type afterwards.`);
  const facings=FACINGS.filter(facing=>(armor?.[facing]?.max??0)>0).map(facing=>({facing,points:armor[facing].max,value:Math.min(armor[facing].value??0,armor[facing].max)}));
  const quoteDesign={...design,[typeKey(section)]:to};
  const quotes=facings.map(({facing,points})=>sidecar
    ?sidecarArmorPurchaseQuote({design:quoteDesign,facing,layer:"plastic",points,currentArmor:0,originalSidecarArmor:original})
    :armorPurchaseQuote({design:quoteDesign,facing,layer:"plastic",points,currentArmor:0,originalArmor:original}));
  const sum=key=>roundCurrency(quotes.reduce((total,quote)=>total+quote[key],0));
  return {section,from,to,facings,quotes,points:facings.reduce((total,entry)=>total+entry.points,0),base:sum("base"),surcharge:sum("surcharge"),total:sum("total"),storedUnit:plasticUnit(design,section,from)};
}

// The parts-inventory entry for one facing's removed points: its old type, its points and its damage (current
// points over full points), priced at the old type's per-point price so a sale (issue #236) pays a quarter of it.
export function storedArmorEntry({design,section,facing,armorType,points,value,unit,inventoryId}) {
  const sidecar=section==="sidecar";
  return {
    inventoryId,
    name:`Stored ${armorType} armor (${sidecar?"sidecar ":""}${facing}, ${points} points)`,
    type:"component",
    storedArmor:{section,facing,armorType,points,body:design.body,...(sidecar?{frame:design.sidecar}:{})},
    system:{kind:STORED_ARMOR_KIND,location:"cargo",cost:roundCurrency(unit.cost*points),weight:roundCurrency(unit.weight*points),spaces:0,durability:{value,max:points}}
  };
}

// Whether a paid stock entry belongs to an unfinished type change.
export const refitStock=entry=>typeof entry?.refit==="string"&&entry.refit!=="";
