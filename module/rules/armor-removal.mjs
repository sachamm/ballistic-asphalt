// SPDX-License-Identifier: GPL-3.0-only
// Taking armor points off a built vehicle into the parts inventory, and putting stored armor back on (issue #23;
// Sacha, 2026-12-24: armor changes after the build phase; points come off into inventory with their damage, as
// issue #236 stores removed parts, and sell at a quarter of their price scaled by the damage).
//
// Classic p. 41, in our words: salvage takes the repair roll for the part, installing takes the same roll, and armor
// is worked three points per successful roll; patching armor is a Medium job. So both directions here are Medium,
// up to three points per roll. Pure helpers only.
import {FACINGS,originalConstruction} from "./construction.mjs";
import {isTruckCab} from "./oversized.mjs";
import {isFlatbedTrailer} from "./car-trailers.mjs";
import {isSemiFlatbed} from "./big-rigs.mjs";
import {bodyFacings} from "./armor-locations.mjs";
import {installationProcedure} from "./purchases.mjs";
import {choice,finite} from "./validation.mjs";
import {STORED_ARMOR_KIND,builtArmorTypes,metalUnit,plasticUnit,sectionArmorType,storedArmorEntry} from "./armor-type-change.mjs";
import {assertArmorWithinRecord} from "./record-locks.mjs";
import {sectionMetalFinish} from "./metal-finish.mjs";

const roundCurrency=value=>Math.round(value*100)/100;
const FIELDS={body:"armor",sidecar:"sidecarArmor",bedBox:"bedBoxArmor"};
const LAYERS={plastic:["value","max"],metal:["metal","metalMax"]};
export const armorBatch=()=>installationProcedure({category:"armor"}).batchSize;

// A built vehicle's armor is read from its design only while the design is the one built: its body and sidecar frame
// (the construction record), its armor types and metal finishes (the armor type record), and armor within its record.
// Otherwise an edited design would price or match the points as something they are not.
export function assertBuiltArmor(system) {
  if(!system?.initialized)return;
  originalConstruction(system.design,system.originalConstruction,true);
  builtArmorTypes(system.design,system.armorTypes);
  assertArmorWithinRecord(system);
}
const facingsOf=(design,section)=>section==="body"&&String(design?.body??"").startsWith("cycle")?["front","rear"]:section==="body"?bodyFacings(design?.body):FACINGS;
function assertSection(system,section) {
  if(section==="sidecar"&&(!system.design?.sidecar||system.sidecar?.attached===false))throw new Error("This vehicle has no attached sidecar.");
  const hasBox=Boolean(system.design?.bedBox)&&((isTruckCab(system.design?.body)&&system.design?.bed==="open")||isFlatbedTrailer(system.design?.body)||isSemiFlatbed(system.design?.body));
  if(section==="bedBox"&&!hasBox)throw new Error(isFlatbedTrailer(system.design?.body)||isSemiFlatbed(system.design?.body)?"This flatbed trailer has no armored box.":"This vehicle has no open-bed armored box.");
}

// One removal roll's work: up to three of the requested points off one facing's layer. Only whole points can be taken
// off: a destroyed point is armor that is already gone, so the intact points come off first and the facing keeps its
// damage, until the points taken exceed the intact ones (those holes are simply no longer counted as armor). The
// entry stores the points taken with the intact ones as its durability, at the layer's per-point price.
export function armorRemovalPlan({system,section="body",facing,layer="plastic",points,inventoryId}) {
  section=choice(section||"body",["body","sidecar","bedBox"],"armor section");
  layer=choice(layer||"plastic",["plastic","metal"],"armor layer");
  assertSection(system,section);
  facing=choice(facing,facingsOf(system.design,section),"armor facing");
  const requested=finite(Number(points),"Armor points to take off",{min:1,max:100,integer:true});
  const [valueKey,maxKey]=LAYERS[layer],cell=system[FIELDS[section]]?.[facing]??{};
  const max=Math.max(0,Math.floor(cell[maxKey]??0)),value=Math.max(0,Math.min(max,Math.floor(cell[valueKey]??0)));
  if(!max)throw new Error(`The ${section==="sidecar"?"sidecar's ":section==="bedBox"?"armored box's ":""}${facing} has no ${layer} armor to take off.`);
  const taken=Math.min(requested,max,armorBatch()),intact=Math.min(taken,value);
  const materialSection=section==="sidecar"?"sidecar":"body";
  const armorType=layer==="metal"?sectionMetalFinish(system.design,materialSection):sectionArmorType(system.design,materialSection);
  const unit=layer==="metal"?metalUnit(system.design,section,armorType,facing):plasticUnit(system.design,section,armorType,facing);
  const entry=storedArmorEntry({design:system.design,section,layer,facing,armorType,points:taken,value:intact,unit,inventoryId});
  return {section,facing,layer,field:FIELDS[section],valueKey,maxKey,requested,taken,intact,max:max-taken,value:value-intact,entry};
}

// Whether stored armor goes back on this vehicle as it is now, and where. It must be the section's current armor:
// the same plastic type, or metal of the same finish (p. 49: one type per layer). It also needs the same body, or the
// same sidecar frame, because a point's price and weight follow the body or frame it was made for.
export function storedArmorFit(entry,system) {
  const stored=entry?.storedArmor;
  if(entry?.system?.kind!==STORED_ARMOR_KIND||!stored)throw new Error("Choose stored armor.");
  const section=choice(stored.section??"body",["body","sidecar","bedBox"],"armor section"),layer=stored.layer==="metal"?"metal":"plastic";
  assertSection(system,section);
  const design=system.design??{};
  // An entry from before stored armor recorded its body or frame can't be matched to a vehicle; it can still be sold.
  if(!(section==="sidecar"?stored.frame:stored.body))throw new Error(`${entry.name} doesn't record the ${section==="sidecar"?"sidecar frame":"body"} it was made for, so it can't be matched to a vehicle; it can still be sold or transferred.`);
  if(section==="sidecar"?stored.frame!==design.sidecar:stored.body!==design.body)throw new Error(`${entry.name} was made for ${section==="sidecar"?`a ${stored.frame} sidecar`:`a ${stored.body} body`} and fits only the same ${section==="sidecar"?"sidecar frame":"body"}.`);
  const facing=choice(stored.facing,facingsOf(design,section),"armor facing");
  const materialSection=section==="sidecar"?"sidecar":"body";
  if(layer==="metal") {
    const finish=sectionMetalFinish(design,materialSection);
    if((stored.metalFinish??"plain")!==finish)throw new Error(`${entry.name} has a ${stored.metalFinish??"plain"} finish; this ${section==="sidecar"?"sidecar's":"vehicle's"} metal is ${finish}, and a section's metal has one finish.`);
  } else if(stored.armorType!==sectionArmorType(design,materialSection))throw new Error(`${entry.name} is ${stored.armorType} armor; this ${section==="sidecar"?"sidecar's":"vehicle's"} armor is ${sectionArmorType(design,materialSection)}, and a section's armor is one type. A different type goes on only through an armor type change.`);
  const points=finite(stored.points,"Stored armor points",{min:1,integer:true});
  const intact=Math.max(0,Math.min(points,Math.floor(entry.system.durability?.value??0)));
  const [valueKey,maxKey]=LAYERS[layer];
  return {section,facing,layer,field:FIELDS[section],valueKey,maxKey,points,intact};
}

// One installation roll's work from stored armor: up to three points, intact ones first, so the vehicle takes on the
// stored damage last. Returns the points put on and the entry left in the inventory (null once it is all on).
export function storedArmorInstall(entry,fit) {
  const applied=Math.min(fit.points,armorBatch()),intactApplied=Math.min(applied,fit.intact),left=fit.points-applied;
  if(!left)return {applied,intactApplied,remaining:null};
  const share=left/fit.points,stored=entry.storedArmor;
  const remaining={...structuredClone(entry),
    name:entry.name.replace(/\d+ points?\)$/,`${left} point${left===1?"":"s"})`),
    storedArmor:{...structuredClone(stored),points:left},
    system:{...structuredClone(entry.system),cost:roundCurrency(entry.system.cost*share),weight:roundCurrency(entry.system.weight*share),durability:{value:fit.intact-intactApplied,max:left}}};
  return {applied,intactApplied,remaining};
}
