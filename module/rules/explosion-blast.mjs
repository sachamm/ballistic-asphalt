// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 31: an exploding vehicle does one die to every pedestrian and vehicle within 2 inches of it.
import {zoneDistance} from "./hazards.mjs";
import {counterCorners,overlaps,targetBearing} from "./geometry.mjs";

export const EXPLOSION_REACH=2;
export const EXPLOSION_DAMAGE="1d6";

// The gap between two counters ({pose,length,width}), edge to edge; 0 when they touch or overlap.
export function counterGap(first,second) {
  const corners=shape=>counterCorners(shape.pose,shape.length,shape.width),a=corners(first),b=corners(second);
  if(overlaps(a,b))return 0;
  return Math.min(...a.map(point=>zoneDistance(point,second)),...b.map(point=>zoneDistance(point,first)));
}
// `reach`: the distance once a climber's height is counted (#15).
export const inExplosion=(wreck,counter,reach=gap=>gap)=>reach(counterGap(wreck,counter))<=EXPLOSION_REACH+1e-8;

// The side of a vehicle toward the wreck. With two exposed, the owner may pick; the system takes the one facing it.
export function sideToward(pose,point) {
  const angle=targetBearing(pose,point);
  return angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";
}
