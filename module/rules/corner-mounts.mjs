// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 pp. 31–33, 54–55, 64 and 79. Corners are weapon locations,
// never extra armor faces. A hit through either plate reaches the same Item.
import {coveredWeaponSpace} from "./weapon-covers.mjs";
import {isLongBody} from "./armor-locations.mjs";
import {isBusBody,isTruckCab,isOversizedBody} from "./oversized.mjs";
import {isSemiTrailer,isSemiFlatbed} from "./big-rigs.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {DROPPED_KINDS} from "./equipment.mjs";
import {cloudStreamer} from "./smoke-rockets.mjs";
import {spikePlate} from "./hazards.mjs";
import {counterPoint,inArc} from "./geometry.mjs";

const corners={
  frontLeft:{end:"front",side:"left",angle:315},
  frontRight:{end:"front",side:"right",angle:45},
  rearLeft:{end:"rear",side:"left",angle:225},
  rearRight:{end:"rear",side:"right",angle:135}
};
export const CORNERS=Object.freeze(Object.keys(corners));
export const isCorner=mount=>Object.hasOwn(corners,mount);
export const rearCorner=mount=>isCorner(mount)&&corners[mount].end==="rear";
export const cornerLabel=mount=>`${corners[mount].end} ${corners[mount].side} corner`;
export function cornerMounts(body,bed) {
  if(!body||vehicleFamily(body)!=="car"||isSemiFlatbed(body))return [];
  return CORNERS.filter(mount=>rearCorner(mount)?!isTruckCab(body)||Boolean(bed):!isBusBody(body)&&!isSemiTrailer(body));
}
export function cornerErrors(items,body,bed) {
  const used=new Map(),errors=[],limit=isOversizedBody(body)?4:2;
  for(const item of items) {
    const data=item.system??item,{mount}=data;
    if(item.type!=="weapon"||data.location==="cargo"||!isCorner(mount))continue;
    if(!cornerMounts(body,bed).includes(mount)||data.onSidecar||data.podSide)
      errors.push(`This installation cannot use the ${cornerLabel(mount)}.`);
    if(data.discharger||spikePlate(data.kind,data.fieldLoad)||!(DROPPED_KINDS.includes(data.kind)||cloudStreamer(data)))
      errors.push("Only dropped weapons and gas streamers can use corners. Keep dischargers on a facing and spike plates underneath.");
    used.set(mount,(used.get(mount)??0)+coveredWeaponSpace(data)*(data.quantity??1));
  }
  for(const [mount,space] of used)if(space>limit)errors.push(`The ${cornerLabel(mount)} holds at most ${limit} weapon spaces.`);
  return errors;
}
export function weaponOnFace(mount,face,body) {
  if(!isCorner(mount))return mount===face;
  const {end,side}=corners[mount];
  return face===end||face===(end==="rear"&&isLongBody(body)?side+"Back":side);
}

// A moving field trails from the mounted end in the direction opposite travel.
// At rest, meet the vehicle corner to corner. Automatic drops trail centrally.
export function cornerDrop({pose,length,width},mount,speed,field,automatic=false) {
  const {end,side}=corners[mount],travel=speed<0?-1:1,sign=end==="front"?1:-1;
  if(automatic)return counterPoint(pose,-travel*(length+field.length)/2);
  const forward=sign*length/2+(speed===0?sign:-travel)*field.length/2;
  return counterPoint(pose,forward,(side==="left"?-1:1)*(width+field.width)/2);
}

// Use the outward quadrant for hand aiming. On automatic the stream bisects it.
export function cornerStream({pose,length,width},mount,toward,automatic) {
  const {end,side,angle}=corners[mount];
  const origin=counterPoint(pose,(end==="front"?1:-1)*length/2,(side==="right"?1:-1)*width/2);
  const aim={...origin,rotation:pose.rotation+angle};
  if(!automatic&&!inArc(aim,toward,"front"))throw new Error("Aim outward from the weapon's corner.");
  return {origin,point:automatic?counterPoint(aim,1):toward};
}
