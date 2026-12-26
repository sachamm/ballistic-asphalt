// SPDX-License-Identifier: GPL-3.0-only
// 2038 Update p. 14. A loss of component DP is distinct from a crew
// member becoming unconscious or dying. Remaining conscious is no signal.
import {conscious} from "./personal-effects.mjs";
import {responseWeapon} from "./laser-web.mjs";

export const LOSS_SOURCE=Object.freeze({publication:"catalog-2038-1988",page:14});
const installed=item=>item&&item.system.location!=="cargo"&&!item.system.onSidecar&&!item.system.dropped&&(item.system.quantity??1)===1;
export const lossTrigger=item=>item?.type==="component"&&["damageSensor","deadmanSwitch"].includes(item.system.kind)&&installed(item);
const component=item=>installed(item)&&!item.system.personal&&item.system.durability?.max>0;
export function sensorTargets(trigger,system,items,person) {
  if(trigger.system.kind==="damageSensor")return items.filter(item=>item.id!==trigger.id&&component(item)).map(({id,name})=>({id,name}));
  return system.crew.filter(member=>member.role!=="passenger").map(member=>person(member.actorId))
    .filter(actor=>actor?.type==="driver").map(({id,name})=>({id,name}));
}
export function checkSensor(trigger,system,items,person,target,members) {
  if(!lossTrigger(trigger)||!Array.isArray(members)||new Set(members).size!==members.length)
    throw new Error("Choose one installed trigger and wire each weapon once.");
  if(target===""&&!members.length)return;
  if(!sensorTargets(trigger,system,items,person).some(row=>row.id===target))
    throw new Error("Select a component for a damage sensor or a crew member for a deadman switch.");
  if(!members.length||members.some(id=>!responseWeapon(items.find(item=>item.id===id),system,items)))
    throw new Error("Connect at least one installed weapon with an automatic firing direction.");
}

export function monitor(trigger,system,items,person) {
  if(!lossTrigger(trigger)||trigger.system.durability.value<=0||!trigger.system.watchTarget)return null;
  const {watchTarget:id,kind,linkMembers}=trigger.system;
  if(!sensorTargets(trigger,system,items,person).some(row=>row.id===id))return null;
  const who=kind==="deadmanSwitch"?person(id):null;
  const value=who?(who.system.health.value<=0?0:conscious(who.system)?2:1):items.find(item=>item.id===id).system.durability.value;
  return {id,kind,value,members:[...(linkMembers??[])]};
}

export function signalledWeapons(before,after,system,items,turn) {
  if(!before||!after||system.destroyed||before.id!==after.id||before.kind!==after.kind||after.value>=before.value)return [];
  return items.filter(item=>before.members.includes(item.id)&&after.members.includes(item.id)&&responseWeapon(item,system,items)&&
    item.system.durability.value>0&&item.system.lastFired!==turn&&!item.system.lastFired?.startsWith(turn+":"));
}
