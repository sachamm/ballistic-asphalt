// SPDX-License-Identifier: GPL-3.0-only
import {DROPPED_KINDS,LINK_KINDS,linkedWeapons,weaponType} from "./equipment.mjs";
import {MIXED_LINK_MESSAGE,inspectEquipmentLink} from "./linked-deployments.mjs";

const identity=item=>item.id??item._id;

// Design-time view of one saved link, read from the supplied items only.
// Classic p. 33 lets the firer choose which direct-fire type a link aims, so
// every distinct type is checked as a possible aimed choice: an ordinary link
// whose identical weapons sit in different locations needs a smart link
// (pp. 33, 58), and a trike may still aim side and front weapons into its
// common front arc (p. 54). Damage and ammunition are encounter state and are
// left to the fire-time checks.
export function linkDesignReport(items,linkId,{trike=false}={}) {
  let group;
  try{group=inspectEquipmentLink(items,linkId,{validateWeapons:false,allowMixed:true});}
  catch(error){return {mode:"invalid",usable:false,issue:error.message,aimOptions:[]};}
  if(group.mode==="mixed")return {mode:"mixed",usable:false,issue:MIXED_LINK_MESSAGE,aimOptions:[],weaponIds:group.weapons.map(identity),mechanismIds:group.mechanisms.map(identity)};
  if(group.mode==="deployment")return {mode:"deployment",usable:true,issue:"",aimOptions:[]};
  const byType=new Map();
  for(const weapon of group.weapons)if(!DROPPED_KINDS.includes(weapon.system.kind)&&!byType.has(weaponType(weapon.system)))byType.set(weaponType(weapon.system),weapon);
  const choices=byType.size?[...byType.values()]:[null];
  const aimOptions=choices.map(weapon=>{
    const weaponId=weapon?identity(weapon):"";
    try{const result=linkedWeapons(items,linkId,{trike,aimedWeaponId:weaponId||undefined});return {weaponId,valid:true,issue:"",trikeFront:result.trikeFront};}
    catch(error){return {weaponId,valid:false,issue:error.message,trikeFront:false};}
  });
  const usable=aimOptions.some(option=>option.valid);
  return {mode:"weapons",usable,issue:usable?"":aimOptions[0].issue,aimOptions};
}

// True only for a well-formed graph that mixes weapons and mechanisms; other
// malformed graphs keep the caller's existing, more specific refusal.
export function isMixedLink(items,linkId) {
  try{return inspectEquipmentLink(items,linkId,{validateWeapons:false,allowMixed:true}).mode==="mixed";}
  catch{return false;}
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

// Saving one link's members can silently invalidate the links that contain it.
// Report each containing link that was usable before and is not afterwards;
// links that were already unusable are left for their own reconfiguration.
export function brokenAncestorLinks(before,after,linkId,options={}) {
  return linkAncestors(after,linkId).flatMap(id=>{
    if(!linkDesignReport(before,id,options).usable)return [];
    const report=linkDesignReport(after,id,options);
    return report.usable?[]:[{id,issue:report.issue}];
  });
}
