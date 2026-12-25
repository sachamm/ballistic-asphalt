// SPDX-License-Identifier: GPL-3.0-only
// External weapon pods (Compendium 1990, pp. 82-84; issue #27): a matched pair of pods on the vehicle's sides.
// Their weapons take no room inside, fire forward or back, and are hit before the side armor when a die says so.
// Pure helpers only.
import {finite} from "./validation.mjs";
import {vehicleFamily,isRacingBody} from "./vehicles.mjs";
import {platformRocket} from "./turrets.mjs";

export const POD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:83});
export const POD_KIND="weaponPod";
export const POD_SIDES=Object.freeze(["left","right"]);
// Price and weight of one pod by the spaces of weapons it holds.
export const POD_SIZES=Object.freeze({1:Object.freeze({cost:500,weight:150}),2:Object.freeze({cost:1000,weight:250}),3:Object.freeze({cost:2000,weight:400}),4:Object.freeze({cost:3000,weight:600})});
// Pod armor, a point; and the most one pod's armor may weigh.
export const POD_ARMOR_COST=10;
export const POD_ARMOR_WEIGHT=4;
export const POD_ARMOR_WEIGHT_LIMIT=40;
export const POD_ARMOR_MAX=Math.floor(POD_ARMOR_WEIGHT_LIMIT/POD_ARMOR_WEIGHT);
// A vehicle carrying a pod loses this share of its top speed.
export const POD_SPEED_FACTOR=0.9;
// With only one pod of a pair the vehicle handles this much worse.
export const LONE_POD_HANDLING=3;

const data=item=>item.system??item;
export const isPod=item=>data(item).kind===POD_KIND;
export const installedPods=items=>items.filter(item=>isPod(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const podOn=(items,side)=>installedPods(items).find(item=>data(item).mount===side)??null;
export const podded=item=>item.type==="weapon"&&POD_SIDES.includes(data(item).podSide)&&data(item).location!=="cargo";
export const podWeapons=(items,side)=>items.filter(item=>podded(item)&&data(item).podSide===side);
// The largest pod a body carries (p. 82's table): one space on a subcompact, a compact and the light, medium and
// heavy trikes; two on the other cars, the pickup, the station wagon and the extra-heavy trike; three on a van or
// camper. The table gives a cycle a one-space pod, which is not supported yet; racing bodies are not in it.
export function bodyPodCapacity(body) {
  if(typeof body!=="string"||vehicleFamily(body)==="cycle"||isRacingBody(body))return 0;
  if(["subcompact","compact","trikeLight","trikeMedium","trikeHeavy"].includes(body))return 1;
  if(["van","camper"].includes(body))return 3;
  return ["midsize","sedan","luxury","wagon","pickup","trikeXL"].includes(body)?2:0;
}
// The price and weight of one pod with its armor. A rocket pod is half the price and weight and has no armor.
export function podConstruction(item) {
  const record=data(item),size=POD_SIZES[finite(record.capacity,"Pod size",{min:1,max:4,integer:true})];
  const points=finite(record.guardArmor?.max??0,"Pod armor",{min:0,integer:true});
  if(points>POD_ARMOR_MAX)throw new Error(`Pod armor exceeds its ${POD_ARMOR_WEIGHT_LIMIT} lb limit.`);
  if(record.rocketOnly&&points)throw new Error("A rocket pod carries no armor.");
  const share=record.rocketOnly?0.5:1;
  return {cost:size.cost*share+POD_ARMOR_COST*points,weight:size.weight*share+POD_ARMOR_WEIGHT*points};
}
// The pod is struck in place of the side when the die shows its spaces or less.
export function podIntercept(die,capacity) {
  finite(die,"Pod die",{min:1,max:6,integer:true});
  return die<=finite(capacity,"Pod size",{min:1,max:4,integer:true});
}
// Damage to a struck pod: its armor first, then its weapons in the order listed, then whatever is left goes on to
// the vehicle's side. `weapons`: [{id,value}] with each weapon's remaining damage points.
export function podDamage(amount,{armor=0,weapons=[]}={}) {
  let left=finite(amount,"Damage",{min:0,integer:true});
  const armorLost=Math.min(left,finite(armor,"Pod armor",{min:0,integer:true}));left-=armorLost;
  const changes=[];
  for(const weapon of weapons) {
    if(!left)break;
    const taken=Math.min(left,Math.max(0,weapon.value));
    if(taken){changes.push({id:weapon.id,value:weapon.value-taken});left-=taken;}
  }
  return {armorLost,changes,remaining:left};
}
export const podTopSpeed=speed=>Math.floor(speed*POD_SPEED_FACTOR/2.5+1e-8)*2.5;
// Handling lost to an unmatched pod.
export const podHandlingLoss=items=>installedPods(items).length===1?LONE_POD_HANDLING:0;

// What is wrong with a design's pods; an empty list when nothing is.
export function podErrors(items,body) {
  const pods=installedPods(items),errors=[];
  const loose=items.filter(podded).filter(item=>!podOn(items,data(item).podSide));
  if(loose.length)errors.push("A weapon is recorded in a pod the vehicle does not have.");
  if(items.some(item=>isPod(item)&&data(item).onSidecar))errors.push("Weapon pods on a sidecar are not allowed.");
  if(!pods.length)return errors;
  if(pods.some(item=>(data(item).quantity??1)!==1))errors.push("Record each weapon pod as a separate item.");
  if(pods.some(item=>!POD_SIDES.includes(data(item).mount)))errors.push("Mount a weapon pod on the left or the right side.");
  if(POD_SIDES.some(side=>pods.filter(item=>data(item).mount===side).length>1))errors.push("Install only one weapon pod on each side.");
  const limit=bodyPodCapacity(body);
  if(!limit)errors.push("This body cannot carry weapon pods.");
  else if(pods.some(item=>(data(item).capacity??0)>limit))errors.push("Weapon pod size exceeded for this body.");
  if(pods.length===2&&(data(pods[0]).capacity!==data(pods[1]).capacity||Boolean(data(pods[0]).rocketOnly)!==Boolean(data(pods[1]).rocketOnly)))errors.push("The two weapon pods of a pair must be the same size and kind.");
  for(const pod of pods)try{podConstruction(pod);}catch(error){if(!errors.includes(error.message))errors.push(error.message);}
  const carried=items.filter(item=>podded(item)&&podOn(items,data(item).podSide));
  for(const pod of pods) {
    const inside=podWeapons(items,data(pod).mount);
    if(inside.reduce((total,item)=>total+(data(item).spaces??0)*(data(item).quantity??1),0)>(data(pod).capacity??0)+1e-8&&!errors.includes("Weapon pod capacity exceeded."))errors.push("Weapon pod capacity exceeded.");
    if(data(pod).rocketOnly&&inside.some(item=>!platformRocket(item))&&!errors.includes("A rocket pod holds only rockets that are fired once."))errors.push("A rocket pod holds only rockets that are fired once.");
  }
  if(carried.some(item=>!["front","rear"].includes(data(item).mount??"front")))errors.push("A weapon in a pod fires to the front or to the rear.");
  if(new Set(carried.map(item=>data(item).mount??"front")).size>1)errors.push("All pod weapons on a vehicle fire the same way.");
  return errors;
}
// The sheet's rows.
export function podRows(items) {
  return POD_SIDES.map(side=>{const pod=podOn(items,side);return pod?{side,id:pod.id??pod._id,size:data(pod).capacity,rocketOnly:Boolean(data(pod).rocketOnly),armor:data(pod).guardArmor?.value??0,armorMax:data(pod).guardArmor?.max??0,
    used:podWeapons(items,side).reduce((total,item)=>total+(data(item).spaces??0)*(data(item).quantity??1),0)}:null;}).filter(Boolean);
}
