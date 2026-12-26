// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 88. The contact facing belongs to the switch. A weapon
// keeps its own mount and fires on the same line as ordinary automatic fire.
import {bodyFacings} from "./armor-locations.mjs";
import {isCycleBody} from "./cycles-trikes.mjs";
import {rammingBomb,liveBomb} from "./ramming-bomb.mjs";
import {responseWeapon} from "./laser-web.mjs";

export const BUMPER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:88});
export const bumperTrigger=item=>item?.type==="component"&&item.system.kind==="bumperTrigger"&&
  item.system.location!=="cargo"&&!item.system.dropped&&!item.system.onSidecar;
export const bumperSides=body=>isCycleBody(body)?["front","rear"]:
  bodyFacings(body).filter(side=>["front","rear","left","right","leftBack","rightBack"].includes(side));
export const bumperWeapon=(item,vehicle,items)=>liveBomb(item)||responseWeapon(item,vehicle,items);
const bare=face=>face&&face.value===0&&(face.metal??0)===0;
export const brokenBumpers=(vehicle,items)=>items.filter(item=>bumperTrigger(item)&&
  item.system.durability.value>0&&bare(vehicle.armor?.[item.system.mount])).map(item=>item.id);

export function checkBumper(vehicle,items,trigger,side,members,{allowEmpty=false,saved=false}={}) {
  if(!bumperTrigger(trigger)||(trigger.system.quantity??1)!==1)throw new Error("Choose one installed bumper trigger.");
  if(!bumperSides(vehicle.design.body).includes(side))throw new Error("Choose an outside bumper facing available to this vehicle.");
  if(!Array.isArray(members)||(!allowEmpty&&!members.length)||new Set(members).size!==members.length)
    throw new Error("Arming a bumper trigger requires at least one weapon. Connect each weapon only once.");
  for(const id of members) {
    const item=items.find(item=>item.id===id);
    // Preserve installed links when a charge goes off. New wiring requires a live unit.
    if(typeof id!=="string"||!(saved&&rammingBomb(item))&&!bumperWeapon(item,vehicle,items))
      throw new Error("Rewire the "+side+" bumper trigger. Choose an installed weapon that can fire automatically or clear the connection.");
    if(items.some(other=>other!==trigger&&bumperTrigger(other)&&other.system.mount===side&&other.system.linkMembers?.includes(id)))
      throw new Error("A weapon can answer only one bumper trigger on this facing.");
  }
}

export function bumperShots(vehicle,items,side,turn) {
  if(vehicle.destroyed||bare(vehicle.armor?.[side])||!items.some(bumperTrigger)||!bumperSides(vehicle.design.body).includes(side))return [];
  const connected=new Set(items.filter(item=>bumperTrigger(item)&&item.system.mount===side&&
    item.system.triggerArmed===true&&item.system.durability.value>0&&(item.system.quantity??1)===1)
    .flatMap(item=>item.system.linkMembers??[]));
  return items.filter(item=>connected.has(item.id)&&(liveBomb(item)||responseWeapon(item,vehicle,items))&&item.system.durability.value>0&&
    item.system.lastFired!==turn&&!item.system.lastFired?.startsWith(turn+":"));
}
