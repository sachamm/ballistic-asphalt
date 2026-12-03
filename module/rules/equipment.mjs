// SPDX-License-Identifier: GPL-3.0-only
export const AIMING_KINDS=["aimingComputer","singleComputer","neuralAim","vehicleComputer"];
export const crewPosition=member=>member?.role==="driver"?"driver":member?.role==="gunner"?`gunner:${member.actorId}`:"";

export function weaponType(data) {
  return JSON.stringify([data.kind,data.damage,data.toHit,data.cost??0,data.weight??0,data.spaces??0,data.ammunition?.max??0,data.ammoCost??0,data.ammoWeight??0,data.energyCost??0,data.maxRange??1000,Boolean(data.infrared),Boolean(data.rocketPod),Boolean(data.disposable)]);
}

export function aimingBonus({items,crew,personId,weapon,legacy=0,automatic=false}) {
  if(automatic)return 0;
  const aids=items.filter(item=>AIMING_KINDS.includes(item.system.kind)&&item.system.location!=="cargo");
  // Retain explicitly saved pre-assignment overrides on older vehicles until
  // installed aiming hardware becomes authoritative for that vehicle.
  if(!aids.length)return legacy;
  const position=crewPosition(crew.find(member=>member.actorId===personId));
  if(!position)return 0;
  const powered=items.some(item=>item.system.kind==="plant"&&item.system.durability.value>0);
  return Math.max(0,...aids.filter(item=>{
    const data=item.system;
    if(data.durability.value<=0||data.aimingPosition!==position||(data.requiresPlant&&!powered))return false;
    if(data.kind==="singleComputer"&&(data.assignedCrew!==personId||data.aimingWeaponType!==weaponType(weapon.system)||data.aimingMount!==weapon.system.mount))return false;
    if(data.kind==="neuralAim"&&(data.assignedCrew!==personId||data.assignedWeapon!==weapon.id))return false;
    return true;
  }).map(item=>item.system.capacity));
}

export function dependentDestructions(items,{frontArmorLost=false}={}) {
  const installed=items.filter(item=>item.system.location!=="cargo"),plants=installed.filter(item=>item.system.kind==="plant");
  const plantLost=plants.length>0&&plants.every(item=>item.system.durability.value<=0);
  return installed.filter(item=>item.system.durability.value>0&&((plantLost&&(item.system.requiresPlant||item.system.kind==="extinguisher"))||(frontArmorLost&&item.system.kind==="ramplate"))).map(item=>item.id);
}
