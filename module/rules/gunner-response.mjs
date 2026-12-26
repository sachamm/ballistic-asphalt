// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 87. One purchased connection selects one computer gunner.
import {computerGunners,isComputerGunner,joinedWeapon} from "./computer-gunner.mjs";

export const responseLink=item=>item?.system?.kind==="gunnerResponse"&&item.system.location!=="cargo";
export const responseTarget=link=>link?.system.linkMembers?.length===1?link.system.linkMembers[0]:"";

export function responseConnection(items,link,id) {
  if(!responseLink(link))throw new Error("Choose an installed autopilot response link.");
  if(id==="")return [];
  if(!items.some(item=>item.system.kind==="autopilot"&&item.system.location!=="cargo"))throw new Error("Install an autopilot first.");
  const gunner=items.find(item=>item.id===id&&isComputerGunner(item)&&item.system.location!=="cargo");
  if(!gunner||!joinedWeapon(items,gunner))throw new Error("Choose an installed computer gunner joined to a weapon.");
  if(items.some(other=>other!==link&&responseLink(other)&&responseTarget(other)===id))throw new Error("That computer gunner already has a response link.");
  return [id];
}

// Use the actual shot targets, including each line of a split salvo, never a
// target supplied independently by a client. A miss is still incoming fire.
export function incomingFire(entries) {
  const counters=new Map();
  for(const {shot} of entries)for(const {shot:line} of shot.salvoShots??[{shot}]) {
    if(line.type!=="aimed"||line.ground||line.missile||line.source?.actor?.type!=="vehicle"||line.target?.actor?.type!=="vehicle")continue;
    if(line.target.actor.uuid===line.source.actor?.uuid)continue;
    if(!counters.has(line.target.uuid))counters.set(line.target.uuid,{defender:line.target,attacker:line.source});
  }
  return [...counters.values()];
}

export function respondingGunners(items) {
  const connected=new Set(items.filter(item=>responseLink(item)&&item.system.durability?.value>0).map(responseTarget));
  return computerGunners(items).filter(gunner=>connected.has(gunner.id)&&joinedWeapon(items,gunner));
}
