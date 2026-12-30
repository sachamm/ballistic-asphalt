// SPDX-License-Identifier: GPL-3.0-only
import {inArc} from "./geometry.mjs";
import {characterSkill} from "./characters.mjs";
import {finite} from "./validation.mjs";
import {sidecarArc} from "./cycles-trikes.mjs";
import {BUS_LENGTHS,TRUCK_LENGTH,OVERSIZED_WHEELS,isBusBody,isTruckCab,isOversizedBody} from "./oversized.mjs";
import {DRAG_BODY_SPECS,DRAG_BODY_NAMES,DRAGSTER_LENGTH,isDragster} from "./drag-racing.mjs";
import {TRAILER_LENGTHS,isCarTrailer,trailerWheels} from "./car-trailers.mjs";
import {RIGS_OFFERED,TRACTOR_LENGTH,SEMI_TRAILER_LENGTH,isTractorBody,isSemiTrailer,semiTrailerWheels} from "./big-rigs.mjs";
import {isBoatHull,isWatercraftFrame,isWaterBody,boatCounterSize} from "./boats.mjs";
import {isHoverBody,isOversizedHover,hoverCounterSize} from "./hovercraft.mjs";
import {isHelicopterBody,helicopterCounterSize} from "./helicopters.mjs";
import {counterLayout,isLongBody,isTruckBody,isYachtBody,longCounterArcs,longCounterOffset,LONG_AIM_PLACES,TRUCK_EXTRA_FACINGS} from "./armor-locations.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeUntrainedTruckerModifier} from "./deluxe/combat.mjs";

// Racing bodies (Compendium 1990 p. 75): the handling class their fixed racing suspension gives, and how many
// people they seat besides the driver. Lift-body drag racer and rail dragster are gated in BODIES by DRAG_RACERS_OFFERED.
export const RACING_BODIES=Object.freeze({formulaOne:Object.freeze({handling:6,others:0,wheelguards:false}),canAm:Object.freeze({handling:5,others:1,wheelguards:true}),sprint:Object.freeze({handling:5,others:0,wheelguards:false}),...DRAG_BODY_SPECS});
// Our own names for them.
export const RACING_BODY_NAMES=Object.freeze({formulaOne:"open-wheel racer",canAm:"two-seat sports racer",sprint:"short-track racer",...DRAG_BODY_NAMES});
export const isRacingBody=body=>Object.hasOwn(RACING_BODIES,body);
export const RACING_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:75});
export const vehicleFamily=body=>isHelicopterBody(body)?"helicopter":isHoverBody(body)?"hovercraft":isBoatHull(body)?"boat":isWatercraftFrame(body)?"watercraft":body.startsWith("cycle")?"cycle":body.startsWith("trike")?"trike":"car";
// The family an edition or publication admits a body under, finer than the movement family above.
export const constructionFamily=body=>isDragster(body)?"dragster":isRacingBody(body)?"racing":isBusBody(body)?"bus":
  isTractorBody(body)?"tractor":isSemiTrailer(body)?"semi":isCarTrailer(body)?"trailer":isTruckBody(body)?"truck":vehicleFamily(body);
// The family a recharge is priced under: Deluxe 1985 has its own flat price for a ten-wheel truck.
export const rechargeFamily=body=>isTruckBody(body)?"truck":vehicleFamily(body);
export function counterSize(body,gridDistance=15) {
  finite(gridDistance,"Scene grid distance",{min:Number.EPSILON});
  if(isWaterBody(body))return boatCounterSize(body,gridDistance);
  if(isHoverBody(body))return hoverCounterSize(body,gridDistance);
  if(isHelicopterBody(body))return helicopterCounterSize(body,gridDistance);
  return {width:7.5/gridDistance,height:(Object.hasOwn(BUS_LENGTHS,body)?BUS_LENGTHS[body]:isTruckCab(body)?TRUCK_LENGTH:isTractorBody(body)?TRACTOR_LENGTH:isSemiTrailer(body)?SEMI_TRAILER_LENGTH:isDragster(body)?DRAGSTER_LENGTH:Object.hasOwn(TRAILER_LENGTHS,body)?TRAILER_LENGTHS[body]:vehicleFamily(body)==="cycle"?7.5:15)/gridDistance};
}
// The skill that drives a vehicle of this design.
export function vehicleSkill(design) {
  if(isTractorBody(design?.body)||(RIGS_OFFERED&&isOversizedBody(design?.body)&&!isSemiTrailer(design?.body)))return "trucker";
  const family=vehicleFamily(design.body);
  if(family==="helicopter")return "helicopterPilot";
  if(family==="hovercraft")return "hoverPilot";
  if(family==="boat")return "boatPilot";
  if(family==="watercraft")return "cyclist";
  return family==="cycle"||(family==="trike"&&!design.reversed)?"cyclist":"driving";
}
export function drivingAbility(design,person,{ruleset=CLASSIC_RULESET}={}) {
  const key=vehicleSkill(design);
  const level=characterSkill(person,key,{ruleset});
  const injury=person.health.value===2?2:0;
  // Compendium 1990 p. 42 & Deluxe 1985 p. 26: Trucker gives its bonus with no penalty; without Trucker, Driving
  // avoids the extra -2 HC (-2 with Driver, -4 without either), while Trucker skill bonuses still require Trucker.
  if(key==="trucker") {
    if(isDeluxeRuleset(ruleset)) {
      const mod=deluxeUntrainedTruckerModifier({truckerLevel:level,drivingLevel:characterSkill(person,"driving",{ruleset})});
      return {key,skill:Math.max(0,mod)-injury,penalty:mod<0?-mod:0};
    }
    const penalty=level>=0?0:characterSkill(person,"driving",{ruleset})>=0?2:4;
    return {key,skill:Math.max(0,level)-injury,penalty};
  }
  return {key,skill:Math.max(0,level)-injury,penalty:level<0?(key==="cyclist"?3:2):0};
}
// Compendium p. 77. A fixed mount already enforces one arc, except for a
// trike's side guns. Try each possible arc separately for a turret.
export function salvoArcs(mount,body,{sponson=false}={}) {
  if(sponson||mount==="turret"||mount==="turretBack") {
    if(isTruckCab(body))return [...LONG_AIM_PLACES,...TRUCK_EXTRA_FACINGS];
    return isLongBody(body)||isYachtBody(body)||isOversizedHover(body)?LONG_AIM_PLACES:["front","right","rear","left"];
  }
  return vehicleFamily(body)==="trike"&&["left","right"].includes(mount)?[mount,"front"]:[null];
}
// Counter {length, width} in tabletop inches for a vehicle body's diagonal arc checks.
export function counterDimensions(body) {
  if(typeof body!=="string"||!body)return undefined;
  const size=counterSize(body);
  return {length:size.height,width:size.width};
}
export function vehicleArc(source,target,mount,body,{onSidecar=false,sidecarSide="right",blockedEnd="",salvoArc=null,pintle=false,sponson=false}={}) {
  const splitSides=isLongBody(body)||isYachtBody(body)||isOversizedHover(body);
  const size=counterSize(body),dimensions={length:size.height,width:size.width};
  if(salvoArc) {
    if(splitSides?!longCounterArcs(longCounterOffset(source,target),counterLayout(body,size.height,size.width)).includes(salvoArc):!inArc(source,target,salvoArc,dimensions))return false;
  }
  if(sponson)return ["left","right","rear"].includes(mount)&&inArc(source,target,mount,90);
  if(pintle)return inArc(source,target,mount,90);
  if(onSidecar)return sidecarArc(source,target,mount,sidecarSide);
  // The lower of a bus's two turrets cannot fire into the end arc beyond the higher one, and the turret on a truck's
  // cab cannot fire back past a bed that stands behind it (module/rules/turrets.mjs).
  if(blockedEnd&&(mount==="turret"||mount==="turretBack")) {
    const ends=Array.isArray(blockedEnd)?blockedEnd:[blockedEnd];
    if(ends.some(end=>splitSides?longCounterArcs(longCounterOffset(source,target),counterLayout(body,size.height,size.width)).includes(end):inArc(source,target,end,dimensions)))return false;
  }
  // A weapon on a long vehicle or yacht fires through the arc of the place it is mounted on (Compendium 1990 pp. 59, 64, 66):
  // the front, the rear, or the front or back half of a side.
  // On a truck that is the arc of the cab's or the bed's own place (p. 61).
  if(splitSides&&mount!=="turret"&&mount!=="turretBack")return longCounterArcs(longCounterOffset(source,target),counterLayout(body,size.height,size.width)).includes(mount);
  const family=vehicleFamily(body);
  if((family==="cycle"||family==="watercraft")&&!["front","rear"].includes(mount))return false;
  return inArc(source,target,mount,dimensions)||(family==="trike"&&["left","right"].includes(mount)&&inArc(source,target,"front",dimensions));
}
export function wheelPositions(design,wheels) {
  if(isSemiTrailer(design?.body)) {
    const front=design.trailerFrontWheels!==undefined?Number(design.trailerFrontWheels):Math.max(0,(wheels??8)-8);
    const frontCorners=front===4?["front-left","front-right","front-left","front-right"]:front===2?["front-left","front-right"]:[];
    return [...frontCorners,...Array.from({length:4},()=>["rear-left","rear-right"]).flat()];
  }
  if(isCarTrailer(design?.body)) {
    const pairs=Math.max(1,Math.floor((wheels??trailerWheels(design.body))/2));
    return Array.from({length:pairs},()=>["rear-left","rear-right"]).flat();
  }
  if(isHelicopterBody(design?.body))return design.retractableLandingGear?["front","rear-left","rear-right"]:[];
  if(isWaterBody(design?.body)||isHoverBody(design?.body))return [];
  if(wheels===2)return ["front","rear"];
  if(wheels===3)return design.reversed?["front-left","front-right","rear"]:["front","rear-left","rear-right"];
  // Ten truck tires (Compendium 1990 p. 64): a single at each front corner, and four at each back corner.
  if(wheels===OVERSIZED_WHEELS)return ["front-left","front-right",...Array.from({length:4},()=>["rear-left","rear-right"]).flat()];
  return ["front-left","front-right","rear-left","rear-right",...(wheels===6?["rear-left","rear-right"]:[])];
}
