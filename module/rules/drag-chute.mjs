// SPDX-License-Identifier: GPL-3.0-only
// 2036 Update p. 38. A released chute leaves one stationary counter.
import {vehicleFamily} from "./vehicles.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {counterPoint,counterCorners,overlaps} from "./geometry.mjs";
import {requireAllowedSource} from "./publications.mjs";

export const CHUTE_SOURCE=Object.freeze({publication:"catalog-2036-1986",page:38});
export const isChute=data=>["dragChute","fireproofChute"].includes(data?.kind)&&data.location!=="cargo";
export function chuteErrors({body="midsize",reversed,items=[]}) {
  const units=items.map(item=>item.system??item).filter(isChute);
  if(!units.length)return [];
  if(units.length>1||(units[0].quantity??1)!==1||units[0].mount!=="rear"||units[0].onSidecar)
    return ["Fit one drag chute to the rear only."];
  const family=vehicleFamily(body);
  return isOversizedBody(body)||!(family==="car"||family==="trike"&&!reversed)?
    ["Drag chutes fit cars, standard trikes and car trailers."]:[];
}
export const liveChute=items=>items.find(({system:d})=>isChute(d)&&d.durability.value>0&&d.chuteState!=="detached");
export const openChute=items=>liveChute(items)?.system.chuteState==="open";
export function targetChute(actor) {
  const item=actor?.type==="vehicle"&&liveChute(actor.items.contents);
  if(!item)throw new Error("Select a vehicle with an intact drag chute.");
  return {id:item.id,open:item.system.chuteState==="open"};
}
export const chuteBraking=speed=>speed>150?60:speed>=100?40:0;
export function chuteSpace({pose,length,width}) {
  const at=counterPoint(pose,-length/2-2),center={...pose,...counterPoint(pose,-length/2-1)};
  const corners=counterCorners(center,2,width);
  return {at,center,width,corners,blockedBy:other=>overlaps(corners,counterCorners(other.pose,other.length,other.width))};
}
export function repackPlan(item,publications) {
  if(!isChute(item?.system)||item.system.chuteState==="packed"||item.system.durability.value<=0)
    throw new Error("Choose an intact open or recovered drag chute.");
  requireAllowedSource(item.name,CHUTE_SOURCE,publications);
  return {label:"Repack "+item.name,patches:[{_id:item.id??item._id,system:{chuteState:"packed"}}],
    base:0,surcharge:0,total:0,difficulty:"easy",minutes:5};
}
