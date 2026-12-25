// SPDX-License-Identifier: GPL-3.0-only
// Missed shots, Classic p. 37: in a scenario with buildings, a level shot that misses goes on in a straight line. The
// next vehicle or pedestrian exactly on that line may be hit, on a new roll with its own range and a further -2.
import {counterCorners,rayIntersection} from "./geometry.mjs";

export const MISSED_SHOT_MODIFIER=-2;

// The nearest counter the line crosses past its first target, or null. `beyond` is the first target's range.
// `counters` are {id,pose,length,width}; the range returned is to where the line enters the counter.
export function nextOnLine({ray,beyond,counters}) {
  let next=null;
  for(const counter of counters) {
    const range=rayIntersection(ray,counterCorners(counter.pose,counter.length,counter.width));
    if(!Number.isFinite(range)||range<beyond)continue;
    if(!next||range<next.range||(range===next.range&&String(counter.id)<String(next.id)))next={id:counter.id,range};
  }
  return next&&{...next,point:pointOnLine(ray,next.range)};
}

function pointOnLine(ray,distance) {
  const angle=ray.rotation*Math.PI/180;
  return {x:ray.x+Math.sin(angle)*distance,y:ray.y-Math.cos(angle)*distance};
}
