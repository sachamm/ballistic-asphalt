// SPDX-License-Identifier: GPL-3.0-only
// Taking a sidecar off a cycle in a campaign (issue #23; Sacha, 2026-12-23): an Easy job, under the rule that an
// unlisted part installs (and comes off) at its salvage difficulty. The sidecar goes into the cycle's parts
// inventory as one entry with its frame, suspension, side, armor material, armor (with its damage) and the parts
// mounted on it (#234), so it can be refitted later with an Easy roll, to this cycle or another after a transfer.
// Pure helpers only.
import {sidecarName,elevationCost} from "./sidecar-turrets.mjs";
import {SIDECAR_FRAMES,SIDECAR_SUSPENSIONS} from "./cycles-trikes.mjs";
import {LINK_KINDS} from "./equipment.mjs";
import {tireUnitProfile} from "./purchases.mjs";
import {choice} from "./validation.mjs";
import {metalFactors,metalFinish} from "./metal-finish.mjs";
import {ARMOR} from "./construction.mjs";

const FACINGS=["front","rear","left","right","top","underbody"];
// The refusal for anything done to a stored sidecar whose removal is not finished.
export const REMOVAL_PENDING=entry=>`${entry?.name||"This sidecar"} is still coming off its cycle; run Remove sidecar on that cycle again to finish first.`;
const roundCurrency=value=>Math.round(value*100)/100;
const plain=item=>item?.toObject?.()??item;

// The parts that come off with the sidecar: everything mounted on it, and the jettison joining that holds it on
// (construction allows one only with an attached sidecar).
export function sidecarParts(items) {
  return items.filter(item=>isSidecarPart(plain(item).system));
}
const isSidecarPart=data=>Boolean(data?.onSidecar)||(data?.kind==="jettisonJoining"&&data.location!=="cargo");

// Why the sidecar cannot come off now, or null.
export function sidecarRemovalRefusal(system,items) {
  if(!String(system?.design?.body??"").startsWith("cycle"))return "Only a cycle has a sidecar to remove.";
  if(!system.design.sidecar)return "This cycle has no sidecar.";
  if(system.sidecar?.attached===false)return "The sidecar is detached; it can be taken off once it is attached again.";
  if(system.sidecar?.passengerId)return "Move the sidecar passenger out before taking the sidecar off.";
  const parts=new Set(sidecarParts(items).map(item=>plain(item)._id));
  if((system.service?.replacements??[]).some(replacement=>parts.has(replacement.itemId)))return "Finish the pending replacement installation on the sidecar first.";
  if((system.service?.armorStock??[]).some(stock=>stock?.section==="sidecar"))return "Install or resolve the paid sidecar armor stock first.";
  if((system.service?.salvaged??[]).some(entry=>entry?.installing&&isSidecarPart(entry.system)))return "Finish the saved installation of a part on the sidecar first.";
  // Magazine hardware is bought for one weapon; a sidecar weapon's id changes when it comes off.
  if((system.service?.salvaged??[]).some(entry=>entry?.system?.weaponId&&parts.has(entry.system.weaponId)))return "Install or remove the magazine hardware bought for a sidecar weapon first.";
  return null;
}

// The inventory entry for the sidecar taken off: no DP rating of its own (its armor and parts carry their damage),
// listed at the frame's price with its suspension and wheel, as construction and the frame purchase price it.
export function storedSidecarEntry({design,sidecarArmor,parts,inventoryId}) {
  const frame=choice(design.sidecar,Object.keys(SIDECAR_FRAMES),"sidecar frame");
  const suspension=choice(design.sidecarSuspension||"light",Object.keys(SIDECAR_SUSPENSIONS),"sidecar suspension");
  const side=choice(design.sidecarSide||"right",["left","right"],"sidecar side");
  const wheel=tireUnitProfile(design,{}),spec=SIDECAR_FRAMES[frame];
  const armor=Object.fromEntries(FACINGS.map(face=>{const facing=sidecarArmor?.[face]??{};return [face,{value:facing.value??0,max:facing.max??0,metal:facing.metal??0,metalMax:facing.metalMax??0}];}));
  const mountedParts=parts.map(item=>{
    const data=structuredClone(plain(item));for(const key of ["_id","id","_stats","folder","sort"])delete data[key];
    // Links are rebuilt by the GM after a refit: their members' ids change.
    if(LINK_KINDS.includes(data.system?.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});
    return data;
  });
  const label=`${sidecarName(frame)}, ${suspension} suspension, ${side} side`;
  return {inventoryId,name:`Sidecar (${label})`,type:"component",system:{kind:"sidecarFrame",location:"equipment",sidecarFrame:frame,sidecarSuspension:suspension,sidecarSide:side,sidecarArmorType:design.sidecarArmorType||"plastic",sidecarMetalFinish:metalFinish(design.sidecarMetalFinish),weight:spec.weight+wheel.weight,cost:roundCurrency(elevationCost(spec)+spec.cost*(1+SIDECAR_SUSPENSIONS[suspension].costFactor)+wheel.cost),spaces:0,durability:{value:0,max:0},sidecarArmor:armor,mountedParts}};
}

// Whether a stored sidecar carries anything beyond its bare frame.
export function sidecarCarries(entry) {
  const data=entry?.system??{};
  return (data.mountedParts?.length??0)>0||FACINGS.some(face=>(data.sidecarArmor?.[face]?.max??0)>0||(data.sidecarArmor?.[face]?.metalMax??0)>0);
}

// The armor on a stored sidecar, one row per facing and layer that has points: its full points, its current points
// and its list price (full points at the sidecar's per-point price, as the sidecar armor purchase prices them, without
// the retrofit charge).
export function storedSidecarArmor(entry) {
  const data=entry.system,frame=choice(data.sidecarFrame,Object.keys(SIDECAR_FRAMES),"sidecar frame");
  const plastic=choice(data.sidecarArmorType||"plastic",Object.keys(ARMOR),"sidecar armor type"),{armorCost}=SIDECAR_FRAMES[frame];
  const unit={plastic:armorCost*ARMOR[plastic][0],metal:armorCost*metalFactors(data.sidecarMetalFinish)[0]};
  return FACINGS.flatMap(facing=>[["plastic","max","value"],["metal","metalMax","metal"]].map(([layer,maxKey,valueKey])=>{
    const max=Number(data.sidecarArmor?.[facing]?.[maxKey]??0),current=Number(data.sidecarArmor?.[facing]?.[valueKey]??0),value=Math.min(Math.max(Number.isFinite(current)?current:0,0),max);
    return {facing,layer,armorType:layer==="metal"?"metal":plastic,max,value,listPrice:roundCurrency(max*unit[layer])};
  }).filter(row=>Number.isFinite(row.max)&&row.max>0));
}

// Ids for a refitted sidecar's parts, derived from its installation's saved item id so a rerun finds the ones it made.
export function refitPartIds(itemId,count) {
  return Array.from({length:count},(_,index)=>`${itemId.slice(0,14)}${index.toString(36).padStart(2,"0")}`);
}
