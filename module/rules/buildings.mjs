// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 22, 36–37. A building owns its footprint, with four separate
// walls. Give each edge a thin inward strip in scene pixels so the same
// polygons drive sight, blast interception, drawing and counter contact.
import {wallSections} from "./wall-breaches.mjs";

export function buildingWalls(points,breaches=[]) {
  const [a,b,c,d]=points;
  if(points.length!==4||a.y!==b.y||b.x!==c.x||c.y!==d.y||d.x!==a.x||b.x<=a.x||c.y<=a.y)
    throw new RangeError("Use an axis-aligned rectangle for a building footprint.");
  const thickness=Math.min(1,(b.x-a.x)/4,(c.y-a.y)/4);
  return points.map((p,run)=>{
    const q=points[(run+1)%4],dx=-Math.sign(q.y-p.y)*thickness,dy=Math.sign(q.x-p.x)*thickness;
    const outline=[p,q,{x:q.x+dx,y:q.y+dy},{x:p.x+dx,y:p.y+dy}];
    return {run,outline,...wallSections(outline,breaches.filter(cut=>cut.run===run))};
  });
}

export const breachCount=terrain=>(terrain.breaches??[]).reduce((n,cut)=>n+(cut.double?2:1),0);

export function breachedBuilding(terrain,cut) {
  const next={...terrain,breaches:[...(terrain.breaches??[]),cut]};
  return breachCount(next)>=terrain.collapseAt?{kind:"rubble"}:next;
}

// Two rooms share a wall where opposite outer edges coincide over a
// positive length. Touching at just a corner cannot transmit a breach.
export function sharedWallPoint(first,second,impact) {
  const [a,b]=first,[c,d]=second;
  const vertical=a.x===b.x;
  const across=p=>vertical?p.x:p.y,along=p=>vertical?p.y:p.x;
  if(Math.abs(across(a)-across(c))>1e-8||Math.abs(across(a)-across(d))>1e-8||
    (along(b)-along(a))*(along(d)-along(c))>=0)return null;
  const lo=Math.max(Math.min(along(a),along(b)),Math.min(along(c),along(d)));
  const hi=Math.min(Math.max(along(a),along(b)),Math.max(along(c),along(d)));
  if(hi<=lo||along(impact)<lo||along(impact)>hi)return null;
  return vertical?{x:a.x,y:impact.y}:{x:impact.x,y:a.y};
}
