// SPDX-License-Identifier: GPL-3.0-only
// Truck Stop, boarding vehicles. The point of contact stays fixed in the vehicle's own axes.
import {isBusBody,isTruckCab} from "./oversized.mjs";
import {isTractorBody,isSemiTrailer} from "./big-rigs.mjs";
import {counterPoint} from "./geometry.mjs";
import {finite} from "./validation.mjs";

export function roofPosition({pose,length,width},point,{nearest=false}={}) {
  const dx=point.x-pose.x,dy=point.y-pose.y,angle=pose.rotation*Math.PI/180;
  const forward=dx*Math.sin(angle)-dy*Math.cos(angle),right=dx*Math.cos(angle)+dy*Math.sin(angle);
  // A jump or climb can start outside the footprint. Land on the nearest edge in that case.
  if(nearest)return {forward:Math.max(-length/2,Math.min(length/2,forward)),right:Math.max(-width/2,Math.min(width/2,right))};
  return Math.abs(forward)<=length/2+1e-8&&Math.abs(right)<=width/2+1e-8?{forward,right}:null;
}

export function roofCheck({body,bed,speed,weather,forward,length},dice) {
  finite(dice,"Drop roll",{min:2,max:12,integer:true});
  const mph=Math.abs(finite(speed,"Vehicle speed"));
  const cab=isTruckCab(body),onBed=cab&&bed&&forward<length/2-0.5;
  const target=isBusBody(body)?4:isSemiTrailer(body)?(body==="semiTanker"?6:4):onBed?(bed==="tank"?6:4):cab||isTractorBody(body)?5:
    ["van","pickup","camper","minibus"].includes(body)?6:["compact","subcompact"].includes(body)?8:7;
  // Continue the stated speed bands by two per further 10 mph.
  const penalty=(mph<20?0:mph<35?1:3+2*Math.floor((mph-35)/10))+(weather&&weather!=="clear"?1:0);
  return {target,penalty,success:dice-penalty>=target,noticeRoll:isBusBody(body)};
}

// Clear the rear of the counter, including a diagonal pedestrian square.
export function behindRoof({pose,length}) {
  const angle=pose.rotation*Math.PI/180;
  const half=0.125*(Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle)));
  return counterPoint(pose,-length/2-half);
}
