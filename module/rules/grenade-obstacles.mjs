// SPDX-License-Identifier: GPL-3.0-only
// Which DP-rated fixed obstacles a structural grenade blast reaches (issue #18).
// Classic (2014) p. 35 gives the blast's vehicle reach (1/2 inch for
// fragmentation, thermal and white-phosphorus/smoke grenades); pp. 22 and 36
// give fixed obstacles and walls a DP that damage reduces. The damage itself is
// destructibleObjectGrenadeDamage's (grenade-interactions.mjs).
import {GRENADE_BLASTS} from "./grenade-payloads.mjs";
import {STRUCTURAL_BLAST_PAYLOADS,withinBlastReach,BLAST_REACH_TOLERANCE} from "./grenade-interactions.mjs";
import {grenadeFirstImpact} from "./grenades.mjs";
import {pointInPolygon} from "./terrain.mjs";
import {choice,finite} from "./validation.mjs";

const validPoint=(value,label)=>{finite(value?.x,`${label} x`);finite(value?.y,`${label} y`);return value;};

// The point of segment a–b nearest p.
function nearestOnSegment(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/length)):0;
  return {x:a.x+t*dx,y:a.y+t*dy};
}

// The distance from p to a polygon (zero inside it) and the polygon's point
// nearest p (p itself inside).
export function polygonDistance(p,polygon) {
  validPoint(p,"Point");
  if(!Array.isArray(polygon)||polygon.length<3)throw new RangeError("Polygon requires at least 3 points.");
  if(pointInPolygon(p,polygon))return {distance:0,nearest:{x:p.x,y:p.y}};
  let best=null;
  for(let index=0;index<polygon.length;index++) {
    const nearest=nearestOnSegment(p,validPoint(polygon[index],"Polygon point"),validPoint(polygon[(index+1)%polygon.length],"Polygon point"));
    const distance=Math.hypot(nearest.x-p.x,nearest.y-p.y);
    if(!best||distance<best.distance)best={distance,nearest};
  }
  return best;
}

// The fixed obstacles (terrain regions of kind "fixedObstacle" with DP left)
// within the payload's vehicle reach of `point`, nearest first. A wall or
// vehicle counter (`segments`) between the blast's cover origin and the
// obstacle's nearest point shields it, as it shields vehicles and people.
// Non-structural payloads reach none.
export function fixedObstacleBlastReach(payload,point,regions,{segments=[],origin=point}={}) {
  choice(payload,Object.keys(GRENADE_BLASTS),"grenade payload");
  validPoint(point,"Blast point");validPoint(origin,"Blast cover origin");
  if(!Array.isArray(regions))throw new RangeError("Terrain regions must be an array.");
  if(!STRUCTURAL_BLAST_PAYLOADS.includes(payload))return [];
  const radius=GRENADE_BLASTS[payload].vehicleRadius;
  const reached=[];
  for(const region of regions) {
    if(region?.kind!=="fixedObstacle"||!(region.dp>0))continue;
    const {distance,nearest}=polygonDistance(point,region.points);
    if(!withinBlastReach(distance,radius))continue;
    // A heavy arena wall's own outline (segments tagged with its Region, #12) doesn't shield it.
    if(distance>BLAST_REACH_TOLERANCE&&grenadeFirstImpact(origin,nearest,segments.filter(segment=>segment.region!==region.id)))continue;
    reached.push({id:region.id,name:region.name,dp:region.dp,distance,...(region.wall?{impact:nearest}:{}),...(region.collapseAt?{run:region.run}:{})});
  }
  return reached.sort((a,b)=>a.distance-b.distance||String(a.id).localeCompare(String(b.id)));
}
