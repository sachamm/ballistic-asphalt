// SPDX-License-Identifier: GPL-3.0-only
// The computer gunner (Compendium 1990, p. 88; issue #27 step 10): a machine that fires one weapon, or one set of
// linked weapons, as a gunner of skill 0. It fires only at a target someone in the vehicle gives it, at once and
// then at the start of each later turn, until it is told to stop. Pure helpers only; our readings are in
// docs/rules-sources.md.
import {LINK_KINDS} from "./equipment.mjs";

export const COMPUTER_GUNNER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:88});
export const COMPUTER_GUNNER_KIND="computerGunner";
// Its price and weight, and what joining it to its weapon costs.
export const COMPUTER_GUNNER=Object.freeze({cost:6000,weight:10,spaces:0,link:50,skill:0});

const data=item=>item.system??item,id=item=>item.id??item._id;
export const isComputerGunner=item=>data(item).kind===COMPUTER_GUNNER_KIND;
// The computer gunners that are fitted and working: each is lost with the power unit.
export const computerGunners=items=>items.filter(item=>isComputerGunner(item)&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0);
// A weapon a computer gunner can be joined to.
export const gunnerWeapon=item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).personal&&!data(item).onSidecar;
// What the gunner is joined to, or null.
export const joinedWeapon=(items,gunner)=>items.find(item=>gunnerWeapon(item)&&id(item)===data(gunner).assignedWeapon)??null;
// The weapons it fires: its weapon, with every other member of a working link that holds it, in the link's order.
export function gunnerWeapons(items,gunner) {
  const weapon=joinedWeapon(items,gunner);
  if(!weapon)return [];
  const link=items.find(item=>LINK_KINDS.includes(data(item).kind)&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0&&data(item).linkBroken!==true&&(data(item).linkMembers??[]).includes(id(weapon)));
  if(!link)return [weapon];
  return data(link).linkMembers.map(member=>items.find(item=>id(item)===member&&gunnerWeapon(item))).filter(Boolean);
}
// Why this weapon cannot be joined to this gunner, or "".
export function joinRefusal(items,gunner,weapon) {
  if(!gunner||!isComputerGunner(gunner)||data(gunner).location==="cargo")return "Choose an installed computer gunner.";
  if(!weapon||!gunnerWeapon(weapon))return "Choose an installed vehicle weapon for the computer gunner.";
  if(items.some(other=>isComputerGunner(other)&&id(other)!==id(gunner)&&data(other).location!=="cargo"&&gunnerWeapons(items,other).some(fired=>id(fired)===id(weapon))))return "Another computer gunner already fires this weapon.";
  return "";
}
// The order a gunner holds in this encounter, or null. `orders`: the vehicle's saved orders by gunner id.
export function gunnerOrder(orders,gunnerId,encounterId) {
  const order=orders?.[gunnerId];
  return order&&order.encounter===encounterId&&typeof order.target==="string"&&order.target?order:null;
}
// Why the gunner cannot fire now, or "". It fires in the turn it is told to, and after that only as each turn starts.
export function gunnerFireRefusal({order,turn,phase}) {
  if(!order)return "The computer gunner has no target; someone in the vehicle gives it one.";
  if(turn>order.turn&&phase!==1)return "The computer gunner fires as the turn starts: in phase 1.";
  return "";
}
