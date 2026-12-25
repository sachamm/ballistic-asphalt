// SPDX-License-Identifier: GPL-3.0-only
// Component armor (Compendium 1990, p. 85; issue #27): armor fitted around one part of a vehicle. It stops damage
// from every direction before the part itself is harmed, so it works as extra DP for that part.
// Pure helpers only.
import {LINK_KINDS,weaponType} from "./equipment.mjs";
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
export const componentArmorFits=item=>{const data=item.system??item;return (item.type==="weapon"||data.kind==="plant")&&data.discharger!==true&&data.personal!==true;};

const identity=item=>item.id??item._id;
// The weapons that may share armor with `item` as a linked set (p. 85): `item` first, then every identical weapon
// installed on the same mount that one saved link joins to it directly. A weapon with no such partner is alone.
export function componentArmorSet(items,item) {
  const record=item.system??item,id=identity(item);
  if(item.type!=="weapon"||id===undefined||id===null)return [item];
  const links=items.filter(other=>{const link=other.system??other;return other.type==="component"&&LINK_KINDS.includes(link.kind)&&link.location!=="cargo"&&Array.isArray(link.linkMembers)&&link.linkMembers.includes(id);});
  const type=weaponType(record),feeds=(record.magazines??[]).length;
  return [item,...items.filter(other=>{
    const data=other.system??other,otherId=identity(other);
    return other!==item&&otherId!==id&&other.type==="weapon"&&data.location!=="cargo"&&!data.onSidecar&&!record.onSidecar&&(data.mount??"front")===(record.mount??"front")
      &&(data.quantity??1)===1&&weaponType(data)===type&&(data.magazines??[]).length===feeds&&links.some(link=>(link.system??link).linkMembers.includes(otherId));
  })];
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
    const here=armored.filter(item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).onSidecar&&(data(item).mount??"front")===mount),set=componentArmorSet(items,here[0]);
    if(!here.every(item=>set.includes(item)))errors.push(`Only one weapon on the ${mount} mount can carry component armor.`);
    else if(new Set(here.map(item=>componentArmorFitted(data(item)))).size>1)errors.push(`Linked weapons that share component armor on the ${mount} mount carry the same points.`);
  }
  return errors;
}
