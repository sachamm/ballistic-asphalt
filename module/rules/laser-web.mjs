// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 86. A detector covers one armor location.
// Responses are fixed-line fire or drops, never a choice of target.
import {gunnerWeapons,isComputerGunner} from "./computer-gunner.mjs";
import {bodyFacings} from "./armor-locations.mjs";
import {DROPPED_KINDS} from "./equipment.mjs";
import {guidedMissile} from "./guided-missiles.mjs";

export const WEB_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:86});
const installed=item=>item?.system.location!=="cargo"&&!item?.system.onSidecar&&!item?.system.dropped;
export const laserWeb=item=>item?.type==="component"&&item.system.kind==="laserWeb"&&installed(item);
export const webCovered=(vehicle,side)=>bodyFacings(vehicle.design.body).includes(side)&&
  (vehicle.armor?.[side]?.value>0||vehicle.armor?.[side]?.metal>0);
export const workingWeb=(vehicle,item,side)=>laserWeb(item)&&item.system.mount===side&&
  item.system.durability.value>0&&webCovered(vehicle,side);
export const lostWebs=(vehicle,items)=>items.filter(item=>laserWeb(item)&&item.system.durability.value>0&&
  !webCovered(vehicle,item.system.mount)).map(item=>item.id);

export function responseWeapon(item) {
  if(item?.type!=="weapon"||!installed(item))return false;
  const data=item.system;
  return !data.personal&&(data.quantity??1)===1&&data.kind!=="grenadeLauncher"&&!guidedMissile(data)&&
    !data.thrownField&&!data.areaLight&&!data.smokeLine&&
    (["front","rear","left","right"].includes(data.mount)||
      (DROPPED_KINDS.includes(data.kind)&&["top","underbody"].includes(data.mount)));
}
export const webChoice=item=>responseWeapon(item)||(item?.type==="component"&&isComputerGunner(item)&&installed(item));

export function webWeapons(vehicle,items,side) {
  const ids=new Set();
  for(const web of items.filter(item=>workingWeb(vehicle,item,side))) {
    for(const id of web.system.linkMembers??[]) {
      const item=items.find(other=>other.id===id);
      if(!item||!webChoice(item)||item.system.durability.value<=0)continue;
      for(const weapon of isComputerGunner(item)?gunnerWeapons(items,item):[item])
        if(responseWeapon(weapon)&&weapon.system.durability.value>0)ids.add(weapon.id);
    }
  }
  return [...ids];
}

export const bodyLaserHit=hit=>hit.laser===true&&!hit.sidecar&&!hit.wheelDamage&&!hit.turret&&!hit.pod&&
  !hit.searchlight&&!hit.rack&&!hit.station&&!hit.carrier&&!hit.rider&&!hit.bedBox;
