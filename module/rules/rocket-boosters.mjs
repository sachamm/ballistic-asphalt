// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), pp. 89, 91. The installed weight fixes both the charge and the price.
import {finite,choice} from "./validation.mjs";
import {podOn,workingPodOn,POD_MOUNTS} from "./weapon-pods.mjs";

export const BOOSTER_SOURCE={publication:"compendium-2e-1990",page:91};
export const boosterMounts=["rear","front","underbody","top"];
const limits={light:10,standard:20,heavy:30,extraHeavy:40};
const data=item=>item.system??item;
export const booster=item=>item?.type==="component"&&data(item).kind==="rocketBooster"&&data(item).location!=="cargo";
export const remaining=item=>data(item).weight-(data(item).rocketSpent??0);
export const burning=item=>booster(item)&&remaining(item)>0&&data(item).rocketSpent>0&&data(item).durability.value>0;
export const volatileBooster=item=>booster(item)&&remaining(item)>0&&data(item).durability.value>0;

export function rocketDesign({weight,burn,mount,podSide=""}) {
  finite(weight,"Booster weight",{integer:true,min:10,max:10000});
  finite(burn,"Fuel per turn",{integer:true,min:1,max:weight});
  if(weight%10||weight%burn)throw new Error("Buy multiples of 10 lb and divide the charge into equal burns.");
  choice(mount,boosterMounts,"booster facing");
  choice(podSide,["",...POD_MOUNTS],"weapon pod");
  if(podSide&&["top","underbody"].includes(mount))throw new Error("A pod booster must fire forward or backward.");
  const spaces=Math.ceil(weight/100);
  return {weight,rocketBurn:burn,mount,podSide,cost:5*weight,spaces,durability:{value:spaces,max:spaces}};
}

const paired=(item,items)=>["left","right"].includes(data(item).podSide)&&["left","right"].every(side=>podOn(items,side));
const designKey=item=>{
  const {weight,rocketBurn,mount}=data(item);
  return [weight,rocketBurn,mount].join("/");
};
function pairs(items) {
  const keys=side=>items.filter(i=>booster(i)&&data(i).podSide===side).map(designKey).sort().join(",");
  return keys("left")===keys("right");
}
export function boosterErrors(items) {
  const errors=[];
  for(const item of items.filter(booster)) {
    const d=data(item);
    try {
      const plan=rocketDesign({...d,burn:d.rocketBurn});
      if((d.rocketSpent??0)<0||(d.rocketSpent??0)>d.weight||(d.rocketSpent??0)%d.rocketBurn)errors.push("Check the spent rocket charge.");
      if(d.onSidecar||(d.quantity??1)!==1||d.cost!==plan.cost||d.spaces!==plan.spaces||d.durability?.max!==plan.spaces)
        errors.push("Install each booster separately with its rated cost, space and durability.");
      if(d.podSide&&data(podOn(items,d.podSide)??{}).rocketOnly)errors.push("Boosters require a general weapon pod.");
    } catch(error){errors.push(error.message);}
  }
  if(items.some(i=>booster(i)&&paired(i,items))&&!pairs(items))errors.push("Match the booster's weight, burn and facing in both side pods.");
  return errors;
}

export function frameRisk(chassis,mph) {
  choice(chassis,Object.keys(limits),"chassis");
  const excess=mph-limits[chassis];
  if(excess<=0)return 0;
  if(limits[chassis]<=20)return excess<=10?3:6;
  return excess<=10?2:excess<=20?3:6;
}

// At steep pitch the axes exchange roles. Positive pitch puts the nose up.
export function impulse({weight,burn,mount,pitch=0,ground=false,uneven=false,continuing=false}) {
  finite(weight,"Vehicle weight",{min:1});
  finite(burn,"Burn",{min:1});
  choice(mount,boosterMounts,"booster facing");
  const mph=1000*burn/weight;
  if(mph<10&&!continuing&&!uneven)throw new Error("The selected burn must deliver at least 10 mph.");
  const angle=((pitch%360)+540)%360-180,steep=Math.abs(angle)>45;
  const jet=["top","underbody"].includes(mount);
  const sign=["rear","underbody"].includes(mount)?1:-1;
  const vertical=steep!==jet;
  const direction=sign*(steep?(jet?-1:1)*Math.sign(angle):1);
  const climb=vertical?direction*Math.max(0,mph-(ground?20:0))/40:0;
  return {mph,vertical,climb,delta:vertical?0:direction*2.5*Math.round(mph/2.5),
    hazard:Math.ceil(mph/10)*(uneven?3:1)};
}

export function readyRocket(item,items) {
  const d=data(item);
  return volatileBooster(item)&&!d.onSidecar&&(!d.podSide||Boolean(workingPodOn(items,d.podSide)));
}

// A paired installation fires as one. Separate body units on the same facing may start together.
export function selectRockets(items,ids) {
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw new Error("Select unused boosters.");
  const selected=ids.map(id=>items.find(i=>i.id===id&&booster(i)));
  if(selected.some(i=>!i||!readyRocket(i,items)||data(i).rocketSpent))throw new Error("Choose intact, unused boosters.");
  // Identical pairs use installation order within the two pods. Keep spent and
  // damaged units in that ordering so a surviving unit never changes partners.
  for(const item of selected.filter(i=>paired(i,items))) {
    const side=data(item).podSide;
    const matching=place=>items.filter(i=>booster(i)&&data(i).podSide===place&&designKey(i)===designKey(item));
    const partner=matching(side==="left"?"right":"left")[matching(side).indexOf(item)];
    if(!partner||!readyRocket(partner,items)||data(partner).rocketSpent)
      throw new Error("Both members of the selected booster pair must be ready.");
    if(!selected.includes(partner))selected.push(partner);
  }
  if(new Set(selected.map(i=>data(i).mount)).size!==1)throw new Error("Select boosters on one facing.");
  return selected;
}

export const unevenThrust=(items,active)=>active.some(i=>paired(i,items)&&["left","right"].some(side=>!workingPodOn(items,side)));
