// SPDX-License-Identifier: GPL-3.0-only
// Arena walls and pedestrian bunkers (Classic 2014 pp. 5, 22, 36, 44; issue #12).
// A wall is a fixed-obstacle Region with the wall option "low" or "heavy"; a
// bunker is a Region of kind "bunker" marking its notch. Pure rules.
//
// Printed (p. 5): heavy arena walls have 80 DP and cars can't see or shoot
// through them. Vehicles shoot over a low wall but can't cross it, and a crash
// is like hitting a regular wall. Pedestrians cross a low wall without
// stopping, and someone lying down behind one can't be hit from the other
// side. A pedestrian who enters a bunker's notch is safe but out of the event.
//
// Sacha's ruling (2026-12-24, "option b"): a low wall has 80 DP like a regular
// arena wall; it gives cars and standing pedestrians no cover, except that
// tires can't be targeted across it (house rule); someone lying down behind
// it can't fire over it, and to shoot they peek out and can be hit at -2.
//
// The coordinator's readings: "behind" means the line of fire crosses the
// wall, at any distance; a low wall is solid blast cover only for someone
// lying down with the wall between them and the blast; the tire rule covers
// aimed shots only; peeking is the GM's existing cover choice; pedestrians
// can't climb a heavy wall; wall damage follows the building rules (pp. 22,
// 36): damage under the wall's DP has no effect and isn't tracked, one hit of
// its DP or more is a breach, and a ram needs twice its DP to break through.
import {pointInPolygon} from "./terrain.mjs";

export const ARENA_WALLS=Object.freeze(["low","heavy"]);
export const ARENA_WALL_DP=80;
export const ARENA_WALL_LABELS=Object.freeze({low:"low wall",heavy:"heavy wall"});
export const isArenaWall=terrain=>terrain?.kind==="fixedObstacle"&&ARENA_WALLS.includes(terrain.wall);

const cross=(o,p,q)=>(p.x-o.x)*(q.y-o.y)-(p.y-o.y)*(q.x-o.x);
const EPSILON=1e-9;
// Whether segments a-b and c-d cross at a point inside both.
const segmentsCross=(a,b,c,d)=>{
  const d1=cross(a,b,c),d2=cross(a,b,d),d3=cross(c,d,a),d4=cross(c,d,b);
  return (d1>EPSILON&&d2<-EPSILON||d1<-EPSILON&&d2>EPSILON)&&(d3>EPSILON&&d4<-EPSILON||d3<-EPSILON&&d4>EPSILON);
};
// Whether the line from `from` to `to` crosses a polygon: it cuts an edge, or
// passes through a corner into the inside. Samples between the edge and corner
// contacts catch a line through two corners.
export function lineCrossesPolygon(from,to,points) {
  if(!Array.isArray(points)||points.length<3)return false;
  for(let i=0;i<points.length;i++)if(segmentsCross(from,to,points[i],points[(i+1)%points.length]))return true;
  const dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;
  if(!(length>EPSILON))return false;
  const stops=[0,1];
  for(const point of points) {
    const t=((point.x-from.x)*dx+(point.y-from.y)*dy)/length;
    if(t>0&&t<1&&Math.abs(cross(from,to,point))<=1e-7*Math.sqrt(length))stops.push(t);
  }
  stops.sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++) {
    const t=(stops[i-1]+stops[i])/2;
    if(stops[i]-stops[i-1]>1e-7&&strictlyInside({x:from.x+t*dx,y:from.y+t*dy},points))return true;
  }
  return false;
}
// Inside and not on the outline.
function strictlyInside(point,points) {
  if(!pointInPolygon(point,points))return false;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
    const t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;
    if(Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy))<=1e-7)return false;
  }
  return true;
}

const edgeDistance=(point,a,b)=>{
  const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;
  return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
};
// Whether a line with exactly one end inside a heavy wall only leaves it: it
// cuts the outline once, through the face nearest that end. A car resting
// against a wall after a crash can overlap it a little; its lines out through
// the face it rests on aren't blocked, while a line through the wall's body
// to another face still is. Our choice, not a printed rule.
export function lineLeavesWall(from,to,points) {
  const fromInside=strictlyInside(from,points),toInside=strictlyInside(to,points);
  if(fromInside===toInside)return false;
  const end=fromInside?from:to,edges=points.map((point,index)=>[point,points[(index+1)%points.length]]);
  const cut=edges.filter(([a,b])=>segmentsCross(from,to,a,b));
  if(cut.length!==1)return false;
  const distances=edges.map(([a,b])=>edgeDistance(end,a,b));
  return edgeDistance(end,...cut[0])<=Math.min(...distances)+1e-7;
}

// The arena walls a line crosses, as {low, heavy} lists of {id, name}.
// `regions` are terrain Regions (sceneTerrainRegions) on the line's level.
// A low wall counts only when neither end is on it: a pedestrian crossing a
// low wall is not behind it. A heavy wall counts whenever the line meets it,
// unless the line only leaves the wall one end is in (lineLeavesWall).
export function wallsOnLine(regions,from,to) {
  const low=[],heavy=[];
  for(const region of Array.isArray(regions)?regions:[]) {
    if(!isArenaWall(region))continue;
    const entry={id:region.id,name:region.name};
    if(region.wall==="heavy") {
      // An end on the wall's face (a grenade that burst against it) is outside it.
      if((lineCrossesPolygon(from,to,region.points)||strictlyInside(from,region.points)||strictlyInside(to,region.points))&&!lineLeavesWall(from,to,region.points))heavy.push(entry);
    } else if(!pointInPolygon(from,region.points)&&!pointInPolygon(to,region.points)&&lineCrossesPolygon(from,to,region.points))low.push(entry);
  }
  return {low,heavy};
}
const names=walls=>walls.map(wall=>wall.name).join(", ");
export const heavyWallRefusal=heavy=>heavy.length?`The line of fire is blocked by the heavy wall ${names(heavy)}.`:null;

// Why a shot whose line crosses low walls is refused, or null. `part` is the
// aimed target part. `target` and `firer` say whether each is a pedestrian
// on foot, lying down, and peeking (the GM's cover choice).
export function lowWallFireRefusal({low,part="body",target={},firer={}}) {
  if(!low?.length)return null;
  if(part==="tire")return `Tires can't be targeted across the low wall ${names(low)} (house rule).`;
  if(firer.pedestrian&&firer.prone&&!firer.peeking)return `A pedestrian lying down behind the low wall ${names(low)} can't fire over it. The GM sets peeking cover to let them shoot, and they can then be hit at -2.`;
  if(target.pedestrian&&target.prone&&!target.peeking)return `The target is lying down behind the low wall ${names(low)} and can't be hit from this side.`;
  return null;
}
// A pedestrian's part in the low-wall rule, from their saved posture and the GM's cover choice.
// Someone aboard a vehicle is not lying behind a wall, whatever posture their record still holds.
export const wallStance=system=>system?.onFoot===false?{}:({pedestrian:true,prone:system?.pedestrian?.prone===true,peeking:system?.pedestrian?.cover==="peeking"});
// A low wall between a blast and a pedestrian lying down is solid cover; it
// is none for anyone standing.
export const lowWallBlastCover=({low,prone})=>Boolean(low?.length&&prone);

// A crash into an arena wall (pp. 22, 36). The wall's DP is not lowered: the
// vehicle takes the damage it gives, up to the wall's DP. Damage of at least
// the DP is one breach at that spot, and twice the DP would break through.
export function arenaWallCrash({damageGiven,dp}) {
  return {vehicleDamage:Math.min(damageGiven,dp),breach:damageGiven>=dp,breakThrough:damageGiven>=2*dp};
}
export function arenaWallCrashNote({name,wall,dp,breach,breakThrough}) {
  const label=ARENA_WALL_LABELS[wall];
  if(breakThrough)return `The ${label} ${name} takes ${2*dp} or more in one crash, enough for the two breaches a vehicle needs to break through (Classic pp. 22, 36). The GM adjudicates the break-through and the vehicle's Temporary Speed; the wall's Region is unchanged.`;
  if(breach)return `The ${label} ${name} takes ${dp} or more in one hit: a breach at that spot (Classic p. 36). The GM marks the breach; the wall's Region is unchanged, and one breach doesn't let a vehicle through.`;
  return `The ${label} ${name} is unharmed: damage under its ${dp} DP has no effect and isn't tracked (Classic p. 36).`;
}

// A hit on an arena wall from a weapon or blast: a breach at its DP or more,
// otherwise nothing.
export const arenaWallHit=({damage,dp})=>({breach:damage>=dp});

// Pedestrians and walls: a heavy wall can't be climbed.
export function heavyWallStepRefusal(regions,enters,inside=()=>false) {
  const walls=(Array.isArray(regions)?regions:[]).filter(region=>isArenaWall(region)&&region.wall==="heavy"&&enters(region.points)&&!inside(region.points));
  return walls.length?`A pedestrian can't climb the heavy wall ${names(walls)}.`:null;
}
export const BUNKER_REFUSAL="This pedestrian is in a pedestrian bunker: safe, but out of the event. The GM's cover control brings them back.";
export const inBunker=system=>Boolean(system?.pedestrian?.bunker)&&system.pedestrian?.cover==="safe";
