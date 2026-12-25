// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {vehicleFamily,wheelPositions} from "./vehicles.mjs";

// A decoy shroud or hub (Compendium 1990 p. 86): it looks real, stops no damage, is lost to the first shot that
// meets it, need not be of the vehicle's armor type and does not change handling. One point of "armor" marks it whole.
export const DECOY_GUARD=Object.freeze({source:Object.freeze({publication:"compendium-2e-1990",page:86}),cost:2,weight:1});
export const isDecoyGuard=item=>(item?.system??item)?.guardFake===true;

export function wheelguardProfile(design,corner) {
  const family=vehicleFamily(design.body),cycle=family==="cycle"||(family==="trike"&&["front","rear"].includes(corner));
  return {cycle,weightPerPoint:cycle?2:4,weightLimit:cycle?20:40,interception:cycle?5:4,
    handlingPenalty:corner.startsWith("front")&&(family==="car"||(family==="trike"&&design.reversed))?1:0};
}

export function wheelguardConstruction(design,data,factors=[1,1]) {
  const wheels=design.wheels??(vehicleFamily(design.body)==="cycle"?2:vehicleFamily(design.body)==="trike"?3:4);
  if(!wheelPositions(design,wheels).includes(data.guardCorner))throw new Error("Assign the wheelguard to an existing wheel position.");
  if(isDecoyGuard(data)) {
    if((data.guardArmor?.max??0)!==1||(data.guardMetal?.max??0)!==0)throw new Error("A decoy shroud carries no armor.");
    return {...wheelguardProfile(design,data.guardCorner),handlingPenalty:0,weight:DECOY_GUARD.weight,cost:DECOY_GUARD.cost};
  }
  if((data.armorType??"plastic")!==(design.armorType??"plastic"))throw new Error("Wheelguard material must match the vehicle armor material.");
  const plastic=finite(data.guardArmor?.max??0,"Installed wheelguard armor",{min:0,integer:true}),metal=finite(data.guardMetal?.max??0,"Installed wheelguard metal",{min:0,integer:true});
  if(plastic+metal===0)throw new Error("Install at least one wheelguard armor point.");
  const profile=wheelguardProfile(design,data.guardCorner),weight=profile.weightPerPoint*(plastic*factors[1]+metal*5);
  if(weight>profile.weightLimit+1e-8)throw new Error(`Wheelguard armor exceeds its ${profile.weightLimit} lb limit.`);
  return {...profile,weight,cost:10*(plastic*factors[0]+metal*metalFactors(design.metalFinish)[0])};
}

export function workingWheelguards(items) {
  return items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.durability.value>0&&item.system.guardRaised!==false&&((item.system.guardArmor?.value??0)+(item.system.guardMetal?.value??0)>0));
}

export function wheelguardIntercept(design,corner,dice) {
  finite(dice,"Wheelguard interception die",{min:1,max:6,integer:true});
  return dice<=wheelguardProfile(design,corner).interception;
}

export function wheelguardPair(items,ids,design) {
  if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2)throw new Error("Choose two different wheelguards for the retractable pair.");
  const guards=ids.map(id=>items.find(item=>(item.id??item._id)===id));
  if(guards.some(item=>!item||item.system.kind!=="wheelguard"||item.system.location==="cargo"||!item.system.guardConfigured))throw new Error("Choose installed, configured wheelguards.");
  const corners=guards.map(item=>item.system.guardCorner).sort();
  if(!["front","rear"].some(axle=>corners[0]===`${axle}-left`&&corners[1]===`${axle}-right`))throw new Error("A retractable pair must cover the left and right wheels of one axle.");
  const family=vehicleFamily(design.body);
  if(family==="cycle"||(family==="trike"&&corners[0].startsWith(design.reversed?"rear":"front")))throw new Error("This wheel location cannot carry a retractable pair.");
  return guards;
}

export function operationalWheelguardPair(items,actuator,design) {
  if(!actuator||actuator.system.kind!=="guardActuator"||actuator.system.location==="cargo"||actuator.system.durability.value<=0)throw new Error("Actuator unavailable.");
  const guards=wheelguardPair(items,actuator.system.guardMembers,design);
  if(guards.some(guard=>guard.system.durability.value<=0))throw new Error("Replace the destroyed wheelguard before operating this pair.");
  return guards;
}
