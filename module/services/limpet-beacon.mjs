// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), p. 33: homing beacon (limpet beacon) service.
import {counterBlocked,radioBlocked} from "./radio-blocker.mjs";
import {LIMPET_BEACON_BONUS,limpetBeaconItem,limpetBeaconDiverts,activeLimpetBeacons,limpetBeaconsOnPath,limpetBeaconToHitBonus} from "../rules/limpet-beacon.mjs";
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
import {activeRuleset} from "./ruleset.mjs";

function verifyAdjacentFacing(token,origin,levels,vehicleToken,side,tokenPose,verb) {
  const anchor=attachedSurfacePoint(vehicleToken,side,tokenPose);
  const dist=reachTo(vehicleToken,distanceToFacing(origin,vehicleToken,side,anchor,tokenPose),{feet:climbedFeet(token),ground:counterElevation(token)});
  if(dist>EMPLACE_MAX_REACH+1e-8)throw new Error(`Move within 1/2 inch of ${vehicleToken.actor.name}'s ${side} facing to ${verb}.`);
  const blockers=[...walls(token.parent,levels),...(anchor.isEdge?vehicleSegments(vehicleToken,tokenPose):[])];
  if(grenadeFirstImpact(origin,anchor.coverOrigin,blockers))throw new Error(`The vehicle's ${side} facing is blocked from your position.`);
}

async function limpetContext(actor,payload,state,user,deps,verb) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error(`${verb} a homing beacon from an on-foot participant in the current encounter.`);
  if(!controlsAvailable(actor.system,{ruleset:activeRuleset(state)}))throw new Error("Cannot operate equipment controls.");
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,levels=blastLevels(levelOf(token));
  return {pose,token,scene,levels,turnKey:`${state.id}:${state.turn}`};
}
const findVeh=(scene,uuid,levels)=>uuid?scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===uuid&&fieldReachesLevel(levels,levelOf(t))):null;

export async function emplaceLimpetBeacon(actor,payload,state,user,deps) {
  const {pose,token,scene,levels,turnKey}=await limpetContext(actor,payload,state,user,deps,"Emplace");
  const item=actor.items.get(payload.itemId);
  if(!limpetBeaconItem(item)||item.system.storedIn||(item.system.charges?.value??0)!==1||(item.system.durability?.value??0)<=0||(item.system.quantity??1)!==1)throw new Error("Choose an available unstored homing beacon.");
  const veh=findVeh(scene,payload.targetVehicleUuid,levels);
  if(!veh)throw new Error("Choose a vehicle token on the same scene and level.");
  if(veh.actor.system.destroyed)throw new Error("Cannot attach a homing beacon to a destroyed vehicle.");
  const side=choice(payload.side??"front",bodyFacings(veh.actor.system.design?.body),"vehicle facing");
  verifyAdjacentFacing(token,{x:pose.x,y:pose.y},levels,veh,side,deps.tokenPose,"attach a homing beacon by hand");
  const active=payload.active!==false;
  await savePerson(actor,{"system.lastFired":turnKey,"system.pedestrian.pace":"stationary",items:[itemPatch(item,{"system.charges.value":0,"system.ge":0})]},()=>item.system.charges.value===0&&item.system.ge===0&&actor.system.lastFired===turnKey,`emplacement of ${item.name}`);
  state.limpetBeacons=[...(state.limpetBeacons??[]),{id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,actorName:actor.name,scene:scene.id,...levelRecord(token),vehicleUuid:veh.actor.uuid,vehicleName:veh.actor.name,side,active,placedAt:phaseStamp(state)}];
  try{await deps.saveEncounter(state);}catch(error){throw Object.assign(reasonedError(error,r=>`${actor.name}: ${item.name} attached, but encounter state did not save (${r}); GM tracks by hand.`),{committed:true});}
  return `${actor.name}: attached ${item.name} to ${veh.actor.name}'s ${side} facing (${active?"switched on":"switched off"}).`;
}

export async function toggleLimpetBeacon(actor,payload,state,user,deps) {
  const {pose,token,scene,levels,turnKey}=await limpetContext(actor,payload,state,user,deps,"Switch");
  const beacon=(state.limpetBeacons??[]).find(e=>e.id===payload.beaconId);
  if(!beacon)throw new Error("Choose an attached homing beacon in the current encounter.");
  if(beacon.scene!==scene.id)throw new Error("That homing beacon is on another scene.");
  const veh=findVeh(scene,beacon.vehicleUuid,levels);
  if(!veh)throw new Error("Vehicle carrying that beacon is not reachable on this scene and level.");
  verifyAdjacentFacing(token,{x:pose.x,y:pose.y},levels,veh,beacon.side,deps.tokenPose,"switch the homing beacon");
  const next=payload.active===undefined?!beacon.active:Boolean(payload.active);
  if(beacon.active===next)throw new Error(`Homing beacon is already switched ${next?"on":"off"}.`);
  await savePerson(actor,{"system.lastFired":turnKey,"system.pedestrian.pace":"stationary"},()=>actor.system.lastFired===turnKey,"switching the homing beacon");
  beacon.active=next;
  try{await deps.saveEncounter(state);}catch(error){throw Object.assign(reasonedError(error,r=>`${actor.name}: switched homing beacon ${next?"on":"off"}, but encounter state did not save (${r}).`),{committed:true});}
  return `${actor.name}: switched the homing beacon on ${veh.actor.name}'s ${beacon.side} facing ${next?"on":"off"}.`;
}

// The to-hit bonus of a beacon on a vehicle: none where a radio blocker drowns the beacon out (Compendium 1990 p. 87).
export const limpetBonus=(state,uuid,options)=>{
  const bonus=limpetBeaconToHitBonus(state,uuid,options);
  return bonus&&radioBlocked(foundry.utils.fromUuidSync(uuid),state)?0:bonus;
};
export function liveLimpetBeacons(state,scene,level,tokenPose) {
  if(!scene)return [];
  const levels=blastLevels(level),out=[];
  for(const b of activeLimpetBeacons(state,{scene:scene.id})) {
    const tok=scene.tokens.contents.find(t=>t.actor?.type==="vehicle"&&t.actor.uuid===b.vehicleUuid&&!t.actor.system.destroyed&&fieldReachesLevel(levels,levelOf(t)));
    if(!tok||counterBlocked(state,tok))continue;
    out.push({...b,token:tok,point:attachedSurfacePoint(tok,b.side,tokenPose).point,pose:tokenPose(tok).pose});
  }
  return out;
}

export async function resolveGuidedLimpetDiversion({beacons,from,to,firingVehicleUuid=null,targetVehicleUuid=null,roll}) {
  const tested=new Set(),visited=new Set([firingVehicleUuid,targetVehicleUuid].filter(Boolean)),trail=[];
  let curFrom=from,curTo=to,diverted=null;
  while(true) {
    const candidates=limpetBeaconsOnPath(curFrom,curTo,beacons,{excludeVehicles:[...visited],testedIds:[...tested]});
    let turned=null;
    for(const c of candidates){tested.add(c.id);const die=(await roll("1d6")).total;if(limpetBeaconDiverts(die)){turned={...c,die};break;}}
    if(!turned)break;
    diverted=turned;trail.push({beaconId:turned.id,vehicleUuid:turned.vehicleUuid,vehicleName:turned.vehicleName,die:turned.die});
    visited.add(turned.vehicleUuid);curFrom=turned.closest;curTo=turned.pose;
  }
  return {diverted,trail,bonus:diverted?LIMPET_BEACON_BONUS:0};
}

export async function guidedShotLimpet(state,{scene,level,tokenPose,beam,from,to,firingVehicleUuid=null,targetVehicleUuid=null,roll}) {
  const base=targetVehicleUuid?limpetBonus(state,targetVehicleUuid,{scene:scene.id,level}):0;
  if(!beam)return {bonus:base,diverted:null,trail:[],note:""};
  const beacons=liveLimpetBeacons(state,scene,level,tokenPose);
  if(!beacons.length)return {bonus:base,diverted:null,trail:[],note:""};
  const check=await resolveGuidedLimpetDiversion({beacons,from,to,firingVehicleUuid,targetVehicleUuid,roll});
  if(!check.diverted)return {bonus:base,diverted:null,trail:[],note:""};
  return {bonus:LIMPET_BEACON_BONUS,diverted:check.diverted,trail:check.trail,note:`drawn off by homing beacon on ${check.diverted.vehicleName} (1d6 = ${check.trail.map(t=>t.die).join(", ")})`};
}
