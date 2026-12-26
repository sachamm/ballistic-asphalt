// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 86. A detector covers one armor location or external item.
// A response cannot choose a target or a direction at the time of the hit.
import {cloudLineDistance} from "./cloud-lines.mjs";
import {gunnerWeapons,isComputerGunner} from "./computer-gunner.mjs";
import {bodyFacings,counterFace,facingSurface,BASE_FACINGS} from "./armor-locations.mjs";
import {isCycleBody,isTrikeBody,cycleFrontRearLocation,trikeExposedWheelHit} from "./cycles-trikes.mjs";
import {installedTurret,turretFace,turretPlace} from "./turrets.mjs";
import {workingPodOn,POD_SIDES,podIntercept} from "./weapon-pods.mjs";
import {guardForTire,wheelguardIntercept,wheelguardPair} from "./wheelguards.mjs";
import {hubForTire,hubFaces,hubIntercept} from "./armored-hubs.mjs";
import {CARRIER_FACES,carrierArmor} from "./car-top-carrier.mjs";
import {DROPPED_KINDS,deploymentMechanism} from "./equipment.mjs";
import {concealedTurretBlocker,guardPairBlocker} from "./crew-readiness.mjs";
import {cornerErrors,isCorner} from "./corner-mounts.mjs";
import {areaLightShell,areaLightMountError} from "./flares.mjs";
import {guidedMissile} from "./guided-missiles.mjs";

export const WEB_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:86});
const installed=item=>item?.system.location!=="cargo"&&!item?.system.onSidecar&&!item?.system.dropped;
export const laserWeb=item=>item?.type==="component"&&item.system.kind==="laserWeb"&&installed(item);
const armored=face=>face?.value>0||face?.metal>0;
const external=id=>"external:"+id;
export const attachedWebIds=(items,ids)=>items.filter(item=>laserWeb(item)&&item.system.durability.value>0&&
  ids.some(id=>external(id)===item.system.mount)).map(item=>item.id);
const carrierFace=(id,face)=>external(id)+":"+face;

// Keep the original facing keys. Bind an attachment to its item, never to the
// next light, pod or wheelguard fitted in the same place.
export function externalWebLocations(vehicle,items) {
  const locations=[];
  for(const {id,name,system:data,type} of items) {
    if(type!=="component"||data.location==="cargo"||data.onSidecar||data.dropped||
      !(data.durability?.value>0)||(data.quantity??1)!==1)continue;
    let detail="";
    switch(data.kind) {
      case "carTopCarrier":
        for(const face of CARRIER_FACES)if(carrierArmor(data,face)>0)
          locations.push({value:carrierFace(id,face),label:name+" ("+face+")"});
        continue;
      case "turret":
        detail=turretPlace(data);
        if(!armored(vehicle.armor?.[turretFace(vehicle.design.body,detail)]))continue;
        break;
      case "weaponPod":
        if(data.guardArmor?.max>0&&!data.guardArmor.value)continue;
        detail=data.mount;
        break;
      case "wheelguard": case "wheelHub":
        if(!(data.guardArmor?.value>0||data.guardMetal?.value>0))continue;
        detail=data.guardCorner+(data.guardSlot?" pair "+(data.guardSlot+1):"");
        break;
      case "searchlight": case "cargoRack": case "earthStation": case "solarPanel":
        break;
      default:continue;
    }
    locations.push({value:external(id),label:detail?name+" ("+detail+")":name});
  }
  if(vehicle.design.bed==="open"&&vehicle.design.bedBox)
    for(const face of BASE_FACINGS)if(armored(vehicle.bedBoxArmor?.[face]))
      locations.push({value:"bedBox:"+face,label:"Armored box ("+face+")"});
  return locations;
}

export const webCovered=(vehicle,side,items=[])=>bodyFacings(vehicle.design.body).includes(side)?
  armored(vehicle.armor?.[side]):externalWebLocations(vehicle,items).some(entry=>entry.value===side);
export const workingWeb=(vehicle,item,side,items=[])=>laserWeb(item)&&item.system.mount===side&&
  item.system.durability.value>0&&webCovered(vehicle,side,items);
export const lostWebs=(vehicle,items)=>items.filter(item=>laserWeb(item)&&item.system.durability.value>0&&
  !webCovered(vehicle,item.system.mount,items)).map(item=>item.id);

// An end shot on a cycle or trike can land on an exposed wheel instead.
export function exposedWheel(vehicle,hit) {
  const {body,reversed}=vehicle.design,side=hit.side;
  if(!bodyLaserHit(hit)||hit.webLight||!["front","rear"].includes(side))return null;
  const cycle=isCycleBody(body);
  if(!cycle&&!(isTrikeBody(body)&&side===(reversed?"rear":"front")))return null;
  const tire=vehicle.tires.findIndex(entry=>entry.corner===side);
  if(tire<0)return null;
  return {hit:{...hit,wheelDamage:true,tire},struck:roll=>cycle?cycleFrontRearLocation(roll,side).kind==="tire":
    trikeExposedWheelHit({reversed,side,roll}).wheelHit};
}

export const cycleSideBeam=(vehicle,hit)=>bodyLaserHit(hit)&&!hit.webLight&&
  ["left","right"].includes(hit.side)&&isCycleBody(vehicle.design.body);

export function wiredContact(vehicle,items,hit) {
  const wheel=exposedWheel(vehicle,hit);
  // A cycle side shot may pick either tire. Keep the beam ahead of its
  // rockets until damage determines which part actually received it.
  const possible=[hit];
  if(wheel)possible.push(wheel.hit);
  if(cycleSideBeam(vehicle,hit))vehicle.tires.forEach((_,tire)=>possible.push({...hit,wheelDamage:true,tire}));
  return possible.some(part=>beamContacts(vehicle,items,part)
    .some(location=>hasWebResponse(vehicle,items,location)));
}

// Possible first contacts, from outside in. A tire or a rider has no sensor
// of its own. A shot at a top pod uses the turret control.
export function beamContacts(vehicle,items,hit) {
  if(hit.laser!==true||hit.sidecar||hit.rider)return [];
  if(hit.webLight)return [hit.webLocation??hit.side];
  if(hit.wheelDamage) {
    const guard=guardForTire(items,vehicle.tires,hit.tire),hub=hubForTire(items,vehicle.tires,hit.tire,hit.side);
    return [guard,hub&&hubFaces(hub.system.guardCorner,hit.side)?hub:null].filter(Boolean).map(item=>external(item.id));
  }
  if(hit.carrier)return [carrierFace(hit.carrier,hit.side)];
  if(hit.bedBox)return ["bedBox:"+counterFace(hit.side)];
  if(hit.turret){
    const turret=installedTurret(items,hit.turretPlace);
    return turret?[external(turret.id)]:[];
  }
  const part=hit.foil||hit.searchlight||hit.rack||hit.station;
  if(part)return [external(part)];
  const face=facingSurface(hit.side),pod=workingPodOn(items,face);
  if(hit.pod)return pod?[external(pod.id)]:[];
  if(!bodyLaserHit(hit))return [];
  return pod&&POD_SIDES.includes(face)?[external(pod.id),hit.side]:[hit.side];
}

// Reuse the damage plan, including on a resumed phase. Penetration past
// the first part does not turn the same beam into another direct hit.
export function struckLocation(vehicle,items,hit,record,tire) {
  const pod=record.inputs?.pod;
  if(hit.rider||hit.sidecar)return null;
  if(hit.webLight)return hit.webLocation??hit.side;
  if(tire) {
    const first=tire.guard??tire.hub;
    return first?external(first.id??first._id):null;
  }
  if(pod&&(pod.certain||podIntercept(record.rolls.pod,pod.capacity)))return external(pod.id);
  if(hit.pod||hit.wheelDamage)return null;
  if(bodyLaserHit(hit))return hit.side;
  return beamContacts(vehicle,items,hit)[0]??null;
}

// Only a designator needs its own interception rolls. It deals no damage.
export function lightChecks(vehicle,items,hit,contacts) {
  if(hit.wheelDamage) {
    const guard=guardForTire(items,vehicle.tires,hit.tire);
    return contacts.map(location=>guard&&location===external(guard.id)?
      die=>wheelguardIntercept(vehicle.design,guard.system.guardCorner,die):hubIntercept);
  }
  if(contacts.length===2) {
    const capacity=workingPodOn(items,facingSurface(hit.side)).system.capacity;
    return [die=>podIntercept(die,capacity)];
  }
  return [];
}

export function responseWeapon(item,vehicle,items) {
  if(item?.type!=="weapon"||!installed(item))return false;
  const data=item.system;
  if(data.pintle||data.personal||(data.quantity??1)!==1||data.kind==="grenadeLauncher"||guidedMissile(data)||data.thrownField)return false;
  // The shell goes up over the vehicle, even from a turret. Streamers and
  // smoke rockets instead need a fixed mount to supply their direction.
  if(areaLightShell(data))return !areaLightMountError(data);
  if(isCorner(data.mount)) {
    if(!vehicle?.design||!items?.includes(item))return false;
    const {body,bed}=vehicle.design;
    return !cornerErrors(items.filter(other=>other.system.mount===data.mount),body,bed).length;
  }
  return ["front","rear","left","right"].includes(data.mount)||
    (DROPPED_KINDS.includes(data.kind)&&["top","underbody"].includes(data.mount));
}
export const webChoice=(item,vehicle,items)=>responseWeapon(item,vehicle,items)||(item?.type==="component"&&isComputerGunner(item)&&installed(item));

// Choose a destination before play. A second signal must never toggle a
// mechanism back or restart the clock on an operation already in progress.
export function webMechanism(item,vehicle,items) {
  if(!item||!installed(item)||!deploymentMechanism(item)||(item.system.quantity??1)!==1)return false;
  if(item.system.kind==="turret")return typeof item.system.turretRaised==="boolean";
  try {
    return wheelguardPair(items,item.system.guardMembers,vehicle.design)
      .every(guard=>installed(guard)&&typeof guard.system.guardRaised==="boolean");
  } catch {return false;}
}

export function webDeployments(vehicle,items,side) {
  const orders=new Map();
  for(const web of items.filter(item=>workingWeb(vehicle,item,side,items))) {
    for(const {itemId,raised} of web.system.webDeployments??[]) {
      if(typeof raised!=="boolean")continue;
      // Fail closed on conflicting directions in an imported setup.
      orders.set(itemId,orders.has(itemId)&&orders.get(itemId)!==raised?null:raised);
    }
  }
  const ready=[];
  for(const [itemId,raised] of orders) {
    const item=items.find(other=>other.id===itemId);
    if(raised===null||!webMechanism(item,vehicle,items))continue;
    const guard=item.system.kind==="guardActuator";
    const blocked=guard?guardPairBlocker({actuator:item,vehicle,items,raised}):
      concealedTurretBlocker({turret:item,vehicle,raised});
    if(!blocked)ready.push({itemId,raised,field:guard?"guardOperation":"turretOperation"});
  }
  return ready;
}

export const hasWebResponse=(vehicle,items,side)=>webWeapons(vehicle,items,side).length>0||
  webDeployments(vehicle,items,side).length>0;

export function webWeapons(vehicle,items,side) {
  const ids=new Set();
  for(const web of items.filter(item=>workingWeb(vehicle,item,side,items))) {
    for(const id of web.system.linkMembers??[]) {
      const item=items.find(other=>other.id===id);
      if(!item||!webChoice(item,vehicle,items)||item.system.durability.value<=0)continue;
      for(const weapon of isComputerGunner(item)?gunnerWeapons(items,item):[item])
        if(responseWeapon(weapon,vehicle,items)&&weapon.system.durability.value>0)ids.add(weapon.id);
    }
  }
  return [...ids];
}

export const bodyLaserHit=hit=>hit.laser===true&&!hit.sidecar&&!hit.wheelDamage&&!hit.turret&&!hit.pod&&
  !hit.pintle&&!hit.foil&&!hit.searchlight&&!hit.rack&&!hit.station&&!hit.carrier&&!hit.rider&&!hit.bedBox&&!hit.interior&&!hit.personalBurst;

// A new screen can cut one line of a split salvo while another stays clear.
// All hits of a rocket, including its burst, use its own guiding line.
export function screenedHits(following,beam,before,after) {
  const lost=new Set();
  for(const hit of following) {
    const {from,to,infrared}=hit.sweepPath??beam;
    if(!infrared&&cloudLineDistance(from,to,before)<=1e-9&&cloudLineDistance(from,to,after)>1e-9)
      lost.add(hit.queueId);
  }
  return lost;
}
