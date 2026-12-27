// SPDX-License-Identifier: GPL-3.0-only
// Component armor (Compendium 1990, p. 85; issue #27): armor fitted around one part of a vehicle. It stops damage
// from every direction before the part itself is harmed, so it works as extra DP for that part.
// Pure helpers only.
import {LINK_KINDS,weaponType} from "./equipment.mjs";
import {plantItem} from "./second-plant.mjs";
export const COMPONENT_ARMOR_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:85});
// For each point of armor, for each space of the part it protects.
export const COMPONENT_ARMOR_COST=5;
export const COMPONENT_ARMOR_WEIGHT=2;
// A part carries at most this weight of armor for each of its spaces.
export const COMPONENT_ARMOR_WEIGHT_LIMIT=20;
export const COMPONENT_ARMOR_MAX=Math.floor(COMPONENT_ARMOR_WEIGHT_LIMIT/COMPONENT_ARMOR_WEIGHT);
// The armor itself takes this much room in the vehicle.
export const COMPONENT_ARMOR_SPACE=1;

const points=value=>Number.isSafeInteger(value)&&value>0?value:0;
// The armor points fitted to a part, and those it still has.
export const componentArmorFitted=data=>points(data?.componentArmor?.max);
export const componentArmorLeft=data=>Math.min(points(data?.componentArmor?.value),componentArmorFitted(data));
// What its armor adds to a working part's DP. A destroyed part's armor protects nothing.
export const componentArmorShield=data=>(data?.durability?.value??0)>0?componentArmorLeft(data):0;
// The parts that can be armored here: an installed weapon or the power plant.
export const componentArmorFits=item=>{const data=item.system??item;return (item.type==="weapon"||plantItem(item)&&!data.plantType)&&!data.pintle&&data.discharger!==true&&data.personal!==true;};

const identity=item=>item.id??item._id;
const record=item=>item.system??item;
const mountOf=item=>record(item).mount??"front";
// A weapon that can be one of a set: installed on the vehicle itself, one to an item, and known by an id.
const setWeapon=item=>item.type==="weapon"&&record(item).location!=="cargo"&&!record(item).onSidecar&&(record(item).quantity??1)===1&&identity(item)!==undefined&&identity(item)!==null;
// Identical: the same weapon in every number, with the same count of extra magazines.
const alike=(one,other)=>weaponType(record(one))===weaponType(record(other))&&(record(one).magazines??[]).length===(record(other).magazines??[]).length;
const savedLinks=items=>items.filter(item=>item.type==="component"&&LINK_KINDS.includes(record(item).kind)&&record(item).location!=="cargo"&&Array.isArray(record(item).linkMembers));
// Whether `weapons` are a linked set (p. 85): two or more identical weapons on one mount, all joined directly by
// one saved link. The answer does not depend on the order of the items.
export function componentArmorJoined(items,weapons) {
  if(weapons.length<2||!weapons.every(weapon=>setWeapon(weapon)&&mountOf(weapon)===mountOf(weapons[0])&&alike(weapon,weapons[0])))return false;
  return savedLinks(items).some(link=>weapons.every(weapon=>record(link).linkMembers.includes(identity(weapon))));
}
// The weapons that may share armor with `item`: `item` first, then the identical weapons on its mount that one
// saved link joins to it. Where it is in more than one link, the link whose weapons already carry the most armor is
// taken, then the one that joins the most. A weapon with no such partner is alone.
export function componentArmorSet(items,item) {
  if(!setWeapon(item))return [item];
  const id=identity(item),partners=items.filter(other=>other!==item&&setWeapon(other)&&identity(other)!==id&&mountOf(other)===mountOf(item)&&alike(other,item));
  const sets=savedLinks(items).filter(link=>record(link).linkMembers.includes(id)).map(link=>partners.filter(other=>record(link).linkMembers.includes(identity(other)))).filter(set=>set.length);
  if(!sets.length)return [item];
  const armored=set=>set.filter(other=>componentArmorFitted(record(other))>0).length;
  return [item,...sets.sort((one,other)=>armored(other)-armored(one)||other.length-one.length)[0]];
}
// The armored weapons that share one armor with `item`, in the order listed, when they are a linked set with the
// same points each; null for a weapon armored alone or for a design the set rule refuses.
export function componentArmorShared(items,item) {
  if(item.type!=="weapon"||!componentArmorFitted(record(item))||record(item).location==="cargo"||record(item).onSidecar)return null;
  const here=items.filter(other=>other.type==="weapon"&&record(other).location!=="cargo"&&!record(other).onSidecar&&mountOf(other)===mountOf(item)&&componentArmorFitted(record(other))>0);
  return here.length>1&&componentArmorJoined(items,here)&&here.every(other=>componentArmorFitted(record(other))===componentArmorFitted(record(item)))?here:null;
}

// The price, weight and room of `armor` points around a part of `spaces` spaces. A part smaller than one space
// is priced as one space.
export function componentArmorBuild(armor,spaces) {
  const fitted=points(armor),covered=Math.max(1,Number.isFinite(spaces)?spaces:0);
  if(!fitted)return {cost:0,weight:0,space:0,covered:0};
  return {cost:COMPONENT_ARMOR_COST*fitted*covered,weight:COMPONENT_ARMOR_WEIGHT*fitted*covered,space:COMPONENT_ARMOR_SPACE,covered};
}

// A part's DP and armor after damage has left `value` of the two together: the armor goes first.
export function componentArmorSplit(durability,armor,value) {
  const left=Math.max(0,Math.min(durability+armor,value));
  return {durability:Math.min(durability,left),armor:Math.max(0,left-durability)};
}

// What is wrong with a design's component armor; an empty list when nothing is.
// `items`: item records ({type, system}); `cycle`: a cycle body.
export function componentArmorErrors(items,{cycle=false}={}) {
  const armored=items.filter(item=>componentArmorFitted(item.system??item)>0),errors=[];
  if(!armored.length)return errors;
  const data=item=>item.system??item;
  if(cycle)errors.push("Component armor on a cycle is not supported yet.");
  if(armored.some(item=>!componentArmorFits(item)))errors.push("Component armor fits an installed weapon or the power plant.");
  if(armored.some(item=>data(item).location==="cargo"))errors.push("Component armor fits an installed part, not one packed as cargo.");
  if(armored.some(item=>data(item).onSidecar))errors.push("Component armor on a sidecar's parts is not supported yet.");
  if(armored.some(item=>(data(item).quantity??1)!==1))errors.push("Record each armored part as a separate item.");
  if(armored.some(item=>componentArmorFitted(data(item))>COMPONENT_ARMOR_MAX))errors.push(`A part carries at most ${COMPONENT_ARMOR_MAX} points of component armor.`);
  const mounts=new Map();
  for(const item of armored.filter(item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).onSidecar)){const mount=data(item).mount??"front";mounts.set(mount,(mounts.get(mount)??0)+1);}
  // More than one only as a linked set of identical weapons, each with the same points (p. 85).
  for(const [mount,count] of mounts) {
    if(count<2)continue;
    const here=armored.filter(item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).onSidecar&&(data(item).mount??"front")===mount);
    if(!componentArmorJoined(items,here))errors.push(`Only one weapon on the ${mount} mount can carry component armor.`);
    else if(new Set(here.map(item=>componentArmorFitted(data(item)))).size>1)errors.push(`Linked weapons that share component armor on the ${mount} mount carry the same points.`);
  }
  return errors;
}
