// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), p. 33: homing beacon (also called limpet beacon).
// Placed by hand on a vehicle's exterior ($250, 1 GE carried). When switched on,
// gives +2 to hit for radar- and laser-guided weapons targeting that vehicle and
// has a 2-in-6 chance to divert any radar- or laser-guided weapon passing within
// 4 inches in flight (never diverting a weapon back onto its own firing vehicle,
// never returning a diverted weapon to its original target, while allowing a
// further diversion by another active beacon). Pure rules only; no Foundry globals.
import {die,finite} from "./validation.mjs";

export const LIMPET_BEACON_SOURCE=Object.freeze({publication:"catalog-2036-1986",page:33});
export const LIMPET_BEACON_KIND="personalLimpetBeacon";
export const LIMPET_BEACON_COST=250;
export const LIMPET_BEACON_GE=1;
export const LIMPET_BEACON_BONUS=2;
export const LIMPET_BEACON_REACH=4;
export const LIMPET_BEACON_DIVERT_ROLL=2;

export const limpetBeaconItem=item=>Boolean(item?.system?.personal&&item.system.kind===LIMPET_BEACON_KIND);
export const limpetBeaconDiverts=roll=>die(roll)<=LIMPET_BEACON_DIVERT_ROLL;

export function activeLimpetBeacons(state,{scene=null,level=null}={}) {
  return (state?.limpetBeacons??[]).filter(entry=>{
    if(!entry||entry.active!==true)return false;
    if(scene!==null&&entry.scene!==scene)return false;
    if(level!==null&&entry.level&&entry.level!==level)return false;
    return true;
  });
}

export function vehicleHasActiveLimpetBeacon(state,vehicleUuid,{scene=null,level=null}={}) {
  if(!vehicleUuid)return false;
  return activeLimpetBeacons(state,{scene,level}).some(entry=>entry.vehicleUuid===vehicleUuid);
}

export function limpetBeaconToHitBonus(state,vehicleUuid,{scene=null,level=null}={}) {
  return vehicleHasActiveLimpetBeacon(state,vehicleUuid,{scene,level})?LIMPET_BEACON_BONUS:0;
}

// Closest point on the straight segment from `from` to `to` to `point`, in tabletop inches.
export function pointToSegmentApproach(from,to,point) {
  const ax=finite(from?.x,"Segment start X"),ay=finite(from?.y,"Segment start Y");
  const bx=finite(to?.x,"Segment end X"),by=finite(to?.y,"Segment end Y");
  const px=finite(point?.x,"Beacon X"),py=finite(point?.y,"Beacon Y");
  const dx=bx-ax,dy=by-ay,lenSq=dx*dx+dy*dy;
  const along=lenSq<=1e-12?0:Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/lenSq));
  const closest={x:ax+dx*along,y:ay+dy*along};
  return {distance:Math.hypot(px-closest.x,py-closest.y),along,closest};
}

// Active beacons (each with a `point: {x, y}` and `vehicleUuid`) within 4 inches of the flight
// segment from `from` to `to`, ordered from first reached to last. Vehicles in `excludeVehicles`
// (such as the firing vehicle and the current target) and beacon ids in `testedIds` are skipped.
export function limpetBeaconsOnPath(from,to,beacons,{excludeVehicles=[],testedIds=[]}={}) {
  const excluded=new Set(excludeVehicles.filter(Boolean));
  const tested=new Set(testedIds.filter(Boolean));
  return beacons
    .filter(beacon=>beacon?.active===true&&beacon.point&&!excluded.has(beacon.vehicleUuid)&&!tested.has(beacon.id))
    .map(beacon=>({beacon,...pointToSegmentApproach(from,to,beacon.point)}))
    .filter(entry=>entry.distance<=LIMPET_BEACON_REACH+1e-8)
    .sort((a,b)=>a.along-b.along)
    .map(({beacon,distance,along,closest})=>({...beacon,distance,along,closest}));
}
