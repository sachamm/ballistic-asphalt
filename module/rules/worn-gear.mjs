// SPDX-License-Identifier: GPL-3.0-only
// Which personal equipment can be put on as it is added to a character, and how the character's record shows it worn.
// "armor" and "fireSuit" are named by the character; "mode" is the Item's own position. Everything else is carried only.
const BY_MODE=new Set(["personalBackpack","personalVest","personalPortableMedikit","personalFieldRadio","personalSwimFins","diverSled","personalVision","personalFlakJacket","personalLifeJacket","personalDivingGear"]);
export function wornRoute(system) {
  if(system?.personal!==true)return null;
  if(system.kind==="personalArmor")return "armor";
  if(system.kind==="personalFireSuit")return "fireSuit";
  return BY_MODE.has(system.kind)?"mode":null;
}
export const canStartWorn=system=>wornRoute(system)!==null;
