// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), p. 33: homing beacon (limpet beacon) service.
import {
  LIMPET_BEACON_BONUS,limpetBeaconItem,limpetBeaconDiverts,
  activeLimpetBeacons,limpetBeaconsOnPath
} from "../rules/limpet-beacon.mjs";
import {EMPLACE_MAX_REACH} from "../rules/personal-explosives.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {bodyFacings} from "../rules/armor-locations.mjs";
import {grenadeFirstImpact} from "../rules/grenades.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {fieldReachesLevel,blastLevels} from "../rules/field-levels.mjs";
import {choice} from "../rules/validation.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {levelRecord} from "./grenades.mjs";
import {counterElevation} from "./cloud-lines.mjs";
import {climbedFeet,reachTo} from "./climb-height.mjs";
import {levelOf} from "./evening-out.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {walls,attachedSurfacePoint,vehicleSegments,distanceToFacing} from "./personal-explosives.mjs";

// Emplace a homing beacon by hand on the exterior of an adjacent vehicle (2036 Catalog p. 33).
export async function emplaceLimpetBeacon(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Emplace a homing beacon from an on-foot participant in the current encounter.");
  if(!controlsAvailable(actor.system))throw new Error("This character cannot operate equipment controls.");
  const item=actor.items.get(payload.itemId);
  if(!limpetBeaconItem(item)||item.system.storedIn||(item.system.charges?.value??0)!==1||(item.system.durability?.value??0)<=0||(item.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored homing beacon.");
  }
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,origin={x:pose.x,y:pose.y},levels=blastLevels(levelOf(token));
  if(!payload.targetVehicleUuid)throw new Error("Choose a vehicle token on the same scene and level.");
  const vehicleToken=scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===payload.targetVehicleUuid&&fieldReachesLevel(levels,levelOf(t)));
  if(!vehicleToken)throw new Error("Choose a vehicle token on the same scene and level.");
  if(vehicleToken.actor.system.destroyed)throw new Error("Cannot attach a homing beacon to a destroyed vehicle.");
  const facings=bodyFacings(vehicleToken.actor.system.design?.body);
  const side=choice(payload.side??"front",facings,"vehicle facing");
  const anchor=attachedSurfacePoint(vehicleToken,side,deps.tokenPose);
  const distance=reachTo(vehicleToken,distanceToFacing(origin,vehicleToken,side,anchor,deps.tokenPose),{feet:climbedFeet(token),ground:counterElevation(token)});
  if(distance>EMPLACE_MAX_REACH+1e-8)throw new Error(`Move within 1/2 inch of the vehicle's ${side} facing to attach a homing beacon by hand.`);
  const blockers=[...walls(scene,levels),...(anchor.isEdge?vehicleSegments(vehicleToken,deps.tokenPose):[])];
  if(grenadeFirstImpact(origin,anchor.coverOrigin,blockers))throw new Error(`The vehicle's ${side} facing is blocked from your position.`);

  const active=payload.active!==false;
  const now=phaseStamp(state),turnKey=`${state.id}:${state.turn}`;
  await savePerson(
    actor,
    {"system.lastFired":turnKey,"system.pedestrian.pace":"stationary",items:[itemPatch(item,{"system.charges.value":0,"system.ge":0})]},
    ()=>item.system.charges.value===0&&item.system.ge===0&&actor.system.lastFired===turnKey,
    `emplacement of ${item.name}`
  );

  const beacon={
    id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,
    actor:actor.uuid,
    actorName:actor.name,
    scene:scene.id,
    ...levelRecord(token),
    vehicleUuid:vehicleToken.actor.uuid,
    vehicleName:vehicleToken.actor.name,
    side,
    active,
    placedAt:now
  };
  state.limpetBeacons=[...(state.limpetBeacons??[]),beacon];
  try {
    await deps.saveEncounter(state);
  } catch(error) {
    throw Object.assign(reasonedError(error,reason=>`${actor.name}: ${item.name} was attached, but the encounter state did not save (${reason}). Do not repeat the action; the GM tracks this beacon by hand.`),{committed:true});
  }
  return `${actor.name}: attached ${item.name} to ${vehicleToken.actor.name}'s ${side} facing (${active?"switched on":"switched off"}).`;
}

// Switch an emplaced homing beacon on or off while adjacent on foot (2036 Catalog p. 33).
export async function toggleLimpetBeacon(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Switch a homing beacon from an on-foot participant in the current encounter.");
  if(!controlsAvailable(actor.system))throw new Error("This character cannot operate equipment controls.");
  const beacon=(state.limpetBeacons??[]).find(entry=>entry.id===payload.beaconId);
  if(!beacon)throw new Error("Choose an attached homing beacon in the current encounter.");
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,origin={x:pose.x,y:pose.y},levels=blastLevels(levelOf(token));
  if(beacon.scene!==scene.id)throw new Error("That homing beacon is on another scene.");
  const vehicleToken=scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===beacon.vehicleUuid&&fieldReachesLevel(levels,levelOf(t)));
  if(!vehicleToken)throw new Error("The vehicle carrying that homing beacon is not reachable on this scene and level.");
  const anchor=attachedSurfacePoint(vehicleToken,beacon.side,deps.tokenPose);
  const distance=reachTo(vehicleToken,distanceToFacing(origin,vehicleToken,beacon.side,anchor,deps.tokenPose),{feet:climbedFeet(token),ground:counterElevation(token)});
  if(distance>EMPLACE_MAX_REACH+1e-8)throw new Error(`Move within 1/2 inch of ${vehicleToken.actor.name}'s ${beacon.side} facing to switch the homing beacon.`);
  const blockers=[...walls(scene,levels),...(anchor.isEdge?vehicleSegments(vehicleToken,deps.tokenPose):[])];
  if(grenadeFirstImpact(origin,anchor.coverOrigin,blockers))throw new Error(`The vehicle's ${beacon.side} facing is blocked from your position.`);

  const nextActive=payload.active===undefined?!beacon.active:Boolean(payload.active);
  if(beacon.active===nextActive)throw new Error(`This homing beacon is already switched ${nextActive?"on":"off"}.`);
  const turnKey=`${state.id}:${state.turn}`;
  await savePerson(actor,{"system.lastFired":turnKey,"system.pedestrian.pace":"stationary"},()=>actor.system.lastFired===turnKey,"switching the homing beacon");
  beacon.active=nextActive;
  try {
    await deps.saveEncounter(state);
  } catch(error) {
    throw Object.assign(reasonedError(error,reason=>`${actor.name}: switched the homing beacon ${nextActive?"on":"off"}, but the encounter state did not save (${reason}).`),{committed:true});
  }
  return `${actor.name}: switched the homing beacon on ${vehicleToken.actor.name}'s ${beacon.side} facing ${nextActive?"on":"off"}.`;
}

// Live active homing beacons on `scene` reaching `level`, resolved to their current vehicle token and exterior point.
export function liveLimpetBeacons(state,scene,level,tokenPose) {
  if(!scene)return [];
  const levels=blastLevels(level),out=[];
  for(const beacon of activeLimpetBeacons(state,{scene:scene.id})) {
    const vehicleToken=scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===beacon.vehicleUuid&&!t.actor.system.destroyed&&fieldReachesLevel(levels,levelOf(t)));
    if(!vehicleToken)continue;
    const anchor=attachedSurfacePoint(vehicleToken,beacon.side,tokenPose);
    out.push({...beacon,token:vehicleToken,point:anchor.point,pose:tokenPose(vehicleToken).pose});
  }
  return out;
}

// Resolve in-flight diversion for an instantaneous laser-guided rocket (2036 Catalog p. 33):
// checks active beacons within 4" along the flight path (excluding the firing vehicle and current
// target vehicle), rolls 1d6 (diverts on 1-2), never returns to an earlier target, and permits a
// further diversion by another active beacon along the redirected path.
export async function resolveGuidedLimpetDiversion({beacons,from,to,firingVehicleUuid=null,targetVehicleUuid=null,roll}) {
  const testedIds=new Set();
  const visitedVehicles=new Set([firingVehicleUuid,targetVehicleUuid].filter(Boolean));
  let curFrom=from,curTo=to,diverted=null;
  const trail=[];
  while(true) {
    const candidates=limpetBeaconsOnPath(curFrom,curTo,beacons,{excludeVehicles:[...visitedVehicles],testedIds:[...testedIds]});
    if(!candidates.length)break;
    let turned=null;
    for(const candidate of candidates) {
      testedIds.add(candidate.id);
      const die=(await roll("1d6")).total;
      if(limpetBeaconDiverts(die)){turned={...candidate,die};break;}
    }
    if(!turned)break;
    diverted=turned;
    trail.push({beaconId:turned.id,vehicleUuid:turned.vehicleUuid,vehicleName:turned.vehicleName,die:turned.die});
    visitedVehicles.add(turned.vehicleUuid);
    curFrom=turned.closest;
    curTo=turned.pose;
  }
  return {diverted,trail,bonus:diverted?LIMPET_BEACON_BONUS:0};
}
