// SPDX-License-Identifier: GPL-3.0-only
// Repairing a vehicle's facing armor (issue #275; Classic 2014 pp. 41, 48, 49 and 52, in our words):
// - "Reweld or patch armor" is a Medium job, and each successful roll restores 3 points (p. 41). Patching is plastic,
//   rewelding is metal; each layer is its own job, as for wheelguards.
// - A repaired point costs $50 times the armor's cost modifier, and a third comes off when the vehicle's own mechanic
//   does the work (p. 52). Plastic uses its repair multiplier (p. 48); metal uses the metal repair multiplier and its
//   section's finish (module/rules/metal-finish.mjs, #246).
// - Metal armor loses points as it takes damage (p. 49): current points (`metal`) drop, installed points (`metalMax`)
//   stay. A repair restores current points up to the installed points, and never past what the armor record shows was
//   built or bought (installedArmor, #256). A vehicle with no armor record yet can't show that for its metal, so its
//   metal repair is refused with a reason.
// Targets: "armor:<facing>" (body plastic, as before), "armor:<facing>:metal", "sidecar:<facing>" and
// "sidecar:<facing>:metal". Pure: the vehicle's system data is passed in.
import {choice} from "./validation.mjs";
import {ARMOR_REPAIR_MULTIPLIERS} from "./maintenance.mjs";
import {metalRepairMultiplier,sectionMetalFinish} from "./metal-finish.mjs";
import {ARMOR_EXCEEDS_RECORD} from "./record-locks.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeArmorRepairMultiplier} from "./deluxe/construction-light.mjs";

import {BASE_FACINGS as FACINGS,bodyFacings,facingLabel,isLongBody,isTruckBody} from "./armor-locations.mjs";
import {isFlatbedTrailer} from "./car-trailers.mjs";
import {isSemiFlatbed} from "./big-rigs.mjs";
export const METAL_RECORD_MISSING="This vehicle has no record yet of the armor it was built with and bought, so its metal armor can't be repaired.";
export const METAL_RECORD_REMEDY="Rebuild it or start an encounter to take the record, then try again.";
// A refusal with the step that clears it: the readiness explanation shows it as its remedy, and the service adds it
// to its message (performService).
const withRemedy=(reason,remedy)=>Object.assign(new Error(reason),{remedy});

export const isFacingArmorTarget=target=>typeof target==="string"&&(target.startsWith("armor:")||target.startsWith("sidecar:")||target.startsWith("bedBox:"));

// The facing armor a target names, checked for repair: {section, facing, layer, resource:{value,max}, multiplier,
// label, path}. Throws a refusal the player can act on.
export function facingArmorRepair(system,target,{ruleset=CLASSIC_RULESET}={}) {
  const deluxe=isDeluxeRuleset(ruleset);
  const parts=String(target).split(":");
  if(!isFacingArmorTarget(target)||parts.length<2||parts.length>3)throw new Error("Choose an armor facing.");
  const section=parts[0]==="sidecar"?"sidecar":parts[0]==="bedBox"?"bedBox":"body";
  const design=system?.design??{},long=section==="body"&&(isTruckBody(design.body)?"truck":isLongBody(design.body));
  // A long body's ten places or truck's twelve (Compendium 1990 pp. 61-63); a sidecar, armored box and every other body have six.
  const facing=choice(parts[1],section==="body"?bodyFacings(design.body):FACINGS,"armor facing");
  const layer=parts[2]===undefined?"plastic":choice(parts[2],["metal"],"armor layer");
  if(deluxe&&layer==="metal")throw new Error("Metal armor is not available in Original (Deluxe 1985).");
  if(section==="sidecar") {
    if(!design.sidecar)throw new Error("This vehicle has no sidecar.");
    if(deluxe&&facing==="top")throw new Error("Sidecars have five armor facings only and cannot carry top armor.");
    if(system?.sidecar?.attached===false)throw new Error("The sidecar is detached; repair its armor once it is attached again.");
  }
  const hasBox=Boolean(design.bedBox)&&((isTruckBody(design.body)&&design.bed==="open")||isFlatbedTrailer(design.body)||isSemiFlatbed(design.body));
  if(section==="bedBox"&&!hasBox)throw new Error(isFlatbedTrailer(design.body)||isSemiFlatbed(design.body)?"This flatbed trailer has no armored box.":"This vehicle has no open-bed armored box.");
  const field=section==="sidecar"?"sidecarArmor":section==="bedBox"?"bedBoxArmor":"armor";
  const armor=system?.[field]?.[facing]??{};
  const metal=layer==="metal";
  const value=Number(metal?armor.metal:armor.value)||0,max=Number(metal?armor.metalMax:armor.max)||0;
  const where=`${section==="sidecar"?"sidecar ":section==="bedBox"?"armored box ":""}${facingLabel(facing,long)}`;
  if(max<=0)throw new Error(`The ${where} facing has no ${layer} armor to repair.`);
  // The record bounds what a repair may restore.
  const record=system?.installedArmor;
  if(metal&&!record?.recorded)throw withRemedy(METAL_RECORD_MISSING,METAL_RECORD_REMEDY);
  if(record?.recorded&&max>(Number(record[section]?.[facing]?.[layer])||0))throw new Error(ARMOR_EXCEEDS_RECORD);
  const materialSection=section==="sidecar"?"sidecar":"body";
  const plasticType=materialSection==="sidecar"?(design.sidecarArmorType??"plastic"):(design.armorType??"plastic");
  const multiplier=metal?metalRepairMultiplier(sectionMetalFinish(design,materialSection)):deluxe?deluxeArmorRepairMultiplier(plasticType):ARMOR_REPAIR_MULTIPLIERS[plasticType];
  if(!multiplier)throw new Error("This armor type has no repair price.");
  return {section,facing,layer,resource:{value,max},multiplier,label:`${where}${metal?" metal":""} armor`,path:`system.${field}.${facing}.${metal?"metal":"value"}`};
}

// The facing armor the sheet offers for repair, beyond body plastic (listed for every facing, as before): body metal
// where metal is installed, an attached sidecar's plastic and metal where each is installed, and an open-bed armored
// box's plastic and metal where each is installed. Each value is a target facingArmorRepair accepts.
export function repairableArmorTargets(system) {
  const design=system?.design??{},places=bodyFacings(design.body),long=isTruckBody(design.body)?"truck":isLongBody(design.body);
  const body=places.filter(side=>(Number(system?.armor?.[side]?.metalMax)||0)>0).map(side=>({value:`armor:${side}:metal`,label:`${facingLabel(side,long)} metal armor`}));
  const layers=[["plastic","max",""],["metal","metalMax",":metal"]];
  const bedBox=((isTruckBody(design.body)&&design.bed==="open")||isFlatbedTrailer(design.body)||isSemiFlatbed(design.body))&&design.bedBox
    ?FACINGS.flatMap(side=>layers.filter(([,key])=>(Number(system.bedBoxArmor?.[side]?.[key])||0)>0).map(([layer,,suffix])=>({value:`bedBox:${side}${suffix}`,label:`armored box ${side} ${layer==="metal"?"metal ":""}armor`})))
    :[];
  if(!design.sidecar||system?.sidecar?.attached===false)return [...body,...bedBox];
  return [...body,...bedBox,...FACINGS.flatMap(side=>layers.filter(([,key])=>(Number(system.sidecarArmor?.[side]?.[key])||0)>0).map(([layer,,suffix])=>({value:`sidecar:${side}${suffix}`,label:`sidecar ${side} ${layer==="metal"?"metal ":""}armor`})))];
}
