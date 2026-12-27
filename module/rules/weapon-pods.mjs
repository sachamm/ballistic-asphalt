// SPDX-License-Identifier: GPL-3.0-only
import {occupiesTurretPosition} from "./turrets.mjs";
// External weapon pods (Compendium 1990, pp. 82-84; issue #27): a matched pair of pods on the vehicle's sides.
// Their weapons take no room inside, fire forward or back, and are hit before the side armor when a die says so.
// Pure helpers only.
import {coveredWeaponSpace} from "./weapon-covers.mjs";
import {finite} from "./validation.mjs";
import {vehicleFamily,isRacingBody} from "./vehicles.mjs";
import {platformRocket} from "./turrets.mjs";
import {facingSurface} from "./armor-locations.mjs";
import {isTractorBody,isSemiTrailer,isSemiFlatbed} from "./big-rigs.mjs";

export const POD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:83});
export const POD_KIND="weaponPod";
export const POD_SIDES=Object.freeze(["left","right"]);
// One pod may sit on top in place of a turret (p. 83).
export const POD_TOP="top";
export const POD_MOUNTS=Object.freeze([...POD_SIDES,POD_TOP]);
// Price and weight of one pod by the spaces of weapons it holds.
export const POD_SIZES=Object.freeze({1:Object.freeze({cost:500,weight:150}),2:Object.freeze({cost:1000,weight:250}),3:Object.freeze({cost:2000,weight:400}),4:Object.freeze({cost:3000,weight:600}),
  // Catalog from Hell pp. 44, 91. No ordinary chassis has this capacity.
  5:Object.freeze({cost:4500,weight:750})});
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
// A pod torn off in a roll (p. 83) stays on the record with no damage points left: it is gone from the vehicle.
export const podWorking=item=>(data(item).durability?.value??1)>0;
export const workingPods=items=>installedPods(items).filter(podWorking);
export const workingPodOn=(items,side)=>{const pod=podOn(items,side);return pod&&podWorking(pod)?pod:null;};
// A roll tears off the pods on the side that lands, with the weapons in them (p. 83): the ids to mark destroyed.
export function podsTornOff(items,side) {
  const pod=POD_MOUNTS.includes(side)?workingPodOn(items,side):null;
  if(!pod)return [];
  return [pod,...podWeapons(items,side).filter(item=>(data(item).durability?.value??0)>0)].map(item=>item.id??item._id);
}
// Aiming at a side pod from its side is at -2; a miss by this much or less still strikes that side (p. 83).
export const POD_AIM_MODIFIER=-2;
export const POD_NEAR_MISS=2;
// What a shot aimed at a pod does: "pod" on a hit, "side" on a miss by one or two, otherwise "miss". `attack` is the
// attack's result; `clear` is whether the shot could have hit at all (in arc, in range, a clear line).
export function podAimOutcome(attack,clear=true) {
  if(attack.hit)return "pod";
  return clear&&attack.dice!==2&&attack.total>=attack.required-POD_NEAR_MISS?"side":"miss";
}
// Why a pod cannot be aimed at, or "". `side`: the facing asked for (long-body back halves map to their side);
// `seen`: the target's facing toward the firer.
export function podAimRefusal(items,side,seen) {
  const surface=facingSurface(side);
  if(!POD_SIDES.includes(surface))return "A weapon pod is aimed at on the target's left or right side.";
  if(surface!==seen)return "A weapon pod is aimed at from its own side of the target.";
  return workingPodOn(items,surface)?"":`The target has no weapon pod on its ${surface} side.`;
}
// An ejection system is $250 a pod (p. 83). A pod goes with the weapons in it.
export const POD_EJECTOR_COST=250;
// Side pods are linked and go together; a pod on top goes on its own. `group`: "sides" or "top".
export const POD_GROUPS=Object.freeze(["sides","top"]);
const inGroup=(pod,group)=>group===POD_TOP?data(pod).mount===POD_TOP:POD_SIDES.includes(data(pod).mount);
export const podEjectors=(items,group="sides")=>workingPods(items).filter(pod=>data(pod).ejector===true&&inGroup(pod,group));
const fittedEjector=(items,group)=>installedPods(items).some(pod=>data(pod).ejector===true&&inGroup(pod,group));
export const podEjectionGroup=items=>podEjectors(items,"sides").length?"sides":podEjectors(items,POD_TOP).length?POD_TOP:fittedEjector(items,"sides")||!fittedEjector(items,POD_TOP)?"sides":POD_TOP;
export const podEjectionRefusal=(items,group="sides")=>podEjectors(items,group).some(pod=>
  podWeapons(items,data(pod).mount).some(item=>data(item).kind==="rocketBooster"&&data(item).durability.value>0&&data(item).rocketSpent>0&&data(item).rocketSpent<data(item).weight))
  ?"Wait for the booster to burn out before ejecting its pod.":podEjectors(items,group).length?"":installedPods(items).some(pod=>data(pod).ejector===true&&inGroup(pod,group))?(group===POD_TOP?"The top weapon pod is already off the vehicle.":"The weapon pods are already off the vehicle."):(group===POD_TOP?"This vehicle has no top weapon pod with an ejection system.":"This vehicle has no weapon pod with an ejection system.");
export const podsEjected=(items,group="sides")=>podEjectors(items,group).flatMap(pod=>[pod,...podWeapons(items,data(pod).mount).filter(item=>(data(item).durability?.value??0)>0)]).map(item=>item.id??item._id);
export const podded=item=>(item.type==="weapon"||data(item).kind==="rocketBooster")&&POD_MOUNTS.includes(data(item).podSide)&&data(item).location!=="cargo";
export const podWeapons=(items,side)=>items.filter(item=>podded(item)&&data(item).podSide===side);
// The largest pod a body carries (p. 82's table): one space on a cycle, a subcompact, a compact and the light, medium
// and heavy trikes; two on the other cars, the pickup, the station wagon and the extra-heavy trike; three on a van,
// camper, minibus or ten-wheel truck cab/carrier; four on a 30-foot or 40-foot bus. Racing bodies are not
// in it.
export function bodyPodCapacity(body) {
  if(typeof body!=="string"||isRacingBody(body))return 0;
  if(vehicleFamily(body)==="cycle"||["subcompact","compact","trikeLight","trikeMedium","trikeHeavy","hoverOneMan","hoverSmall","heliOneMan"].includes(body))return 1;
  if(["van","camper","minibus","cabOverEngine","cabLongHood","hoverLarge","heliStandard"].includes(body)||isTractorBody(body))return 3;
  if(["bus30","bus40","hoverSmallCargo","hoverCargo","heliTransport"].includes(body)||(isSemiTrailer(body)&&!isSemiFlatbed(body)))return 4;
  return ["midsize","sedan","luxury","wagon","pickup","trikeXL","hoverStandard","heliSmall"].includes(body)?2:0;
}
// The price and weight of one pod with its armor. A rocket pod is half the price and weight and has no armor.
export function podConstruction(item) {
  const record=data(item),size=POD_SIZES[finite(record.capacity,"Pod size",{min:1,max:5,integer:true})];
  const points=finite(record.guardArmor?.max??0,"Pod armor",{min:0,integer:true});
  if(points>POD_ARMOR_MAX)throw new Error(`Pod armor exceeds its ${POD_ARMOR_WEIGHT_LIMIT} lb limit.`);
  if(record.rocketOnly&&points)throw new Error("A rocket pod carries no armor.");
  const share=record.rocketOnly?0.5:1;
  return {cost:size.cost*share+POD_ARMOR_COST*points+(record.ejector?POD_EJECTOR_COST:0),weight:size.weight*share+POD_ARMOR_WEIGHT*points};
}
// The pod is struck in place of the side when the die shows its spaces or less.
export function podIntercept(die,capacity) {
  finite(die,"Pod die",{min:1,max:6,integer:true});
  return die<=finite(capacity,"Pod size",{min:1,max:5,integer:true});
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
export const podHandlingLoss=items=>workingPods(items).filter(pod=>POD_SIDES.includes(data(pod).mount)).length===1?LONE_POD_HANDLING:0;

// What is wrong with a design's pods; an empty list when nothing is.
export const CYCLE_POD_TOP="A cycle carries weapon pods only as a pair, one on each side.";
export const CYCLE_POD_SIDECAR="A cycle with a sidecar cannot carry weapon pods.";
export function podErrors(items,body,{sidecar=""}={}) {
  const pods=installedPods(items),errors=[];
  const loose=items.filter(podded).filter(item=>!podOn(items,data(item).podSide));
  if(loose.length)errors.push("A weapon is recorded in a pod the vehicle does not have.");
  // A pod that was torn off or ejected took its weapons with it: a working weapon is not in one.
  if(items.some(item=>podded(item)&&(data(item).durability?.value??1)>0&&podOn(items,data(item).podSide)&&!workingPodOn(items,data(item).podSide)))errors.push("A working weapon is recorded in a pod that is off the vehicle.");
  if(items.some(item=>isPod(item)&&data(item).onSidecar))errors.push("Weapon pods on a sidecar are not allowed.");
  if(!pods.length)return errors;
  if(pods.some(item=>(data(item).quantity??1)!==1))errors.push("Record each weapon pod as a separate item.");
  if(pods.some(item=>!POD_MOUNTS.includes(data(item).mount)))errors.push("Mount a weapon pod on the left side, the right side or the top.");
  if(pods.some(item=>data(item).mount===POD_TOP)&&items.some(occupiesTurretPosition))errors.push("A weapon pod on top takes the place of a turret; the vehicle has one or the other.");
  if(POD_MOUNTS.some(side=>pods.filter(item=>data(item).mount===side).length>1))errors.push("Install only one weapon pod on each side.");
  const limit=bodyPodCapacity(body);
  if(vehicleFamily(body)==="cycle") {
    if(pods.some(item=>data(item).mount===POD_TOP))errors.push(CYCLE_POD_TOP);
    if(sidecar)errors.push(CYCLE_POD_SIDECAR);
  }
  if(!limit)errors.push("This body cannot carry weapon pods.");
  else if(pods.some(item=>(data(item).capacity??0)>limit))errors.push("Weapon pod size exceeded for this body.");
  const sides=pods.filter(item=>POD_SIDES.includes(data(item).mount));
  if(sides.length===2&&(data(sides[0]).capacity!==data(sides[1]).capacity||Boolean(data(sides[0]).rocketOnly)!==Boolean(data(sides[1]).rocketOnly)))errors.push("The two weapon pods of a pair must be the same size and kind.");
  if(sides.length===2&&Boolean(data(sides[0]).ejector)!==Boolean(data(sides[1]).ejector))errors.push("Both weapon pods of a pair carry an ejection system, or neither does.");
  for(const pod of pods)try{podConstruction(pod);}catch(error){if(!errors.includes(error.message))errors.push(error.message);}
  const carried=items.filter(item=>podded(item)&&podOn(items,data(item).podSide));
  for(const pod of pods) {
    const inside=podWeapons(items,data(pod).mount);
    if(inside.reduce((total,item)=>total+coveredWeaponSpace(data(item))*(data(item).quantity??1),0)>(data(pod).capacity??0)+1e-8&&!errors.includes("Weapon pod capacity exceeded."))errors.push("Weapon pod capacity exceeded.");
    if(data(pod).rocketOnly&&inside.some(item=>!platformRocket(item))&&!errors.includes("A rocket pod holds only rockets that are fired once."))errors.push("A rocket pod holds only rockets that are fired once.");
  }
  if(carried.some(item=>!["front","rear"].includes(data(item).mount??"front")))errors.push("A weapon in a pod fires to the front or to the rear.");
  const ways=group=>new Set(carried.filter(item=>(data(item).podSide===POD_TOP)===group).map(item=>data(item).mount??"front")).size;
  if(ways(false)>1)errors.push("All pod weapons on a vehicle fire the same way.");
  if(ways(true)>1)errors.push("The weapons in the top pod all fire the same way.");
  return errors;
}
// The sheet's rows.
export function podRows(items) {
  return POD_MOUNTS.map(side=>{const pod=podOn(items,side);return pod?{side,id:pod.id??pod._id,size:data(pod).capacity,rocketOnly:Boolean(data(pod).rocketOnly),armor:data(pod).guardArmor?.value??0,armorMax:data(pod).guardArmor?.max??0,
    gone:!podWorking(pod),ejector:Boolean(data(pod).ejector),used:podWeapons(items,side).reduce((total,item)=>total+coveredWeaponSpace(data(item))*(data(item).quantity??1),0)}:null;}).filter(Boolean);
}
