// SPDX-License-Identifier: GPL-3.0-only
import {LINK_KINDS,dependentDestructions,installedWorking,equipmentHandling,aerodynamicDamage,planAimingAssignment,planSeatAssignment} from "../rules/equipment.mjs";
import {cycleSidecarLinkAllowed} from "../rules/cycles-trikes.mjs";
import {inspectEquipmentLink} from "../rules/linked-deployments.mjs";
import {brokenAncestorLinks,defaultLinkAim} from "../rules/link-validation.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {wheelguardConstruction} from "../rules/wheelguards.mjs";
import {ARMOR} from "../rules/construction.mjs";
import {finite} from "../rules/validation.mjs";

export function operationalItems(actor) {
  const detachedSidecar = !actor.system.design?.sidecar || actor.system.sidecar?.attached === false;
  return detachedSidecar ? actor.items.contents.filter(item => !item.system.onSidecar) : actor.items.contents;
}

// guard: the caller's check run just before each write (a keyed hit's
// resolver check), so a write after a handover never lands.
export async function refreshHandlingEquipment(actor,guard) {
  const verify=Boolean(guard);guard??=()=>{};
  const items=operationalItems(actor);
  const active=installedWorking(items,"activeSuspension"),bonus=equipmentHandling(items,actor.system.conditions,actor.system.speed,actor.system.design);
  const tires=actor.system.tires,family=vehicleFamily(actor.system.design.body);
  const change=bonus-(actor.system.equipmentHandling??0)+tireCondition(tires,{family,activeSuspension:actor.system.activeSuspension??false}).penalty-tireCondition(tires,{family,activeSuspension:active}).penalty;
  if(!(change||active!==Boolean(actor.system.activeSuspension)||bonus!==(actor.system.equipmentHandling??0)))return;
  guard();
  const expected={equipmentHandling:bonus,activeSuspension:active,handlingClass:actor.system.handlingClass+change};
  await actor.update({"system.equipmentHandling":bonus,"system.activeSuspension":active,"system.handlingClass":actor.system.handlingClass+change,"system.handling":Math.max(-6,actor.system.handling+change)});
  // A hit's refresh (one with a guard) is read back, so a write a hook
  // cancelled or changed never lets the hazard use stale handling.
  if(verify&&(actor.system.equipmentHandling!==expected.equipmentHandling||Boolean(actor.system.activeSuspension)!==expected.activeSuspension||actor.system.handlingClass!==expected.handlingClass))throw new Error(`${actor.name}: the handling refresh was not saved; the hit stays pending for GM review.`);
}

export async function configureWheelguard(actor,payload,state) {
  if(state.active)throw new Error("Configure wheelguard construction between encounters.");
  const item=actor.items.get(payload.itemId);
  if(!item||item.system.kind!=="wheelguard"||item.system.location==="cargo")throw new Error("Choose an installed wheel armor shroud.");
  const plastic=finite(payload.plastic,"Wheelguard armor",{min:0,integer:true}),metal=finite(payload.metal,"Wheelguard metal",{min:0,integer:true});
  const proposed={...item.system,guardCorner:payload.corner,armorType:actor.system.design.armorType,guardArmor:{max:plastic},guardMetal:{max:metal}};
  wheelguardConstruction(actor.system.design,proposed,ARMOR[actor.system.design.armorType]);
  if(metal&&!Object.values(actor.system.armor).some(face=>face.metalMax>0))throw new Error("Metal wheelguards require metal armor on the vehicle.");
  if(actor.items.some(other=>other.id!==item.id&&other.system.kind==="wheelguard"&&other.system.location!=="cargo"&&other.system.guardCorner===payload.corner))throw new Error("This wheel position already has a shroud.");
  await item.update({"system.guardCorner":payload.corner,"system.armorType":proposed.armorType,"system.guardConfigured":true,"system.guardArmor":{value:item.system.guardConfigured?Math.min(item.system.guardArmor.value,plastic):plastic,max:plastic},"system.guardMetal":{value:item.system.guardConfigured?Math.min(item.system.guardMetal.value,metal):metal,max:metal}});
  await refreshHandlingEquipment(actor);
  return `${item.name}: assigned to ${payload.corner}; ${plastic} armor and ${metal} metal points installed.`;
}

export async function settleAerodynamics(actor,side,amount,guard=()=>{}) {
  const armor=actor.system.armor[side];
  const updates=aerodynamicDamage(actor.items.contents,{side,amount,armorLost:armor.value+armor.metal===0,metalArmor:armor.metalMax>0});
  // A copy taken before the write, so a hook editing the payload cannot change what is read back.
  const expected=structuredClone(updates);
  if(updates.length){guard();await actor.updateEmbeddedDocuments("Item",updates);}
  return expected;
}

export async function assignAiming(actor,payload,state) {
  if(state.active)throw new Error("Configure aiming hardware between encounters.");
  const {aid,position,weapon,update}=planAimingAssignment(actor.items.contents,actor.system.crew,payload);
  await aid.update(update);
  return `${aid.name}: assigned to ${position==="driver"?"the driver position":"the selected gunner position"}${weapon?`, ${weapon.name}`:""}.`;
}

export async function settleDependents(actor,options,guard) {
  const ids=dependentDestructions(actor.items.contents,options);
  if(!ids.length)return;
  guard?.();
  await actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.durability.value":0})));
  // A hit's write (one with a guard) is read back, so a cancelled one keeps the hit pending.
  if(guard&&ids.some(id=>actor.items.get(id)&&actor.items.get(id).system.durability.value!==0))throw new Error(`${actor.name}: the dependent equipment's destruction was not saved; the hit stays pending for GM review.`);
}

export async function configureSeat(actor,payload,state) {
  if(state.active)throw new Error("Configure pre-seated crew and harnesses between encounters.");
  const {seat,update}=planSeatAssignment(actor.items.contents,actor.system.crew,actor.system.design,payload);
  await seat.update(update);
  return `${seat.name}: occupant assigned; harness ${payload.harness?"engaged":"disengaged"}.`;
}

export async function configureLink(actor,payload,state) {
  if(state.active)throw new Error("Configure weapon links between encounters.");
  const link=actor.items.get(payload.itemId);
  if(!link||!LINK_KINDS.includes(link.system.kind))throw new Error("Choose an installed weapon link.");
  if(!Array.isArray(payload.members)||payload.members.some(value=>typeof value!=="string"))throw new Error("Choose installed link members.");
  const members=[...new Set(payload.members)],trike=vehicleFamily(actor.system.design.body)==="trike";
  const withMembers=(system)=>actor.items.contents.map(item=>item.id===link.id?{id:item.id,type:item.type,system:{...item.system,...system}}:item);
  // The default keeps a still-valid saved aim; validation then ignores the saved
  // aim so a stale one cannot hide the real reason new members are refused.
  const aimedWeaponId=payload.aimedWeaponId||defaultLinkAim(withMembers({linkMembers:members}),link.id,{trike});
  const proposed=payload.aimedWeaponId?withMembers({linkMembers:members}):withMembers({linkMembers:members,linkAimedWeapon:""});
  const group=inspectEquipmentLink(proposed,link.id,{trike,aimedWeaponId});
  if(group.weapons?.length&&!cycleSidecarLinkAllowed(group.weapons))throw new Error("A cycle weapon cannot be linked to a sidecar weapon unless both are dropped weapons.");
  const savedProposal=proposed.map(item=>item.id===link.id?{...item,system:{...item.system,linkAimedWeapon:group.aimedWeaponId??""}}:item);
  const [broken]=brokenAncestorLinks(actor.items.contents,savedProposal,link.id,{trike});
  if(broken)throw new Error(`These members would break ${actor.items.get(broken.id)?.name||"a link that contains this one"}: ${broken.issue} Reconfigure that link first.`);
  await link.update({"system.linkMembers":members,"system.linkAimedWeapon":group.aimedWeaponId??""});
  return `${link.name}: ${link.system.linkMembers.length} members configured.`;
}
