// SPDX-License-Identifier: GPL-3.0-only
export const AIMING_KINDS=["aimingComputer","singleComputer","neuralAim","vehicleComputer"];
export const LINK_KINDS=["weaponLink","smartLink"];
export const DROPPED_KINDS=["mine","improvedMine","spikes","oil","burningOil","smoke","paint"];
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

export function linkedWeapons(items,rootId,{trike=false,operational=false}={}) {
  const byId=new Map(items.map(item=>[item.id??item._id,item]));
  let trikeFront=false;
  const visit=(id,stack=[])=>{
    const item=byId.get(id);if(!item)throw new Error("A linked item is missing; configure the link again.");
    if(item.system.location==="cargo")throw new Error("Install linked equipment before firing it.");
    if(item.type==="weapon")return {weapons:[item],mounts:new Set([item.system.mount??"front"])};
    if(!LINK_KINDS.includes(item.system.kind))throw new Error("Links can contain weapons or other weapon links only.");
    if(operational&&item.system.durability.value<=0)throw new Error("A nested weapon link is disabled.");
    if(stack.includes(id))throw new Error("Weapon links cannot contain a cycle.");
    const members=[...new Set(item.system.linkMembers??[])];
    if(members.length<2)throw new Error("Choose at least two distinct link members.");
    const children=members.map(member=>visit(member,[...stack,id]));
    const weapons=[...new Map(children.flatMap(child=>child.weapons).map(weapon=>[weapon.id??weapon._id,weapon])).values()];
    const aimed=weapons.filter(weapon=>!DROPPED_KINDS.includes(weapon.system.kind));
    if(new Set(aimed.map(weapon=>weaponType(weapon.system))).size>1)throw new Error("Mixed direct-fire links require an unaimed firing workflow; configure matching aimed weapons for now.");
    let mounts=new Set((aimed.length?aimed:weapons).map(weapon=>weapon.system.mount??"front"));
    if(item.system.kind==="weaponLink"&&aimed.length>1) {
      const aimingChildren=children.filter(child=>child.weapons.some(weapon=>!DROPPED_KINDS.includes(weapon.system.kind)));
      mounts=new Set([...aimingChildren[0].mounts].filter(mount=>aimingChildren.every(child=>child.mounts.has(mount))));
      if(!mounts.size) {
        const allMounts=aimed.map(weapon=>weapon.system.mount);
        if(trike&&allMounts.every(mount=>["front","left","right"].includes(mount))){trikeFront=true;mounts=new Set(["front"]);}
        else throw new Error("Different aimed weapon locations need a smart link.");
      }
    }
    return {weapons,mounts};
  };
  const result=visit(rootId);
  return {weapons:result.weapons,trikeFront};
}
