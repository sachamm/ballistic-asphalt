// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), p. 33: homing beacon (limpet beacon) — $250, 1 GE, +2 guided, 2-in-6 within 4".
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
export const activeLimpetBeacons=(state,{scene=null,level=null}={})=>(state?.limpetBeacons??[]).filter(e=>e?.active===true&&(scene===null||e.scene===scene)&&(level===null||!e.level||e.level===level));
export const vehicleHasActiveLimpetBeacon=(state,uuid,o={})=>Boolean(uuid&&activeLimpetBeacons(state,o).some(e=>e.vehicleUuid===uuid));
export const limpetBeaconToHitBonus=(state,uuid,o={})=>vehicleHasActiveLimpetBeacon(state,uuid,o)?LIMPET_BEACON_BONUS:0;

export function pointToSegmentApproach(from,to,point) {
  const ax=finite(from?.x,"Segment start X"),ay=finite(from?.y,"Segment start Y"),bx=finite(to?.x,"Segment end X"),by=finite(to?.y,"Segment end Y"),px=finite(point?.x,"Beacon X"),py=finite(point?.y,"Beacon Y");
  const dx=bx-ax,dy=by-ay,lenSq=dx*dx+dy*dy,along=lenSq<=1e-12?0:Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/lenSq));
  const closest={x:ax+dx*along,y:ay+dy*along};
  return {distance:Math.hypot(px-closest.x,py-closest.y),along,closest};
}

export function limpetBeaconsOnPath(from,to,beacons,{excludeVehicles=[],testedIds=[]}={}) {
  const excluded=new Set(excludeVehicles.filter(Boolean)),tested=new Set(testedIds.filter(Boolean));
  return beacons.filter(b=>b?.active===true&&b.point&&!excluded.has(b.vehicleUuid)&&!tested.has(b.id)).map(b=>({b,...pointToSegmentApproach(from,to,b.point)})).filter(e=>e.distance<=LIMPET_BEACON_REACH+1e-8).sort((a,b)=>a.along-b.along).map(({b,distance,along,closest})=>({...b,distance,along,closest}));
}
