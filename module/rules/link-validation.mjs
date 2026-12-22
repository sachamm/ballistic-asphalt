// SPDX-License-Identifier: GPL-3.0-only
import {DROPPED_KINDS,LINK_KINDS,linkedWeapons,weaponType} from "./equipment.mjs";
import {inspectEquipmentLink} from "./linked-deployments.mjs";

const identity=item=>item.id??item._id;

// Design-time view of one saved link, read from the supplied items only.
// Classic p. 33 lets the firer choose which direct-fire type a link aims, so
// every distinct type is checked as a possible aimed choice: an ordinary link
// whose identical weapons sit in different locations needs a smart link
// (pp. 33, 58), and a trike may still aim side and front weapons into its
// common front arc (p. 54). Damage and ammunition are encounter state and are
// left to the fire-time checks.
// A mixed link (p. 57) is checked the same way for its weapons; its
// mechanisms are planned when it is fired.
export function linkDesignReport(items,linkId,{trike=false}={}) {
  let group;
  try{group=inspectEquipmentLink(items,linkId,{validateWeapons:false});}
  catch(error){return {mode:"invalid",usable:false,issue:error.message,aimOptions:[]};}
  if(group.mode==="deployment")return {mode:"deployment",usable:true,issue:"",aimOptions:[],mechanisms:group.mechanisms};
  const mixed=group.mode==="mixed";
  const byType=new Map();
  for(const weapon of group.weapons)if(!DROPPED_KINDS.includes(weapon.system.kind))byType.set(weaponType(weapon.system),[...(byType.get(weaponType(weapon.system))??[]),weapon]);
  const choices=byType.size?[...byType.values()]:[[]];
  const aimOptions=choices.map(weapons=>{
    const weaponId=weapons.length?identity(weapons[0]):"",typeWeaponIds=weapons.map(identity);
    try{const result=linkedWeapons(items,linkId,{trike,aimedWeaponId:weaponId||undefined,withMechanisms:mixed});return {weaponId,typeWeaponIds,valid:true,issue:"",trikeFront:result.trikeFront};}
    catch(error){return {weaponId,typeWeaponIds,valid:false,issue:error.message,trikeFront:false};}
  });
  const usable=aimOptions.some(option=>option.valid);
  return {mode:group.mode,usable,issue:usable?"":aimOptions[0].issue,aimOptions,...(mixed?{weaponIds:group.weapons.map(identity),mechanismIds:group.mechanisms.map(identity),mechanisms:group.mechanisms}:{})};
}

// True only for a well-formed graph that mixes weapons and mechanisms; other
// malformed graphs keep the caller's existing, more specific refusal.
// A structural error is left to the weapon checks, which report it as for any
// link; a link refused because of its mechanisms keeps that specific refusal.
export function isMixedLink(items,linkId) {
  try{return inspectEquipmentLink(items,linkId,{validateWeapons:false}).mode==="mixed";}
  catch(error){if(error?.linkClassification)throw error;return false;}
}

// Links that contain linkId through any chain of saved memberships.
export function linkAncestors(items,linkId) {
  const links=items.filter(item=>item.type==="component"&&LINK_KINDS.includes(item.system.kind)&&Array.isArray(item.system.linkMembers));
  const found=new Set(),queue=[linkId];
  while(queue.length) {
    const child=queue.shift();
    for(const parent of links) {
      const id=identity(parent);
      if(id===linkId||found.has(id)||!parent.system.linkMembers.includes(child))continue;
      found.add(id);queue.push(id);
    }
  }
  return [...found];
}

// Whether the link activates as saved: a fire request without an explicit aimed
// choice uses the link's saved aimed weapon, so that saved choice must pass.
export function linkActivatesAsSaved(items,linkId,{trike=false}={}) {
  try{inspectEquipmentLink(items,linkId,{trike});return {ok:true,issue:""};}
  catch(error){return {ok:false,issue:error.message};}
}

// The aimed weapon to save when the request names none: a nonempty saved choice
// while its type still passes, otherwise the first passing type ("" for an
// all-dropped link). Undefined when none passes, leaving the caller's ordinary
// refusal in place. Aimed validity is per type, so the type's report decides.
export function defaultLinkAim(items,linkId,{trike=false}={}) {
  const saved=items.find(item=>identity(item)===linkId)?.system.linkAimedWeapon;
  const report=linkDesignReport(items,linkId,{trike});
  if(!["weapons","mixed"].includes(report.mode)||!report.usable)return undefined;
  const valid=report.aimOptions.filter(option=>option.valid);
  if(typeof saved==="string"&&saved&&valid.some(option=>option.typeWeaponIds.includes(saved)))return saved;
  return valid[0].weaponId;
}

// Saving one link's members can silently invalidate the links that contain it.
// Report each containing link that activated as saved before and does not
// afterwards, including when only its saved aimed choice stops passing. Links
// that already failed are left for their own reconfiguration.
export function brokenAncestorLinks(before,after,linkId,options={}) {
  return linkAncestors(after,linkId).flatMap(id=>{
    if(!linkActivatesAsSaved(before,id,options).ok)return [];
    const result=linkActivatesAsSaved(after,id,options);
    return result.ok?[]:[{id,issue:result.issue}];
  });
}
