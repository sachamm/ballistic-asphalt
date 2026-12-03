// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";

export function tireCondition(tires,{family="car",activeSuspension=false}={}) {
  choice(family,["car","cycle","trike"],"vehicle family");
  const corners=new Map();
  for(const tire of tires) {
    finite(tire.value,"Tire durability",{min:0,integer:true});
    if(typeof tire.corner!=="string"||!tire.corner)throw new Error("Assign each tire to a wheel position.");
    if(!corners.has(tire.corner))corners.set(tire.corner,[]);
    corners.get(tire.corner).push(tire);
  }
  const bare=[...corners].filter(([,pair])=>pair.every(tire=>tire.wheelLost||tire.missing||!tire.value)).map(([corner])=>corner);
  const lostWheels=[...corners].filter(([,pair])=>pair.every(tire=>tire.wheelLost)).map(([corner])=>corner);
  return {penalty:bare.length*2+(activeSuspension?0:lostWheels.length),bare,lostWheels,immobilized:lostWheels.length>=(family==="car"?2:1)};
}

export function tireLossEvents(before,after,options={}) {
  if(before.length!==after.length||before.some((tire,index)=>tire.corner!==after[index].corner))throw new Error("Resolve tire damage without changing wheel positions.");
  const old=tireCondition(before,options),current=tireCondition(after,options),changed=new Set();
  for(let index=0;index<before.length;index++)if((!before[index].wheelLost&&after[index].wheelLost)||(before[index].value>0&&!before[index].missing&&(!after[index].value||after[index].missing)))changed.add(before[index].corner);
  const hazards=[...changed].map(corner=>({corner,difficulty:current.bare.includes(corner)?6:2}));
  return {classChange:old.penalty-current.penalty,handlingLost:current.bare.some(corner=>!old.bare.includes(corner)&&!(options.activeSuspension&&current.lostWheels.includes(corner)))||(!options.activeSuspension&&current.lostWheels.some(corner=>!old.lostWheels.includes(corner))),hazards,forcedCrash:!options.activeSuspension&&current.immobilized&&!old.immobilized};
}
