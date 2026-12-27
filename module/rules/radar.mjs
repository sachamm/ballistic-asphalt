// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990) p. 90. A search returns range and bearing only. A
// targeting or homing lock is a separate event and can trigger a screen.
import {SENSORS,workingSensors} from "./vehicle-sensors.mjs";
import {radarBearing,detectorFitted} from "./guided-missiles.mjs";
import {lineCrossesPolygon} from "./arena-walls.mjs";
import {pointInPolygon} from "./terrain.mjs";
import {installedWorking} from "./equipment.mjs";
import {responseWeapon} from "./laser-web.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";

export const INCHES_PER_MILE=5280/FEET_PER_INCH;
export const radarMiles=items=>Math.max(0,...workingSensors(items).map(kind=>SENSORS[kind].miles??0));

// Clip the path to the obstacle's elevation band before crossing its
// footprint. Coordinates are tabletop inches and heights are in feet.
export function radarBlocked(from,to,solids) {
  const dz=to.z-from.z;
  const at=t=>({x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t});
  return solids.some(({region,range})=>{
    if(region.kind!=="fixedObstacle"||region.wall==="low")return false;
    const bottom=range?.bottom??-Infinity,top=range?.top??Infinity;
    if(Math.max(from.z,to.z)<bottom||Math.min(from.z,to.z)>=top)return false;
    const a=dz?(bottom-from.z)/dz:0,b=dz?(top-from.z)/dz:1;
    const first=at(Math.max(0,Math.min(a,b))),last=at(Math.min(1,Math.max(a,b)));
    if(first.x===last.x&&first.y===last.y)return pointInPolygon(first,region.points);
    return lineCrossesPolygon(first,last,region.points);
  });
}

export function radarBlip(from,to,miles,solids) {
  const range=Math.hypot(to.x-from.x,to.y-from.y,(to.z-from.z)/FEET_PER_INCH);
  if(!Number.isFinite(range)||range>miles*INCHES_PER_MILE||radarBlocked(from,to,solids))return null;
  return {range,bearing:radarBearing(from,to)};
}

// One search per scanner per phase. A repeated click must not reroll a
// jammer. Keep only the scanner IDs, never target identities or returns.
export function recordSweep(previous,phase,scanner) {
  const scanners=previous?.phase===phase?previous.scanners:[];
  if(scanners.includes(scanner))throw new Error("This vehicle has scanned already. Wait for the next phase.");
  return {phase,scanners:[...scanners,scanner]};
}

export function radarReport(miles,blips) {
  const lines=[...blips].sort((a,b)=>a.range-b.range||a.bearing-b.bearing).map(({range,bearing})=>
    Number(range.toFixed(2))+" inches ("+Number((range/INCHES_PER_MILE).toFixed(3))+" mi), "+
    (bearing===null?"same map position":bearing+" degrees"));
  return "Radar, "+miles+" mi. "+(lines.length?"Blips clockwise from north: "+lines.join("; ")+".":"No blips.");
}

// Both electric plants and gas engines are plant items. Unlike the
// transmitter, the detector has no continuous power-unit load (p. 90).
export const detectorOnline=items=>detectorFitted(items)&&installedWorking(items,"plant");
export const radarLink=item=>item?.type==="component"&&item.system.kind==="radarLink"&&
  item.system.location!=="cargo"&&!item.system.onSidecar&&(item.system.quantity??1)===1;
// A weapon whose rockets home on radar aims itself, so any mount will do; it answers no lock with a blind shot.
export const radarSeeker=item=>item?.type==="weapon"&&item.system.radarSeeking===true&&item.system.location!=="cargo"&&!item.system.personal;
export const radarWeaponId=link=>link.system.linkMembers?.length===1?link.system.linkMembers[0]:"";

export function radarConnection(vehicle,items,link,id) {
  if(!radarLink(link))throw new Error("Choose one installed radar detector link.");
  if(id==="")return [];
  if(link.system.durability.value<=0)throw new Error("Repair the radar detector link first.");
  if(!detectorFitted(items))throw new Error("Fit a working radar detector first.");
  const weapon=items.find(item=>item.id===id);
  if(!radarSeeker(weapon)&&!responseWeapon(weapon,vehicle,items))throw new Error("Choose an installed weapon that can fire without aiming.");
  if(items.some(other=>other!==link&&radarLink(other)&&radarWeaponId(other)===id))
    throw new Error("This weapon already has a detector link.");
  return [id];
}

export function radarResponses(vehicle,items) {
  if(vehicle.destroyed||!detectorOnline(items))return [];
  const ids=new Set(items.filter(item=>radarLink(item)&&item.system.durability.value>0).map(radarWeaponId));
  return items.filter(item=>ids.has(item.id)&&!radarSeeker(item)&&responseWeapon(item,vehicle,items)&&
    item.system.durability.value>0&&!item.system.automatic).map(item=>item.id);
}
