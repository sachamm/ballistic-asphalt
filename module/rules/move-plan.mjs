// SPDX-License-Identifier: GPL-3.0-only
import {movementSchedule,maneuverDifficulty,consumeMovement} from "./movement.mjs";
import {movementPreview,sweptPoses,overlaps,counterCorners} from "./geometry.mjs";
import {SPECIAL_MANEUVERS,specialManeuver,specialPreview} from "./special-movement.mjs";
import {conditionDifficulty} from "./conditions.mjs";
import {aerodynamicDifficulty} from "./equipment.mjs";
import {zoneContact} from "./hazards.mjs";
import {finite} from "./validation.mjs";
import {projectTokenPosition} from "./token-position.mjs";
import {airborneMove,readAirborne} from "./airborne.mjs";

// Extracted alpha semantics. Source-conformance oracles remain a separate gate.
// All geometry is in tabletop inches and clockwise degrees around counter centers.
export class MovePlanRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
export function planVehicleMove({speed,body,phase,stamp,local,geometry,positionProjection,conditions,items=[],participants=[],obstacles=[],zones=[],driverAvailable=true,driverBusy=false,wheelDisabled=false},payload) {
  finite(phase,"Phase",{min:1,max:5,integer:true});
  if(local.special)throw new Error("Continue the pending special maneuver instead of choosing another move.");
  // Classic pp. 15-16: a vehicle in flight only continues straight, and only
  // as far as the jump distance before the GM resolves its landing.
  const airborne=readAirborne(local.airborne),flight=airborne?airborneMove(airborne,payload):null;
  if(wheelDisabled&&payload.kind!=="straight")throw new Error("Missing wheels prevent steering.");
  if(local.crash&&(!(local.crash.notBefore>stamp)||payload.kind!=="straight"))throw new Error("Resolve the pending crash before choosing a maneuver; any remaining movement this phase must be straight.");
  if(!driverAvailable&&payload.kind!=="straight")throw new Error("A driverless vehicle continues straight.");
  if(driverBusy&&payload.kind!=="straight")throw new Error("The driver is busy with a door or seat action.");
  for(const other of participants)if((other.speed>Math.abs(speed)||other.onFoot&&other.speed===Math.abs(speed))&&other.remaining>0)throw new MovePlanRejection("movement-order",`${other.name} has movement to resolve first.`);
  const special=SPECIAL_MANEUVERS.includes(payload.kind)?specialManeuver({...payload,speed,turnStartSpeed:local.turnStartSpeed,body}):null;
  let difficulty=Math.max(0,(special?.difficulty??maneuverDifficulty({...payload,reverse:speed<0}))+conditionDifficulty(conditions,payload)+(payload.kind==="straight"?0:aerodynamicDifficulty(items,speed)));
  const spent=consumeMovement({allowance:movementSchedule(speed)[phase-1],spent:local.spent,maneuvered:local.maneuvered},{distance:payload.distance,kind:payload.kind,speed});
  const continuousPreview=special?specialPreview(geometry.pose,{...special,length:geometry.length,width:geometry.width}):movementPreview(geometry.pose,{...payload,length:geometry.length,width:geometry.width,reverse:speed<0});
  const projected=positionProjection?projectTokenPosition(continuousPreview,positionProjection):null;
  const preview=projected?.preview??continuousPreview;
  const path=sweptPoses(geometry.pose,preview);
  if(projected){path[0]={...geometry.pose};path[path.length-1]={...preview};}
  if(payload.kind!=="straight"&&zones.some(zone=>["oil","burningOil"].includes(zone.kind)&&zoneContact(path,geometry.length,geometry.width,zone)))difficulty+=2;
  // A counter in flight passes over ground counters; the GM adjudicates a
  // landing on another counter with the collision tools. Likewise a grounded
  // counter passes under a counter in flight until that one lands.
  if(!flight)for(const other of obstacles)if(!other.airborne&&path.some(pose=>overlaps(counterCorners(pose,geometry.length,geometry.width),counterCorners(other.pose,other.length,other.width))))throw new MovePlanRejection("movement-contact",`Movement contacts ${other.name}; resolve the collision instead.`);
  return {version:projected?2:1,profile:"legacy-alpha-unverified",preview,path,spent,difficulty,special,...(flight?{airborne:flight}:{}),...(projected?{continuousPreview,tokenPatch:projected.patch}:{})};
}
