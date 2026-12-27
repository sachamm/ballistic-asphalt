// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {vehicleFamily,wheelPositions} from "./vehicles.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_ARMOR_TYPES,DELUXE_WHEELGUARD_MAX_POINTS,deluxeRetractableWheelguardSpec,deluxeWheelguardConstruction} from "./deluxe/construction-light.mjs";

// A decoy shroud or hub (Compendium 1990 p. 86): it looks real, stops no damage, is lost to the first shot that
// meets it, need not be of the vehicle's armor type and does not change handling. One point of "armor" marks it whole.
export const DECOY_GUARD=Object.freeze({source:Object.freeze({publication:"compendium-2e-1990",page:86}),cost:2,weight:1});
export const isDecoyGuard=item=>(item?.system??item)?.guardFake===true;

export function wheelguardProfile(design,corner) {
  const family=vehicleFamily(design.body),cycle=family==="cycle"||(family==="trike"&&["front","rear"].includes(corner));
  return {cycle,weightPerPoint:cycle?2:4,weightLimit:cycle?20:40,interception:cycle?5:4,
    // Wheelguards never change an oversized vehicle's handling (Compendium 1990 p. 60).
    handlingPenalty:!isOversizedBody(design.body)&&corner.startsWith("front")&&(family==="car"||(family==="trike"&&design.reversed))?1:0};
}
// A bus takes up to three wheelguards a side (Compendium 1990 p. 64): one at the front wheel and one for each of the
// two pairs at the back. Its eight back tires stand at the two back corners, so each back corner takes two guards.
export const guardsAtPosition=(design,corner)=>isOversizedBody(design?.body??"")&&String(corner).startsWith("rear")?2:1;
const record=item=>item?.system??item;
const fittedAt=(items,corner)=>items.filter(item=>record(item).kind==="wheelguard"&&record(item).location!=="cargo"&&record(item).guardCorner===corner);
export const GUARD_POSITION_FULL="This wheel position already has a wheel guard.";
export const GUARD_PAIRS_FULL="Both pairs of wheels at this corner already have a wheel guard.";
// Which pair of wheels at its corner a wheelguard covers, kept on the guard itself (`guardSlot`): 0 for the only
// pair, or on a bus's back corner 0 for the pair nearer the front and 1 for the pair behind it. A guard keeps its
// pair when another at its corner is destroyed, taken off or replaced.
export const guardPair=guard=>Number(record(guard).guardSlot)||0;
// The first pair at a position that has no wheelguard, or -1 when every pair has one. `exceptId` leaves out the
// guard being moved.
export function freeGuardSlot(design,items,corner,exceptId) {
  const taken=new Set(fittedAt(items,corner).filter(item=>exceptId==null||(item.id??item._id)!==exceptId).map(guardPair));
  for(let slot=0;slot<guardsAtPosition(design,corner);slot++)if(!taken.has(slot))return slot;
  return -1;
}
// The pair a wheelguard takes when it is fitted or set at a corner: its own when the corner has that pair and no
// other guard holds it, otherwise the first pair there with no guard (the first pair when all are taken, which the
// designer then lists as a problem).
export function seatedGuardSlot(design,items,guard,corner=record(guard).guardCorner) {
  const id=guard.id??guard._id,own=guardPair(guard),others=fittedAt(items,corner).filter(item=>item!==guard&&(id==null||(item.id??item._id)!==id));
  if(own<guardsAtPosition(design,corner)&&!others.some(item=>guardPair(item)===own))return own;
  return Math.max(0,freeGuardSlot(design,others,corner));
}
// A wheelguard record as it will sit once fitted; any other record unchanged.
export const seatedGuard=(design,items,data)=>record(data)?.kind==="wheelguard"&&data.system?{...data,system:{...data.system,guardSlot:seatedGuardSlot(design,items,data)}}:data;
// Why one more wheelguard cannot go at a position, or "" when it can.
export const guardPositionRefusal=(design,items,corner,exceptId)=>freeGuardSlot(design,items,corner,exceptId)>=0?"":guardsAtPosition(design,corner)>1?GUARD_PAIRS_FULL:GUARD_POSITION_FULL;
// Which pair at its corner a tire belongs to: 0 unless the corner holds more than one pair, as a bus's back corners do.
export function tirePair(tires,index) {
  const corner=tires?.[index]?.corner,mates=(tires??[]).map((tire,at)=>tire.corner===corner?at:-1).filter(at=>at>=0);
  return mates.length>2?Math.floor(mates.indexOf(index)/2):0;
}
// The working wheelguard in front of a tire, or null.
export function guardForTire(items,tires,index) {
  const pair=tirePair(tires,index),guard=fittedAt(items,tires?.[index]?.corner).find(item=>guardPair(item)===pair);
  return guard&&workingWheelguards(items).includes(guard)?guard:null;
}
// What is wrong with where a design's wheelguards sit; an empty list when nothing is.
export function guardPlacementErrors(design,items) {
  const fitted=items.filter(item=>record(item).kind==="wheelguard"&&record(item).location!=="cargo"),errors=[];
  for(const corner of new Set(fitted.map(item=>record(item).guardCorner))) {
    const here=fitted.filter(item=>record(item).guardCorner===corner),most=guardsAtPosition(design,corner);
    if(here.length>most)errors.push(most>1?"A bus takes one wheel guard at each front wheel and two at each back corner, one for each pair.":"Install only one wheel guard at each wheel position.");
    else if(here.some(item=>guardPair(item)>=most))errors.push(`A wheel guard at ${corner} is set to a pair of wheels this vehicle does not have; set its wheel position again.`);
    else if(new Set(here.map(guardPair)).size!==here.length)errors.push(`Two wheel guards at ${corner} cover the same pair of wheels; set one's wheel position again.`);
  }
  return [...new Set(errors)];
}

export function wheelguardConstruction(design,data,factors=[1,1],{ruleset=CLASSIC_RULESET}={}) {
  const wheels=design.wheels??(vehicleFamily(design.body)==="cycle"?2:vehicleFamily(design.body)==="trike"?3:4);
  if(!wheelPositions(design,wheels).includes(data.guardCorner))throw new Error("Assign the wheel guard to an existing wheel position.");
  if(isDeluxeRuleset(ruleset)) {
    if(isDecoyGuard(data))throw new Error("Fake wheel guards are not available in Original (Deluxe 1985).");
    const plastic=finite(data.guardArmor?.max??0,"Installed wheel guard armor",{min:0,integer:true});
    const metal=finite(data.guardMetal?.max??0,"Installed wheel guard metal",{min:0,integer:true});
    if(metal>0)throw new Error("Metal wheel guards are not available in Original (Deluxe 1985).");
    if(plastic<1)throw new Error("Install at least one wheel guard armor point.");
    if(plastic>DELUXE_WHEELGUARD_MAX_POINTS)throw new Error(`Wheel guard armor cannot exceed ${DELUXE_WHEELGUARD_MAX_POINTS} points in Original (Deluxe 1985).`);
    const armorType=data.armorType||design?.armorType||"plastic";
    if(!DELUXE_ARMOR_TYPES.includes(armorType))throw new Error(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
    const built=deluxeWheelguardConstruction({body:design.body,corner:data.guardCorner,points:plastic,armorType,reversed:Boolean(design.reversed)});
    return {...wheelguardProfile(design,data.guardCorner),weight:built.weight,cost:built.cost};
  }
  if(isDecoyGuard(data)) {
    if((data.guardArmor?.max??0)!==1||(data.guardMetal?.max??0)!==0)throw new Error("A fake wheel guard carries no armor.");
    return {...wheelguardProfile(design,data.guardCorner),handlingPenalty:0,weight:DECOY_GUARD.weight,cost:DECOY_GUARD.cost};
  }
  if((data.armorType??"plastic")!==(design.armorType??"plastic"))throw new Error("Wheel guard material must match the vehicle armor material.");
  const plastic=finite(data.guardArmor?.max??0,"Installed wheel guard armor",{min:0,integer:true}),metal=finite(data.guardMetal?.max??0,"Installed wheel guard metal",{min:0,integer:true});
  if(plastic+metal===0)throw new Error("Install at least one wheel guard armor point.");
  const profile=wheelguardProfile(design,data.guardCorner),weight=profile.weightPerPoint*(plastic*factors[1]+metal*5);
  if(weight>profile.weightLimit+1e-8)throw new Error(`Wheel guard armor exceeds its ${profile.weightLimit} lb limit.`);
  return {...profile,weight,cost:10*(plastic*factors[0]+metal*metalFactors(design.metalFinish)[0])};
}

export function workingWheelguards(items) {
  return items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.durability.value>0&&item.system.guardRaised!==false&&((item.system.guardArmor?.value??0)+(item.system.guardMetal?.value??0)>0));
}

export function wheelguardIntercept(design,corner,dice) {
  finite(dice,"Wheel guard interception die",{min:1,max:6,integer:true});
  return dice<=wheelguardProfile(design,corner).interception;
}

export function wheelguardPair(items,ids,design,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    const spec=deluxeRetractableWheelguardSpec(design?.body,Array.isArray(ids)?Math.max(1,ids.length):1);
    if(!spec.allowed)throw new Error(spec.error);
  }
  if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2)throw new Error("Choose two different wheel guards for the retractable pair.");
  const guards=ids.map(id=>items.find(item=>(item.id??item._id)===id));
  if(guards.some(item=>!item||item.system.kind!=="wheelguard"||item.system.location==="cargo"||!item.system.guardConfigured))throw new Error("Choose installed, configured wheel guards.");
  const corners=guards.map(item=>item.system.guardCorner).sort();
  if(!["front","rear"].some(axle=>corners[0]===`${axle}-left`&&corners[1]===`${axle}-right`))throw new Error("A retractable pair must cover the left and right wheels of one axle.");
  // At a bus's back corners the two guards of a pair must cover the same pair of wheels.
  if(new Set(guards.map(guardPair)).size!==1)throw new Error("A retractable pair must cover the left and right wheels of one axle.");
  const family=vehicleFamily(design.body);
  if(family==="cycle"||(family==="trike"&&corners[0].startsWith(design.reversed?"rear":"front")))throw new Error("This wheel location cannot carry a retractable pair.");
  return guards;
}

export function operationalWheelguardPair(items,actuator,design) {
  if(!actuator||actuator.system.kind!=="guardActuator"||actuator.system.location==="cargo"||actuator.system.durability.value<=0)throw new Error("Actuator unavailable.");
  const guards=wheelguardPair(items,actuator.system.guardMembers,design);
  if(guards.some(guard=>guard.system.durability.value<=0))throw new Error("Replace the destroyed wheel guard before operating this pair.");
  return guards;
}
