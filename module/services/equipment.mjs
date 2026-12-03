// SPDX-License-Identifier: GPL-3.0-only
import {AIMING_KINDS,crewPosition,weaponType,dependentDestructions} from "../rules/equipment.mjs";

export async function assignAiming(actor,payload,state) {
  if(state.active)throw new Error("Configure aiming hardware between encounters.");
  const aid=actor.items.get(payload.itemId);
  if(!aid||!AIMING_KINDS.includes(aid.system.kind))throw new Error("Choose installed aiming hardware.");
  const member=actor.system.crew.find(member=>member.actorId===payload.person),position=crewPosition(member);
  if(!position)throw new Error("Choose an assigned driver or gunner.");
  const weapon=actor.items.get(payload.weaponId);
  if(["singleComputer","neuralAim"].includes(aid.system.kind)&&weapon?.type!=="weapon")throw new Error("Choose an installed weapon for this aiming aid.");
  await aid.update({"system.aimingPosition":position,"system.assignedCrew":member.actorId,"system.assignedWeapon":weapon?.id??"","system.aimingWeaponType":weapon?weaponType(weapon.system):"","system.aimingMount":weapon?.system.mount??""});
  return `${aid.name}: assigned to ${position==="driver"?"the driver position":"the selected gunner position"}${["singleComputer","neuralAim"].includes(aid.system.kind)?`, ${weapon.name}`:""}.`;
}

export async function settleDependents(actor,options) {
  const ids=dependentDestructions(actor.items.contents,options);
  if(ids.length)await actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.durability.value":0})));
}
