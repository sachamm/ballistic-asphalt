// SPDX-License-Identifier: GPL-3.0-only
import {AIMING_KINDS,LINK_KINDS,crewPosition,weaponType,dependentDestructions,linkedWeapons,installedWorking,equipmentHandling,aerodynamicDamage} from "../rules/equipment.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {tireCondition} from "../rules/tires.mjs";

export async function refreshHandlingEquipment(actor) {
  const active=installedWorking(actor.items.contents,"activeSuspension"),bonus=equipmentHandling(actor.items.contents,actor.system.conditions,actor.system.speed);
  const tires=actor.system.tires,family=vehicleFamily(actor.system.design.body);
  const change=bonus-(actor.system.equipmentHandling??0)+tireCondition(tires,{family,activeSuspension:actor.system.activeSuspension??false}).penalty-tireCondition(tires,{family,activeSuspension:active}).penalty;
  if(change||active!==Boolean(actor.system.activeSuspension)||bonus!==(actor.system.equipmentHandling??0))await actor.update({"system.equipmentHandling":bonus,"system.activeSuspension":active,"system.handlingClass":actor.system.handlingClass+change,"system.handling":Math.max(-6,actor.system.handling+change)});
}

export async function settleAerodynamics(actor,side,amount) {
  const armor=actor.system.armor[side];
  const updates=aerodynamicDamage(actor.items.contents,{side,amount,armorLost:armor.value+armor.metal===0,metalArmor:armor.metalMax>0});
  if(updates.length)await actor.updateEmbeddedDocuments("Item",updates);
}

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

export async function configureSeat(actor,payload,state) {
  if(state.active)throw new Error("Configure pre-seated crew and harnesses between encounters.");
  const seat=actor.items.get(payload.itemId);
  if(!seat||seat.system.kind!=="safetySeat"||seat.system.location==="cargo")throw new Error("Choose an installed restrained impact seat.");
  if(vehicleFamily(actor.system.design.body)==="cycle")throw new Error("Cycles cannot carry restrained impact seats.");
  if(!actor.system.crew.some(member=>member.actorId===payload.person))throw new Error("Choose a crew member assigned to this vehicle.");
  if(typeof payload.harness!=="boolean")throw new Error("Choose whether the harness is engaged.");
  if(actor.items.some(item=>item.id!==seat.id&&item.system.kind==="safetySeat"&&item.system.location!=="cargo"&&item.system.assignedCrew===payload.person))throw new Error("This occupant already has an assigned impact seat.");
  await seat.update({"system.assignedCrew":payload.person,"system.seatHarness":payload.harness});
  return `${seat.name}: occupant assigned; harness ${payload.harness?"engaged":"disengaged"}.`;
}

export async function configureLink(actor,payload,state) {
  if(state.active)throw new Error("Configure weapon links between encounters.");
  const link=actor.items.get(payload.itemId);
  if(!link||!LINK_KINDS.includes(link.system.kind))throw new Error("Choose an installed weapon link.");
  if(!Array.isArray(payload.members)||payload.members.some(value=>typeof value!=="string"))throw new Error("Choose installed link members.");
  const proposed=actor.items.contents.map(item=>item.id===link.id?{id:item.id,type:item.type,system:{...item.system,linkMembers:payload.members}}:item);
  const group=linkedWeapons(proposed,link.id,{trike:vehicleFamily(actor.system.design.body)==="trike",aimedWeaponId:payload.aimedWeaponId});
  await link.update({"system.linkMembers":[...new Set(payload.members)],"system.linkAimedWeapon":group.aimedWeaponId});
  return `${link.name}: ${link.system.linkMembers.length} members configured.`;
}
