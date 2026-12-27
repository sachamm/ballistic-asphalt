// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), p. 84. The gun and fitting share one Item.
import {LINK_KINDS} from "./equipment.mjs";
import {sunroofOf,throughSunroof,roofRole} from "./sunroof.mjs";
import {convertibleOf,convertibleStatus} from "./convertible-top.mjs";
import {TRIPOD_GUNSHIELD_COST_PER_POINT,TRIPOD_GUNSHIELD_WEIGHT_PER_POINT,TRIPOD_GUNSHIELD_MAX_POINTS} from "./personal-tripods.mjs";

export const PINTLE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:84});
const data=item=>item.system??item;
export const pintleOf=items=>items.find(item=>item.type==="weapon"&&data(item).pintle&&data(item).location!=="cargo");
export function pintleCandidate(item,items=[]) {
  const gun=data(item),id=item.id??item._id;
  if(gun.link||id&&items.some(link=>LINK_KINDS.includes(data(link).kind)&&data(link).location!=="cargo"&&data(link).linkMembers?.includes(id)))return false;
  return item.type==="weapon"&&!gun.personal&&!gun.onSidecar&&!gun.podSide&&!gun.discharger&&
    !gun.fireInsulated&&!gun.weaponCover&&!gun.portPatch&&!gun.automatic&&!(gun.componentArmor?.max>0)&&gun.location!=="cargo"&&
    (gun.quantity??1)===1&&[1,2].includes(gun.spaces)&&["front","rear","left","right"].includes(gun.mount);
}

export function pintleHardware(items) {
  const guns=items.filter(item=>data(item).pintle),errors=[],fittings=[];
  if(!guns.length)return {errors,fittings};
  if(guns.length>1||!sunroofOf(items)&&!convertibleOf(items))
    errors.push("Fit one standing mount next to a sunroof or convertible top.");
  for(const gun of guns) {
    const d=data(gun),shield=d.tripodShield?.max??0,remaining=d.tripodShield?.value??0;
    if(data(gun).fireInsulated)errors.push("Remove the fire insulation before fitting a standing weapon mount.");
    else if(!pintleCandidate(gun,items))errors.push("Choose one unlinked, exposed one- or two-space weapon with a front, rear, left or right facing for the standing mount.");
    else if(!Number.isInteger(shield)||shield<0||shield>TRIPOD_GUNSHIELD_MAX_POINTS||!Number.isInteger(remaining)||remaining<0||remaining>shield)
      errors.push("A standing mount gunshield takes zero to ten points.");
    else fittings.push({type:"component",system:{kind:"pintleHardware",location:"equipment",spaces:0,
      cost:150*d.spaces+shield*TRIPOD_GUNSHIELD_COST_PER_POINT,weight:20*d.spaces+shield*TRIPOD_GUNSHIELD_WEIGHT_PER_POINT}});
  }
  return {errors,fittings};
}

export function standingAtGun(vehicle,person,state) {
  if(!person||!roofRole(vehicle.system,person.id))return false;
  if(throughSunroof(vehicle,person,state))return true;
  const stance=person.system.sunroofSeat;
  return stance?.encounter===state.id&&stance.vehicle===vehicle.uuid&&convertibleStatus(vehicle.items.contents,state).down;
}

export function requirePintleGunner(vehicle,weapon,person,state) {
  if(!weapon.system.pintle)return;
  if(!pintleCandidate(weapon)||!standingAtGun(vehicle,person,state)||!vehicle.system.crew.some(seat=>seat.actorId===person.id&&seat.role==="gunner"))
    throw new Error("A gunner must stand at the open roof to fire the standing mount by hand.");
}

// Capture exposure at declaration, before phase-end damage and any change of stance.
export function pintleContact(vehicle,part,person,state) {
  if(part!=="pintle"&&!person)return {};
  if(vehicle?.type!=="vehicle")throw new Error("Select a vehicle with a standing mount.");
  const weapon=pintleOf(vehicle.items.contents);
  if(part==="pintle") {
    if(!(weapon?.system.durability.value>0))throw new Error("The target has no working standing mount.");
    return {pintle:weapon.id};
  }
  return weapon?.system.durability.value>0&&weapon.system.tripodShield?.value>0&&standingAtGun(vehicle,person,state)
    ?{gunshield:weapon.id,shieldVehicle:vehicle.uuid}:{};
}
