// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";

// Tire-only loss. Whole-wheel destruction has a separate rule, Classic p. 15.
export function tireCondition(tires) {
  const corners=new Map();
  for(const tire of tires) {
    finite(tire.value,"Tire durability",{min:0,integer:true});
    if(typeof tire.corner!=="string"||!tire.corner)throw new Error("Assign each tire to a wheel position.");
    if(!corners.has(tire.corner))corners.set(tire.corner,[]);
    corners.get(tire.corner).push(tire);
  }
  const bare=[...corners].filter(([,pair])=>pair.every(tire=>tire.missing||!tire.value)).map(([corner])=>corner);
  return {penalty:bare.length*2,bare};
}

export function tireLossEvents(before,after) {
  if(before.length!==after.length||before.some((tire,index)=>tire.corner!==after[index].corner))throw new Error("Resolve tire damage without changing wheel positions.");
  const old=tireCondition(before),current=tireCondition(after),changed=new Set();
  for(let index=0;index<before.length;index++)if(before[index].value>0&&!before[index].missing&&(!after[index].value||after[index].missing))changed.add(before[index].corner);
  const hazards=[...changed].map(corner=>({corner,difficulty:current.bare.includes(corner)?6:2}));
  return {classChange:old.penalty-current.penalty,handlingLost:current.bare.some(corner=>!old.bare.includes(corner)),hazards};
}
