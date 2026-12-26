// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";

// A plastic-core tire loses its rubber once it has taken this much damage (Compendium 1990 p. 54).
export const PLASTIC_CORE_STRIP=4;
// Whether a plastic-core tire is down to its core. A destroyed tire and a wheel shot off stay counted; a position whose
// tire was taken off whole does not, and a fresh tire fitted there ends it.
export const tireStripped=tire=>tire.max>0&&tire.max-tire.value>=PLASTIC_CORE_STRIP&&!(tire.missing&&!tire.wheelLost);

// A per-wheel list identifies plastic cores. A single flag still covers a uniform set.
export function tireCondition(tires,{family="car",activeSuspension=false,plasticCore=false}={}) {
  if(family==="boat"||family==="watercraft"||family==="hovercraft"||family==="helicopter")return {penalty:0,bare:[],lostWheels:[],stripped:false,immobilized:false};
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
  // Classic pp. 15, 59: even the first lost wheel in a pair changes HC.
  // A corner has one penalty; do not add tire loss on top of whole-wheel loss.
  const stripped=tires.some((tire,index)=>(Array.isArray(plasticCore)?plasticCore[index]:plasticCore)&&tireStripped(tire));
  const penalty=[...corners.values()].reduce((sum,pair)=>sum+(pair.some(tire=>tire.wheelLost)?(activeSuspension?2:3):pair.every(tire=>tire.missing||!tire.value)?2:0),0)+(stripped?1:0);
  return {penalty,bare,lostWheels,stripped,immobilized:lostWheels.length>=(family==="car"?2:1)};
}

export function tireLossEvents(before,after,options={}) {
  if(before.length!==after.length||before.some((tire,index)=>tire.corner!==after[index].corner))throw new Error("Resolve tire damage without changing wheel positions.");
  const old=tireCondition(before,options),current=tireCondition(after,options),changed=new Set(),wheelChanges=new Set();
  for(let index=0;index<before.length;index++) {
    const wheelLost=!before[index].wheelLost&&after[index].wheelLost;
    if(wheelLost)wheelChanges.add(before[index].corner);
    if(wheelLost||(before[index].value>0&&!before[index].missing&&(!after[index].value||after[index].missing)))changed.add(before[index].corner);
  }
  const hazards=[...changed].map(corner=>({corner,difficulty:current.bare.includes(corner)||options.activeSuspension&&wheelChanges.has(corner)?6:2}));
  return {stripped:current.stripped&&!old.stripped,classChange:old.penalty-current.penalty,handlingLost:current.bare.some(corner=>!old.bare.includes(corner)&&!(options.activeSuspension&&current.lostWheels.includes(corner)))||(!options.activeSuspension&&current.lostWheels.some(corner=>!old.lostWheels.includes(corner))),hazards,forcedCrash:!options.activeSuspension&&current.immobilized&&!old.immobilized};
}
