// SPDX-License-Identifier: GPL-3.0-only
// The computer gunner (Compendium 1990, p. 88; issue #27 step 10): a machine that fires one weapon, or one set of
// linked weapons, as a gunner of skill 0. It fires only at a target someone in the vehicle gives it, at once and
// then at the start of each later turn, until it is told to stop or its target leaves the map, the weapon's arc or
// its line of sight. Pure helpers only; our readings are in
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
// A guided missile is fired by a crew member only (Compendium 1990 p. 77; rules/guided-missiles.mjs).
export const gunnerWeapon=item=>item.type==="weapon"&&data(item).location!=="cargo"&&!data(item).pintle&&!data(item).personal&&!data(item).onSidecar&&!["radar","wire"].includes(data(item).missileGuidance);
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
// Another fitted computer gunner that fires any of these weapons, or undefined.
const rival=(items,gunner,weapons)=>items.find(other=>isComputerGunner(other)&&id(other)!==id(gunner)&&data(other).location!=="cargo"&&gunnerWeapons(items,other).some(fired=>weapons.some(weapon=>id(weapon)===id(fired))));
// Why this gunner may not be given a target or fire: a link made after two gunners were joined can leave both
// firing the same set, and one set is fired by one gunner. "" when it stands alone.
export function sharedSetRefusal(items,gunner) {
  return rival(items,gunner,gunnerWeapons(items,gunner))?"Two computer gunners are joined to the same linked set. Free one of them between encounters.":"";
}
// Why this weapon cannot be joined to this gunner, or "".
export function joinRefusal(items,gunner,weapon) {
  if(!gunner||!isComputerGunner(gunner)||data(gunner).location==="cargo")return "Choose an installed computer gunner.";
  if(!weapon||!gunnerWeapon(weapon))return "Choose an installed vehicle weapon for the computer gunner.";
  // A computer gunner cannot use automatic targeting (p. 88): none of the weapons it would fire may be connected to it.
  if(gunnerWeapons(items,{id:id(gunner),system:{...data(gunner),assignedWeapon:id(weapon)}}).some(fired=>(data(fired).atadRange??-1)>=0))return "A computer gunner cannot use automatic targeting: take the weapon off automatic targeting first.";
  if(rival(items,gunner,gunnerWeapons(items,{id:id(gunner),system:{...data(gunner),assignedWeapon:id(weapon)}})))return "Another computer gunner already fires this weapon.";
  return "";
}
// The order a gunner holds in this encounter, or null. `orders`: the vehicle's saved orders by gunner id.
export function gunnerOrder(orders,gunnerId,encounterId) {
  const order=orders?.[gunnerId];
  return order&&order.encounter===encounterId&&typeof order.target==="string"&&order.target?order:null;
}
// Why an order ends of itself (p. 88; issue #597): its target has left the map, the arc of fire of every weapon the
// gunner fires, or the gunner's line of sight. "" while it holds. One reason is given, the first that applies.
export const ORDER_ENDS=Object.freeze({map:"has left the map",arc:"is out of its weapon's arc of fire",sight:"is out of its line of sight"});
export function orderEnd({onMap=true,inArc=true,inSight=true}={}) {
  if(!onMap)return "map";
  if(!inArc)return "arc";
  if(!inSight)return "sight";
  return "";
}
// The report when an order ends of itself.
export function orderEndText({vehicle,gunner,target,end}) {
  if(!Object.hasOwn(ORDER_ENDS,end))throw new RangeError("Unknown reason for a computer gunner's order to end.");
  return `${vehicle}: ${target||"its target"} ${ORDER_ENDS[end]}, so ${gunner} stops firing at it. It needs a new order to fire again.`;
}
// Why the gunner cannot fire now, or "". It fires in the turn it is told to, and after that only as each turn starts.
export function gunnerFireRefusal({order,turn,phase}) {
  if(!order)return "The computer gunner has no target; someone in the vehicle gives it one.";
  if(turn>order.turn&&phase!==1)return "The computer gunner fires as the turn starts: in phase 1.";
  return "";
}

// The computer gunner's software (p. 88): a package that gives its gunner +1 to hit. When the power plant is hit there
// is 1 chance in 6 that the package is scrambled, and its +1 becomes -2. (The same package can instead give an
// autopilot +1 to handling; see autopilot.mjs.)
export const SOFTWARE_KIND="gunnerSoftware";
export const GUNNER_SOFTWARE=Object.freeze({cost:2500,bonus:1,scrambled:-2,scrambleOn:1});
// Both uses roll after a plant hit. Only gunnery software is assigned to gunners below.
export const softwarePackages=items=>items.filter(item=>[SOFTWARE_KIND,"autopilotSoftware"].includes(data(item).kind)&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0);
// Every package fitted, working or not, in the sheet's order.
export const softwareFitted=items=>items.filter(item=>data(item).kind===SOFTWARE_KIND&&data(item).location!=="cargo");
// The package a gunner runs: the vehicle's fitted gunners take its fitted packages in order, one each, so losing one
// package does not hand another gunner's to it. Null without one, or when its own is destroyed.
export function softwareFor(items,gunner) {
  const index=items.filter(item=>isComputerGunner(item)&&data(item).location!=="cargo").findIndex(entry=>id(entry)===id(gunner));
  const pack=index<0?null:softwareFitted(items)[index]??null;
  return pack&&(data(pack).durability?.value??0)>0?pack:null;
}
// The gunner a fitted package serves, or null for a spare.
export const softwareGunner=(items,pack)=>items.filter(item=>isComputerGunner(item)&&data(item).location!=="cargo")[softwareFitted(items).findIndex(entry=>id(entry)===id(pack))]??null;
// What its software does for a gunner's roll.
export const softwareModifier=(items,gunner)=>{const pack=softwareFor(items,gunner);return !pack?0:data(pack).scrambled===true?GUNNER_SOFTWARE.scrambled:GUNNER_SOFTWARE.bonus;};
// Whether this die scrambles a package.
export function softwareScrambles(die) {
  if(!Number.isInteger(die)||die<1||die>6)throw new RangeError("Software die must be an integer from 1 to 6.");
  return die<=GUNNER_SOFTWARE.scrambleOn;
}
// Whether the plant was hit in this turn (`mark`: the turn recorded when it last was).
export const softwareSurgeDue=(mark,turn)=>typeof mark==="string"&&mark!==""&&mark===turn;
