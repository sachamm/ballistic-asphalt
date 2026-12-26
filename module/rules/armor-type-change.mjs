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
import {bodyFacings} from "./armor-locations.mjs";
import {SIDECAR_FRAMES} from "./cycles-trikes.mjs";
import {armorPurchaseQuote,sidecarArmorPurchaseQuote} from "./purchases.mjs";
import {choice} from "./validation.mjs";
import {METAL_FINISHES,metalFactors,sectionMetalFinish} from "./metal-finish.mjs";

const roundCurrency=value=>Math.round(value*100)/100;
export const ARMOR_SECTIONS=["body","sidecar"];
export const STORED_ARMOR_KIND="storedArmor";
export const ARMOR_TYPE_LOCKED="A built vehicle's armor type changes only through a paid armor type change; set the design's armor type back to the installed one.";
export const METAL_FINISH_LOCKED="A built vehicle's metal armor finish changes only through a paid metal finish change; set the design's metal finish back to the installed one.";

const typeKey=section=>section==="sidecar"?"sidecarArmorType":"armorType";
export const finishKey=section=>section==="sidecar"?"sidecarMetalFinish":"metalFinish";
// The design field and the built-type record key a change of this layer of this section rewrites.
export const changeKeys=(section,layer)=>layer==="metal"?{design:finishKey(section),record:section==="sidecar"?"sidecarMetal":"bodyMetal"}:{design:typeKey(section),record:section};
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

// Per-point price and weight of metal with this finish on this section.
export function metalUnit(design,section,finish) {
  const [costFactor,weightFactor]=metalFactors(finish),{cost,weight}=plasticUnit(design,section,"plastic");
  return {cost:roundCurrency(cost*costFactor),weight:roundCurrency(weight*weightFactor)};
}

// Accessories whose armor is the vehicle's plastic type and which have their own points: plastic wheelguard armor
// and plastic aerodynamic parts, on the section being changed. The change is refused while they are fitted (p. 49:
// they must match). An armored hub (Compendium 1990 p. 85) matches the armor type in the same way.
// Metal wheelguard armor and metal aerodynamic parts share the body's metal finish (a sidecar has neither).
const metalAccessory=(item,sidecar)=>item?.system?.location!=="cargo"&&Boolean(item.system.onSidecar)===sidecar&&((item.system.kind==="wheelguard"&&(item.system.guardMetal?.max??0)>0)||(["spoiler","airdam"].includes(item.system.kind)&&Boolean(item.system.aeroMetal)));
const plasticAccessory=(item,sidecar)=>item?.system?.location!=="cargo"&&Boolean(item.system.onSidecar)===sidecar&&((item.system.kind==="wheelguard"&&!item.system.guardFake&&(item.system.guardArmor?.max??0)>0)||(["spoiler","airdam"].includes(item.system.kind)&&!item.system.aeroMetal));

// The whole-layer change: what is replaced, what it costs, and what is stored. `armor` is the section's armor
// record; `stock` the vehicle's paid armor stock; `original` the section's recorded original armor plan.
// `layer` "metal" changes the section's metal finish instead (slice B; Sacha, 2026-12-23): every metal point is
// replaced by metal of the new finish, on the same path. `armorType` is then the new finish.
export function armorTypeChangePlan({design,section="body",layer="plastic",armorType,armor={},items=[],stock=[],original=null}) {
  section=choice(section||"body",ARMOR_SECTIONS,"armor section");
  layer=choice(layer||"plastic",["plastic","metal"],"armor layer");
  const sidecar=section==="sidecar",metal=layer==="metal",whose=sidecar?"sidecar's":"vehicle's";
  if(sidecar&&!design?.sidecar)throw new Error("This vehicle has no sidecar.");
  const from=metal?sectionMetalFinish(design,section):sectionArmorType(design,section);
  const to=choice(armorType,Object.keys(metal?METAL_FINISHES:ARMOR),metal?"metal finish":"armor type");
  if(to===from)throw new Error(metal?`The ${whose} metal armor already has a ${to} finish.`:`The ${whose} plastic armor is already ${to}.`);
  if(stock.some(entry=>(entry?.section??"body")===section))throw new Error(`Install or resolve the paid armor already in stock for the ${sidecar?"sidecar":"vehicle body"} before changing its ${metal?"metal finish":"armor type"}.`);
  if(metal&&items.some(item=>metalAccessory(item,sidecar)))throw new Error(`Wheel guards and spoilers or air dams with metal armor share the ${whose} metal finish; salvage them before changing it, and fit ones of the new finish afterwards.`);
  if(!metal&&!sidecar&&items.some(item=>item?.system?.kind==="wheelHub"&&!item.system.guardFake&&item.system.location!=="cargo"))throw new Error("Armored hubs share the vehicle's armor type; the GM removes them on the vehicle sheet before the change, and fits hubs of the new type afterwards.");
  if(!metal&&items.some(item=>plasticAccessory(item,sidecar)))throw new Error(`Wheel guards and spoilers or air dams with plastic armor share the ${whose} armor type; salvage them before changing it, and fit ones of the new type afterwards.`);
  const [maxKey,valueKey]=metal?["metalMax","metal"]:["max","value"];
  const facings=(sidecar?FACINGS:bodyFacings(design?.body)).filter(facing=>(armor?.[facing]?.[maxKey]??0)>0).map(facing=>({facing,points:armor[facing][maxKey],value:Math.min(armor[facing][valueKey]??0,armor[facing][maxKey])}));
  const quoteDesign={...design,[changeKeys(section,layer).design]:to};
  // A plan recorded before finishes existed had the current finish (pre-review).
  if(metal&&original&&!original.metalFinish)original={...original,metalFinish:from};
  const quotes=facings.map(({facing,points})=>sidecar
    ?sidecarArmorPurchaseQuote({design:quoteDesign,facing,layer,points,currentArmor:0,originalSidecarArmor:original})
    :armorPurchaseQuote({design:quoteDesign,facing,layer,points,currentArmor:0,originalArmor:original}));
  const sum=key=>roundCurrency(quotes.reduce((total,quote)=>total+quote[key],0));
  return {section,layer,from,to,facings,quotes,points:facings.reduce((total,entry)=>total+entry.points,0),base:sum("base"),surcharge:sum("surcharge"),total:sum("total"),storedUnit:metal?metalUnit(design,section,from):plasticUnit(design,section,from)};
}

// The parts-inventory entry for one facing's removed points: its old type, its points and its damage (current
// points over full points), priced at the old type's per-point price so a sale (issue #236) pays a quarter of it.
// Stored metal (layer "metal") is named by its finish, `armorType` being that finish.
export function storedArmorEntry({design,section,layer="plastic",facing,armorType,points,value,unit,inventoryId}) {
  const sidecar=section==="sidecar",metal=layer==="metal";
  return {
    inventoryId,
    name:`Stored ${metal?`${armorType} metal`:armorType} armor (${sidecar?"sidecar ":""}${facing}, ${points} point${points===1?"":"s"})`,
    type:"component",
    storedArmor:{section,facing,...(metal?{layer,armorType:"metal",metalFinish:armorType}:{armorType}),points,body:design.body,...(sidecar?{frame:design.sidecar}:{})},
    system:{kind:STORED_ARMOR_KIND,location:"cargo",cost:roundCurrency(unit.cost*points),weight:roundCurrency(unit.weight*points),spaces:0,durability:{value,max:points}}
  };
}

// Whether a paid stock entry belongs to an unfinished type change.
export const refitStock=entry=>typeof entry?.refit==="string"&&entry.refit!=="";
