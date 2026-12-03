// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";
import {characterSkill} from "./characters.mjs";
export function personalLoad(items) {
  return items.filter(item=>item.system.personal).reduce((sum,item)=>sum+finite(item.system.ge??0,"Equipment bulk",{min:0})*finite(item.system.quantity??1,"Quantity",{min:1,integer:true}),0);
}
export function personalGunnery(system) {
  const level=characterSkill(system,"handgunner");return (level<0?-2:level)-(system.health.value===2?2:0);
}
export function personalDamage(amount,{target="pedestrian",vehicleEffect="none",pointBlankStationary=false}={}) {
  finite(amount,"Damage",{min:0,integer:true});choice(target,["pedestrian","tire","vehicle"],"personal weapon target");
  choice(vehicleEffect,["none","half","full"],"vehicle damage effect");
  if(target==="pedestrian")return Math.max(1,amount);
  if(target==="tire")return amount;
  return Math.max(pointBlankStationary?1:0,vehicleEffect==="full"?amount:vehicleEffect==="half"?Math.floor(amount/2):0);
}
